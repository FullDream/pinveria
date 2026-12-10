# Design

## Context

See [proposal.md](./proposal.md) for motivation and scope.

Current architectural constraints relevant to this change:
- **Nx module boundaries**: `@pinveria/shared/ui` and `@pinveria/shared/util` (`scope:shared`) cannot import from `@pinveria/media/data-access` (`scope:media`) or domain libraries. Cross-domain media integration already uses an `InjectionToken` (`MEDIA_PICKER_SOURCE` in `libs/shared/util`) implemented by an adapter in `libs/media/data-access` and provided in `apps/admin/src/app/app.config.ts`.
- **Forms & UI primitives**: Admin forms use Angular Signal Forms (`@angular/forms/signals`) with custom controls implementing `FormValueControl<T>` inside `<ui-field>` (following `ColorPicker`), Spartan Helm components (`HlmAttachment`, `HlmCarousel`, `HlmDialog`/`BrnDialogService`, `HlmDrawer`, `HlmAlertDialog`, `HlmProgress`), and Material Symbols Rounded icons.
- **Drag-and-drop**: `FileDragDropDirective` already exists in `libs/shared/ui/src/lib/file/file-drag-drop.directive.ts` (with an unused raw copy under `libs/shared/sim/file` and example files under `src/app/components/file-upload-*.component.ts`). Media Library cards already use Angular CDK Drag & Drop (`CdkDrag`/`CdkDropList`) for moving items between folders.
- **Backend persistence & API**: EF Core with PostgreSQL (`Npgsql`), `Optional<T>` JSON Merge Patch on `PATCH /games/{gameId}/maps/{mapId}`, `DeleteMediaFolderHandler` using `ExecuteDeleteAsync`, and `MediaLimits.MaximumBytes` defaulting to `300 MiB` (`300 * 1024 * 1024`).

## Goals / Non-Goals

**Goals:**
- Provide clean, DI-decoupled single-asset (`FormValueControl<string | null>`) and multi-asset (`FormValueControl<string[]>`) media form fields in `@pinveria/shared/ui` usable across Games, Maps, and Media Details.
- Stream upload progress, server processing state, completion, and errors over a typed `Observable` discriminated union backed directly by Angular `HttpClient` events so unsubscribing aborts XHR natively.
- Keep TanStack Query caches coherent when uploads occur outside the Media Library and when folders referenced by maps are deleted.
- Persist map default folders (`StylesFolderId`, `CategoriesFolderId`, `MarkersFolderId`) cleanly on `Map` with `ON DELETE SET NULL` and `{ id, name }` summaries on management `MapDto`.
- Add full-area multi-file drag-and-drop to Media Library without breaking CDK card-to-folder dragging or scroll position.

**Non-Goals:**
- Creating a backend batch-upload endpoint or resumable/chunked upload protocol.
- Replacing `MediaQueryOptions.upload()` in the Media Library listing (the library retains TanStack `injectMutationState` so uploads survive folder navigation across routes).
- Modifying public web (`apps/web`) or public map API contracts (`PublicMapDetailsDto`).

## Decisions

### 1. Cross-Domain Media Contracts: Separate `MEDIA_UPLOAD_SOURCE` Token + Extended `MEDIA_PICKER_SOURCE`

- **Choice**: Define a dedicated `MEDIA_UPLOAD_SOURCE` `InjectionToken<MediaUploadSource>` in `@pinveria/shared/util` alongside an extended `MEDIA_PICKER_SOURCE`.
  ```ts
  export type MediaUploadEvent =
  | { status: 'uploading'; progress: number | null }
  | { status: 'processing' }
  | { status: 'completed'; asset: LibraryImage }
  | { status: 'error'; message: string }

  export type MediaUploadSource = {
  upload: (file: File, folderId?: string | null) => Observable<MediaUploadEvent>
  }
  ```
  Extend `MediaPickerSource` with:
  - `list(params: LibraryParams)` — add optional `accept?: string` (or `contentTypes?: string[]`) so raster-only consumers (Map Styles) filter out SVGs in the picker as well as on drop.
  - `folder(id: string): PickerQuery<LibraryFolderContext>` (`{ folder: LibraryFolder; ancestors: LibraryFolder[] }`) so `MediaPickerDialog` can open directly inside `folderId` with full ancestor breadcrumbs, and fall back to root if the folder returns 404.
  - `listFolders(params: LibraryParams): PickerQuery<LibraryFolderPage>` for the reusable `FolderPickerDialog`.
