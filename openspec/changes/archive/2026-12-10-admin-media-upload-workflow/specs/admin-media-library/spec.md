# Spec Delta

## MODIFIED Requirements

### Requirement: Upload one file with an immediate progress card

File selection and drag-and-drop SHALL accept one or multiple files per upload action into the current folder and dispatch one independent upload request per file. A temporary card SHALL appear immediately for each file, show transfer percentage when measurable, show Processing after all bytes are sent until the server responds, and allow cancelling an in-progress transfer. Editing SHALL remain disabled until success. Each successful response SHALL replace its temporary identity with authoritative asset data.

#### Scenario: Upload multiple files independently

- **WHEN** an operator selects or drops three files in the current folder
- **THEN** three separate upload requests start concurrently and three independent progress cards appear immediately
- **AND** one failed upload does not cancel or block the other files

#### Scenario: Separate transfer from processing

- **WHEN** file transfer reaches 100 percent before the response arrives
- **THEN** the card shows Processing with an activity indicator and no invented processing percentage
- **AND** state is understandable without hovering over a tooltip

#### Scenario: Cancel an active upload card

- **WHEN** the operator cancels an in-progress upload card
- **THEN** the underlying HTTP upload request is aborted and the temporary card is dismissed without modifying the folder listing

#### Scenario: Complete admission

- **WHEN** the server returns the committed asset
- **THEN** the pending card is reconciled without a duplicate asset card
- **AND** the returned server ID and metadata become available for editing

### Requirement: Choose an optional video cover

Videos SHALL use the shared drag-and-drop media upload and library-picker form field (targeting the video's current folder, or library root when at root) to upload a new image or select an existing library image as a cover and clear that selection. Without a cover the grid SHALL show a video icon; the details panel SHALL provide a video player. Automatic frame extraction SHALL NOT occur.

#### Scenario: Select or clear a cover

- **WHEN** an operator saves a selected image or clears a video's cover
- **THEN** the update supplies the image ID or explicit null respectively
- **AND** neither operation deletes an image or replaces video bytes

#### Scenario: Upload a video cover into the video folder

- **WHEN** an operator drops or selects an image file from the device in the video cover field
- **THEN** the image uploads into the video's current folder (or library root if the video is at root) with progress and cancel support
- **AND** saving binds the committed image ID without deleting any previous cover asset

### Requirement: Delete one item with confirmation

Deletion SHALL require confirmation and operate on one item at a time. Folder deletion SHALL present an alert dialog explicitly warning that maps configured with this folder as a default upload folder will be reset to the library root. The item SHALL remain in cached listings until the server confirms deletion. A failed request SHALL keep the item visible and show an error toast without detaching resources. Bulk and recursive deletion SHALL NOT be offered.

#### Scenario: Refuse an in-use file

- **WHEN** the server rejects confirmed deletion because an asset is referenced
- **THEN** the item remains visible and a conflict toast explains the refusal

#### Scenario: Warn about map default folder reset before deleting a folder

- **WHEN** an operator initiates deletion of a folder
- **THEN** an alert dialog asks for confirmation and states that any maps using this folder as a default folder will be reset to the library root
- **AND** confirming deletion removes the empty folder and refreshes affected map caches

## ADDED Requirements

### Requirement: Drag files over the library listing to upload

Dragging external files over the media library listing area SHALL visually hide the folder and file grid and display a full-area drop zone. Dropping files SHALL restore the listing and start an independent upload request per valid file into the current folder. Leaving the drop area or cancelling the drag SHALL restore the listing without losing scroll position or interfering with internal card-to-folder drag-and-drop.

#### Scenario: Drag external files into the library and drop

- **WHEN** the operator drags one or more files from the operating system over the library content area
- **THEN** the folder and file grid hides and a full-area drop zone appears
- **WHEN** the operator drops the files onto the drop zone
- **THEN** the listing returns immediately with one upload progress card per dropped file targeting the current folder

#### Scenario: Drag external files away without dropping

- **WHEN** the operator drags external files over the library content area and moves them outside the area or cancels with Escape
- **THEN** the drop zone hides and the folder and file listing is restored in place without triggering any upload

#### Scenario: Internal item dragging does not activate the file drop zone

- **WHEN** the operator drags a media card within the library to move it into a folder
- **THEN** the full-area file upload drop zone does not appear and internal folder drop targets continue to function normally