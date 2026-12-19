# Build the live-set release

These tasks follow [the first loop](../add-first-live-loop/tasks.md) and map to milestones B–F of the [implementation plan](../../../docs/implementation-plan.md). Verify the accepted first-loop specifications before applying this change. Each item includes its completion check.

## 1. B · Projects and library foundations

- [ ] 1.1 Define versioned project and pack documents and document the migration path. Round-trip the original standalone scores and preserve unknown newer versions without overwriting them.
- [ ] 1.2 Implement atomic desktop saves, IndexedDB transactions and portable file transfer. Inject quota errors, permission denial and interruption. Verify the last good revision and current draft can be recovered.
  - The browser keeps the unfinished draft and last valid source together in local storage. Tests cover quota errors, permission denial, a competing tab, an unknown version, export and retry. Desktop reads legacy checkpoints and writes an atomic checkpoint with the draft, sections, set list and takes. Independent draft autosave and IndexedDB remain open.
- [ ] 1.3 Add dependency checks, path and expansion limits and a missing-pack report. Exercise [project recovery](specs/music-library/spec.md) across desktop and web, including a hostile archive.
- [ ] 1.4 Build a metadata-only catalog with filters, favorites and relative asset fetches. Find a three-beat ambient counterline and verify startup requests exclude other packs.
  - The browser fetches collection metadata and the score catalogue on first open. Automated desktop and touch checks cover lazy loading, three-beat results, key fitting and favorites after reload. Lagoon scores load with the first library request or when the set is added. Selective sample loading and a metadata-only index remain open.
- [ ] 1.5 Implement safe visual or isolated audible previews, Keep, Layer and Cancel. Capture the main mix and verify no cue tone leaks before Launch, including on device removal.
  - Stopped auditions use a short independent worklet. Live previews are visual only. The studio tests compare both audio channels across 700 buffers, check take and Stage isolation, and simulate a failed device. Hardware removal and independent cue monitoring remain open.
- [x] 1.6 Prototype a second desktop and same-origin browser window. Simulate blocked pop-ups, a single-screen phone and a closed stage. Document viable display and audio limits.
- [ ] 1.7 Publish a contributor guide with a sample pack, Lua mission and sprite replacement. Reproduce each change without changing the executable hash.

