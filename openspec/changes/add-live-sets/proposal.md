# Perform full sets and keep the performance editable

## Why

A sequence of live launches can become a composition. The player needs to move between prepared sections without interrupting the music, put a deliberate view on the projector and recover a take that can still be edited.

## What Changes

- Extend the first loop into named, repeatable patterns and sections with bar lengths, beat placements and safe live transitions.
- Record accepted section changes and revisions in musical time. Turn a take into a reversible score and a timeline of linked blocks.
- Add a searchable, credited instrument and musical phrase library, local projects and set preparation that can work offline after loading.
- Provide independent performer and audience views. Keep draft edits, private text and failure messages off the public display.
- Complete the short performance missions, rehearse a full set and publish the verified release through the existing main-only release path.

## Capabilities

### New Capabilities

- `arrangement-capture` — Section fit, variation, live recording and editable replay.
- `performance-display` — Audience output, set preparation, transitions and display recovery.
- `music-library` — Search, audition, import, credit, save and project recovery.
- `performance-training` — Progressive, music-driven rehearsal and free performance.

### Modified Capabilities

None in this proposal. These additions depend on the interfaces and invariants of [the first loop](../add-first-live-loop/proposal.md). Implement that change first. Reconcile any changes to its accepted requirements as explicit deltas before implementation.

## Impact

Extend the C score, scheduler, renderer, file handling and tests. Add Lua missions and loose packs under the existing licenses. Keep the same process, audio clock, SDL3 input model and web deployment. See the [release sequence](../../../docs/implementation-plan.md#5-implementation-sequence).
