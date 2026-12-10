# Proposal

## Why

Administrators currently have to leave editing forms, upload files in the Media Library, and return to pick assets via separate dialog buttons—while the Media Library itself only accepts one file at a time through a hidden file input. Introducing reusable drag-and-drop upload/picker form fields, map-level default upload folders, standardized single and multi-media inputs across admin forms, and multi-file drag-and-drop in the Media Library removes repetitive navigation and streamlines content authoring.

## What Changes

- **Reusable media upload and library-picker form fields (`@pinveria/shared/ui` & `@pinveria/shared/util`)**:
  - Introduce an injectable upload contract token (`MEDIA_UPLOAD_SOURCE`) in `@pinveria/shared/util`, implemented by an adapter in `@pinveria/media/data-access` over `HttpClient` events and provided at the admin application root, returning an `Observable` discriminated union of upload status/progress, processing, completed asset, and formatted error.
  - Extend `MEDIA_PICKER_SOURCE` and `MediaPickerDialog` so the picker can open directly inside a target `folderId` (with full ancestor breadcrumbs and silent fallback to root if deleted), filter by accepted MIME types, and support a folder-selection mode (`FolderPickerDialog` / folder mode).
  - Build a Signal Forms `FormValueControl<string | null>` single-media field supporting drag-and-drop (using the existing `FileDragDropDirective` with fixed drag-leave/validation/cleanup behavior), device file upload, library selection, immediate local preview with upload/processing progress and cancellation, optional clearing (without deleting the library asset), initial asset display, optional `folderId` destination (defaulting to root), customizable preview sizing/template, and backend-aligned `300 MiB` max file size.
  - Build a Signal Forms `FormValueControl<string[]>` multi-media gallery field for marker media: shows the standard drop zone when empty, switches to a carousel with a vertical 3-icon-button toolbar (upload from device, choose from library, edit list) when items exist, and opens a responsive management surface (modal Dialog on desktop, bottom Drawer on mobile) listing items via Spartan `HlmAttachment` with drag-and-drop/library additions, detachment, and CDK drag-and-drop reordering while preserving existing video attachments.
- **Map default media folders (Backend + Admin)**:
  - Persist three optional nullable default folder references on `Map`: `StylesFolderId`, `CategoriesFolderId`, and `MarkersFolderId` (`FK -> MediaFolders.Id`, `ON DELETE SET NULL`), added via an explicit EF Core migration.
  - Expose nullable `{ id, name }` summaries (`stylesFolder`, `categoriesFolder`, `markersFolder`) on management `MapDto` (omitted from public map DTOs) and accept `stylesFolderId`, `categoriesFolderId`, and `markersFolderId` in `PATCH /games/{gameId}/maps/{mapId}` under JSON Merge Patch semantics with folder existence validation.
  - Regenerate the Maps frontend OpenAPI client and add three folder picker fields to the map editor's `Settings & Tools` form.
- **Standardize admin media inputs**:
  - Replace bespoke image picker controls with the new form field across game cover/banner, map style source image (raster-only, using `map.stylesFolder`), category/group icons (using `map.categoriesFolder` with tinted icon preview), marker photographs (using the multi-media field with `map.markersFolder`), and video covers in `MediaDetails` (using `asset.folderId`).
  - Clean up unused temporary/duplicate `sim` file-upload example files if they are no longer needed, keeping `@pinveria/shared/ui` as the single source for `FileDragDropDirective`.
- **Media Library full-list drop zone, multi-file upload & folder deletion warning**:
  - Add a full-area file drop zone over the Media Library content region that visually hides the folder/file grid while dragging external files and restores it on drop or drag leave.
  - Enable multi-file selection in both the upload button (`multiple`) and the drop zone, dispatching one independent upload request per file through the existing TanStack mutation workflow (plus an in-progress cancel button on upload cards).
  - Use a Spartan `AlertDialog` for folder deletion confirmation that warns administrators that maps using the folder as a default upload folder will reset to the library root, and invalidate cached maps on folder deletion.

### Out of Scope

- Backend batch-upload endpoints (multi-file uploads intentionally dispatch separate `POST /media/assets` requests per file).
- Automatic deletion of replaced or detached library assets.
- Uploading or attaching new videos in the marker editor (existing video attachments remain visible, detachable, and preserved).
- Public web (`apps/web`) UI or public API contract changes (`PublicMapDetailsDto` omits admin folder settings).
- Frontend unit/E2E test authoring (deferred per project verification policy unless explicitly requested).

## Capabilities

### New Capabilities

- `admin-media-field`: Reusable drag-and-drop media upload and library-picker Signal Forms controls (single asset and multi-asset gallery with carousel and responsive Attachment list editor), injectable upload/picker source tokens, folder-aware picker navigation, upload progress/cancellation, and backend-aligned file validation.

### Modified Capabilities

- `maps`: Persist and expose optional default media folders (`stylesFolder`, `categoriesFolder`, `markersFolder`) on management map resources, validate and update them via `PATCH /games/{gameId}/maps/{mapId}`, reset references to `null` when a referenced empty folder is deleted, and migrate existing databases explicitly.
- `admin-maps`: Configure map default folders in `Settings & Tools`, pass those folders to style/category/marker media fields, standardize style and category icon inputs on the single media field, and upgrade marker photographs to the multi-media gallery field with responsive Attachment list editing.
- `admin-games`: Standardize game cover and banner selection/upload on the shared drag-and-drop media form field.
- `admin-media-library`: Support multi-file selection and full-list drag-and-drop overlay uploading via independent per-file requests, use Spartan `AlertDialog` with map-default reset notice on folder deletion, and standardize video cover editing in `MediaDetails` on the shared media field.

## Impact

- **Backend (`Pinveria.Domain`, `Pinveria.Application`, `Pinveria.Infrastructure`, `Pinveria.Api`, `tests`)**: `Map` entity, EF Core `MapConfiguration` + new migration, `MapDto` / `UpdateMap` / `UpdateMapRequest` / validators / OpenAPI schema, and backend integration tests for map default folders and folder deletion `SET NULL`.
- **Frontend shared libraries (`libs/shared/util`, `libs/shared/ui`)**: `MEDIA_UPLOAD_SOURCE`, extended `MEDIA_PICKER_SOURCE`, hardened `FileDragDropDirective`, folder-aware `MediaPickerDialog` + `FolderPickerDialog`, single and multi-media `FormValueControl` components.
- **Frontend media (`libs/media/data-access`, `libs/media/feature-list`)**: `MediaUploadAdapter`, extended `MediaPickerAdapter`, full-list drop zone + multi-file upload + upload cancel, Spartan `AlertDialog` for folder deletion, and `MediaDetails` video cover standardization.
- **Frontend games & maps (`libs/games/ui`, `libs/games/feature-create`, `libs/games/feature-editor`, `libs/maps/data-access`, `libs/maps/feature-editor`, `apps/admin`)**: Regenerated Maps API models, `MEDIA_UPLOAD_SOURCE` provider and cross-domain cache invalidation in `app.config.ts`, `GameFields`, `MapSettings`, `StyleEditorDialog`, `CategoryEditorDialog`, and `MarkerEditor`.