# admin-media-field Specification

## Purpose

Provide reusable drag-and-drop media upload and library-picker form fields for administration forms so operators can upload files directly into a target folder, browse existing assets, monitor or cancel transfers, and manage single or multi-asset selections consistently.

## ADDED Requirements

### Requirement: Upload or select a single media asset in a form field

The single-media form field SHALL participate in form value binding, dirty/touched tracking, disabled state, and validation. When empty, it SHALL render a drag-and-drop drop zone with actions to upload from the device or choose from the media library. When an initial asset is provided, it SHALL display that asset preview immediately. Previews SHALL support `contain` (default, rendering a blurred placeholder or image backdrop behind the uncropped asset) and `cover` fit modes, and icon-only actions SHALL expose tooltips.

#### Scenario: Render empty drop zone

- **WHEN** the field initializes without an assigned media asset
- **THEN** the control displays a drop zone accepting dragged files together with buttons to upload from the device and choose from the library

#### Scenario: Render an existing media asset

- **WHEN** the field initializes with an existing media asset from the edited record
- **THEN** the control displays the asset preview immediately (with a blurred backdrop in `contain` mode or cropped fill in `cover` mode) rather than an empty drop zone

### Requirement: Stream upload progress with immediate preview and cancellation

When a valid file is dropped or chosen from the device, the field SHALL display a local preview immediately, report transfer progress and server processing state, and offer a cancel action during transfer. On completion, the field SHALL bind the committed server asset identifier and replace the local preview with the server asset.

#### Scenario: Upload a file with progress and processing states

- **WHEN** the operator drops or selects a valid image file
- **THEN** a local preview appears immediately with an upload progress indicator and a cancel button
- **AND** once bytes finish transferring, a processing state is shown until the server returns the committed asset
- **AND** on completion the field value updates to the committed asset identifier and marks the field dirty

#### Scenario: Cancel an in-progress upload

- **WHEN** the operator cancels an active upload before completion
- **THEN** the in-flight upload request is aborted
- **AND** the field restores the prior committed selection (or empty drop zone) without changing the form value

#### Scenario: Handle upload failure

- **WHEN** the server or network rejects an upload
- **THEN** the field displays an understandable error message and leaves the previous committed value intact
- **AND** the operator can retry, choose another file, or pick from the library

### Requirement: Replace or clear a selected asset without deleting library files

Once a media asset is selected, the field SHALL allow replacing it by dragging a new file, uploading from the device, or picking from the library. When the field is optional, it SHALL allow clearing the selection via a close (`X`) icon action. Replacing or clearing SHALL NOT delete the previously selected asset from the media library.

#### Scenario: Replace an existing selection

- **WHEN** the operator uploads a new file or picks another library image while an asset is already selected
- **THEN** the field updates to the new asset identifier and preview
- **AND** the previously referenced asset remains in the media library

#### Scenario: Clear an optional field versus a required field

- **WHEN** the field is optional and has a selected asset
- **THEN** a clear action removes the preview, sets the field value to null or empty, and marks the field dirty without deleting the library file
- **WHEN** the field is required
- **THEN** no clear action is offered to empty the selection

### Requirement: Target a configured destination folder and open the picker there

The field SHALL accept an optional destination folder identifier. Device uploads SHALL target that folder, or the library root when omitted or null. Opening the library picker from the field SHALL start in that destination folder with full ancestor breadcrumbs, falling back silently to the library root if the folder no longer exists.

#### Scenario: Upload into a configured folder

- **WHEN** a destination folder identifier is supplied and the operator uploads a file
- **THEN** the upload request specifies that destination folder and the committed asset appears in that folder

#### Scenario: Upload to library root by default

- **WHEN** no destination folder identifier is supplied or it is null
- **THEN** the upload request targets the library root

#### Scenario: Open the library picker inside the destination folder

- **WHEN** the operator chooses from the library while a destination folder identifier is configured
- **THEN** the picker opens inside that folder showing full ancestor breadcrumbs so the operator can navigate up to any parent or the library root
- **AND** if the configured folder returns not found, the picker falls back to the library root without blocking selection

### Requirement: Validate file size and accepted formats consistently with the backend

The field SHALL validate dropped and device-selected files against the configured maximum byte size (defaulting to 300 MiB) and accepted MIME types before starting an upload. Invalid files SHALL display a clear error without clearing an already selected valid asset.

#### Scenario: Reject an oversized or unsupported file

- **WHEN** the operator drops a file exceeding 300 MiB or an unsupported format (such as SVG on a raster-only field)
- **THEN** no upload request is sent, a validation error is displayed, and any existing valid selection remains intact

### Requirement: Manage multi-asset image galleries with carousel and responsive editor

The multi-media form field SHALL bind an ordered list of asset identifiers (supporting images and videos when accepted). When empty, it SHALL render the standard drop zone with upload and library actions. When one or more attachments or active uploads exist, it SHALL render committed assets and in-progress uploads directly as slides in a carousel (with `contain` blurred backdrops or `cover` fit and a top-right close button to detach an asset or cancel an upload) beside a vertical column of three tooltipped icon buttons: upload from device, choose from library, and edit media.

#### Scenario: Transition from empty drop zone to carousel

- **WHEN** the operator drops, uploads, or picks the first media item on an empty multi-media field
- **THEN** the drop zone transitions into the media carousel showing the active upload or selected asset slide with the vertical three-button action bar on the right

#### Scenario: Add images directly from the carousel toolbar

- **WHEN** the operator activates the upload or library-pick icon button beside the carousel (or drops files onto the carousel)
- **THEN** uploaded or chosen media items append directly as slides in the carousel without duplicates, showing immediate upload progress and cancellation on uploading slides and top-right removal on committed slides

### Requirement: Edit multi-asset order and membership in a responsive dialog or drawer

Activating the edit action on the multi-media field SHALL open a modal dialog on wide viewports and a bottom drawer on narrow viewports. The editor SHALL provide upload drop zone and library-pick controls alongside a full-width attachment list supporting detachment and animated drag-and-drop reordering with placeholder feedback while preserving image and video attachments.

#### Scenario: Reorder and detach items in the gallery editor

- **WHEN** the operator drags a full-width attachment row to a new position or removes an item
- **THEN** the ordered identifier list updates immediately and marks the field dirty
- **AND** detached items are removed from the list without deleting their library files

#### Scenario: Preserve existing video attachments

- **WHEN** a record includes video attachments alongside images
- **THEN** videos remain represented in the carousel and attachment list, can be added, reordered, or detached, and are preserved in order

### Requirement: Provide a reusable folder picker for choosing library folders

Administration SHALL provide a reusable folder-selection dialog backed by the shared media source so features outside the media library can select a library folder or the library root with folder navigation, search, and ancestor breadcrumbs.

#### Scenario: Select a folder or root

- **WHEN** an operator browses nested folders in the folder picker and confirms the current folder
- **THEN** the dialog returns the selected folder summary (or null for library root) without performing any move mutation
