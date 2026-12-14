# First loop technical design

## Context

The [proposal](proposal.md) covers one learnable loop on all four targets. The two example scores define the input and the [playback scenarios](specs/live-playback/spec.md) define the expected events. The [roadmap](../../../docs/implementation-plan.md) extends these decisions to songs.

## Goals / Non-Goals

Prove that a musician can prepare a change by grid or code, wait for the right beat, then launch it without losing phase. Reuse that execution path for the full editor. Leave general-purpose programming, multi-song sets, package downloads and a general 3D scene editor outside this change.

## Decisions

### One document and one small grammar

Use UTF-8 bytes as the source of truth. In C, retain a token stream with byte spans for whitespace, comments, line endings and errors. A concrete syntax tree groups the tokens into rows. Derive controls and playable events from the same parsed rows. A regenerated pretty-printed AST would discard spelling and comments.

```ebnf
score    = trivia, tempo, trivia, row, { trivia, row }, trivia ;
tempo    = "tempo", gap, integer, line_end ;
row      = pack_id, gap, "[", slot, { gap, slot }, "]", line_end ;
slot     = pitch | "." | "-" ;
```

Here `gap` is one or more spaces or tabs. `trivia` covers blank and comment lines. `line_end` accepts trailing horizontal space, an optional `#` comment and LF, CRLF or end of file. Instrument IDs begin with a lowercase ASCII letter followed by lowercase letters, digits or underscores. The initial pack exposes `haze` and `glass`. A pitch uses A–G, optional sharp or flat and octave 1–7. A dot rests and a dash sustains a preceding note. Reject a hold at the start or after a rest. For the first milestone use 1–2 distinct instrument rows, 1–16 slots per row, integer tempo 40–240 BPM and a 64 KiB document limit. Reject oversize imports before replacing the current file.

Each slot lasts one beat. Display a 4/4 bar ruler while each row repeats on its own cycle. At elapsed beat index `i`, select slot `i mod length`. Toggling a note replaces its token, editing a tempo replaces its digits and a new row inherits the local line ending. A shared bounded history stores exact old and new ranges plus selections. A drag is one transaction. Each movable grid follows its source line. Move a line with its inline comment, preserving the file's final newline state. Incomplete edits remain raw, with a precise diagnostic and the last valid grid labeled read-only.

### A sample clock independent of the display

Use C17 and CMake with a platform-independent engine linked to an SDL3 application and a headless test executable. The editor compiles a bounded immutable plan outside the audio callback. Predecode the glass and pad samples to the device rate. Use prevalidated loop points for a held pad, pitched playback by resampling relative to a root note and short attack and release envelopes. Keep a fixed pool of voices with a documented, deterministic fade and replacement rule at capacity. Mix to stereo float with gain headroom, short ramps and a final safety ceiling. Validate that all output remains finite.

For a fixed tempo segment, beat `i` occurs at `origin + round(i × sample_rate × 60 / BPM)` frames. Use checked 64-bit arithmetic and a carried remainder or absolute index. A frame includes both channels. Split a buffer at any launch or event inside its half-open interval. At a launched tempo change, rebase time on the acknowledged beat and retain the musical beat counter. Preserve independent phrase phase on edits. Keep unchanged sustained voices sounding. Release replaced voices smoothly and start any new sustained note at its correct phase. Stop fades voices and resets phase.

| Version | Audio behavior | Display |
| --- | --- | --- |
| Draft | Edited freely, never read by the mixer | Selected text and blocks, or a repair hint |
| Queued | Frozen explicitly launched revision, target beat assigned by the audio side | Outline changes and count down to the acknowledged target |
| Playing | Plan in use until the next accepted boundary | Solid cells, bar number and beat cursor |

Only the explicit Launch command (Control/Command+Enter, button or tap) takes a valid private snapshot. Pressing Enter alone edits source. A second explicit Launch can replace a pending revision. Typing, switching views, undo and invalid Launch never change pending or active revisions. Cancel is available until the target is rendered. The initial Play action explicitly starts the loaded score. Stop remains immediate.

