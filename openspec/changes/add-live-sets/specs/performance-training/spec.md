# Performance training

## Purpose

Teach musicians to rehearse, change and recover a live set with the same tools they use on stage.

## ADDED Requirements

### Requirement: Short missions with musical evidence
The curriculum SHALL provide eighteen independently accessible missions. Each SHALL state one performance goal, show or play a reference, accept equivalent solutions and provide optional help and a visible change to the retro world. All missions SHALL allow retry and exit into free play without losing work.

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

### Requirement: Rehearse arrangement edits
The browser SHALL add three independently accessible missions after the existing fifteen. Examples SHALL leave the draft and take intact. Only the playing version may earn a lantern.

#### Scenario: One exception
- **WHEN** the learner detaches a repeated pass, adds a one-time entrance and replays the arrangement
- **THEN** the light requires a rendered attack on that placement with sibling passes unchanged

#### Scenario: Crossfade
- **WHEN** a manual section cue lands on its first beat with more attacking layers than the preceding beat
- **THEN** the light is earned while the previous tails decay
- **AND** cancelled cues, silence and ordinary revisions cannot earn it

#### Scenario: Shorter bridge
- **WHEN** a recorded take of three or more blocks is shortened only inside the arrangement
- **THEN** a complete replay with matching material, offsets and unchanged outer blocks earns the light
- **AND** stopping early, editing after launch or leaving and re-entering the mission cannot earn it retroactively

#### Scenario: Perform with the keyboard while the stage is rendering
- **WHEN** a desktop browser user types a new line in Source and presses Ctrl+Shift+Enter during Crossfade
- **THEN** the browser accepts the text and cues the draft from beat one
- **AND** typing a clip length and pressing Tab commits that edit exactly once

### Requirement: Practice with native controls
The desktop host SHALL expose all eighteen mission IDs with keyboard guidance. Only the chosen mission may earn progress, using acknowledged audio or stage evidence.

#### Scenario: Rehearse a desktop transition
- **WHEN** the learner records two performed versions, opens Stage or finishes a replay in the corresponding mission
- **THEN** the respective challenge completes only on that action

#### Scenario: Perform native arrangement exercises
- **WHEN** the learner changes a single repeated pass, cues a denser first beat or shortens the middle of a recording
- **THEN** the relevant mission waits for the placed attack, the actual cue or the completed shortened replay
- **AND** interrupted attempts, private edits and cancelled launches earn nothing
