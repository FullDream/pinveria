# Tasks

## 1. Backend Map Default Media Folders

- [x] 1.1 Add nullable `StylesFolderId`, `CategoriesFolderId`, `MarkersFolderId` properties and `MediaFolder?` navigation properties to `Pinveria.Domain.Maps.Map`, extend `Map.Update(...)` with `Optional<Guid?>` parameters preserving no-op `UpdatedAt`, and verify `dotnet build src/Pinveria.Domain` succeeds.
- [x] 1.2 Configure the three optional `ON DELETE SET NULL` foreign keys and indexes in `MapConfiguration` and add the explicit EF Core migration `AddMapDefaultMediaFolders`, verifying `dotnet build src/Pinveria.Infrastructure` succeeds and migration up/down scripts match the nullable columns and `SetNull` constraints.
- [x] 1.3 Add `MediaFolderSummaryDto(Guid Id, string Name)`, expose nullable `StylesFolder`, `CategoriesFolder`, `MarkersFolder` on `MapDto` (omitted from `PublicMapDetailsDto`), include the folder navigations in management `MapQueryExtensions`, extend `UpdateMapRequest`, `UpdateMap`, `UpdateMapValidation`, and `UpdateMapHandler` (with `LockMediaFoldersAsync` and 404 `MediaOperationErrors.FolderNotFound` on missing/non-folder IDs), and verify `dotnet build src/Pinveria.Api` succeeds.
- [x] 1.4 Add backend integration tests covering setting/replacing/clearing default folders via `PATCH /games/{gameId}/maps/{mapId}`, no-op timestamp preservation, 404 on missing or asset IDs, omission from public map DTOs, and `DELETE /media/folders/{id}` returning 204 while resetting map folder references to `null`; run `dotnet test` for the affected map and media test suites and verify all pass.
- [x] 1.5 Update `docs/api-conventions.md` to document `stylesFolder`/`categoriesFolder`/`markersFolder` on management map responses and `stylesFolderId`/`categoriesFolderId`/`markersFolderId` on map PATCH, and verify `node scripts/check-docs.mjs` passes.

## 2. Shared Media Upload & Picker Contracts and Adapters

- [x] 2.1 Add `MediaUploadEvent`, `MediaUploadSource`, `MEDIA_UPLOAD_SOURCE`, `MEDIA_MAX_FILE_BYTES` (`300 MiB`), `DEFAULT_IMAGE_ACCEPT`, `RASTER_IMAGE_ACCEPT`, and `LibraryVideo`/`LibraryMediaAsset`/`LibraryFolderContext`/`LibraryFolderPage` types to `libs/shared/util`, extending `MediaPickerSource` with `folder(id)`, `listFolders(params)`, and optional `accept` filtering; verify `npm exec nx -- run shared-util:lint` passes.
- [x] 2.2 Implement `MediaUploadAdapter` in `libs/media/data-access` wrapping `MediaService.uploadMediaAsset(..., { observe: 'events', reportProgress: true })` to emit `uploading`/`processing`/`completed`/`error` events, invalidate `['media', 'list']`, `['media', 'folder']`, and `['media', 'attachments']` on completion, and abort XHR on unsubscribe; extend `MediaPickerAdapter` with `folder(id)`, `listFolders(params)`, and MIME `accept` filtering; verify `npm exec nx -- run media-data-access:lint` passes.
- [x] 2.3 Register `{ provide: MEDIA_UPLOAD_SOURCE, useExisting: MediaUploadAdapter }` in `apps/admin/src/app/app.config.ts` and add `MutationCache.onSuccess` invalidation of `['maps']` when a media folder is deleted (`['media', 'delete']` with `item.type === 'folder'`); verify `npm exec nx -- run admin:lint` passes.

## 3. Shared Drag-and-Drop Directive, Picker Dialogs & Media Form Fields

- [x] 3.1 Harden `FileDragDropDirective` in `libs/shared/ui/src/lib/file/file-drag-drop.directive.ts` (validate files before clearing existing single selection, guard child-element `dragleave` and require `'Files'` drag type, revoke object URLs in `DestroyRef`), remove unused duplicate copies under `libs/shared/sim/file` and `src/app/components/file-upload-*.component.ts`, and verify `npm exec nx -- run shared-ui:lint` passes.
- [x] 3.2 Update `MediaPickerDialog` in `libs/shared/ui` to accept optional `folderId` and `accept` in `PickerContext`, load initial ancestor breadcrumbs via `MEDIA_PICKER_SOURCE.folder(folderId)` with silent fallback to library root on 404, and add reusable `FolderPickerDialog` in `libs/shared/ui` allowing selection of any folder or library root; verify `npm exec nx -- run shared-ui:lint` passes.
- [x] 3.3 Build single-media `MediaUploadField` (`ui-media-upload`, `FormValueControl<string | null>`) in `libs/shared/ui` supporting drag-and-drop, device upload, library picker, immediate local preview with progress/processing/cancel, optional clearing without library deletion, `folderId`, `accept`, `maxSize` (`300 MiB`), initial `asset` display, asset-map reset coherence, and optional custom preview `ng-template`; verify `npm exec nx -- run shared-ui:lint` passes.
- [x] 3.4 Build multi-media `MediaGalleryField` (`ui-media-gallery`, `FormValueControl<string[]>`) in `libs/shared/ui` displaying the empty drop zone when empty, carousel + vertical 3-icon-button toolbar (upload, library pick, edit) when populated, and a responsive Attachment list editor (modal Dialog `>= md`, bottom Drawer `< md`) with drop zone/library addition, detachment, CDK drag-drop reordering, and preservation of existing video attachments; verify `npm exec nx -- run shared-ui:lint` and `npm exec nx -- build admin --configuration=production` pass.

