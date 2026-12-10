# admin-maps Specification

## Purpose

Let administrators manage game-owned maps through an independent feature embedded in the game editor, with modal actions and clear snapshot state.

## Requirements

### Requirement: Browse game maps

The Maps page SHALL display every map of the routed game in server order, showing name, publication status badge (`Published` or `Draft`), preview, style count and previews, createdAt and updatedAt. Missing previews SHALL have neutral fallbacks. No Main badge, pending-first-style dimension label, logical dimension readout, or fabricated category/marker counts SHALL appear.

#### Scenario: Open and reload the list

- **WHEN** an operator opens or reloads /games/{gameId}/maps
- **THEN** that game's full list loads with each map's `Published` or `Draft` status badge, dates and available style previews without map-level logical dimension labels
- **AND** empty, loading and request-failure states are distinct, with creation and error retry actions as applicable

### Requirement: Create maps in a modal

The page SHALL offer Add map in the workspace header. Its modal SHALL require a trimmed name and client-supplied slug of 1..200 characters each, matching backend validation, and offer a `Published` switch (`hlm-switch`) that defaults to unchecked (`draft`), without width or height inputs. Successful creation SHALL close the modal and display the persisted blank map with the chosen status.

#### Scenario: Create a draft or published map

- **WHEN** an operator submits valid name and slug with the `Published` switch left unchecked (or toggled on)
- **THEN** the create request sends `status: 'draft'` (or `'published'`) and the created map appears in the list with the corresponding status badge

#### Scenario: Failed or cancelled creation

- **WHEN** creation fails validation, conflicts with an existing name or game-scoped slug, or encounters a transport error
- **THEN** the modal preserves input (including the switch state) and explains the failure
- **AND** cancellation sends no mutation and duplicate submission is prevented while pending

### Requirement: Rename maps in a modal

Each map SHALL offer editing in a modal with editable name, slug, and `Published` switch (`hlm-switch`) fields, without read-only logical dimension or pending-first-style labels. Saving SHALL send only changed mutable values (including `status` when toggled) and display authoritative returned data. An unchanged form SHALL NOT send an empty PATCH.

#### Scenario: Save and reject renames

- **WHEN** an operator saves a valid changed name, slug, or publication status
- **THEN** the modal closes after success and the list shows the returned name, status badge, and updatedAt
- **AND** a rejected save preserves input and explains the error without losing another successful change

### Requirement: Publish a map and its draft changes from the map editor header

The map editor workspace header SHALL replace `Back to maps` with a button targeting `POST /games/{gameId}/maps/{mapId}/publish`. It SHALL show enabled `Publish` when the map is `draft`, and `Publish changes` when the map is `published` (enabled only while at least one group, category, or marker is `draft`). Activating it SHALL optimistically set `status: 'published'` in map, group, category, and marker caches without refetching, and roll back on error.

#### Scenario: Publish a draft map from the header

- **WHEN** an operator opens a map with `status === 'draft'` and activates `Publish` in the workspace header
- **THEN** `POST /games/{gameId}/maps/{mapId}/publish` is sent, the map and all of its groups, categories, and markers optimistically reflect `published` status in cache, and upon error their previous cached statuses are restored

#### Scenario: Publish draft content changes on a published map

- **WHEN** a map has `status === 'published'` and at least one group, category, or marker on the map has `status === 'draft'`
- **THEN** the header button shows `Publish changes` and is enabled
- **AND** activating it optimistically marks all draft content on the map as `published` in cache without refetching and disables `Publish changes`

#### Scenario: Disable publish action when nothing is in draft

- **WHEN** a map and all of its category groups, categories, and markers have `status === 'published'`, or required map/category/marker data is loading, failed, or a publish request is pending
- **THEN** the header button is disabled

### Requirement: Confirm map deletion

Deletion SHALL require a modal confirmation naming the map and describing cascading removal of styles, groups, categories and markers while retaining library media. The map SHALL remain visible until server success and remain available on failure.

#### Scenario: Cancel or confirm deletion

- **WHEN** the operator cancels confirmation
- **THEN** no DELETE is sent
- **WHEN** confirmed deletion succeeds
- **THEN** only the deleted map is removed from the displayed list and caches

### Requirement: Keep processing status as a snapshot

The standalone map list SHALL show style status from its loaded HTTP snapshot without opening sockets, polling, status-triggered requests or automatic focus/reconnect refreshes. Known mutation results and updates already received by an active editor SHALL reconcile existing cached map data without starting a list subscription.

