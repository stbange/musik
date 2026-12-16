# Musik · From a changing phrase to a live set

**Implementation plan for [stbange/musik](https://github.com/stbange/musik) · `main` only**

Start a soft four-beat pad. Let a three-beat glass melody move against it. Raise one note while you listen, then wait. Your audience hears exactly the same music until you press **Launch**. The next beat brings in your change and the two phrases stay in motion.

[First session](#1-the-first-minute) · [Language](#2-the-score-is-the-program) · [Missions](#3-rehearse-a-performance) · [Library](#4-a-library-worth-exploring) · [Build order](#5-implementation-sequence) · [Architecture](#6-engine-scripts-and-files) · [Tests](#7-how-a-build-earns-release) · [Delivery](#8-working-on-main-and-shipping)

**Design brief.** Make a performance instrument for someone who already knows music and programming. Movable pattern blocks contain beat grids with live source alongside. Launch by key or tap, perform sections in any order and keep a take as an editable timeline. Short missions bring a retro 3D world to life. The first release includes full sets with audience output.

**Planning scope.** These are proposed designs and acceptance tests. The syntax, tempo, visual setting, budgets, estimates and library counts are starting points for playtesting. Implementation and deployment follow this planning commit.

## 1. The first minute

A low-poly observatory stands above a dark sea. A large ring has four markers for the pad. A smaller ring has three for the glass notes. A sprite travels around each ring at one cell per beat. Their first markers align every twelve beats, when the lighthouse sweeps the horizon. An open dome reveals the next musical layer. The visual timing comes from what is sounding.

```text
PERFORMER                80 BPM     1.2       NEXT BEAT  1.3       [ Launch ]
                          Beat grid                        Source
≡ Haze    · 4 beats       [D3][ —][ —][ —]                 haze  [D3 - - -]
≡ Glass   · 3 beats       [A4][ ·][E5]                     glass [A4 . E5]
                                    ↑ edited
Active slot D5 / Draft E5   /   Nothing queued              [ Undo ] [ Stop ]
```

| Time | Mission | What to listen for |
| --- | --- | --- |
| 0–10 s | Tap **Play**. Watch one 12-beat cycle. | The glass phrases shift against the pad. They realign after 9 seconds. |
| 10–25 s | On the glass block, change D5 to E5. The matching token highlights immediately. | D5 still sounds. Rehearse the change in your head while the pattern runs. |
| 25–40 s | Launch with **Ctrl+Enter**, **⌘+Enter** or the touch button. | The version changes on the next beat. The E5 sounds when its own slot next comes around. |
| 40–60 s | Add a fourth slot, a rest, in the text editor. Launch and listen again. | The two phrases now start together every four beats. Undo and Launch to bring the drift back. |

At 80 BPM a beat takes 750 ms. Press Launch at 1.0 seconds and the changed note arrives on beat three at 1.5 seconds. The pad is still holding. If you type F5 after Launch, E5 is still the note that arrives. [Starting score](../openspec/changes/add-first-live-loop/examples/first-loop.musik) · [Launched score](../openspec/changes/add-first-live-loop/examples/after-launch.musik)

**Interaction.** Selecting a cell locates its source token and vice versa. A handle moves a block, with keyboard and tap-to-move equivalents. Dragging a row in the stack changes its display order. Moving a block along a section ruler changes its musical start. On touch-first phones, show a scrollable four-cell viewport, note picker and a Code tab at the current selection. Keep the beat, Launch, Cancel and Stop reachable above the software keyboard. On wide screens show both editors. Support high contrast, reduced motion and a manual override on hybrid devices.

## 2. The score is the program

### What the player writes

```text
tempo 80
haze   [D3 - - -]   # four beats
glass  [A4 . D5]    # three beats
```

This small declarative language describes music. The application uses Lua for extensions. One row creates one movable pattern block. One slot lasts a beat by default. A dot rests and a dash holds the previous note. Each row repeats independently. The grid shows its length and phase, and groups slots against a common bar ruler.

The whole first lesson fits in those three lines. When you need a structure, **Name pattern** creates reusable blocks. This is the proposed extended syntax for the live-set release.

```text
tempo 80

pattern air    = haze  [D3 - - -]
pattern drift  = glass [A4 . E5]
pattern ripple = pluck [D5 . A4 . F5 . . .] step 1/2
pattern flare  = bell  [A5 - . .]

section dusk 3 bars {
  air
  drift
}
section bloom 6 bars {
  air
  drift
  ripple
  flare at 6.1
}

song dusk, bloom * 2, dusk
```

| Expression | Visual control | What you hear |
| --- | --- | --- |
| `[A4 . E5]` | Three-cell grid with a rest in the middle | A three-beat cycle against a four-beat pad |
| `step 1/2` | Subdivision selector on the grid | Eight cells fill four beats |
| `air` and `drift` | Stacked linked blocks | Two loops begin together and repeat at their own lengths |
| `flare at 6.1` | One block pinned to bar 6, beat 1 | One chime in the last bar of each bloom |
| `bloom * 2` | Repeat handle showing two linked passes | Two six-bar sections in succession |

```text
Song bars       1–3        4–9             10–15           16–18
             ┌─────────┬────────────────┬────────────────┬─────────┐
Sections     │ dusk    │ bloom          │ bloom          │ dusk    │
             └─────────┴────────────────┴────────────────┴─────────┘
Flare                      at bar 9         at bar 15
Time         0 s       9 s              27 s             45 s     54 s
```

The two dusk blocks last three bars each. The two blooms last six each. At 80 BPM in 4/4 this makes **18 bars, 72 beats, 54 seconds**. The chime entrances at bars 9 and 15 become arranger tests.

### Treat time as part of the language

- **Fit a phrase.** A section explicitly states its length. Start each layer at the section origin, repeat it to fit and release a cropped note at the next section. A three-beat pattern inside eight beats plays 3 + 3 + 2. Show the clipped tail. A numbered placement plays once. Mark positions outside the section as errors.
- **Subdivide.** Store positions as rational beats until conversion to output frames. A step of `1/3` fits three slots into a beat. The display labels `bar.beat` as two one-based integers. `6.1` means the first beat of bar six. It is never six and a tenth bars.
- **Vary.** Start with independent lengths. Add transposition, chord cells, repeated groups, slow filter and space controls, then repeatable seeded variations with visible controls. Show which passes will change. Limit expansion and reject reference cycles before Launch.
- **Preserve momentum.** An edit to the current section retains its elapsed beat count. Launching another section begins its local beat one at the next master beat. A section loops until the next live launch. A song follows the written order. A take follows the recorded order.
- **Control linked edits.** Highlight every use of a definition before editing it. **Make unique** copies the selected occurrence under a fresh name and splits surrounding repeats in one undoable change. Changing the second bloom can leave the first untouched.

### What gets recorded

Select **Record** and launch freely. Capture the musical events the engine accepted, including exact revisions, elapsed positions and tempo. A timeline block is a reference to a frozen score version. Pulling a block edge changes its length. Moving it changes the order. Reopening its grid or source edits the same document.

Suppose dusk starts on beat 1, an edit to dusk lands on beat 8, bloom starts on beat 13 and recording closes on beat 21. The recorder names the revision `dusk_2` and writes the following arrangement alongside the saved definitions.

```text
song dusk for 7 beats, dusk_2 from 8 for 5 beats, bloom for 8 beats
```

The result lasts 20 beats. The middle block enters at local beat 8. This preserves the glass phrase's position when the pitch changed. Compress identical complete passes into repeats. Keep a working copy of the take before editing. Unlaunched drafts and cancelled cues never enter the recording.

### What lossless means

1. **Unedited round trip.** Text → blocks → text returns identical bytes, including comments, blank lines, Unicode and line endings. Blocks → text → blocks returns the same ordered structures, references, values and durations. Derive layout from score order. Store view preferences separately.
2. **Edited round trip.** Patch source ranges and retain untouched bytes. Moving a block moves its attached comments. Keep inline comments with their row, preserve stand-alone section notes and provide a diff before large rewrites. A repeat stays a repeat until deliberately split. Each transaction has one undo across both views.
3. **Playing round trip.** Compare pitches, note lengths, instrument IDs, timing and parameter events before and after each conversion. Invalid text remains recoverable with a highlighted range. The last good version keeps playing. A new valid Launch can replace a pending version. Typing, undo and an invalid Launch cannot.
4. **Extension rule.** Every musical construct ships with text syntax, editable controls, serialization and round-trip tests. Imported songs never contain executable Lua. An extension can supply named presets and parameters through a documented schema.

## 3. Rehearse a performance

A short mission is a rehearsal inside the working studio. The performer can listen to a target, try a change, see when it will land, and keep the result. Three levels of help reveal the musical cue, the relevant control and a worked solution. No timed failures. No gear locked behind progress. A new light, bridge, tide line or constellation rewards each milestone.

| Mission | Performance challenge | Success condition |
| --- | --- | --- |
| 1 · First light | Prepare E5, then Launch | The changed note sounds on its due beat with the pad uninterrupted |
| 2 · Two orbits | Change a phrase length and bring it back | Show four-beat alignment, then twelve-beat alignment |
| 3 · Wait for it | Prepare a second edit after Launch | The committed version plays while the next draft stays private |
| 4 · Hold the floor | Repair a broken line and cancel an unwanted cue | Neither mistake reaches the performance |
| 5 · Countercurrent | Add a layer with a different period | A requested alignment occurs with the original pulse intact |
| 6 · Open the sky | Change tone or space over several bars | The glide is audible and arrives at its target on time |
| 7 · A moving pattern | Repeat a variation reproducibly | Replaying the same seed produces the same event sequence |
| 8 · One exception | Detach a single repeat and place a chime | Only that occurrence changes |
| 9 · Crossfade | Launch a denser section on cue | It enters on beat one of its own grid while old tails decay |
| 10 · Take two | Record a jam and shorten its middle | The edited timeline and text replay identically |
| 11 · Soundcheck | Prepare a set and recover from a display interruption | The main mix continues and the audience view reconnects safely |
| 12 · Night watch | Play a short set, save the take and reopen it | A captured transition can be moved and replayed |

The published tutorial keeps the original twelve mission IDs stable for saved lanterns. The glide and seeded replay challenges in this design are available as 13 · Open the sky and 15 · Same stars. Mission 14 · Turn the tide introduces conditional transformations between them. See [Rehearse evolving phrases](../README.md#rehearse-evolving-phrases) for the controls and completion criteria. The browser maps the arrangement exercises 8–10 above to [16 · One exception, 17 · Crossfade and 18 · Shorter bridge](../README.md#rehearse-an-arrangement). The original Take two remains mission 10.

All goals use musical state and heard events where possible. Accept equivalent scores. Keep a player's previous version when retrying, persist progress locally and hide prompts on stage. Observe five musicians who can code in each learning trial. Aim for four to launch a deliberate edit within a minute and independently change the alignment within three minutes.

### Performance mode

Preflight a set list before the room opens. Each song shows its starting tempo, required packs, expected memory and readiness. Resolve all assets used by the set. A missing item disables that transition and suggests a repair. Keep the current sound running. Allow the performer to follow the list or jump to any ready song. With no network after preparation, a loaded set must survive a full hour in the foreground.

On desktop, place an independent audience window on a projector and leave the editor on the primary display. A web user can open the same view in a second window from a deliberate action. A one-screen phone supports a stage preview and a deliberate return to editing. Mirroring a screen cannot hide the editor. Show that warning before the show. Include blackout, reconnect and a full rehearsal path. Only the performer instance produces audio.

**Proposed audience view.** The 3D world fills the projector, with the code currently making sound in a high-contrast overlay. Highlight the sounding cells and fade idle lines. Reconstruct the overlay from acknowledged musical events and their active definitions. The audience never receives your private notes, unfinished drafts or queued changes.

## 4. A library worth exploring

Make the most useful material easy to hear. Filter for ambient phrases that work over a held D, choose a length and see the matching grid and code. Use **Keep**, **Layer** or **Cancel**. During a set, audible previews require a separate verified cue output. Otherwise show a visual preview until playback stops. Keeping a choice adds it to the private draft. Launch is still required.

| Cumulative target | Instruments | Rhythm patterns | Melodies | Chord sequences | Remixable songs |
| --- | ---: | ---: | ---: | ---: | ---: |
| First loop | 2 | 0 | 2 | 0 | 0 |
| Creative beta | 32 | 128 | 64 | 16 | 6 |
| Full collection | 128 | 512 | 256 | 64 | 24 |

Build eight curated packs starting with ambient and expanding to downtempo, electro, house, techno, chiptune, lo-fi and breakbeats. The first pack emphasizes pads, glass, plucks, field textures, long decays and playable phrases of contrasting lengths. A typical pack contributes 16 instruments, 64 rhythms, 32 melodies, eight chord progressions and three songs. Mix drum one-shots, sampled instruments and original synth presets. Count distinct playable items. A key change or rename does not count as another melody.

**Production workflow**

1. Author a small pack by hand. Assign stable IDs, pack and schema versions, names, style, role, tempo range, key or scale where meaningful, meter, length, difficulty and dependency IDs. Keep sample paths relative.
2. Store rhythms and melodies as real editable scores. Mark pitched and unpitched content. Offer key-aware transposition with a range preview. Let users filter by style, instrument, bar count, key, difficulty and favorites.
3. Validate references, sample sizes, pitch range, event density, clipping, loop seams and licenses. Flag duplicate normalized event lists and audio hashes for review. A musician auditions each accepted item in isolation and in a mix.
4. Ship a small starter set with each build. Include the full collection as loose native packs and fetch selected web packs on demand. Keep a versioned manifest, cache by content hash, verify before activation and allow retry without stopping playback. Start with a proposed 5 MiB compressed first-play budget. Measure on a cold mobile connection before setting the final budget.
5. Put creator, title, source, license link and modification history in the pack and a visible credits panel. Apply [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) to project art, samples and authored musical material. Use MIT for code, including Lua, shaders and build tools. Keep existing third-party terms and provide a project-specific credits file for shared projects that reuse library works. Never silently relicense a player's original music.

## 5. Implementation sequence

Start with the [first loop checklist](../openspec/changes/add-first-live-loop/tasks.md) for A. The [live sets checklist](../openspec/changes/add-live-sets/tasks.md) covers B–F. A is the first playable preview. F is the first full release. These are engineering estimates for planning, with content production budgeted separately.

| Milestone | Work and dependencies | Exit demonstration |
| --- | --- | --- |
| **A · First loop** · 5–8 engineer-weeks | Start with the clock, sample mixer and web audio trial. Connect the reversible grid and source editor, explicit Launch, 3D observatory, Lua lesson and packaging. | Complete one mission on the four targets using touch on mobile and keyboard on desktop. Keep the pad sounding through a typo. Publish the tested preview to Pages. |
| **B · Keep a session** · 3–5 | After A, version scores and pack references. Add atomic project recovery, library search, safe audition and editable file transfer. Start a display prototype to expose device limits early. | Save a loop on desktop and open it in a browser. Restore a draft after forced closure. A missing pack leaves the score readable. Project the rehearsal without exposing the editor. |
| **C · Evolving phrases** · 4–7 | Extend A and B with named patterns, subdivisions, holds, chords, sample tuning, synth envelopes, filtering, delay and reverb. Add transposition, slow changes and seeded variation with block equivalents. | Complete missions 2–7. Round-trip a three-against-four pattern, replay its variations and audition the first full pack. |
| **D · Arrange and capture** · 4–7 | Build on C. Add explicit section lengths, placements, linked occurrences, Make unique, section launches and take capture. | Play the 18-bar example, change only the second bloom, capture the 20-beat jam and compare replay events. Finish missions 8–10. |
| **E · Full sets** · 4–7 | Combine B and D. Add preflight, song cues, tempo changes, smooth transitions, independent display, blackout, reconnect and continuous capture across songs. | Perform a 60-minute prepared set with 100 launches across three songs. Disconnect the network and projector. Verify no audio dropouts or private data on the public display. Finish missions 11–12. |
| **F · First release** · 3–5 | After A–E and content review, finish accessibility, stress sessions, device calibration, signed packaging where credentials are available, documentation and rollback. | A clean download opens on all targets. All 12 missions, pack checks, coverage gates, session recovery and live Pages tests pass. |

**Parallel content work.** Start original observatory art, two sounds and lesson copy alongside A. After the pack format stabilizes in B, measure effort on one complete pack. Reach the two-pack beta alongside D and the eight-pack target before F. Check the actual rate of authoring, review and attribution before forecasting the collection. A rough allowance of 45–90 minutes per item across 984 items is about 18–37 full-time person-weeks before scene art and lesson production. Songs will take longer than individual patterns.

**Estimate limits.** The engineering ranges total 23–39 person-weeks for one experienced full-time engineer, assuming content production can run separately. These are initial estimates without measured throughput. Re-estimate after the mobile audio trial, the first reversible edit, the display prototype and the first complete content pack. Allow extra calendar time for real-device testing, platform signing access and music review. Optional voxels, external MIDI hardware and offline WAV export can follow the live-set release.

## 6. Engine, scripts and files

| Area | Owns | Boundary |
| --- | --- | --- |
| `src/score/` · C17 | Token spans, syntax, diagnostics, edit history and compilation | Produces a validated plan or a recoverable draft with errors |
| `src/audio/` · C17 | Musical clock, voices, mix, effects and take timing | Consumes immutable events and prepared sounds. No Lua, parsing or disk I/O in audio callbacks |
| `src/app/` · C17 + SDL3 | Input, text composition, UI, file loading, project storage and script host | All input routes to the same editing and transport commands |
| `src/render/` · OpenGL | Shared mesh and sprite drawing, selection, text, beat markers | Reads playback state. A dropped frame never advances the music |
| `scripts/` · Lua | Lesson goals, prompts, success checks, guide behavior, stage choreography and themes | Installed scripts receive versioned events and request validated actions |
| `assets/` | Models, textures, fonts, shaders, presets, sounds, scores, manifests and credits | Replace files without recompiling. Keep original sources and derivative notices |
| `web/`, `tests/` | Minimal browser glue, test harnesses, recordings and expected outputs | Keep score and DSP logic in the shared C engine |

See the [technical design](../openspec/changes/add-first-live-loop/design.md) for grammar, queue ownership, the web audio fallback and API limits. See the [live set design](../openspec/changes/add-live-sets/design.md) for phase tracking, capture and audience isolation. Keep the desktop folders beside the binary, independent of the launch directory. For a signed macOS bundle, locate editable folders beside the application bundle so editing content preserves its signature. Verify a moved package and paths containing spaces. Web files remain separate under the same relative paths, including Lua, art and sounds.

**Extending Musik.** Ship one documented example of each extension. A musician adds a WAV and a pack entry, a teacher copies a Lua lesson and changes its goal, and an artist replaces a model and sprite. The host validates versions, sizes and paths before activation. Installed Lua can react to events such as `bar_started` or `hit_played` and request a hint or cue. No project import executes a script. Only add an API call when a real lesson or instrument needs it.

**Project data.** Keep `.musik` human-readable. Store format version, exact source and versioned pack references together in a portable project document for editing across devices. Preserve raw draft bytes and last valid source separately in recovery storage. Keep personal progress and UI settings local. Export a dependency list and offer an optional project bundle with redistributable user sounds. Never silently substitute missing instruments. Validate paths, counts, total expanded size and schema before import. Open newer unsupported versions read-only and preserve the original on migration.

**Persistence.** Write into the OS user-data directory or IndexedDB, separate from installed resources. Save to a temporary file then replace atomically or use a browser transaction. Retain the last good revision, surface quota or permission errors, and offer immediate file download. Web users can pick or drop files into their local workspace. Changes to hosted content require a new Pages artifact. No user account or server is needed.

## 7. How a build earns release

Measure **at least 95% executable-line coverage from unit tests** independently for all first-party C, Lua and any handwritten browser JavaScript. Count the complete production source inventory, including adapters and files the test runner never loads. Merge per-platform unit data by source line for conditional code. Exclude only tests, vendored libraries and generated outputs. Fail on missing reports, an unaccounted source or a ratio below 0.95 before rounding. Report branch coverage alongside lines. Keep end-to-end runs separate from the unit coverage result.

| Check | Automation and failure conditions |
| --- | --- |
| Unit gates | CTest plus LLVM source coverage for C, LuaCov for Lua with production bindings exercised in a test host, and Node tests with V8 coverage for browser helpers. Stub devices at their boundary. Verify the policy against an intentionally uncovered local fixture. |
| Round trips | Generate at least 10,000 seeded scores per grammar release. Test byte equality for no-op switches, normalized structure for block starts, exact undo and event equivalence. Fuzz incomplete edits, bad formats, repeat overflow and reference cycles. Save minimized failures. |
| Clock and sound | Compare event frames exactly for simple examples and within one frame of rational expectations over 30 minutes at 44.1 and 48 kHz, including 137 BPM. Vary callback sizes. Check for NaNs, clipping, lost onsets, deterministic voice limits and bounded sample error across architectures. |
| Native integration | Replay SDL actions with a dummy audio device and an offscreen display where supported. Exercise real platform file APIs in temporary directories, missing assets, Lua failures and interrupted saves. Run AddressSanitizer and UndefinedBehaviorSanitizer, plus a separate supported race-check build. |
| Web integration | Serve the built artifact under `/musik/`. Use Playwright with Chromium, Firefox and WebKit. Exercise a cold start, user gesture, actual nonzero audio output, touch, clipboard, rotation, interrupted fetch, offline project recovery and quota failure. Check the stage with tolerant screenshots and semantic state assertions. |
| Device and learner review | On Windows, Linux, macOS, physical iOS Safari and Android Chrome, log hardware, sample rate, buffer size, latency and dropouts. Require ten loaded minutes without a dropout in the first slice, then a 60-minute release session with 100 launches. Check reduced motion, keyboard navigation and the first-minute learning goal. |
| Content and packaging | Parse, audition-render and license-check every pack. Find broken file references on a case-sensitive filesystem. Verify replacement without rebuilding, clean launch from each archive and the final public URL. |

Run quick unit and scenario tests on each `main` change. Run the longer fuzz corpus, sanitizers and performance tests nightly and before releases. Capture the commit, tool versions, device results, coverage summaries and failing seeds. Gate deployment on the checks applicable to that release. A green build cannot establish that the music is enjoyable, so retain listening sessions.

## 8. Working on main and shipping

1. **Propose.** Use [OpenSpec](https://github.com/Fission-AI/OpenSpec) for both planned changes. The first change includes a [proposal](../openspec/changes/add-first-live-loop/proposal.md), [design](../openspec/changes/add-first-live-loop/design.md), [four behavior specifications](../openspec/changes/add-first-live-loop/specs/) and [tasks](../openspec/changes/add-first-live-loop/tasks.md). The [live sets proposal](../openspec/changes/add-live-sets/proposal.md) covers the other release milestones. Reconcile dependencies after the first change is archived. Validate before implementation and after each change.
2. **Implement small changes on `main`.** Apply [Ponytail](https://github.com/DietrichGebert/ponytail/blob/df9e89941d50419fd5bcf1de41e28097f1db49b2/skills/ponytail/SKILL.md) when planning and reviewing each task. Trace the affected paths, reuse existing code, choose the smallest complete change and include its tests. Keep the validation, error handling and accessibility needed by a live instrument. Use the skill directly. Skip branch-based automation.
3. **Verify.** Run checks locally before a direct fast-forward push. GitHub Actions on `main` builds Windows, Linux, macOS and Emscripten from the same commit, with pinned toolchains and actions. Build jobs use read-only repository access. Protect the last working Pages deployment if any check fails.
4. **Publish the web build.** Select GitHub Actions as the Pages source. Upload the tested output with `actions/upload-pages-artifact`. A separate job restricted to `main` uses the `github-pages` environment, `pages: write` and `id-token: write` with `actions/deploy-pages`. Serialize deployments and reject stale builds. Keep compiled files out of Git. No `gh-pages` branch is needed.
5. **Verify delivery.** The expected address is [stbange.github.io/musik/](https://stbange.github.io/musik/). Check the returned URL, Wasm, relative pack URLs, first gesture, mobile lesson and sound. Keep the first README line linked to the verified address and switch the status to live only after this check. On failure, redeploy the previous passing artifact or rebuild its commit and correct `main` with a forward commit.
6. **Close the change.** Verify every scenario with evidence. Archive the finished OpenSpec change, check the resulting capability specs, update links and version notes, then open the next milestone. Retain the MIT license at the repository root and include art credits and third-party notices in all distributions.

### Inspect the current plan

From the repository root with Node.js 22.20 or newer, run the following using the version used to validate the proposal.

```sh
npx --yes @fission-ai/openspec@2.4.1 status --change add-first-live-loop
npx --yes @fission-ai/openspec@2.4.1 status --change add-live-sets
npx --yes @fission-ai/openspec@2.4.1 validate --all --strict --no-interactive
```

These check the planning artifacts. Unit coverage, hardware measurements and the deployed build are implementation deliverables.
