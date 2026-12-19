# Musik · Implementation plan to 1.0

**Start with the recorder.** A performer should be able to play for an hour, take the recording home, reopen it on a different device and change one passage without losing the performance. This is the release test that connects the editor, clock, project files, library and stage.

[Next three commits](#first-three-commits) · [Build order](#build-order) · [Release checklist](#7-release-checklist) · [Original design](docs/implementation-plan.md)

This plan starts at [8b1e716](https://github.com/stbange/musik/commit/8b1e716d2236d75d862aa32a14739a598e70bd1b). Use it for remaining work and estimates. The original plan explains the musical design. The two OpenSpec checklists track evidence for individual requirements.

## What already works

| Area | Verified starting point | Gap that affects release |
| --- | --- | --- |
| Performance | The C engine plays independent loops, chords, samples, effects, automation and seeded variations. Launch commits a snapshot on a beat. Both hosts have sets, recording, replay and a separate stage. | At the starting revision the 202-start show exceeded the desktop limit of 128. [Step 1](#1-record-a-whole-set-without-losing-a-take) now covers the full set. Device loss and real-time endurance need hardware tests. |
| Editing | The browser has movable grids, linked patterns, arrangement gestures and an editable order line. Desktop has source, a clickable grid, motion controls and a keyboard timeline. | The desktop grid draws six rows and 13 cells per row. The engine allows 12 rows and 64 cells. Whole-song text, linked editing and history need to work across views. |
| Projects | Format 1 projects travel both ways. Browser recovery uses local storage. Desktop reads legacy checkpoints and writes an atomic session checkpoint. | Desktop stores one working session. Source edits made after the last checkpoint can be lost on exit. Instrument versions and dependencies need to travel with the music. |
| Learning and content | Both hosts have 18 Lua missions and 1,117 searchable entries. Lagoon and Night provide playable sets. | Desktop progress resets. A scene can be one score from a song. Count complete songs separately and verify licenses, listening quality and accessibility. |
| Delivery | [Four targets passed](https://github.com/stbange/musik/actions/runs/50098341919). The last local runs reported 96.09% C lines including SDL host checks, 98.39% JavaScript and 100% Lua. | Separate unit evidence from integration evidence. Pages currently uploads the checked-in web directory independently of the full verification build. |

**Reproduce the baseline.** From the repository root, `node tests/catalog.cjs` checked metadata and signal for all 1,117 entries at the starting revision. `node tests/performance.cjs --hour --set` rendered 172,800,000 stereo frames and reported 202 starts. Both ran offline. The capture limit is defined in [take.h](src/take.h) and enforced by [the native recorder](src/native.c). A successful worklet simulation alone cannot demonstrate recording capacity or physical output reliability.

## Build order

Estimates are proposed **remaining engineering effort** for one experienced full-time developer. They exclude original music and art production, musician review, recruiting, device access and signing lead time. Re-estimate after steps 1 and 4 using actual results. The total is 15–29 engineer-weeks. The earlier greenfield estimate included work already delivered.

| Step | Player-visible outcome | Depends on | Engineer-weeks |
| --- | --- | --- | ---: |
| 0 | A failed build leaves the working studio online | Current preview | 1–2 |
| 1 | Record, recover and replay the whole reference set | 0 | 2–4 |
| 2 | Keep several projects and reopen them with the right sounds | 1 for the saved take format | 2–4 |
| 3 | Edit every desktop block with the same precision as text | 0 | 3–5 |
| 4 | Write or arrange an entire song interchangeably | 1, 2, 3 | 2–4 |
| 5 | Explore a finished library and progress through the observatory | 2, 3, 4 for final lessons | 2–4 |
| 6 | Perform safely with a projector and real audio hardware | 1, 2 for final set rehearsal | 2–4 |
| 7 | Install, play, recover and perform on all targets | 0–6 and content review | 1–2 |

**Suggested sequence for one developer.** Deliver steps 0 and 1 together as a recording update. Start desktop editing with the next change, then complete project storage before adding whole-song editing. Start hardware measurements immediately and run them again after changes to audio, storage or graphics. Begin music review with Lagoon now. Start producing more packs once the manifest in step 2 is stable.

**Milestone demonstrations.** After 1, record the reference show and reopen it in both directions. After 4, compose and edit a whole song from either view. After 6, play the same material for a room. After 7, repeat the demonstration on the public build and clean desktop installs.

### First three commits

1. **Make the existing performance test cover capture.** Reuse the Night set, 72/96/84 BPM and 35-second cue spacing from [the worklet test](tests/performance.cjs). Drive the [SDL host](tests/studio_checks.h) with a detached stream. First pin behavior at clips 127, 128 and 129, including recovery of the previous take, a visible capacity warning and uninterrupted sound. Record a failing 202-start acceptance case locally. Land the full success assertion with its fix.
2. **Protect the last working Pages build.** Join verification and deployment as described in step 0. Keep manual rollback available. Verify a failing check prevents publication in a local workflow test. Keep only passing changes on `main`.
3. **Remove the recorder bottleneck.** Separate song preparation limits from take capacity. Store repeated score text once and retain bounded references per captured clip. Update recovery and replay together, then enable the 202-start assertion. Follow with cross-platform export and interruption checks before closing step 1.

## 0. Protect the preview and expose failures

- Update [Verify Musik](.github/workflows/verify.yml) and [Pages](.github/workflows/pages.yml) so one pinned Emscripten build produces the exact artifact exercised under `/musik/` and deployed after the required jobs succeed. Keep the existing web files usable during migration. Reject a stale commit and serialize deployments. Grant Pages write permission only to the deploy job.
- Inventory first-party C, Lua and handwritten browser JavaScript. Retain the current tests while separating unit coverage from host and browser integration. Include adapters and unexecuted files. Merge platform-specific lines by source location. Fail independently below **95% executable lines per language before rounding**, or if a source or report is missing. Publish branch data separately. Prove each gate with a temporary uncovered fixture.
- Run the real browser → SDL → touch transfer path in CI using `MUSIK_NATIVE_HOST` and `MUSIK_NATIVE_TAKE`. Keep reproducible seeds, timing traces and reports with the commit. Pin build dependencies and actions. Verify the clean build instructions and a readable unsupported-graphics error.

**Exit test.** A deliberately failed local check blocks deploy. A successful candidate serves its tested Wasm, scripts and sounds from the repository prefix. Record the artifact digest, commit and previously working artifact for rollback.

## 1. Record a whole set without losing a take

- Trace [capture and replay](src/native.c), [checkpoint storage](src/take.c), [project transfer](src/project.c), [browser capture](docs/app.js) and [order expansion](docs/order.js). One initial song plus 100 changes across two-section songs gives **101 × 2 = 202 starts**. The original worklet simulation now has a companion [capture and transfer test](tests/full_set.cjs).
- Give captured history its own bounded storage. Keep the existing 128-pass per-song preparation budget independent. Start with the browser's 2,048-pass take ceiling as a compatibility target. Measure memory at 202 and 2,048 passes. Keep a separate byte budget, display remaining capacity and reject oversized transfers before replacement. Avoid multiplying the large fixed score and display arrays.
- Prepare immutable score versions outside the mixer. Keep them alive while referenced by the stage, pending cue, capture, replay or undo. Record offsets, song boundaries, seed, tempo, beat and frame ranges only after playback acknowledges them. Drain compact records outside the callback. Ensure long replay can keep up without reading files or parsing in the callback.
- Read existing checkpoint versions and format 1 exports. Test interruption before and after each durable write. On exhaustion or failed persistence retain the previous take and the last complete recorded prefix, explain what was saved and allow export while sound continues.

**Exit test.** At 48 kHz, the one-hour fixture renders 172,800,000 stereo frames. Capture all 202 starts and compare every offset, tempo, event and frame boundary after desktop → browser → desktop and the reverse. Repeat with varying buffer sizes, an edit after Launch, a cue cancelled 32 frames before the boundary and a forced restart. Compare PCM at the same rate and bank up to the intentional final fade. A supported limit reached in testing must leave a playable recovery copy.

**Implemented and tested offline.** The [full-set rehearsal](README.md#rehearse-a-full-set-offline) covers all 202 starts. Desktop checkpoints store identical text once per take, with an independent budget of 2,097,280 bytes. Replay compiles six scores for Night. On Linux x86-64, the replay table plus compiled scores and text occupied 215,997 bytes for the 202 starts and 90,440 bytes for 2,048 repeats of one short score. These figures exclude allocator overhead, the instrument bank and session buffers. The mixer appends bounded clip records and new source bytes without allocation. The UI snapshots the changing tail under the audio lock and copies completed rows and strings outside it. A failed final save on either host retains both versions for review.

**Still open.** Measure device latency and underruns during a real show, test disconnects and confirm projector recovery on hardware in step 6. The 8 MB format 1 transfer ceiling and browser storage quota still apply. Step 0 remains a separate delivery change.

## 2. Keep projects portable and recoverable

- Add New, Open, Save As, Duplicate, Recent and Restore Backup to both studios. Separate user settings, favorites and mission progress from the shared musical document. Save the private draft independently of the last valid score and take. Show unsaved state, checkpoint time and explicit Export.
- Use one atomic desktop save per project and transactional IndexedDB storage in the browser. Migrate the current single session and browser local storage by copying and verifying before switching. Keep the old copy until the migrated project reopens. Detect competing writers and offer a separate copy.
- Specify the next portable format in OpenSpec before writing it. Store exact UTF-8 source, section and order spelling, immutable original, edits, frame rate, seeds and versioned dependencies. Read legacy `.musik`, format 1 and earlier checkpoints. Offer a compatible export when representable. Explain any incompatible limits before saving. Keep unknown newer files intact.
- Define stable IDs, versions, hashes, sizes, relative paths and credits for sounds and packs. Validate paths, counts and expanded sizes before activation. A missing dependency should identify the exact song and offer repair or read-only recovery. Imported projects cannot execute Lua. Keep installed scripts separately trusted.

**Exit test.** Create two projects. Leave one with a syntax error and the other with an interrupted replacement take. Kill and reopen each host. Both projects reopen silently with the right draft and recoverable music. Exercise a full disk, quota denial, corrupt backup, two tabs, missing instrument, unsupported version and a path outside the pack. Verify the old data survives each failure.

## 3. Finish the desktop editor

- Start with a scrollable ruler, synchronized source selection and keyboard focus across all 12 tracks and 64 cells. Keep transport and the distinction between private, queued and sounding versions visible. Add readable token diagnostics and a clearly marked, read-only last valid grid during a syntax error.
- Replace the one-step swap with bounded undo and redo across text, grid and arrangement gestures. Use the existing C parser's byte spans. Preserve CRLF, tabs, Unicode comments, whitespace and missing final newlines. Coalesce each drag or composed text insertion into one operation. Escape cancels an unfinished gesture.
- Add movable rows and timing handles, keyboard move commands, cell insertion and deletion, chord editing, naming, linked uses and **Make unique**. Expose fades, envelopes, effects, draggable automation and seeded pass previews. Provide precise numeric controls beside graphical edits. Keep the active mix untouched until Launch.

**Exit test.** Edit the last cell of track 12, move its row with an inline comment and change a linked chord. Undo and redo from the other view. Run both hosts through 10,000 seeded cases and the shipped score corpus. Compare exact unchanged bytes, intended edit spans, selection and event traces. At 80 BPM the opening D5 → E5 edit changes one byte and sounds at frame 72,000 at 48 kHz when launched at one second.

## 4. Make song structure part of the score

- Define a backwards-compatible whole-song document for named patterns, sections, local tempo and seed, explicit lengths, repeats, offsets and song boundaries. Keep short scores valid. Use the existing [Dusk and Bloom example](docs/assets/dusk.musik.json) and [Moonrise recording](docs/assets/moonrise.musik.json) as migration fixtures. Keep separate score and order editors as focused views of the same document.
- Specify grammar, byte spans and diagnostics in OpenSpec first. Compile validated sections into the existing C score representation. Share timing rules with the Emscripten build. Preserve the exact source of imported format 1 clips. Reject cycles, duplicate names, invalid positions and excessive expansion without replacing the private document.
- Give both timeline editors drag, tap and keyboard operations for move, trim, repeat, split, link and detach. Show a common bar ruler with cropped tails, one-time entrances and per-pass variation. Distinguish a placement beyond its declared section from a valid placement hidden by trimming.
- Specify fractional placement syntax before implementing it. Keep existing one-based `bar.beat` meaning. Use integer ratios until sample conversion. Preserve local phase on revision, reset it on a section cue and use the outgoing tempo for a song handoff. Support launching a frozen edited timeline from desktop during playback.

**Exit test.** Show a three-beat phrase filling eight beats as 3 + 3 + 2. At 80 BPM play 18 bars in 54 seconds with bell entrances at bars 9 and 15. Detach the second Bloom, alter it and undo both edits byte for byte. Verify Moonrise's 7 + 5 + 8 beats, then check triplets at 137 BPM over 30 minutes at 44.1 and 48 kHz within one frame of the rational clock.

## 5. Finish the musical world and learning path

### Library and extensions

- Audit the existing 146 voices, 576 rhythms, 296 melodies, 72 chord sequences and 27 scenes. Track complete editable songs in a separate inventory. Normalize events and compare renders to flag renamed, transposed or duplicate material. Preserve existing identifiers and favorites when regrouping.
- Curate eight release packs across ambient, downtempo, electro, house, techno, chiptune, lo-fi and breakbeats. Reuse suitable material. First complete a two-pack musician beta, then fill measured gaps. Require at least **128 distinct instruments, 512 rhythms, 256 melodies, 64 chord sequences and 24 editable songs** across the collection. Log solo and backing-track listening results, loop seams, tuning, levels, CPU cost and attribution. Estimate remaining production time from the two reviewed packs.
- Load searchable metadata first. Fetch and decode selected sounds or prepared sets on demand. Measure the current eight-sample and 160-preset limits before expanding the resident bank. Pin active and queued assets until released. Preserve starter playback if a pack goes offline. Add desktop key fitting, role filters, range warnings and comparison with the draft while stopped.
- Ship a guide for adding a sample, changing a Lua mission and replacing a sprite or model beside the executable. Verify the executable hash stays identical. Keep code, Lua and shaders under MIT. Credit original art, recordings and authored musical material under CC BY 4.0 with creator, source, license and modification history. Keep third-party terms and player ownership intact.

### Lessons, visuals and input

- Preserve all 18 mission IDs. Save desktop progress independently of projects. Match reference playback, retry, skip, alternative musical solutions, hints and return to free play. Grade heard events and completed actions. Never award progress for auditions, cancelled cues or drafts.
- Finish the low-poly observatory with loose models, orbit markers, a sprite guide and visible changes as missions are completed. Drive the stage from acknowledged beats. Keep Lua lesson and theme hooks versioned, bounded and outside the mixer. Provide a fixed camera, numbered positions, high contrast and meaningful non-color cues.
- Complete keyboard and tap alternatives, focus handling and text composition. At 360 × 640 CSS pixels keep 44 × 44 targets, the selected beat group and transport accessible through rotation and the software keyboard. Retain automatic touch controls and the hybrid override.

**Exit test.** Play every mission by keyboard and touch, check reference frames at beats 1, 4 and 13, and compare the audio with graphics stalled. Test missing and damaged packs, script timeout and offline retry. Observe five musicians who code. At least four should deliberately launch a change within one minute and independently change the phrase alignment within three. Revise and repeat if either goal fails.

## 6. Rehearse on real equipment

- Add a private soundcheck for device, sample rate, buffer size, latency and underrun counts. Test startup, suspend, device removal, sample-rate changes and explicit restart. Preserve the take up to the last acknowledged beat if the main output disappears. Clear stale cues and never start unexpectedly on another device.
- Keep live audition visual unless an independent cue output is explicitly configured and verified. When supported, route headphones separately and test removal during a preview. A lost cue must fall silent. Compare the public mix, recorder and stage against uninterrupted playback.
- Preflight every song, script, sound and visual. Show starting tempo, required versions, memory use, unavailable songs and repair options. Prepare the active and incoming songs without callback allocation, parsing, Lua, disk or network access. Confirm the full prepared foreground session works offline.
- Calibrate the projector against audible output. Exercise blackout, code visibility, one-screen return, context loss, a stalled window and physical unplugging. Restore the current state without replaying old frames. Inject a private comment and file path and inspect both the public feed and rendered output for leaks.

**Exit test.** Run ten minutes of editing under load on Windows, Linux, macOS, physical iOS Safari and Android Chrome. Then run the one-hour three-song, 100-change rehearsal on the release matrix. Disconnect the network and restore the stage during recording. Require zero audio underruns, missing or duplicate attacks, private disclosures and lost accepted launches. Test intentional audio-device removal separately. Save the hardware, versions, latency measurements, counters, original take and replay comparison with the build ID.

## 7. Release checklist

| Gate | Required evidence |
| --- | --- |
| Musical correctness | Byte, structure, event and audio comparisons for the opening loop, Dusk and Bloom, Moonrise and the full set. Reproduce any failure with a saved seed. |
| Safety and recovery | Sanitizer and parser mutation runs, race checks where supported, bounded imports, failed writes, version migrations, audio loss and stage privacy tests. |
| Platform parity | Clean Windows, Linux and macOS packages opened from another directory with spaces in its path. Chromium, Firefox and WebKit automation under `/musik/`, plus the physical phone and projector rehearsals. |
| Content and teaching | Validated pack manifests, musician reviews, 18 complete mission paths, five-player results, accessible controls, loose assets and all notices. |
| Delivery | Strict OpenSpec validation, separate 95% unit gates, four passing targets from one revision and retained reports. Measure the proposed 5 MiB compressed first-play budget on a cold mobile connection. Sign where credentials are available and disclose unsigned packages. |
| Rollback | Rehearse switching back to the last passing artifact without losing newer project data. Then verify [Pages](https://stbange.github.io/musik/), the first README link, first-gesture audio, touch Launch, audience preview, a project transfer and the build digest. |

**Final walkthrough.** On a clean install, finish First Light, layer a three-beat melody, save Dusk and Bloom, vary only the second Bloom and launch it. Switch songs with the stage visible and the network disconnected. Recover the projector, stop recording and send the project to the other host. Shorten the middle phrase, replay, then restore the original. Check that the audience never saw a private change and the restored performance matches the captured one.

**Release rule.** Keep the preview designation until all gates have recorded evidence. If a hardware configuration fails, retain the last working build, document the failing setup, fix the smallest reproducible case and rerun that gate.

## How to track the work

Use [First live loop](openspec/changes/add-first-live-loop/tasks.md) and [Live sets](openspec/changes/add-live-sets/tasks.md) for individual completion checks. Unchecked items include partly implemented features. Check the existing evidence before adding work. Add an OpenSpec scenario for a new behavior before implementing it. Do not mark a hardware scenario complete from a simulator result.

| Plan step | First live loop tasks | Live sets tasks |
| --- | --- | --- |
| 0 · Verification | 1.2–1.4, 6.2–6.4 | 5.3, 5.5 |
| 1 · Capture | 3.5 | 3.4–3.6, 3.8, 4.2, 4.6 |
| 2 · Projects and packs | 5.3 | 1.1–1.3, 1.9 |
| 3 · Desktop editor | 3.1–3.4, 4.2, 4.4 | 2.1, 2.4, 3.2, 3.5 |
| 4 · Song language | 3.1–3.5 | 2.2, 3.1–3.5 |
| 5 · Library and learning | 4.1–4.4, 5.1–5.4 | 1.4–1.5, 1.7–1.8, 2.5–2.6, 3.7, 5.1–5.2 |
| 6 · Live hardware | 2.4–2.5, 3.5 | 1.5–1.6, 4.1–4.7 |
| 7 · Release | 6.1–6.4 | 5.1–5.5 |

Work only on `main`. Apply the [pinned Ponytail guidance](openspec/config.yaml) to each change. Keep the C17 engine, SDL3/OpenGL desktop host, Lua scripts and Emscripten web host. Reuse existing parser, mixer and tests. Rebuild the web artifacts whenever shared C changes. Verify locally before a fast-forward push. Archive each OpenSpec change when its own scenarios pass, repair links and validate again.

**After 1.0.** Revisit MIDI hardware, offline WAV or stem export and optional voxel scenery after the live-set release. They are outside the estimates above.
