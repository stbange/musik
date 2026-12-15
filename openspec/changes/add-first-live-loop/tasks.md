# Build the first live loop

Each item includes its completion check. The [full release plan](../../../docs/implementation-plan.md) continues beyond this first playable build.

The performance preview uses external synth presets and two original PCM WAVs. It includes a working browser instrument and a smaller desktop editor. See the [README](../../../README.md) for reproduction steps. Unchecked items include partial implementations with outstanding device or release checks.

## 1. Establish the four targets

- [x] 1.1 Set up C17, CMake presets, an engine target and headless CTest runner. Build and run one assertion on Windows, Linux and macOS.
- [ ] 1.2 Pin compatible SDL3, Lua and Emscripten releases with checksums and notices. Produce a browser shell with WebGL 2 and desktop windows with OpenGL 3.3 core. Check context creation and a readable unsupported-device error.
- [ ] 1.3 Add main-only Actions checks for strict OpenSpec validation, four builds, unit tests and separate 95% line coverage gates. Prove a deliberately uncovered local fixture fails the gate before removing the fixture.
- [ ] 1.4 Document exact configure, build and test commands and the native and web folder layouts. Repeat from a clean directory without global project tools.

## 2. Hear a loop on real hardware

- [x] 2.1 Stage original pad and glass WAVs with root pitch and pad loop points, a starter manifest and CC BY 4.0 credits beside the executable and web output. Verify the same files resolve from a different working directory and from `/musik/`.
- [x] 2.2 Implement checked decoding and bounded float mixing. Exercise invalid headers, sample-rate conversion, pitch, held notes, simultaneous onsets, voice exhaustion, fade-out and finite output in unit tests.
  - `tests/test.c` checks Silk and Opal at 44.1 kHz, corrupt headers, octave shifts, interpolation, looping, release and voice limits. `tests/host.h` checks both installed voices and the browser suite plays them before exercising missing and invalid files.
- [x] 2.3 Implement the frame clock and event renderer. Assert the exact onsets and 30-minute fractional-tempo cases in [live playback](specs/live-playback/spec.md) across multiple buffer sizes.
- [ ] 2.4 Connect SDL3 audio, explicit Play, Stop and device recovery. Check initial silence, first downbeat, suspend and resume on native and mobile browsers.
- [ ] 2.5 Profile a ten-minute loop while typing and rendering on a desktop, an iPhone and an Android phone. Log callback times and gaps. If needed, implement the separate AudioWorklet path in the design and repeat until no dropout is observed. Document the chosen backend.

## 3. Make the same loop editable twice

- [ ] 3.1 Promote the [example scores](examples/) to stable test fixtures and document the grammar. Parse both into their expected tempo and rows and reject out-of-range inputs with correct source spans.
- [x] 3.2 Implement the lossless token stream, grid projection and localized edits. Check [pattern editing](specs/pattern-editing/spec.md) with UTF-8 comments, CRLF, missing final newline and generated whitespace variants.
- [ ] 3.3 Share undo and redo across input modes. Verify a one-byte diff for the D5 to E5 edit and exact restoration after a drag, row insertion, block move with inline comment, tempo edit and invalid draft.
- [ ] 3.4 Compile valid drafts into immutable event plans. Run generated text-to-blocks and blocks-to-text cycles and compare bytes, controls and ordered events. Fuzz incomplete and oversized input under sanitizers.
- [ ] 3.5 Add the bounded plan handoff, receipt and cancellation logic. Force late launches, saturation, explicit cancellation, typing after Launch, stop and tempo changes during rendering. Verify one launch, correct phase and no stale sample access.
- [x] 3.6 Bind the Launch shortcut and touch button and show playing, queued and private states. Replay the 13-beat example, checking the target marker, first E5 at frame 72000 and unchanged sound through a syntax error.

## 4. Build the instrument and its stage

- [ ] 4.1 Draw two low-poly orbital paths in an observatory, markers and a sprite guide from loose files. Check rendered reference frames at beats 1, 4 and 13 on both graphics APIs and confirm graphics stalls cannot move musical events.
- [ ] 4.2 Implement movable grids, text editing, selected-token highlighting and transport controls. Replay the same editing task with keyboard and mouse and compare documents and audio traces.
- [ ] 4.3 Implement automatic touch layout, hybrid override, text composition and portrait rotation. Run the [360 by 640 lesson scenario](specs/first-lesson/spec.md) in browser automation and on devices. Verify no duplicate taps or lost focus.
- [ ] 4.4 Add readable errors, keyboard help, reduced motion and non-color beat cues. Complete a keyboard-only pass and compare audio traces before and after the accessibility switches.

## 5. Teach the first musical idea

- [x] 5.1 Implement versioned, restricted Lua lesson calls and a sample extension guide. Unit-test allowed actions, disallowed libraries, script timeouts and memory caps with the production host.
- [x] 5.2 Write the pitch launch and phrase alignment challenges, tiered hints, skip, retry and free play in Lua. Verify private, queued and cancelled edits cannot win, then solve by blocks and by typing.
- [ ] 5.3 Validate pack compatibility, paths, sizes, credits and activation before a swap. Run all [runtime content](specs/runtime-content/spec.md) failure scenarios and prove replacement files work with the same executable hash.
- [ ] 5.4 Observe five musicians who code trying the first mission. Record time to their first deliberate launch and an independent phrase-length change without collecting personal data. Revise and repeat if fewer than four succeed within one and three minutes respectively.

## 6. Package and publish the verified build

- [ ] 6.1 Produce three desktop packages and a web artifact from the same commit, including loose assets, scripts and license notices. Launch each unpacked package and verify the full lesson and free play.
- [ ] 6.2 Serve the artifact under `/musik/` with ordinary static-host headers. Run Chromium, Firefox and WebKit automation with real audio assertions, failed fetches, reloads and touch emulation. Retain reports and coverage as build artifacts.
- [ ] 6.3 Configure Pages to use GitHub Actions. Restrict deployment to passing builds on `main`, validate the job permissions and publish the exact artifact from 6.2 without creating a deployment branch.
- [ ] 6.4 Check the returned public URL, assets, first gesture, audible loop and mobile controls. Confirm the top README link matches, replace the planned status with the live status and document a tested rollback.

## Workflow follow-up

- Verify the implemented behavior against each scenario, then archive this change with OpenSpec and run strict validation on the resulting specs.
- Preserve the example scores in the test suite and update links after archiving. Recheck the live sets proposal against the accepted capabilities.