#### Scenario: Processing continues elsewhere

- **WHEN** a listed style is queued or processing and no editor subscription is active
- **THEN** elapsed time, window focus and reconnect do not trigger requests to discover progress
- **AND** the list does not imply live progress or completion

### Requirement: Accessible responsive map management

Map management SHALL follow the existing administration appearance, work on narrow screens and support keyboard use, labelled controls, dialog focus management, visible validation errors and pending submission states. The map list SHALL offer functional editor navigation.

#### Scenario: Use a modal with a keyboard

- **WHEN** an operator opens and closes a map modal using the keyboard
- **THEN** focus is contained while open and returns to its trigger after closure
- **AND** all inputs and actions remain reachable on narrow screens

#### Scenario: Open a map editor

- **WHEN** an operator selects Open editor for a map
- **THEN** its dedicated editor opens within the administration shell
- **AND** direct navigation, refresh and browser history identify the same game and map

### Requirement: Present the map editing workspace

The editor SHALL show the routed map with styles and a category tree in the existing left panel and a central interactive viewer. It SHALL collect each marker's active draft levels in order (`marker`, `category`, `group`) when the marker, its category, or its category group has `status === 'draft'`, and pass them to the viewer for corner-dot (`#F59E0B` > `#0EA5E9` > `#8B5CF6`) and multi-level tooltip rendering. It SHALL retain shell navigation and breadcrumbs, distinguish map loading/missing/failure and style empty/not-ready states, and keep category and marker loading/errors local. Marker editing SHALL use a bottom drawer on narrow screens and a right-side sheet on wide screens.

#### Scenario: Open and resize the workspace

- **WHEN** the operator opens a map on desktop
- **THEN** styles and categories appear in the same left panel beside the map and draft markers/categories/groups reflect their draft state on the canvas
- **WHEN** the viewport becomes narrow
- **THEN** a named panel toggle exposes both sections and all controls and dialogs remain reachable

#### Scenario: Recover from a request failure

- **WHEN** the map request fails
- **THEN** the appropriate error or missing-resource state appears with explicit retry when recoverable
- **WHEN** only category or marker retrieval fails
- **THEN** its local error offers retry while loaded styles and the viewer remain usable

#### Scenario: Resize an open marker editor

- **WHEN** the screen crosses the editor breakpoint with unsaved marker values
- **THEN** the appropriate drawer or sheet presents the same draft without data loss or duplicate submission

### Requirement: Browse and select map styles

The editor styles panel SHALL show server order, source preview, name, dimensions, current processing status and the server-derived default indicator. Processing cards SHALL show an accessible progress bar and server percentage; queued cards SHALL show waiting state, and failed cards SHALL expose safe error information. Ready-style selection SHALL stay synchronized between panel and viewer without changing the server default.

#### Scenario: Select a ready style

- **WHEN** the operator selects a ready style from the panel or viewer
- **THEN** both controls identify that style and the viewer displays its tiles
- **AND** no mutation or camera reset occurs

#### Scenario: Inspect unfinished styles

- **WHEN** a style is queued, processing or failed
- **THEN** it remains listed with its current status but cannot become the displayed tile layer
- **AND** processing percentages come from the server without simulated advancement or polling

#### Scenario: Finish processing

- **WHEN** a style becomes ready while the editor is open
- **THEN** its tiles become selectable and the server default is reconciled
- **AND** an existing valid ready selection and camera are preserved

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

### Requirement: Edit style metadata

Each style SHALL allow editing its name and background color through the existing PATCH endpoint, regardless of processing status. Only changed mutable fields SHALL be submitted; unchanged submission SHALL send no PATCH. Source replacement SHALL NOT be offered. Default and ordering actions SHALL be separate from the metadata form.

#### Scenario: Save metadata

- **WHEN** valid changed metadata is saved
- **THEN** the authoritative returned style updates the panel and any active viewer background
- **AND** source, tile imagery, order and viewport remain unchanged

#### Scenario: Reject metadata

- **WHEN** an edit is rejected for a duplicate name, validation or transport failure
- **THEN** the form preserves input and presents the error
- **AND** optimistic changes are rolled back without overwriting another successful operation

### Requirement: Confirm style deletion

Style deletion SHALL require confirmation naming the style and explaining that library media and map content remain. The style SHALL remain visible until server success. Success SHALL reconcile map caches and default selection; failure SHALL preserve the style and report an error.

