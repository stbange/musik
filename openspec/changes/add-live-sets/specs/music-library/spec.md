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

#### Scenario: Validate the full collection
- **WHEN** the proposed full library is packaged
- **THEN** the inventory contains at least 128 distinct instruments, 512 rhythms, 256 melodies, 64 chord sequences and 24 editable songs
- **AND** automated inventory checks find no missing files, references or credit records

### Requirement: Keep auditions off the live output
An audition SHALL never enter the active performance, public view or captured take. When performing, audible previews SHALL require an explicitly configured independent cue output. Without a cue, preview SHALL be visual until playback stops.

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