- **Implementation (`@pinveria/media/data-access`)**:
  - `MediaUploadAdapter` calls `MediaService.uploadMediaAsset({ file, folderId: folderId ?? undefined }, { observe: 'events', reportProgress: true })`:
    - `HttpEventType.Sent` → `{ status: 'uploading', progress: 0 }`
    - `HttpEventType.UploadProgress` → if `event.total && event.loaded >= event.total` emit `{ status: 'processing' }`, else `{ status: 'uploading', progress: event.total ? Math.min(99, Math.round((event.loaded / event.total) * 100)) : null }`
    - `HttpEventType.Response` → verify image asset (`body.type === 'image'`), invalidate `['media', 'list']`, `['media', 'folder']`, and `['media', 'attachments']` queries in `QueryClient` so library and picker caches reflect the new upload immediately, and emit `{ status: 'completed', asset: body }`
    - `catchError` → emit `{ status: 'error', message: getMediaErrorMessage(error) }` and complete cleanly (so consumers handle all states via the union rather than splitting error callbacks).
  - Unsubscribing from the returned `Observable` automatically cancels the in-flight `HttpClient` XHR request.
  - Provide `{ provide: MEDIA_UPLOAD_SOURCE, useExisting: MediaUploadAdapter }` in `apps/admin/src/app/app.config.ts`.
- **Alternatives considered**:
  - *Single monolithic `MEDIA_LIBRARY_BRIDGE` token*: Works, but blurs read/browse queries (TanStack `PickerQuery`) with imperative upload streams (`Observable<MediaUploadEvent>`). Two small, cohesive tokens match Angular DI conventions and keep `MediaPickerDialog` decoupled from upload concerns.
  - *Direct service injection from `@pinveria/media/data-access`*: Violates Nx `scope:shared` → `scope:media` module boundaries.
  - *TanStack mutation inside the shared UI field*: Couples the reusable form control to mutation-cache keys and makes per-instance `unsubscribe()` cancellation awkward compared to a direct `HttpClient` Observable stream.

### 2. Single-Media Form Field (`MediaUploadField` / `ui-media-upload`)

- **Choice**: Implement `FormValueControl<string | null>` in `libs/shared/ui/src/lib/media-upload/`:
  - **Form contract**: `value = model<string | null>(null)`, `touched = model(false)`, `disabled = input(false)`, `required = input(false)`.
  - **Inputs**:
    - `asset = input<LibraryImage | null>(null)` — initial asset metadata from the owning DTO for immediate display on first render.
    - `folderId = input<string | null>(null)` — upload destination and initial `MediaPickerDialog` folder (root when `null`/omitted).
    - `accept = input(DEFAULT_IMAGE_ACCEPT)` — defaults to `image/jpeg,image/png,image/webp,image/avif,image/svg+xml` (matching backend `ImageAsset`); Map Style passes raster-only `image/jpeg,image/png,image/webp,image/avif`.
    - `maxSize = input(MEDIA_MAX_FILE_BYTES)` — `300 * 1024 * 1024` (`300 MiB`, matching `MediaLimits.MaximumBytes`).
    - `clearable = input<boolean | undefined>(undefined)` — defaults to `!required()` so required fields (game cover, map style) never offer removal while optional fields (banner, category icon, video cover) do.
    - `fit = input<'cover' | 'contain'>('cover')` and optional custom preview `contentChild<TemplateRef<{ $implicit: LibraryImage | null; previewUrl: string | null }>>('preview')` so `CategoryEditorDialog` can render `<maps-category-icon>` with live color tinting while all other consumers get standard `<ui-media-thumbnail>` rendering with container aspect/height controlled via host/classes.
  - **Asset cache & reset coherence**: Maintain an internal `Map<string, LibraryImage>` of picked/uploaded assets (plus the `asset()` input) and derive `displayedAsset = computed(() => ...)` from `value()`. When a parent form calls `discard()` / resets the model back to the initial ID or `null`, the preview automatically snaps back without extra `selectedCover`/`selectedBanner` signals in parent components.
  - **Active upload state**: Store local upload state (`{ previewUrl, file, status: 'uploading' | 'processing', progress }` + active `Subscription`). On upload start, show local `URL.createObjectURL(file)` immediately with progress overlay and a Cancel button; do NOT mutate `value` until `status === 'completed'`. On Cancel, unsubscribe (aborting XHR), revoke the object URL, and restore the prior preview/drop zone. On completion, record the returned `LibraryImage`, set `value.set(asset.id)`, mark `touched.set(true)`, and revoke the temporary object URL.
  - **Submit safety while uploading**: Expose a `readonly uploading = computed(...)` signal (or `busy` state) and clean up any active subscription + object URLs in `DestroyRef.onDestroy`. Parent forms can include `uploading()` in disabled/pending guards if desired, and because `value` is not updated until completion, an accidental save never persists a phantom ID.
