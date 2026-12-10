# Spec Delta

## MODIFIED Requirements

### Requirement: Create styles from library images

Add style SHALL collect a name, background color and one committed raster image through the shared media upload/picker form field targeting the map's configured `stylesFolder` (or library root when unset), and submit the existing style creation contract. Names SHALL be trimmed to 1..200 characters; colors SHALL accept #RGB or #RRGGBB. Sources SHALL be supported raster images (JPEG, PNG, WebP, or AVIF, excluding SVG) of any dimensions or aspect ratio admitted by the library, rendered centered at `(0, 0)` with uniform scaling and no distortion. The server SHALL remain authoritative for compatibility and conflicts.

#### Scenario: Attach and await processing

- **WHEN** a valid square or rectangular raster image is uploaded directly or chosen from the library and the style is created
- **THEN** the uploaded file is saved to the map's `stylesFolder` (or root if unset), the returned map updates the list, and the creation dialog closes without any stretch-distortion warning
- **AND** the new style follows live server processing updates without fabricated progress
- **AND** the existing displayed style remains selected while it is available

#### Scenario: Reject or cancel creation

- **WHEN** creation is cancelled
- **THEN** no style mutation is sent
- **WHEN** the source is incompatible (such as SVG) or the server rejects the request
- **THEN** input is retained and the error is explained
- **AND** pending submission prevents duplicate requests

### Requirement: Manage category and group metadata

The Categories header SHALL offer creation of a group or category. Group menus SHALL offer add category, edit and delete; category menus SHALL offer edit and delete. Forms SHALL support names, optional icons through the shared media upload/picker form field targeting the map's configured `categoriesFolder` (or library root when unset) with tinted icon preview, color for both kinds, a `Published` switch (`hlm-switch`, defaulting to unchecked/`draft` on creation and reflecting current status on edit), and category destination group. In the category destination group select dropdown, groups with `status === 'draft'` SHALL display a `Draft` badge next to their name (and no badge when `published`). Save SHALL submit changed fields only; unchanged editing SHALL send no PATCH.

#### Scenario: Create a category without a group

- **WHEN** a map has no groups and the operator chooses Add category
- **THEN** the interface explains that a group is required and provides a group-creation action
- **AND** it does not invent or silently create a default group

#### Scenario: Create edit and clear an icon

- **WHEN** valid creation or editing (including uploading or picking an icon and setting or toggling the `Published` switch) is saved
- **THEN** any newly uploaded icon is saved into the map's `categoriesFolder` (or root if unset), the server result updates the tree (including any `Draft` badge), and the dialog closes after success
- **AND** icons can be omitted on creation or explicitly cleared during editing without deleting library assets

#### Scenario: Reject or cancel a form

- **WHEN** submission fails validation, uniqueness checks or transport
- **THEN** entered values remain available and the failure is explained
- **WHEN** the operator cancels
- **THEN** no mutation is sent
- **AND** pending submission prevents duplicate requests

### Requirement: Manage marker photographs

The editor SHALL label the attachment section `Media` and use the shared multi-media form field targeting the map's configured `markersFolder` (or library root when unset) for library images and videos. When no media are attached, the field SHALL display a drag-and-drop drop zone with upload and library-picker actions. When one or more attachments or active uploads exist, it SHALL display committed assets and in-progress uploads directly as slides in an accessible manually controlled carousel (with top-right remove/cancel actions and blurred `contain` backdrops) beside a vertical column of three tooltipped icon buttons: upload from device, choose from library, and edit media. Activating edit SHALL open a modal dialog on desktop and a bottom drawer on narrow screens displaying attachments as full-width reorderable rows (via animated drag-and-drop) with upload drop zone, library picker, and detachment actions. Detachment SHALL NOT delete library assets.

#### Scenario: Edit an ordered gallery

- **WHEN** an operator uploads or picks media items and reorders or detaches items (from the carousel or the edit dialog/drawer) and saves
- **THEN** newly uploaded media files are saved to the map's `markersFolder` (or root if unset) and the ordered attachment IDs are persisted without duplicates, library deletion, or loss of image or video attachments
- **AND** empty and single-item states remain usable without meaningless navigation

#### Scenario: Edit marker gallery across viewports

- **WHEN** the operator opens the gallery editor on desktop or mobile (including inside fullscreen)
- **THEN** desktop renders a modal dialog and narrow screens render a bottom drawer with accessible focus and dismissal
- **AND** closing the gallery editor returns updated attachments to the marker draft without discarding unsaved marker fields

### Requirement: Rename the map from Settings and Tools

Settings & Tools SHALL offer a unified map metadata form with labelled `Map name` and `Map slug` inputs, a `Published` switch (`hlm-switch`), optional default media folder selectors (`Styles folder`, `Categories folder`, and `Markers folder`) backed by the reusable folder picker, and a single form-level `Save changes` submit button (without per-input inline save buttons). Names SHALL contain 1..200 trimmed characters. Only changed valid metadata (`name`, `slug`, `status`, `stylesFolderId`, `categoriesFolderId`, `markersFolderId`) SHALL be sent in a single PATCH request on submit; unchanged submission SHALL send no PATCH and the submit button SHALL be disabled when the form is pristine or pending. Failures SHALL preserve input and explain the error; pending saves SHALL prevent duplicate submission.

#### Scenario: Save a map name in the editor

- **WHEN** the operator edits map name, slug, default folders, and/or the `Published` switch in Settings & Tools and submits `Save changes`
- **THEN** a single PATCH with only the changed fields is sent and the returned values appear in the form, breadcrumbs, header publish button state, and affected map views and survive reload
- **AND** style selection, map geometry and marker editing remain intact

#### Scenario: Configure and clear default media folders

- **WHEN** the operator picks a library folder for `Styles folder`, `Categories folder`, or `Markers folder` and saves
- **THEN** the folder name is displayed in Settings & Tools and subsequent uploads and picker launches in style, category, and marker editors target the corresponding configured folder
- **WHEN** the operator clears a configured folder back to library root and saves
- **THEN** the PATCH sends `null` for that folder field and subsequent uploads default to the library root

#### Scenario: Retain a name draft

- **WHEN** the operator edits fields in Settings & Tools and switches sections or hides and restores the panel
- **THEN** the unsaved form values remain available without a write
- **AND** import controls and other future tools are absent

#### Scenario: Reject or skip a save

- **WHEN** the name or slug is invalid, a save fails, or trimmed name, trimmed slug, status, and default folder identifiers are all unchanged
- **THEN** invalid input blocks submission, failure retains input with an accessible error, and unchanged input sends no PATCH