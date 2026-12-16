# Live set design

## Context

Build on the lossless score, launch receipts, script boundary and sample clock in the [first loop design](../add-first-live-loop/design.md). The [roadmap](../../../docs/implementation-plan.md) contains the language examples, curriculum and release targets. The new constraint is continuity across a whole set, including what happens if a device, pack or local save fails.

## Goals / Non-Goals

Keep the performance running while changing structure, recording a take, loading approved material and displaying the show. Support a local second screen and a foreground web session. Internet streaming, cloud accounts, remote collaboration, external MIDI control and mastering are outside this release.

## Decisions

### Extend the existing score in place

A short score remains valid. An expanded score adds named pattern declarations, timed sections and an optional song order. Keep all identifiers, delimiters, comments and spacing in the source token tree. Use an explicit selection to transform an anonymous row into a named pattern. Attached inline comments move with the row. Preserve standalone comments at their existing boundary when splitting a repeat. Reject ambiguous edits with an explanation and preview the proposed patch before committing it.

Compile named references into a validated acyclic graph. Each pattern supplies slots and a positive rational step in beats. Store a reduced fraction per duration and reject arithmetic overflow, cyclic references and expansions over a measured event budget. A repeated pattern advances modulo its own duration, independent of the bar ruler. A placement at `6.1` starts once on the first beat of bar six. Pattern starts beyond the section end are errors. Crop onsets at the boundary, with a bounded release for held notes. Never materialize the entire expanded set on the audio thread.

Process slow parameter changes as time-stamped ramps in the C engine. Key a seeded decision to the saved seed, a stable pattern identity, occurrence index and slot. The same take, reopened with the same packs, yields the same musically relevant events. Keep step, placement, repetition, pitch, variation and ramp fields directly editable in the block. The test corpus includes every supported construct, invalid partial edits and a corpus of actual library scores.

### Keep the audio clock continuous

A live revision inherits the current section's elapsed beats. A new section or song starts at its own beat one on the next available output beat, even when leaving a section early. At a song transition compute the boundary using the outgoing tempo, anchor the incoming tempo there, stop initiating outgoing notes and ramp old voices and effect tails down. Cap overlap by the preflight voice and memory budgets. Play the written song order until the player explicitly overrides it with a launch. A manually launched section loops until the next cue. A global Stop always takes priority.

Prepare each set on the UI side. Resolve versions, verify file hashes, cache all required assets, decode active and incoming samples and validate the memory cost of transitions. Before going offline verify the active resources plus the entire remaining set are locally accessible. Keep all files needed for the planned foreground web session in memory or verified persistent storage. Never mark an incoming cue ready until its voices and samples can play without a blocking operation. Preflight offers a smaller set when the measured budget is exceeded.

### Record musical time and exact versions

Arm Record for the next beat or start it with Play. Stop Recording ends capture at a beat boundary without stopping transport. Store an initial snapshot, then append acknowledged audio events for section transitions and score revisions. Each entry contains an absolute musical position, local offset, tempo, immutable score and pack identifiers, start frame, seeds and automation state. Store each referenced revision once. Snapshot continuous control state for recording that starts mid-phrase. Preserve outgoing releases across adjacent blocks.

The UI drains a preallocated receipt queue. Persist transactions to a separate journal and checkpoint after every accepted launch. Never write storage from the mixer. Warn promptly if persistence fails. Keep a bounded memory copy for export. If the receipt budget runs out, close the recoverable take at its last complete beat and notify the performer privately. Audio continues independently.

In the browser the live worklet limits outstanding reports on its message port. At eight unacknowledged reports it omits meter-only updates. At 32 it reserves the remaining capacity for beat boundaries. At 64 a missing boundary sends one overflow notice behind the valid prefix. The editor acknowledges the notice to resume current state reporting. The render loop and section scheduling run before these checks. Each new beat must match the preceding end frame and sample rate. The editor checkpoints the recovered prefix alongside the earlier timeline without changing the project format.