- [x] 1.8 Browse the [desktop library](../../../README.md#explore-the-desktop-library), filter by category, length and favorites and preview a stopped phrase. Verify all 1,117 entries and byte-exact undo of a layered melody.
- [x] 1.9 [Import browser projects](../../../README.md#open-a-browser-project-on-desktop) with confirmation and bounded validation. Check original frames, repeated terms, incomplete drafts, interrupted saves, legacy checkpoints and mobile re-import in `tests/studio_checks.h` and `tests/transfer.cjs`.

## 2. C · Evolving ambient material

- [x] 2.1 Extend the grammar and movable grids with named patterns, subdivisions, rests, holds, chords and transposition. Compare bytes, controls and event lists for 10,000 seeded round trips and the full score corpus.
  - `tests/editor.cjs` compares controls, source bytes and ordered score events across 10,000 generated linked cases and 1,004 shipped scores. The separate Afterglow exercise checks capture and rendered playback.
- [ ] 2.2 Implement rational steps and bounded reference expansion. Verify triplets at 137 BPM, rejected recursion, oversized repeats, cropped endings and exact phase after a new length is launched.
- [x] 2.3 Add polyphonic preset voices, envelope controls, gain, mute, solo, filtering, delay and reverb. Render impulse and sustained-note fixtures, checking tails, peak bounds and real-time cost.
  - [Night Harbour](../../../README.md#shape-a-sound) demonstrates the controls. `tests/test.c` measures envelope levels, filter response, isolated delay taps, room decay and song boundaries. `tests/catalog.cjs` reports offline WebAssembly render times and peaks for the example and a 12-layer stress score. Live device profiling remains in the first-loop checklist.
- [x] 2.4 Add slow parameter ramps and reproducible seeded changes in both editors. Verify ramp endpoints and equal event lists across save, load and replay.
  - [Tidal Lights](../../../README.md#evolve-a-loop-while-you-play) demonstrates automation and pass rules. The browser and SDL editors change the same source. Frame tests check held voices, curve values and seeks. The browser test records a seed change, reopens the project and compares attacks, source cells and stereo output across 4,700 worklet blocks.
- [x] 2.5 Author missions 2–7 in Lua. Run each with two solutions, a missed cue, retry and an exit to free play. Verify [performance training](specs/performance-training/spec.md) and document the controls.
  - The original missions 2–7 have alternate solutions, missed cues, retry and free-play tests in `tests/editor.cjs`. [Missions 13–15](../../../README.md#rehearse-evolving-phrases) add the planned glide and seeded bar comparison without reassigning earlier lanterns. The browser has ten playable examples. C tests exercise cue timing, real voice signal and matched bars. Browser and native checks cover the new controls.
- [ ] 2.6 Complete the ambient pack and measure production effort. Validate the first 16 instruments, 64 rhythms, 32 melodies, eight chord sequences and three songs with automated renders, listening review and credits.
  - [Lagoon 1.0.0](../../../README.md#play-lagoon) supplies the full inventory above and a shared six-layer starter. The catalog checks sample boundaries, melodic contours, rhythm timing, distinct renders and levels. The worklet test plays all 12 song sections. Credits are in the manifest and `docs/credits.txt`.
  - On 15 December 2026 the first authoring pass took about six minutes of agent time from sound design through the first arrangement renders. This excludes integration tests, deployment and musician review. Excerpts of all three mixes were checked and the bass, wind, hat and brush levels were adjusted. A musician still needs to audition every item solo and with a backing part.

## 3. D · Song structure and recording

- [x] 3.1 Implement section durations, simultaneous layers, single placements and repeat handles. Confirm 18 bars at 80 BPM last 54 seconds and the flares start at bars 9 and 15.
- [x] 3.2 Implement linked editing, Make unique and structural undo. Verify the untouched bloom stays identical and undo restores all bytes including comments.
  - The browser checks detach pass two of Bloom. The editor tests change one pitch, compare the other pass and undo the replacement and split. Pattern controls support the same operation on a single layer.
- [x] 3.3 Add section cues and phase-aware revision launches. Compare the next-beat activation of a new section with the uninterrupted local phase of an edit.
- [x] 3.4 Journal acknowledged starts, revisions, seed state, tempo, offsets and end positions. Replay the [20-beat take](specs/arrangement-capture/spec.md) and compare event positions, pitches and parameters.
  - The browser retains the original recording through edits and recovery. [Moonrise](../../../README.md#rearrange-a-recorded-take) records 7 + 5 + 8 beats using the audio worklet. Tests compare source snapshots, beat offsets, frame boundaries, attack masks, source cells and 720,000 stereo frames including the final replay fade. Native recording is covered by 3.8. Instrument version pinning remains open.
- [x] 3.5 Add timeline move, trim, repeat and split gestures plus keyboard and touch equivalents. Compare resulting source, timeline and replay after reopening on another target.
  - Browser controls support drag, taps, arrow keys and exact beat or pass cuts. Tests cover one-step undo, cancelling a drag and launching a frozen copy on the next beat. `tests/transfer.cjs` exports a desktop take at 137 BPM, imports the file into a fresh touch context, restores the original and plays the edited order. Native keyboard editing is covered in 3.8. Physical touch devices still need verification.
- [x] 3.6 Force storage exhaustion, receipt saturation and termination during browser capture. Verify recovery through the last complete checkpoint and uninterrupted playback after a persistence fault.
  - Browser checkpoints preserve both the previous timeline and acknowledged beats of the new take. Automated checks cover interruption, failed audio startup, clip limits and continuous audio during quota errors. The browser now limits outstanding reports to 64. Tests stall delivery, compare stereo output sample for sample, inject beat and frame gaps and reopen the saved prefix. `tests/rehearsal.cjs` also terminates an isolated Chromium renderer during recording and verifies silent recovery in a new tab.
- [ ] 3.7 Author missions 8–10, record an example take and document how to edit it. Run automated alternate solutions and a two-pack beta with license and audition checks.
  - Moonrise is a recorded two-collection example with an editing exercise and credits. The [three arrangement missions](../../../README.md#rehearse-an-arrangement) ship as 16–18 to preserve existing lanterns. Tests check alternate solutions, silent or cancelled cues, early stops, private edits and completed replays. The two-pack musician beta remains open.
- [x] 3.8 Bring capture, editable Timeline, the three arrangement missions and checkpoint recovery to the native host. Repeat the browser fault and replay checks on desktop.
  - The [native recorder](../../../README.md#record-a-desktop-take) captures up to 2,048 clips and replays prepared versions on the sample clock. The SDL host test checks all six previously missing missions, cancellation, private drafts, one-step undo, a three-tempo stereo comparison, failed saves, capacity, restart from a partial checkpoint and corruption. The transfer test opens the native export in Chromium and checks original frame ranges. The transfer suite can run the downloaded project through the SDL importer before touch import. Physical desktop devices remain unverified.

- [x] 3.9 Record the full Night set across desktop and web, retain recovery on capacity and persistence faults, and replay with shared score storage.
  - [The accelerated rehearsal](../../../tests/full_set.cjs) checks the 202 starts at 48 kHz in both directions. [Host checks](../../../tests/take_checks.h) cover clips 127–129, the 2,048-clip limit, the distinct score budget, oversized export, interrupted writes, and silent recovery. [Checkpoint fixtures](../../../tests/studio_checks.h) cover both earlier formats. Browser tests include quota exhaustion on Stop. Real-time device checks remain in 4.6.

## 4. E · Full sets and audience output

- [x] 4.1 Add ordered set lists, dependency preflight, caching and transition memory estimates. With the network disconnected, launch each ready song and verify a deliberately unavailable one leaves the current song intact.
  - The [browser set list](../../../README.md#perform-a-set-in-the-browser) checks the shared synth bank, clip limits, score payload and worklet availability. Browser tests disconnect before the first launch and check that no requests occur. Native set lists are covered by 4.7. Preflight of external sample packs remains open.
- [x] 4.2 Implement preloaded song changes, outgoing voice ramps, incoming tempo boundaries and continuous take capture. Verify no duplicate attacks, missing events or stuck voices across 100 transitions.
  - The C engine checks 100 tempo changes and the release of old voices and delays. The worklet retains the current plan until a manual cue plays. Tests verify last-buffer cancellation, automatic sections, delayed draft edits, editable song boundaries and matching stereo samples on replay.
- [x] 4.3 Complete the audience renderer, active-code overlay and isolated public state feed. Check the [display contract](specs/performance-display/spec.md) with a private test string, a delayed launch and a rejected draft. Verify a single audio output.
  - The browser sends public musical tokens over an origin- and window-checked channel with one frame in flight. The native projection follows the acknowledged live revision or prepared replay clip and shows only musical captions. Tests check delayed publication, redaction, highlights, stalled delivery and stereo continuity. Hardware latency calibration remains open.
- [ ] 4.4 Add blackout, reconnect, single-screen preview, keyboard operation and touch recovery. Close windows, lose a graphics context and unplug a projector during recording. Validate the active state and clock after reconnection.
  - The browser suite covers a blocked pop-up, touch and keyboard return, WebGL context loss where supported, reload and reconnect during capture. Both hosts retain blackout across projector closure. Physical cable removal and recovery still need a hardware rehearsal.
- [ ] 4.5 Author missions 11–12 and a soundcheck guide. Rehearse a full transition and reopen the recorded set on native and mobile web.
  - The README includes a soundcheck. The browser Soundcheck mission accepts a connected window or an explicit local preview. Desktop missions 10–12 now use the recorder, Stage and complete replay. A full multi-song rehearsal on physical devices remains open.
- [ ] 4.6 Run a one-hour foreground show with three prepared songs, 100 live launches, network loss and projector recovery. Record device and timing data, compare replay and require zero audio underruns.
  - The simulated hour in `node tests/performance.cjs --hour --set` checks 202 starts at the expected output blocks. A real-time device rehearsal combining network and projector loss is still needed.

- [x] 4.7 Prepare and [perform desktop sets](../../../README.md#perform-a-desktop-set) from draft, timeline and loose examples. Verify preflight, next-ready launch, boundary cancellation, private list edits, recording and restart with the SDL mixer.

## 5. F · Release readiness

- [ ] 5.1 Complete the eight-pack library. Verify distinct inventory counts, hashes, pitch ranges, timing, credit entries and listening review against the [library targets](specs/music-library/spec.md).
- [ ] 5.2 Replay all eighteen missions using keyboard and touch, check high contrast and reduced motion and rerun the five-player learning trial. Fix any blocked path and record the results.
- [ ] 5.3 Run strict OpenSpec validation, per-language unit coverage gates, sanitizers, fuzz corpus and cross-platform system tests. Retain reports at the release revision, including a failure check below 95% unit line coverage.
- [ ] 5.4 Check all desktop bundles and the production web artifact for loose files, MIT and CC BY 4.0 notices, third-party terms and the cold-load budget. Verify clean launch, recovery and a set on each platform.
- [ ] 5.5 Deploy the tested build to Pages through the existing main-only workflow. Verify the live URL, audience preview, touch Launch and README link. Exercise rollback before announcing readiness.

## Workflow follow-up

- Archive the change only after verifying the release evidence. Revalidate the resulting capabilities, update links and retain the prior build and its content manifest.
