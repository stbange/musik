# Launch a live ambient change without losing the pulse

## Why

A musician who can already code needs to rehearse the moment an edit becomes audible. Two phrases of different lengths give the player something worth listening to while they learn to prepare, launch and undo changes under a running clock.

## What Changes

- Play a four-beat pad and a three-beat glass melody at 80 BPM. The phrases meet every twelve beats.
- Pair movable beat-grid blocks with exact, editable source. Show the correspondence between a cell and its token and keep one undo history.
- Keep edits private. Only the Launch key or button snapshots the current draft for the next beat. Continue the active loop through incomplete edits.
- Introduce the instrument through a short, skippable mission on a retro 3D observatory stage. Use the same controls in free play and on a phone.
- Run the same C engine on Windows, Linux, macOS and the web. Supply Lua lessons, scripts, artwork and audio in external folders.
- Prove the tested browser build can deploy from `main` to GitHub Pages. The [live sets change](../add-live-sets/proposal.md) completes the first release.

## Capabilities

### New Capabilities

- `pattern-editing` — One reversible score, movable blocks, local edits and common undo.
- `live-playback` — Independent phrase lengths, an audio clock and explicit beat-synchronized launches.
- `first-lesson` — An ambient performance challenge with equivalent touch, keyboard and pointer actions.
- `runtime-content` — Replaceable external content and safe recovery on every platform.

### Modified Capabilities

None. The repository starts with an MIT license and no shipped behavior.

## Impact

Introduce the C engine, SDL3 host, OpenGL and WebGL 2 renderer, restricted Lua lesson host, loose content, automated tests, packaging and future Pages workflow. Preserve MIT for code, credit original artwork and sounds under CC BY 4.0 and retain all dependency notices. This proposal is the first playable milestone of the [implementation plan](../../../docs/implementation-plan.md).
