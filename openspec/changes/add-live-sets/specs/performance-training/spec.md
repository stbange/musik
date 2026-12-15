# Performance training

## Purpose

Teach musicians to rehearse, change and recover a live set with the same tools they use on stage.

## ADDED Requirements

### Requirement: Short missions with musical evidence
The curriculum SHALL provide twelve independently accessible missions. Each SHALL state one performance goal, show or play a reference, accept equivalent solutions and provide optional help and a visible change to the retro world. All missions SHALL allow retry and exit into free play without losing work.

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