The SDL host splits rendering at the mixer’s next beat and accumulates up to 128 performed clips in preallocated storage. The UI copies changed clips under the stream lock and writes outside the lock. A versioned, length-prefixed checkpoint with a CRC keeps the previous timeline and unfinished replacement together. Save to a temporary file before renaming. Preserve a damaged or unknown file. Export the editable order and original frame ranges as browser project JSON.

Compile the native replay into immutable score and audience snapshots before starting the device. A revision continues at its recorded phrase offset when adjacent blocks line up. Otherwise the mixer seeks to the selected offset. Apply the 128-frame closing fade only to the last clip. Grade missions from the snapshot that actually played.

Derive timeline spans by subtracting consecutive start positions. An early transition trims the outgoing span. A revision preserves its source offset with a one-based `from` position. A later Launch never mutates a prior revision. Compress only consecutive, identical complete passes. Keep an immutable original and an editable copy. Compare ordered note and parameter events on replay. The 20-beat example in the plan is the first acceptance fixture.

### Give the audience its own surface

Use a second SDL3 window and graphics context on desktop. On the web open a same-origin stage window from a deliberate action with a dedicated message channel established after origin and source checks. The browser stage has its own WebGL context, a small scene loader and no audio device. Support an in-app preview when separate windows are unavailable. Detect device loss and handle window closure. Keep the master session on the performer surface.

Send a small allowlisted snapshot of the audible presentation at the measured output time. Include sequence number, position, tempo, public scene cues and active musical data. Rebuild high-contrast musical code for the overlay only from the active score's public tokens, using neutral labels in place of arbitrary user names. Highlight each sounding cell. Never forward a raw editor buffer, comment, path, private preview, future cue or diagnostic. Discard stale frames, resynchronize on reconnect and preserve blackout across recovery. Use a last-state mailbox for graphics so a slow projector drops frames and never holds the audio queue. Render an unmistakable private preview frame on the performer side.

### Library, storage and lessons

Use one versioned data manifest model for native folders and relative web files. Look up styles, pitch ranges, step lengths, tags, asset checksums, attribution and schema versions locally. Search metadata before downloading samples. Share immutable sample data across presets. Route cue monitoring only to a separately verified device or independent channels. Disable audible preview in a playing session when isolation cannot be guaranteed or the cue device disconnects. Test for leakage with a distinctive reference tone.

Keep scores readable as UTF-8 `.musik` files. A versioned project document records exact source, takes, dependencies and references to redistributable local samples. Keep raw draft and last valid revision in recovery storage. Use a temporary file and atomic replacement on desktop and a transaction in IndexedDB on web. Offer direct file export when storage is denied or ephemeral. Never execute a project's contents as Lua.

Implement missions as small installed Lua scripts over the existing event interface. Evaluate success against sounding events and explicit user actions. Ensure a preset preview cannot complete a mission. World rewards and prompts remain separate from the public presentation. Test each lesson with two different solutions and one near miss.

## Risks / Trade-offs

| Risk | Mitigation and verification |
| --- | --- |
| A projector stalls or disconnects | Exercise window loss, graphics reset and reconnect under load. Compare audio and capture traces. |
| A draft leaks to the audience | Use synthetic secret strings in private fields and assert absence from both serialized public messages and rendered text. |
| Browser background throttling | Measure foreground sessions on physical devices. Warn on visibility loss and explicitly resync after suspension. Keep mobile full-screen limitations visible. |
| A full collection exceeds mobile memory or hosting limits | Load only required packs, measure build and hosting size, test the preflight memory limit and ship only credited, compressed content within budget. |
| Replaying a changing score changes the past | Store versioned source and asset IDs, phase and random seed. Compare a replay before and after modifying an unrelated block. |

## Migration Plan

Read the first loop format unchanged. Migrate older project copies on save only after a backup. Preserve newer unsupported files as read-only. Publish the exact tested Pages artifact on `main`, keep its paired pack manifest and retain the prior build and pack versions for rollback. Mark the first release live only after a verified public performance smoke test.
