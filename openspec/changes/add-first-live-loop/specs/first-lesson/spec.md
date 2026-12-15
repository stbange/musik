# First performance lesson

## Purpose

Teach the live performance skills of watching phase, committing a change on cue and recovering safely in the same instrument used for a set.

## ADDED Requirements

### Requirement: An audible goal with multiple ways to solve it
The first mission SHALL open with four-beat and three-beat ambient phrases. It SHALL guide a private edit and an explicit Launch and verify the resulting audible event. Hints SHALL be optional. Players SHALL be able to skip, retry and enter free play with their edits intact.

#### Scenario: Change the next chime
- **GIVEN** the four-beat pad and three-beat glass line are playing
- **WHEN** the player changes the last glass note from D5 to E5 by grid or text and launches it
- **THEN** the observatory acknowledges success when the changed note first sounds
- **AND** the display identifies the sounding cell and source token without restarting the pad

#### Scenario: Learn without penalties
- **WHEN** the player requests help three times
- **THEN** the lesson indicates the next glass onset, highlights the token and shows the Launch gesture in sequence
- **AND** a private edit or cancelled launch never earns completion

#### Scenario: Practice with an existing score
- **WHEN** the player opens a score containing E5, starts playback or replays a take
- **THEN** the first mission remains open until a deliberate pitch change is launched and rendered
- **AND** an E5 prevented by zero gain or chance cannot earn a lantern

#### Scenario: Retry without interrupting a performance
- **WHEN** the player retries First light during playback
- **THEN** the starter becomes the private draft, undo restores the previous draft and the live score continues
- **AND** previously earned lanterns remain visible while a new attempt requires another launch

#### Scenario: Change the phase relationship
- **WHEN** the player inserts a fourth rest cell in glass and launches the new version
- **THEN** both phrases repeat every four beats and the scene reveals the new alignment
- **AND** free play keeps the result while Retry preserves the current work for undo

### Requirement: Legible retro stage
The scene SHALL use three-dimensional objects, sprite feedback and labeled phrase positions tied to audible events. Color or motion alone SHALL never carry required information.

#### Scenario: Read the phases with reduced motion
- **WHEN** the player enables reduced motion during a loop
- **THEN** a fixed camera, numbered markers, hit shapes and text show the same phrase positions and next meeting point
- **AND** audio timing stays unchanged

### Requirement: Mobile and desktop control parity
The web app SHALL automatically present touch controls on touch-first mobile devices and support a hybrid-device override. Every lesson action SHALL work by tap, keyboard or pointer without hover, dragging or simultaneous gestures.

#### Scenario: Narrow portrait layout
- **WHEN** a player opens the web build at 360 by 640 CSS pixels on a touch-first device
- **THEN** transport, Launch and the selected beat group are reachable with targets at least 44 by 44 CSS pixels
- **AND** the player can edit E5, open its text, dismiss the keyboard, rotate and launch without losing the selection or triggering twice

#### Scenario: Keyboard-only lesson
- **WHEN** the player navigates with Tab and arrow keys, edits an active grid or types a newline in the source
- **THEN** focus remains visible and ordinary typing stays private
- **AND** Control+Enter or Command+Enter explicitly launches the draft once
