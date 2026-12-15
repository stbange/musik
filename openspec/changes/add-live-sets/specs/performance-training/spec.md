# Performance training

## Purpose

Teach musicians to rehearse, change and recover a live set with the same tools they use on stage.

## ADDED Requirements

### Requirement: Short missions with musical evidence
The curriculum SHALL provide fifteen independently accessible missions. Each SHALL state one performance goal, show or play a reference, accept equivalent solutions and provide optional help and a visible change to the retro world. All missions SHALL allow retry and exit into free play without losing work.

#### Scenario: Meet after twelve beats
- **WHEN** the performer launches two phrases whose first markers align every twelve beats
- **THEN** the mission accepts any allowed pitches and instrument choices that satisfy the requested alignment
- **AND** the world responds only after the alignment is heard

#### Scenario: Cancel at the beat boundary
- **WHEN** the player tries to cancel a queued version
- **THEN** Hold the floor awards its lantern only when the audio engine confirms that version was still pending
- **AND** a late cancellation cannot remove a newer cue

#### Scenario: Enter performance mode
- **WHEN** a player leaves a mission for a set
- **THEN** their score remains editable, tutorial prompts stay private and stage tools are immediately available
- **AND** returning later restores progress without overwriting the performed version

### Requirement: Rehearse a complete transition
The final challenge SHALL use the normal set, audience and recording controls to rehearse the same operations available during a show.

#### Scenario: Finish the rehearsal
- **WHEN** a performer preflights a set, opens audience output or its local preview, launches a transition, records it and reopens the take
- **THEN** the saved transition and its timing can be changed in the timeline and the source reflects the edit
- **AND** the learner can start another set without unlocking extra controls

### Requirement: Rehearse evolving material
The studio SHALL preserve the twelve existing mission IDs and offer three more accessible independently in the browser and desktop editor. A performer SHALL be able to cue a private draft from its first beat on the next beat without changing normal Launch timing. Practice SHALL use the actual playing revision. No queued, cancelled, muted, rehearsed-in-isolation or unlaunched edit may earn a light.

#### Scenario: Perform a glide
- **WHEN** a performer cues a nonconstant automation lane of at least four beats from bar one
- **THEN** the studio waits for signal from that layer near the start and end and the full duration before awarding the light
- **AND** a repeating curve also requires signal around its turning point

#### Scenario: Hear a transformed pass
- **WHEN** a loop plays a note in its ordinary order and then sounds a note from a different source position on a later conditional pass
- **THEN** the second light can be earned by reverse, rotate or shuffle
- **AND** a skipped pass, an unchanged order or a change only to rests does not suffice

#### Scenario: Repeat a seeded phrase
- **WHEN** a manually cued first bar sounds two distinct semitone choices on a layer
- **THEN** the studio retains the first bar's seed, tempo, instrument, timing, holds and pitches for comparison
- **AND** only another complete cue from bar one with the same seed and matching events earns the light
- **AND** a mismatch allows a further attempt, and Retry starts a fresh comparison

#### Scenario: Hear a reference privately
- **WHEN** playback is stopped and a performer auditions a lesson example
- **THEN** the browser plays it in isolation without changing the draft, take, stage or progress
- **AND** editing a practice starter is opt-in and undoable
