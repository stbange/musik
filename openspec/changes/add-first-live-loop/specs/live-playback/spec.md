# Live playback

## Purpose

Let a player prepare changes in private, commit them on the beat and keep independent phrases in phase through a performance.

## ADDED Requirements

### Requirement: Sound starts with the player
Playback SHALL begin on beat one after a successful Play gesture, follow the audio clock and expose an immediate Stop action. A blocked audio device SHALL leave the transport stopped with a way to retry.

#### Scenario: Start on a phone
- **WHEN** a player waits a minute on the start screen and taps Play after loading
- **THEN** the first audible event starts on bar 1, beat 1 and the visible playhead starts there too
- **AND** no lesson step has completed while the device was silent

#### Scenario: Stop during a queued edit
- **WHEN** a player stops before a queued change takes effect
- **THEN** sound fades promptly, the pending launch is cleared and the draft remains editable
- **AND** pressing Play on a valid score starts at beat one

### Requirement: Independent musical periods
Each phrase SHALL repeat at its own length without resetting at a bar line. At any supported sample rate, onsets SHALL stay within one output frame of ideal musical time over a 30-minute render regardless of graphics cadence or audio buffer partitions.

#### Scenario: Three beats against four
- **GIVEN** [the opening score](../../examples/first-loop.musik) at 80 BPM and 48,000 frames per second
- **WHEN** the engine renders beats 1 through 13 across arbitrary buffer boundaries
- **THEN** D3 starts at frames 0, 144000, 288000 and 432000
- **AND** A4 starts at 0, 108000, 216000, 324000 and 432000
- **AND** D5 starts at 72000, 180000, 288000 and 396000

#### Scenario: Fractional frames per beat
- **WHEN** the same score runs at 137 BPM for 30 minutes at 44,100 Hz with fixed and irregular buffer sizes
- **THEN** both event lists agree and each onset is within one frame of its ideal position

### Requirement: Launch is explicit
An edit during playback SHALL stay private until the player invokes Launch by keyboard or touch. Launch SHALL freeze the current valid score and switch the entire performance at the next available beat, preserving the phase of a running section. A later unlaunched edit SHALL leave that snapshot unchanged. Display the target beat and distinguish the draft, queued and playing versions.

#### Scenario: Wait through a bar line
- **WHEN** the player changes D5 to E5, waits twelve beats, switches views and uses undo and redo
- **THEN** D5 keeps playing, the display marks the draft and no change is queued

#### Scenario: Launch and keep typing
- **GIVEN** the opening score playing at 80 BPM and 48,000 Hz
- **WHEN** the player launches [the E5 edit](../../examples/after-launch.musik) at frame 48000 and types F5 before beat 3
- **THEN** E5 sounds at frame 72000, the pad continues its held note and the next A4 occurs at frame 108000
- **AND** F5 stays private until a separate Launch

#### Scenario: Replace or cancel a launch
- **WHEN** the player explicitly launches two valid revisions for the same unrendered beat
- **THEN** only the second can play
- **AND** cancelling before that beat is rendered keeps the active version in place

#### Scenario: Recover from invalid input
- **WHEN** the player tries to launch an unfinished or unsupported draft
- **THEN** the active and any previously queued version remain unchanged, and the player receives a repair hint

#### Scenario: Handle a late request
- **WHEN** the next audible beat is already rendered when a launch reaches the engine
- **THEN** it targets the first available later beat and displays that beat to the player
- **AND** the audio neither restarts nor launches partway through a beat

### Requirement: Play a loose sample as a pitched instrument
The browser and native player SHALL load bounded mono PCM16 WAV files from a relative sample manifest before playback. The same voice names, MIDI roots and loop boundaries SHALL apply on all platforms. Sample playback SHALL interpolate between frames at the output rate, without reading files in the audio callback.

#### Scenario: Sustain a pad and let a glass strike finish
- **GIVEN** Silk at MIDI 57 with a 22,050-frame loop and Opal at MIDI 69 as a one-shot, both sampled at 22,050 Hz
- **WHEN** the player holds Silk at A4 and triggers Opal at A4 on a 44,100 Hz output
- **THEN** Silk repeats twice per second and Opal ends after 61,740 output frames with echo disabled

#### Scenario: Recover from an unavailable sample
- **WHEN** Silk is missing and Opal has an invalid WAV header
- **THEN** the remaining instruments load, a score using a missing voice fails validation and the opening synth loop still plays
