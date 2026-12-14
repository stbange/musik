# Runtime content

## Purpose

Let musicians and contributors change the lesson, sounds and appearance without rebuilding the executable or risking a performance.

## ADDED Requirements

### Requirement: Editable content beside the program
The desktop distribution SHALL load named art, shaders, instruments, samples, scores and Lua scripts from separate folders beside the executable or beside the signed macOS application bundle. The web distribution SHALL expose the same files at relative URLs beside the web build. Each shipped creative asset SHALL carry discoverable creator, source, license and modification information.

#### Scenario: Make a lesson yours
- **WHEN** a contributor substitutes a compatible glass sample, changes the opening Lua hint and replaces the guide sprite in a local pack, updates its manifest and restarts
- **THEN** all three changes are present while the executable hash is identical
- **AND** the credits identify the replacement assets

#### Scenario: Static project hosting
- **WHEN** the web package runs under `/musik/` without shared memory or cross-origin isolation
- **THEN** it loads its script, sample, model, sprite and shader files below that prefix and can play the opening loop
- **AND** a missing optional pack does not block the first lesson

### Requirement: Safe loading and failure recovery
The player SHALL reject invalid or incompatible content before replacing working content. A project or data pack SHALL never grant script execution. Only explicitly installed extension scripts can use the limited lesson API.

#### Scenario: Broken replacement
- **WHEN** a requested replacement references a missing sound, uses an unsupported format or exceeds a documented limit
- **THEN** the app identifies the pack and problem, offers retry and keeps the previous loop playing with the last working content

#### Scenario: Unsafe content
- **WHEN** a pack uses a path that escapes its folder or a song attempts to run a script
- **THEN** loading fails without accessing that path or executing the script

#### Scenario: Faulty lesson
- **WHEN** an installed lesson exceeds its execution budget or raises an error during playback
- **THEN** the lesson pauses with a recoverable message while free play, Stop and the current loop still work