- **Hardening `FileDragDropDirective`** (`libs/shared/ui/src/lib/file/file-drag-drop.directive.ts`):
  - Validate files *before* calling `clearFiles()` in single-file mode so dropping an invalid file never wipes out a valid existing selection.
  - Track drag enter/leave robustly (check `event.dataTransfer?.types.includes('Files')` and guard child-node `dragleave` via `!host.contains(event.relatedTarget as Node)` or an enter/leave counter) to prevent border flickering.
  - Revoke any created object URLs in `DestroyRef.onDestroy`.
  - Remove the unused duplicate copy in `libs/shared/sim/file` and example scratch files in `src/app/components/file-upload-*.component.ts` once verified unused.

### 3. Multi-Media Form Field (`MediaGalleryField` / `ui-media-gallery`) for Marker Editor

- **Choice**: Implement `FormValueControl<string[]>` in `libs/shared/ui/src/lib/media-gallery/` sharing the same `MEDIA_UPLOAD_SOURCE`, `MEDIA_PICKER_SOURCE`, `FileDragDropDirective`, and `MediaPickerDialog`:
  - **Inputs**: `assets = input<LibraryMediaAsset[]>([])` (supports both `LibraryImage` and existing read-only `LibraryVideo` metadata so existing marker videos remain displayed, detachable, and preserved in order), `folderId = input<string | null>(null)`, `accept`, `maxSize`.
  - **Empty state** (`items().length === 0 && pendingUploads().length === 0`): Renders the same drop zone style as `ui-media-upload` (supports dropping or picking one or multiple images).
  - **Populated state**: Renders a 2-column row:
    - Left (flexible): Spartan `HlmCarousel` showing committed images/videos and any in-progress upload slides (with local preview, progress bar/percentage, processing spinner, and Cancel button). Navigation arrows/counter appear only when total slides > 1.
    - Right (compact vertical column): 3 icon-only buttons with tooltips and accessible names:
      1. Upload from device (`multiple` file input)
      2. Choose from library (opens `MediaPickerDialog` at `folderId`)
      3. Edit list (opens the management editor)
  - **Responsive list editor**:
    - Uses `BreakpointObserver` (`(max-width: 767.98px)`, matching `MarkerEditor`):
      - Desktop (`>= md`): opens via `BrnDialogService` (modal dialog).
      - Mobile (`< md`): opens a Spartan bottom `hlm-drawer` (`Drawer` rendered with `*hlmDrawerPortal`).
    - **Editor contents**:
      - Compact drop zone + device upload + library-pick buttons at the top.
      - Scrollable list of items rendered with Spartan `HlmAttachmentImports` (`hlm-attachment`, `hlm-attachment-media`, `hlm-attachment-content`, `hlm-attachment-actions`) inside a `cdkDropList` where each row has a `cdkDrag` handle (plus accessible move up/down or keyboard fallback) and a Detach (`X`) button.
      - In-progress uploads appear in the list with progress/processing state and a Cancel button; completed uploads become ordinary reorderable rows.
      - Existing video attachments render with their poster thumbnail or video icon and remain reorderable/detachable without allowing new video uploads.
    - Changes synchronize live with the form field's `value` (`string[]`) and asset map so closing the dialog/drawer preserves edits directly in the marker draft.
- **Alternatives considered**:
  - *Keep inline Earlier/Later buttons inside the carousel*: Clutters each slide and doesn't scale past 2–3 photos; a dedicated Attachment list with CDK drag-and-drop is much faster for ordering many marker photos while keeping the main marker panel compact.

### 4. Backend Map Default Folders (`StylesFolder`, `CategoriesFolder`, `MarkersFolder`)