## 4. Regenerate Maps Client & Standardize Games, Maps, and Media Details Forms

- [x] 4.1 Regenerate the Maps OpenAPI client via `npm exec nx -- run maps-data-access:generate-api` against the updated backend, confirm `Map` includes `stylesFolder`/`categoriesFolder`/`markersFolder` and `UpdateMapRequest` includes `stylesFolderId`/`categoriesFolderId`/`markersFolderId`, and verify `npm exec nx -- run maps-data-access:lint` passes.
- [x] 4.2 Add `Styles folder`, `Categories folder`, and `Markers folder` picker controls (with clear-to-root action) to `MapSettings` in `libs/maps/feature-editor` wired into the unified dirty-patch submission, and pass `map.stylesFolder?.id`, `map.categoriesFolder?.id`, and `map.markersFolder?.id` into style, category, and marker editors; verify `npm exec nx -- run maps-feature-editor:lint` passes.
- [x] 4.3 Replace bespoke image selection in `StyleEditorDialog` (raster-only `RASTER_IMAGE_ACCEPT`, required, `stylesFolder`), `CategoryEditorDialog` (optional, `categoriesFolder`, tinted `<maps-category-icon>` preview template), and `MarkerEditor` (`ui-media-gallery`, `markersFolder`, preserving existing video attachments); verify `npm exec nx -- run maps-feature-editor:lint` passes.
- [x] 4.4 Replace bespoke cover and banner selection in `GameFields`, `games/feature-create`, and `games/feature-editor` with `ui-media-upload` (`folderId = null`, required cover, optional banner), removing redundant `chooseCover`/`chooseBanner`/`removeBanner` dialog boilerplate; verify `npm exec nx -- run games-ui:lint`, `npm exec nx -- run games-feature-create:lint`, and `npm exec nx -- run games-feature-editor:lint` pass.
- [x] 4.5 Replace bespoke video cover controls in `MediaDetails` (`libs/media/feature-list`) with `ui-media-upload` bound to `mediaForm.previewAssetId` targeting `asset.folderId`; verify `npm exec nx -- run media-feature-list:lint` passes.

## 5. Media Library Full-List Drop Zone, Multi-File Upload & Folder Delete AlertDialog

- [x] 5.1 Enable `multiple` on the Media Library file input in `libs/media/feature-list` and dispatch one independent `uploadMediaMutation.mutate(...)` request per file; add an in-progress Cancel button to `MediaUploadCard` that calls `controller.abort()`; verify `npm exec nx -- run media-feature-list:lint` passes.
- [x] 5.2 Add a full-area external-file drop zone over `.media-content` in `libs/media/feature-list` that visually hides the grid/empty state while dragging OS files (`dataTransfer.types.includes('Files')`), restores it on drop/leave/window dragend without losing scroll position or interfering with CDK card-to-folder drag-and-drop, and dispatches one upload per dropped file into the current folder; verify `npm exec nx -- run media-feature-list:lint` passes.
- [x] 5.3 Update folder deletion confirmation in `libs/media/feature-list` to use Spartan `HlmAlertDialogImports` warning that maps using the folder as a default upload folder will be reset to the library root; verify `npm exec nx -- run media-feature-list:lint` passes.

## 6. Integration Verification & Documentation Sync

- [x] 6.1 Update `docs/frontend/data-access.md` and `docs/frontend/ui.md` for `MEDIA_UPLOAD_SOURCE`, `ui-media-upload`, `ui-media-gallery`, `FolderPickerDialog`, map default folders, and Media Library multi-file drop zone, then verify `node scripts/check-docs.mjs` and `git diff --check` pass.
- [x] 6.2 Run full backend build/tests (`dotnet test`) and affected frontend lint + production builds (`npm exec nx -- build admin --configuration=production` and `npm exec nx -- build web --configuration=production`) and verify all checks succeed.

## Workflow follow-up

- Archive the change after implementation and review requirements are satisfied.
- Verify the archived result.