# Spec Delta

## MODIFIED Requirements

### Requirement: Return complete map metadata

GET /games/{gameId}/maps/{mapId} SHALL include id, gameId, required string name, required string slug, nullable string description, string status (`draft` or `published`), nullable defaultStyleId, nullable `stylesFolder`, `categoriesFolder`, and `markersFolder` folder summaries (`id` and `name`), styles in persisted display order, createdAt, and updatedAt. Map representations SHALL NOT expose map-level width, height, extent, tileOrigin, tileSize, minZoom, maxZoom, or resolutions fields. Style representations SHALL expose their own source-based `tileGeometry`. defaultStyleId SHALL identify the effective ready default or be null. Public map responses SHALL omit default media folder settings. IDs SHALL use UUID v7; internal paths SHALL remain private.

#### Scenario: Read a blank or styled map

- **WHEN** a client reads a map before attaching styles, with active styles, or after deleting all styles
- **THEN** the representation includes its metadata, nullable description, status, defaultStyleId, nullable `stylesFolder`, `categoriesFolder`, and `markersFolder` summaries, and ordered styles without map-level dimension or geometry fields

#### Scenario: Read ordered styles

- **WHEN** styles have been reordered
- **THEN** GET and mutation map responses return the same persisted order and each style's source-based `tileGeometry`

### Requirement: Patch map name without resizing

PATCH /games/{gameId}/maps/{mapId} SHALL accept optional name, slug, nullable description, status, defaultStyleId, styleOrder, and nullable `stylesFolderId`, `categoriesFolderId`, and `markersFolderId` with shared merge-patch semantics and return 200 with the complete map. Name SHALL be non-null when supplied, trimmed, 1..200 characters and unique within the game excluding the current map. Description omission SHALL preserve the existing value, while explicit null or empty string SHALL clear it to null. Status SHALL be non-null (`draft` or `published`) when supplied and SHALL update only the map itself without cascading to owned category groups, categories, or markers. Map-level width, height, and geometry properties SHALL NOT exist, and supplied dimension or geometry fields SHALL be rejected. No PUT route SHALL be introduced.

#### Scenario: Rename a scoped map

- **WHEN** a valid patch changes the name of a map belonging to the route game
- **THEN** the name and normalized name are persisted with a new updatedAt
- **AND** createdAt, game timestamps, styles, description, status, default folders, and owned content remain unchanged; default and order remain unchanged when omitted

#### Scenario: Update and clear map description

- **WHEN** a valid patch supplies a non-empty description
- **THEN** the description is persisted and updatedAt advances
- **WHEN** a subsequent patch supplies `description: null` or `description: ""`
- **THEN** the description clears to `null` and updatedAt advances
- **WHEN** a patch omits `description`
- **THEN** the existing description is preserved

#### Scenario: Toggle map publication status without cascading to children

- **WHEN** a valid patch changes a map's status between `draft` and `published`
- **THEN** the map's status and updatedAt are updated while every owned category group, category, and marker retains its existing status and timestamps

#### Scenario: Reject invalid patches atomically

- **WHEN** a patch supplies null, blank or overlength name, null status, or an empty object
- **THEN** HTTP 422 returns field errors without changes
- **WHEN** the name conflicts with another map in the game, including a recognized save-time unique constraint conflict
- **THEN** HTTP 409 returns a name error without changes
- **WHEN** a patch contains width, height, geometry, other unknown/read-only properties, incompatible values, unknown status strings, a non-object body or malformed JSON
- **THEN** HTTP 400 preserves the existing map

#### Scenario: Preserve scope and supported media

- **WHEN** a valid identifier refers to a missing game/map or a map of another game
- **THEN** HTTP 404 preserves all resources
- **WHEN** the request uses application/json or application/merge-patch+json, including charset parameters
- **THEN** both use identical merge-patch behavior
- **WHEN** another media type is supplied
- **THEN** HTTP 415 rejects the request

#### Scenario: Preserve no-op timestamps

- **WHEN** a nonempty patch supplies the existing name after trimming, the existing description, the existing default folder identifiers, and/or the existing status
- **THEN** HTTP 200 returns the unchanged complete map without changing updatedAt
- **AND** changing display casing alone is allowed without conflicting with the same map

#### Scenario: Patch slug with other metadata

- **WHEN** a patch supplies a valid unique slug with optional name, description, status, defaultStyleId, styleOrder, or default folder changes
- **THEN** all supplied changes commit atomically and the complete response includes the new slug, description, default folders, and status
- **AND** omitted fields remain unchanged, actual changes update only the map timestamp, and a patch containing only its current trimmed slug preserves updatedAt
- **AND** renaming a map without supplying slug preserves its slug

## ADDED Requirements

### Requirement: Configure optional default media folders on maps

PATCH /games/{gameId}/maps/{mapId} SHALL allow setting, replacing, or clearing `stylesFolderId`, `categoriesFolderId`, and `markersFolderId` independently. Omission SHALL preserve the current folder, explicit `null` SHALL reset to root, and non-null values SHALL reference an existing media folder.

#### Scenario: Set and clear default media folders

- **WHEN** a valid patch sets `stylesFolderId`, `categoriesFolderId`, or `markersFolderId` to an existing media folder ID
- **THEN** HTTP 200 returns the updated map with matching `{ id, name }` folder summaries and advances `updatedAt`
- **WHEN** a subsequent patch supplies `null` for one folder field while omitting the others
- **THEN** only that field clears to `null` and the omitted folder fields remain intact

#### Scenario: Reject nonexistent default folder identifiers

- **WHEN** a patch supplies a nonexistent folder ID (or an asset ID rather than a folder ID) for any default folder field
- **THEN** HTTP 404 rejects the entire patch atomically without modifying the map

### Requirement: Reset map default folders when a referenced empty folder is deleted

Deleting an empty media folder that is configured as a map's `stylesFolder`, `categoriesFolder`, or `markersFolder` SHALL succeed and automatically reset the referencing map folder field(s) to `null` without blocking folder deletion or altering map styles, categories, or markers.

#### Scenario: Delete an empty folder referenced by a map

- **WHEN** an empty media folder configured as a map's default styles or markers folder is deleted via DELETE /media/folders/{id}
- **THEN** folder deletion returns 204
- **AND** subsequent reads of that map return `null` for the reset folder field(s) while preserving all map styles, categories, and markers

### Requirement: Persist optional map default folders via explicit migration

An explicit EF Core migration SHALL add nullable `StylesFolderId`, `CategoriesFolderId`, and `MarkersFolderId` columns with `ON DELETE SET NULL` foreign keys to `MediaFolders` on `Maps`, initializing preexisting maps to `null`. Applied migrations SHALL NOT be rewritten or run automatically at startup.

#### Scenario: Upgrade a populated store with map default folders

- **WHEN** the migration is applied to a database with existing maps
- **THEN** preexisting maps receive `null` for `stylesFolder`, `categoriesFolder`, and `markersFolder` and retain all existing metadata, styles, content, and timestamps