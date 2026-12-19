# Arrangement and capture

## Purpose

Turn a live set into an editable, repeatable score that preserves musical time, including interrupted sections and live revisions.

## ADDED Requirements

### Requirement: Fit patterns into musical time
A section SHALL declare its duration in bars or beats. Concurrent patterns SHALL repeat independently from the section origin. A numbered placement SHALL play once at its stated position. The editor SHALL show cropped endings and reject placements outside the section.

#### Scenario: Preserve the natural cycle
- **WHEN** a three-beat melody plays in an eight-beat section
- **THEN** the performer sees two full cycles and two further beats
- **AND** no new onset from the old section leaks across a transition

#### Scenario: Repeated sections
- **WHEN** a three-bar dusk section surrounds two passes of a six-bar bloom section with a chime placed at the start of its sixth bar
- **THEN** the 4/4 performance lasts 18 bars and the chime starts at bars 9 and 15
- **AND** at 80 BPM the dry duration is 54 seconds

#### Scenario: Edit a placement in a live revision
- **GIVEN** a saved section with `bell [A4] transpose 12 at 6.1`
- **WHEN** the player launches the section then revises the mix before its sixth bar
- **THEN** the bell plays A5 once at local beat 21 without restarting the section
- **AND** launching a revision after the placement has passed does not retrigger the bell
- **AND** cueing the saved section starts a new count from local beat one

#### Scenario: Show the fit of a trimmed clip
- **GIVEN** a saved section with a valid one-time entrance at beat 21
- **WHEN** the performer trims the clip to its first eight beats
- **THEN** the timeline labels that part outside the playing range and emits no onset for it
- **AND** extending the clip to 24 beats restores the entrance without editing the saved score

#### Scenario: Edit a chord as one gesture
- **WHEN** the performer builds a chord across octaves, changes transposition and sets a bar and beat in the layer controls
- **THEN** source and grid agree on pitches, transposition and placement while untouched modifiers and comments retain their spelling
- **AND** undoing the layer settings and then the chord restores the original document

### Requirement: Edit a repeat intentionally
Every musical construct SHALL be editable as text and blocks without losing untouched source, timing, repeats or references. The performer SHALL be able to edit all linked uses or detach just one in one undoable operation. Reversible editing SHALL preserve invalid drafts.

#### Scenario: Share a melody at different speeds
- **GIVEN** `pattern drift = glass [A4 . E5]` followed by `drift` and `drift step 1/2 transpose 7`
- **WHEN** the player edits E5 to F5 in the second grid
- **THEN** both grids display F5, the source changes in one cell and each use retains its own speed and pitch shift
- **AND** the audience hears the previous notes until a launch reaches the beat
- **AND** an undefined name, duplicate declaration or recursive reference prevents Launch and preserves the draft

#### Scenario: Reverse the response independently
- **GIVEN** two uses of a pattern containing `[A4+C5 - . D5]`
- **WHEN** the player makes the second use unique and reverses its notes
- **THEN** the second definition contains `[D5 . A4+C5 -]` and the first is unchanged
- **AND** undoing both edits restores all original bytes including comments and line endings

#### Scenario: Reopen a take with a volume fade
- **GIVEN** a named layer with `vol 0 to 40 over 16 chance 65` and an explicit seed
- **WHEN** a private revision changes the fade duration to eight beats and is launched on the third beat
- **THEN** new attacks join the revised fade two beats into its duration and held notes retain the trajectory they started with
- **AND** reopening and replaying the continuous take preserves the attack sequence and stereo samples with the same bank and sample rate

#### Scenario: Vary the second chorus
- **WHEN** the performer detaches the second bloom from a repeated pair and changes one pitch
- **THEN** the first bloom is unchanged, the source contains an explicit second definition and the timeline reflects the new reference
- **AND** one undo for the note followed by one undo for detachment restores the original bytes and events

### Requirement: Record only what actually played
Record SHALL track acknowledged launches, musical positions, versioned content, phase and tempo. Stopping capture SHALL create an editable timeline and matching score. Replaying a take with the same assets SHALL reproduce its note and parameter events without requiring the original live editing history.

#### Scenario: Capture a partial phrase and a private edit
- **GIVEN** recording starts with dusk at beat 1 and a new pitch is launched on beat 8 without resetting the section
- **WHEN** bloom begins on beat 13 and recording closes at the start of beat 21
- **THEN** the take contains seven beats of dusk, five beats of its revision beginning at local beat 8 and eight beats of bloom
- **AND** replay preserves all 20 beats including the revised phrase phase
- **AND** cancelled launches, unsuccessful drafts and private previews are absent