- **Choice**:
  - **Domain (`Pinveria.Domain.Maps.Map`)**: Add three nullable properties (`StylesFolderId`, `CategoriesFolderId`, `MarkersFolderId` as `Guid?`) plus nullable navigation properties (`StylesFolder`, `CategoriesFolder`, `MarkersFolder` of type `MediaFolder?`), updated through `Map.Update(...)` via `Optional<Guid?>` parameters (`stylesFolderId`, `categoriesFolderId`, `markersFolderId`). Treat unchanged values as no-ops preserving `UpdatedAt`.
  - **Persistence (`MapConfiguration`)**: Configure three optional foreign keys to `MediaFolder` with `OnDelete(DeleteBehavior.SetNull)` and non-unique indexes (helpful for `DELETE FROM "MediaFolders"` cascades). Generate a single explicit EF Core migration adding the 3 nullable `uuid` columns and `SET NULL` FKs (preexisting rows default to `NULL`).
  - **Application & API**:
    - Reuse `MediaFolderBreadcrumbDto(Guid Id, string Name)` or define `MediaFolderSummaryDto(Guid Id, string Name)` — let's use `MediaFolderBreadcrumbDto` or a dedicated `MediaFolderSummaryDto`? Actually `MediaFolderSummaryDto(Guid Id, string Name)` (or `MapFolderDto`? No, shared `MediaFolderBreadcrumbDto` already has `{ id, name }` in OpenAPI under `Media`). Defining `MediaFolderSummaryDto(Guid Id, string Name)` in `Pinveria.Application.Media` (or reusing `MediaFolderBreadcrumbDto`) avoids confusion in OpenAPI naming; a clean `MediaFolderSummaryDto` in `Pinveria.Application.Media` clearly communicates its role as a nullable folder reference summary on `MapDto` (`stylesFolder`, `categoriesFolder`, `markersFolder`).
    - Extend `MapQueryExtensions.WithStyles()` (or add `.WithFolders()` called alongside `WithStyles()`) to `.Include(map => map.StylesFolder).Include(map => map.CategoriesFolder).Include(map => map.MarkersFolder)` on all management queries returning `MapDto`. Keep `PublicMapDetailsDto` and `GetPublicMap` completely untouched.
    - Extend `UpdateMapRequest` (`stylesFolderId`, `categoriesFolderId`, `markersFolderId` as `Optional<Guid?>`), `UpdateMap` command, and `UpdateMapValidation` (update empty-patch check to include the 3 new `Optional<Guid?>` fields).
    - In `UpdateMapHandler`: if any supplied folder ID is non-null, call `await context.LockMediaFoldersAsync(cancellationToken)` inside the existing transaction (after `LockMapAsync`), query matching `MediaFolder` rows, return `MediaOperationErrors.FolderNotFound` (404) if any non-null ID is missing (which also rejects asset IDs cleanly), and attach/update the folder references before `SaveChangesAsync`.
  - **Folder deletion interaction**: Because `DeleteMediaFolderHandler` runs `ExecuteDeleteAsync` on `MediaFolders`, PostgreSQL enforces `ON DELETE SET NULL` atomically inside the transaction—empty folders linked to maps delete with 204 and clear the map's reference to `NULL`.
- **Alternatives considered**:
  - *`DeleteBehavior.Restrict` (block deleting folders referenced by maps)*: Forces admins to hunt down which map references an empty folder before cleaning up Media Library. `SET NULL` + explicit confirmation warning in the AlertDialog gives safe, frictionless UX.
  - *Returning only `Guid?` IDs on `MapDto`*: Would force `MapSettings` to issue up to 3 extra `GET /media/folders/{id}` requests on every editor load just to display folder names.

### 5. Media Library Full-List Drop Zone, Multi-File Upload & Folder Delete AlertDialog

