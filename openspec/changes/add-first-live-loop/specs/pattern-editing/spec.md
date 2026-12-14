# Pattern editing

## Purpose

Let a player learn by moving between visible beats and editable code without losing their work or changing the music.

## ADDED Requirements

### Requirement: Reversible pattern views
The editor SHALL expose tempo, ordered instrument blocks, pitches, holds and rests as editable text and equivalent visual controls. Switching views without editing SHALL preserve all source bytes and persistent block information. Each row, beat and step SHALL be selectable in either view.

#### Scenario: Preserve the author's document
- **GIVEN** a valid UTF-8 loop with a non-ASCII comment, tabs, a blank line, trailing spaces, CRLF and no final newline
- **WHEN** the player switches from text to blocks and back ten times
- **THEN** all bytes, row order, instrument choices and step positions match the original
- **AND** the playback event list is unchanged

#### Scenario: Start from blocks
- **WHEN** the player adds a three-beat glass block, enters A4 and E5 around a rest, changes the tempo and returns through text to blocks
- **THEN** the same block, tempo, notes and rest are present and the text represents each change exactly once

### Requirement: Local edits and common undo
A block gesture SHALL patch only its corresponding source range. Text and blocks SHALL share one undo history. Undo and redo SHALL restore both views.

#### Scenario: Change one pitch in a block
- **GIVEN** `glass  [A4 . D5]    # three beats`
- **WHEN** the player raises the last pitch to E5
- **THEN** the line reads `glass  [A4 . E5]    # three beats` and the changed token is highlighted
- **AND** undo in the text view restores the original line and grid exactly

#### Scenario: Change a phrase length from the keyboard
- **WHEN** the player inserts a rest before the closing bracket in the glass line
- **THEN** the grid shows a fourth cell and a four-beat duration
- **AND** undo from blocks removes that cell and redo restores it without launching either version

#### Scenario: Move a grid as a block
- **WHEN** the player moves glass above haze by dragging, keyboard or the Move action
- **THEN** the matching source line and its inline comment move together
- **AND** selection follows the moved block and the active performance is unchanged

### Requirement: Recoverable drafts
The editor SHALL preserve incomplete, unsupported and invalid input verbatim, mark the affected range with a useful correction, and prevent stale controls from silently overwriting the draft. Only a complete valid draft can produce a new performance.

#### Scenario: Missing closing bracket
- **WHEN** the player removes the closing bracket, changes views and returns to text
- **THEN** the unfinished text is intact, a repair hint identifies the missing bracket and the last valid grid is clearly marked and read-only
- **AND** restoring the bracket makes the grid editable again without launching the draft

#### Scenario: Unknown instrument or unsupported note
- **WHEN** the player enters an unavailable instrument or the pitch H9
- **THEN** the editor identifies the offending token and offers a valid replacement
- **AND** the broken input stays available for correction or undo