#### Scenario: Recover a live take
- **WHEN** the program is interrupted after a confirmed capture checkpoint
- **THEN** the next session offers the recovered take through that checkpoint without overwriting an earlier save
- **AND** a failure to persist any subsequent event was visible to the performer

#### Scenario: Review an interrupted replacement
- **GIVEN** the performer has a finished timeline and records a replacement with a long looping phrase
- **WHEN** the browser closes after several beats without a new launch
- **THEN** the studio reopens silently with the finished timeline intact and offers a separate recording through the latest successful checkpoint
- **AND** the performer can export either version and undo opening the recovered take

### Requirement: Move a timeline block
The timeline SHALL support moving, shortening, repeating and splitting sections while maintaining a lossless source representation. Timeline edits during playback SHALL remain private until launched.

#### Scenario: Bring the ending forward
- **WHEN** the player moves the last dusk block to the beginning and shortens it to four beats by touch or keyboard
- **THEN** the text and timeline reflect the same order and exact length and the prior version remains audible until Launch

### Requirement: Shape a layer before Launch
The engine SHALL support per-layer oscillator, amplitude envelope, resonant low-pass or high-pass filter, pan, feedback delay, room reverb and mute or solo. Existing scores SHALL retain their preset sound. Source and browser controls SHALL edit the same playing layer, including a named use, without changing its other uses or comments.

#### Scenario: Shape one response
- **GIVEN** two uses of a melody and a playing score
- **WHEN** the performer sets the second use to `wave saw env 10 200 60 800 low 900 25 pan -40 delay 375 35 25 room 30`
- **THEN** the saved draft and controls agree, the audience hears the previous mix until Launch reaches the beat and Undo restores the original bytes
- **AND** when stopped the performer can listen to the layer without changing the draft or recording a take

#### Scenario: Reject unstable feedback
- **WHEN** a draft contains `delay 400 101 50`
- **THEN** the error identifies the line and Launch is unavailable while the acknowledged score continues
- **AND** correcting feedback to 50 allows Launch again

#### Scenario: Preserve the mix during replay
- **WHEN** a performer launches a solo, a mute or a change to an effect
- **THEN** muted and excluded layers generate no new attacks, outgoing notes fade and repeating the take from the same starting state reproduces both channels
- **AND** a song change fades the previous song without recirculating its delay or reverb into the new song

### Requirement: Evolve a layer in musical time
A playing layer SHALL support independent beat-based automation of cutoff, pan, level and room send. Linear and eased ramps SHALL hold their final value. Sine and triangle cycles SHALL return to their starting value after a full period. The source and browser controls SHALL preserve untouched tokens, comments and linked uses.

#### Scenario: Open a filter and move a sustained chord
- **GIVEN** `haze [D3+A3 - - -] move cutoff 300 2400 8 ease move pan -80 80 4 sine`
- **WHEN** two beats have elapsed
- **THEN** pan reaches 80 while the filter is still opening, including on held notes
- **AND** at beat offset eight the cutoff stays at 2400 Hz while pan returns to −80

#### Scenario: Seek or revise
- **WHEN** a layer placed at bar three begins a four-beat ramp and the performer seeks to bar three beat three
- **THEN** new notes start halfway through the ramp and a revision joins the same musical position
- **AND** sounding voices retain the automation captured at their attack

#### Scenario: Repair a private draft
- **WHEN** two lanes target the same control, a period is zero or an interval exceeds one octave
- **THEN** the performer gets a line error, the live score continues and correcting the draft re-enables Launch

### Requirement: Generate repeatable variations
The engine SHALL resolve seeded semitone choices and conditional whole-group transformations from the local step number. The same seed, position and rules SHALL give identical choices during preview, live playback and take replay. The visible playhead SHALL follow the original cell selected by the engine.

#### Scenario: Vary the second pass
- **GIVEN** `glass [A4+C5 - . D5] every 2 reverse pick 0 7 12`
- **WHEN** the phrase plays three times
- **THEN** the second pass starts with D5, then rests, then plays the held chord, before the original order returns
- **AND** each chosen shift applies to the whole attack and the written pitches stay intact

#### Scenario: Replay a shuffle
- **WHEN** a performer changes a seed, launches, saves the take and reopens it
- **THEN** the attacks, selected source cells and rendered stereo samples match continuous playback at the same sample rate