- **Choice**:
  - **Full-list drop zone (`libs/media/feature-list`)**:
    - Attach native `(dragenter)`, `(dragover)`, `(dragleave)`, `(drop)` listeners on the `.media-content` container (plus `window:dragend`/`window:drop` safety reset), activating `externalFileDrag` **only** when `event.dataTransfer?.types.includes('Files')`. Angular CDK Drag & Drop uses pointer events, so internal card-to-folder dragging never triggers native `DragEvent` with `'Files'`.
    - When `externalFileDrag()` is true: hide the grid/empty-state visually (e.g. `hidden` class or absolute overlay covering the content viewport while keeping the grid mounted in DOM) and display a full-height dashed drop zone with `pointer-events-none` on inner children to prevent `dragleave` flicker. Keeping the grid mounted preserves scroll position and avoids re-initializing `CdkDropList`s.
  - **Multi-file upload**:
    - Add `multiple` attribute to `#fileInput` in `feature-list.html`.
    - Refactor `uploadFile(event)` into `uploadFiles(files: FileList | File[])` iterating through each file and calling `this.#uploadMediaMutation.mutate({ key: crypto.randomUUID(), file, folderId: this.folderId(), controller: new AbortController() })` — one independent HTTP request and one `MediaUploadCard` per file.
    - Add a Cancel button on `MediaUploadCard` when `status === 'pending'` that calls `upload.variables.controller.abort()` (which aborts XHR and hides the card via existing `!variables.controller.signal.aborted` filter in `uploadState`).
  - **Folder deletion `AlertDialog` & cross-domain cache invalidation**:
    - For folder deletion in `feature-list`, use Spartan `HlmAlertDialogImports` (`hlm-alert-dialog`) with warning copy stating that the folder will be permanently deleted and any maps using it as a default upload folder will be reset to the library root.
    - In `apps/admin/src/app/app.config.ts` (`MutationCache.onSuccess`), when `mutationKey` is `['media', 'delete']` and the deleted variable is a folder (`item.type === 'folder'`), invalidate `['maps']` queries so open or cached map settings refresh without stale folder names.

## Risks / Trade-offs

- **[Nested Drawers on mobile inside `MarkerEditor` & Fullscreen]** → `MarkerEditor` itself opens in an `hlm-drawer` on narrow viewports (`< 768px`), and fullscreen uses `FullscreenOverlayContainer`. Opening the gallery editor as a nested `hlm-drawer` must trap focus properly, dismiss only the top drawer on swipe/Escape, and render inside the fullscreen container. Mitigation: verify portal mounting through `FullscreenOverlayContainer` and test mobile + fullscreen layering; if nested Vaul/Spartan drawers conflict with swipe dismissal, ensure the inner drawer suppresses parent backdrop/drag propagation or falls back cleanly to a full-height mobile sheet/dialog.
- **[`MutationCache` cache staleness when uploading via `MEDIA_UPLOAD_SOURCE`]** → Because form-field uploads use `HttpClient` directly rather than `MediaQueryOptions.upload()`, the Media Library list cache would be stale if not updated. Mitigation: `MediaUploadAdapter` invalidates `['media', 'list']`, `['media', 'folder']`, and `['media', 'attachments']` upon `HttpEventType.Response`.
- **[In-flight upload during form submission or dialog close]** → If an operator submits a form or closes a dialog while an upload is mid-flight, the uploaded asset isn't committed yet. Mitigation: `ui-media-upload` / `ui-media-gallery` keep `value` unchanged until completion, unsubscribe/abort in `DestroyRef.onDestroy`, and expose `uploading()` so forms/dialogs can disable submit while an upload is active.
- **[Lock ordering between `UpdateMapHandler` and `DeleteMediaFolderHandler`]** → Both touch `MediaFolders` inside transactions. Mitigation: `UpdateMapHandler` acquires `LockMapAsync` then `LockMediaFoldersAsync`; `DeleteMediaFolderHandler` acquires only `LockMediaFoldersAsync` (never `LockMapAsync`), so no circular lock wait is possible.
- **[Stale folder reference in `MediaPickerDialog`]** → If a map's default folder was deleted in another tab before the operator clicks "Choose from library", `GET /media/folders/{id}` returns 404. Mitigation: `MediaPickerDialog` treats 404 on initial folder resolution as a silent fallback to library root (`folderId = null`, empty breadcrumbs).

## Migration Plan

1. Add EF Core migration `AddMapDefaultMediaFolders` adding nullable `StylesFolderId`, `CategoriesFolderId`, `MarkersFolderId` columns and `ON DELETE SET NULL` foreign keys to `MediaFolders` on `Maps`.
2. Apply the migration explicitly via `dotnet ef database update` (never on startup). Existing maps initialize with `NULL` default folders and continue functioning identically.
3. Regenerate the Maps OpenAPI client (`npm exec nx run maps-data-access:generate-api`) after starting the updated backend so `Map` and `UpdateMapRequest` models include the new fields.
4. Rollback (if needed before data relies on it): revert frontend/backend code and run `dotnet ef database update <PreviousMigration>` to drop the three nullable columns.