#### Scenario: Delete the active or final style

- **WHEN** confirmed deletion of the active style succeeds
- **THEN** the viewer selects the surviving default without moving its camera
- **WHEN** no ready styles remain
- **THEN** the no-ready-style or empty-style state is shown
- **AND** the coordinate space and map content remain intact

#### Scenario: Cancel or fail deletion

- **WHEN** confirmation is cancelled
- **THEN** no DELETE is sent
- **WHEN** deletion fails
- **THEN** the style remains available and an error is shown

### Requirement: Choose a default style explicitly

Ready style cards SHALL offer a labelled Make default action and identify the returned effective default. Non-ready styles SHALL NOT offer an enabled default action. Default changes SHALL retain the current displayed ready style and camera. Pending submission SHALL prevent duplicate/conflicting mutations and failures SHALL preserve state with an error.

#### Scenario: Persist a default choice

- **WHEN** an administrator makes another ready style default
- **THEN** the returned default indicator and affected cached previews update, reload retains it, and current local viewer selection remains unchanged

#### Scenario: Reject a default mutation

- **WHEN** the server rejects or fails the action
- **THEN** the prior default remains indicated and an accessible error is shown

### Requirement: Reorder styles through card handles

The styles panel SHALL allow drag ordering through a labelled drag-handle button on each card. Dragging SHALL start only from the handle, and dropping SHALL persist the full ordered ID list. All processing states SHALL participate. Reordering SHALL preserve default, local selection and camera. An equivalent keyboard operation SHALL be available.

#### Scenario: Drop and reload

- **WHEN** an administrator drags a card handle to another position
- **THEN** the order saves and survives reload without selecting the dragged style or changing default

#### Scenario: Handle failed or unchanged drops

- **WHEN** a save fails or a card is dropped without changing order
- **THEN** failure restores the authoritative order and shows an error; an unchanged drop sends no mutation

#### Scenario: Use keyboard ordering

- **WHEN** an administrator operates the provided keyboard ordering controls
- **THEN** the same persisted order can be produced without pointer dragging

#### Scenario: Preserve card interactions

- **WHEN** an administrator clicks card actions or selects the card away from its handle
- **THEN** the intended action occurs without starting a drag

### Requirement: Subscribe only for active editor maps

An active editor SHALL subscribe to its map notifications and obtain current HTTP state. Reconnect SHALL restore group membership and reconcile current state. Leaving the editor or changing map SHALL release the previous membership and reject its late work. Processing completion SHALL NOT end membership. No connection SHALL remain active without consumers.

#### Scenario: Open and switch maps

- **WHEN** an operator opens an editor and then navigates to another map or leaves
- **THEN** notifications are registered before joining and reading the map
- **AND** the old subscription is released and cannot modify the new editor

#### Scenario: Reconnect or fail connection

- **WHEN** the connection reconnects
- **THEN** the editor rejoins its map and reconciles HTTP state before reporting live synchronization
- **WHEN** initial connection or subsequent recovery fails
- **THEN** HTTP-loaded data remains usable with a visible stale/reconnecting state and a recovery action
- **AND** connection failure does not mark styles failed

### Requirement: Reconcile live map changes safely

Notifications SHALL update existing map detail and list caches without a separate resource store. Percentage ticks SHALL NOT trigger HTTP reads. Initial loading, reconnect, lifecycle completion and ambiguous overlaps SHALL reconcile HTTP state without polling. Stale responses and events SHALL NOT resurrect deleted resources, regress accepted lifecycle state or overwrite newer metadata or successful mutations.

#### Scenario: Receive events during reads and edits

- **WHEN** notifications overlap initial loading, metadata edits or mutation responses
- **THEN** received events are reconciled with the response without losing newer accepted fields
- **AND** ambiguous state triggers a scoped reconciliation rather than guessing or invalidating unrelated domains

#### Scenario: Receive obsolete attempt progress

- **WHEN** a delayed tick belongs to an obsolete processing attempt
- **THEN** it does not override the current attempt
- **AND** uncertainty about attempt identity is resolved through current HTTP state

#### Scenario: Delete a style or map remotely

- **WHEN** a deletion notification arrives during a pending read
- **THEN** the deleted style or map cannot reappear from that read
- **AND** style deletion reconciles default/selection; map deletion releases membership and shows the missing-map state