On native builds use an SDL3 audio stream and preallocated single-producer/single-consumer queues for plan slots and acknowledgments. Make the audio side own the frame counter and the first still-renderable boundary. Drop superseded revisions, retire slots only after acknowledgment and keep sample memory alive through voice tails. Reject excess launch requests visibly and reserve cancellation/Stop capacity. Never wait, allocate, parse, call Lua or do file I/O in the mixer. If a change has already been rendered, mark it as committed. A correction requires a fresh Launch.

On the web, first measure the single-threaded SDL3 Emscripten audio path on actual mobile browsers under scene and typing load. Gate the choice before building more UI. If main-thread stalls interrupt audio, run the same C mixer as a separate non-shared Wasm instance in an AudioWorklet. Supply the compiled module, preloaded sample data and versioned commands via the message port outside `process()`. Neither path requires pthreads, shared memory or special isolation headers. Start audio in the Play gesture, freeze progression on suspension and offer explicit resume. Use the measured output latency to align the beat display and lesson signals with playback.

### A small boundary for Lua and replaceable files

```text
musik[.exe]                  desktop entry point
assets/
  packs/starter/             manifest, presets, WAV files, demo scores
  models/  sprites/          meshes, textures, guide and glyphs
  shaders/                   desktop and web shader sources
  credits/                   asset credits and license notices
scripts/
  lessons/  stage/           installed Lua source
```

Resolve files from the executable directory independently of the current working directory, or from the folder beside the app bundle on signed macOS builds. Ship the same relative folders beside `index.html`, app JS and Wasm on Pages. The web loader resolves against the page URL and fetches the startup manifest followed by its named files. Do not embed assets in code or a monolithic data bundle. Allowlist relative paths, reject traversal and symlink escapes, cap decoded sizes and verify format, version and references before activating a pack. Use last working resources on failure and a clear retry page when first load fails.

The C host sends read-only timing, hit and action events to Lua on the UI thread. Lua can request hints, stage cues and lesson transitions through a short allowlist. It can submit ordinary private editor actions. Only player input can issue Launch. Sandbox installed text scripts with a bounded allocator and instruction hook. Omit I/O, network, OS, debug, native module, dynamic loader and bytecode access. Abort a failed lesson independently of playback. Data packs and song imports supply data only. Restarting with an edited folder is sufficient for the first milestone.

### One interactive scene and equivalent inputs

Use SDL3 events and app callbacks. Share mesh buffers, sprite batching and rendering logic across OpenGL 3.3 core on desktop and GLES 3/WebGL 2 on the web with external shader variants. Keep the scene low resolution and draw labels and editor at display resolution. Map key, pointer and touch actions to the same commands and deduplicate synthesized mouse events. On mobile, use a four-cell phrase viewport, a note picker, a single active editor and persistent transport and Launch controls. Use browser text input for composition, clipboard and software keyboard support. Preserve raw line endings with range patches when browser input normalizes newlines.

## Risks / Trade-offs

| Risk | Mitigation and evidence |
| --- | --- |
| SDL web audio competes with rendering | Run a loaded playback trial before committing to the browser backend. Record dropouts and callback headroom. |
| A correct score sounds late | Measure hardware latency separately from frame-accurate event placement. Compare rendered onsets with stage markers. |
| A Lua script stalls the editor | Execute a runaway lesson in tests. Require budget termination and a working Stop button. |
| A phone screen cannot fit 16 full-size cells | Test four at a time with numbered phrase navigation, portrait rotation and the keyboard open. |
| macOS OpenGL is deprecated | Exercise a core profile on a real Mac and isolate graphics calls in the renderer. |

## Migration Plan

There is no installed project format to migrate. Package from `main`, test from a subdirectory, deploy the exact tested Pages artifact and check the URL returned by Actions. Keep the previous passing artifact or rebuild its commit for rollback. Preserve user work across retries. The first release has no earlier binary to restore, so a failed preflight leaves deployment disabled.

## References

[SDL3 Emscripten guide](https://github.com/libsdl-org/SDL/blob/main/docs/README-emscripten.md) · [Emscripten audio worklets](https://emscripten.org/docs/api_reference/wasm_audio_worklets.html) · [GitHub Pages deployment](https://github.com/actions/deploy-pages)
