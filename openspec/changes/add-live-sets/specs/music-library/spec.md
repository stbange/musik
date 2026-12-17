# Music library and projects

## Purpose

Give performers a large supply of editable material and make it predictable to reopen, audition and prepare their own arrangements.

## ADDED Requirements

### Requirement: Discover and use editable music
The library SHALL provide versioned, credited, searchable instruments, rhythms, melodies, chords and songs. Patterns SHALL be editable in both views. The browser SHALL load only the files needed for startup, selected material or deliberate set preparation.

#### Scenario: Find a floating counterline
- **WHEN** a performer filters by ambient style, pitched melody and three-beat length
- **THEN** a compatible result shows its duration, preview grid, instrumentation and attribution
- **AND** insertion creates editable score material without launching it

#### Scenario: Fit a counterline to the draft
- **GIVEN** a six-cell Glass melody at two cells per beat, written in D minor
- **WHEN** the player selects three beats and fits the melody to C minor
- **THEN** its preview shows the shifted pitches and its written notes remain intact with `transpose -2`
- **AND** Layer appends the phrase to the draft at its existing tempo and Undo restores the exact prior source

#### Scenario: Validate the full collection
- **WHEN** the proposed full library is packaged
- **THEN** the inventory contains at least 128 distinct instruments, 512 rhythms, 256 melodies, 64 chord sequences and 24 editable songs
- **AND** automated inventory checks find no missing files, references or credit records

### Requirement: Keep auditions off the live output
An audition SHALL never enter the active performance, public view or captured take. When performing, audible previews SHALL require an explicitly configured independent cue output. Without a cue, preview SHALL be visual until playback stops.

#### Scenario: Listen before performing
- **GIVEN** playback and recording are stopped
- **WHEN** a player listens to a selection alone or with the draft
- **THEN** only the short audition runs and neither the draft, mission progress nor the take changes
- **AND** changing the selection, closing the library or starting playback stops the audition even if audio initialization was pending

#### Scenario: A single stereo device
- **WHEN** a playing set has no independent cue and the performer selects a new pad
- **THEN** Musik shows its visual preview and explains how to audition safely
- **AND** the audience mix, scene and recording remain unchanged

#### Scenario: Cancel a cued pattern
- **WHEN** a player listens through a configured cue and cancels
- **THEN** the main mix and score remain unchanged
- **AND** a later Keep action still requires Launch to enter the performance

### Requirement: Portable and recoverable projects
A saved project SHALL retain exact source, take history, timing, instrument versions and pack dependencies. Opening an invalid, incomplete or newer project SHALL preserve existing work and explain what can be recovered.

#### Scenario: Move between devices
- **WHEN** the performer opens a desktop take in a browser with the same packs
- **THEN** the source bytes, linked timeline and event sequence match
- **AND** a missing dependency is named without silent substitution or execution of imported code

#### Scenario: Local storage is full
- **WHEN** an autosave or take checkpoint exceeds storage quota
- **THEN** the last successful save survives, the performer sees a warning and can export the current work
- **AND** playback and the audience output continue

#### Scenario: A checkpoint succeeds while the performer reaches for Retry
- **GIVEN** a recording continues with a storage warning above the song cues
- **WHEN** space becomes available and a checkpoint succeeds before the performer taps Retry
- **THEN** a confirmation stays in place until dismissed and the tap does not launch a song

### Requirement: Perform with the Lagoon ambient collection
The Lagoon collection SHALL contain 16 playable instruments, 32 melodies, 64 rhythms, eight chord progressions and three editable songs. Players SHALL be able to isolate the collection, hear a part and layer it without changing the live mix.

#### Scenario: Find and perform an ambient song
- **WHEN** a performer chooses Lagoon in the library and filters by instrument role
- **THEN** matching phrases show their loop length and source instrument
- **AND** adding the Lagoon set preserves existing songs, the draft and the transport
- **AND** each song opens as individually editable sections

#### Scenario: A collection file is offline
- **WHEN** the Lagoon score pack fails to load
- **THEN** the base library remains usable and reopening the library retries the collection

### Requirement: Browse the same music on desktop
The desktop studio SHALL read the loose instrument bank, collections, library and Lagoon files. Search, category, length and favorite filters SHALL work without starting playback. Audition SHALL be available only while stopped.

#### Scenario: Try a library melody
- **WHEN** the player chooses a three-beat melody, previews it, layers it and undoes the insertion
- **THEN** the original draft returns byte for byte without changing the audience or any recorded take

### Requirement: Move a browser project to desktop
The native editor SHALL validate format 1 project data before replacing the draft, saved sections, timeline, original or set list. It SHALL preserve an unfinished draft as text and reject unsafe data without executing it.

#### Scenario: Round trip an arrangement
- **WHEN** the player imports a browser project with repeats, a song start and recordings at 44100 Hz
- **THEN** the desktop clocks the repeated passes and can export their order, original frame ranges and score text to the browser
- **AND** cancellation, malformed input or a newer version leaves the prior project unchanged