### Requirement: Retry failed styles from their cards

Failed style cards SHALL offer a labelled retry action through the existing retry operation. Pending retry SHALL prevent duplicate or conflicting submissions. Success SHALL accept the returned reset processing state and follow live updates. Failure SHALL retain the card and expose the error. Non-failed styles SHALL NOT offer an enabled retry action.

#### Scenario: Retry and complete

- **WHEN** an operator retries a failed style
- **THEN** the style and source identities are retained, prior error/progress are reset by the server response, and the card follows the new attempt
- **AND** prior attempt events cannot restore the old failure or progress

#### Scenario: Reject retry

- **WHEN** retry fails validation, conflicts with current server state or encounters a transport failure
- **THEN** the card remains present, pending submission ends and an accessible error is shown
- **AND** a state conflict triggers reconciliation with server state

### Requirement: Browse a two-level category tree

The panel SHALL place Categories below styles and show groups with their category children, optional image icons, a `Draft` badge on any group or category whose `status === 'draft'` (omitting any status badge when `published`), and persisted marker counts. Group rows SHALL contain drag handle, expansion arrow, optional icon, name, optional `Draft` badge, count and actions menu. Child rows SHALL contain an indented drag handle, optional icon, name, optional `Draft` badge, count and actions menu. Missing icons SHALL NOT create broken-image indicators.

#### Scenario: Expand groups and inspect counts

- **WHEN** an operator expands or collapses a group
- **THEN** its children show or hide without a mutation or another category request
- **AND** groups and categories in `draft` status display a `Draft` badge while `published` items display no status badge, counts remain visible on collapsed groups, and names truncate without hiding badges, actions or counts

#### Scenario: Loading empty and error states

- **WHEN** categories initially load, the map has no groups, or a request fails
- **THEN** the section respectively displays matching row skeletons, an actionable empty state, or an error with retry
- **AND** an empty existing group remains a valid creation and drop destination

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

### Requirement: Reorder groups and move categories optimistically

Groups SHALL reorder among map groups; categories SHALL reorder within a group or move to another group of the same map. Dragging SHALL start only from labelled handles. A changed drop SHALL update visible order and group counts immediately, then persist relative placement. Unchanged drops SHALL send no mutation. Failure SHALL reconcile affected data without losing another successful change and display an error.

#### Scenario: Move between groups

- **WHEN** a populated category is dropped at a destination position, including an empty group
- **THEN** it immediately appears there exactly once and both group counts adjust
- **AND** successful persistence survives reload without changing marker identity or ownership

#### Scenario: Reject a conflicting move

- **WHEN** the destination has a conflicting category name or the request fails
- **THEN** membership, position and counts reconcile safely and the operator sees an error

#### Scenario: Preserve other interactions

- **WHEN** an operator activates expansion, a row menu or a dialog
- **THEN** no drag starts and no map style selection or camera change occurs
- **AND** a category cannot be dropped as a root node or nested under another category

### Requirement: Operate category management accessibly

The tree SHALL support named rows, visible focus, arrow-key navigation and group expansion. All CRUD and placement actions SHALL be available without pointer dragging, including moves to another group. Dialogs SHALL manage and restore focus. Controls SHALL remain usable on narrow screens and preserve the project's themes and reduced-motion behavior.

#### Scenario: Use keyboard placement

- **WHEN** an operator uses menu actions to move up, move down or choose another group
- **THEN** the same server placement operation and optimistic reconciliation are used
- **AND** focus remains on the moved item or a sensible surviving control

#### Scenario: Use row actions and collapsed destinations

- **WHEN** the operator reaches a row's menu with the keyboard
- **THEN** it can be opened without selecting, expanding or dragging the row
- **AND** a collapsed group can receive a category through an explicit keyboard move action

### Requirement: Confirm cascading category deletion

Deleting a group or category SHALL require confirmation naming it and explaining the removal of its current categories or markers while retaining library media. Items SHALL remain visible until server success. Success SHALL remove only affected tree data and reconcile counts; failure SHALL retain items and explain the error.

#### Scenario: Cancel fail or complete deletion

- **WHEN** confirmation is cancelled
- **THEN** no DELETE is sent
- **WHEN** deletion fails
- **THEN** the item remains available
- **WHEN** deletion succeeds
- **THEN** the tree and counts update and focus moves to a surviving row or creation control

### Requirement: Compose category creation and colored tree controls

