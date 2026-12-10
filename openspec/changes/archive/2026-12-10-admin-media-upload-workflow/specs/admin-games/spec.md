# Spec Delta

## MODIFIED Requirements

### Requirement: Choose a library image

Game editors SHALL use the shared drag-and-drop media upload and library-picker form field (targeting the library root) with a preview for cover and banner. Operators SHALL be able to upload an image directly from the device or choose an existing library image through the folder-aware picker. Videos and folders SHALL NOT be selectable. Banner SHALL be optional and removable; cover SHALL remain required. Inputs SHALL bind `coverId` and `bannerId`, and replacing or removing an image SHALL NOT delete the previously referenced library asset.

#### Scenario: Cancel selection

- **WHEN** the operator cancels the image picker or aborts an in-progress device upload
- **THEN** the current editor selection remains unchanged

#### Scenario: Choose a banner

- **WHEN** the operator chooses a library image as banner
- **THEN** its preview appears and it is saved independently of the cover
- **AND** removing the banner does not delete its library asset

#### Scenario: Upload a cover or banner from device

- **WHEN** the operator drops or selects an image file from the device into the cover or banner field
- **THEN** the file uploads to the library root with immediate local preview, progress, and cancel support
- **AND** upon completion the committed asset binds to `coverId` or `bannerId` without deleting any previously assigned library image