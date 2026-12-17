# Full sets and audience display

## Purpose

Let a musician play a prepared set continuously and project a synchronized view of the music while keeping the editor private.

## ADDED Requirements

### Requirement: Prepare and run a full set
The performer SHALL be able to prepare an ordered set of songs, check all required resources, choose the next section or song and Launch it on the next available beat. A transition SHALL never wait for disk or network access on the audio path.

#### Scenario: Perform offline after preparation
- **GIVEN** a set with three songs has finished preflight, including its sounds, scores, visuals and scripts
- **WHEN** the connection goes away during a 60-minute foreground performance with 100 launches
- **THEN** the prepared set remains usable with no missing attacks, audio underruns or dependency requests required for the set
- **AND** the audio clock continues through song changes and the take records the actual order

#### Scenario: The next song is unavailable
- **WHEN** a required pack is missing or the next song exceeds the available memory budget
- **THEN** the performer sees exactly which song is unavailable and can retry or choose another
- **AND** the current song continues unchanged and the audience sees no error details

#### Scenario: Cancel a song cue before a scheduled section
- **GIVEN** the current song is about to advance from its first section to its second
- **WHEN** a performer queues a different song and cancels it with 32 frames left in the beat
- **THEN** the second section begins on its original boundary
- **AND** the cancelled material appears in neither the take nor the audience view

#### Scenario: Capture a set with changing tempos
- **GIVEN** a performer records a song at 80 BPM and launches songs at 120 and 96 BPM
- **WHEN** the new songs begin on the outgoing beat boundaries
- **THEN** the take retains each song start as an editable marker in the order and timeline
- **AND** replay from the same starting state reproduces the recorded stereo samples up to the final stop fade

#### Scenario: Stay on the last phrase
- **WHEN** the last section of a prepared song reaches its written duration
- **THEN** the section keeps playing until the next deliberate cue or Stop
- **AND** automatic transitions never overwrite edits made after the performer pressed Launch

### Requirement: Project a separate view
The audience view SHALL render a reactive 3D world from acknowledged playback state. It SHALL be independent of the performer editor, with one audio output and a performer-controlled blackout. Only intentionally published musical information may appear in public.

#### Scenario: Read the sounding phrase
- **WHEN** a private E5 change replaces D5 at its target beat
- **THEN** the reactive world and its public code overlay continue to show the active D5 pattern until the switch
- **AND** the overlay displays the active E5 pattern and highlights its sounding cell after the switch

#### Scenario: Wait through an unfinished edit
- **GIVEN** a projector shows the active set and the performer has a unique private comment and an invalid draft
- **WHEN** the performer edits, opens a local file dialog and queues a valid change
- **THEN** the audience view and its data feed contain no draft, private comment, path, queued change, error or lesson hint
- **AND** the new musical state appears only when the change plays

#### Scenario: Disconnect an external screen
- **WHEN** the audience window closes, its graphics context is lost or the projector is unplugged
- **THEN** the performance, take recording and performer editor continue
- **AND** reopening the view restores the active position without a second audio stream or a musical restart

#### Scenario: Use a single-screen browser
- **WHEN** a browser blocks a separate window or the device has one screen
- **THEN** the user can choose a local audience preview or full-screen stage with a deliberate return control
- **AND** the app explains any limits on independent controls and never claims the editor is private on a mirrored display

#### Scenario: Black out the display
- **WHEN** the performer activates blackout while a song is playing
- **THEN** the public surface goes dark without interrupting the audio or recording
- **AND** restoring the view shows the current performance position

#### Scenario: Recover while the stage is dark
- **GIVEN** a performer is recording with blackout enabled
- **WHEN** the projector window closes and the performer opens it again
- **THEN** the new window stays black until the performer selects Restore
- **AND** the recovered display follows the active beat with the original audio stream

#### Scenario: The audience window falls behind
- **GIVEN** the audience window stops acknowledging updates for two beats
- **WHEN** it resumes receiving frames
- **THEN** the studio sends the current musical state without replaying the intervening frames
- **AND** the live stereo output matches an uninterrupted performance

### Requirement: Prepare native set lists
Desktop users SHALL add draft and timeline snapshots, rearrange or remove songs, load the example sets and save their order across restarts. Only deliberate cues may interrupt live output.

#### Scenario: Pick the next playable song
- **WHEN** a queued song is cancelled just before a section boundary
- **THEN** the remaining plan continues and the recording omits the cancelled cue
- **AND** Next skips unavailable songs and starts the chosen song on a beat
- **AND** the final phrase loops until interrupted and private edits remain intact