The Categories header SHALL offer separate icon-only ghost buttons: plus for Add category and folder-plus for Add group, without a creation dropdown. Group and category action menus SHALL include decorative Material Symbols icons. The editor SHALL expose group color using the same hex rules as category color. Categories without library images SHALL display a map-pin icon in the category color. Groups without library images SHALL render no icon. Optional library images SHALL remain supported.

#### Scenario: Create and color a group

- **WHEN** the operator opens Add group from its dedicated header button and saves a valid color
- **THEN** the group persists that color and no default icon is added
- **AND** menu icons accompany accessible text labels

### Requirement: Select and edit a marker

Selecting a marker in Pan mode SHALL open its form with name, plain-text description, category, a `Published` switch (`hlm-switch`), ordered media and X/Y coordinates. The `Published` switch SHALL also be available when creating a single marker or configuring the repeated-placement marker template, defaulting to unchecked (`draft`). Name SHALL require 1..200 trimmed characters, description at most 5000 trimmed characters, and coordinates finite numbers. Category choices SHALL be grouped and display category icons in options and the selected value, with a colored pin fallback, and SHALL display a `Draft` badge next to draft group labels and draft category options (omitting badges for `published` items).

#### Scenario: Open and validate

- **WHEN** an operator selects an existing marker
- **THEN** its persisted values (including its `Published` switch state) appear, its category is identifiable by name and icon, draft groups/categories in the category select show `Draft` badges, and the marker is highlighted
- **AND** invalid fields prevent submission with accessible field errors
- **AND** no slug, notes or formatting toolbar is shown

### Requirement: Save or discard marker field edits

Field edits SHALL remain a draft until Save. Save SHALL send only changed mutable values and accept authoritative returned data; unchanged forms SHALL send no PATCH. Failures SHALL retain input. Closing, switching markers/tools or navigating away with unsaved changes SHALL require an explicit decision to keep editing or discard. Pending submissions SHALL prevent duplicate writes.

#### Scenario: Save and fail

- **WHEN** a changed form is submitted
- **THEN** one update is sent and success refreshes the marker presentation and affected counts
- **AND** rejection retains values and explains the failure

#### Scenario: Discard protection

- **WHEN** a dirty editor is dismissed by close, backdrop, Escape, swipe, selection or navigation
- **THEN** changes are retained unless the operator explicitly discards them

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

### Requirement: Choose a map editing tool

A toolbar SHALL remain bottom-centered within the map with Pan, Move marker, Add marker and Add several markers in that order. Single and repeated creation SHALL use separate buttons. The toolbar SHALL NOT contain marker-selection or placement-mode dropdowns. Exactly one mode SHALL be active, defaulting to Pan. Controls SHALL have accessible names and visible selection. Toolbar actions SHALL NOT place markers or pan the map accidentally.

#### Scenario: Change tools

- **WHEN** an operator switches tools
- **THEN** only that tool responds to subsequent map interactions
- **AND** the toolbar respects narrow screens and safe areas without covering editor actions

### Requirement: Create a single marker

Single placement SHALL use a map click to set X/Y and open the form. Create SHALL persist one valid marker; success SHALL select the persisted marker and restore Pan. Cancellation SHALL create nothing. Placement SHALL require an available coordinate space and at least one category, with explanatory guidance when unavailable.

#### Scenario: Place and create

- **WHEN** the operator clicks the map in single-add mode, fills required fields and submits
- **THEN** exactly one marker is created at the selected coordinates and appears after reload
- **AND** failure retains the draft for correction

### Requirement: Repeatedly place a marker template

Repeated placement SHALL validate a template once before placement begins. Each subsequent intentional map click SHALL immediately create a separate marker using that template and clicked coordinates. The mode SHALL persist until Finish, Escape or another tool is selected. A visible status SHALL identify the template and successful creation count. Finishing SHALL retain already persisted markers.

#### Scenario: Place several markers

- **WHEN** a valid template starts placement and three map positions are clicked
- **THEN** three separate creates are submitted and each successful marker is counted once
- **AND** map drags and toolbar clicks create no marker
- **AND** stopping the mode cancels future placement but preserves in-flight outcomes

#### Scenario: Failed placement

- **WHEN** a placement fails or its response is lost
- **THEN** its position is distinguishable from successful persisted markers and the failure is explained
- **AND** the create is not automatically retried
- **AND** a definitive rejection offers explicit retry, while an uncertain outcome requires reconciliation before any duplicate-risk retry