### Requirement: Preserve a performance through arrangement edits
The browser SHALL keep the most recent accepted recording as an immutable original alongside the editable timeline. Its acknowledged positions, durations, source, tempo, seed and section boundaries SHALL survive autosave and project export. Audio frame ranges SHALL use the mixer clock, including when a transition falls inside a render block.

#### Scenario: Recover the original after changing the order
- **WHEN** a performer shortens a recorded revision, removes another clip and reopens the project
- **THEN** As played shows the original beat ranges, source starts, tempos and seeds
- **AND** restoring the original is one undoable edit, including when every working block was removed
- **AND** cancelled launches and unlaunched drafts are absent from the log

#### Scenario: Edit by gesture or keyboard
- **WHEN** the performer drags a block, adjusts its length and passes or chooses a split point
- **THEN** each action changes the song line in one undoable edit, preserving untouched sections
- **AND** pointer cancellation and Escape abandon a drag without saving a partial edit
- **AND** the same results are reachable with keys and single taps

#### Scenario: Launch an arrangement during a performance
- **WHEN** the performer chooses Launch timeline while music is playing
- **THEN** the current audio continues until the next beat and the queued copy plays once in order
- **AND** subsequent private edits do not change that copy
- **AND** cancelling before the boundary leaves playback on its original plan

### Requirement: Bound recording receipts
The browser mixer SHALL continue rendering and scheduling when the editor falls behind. It SHALL bound unacknowledged beat reports and signal any loss of recording continuity.

#### Scenario: An unresponsive editor catches up
- **WHEN** a stall exhausts the receipt budget during a replacement take
- **THEN** the studio preserves the previous timeline and offers the contiguous acknowledged prefix for review
- **AND** no missing beats are inferred and the live meter resumes without restarting playback

#### Scenario: A beat boundary is missing
- **WHEN** consecutive reports skip a beat or disagree on the boundary frame
- **THEN** capture ends before the gap even if the second report begins a new clip

### Requirement: Record and edit in the native studio
The SDL host SHALL capture acknowledged beat boundaries and immutable score text in bounded memory. The editor SHALL retain the previous timeline during a replacement, checkpoint outside the mixer and replay prepared clips independently of the editor frame rate.

#### Scenario: Change the tempo and revise a phrase
- **WHEN** a performer records a revision followed by a section cue, cancels another launch and edits the draft privately
- **THEN** the captured clips contain the performed sources, uninterrupted revision offset and restarted section offset
- **AND** replay follows their durations on the audio clock while the source editor stays private

#### Scenario: Edit and transfer a take
- **WHEN** a performer shortens, repeats or moves a block, then exports the arrangement
- **THEN** the web editor can open the changed order and the original frame ranges
- **AND** the desktop performer can undo or restore the original without replacing the private draft

#### Scenario: Recover without playing
- **WHEN** a replacement is interrupted, the take fills or saving fails
- **THEN** audio rendering never waits for disk and the studio distinguishes the previous arrangement from the captured prefix
- **AND** a valid checkpoint reopens silently and a malformed checkpoint is protected against automatic replacement

### Requirement: Retain a complete desktop set
The recorder SHALL keep up to 2,048 acknowledged clips within a separate bounded source budget. The 128-pass limit on a prepared song SHALL remain independent. Checkpointing, compiling replay and exporting SHALL stay outside the mixer.

#### Scenario: Recover across the former capture limit
- **WHEN** a performer captures 129 launches and the desktop quits during the replacement take
- **THEN** the next launch of Musik opens silently with the prior arrangement and the complete checkpointed prefix
- **AND** legacy checkpoints and format 1 projects remain readable

#### Scenario: Replay the Night set
- **WHEN** the three two-section songs at 72, 96 and 84 BPM rotate every 35 seconds through 100 changes in one hour
- **THEN** all 202 starts and 172,800,000 stereo frames at 48 kHz survive checkpoint and project transfer
- **AND** repeated score text shares bounded storage, each start keeps its own timing and song marker, and replay with the same renderer matches the live mix up to the final fade

#### Scenario: Reach a recording budget
- **WHEN** another accepted launch would exceed the clip or score storage budget
- **THEN** live sound continues, the previous arrangement remains intact and the studio explains the limit and offers recovery of the captured prefix
- **AND** a cancelled cue consumes no recording capacity and a failed checkpoint leaves the last successful file readable