### Requirement: Persist marker movement on release

Move mode SHALL drag markers and immediately save changed X/Y on release, without a Save action. The same marker SHALL not move again while its update is pending. A failed update SHALL restore its prior position and show an error. Empty-space dragging SHALL continue panning. Coordinate fields SHALL provide a keyboard-accessible alternative.

#### Scenario: Drag and persist

- **WHEN** a marker is released at a changed position
- **THEN** one coordinate update is sent immediately and success adopts server coordinates
- **AND** no-op or cancelled dragging sends no update

#### Scenario: Reject a movement

- **WHEN** the coordinate update fails
- **THEN** the marker returns to its previous position and can be moved again after the error

### Requirement: Delete a marker and reconcile ownership

Deletion SHALL require confirmation naming the marker and retaining shared media. The marker SHALL remain until success; failure SHALL preserve it. Successful creates, transfers and deletions SHALL reconcile the map marker list and affected category/group counts. Cascading category/group removal SHALL remove affected markers and close obsolete selections without losing unrelated drafts.

#### Scenario: Confirm deletion

- **WHEN** marker deletion succeeds
- **THEN** the marker disappears, its editor closes and affected counts refresh
- **AND** cancellation or failure leaves the marker and its attachments intact

### Requirement: Keep the selected marker visible above the mobile drawer

Opening the mobile marker drawer SHALL keep the selected marker fully visible in the uncovered map area with a visual margin. If necessary, the camera SHALL pan minimally without changing zoom or marker coordinates. A marker already visible with that margin SHALL NOT cause a camera shift. The drawer SHALL leave enough map area to show the marker.

#### Scenario: Open a marker near the bottom

- **WHEN** a selected marker would be covered by the opening drawer
- **THEN** the camera shifts enough to show the complete marker above it with a margin
- **AND** zoom and persisted marker position remain unchanged and no marker update is sent

#### Scenario: Select a marker already visible

- **WHEN** the selected marker fits in the uncovered map area with the margin
- **THEN** opening the drawer does not move the camera

#### Scenario: Change the visible map area

- **WHEN** drawer height or screen orientation changes while a marker is selected
- **THEN** visibility is recalculated against the actual uncovered map area without repeated unnecessary movement

### Requirement: Browse markers in a separate left accordion

The left panel SHALL include a separate Markers accordion with an independently scrolling list using the available content height while it is the sole expanded section. Rows SHALL display the category icon or colored fallback, marker name, category name, and a `Draft` badge when the marker, its category, or its category group has `status === 'draft'` (showing no badge when all three are `published`), and offer keyboard-accessible editing. Loading, failure/retry and empty states SHALL remain local to this section.

#### Scenario: Select a marker from the list

- **WHEN** an operator activates a marker row with pointer or keyboard
- **THEN** the existing marker editor opens for that point
- **AND** on narrow screens the content panel closes so the map remains visible above the Drawer

#### Scenario: Collapse and recover the list

- **WHEN** the Markers section is collapsed or expanded
- **THEN** at most one section is open and its content uses the available height and scrolls independently
- **AND** loading, empty and failed requests have distinct local presentations with retry on failure

### Requirement: Present compact content section headers

The left panel SHALL show Map styles, Categories, Markers and Settings & Tools in that order with 40 px headers and a decorative icon before each label. Style and marker counts SHALL remain visible. Header creation actions SHALL be icon-only ghost buttons with accessible names and tooltips, separate from the section trigger and before the far-right chevron. Category creation buttons SHALL form one labelled button group.

#### Scenario: Operate compact headers

- **WHEN** the operator clicks a section icon, label or chevron, or activates the trigger with the keyboard
- **THEN** the section toggles with visible focus and conveyed expanded state
- **AND** header creation actions open their existing forms without toggling the section or interacting with the map
- **AND** Map styles offers Add style while Categories offers distinct Add category and Add group buttons

#### Scenario: Create a category without a group

- **WHEN** the operator activates the plus button on a map without groups
- **THEN** the existing prerequisite guidance offers group creation
- **AND** the plus button never silently changes meaning to Add group

### Requirement: Expand one content section at a time

The panel SHALL initially expand Map styles only. Opening another section SHALL collapse the previous one; closing the current section SHALL allow all sections to be collapsed. The expanded content SHALL use the remaining panel height with internal scrolling and all four headers reachable.

#### Scenario: Switch and collapse sections

- **WHEN** the operator opens Categories after entering the editor
- **THEN** Map styles closes and only Categories content is shown
- **WHEN** the operator closes Categories
- **THEN** all four compact headers remain and no section content is shown

### Requirement: Toggle the editor content panel from the map

A named panel toggle SHALL appear immediately before the map style selector on desktop and mobile, remaining available when the selector is absent. Hiding and showing the panel SHALL preserve the current section, style selection, marker draft and camera center/resolution. The desktop panel SHALL start visible; the mobile panel SHALL start hidden.

#### Scenario: Hide and restore the panel

- **WHEN** the operator hides the panel while Categories is expanded and then shows it
- **THEN** Categories remains the sole expanded section and the viewport adapts without a camera reset
- **AND** hiding the panel does not leave focus inside hidden content

#### Scenario: Operate without a style selector

- **WHEN** a map has zero or one style and no style selector is rendered
- **THEN** the panel toggle remains available
- **AND** on mobile an accessible close action inside the content panel remains reachable while it is shown, without a separate header above the map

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

### Requirement: Animate content panel visibility

Panel visibility changes SHALL use a brief slide and fade, disabled when reduced motion is requested. Hidden controls SHALL immediately become unavailable to focus and assistive technology without losing drafts. The panel toggle SHALL use directional left/right chevrons distinct from the application sidebar control.

#### Scenario: Toggle panel with or without motion

- **WHEN** the operator hides or shows the content panel
- **THEN** the panel slides and fades over 200ms while preserving section and draft state
- **AND** reduced-motion preference makes the transition immediate
- **AND** the toggle direction reflects whether it will show or hide the panel

### Requirement: Keep map controls on one narrow-screen row

The map toolbar SHALL keep the panel toggle, style selector, zoom, fit and fullscreen controls on one row at viewport widths of 320px and above. The selector SHALL shrink as space decreases and truncate long selected names while retaining its accessible label and usable options. Map control buttons SHALL retain their existing sizes.

#### Scenario: Use the toolbar on a narrow phone

- **WHEN** the editor map is displayed at 320px or 390px width
- **THEN** all toolbar controls remain within the viewport on the same row
- **AND** the style selector takes the remaining width without pushing controls below it

### Requirement: Keep editor panels available in fullscreen

Editor fullscreen SHALL include the map workspace, left content panel and marker editor. Existing panel visibility, selected section, style selection and drafts SHALL survive entry and exit. Dialogs, selects and mobile marker drawers SHALL remain usable in fullscreen, with normal responsive panel behavior.

#### Scenario: Enter and leave fullscreen with an editor open

- **WHEN** an operator enters fullscreen with the content panel and marker editor open
- **THEN** both panels remain available alongside the map and overlays appear within fullscreen
- **AND** leaving fullscreen preserves their state without resetting the camera or draft

#### Scenario: Use mobile panels in fullscreen

- **WHEN** an operator opens map content or selects a marker in mobile fullscreen
- **THEN** the left panel or marker drawer remains usable without leaving fullscreen
- **AND** the existing close controls and draft protection remain available

### Requirement: Validate and save map slugs in metadata forms

Map creation, the list editing modal and Settings & Tools SHALL expose labelled slug inputs. Slugs SHALL match backend trimming, length and lowercase ASCII single-hyphen syntax. Forms SHALL NOT generate slugs or change them on name edits. Saves SHALL send only changed fields for PATCH and accept authoritative responses. Invalid input SHALL block submission; failed saves SHALL retain drafts and show accessible errors.

#### Scenario: Create a map with an explicit slug

- **WHEN** an operator supplies a valid name and slug in Add map
- **THEN** the create request includes both fields and the returned map appears after success
- **AND** missing or invalid slug blocks submission without deriving a value from name

#### Scenario: Edit a slug without changing identity

- **WHEN** an operator changes only slug in either existing editing surface
- **THEN** the PATCH includes slug without unchanged name or presentation fields and the returned slug survives reload
- **AND** ID-based navigation, query identities, geometry, style selection and marker editing remain intact

#### Scenario: Preserve drafts and unchanged values

- **WHEN** a slug edit is rejected with a conflict, a panel is hidden, or unchanged trimmed values are submitted
- **THEN** errors retain entered values, hiding preserves unsaved drafts, and unchanged submission sends no PATCH
- **AND** pending saves prevent duplicate submissions
