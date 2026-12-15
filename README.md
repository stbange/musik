[Musik on GitHub Pages](https://stbange.github.io/musik/) · Web preview in `main/docs` · Pages activation pending

# Musik

A live coding instrument for performing with sound, text and movable beat grids. The browser preview is playable. Use a current desktop browser with WebGL 2 and AudioWorklet. Files need HTTPS or localhost.

## Your first minute

1. Start at a comfortable volume. Press **Play**. The glass melody takes three beats and the pad takes four. Watch the orbits align every nine seconds.
2. Click **D5** and choose **E5**, or change the note directly in Source. Listen for a few beats. Your draft stays private.
3. Press **Launch** or Ctrl/⌘ + Enter. The change lands on the next beat while both phrases keep their position. The new note sounds when its slot comes around.
4. Add a rest with **+** and launch again to make the two orbits agree. Undo an edit with Ctrl/⌘ + Z, then launch the previous version to hear it.
5. Open **Timeline**, save sections, start recording and launch changes. Use the saved section buttons or Alt + 1–9 to cue them from their first beat. End the take, adjust beat lengths, move blocks and replay. Use **Project → Export project** to keep a portable copy. Opening another project replaces local sections and the take.

```text
tempo 80
haze   [D3 - - -]
glass  [A4 . D5]
```

Open **Syntax** for note names, holds, chords, subdivisions, volume and seeded probability. Click an instrument name to adjust layer settings. Drag its handle to reorder or use Move up/down. Library scenes replace the draft, individual phrases add a layer. **Stage** opens a second window showing active musical tokens and the reactive landscape. Use an extended desktop. The same button blacks out the stage. Allow pop-ups to use it. Closing it leaves the music running.

## Try it locally

The tested web build and loose assets are in this repository. [Download main](https://github.com/stbange/musik/archive/refs/heads/main.zip), extract it, then run this from its root and open [localhost](http://localhost:3000/).

```sh
python3 -m http.server 3000 --bind 127.0.0.1 --directory docs
```

For GitHub Pages use **Settings → Pages → Deploy from a branch → main → /docs**. The prebuilt folder keeps this preview deployable with a single branch. The planned Actions promotion pipeline is still outstanding.

## Build and test

C17, CMake 3.22+, Node.js 22+, Emscripten 4.0.21 for web. CMake downloads and verifies SDL3 and Lua. Activate the SDK first. Rebuild the three generated files whenever engine or renderer sources change.

```sh
./build-web.sh
cmake -S . -B build-tests -DTEST_ONLY=ON
cmake --build build-tests
ctest --test-dir build-tests --output-on-failure
node tests/catalog.cjs
```

For the browser suite, leave the local server running in a separate terminal.

```sh
npm ci
npm test
npx playwright install chromium
node tests/browser.cjs
```

Set `CHROMIUM` to an installed executable or `MUSIK_URL` to another test server. Run `npx --yes @fission-ai/openspec@2.4.1 validate --all --strict --no-interactive` to check the specifications.

For the offline timing check run these commands from the project root. Both renders check all onsets against the same rational clock at 44.1 kHz and 137 BPM over 30 minutes. This uses simulated time and does not measure hardware dropouts.

```sh
cc -std=c17 -O3 -DMUSIK_TRACE -Isrc tests/endurance.c src/engine.c -lm -o build-tests/endurance
./build-tests/endurance
```

## Extend the preview

- `src/engine.c` parses the score and generates audio. A second Wasm instance runs in the audio worklet. The C engine owns the sample clock. `docs/app.js` handles browser editing, storage and interaction.
- `docs/assets/voices.txt` contains one preset per line. Fields are name, attack seconds, decay seconds, modulation depth, frequency ratio, detune, echo send, gain and type (0 held, 1 percussive, 2 noise, 3 kick, 4 partials). Adjust an existing line, reload and run the catalogue check.
- `docs/assets/library.json` holds editable phrases and scenes. The pack includes algorithmically generated variations. Listening review and individual metadata are pending.
- `docs/scripts/mission.lua` contains the twelve prompts and completion checks. The host supplies achievement flags. Edit and reload. The two shader files in `docs/assets` control the stage. Project imports contain data only.

## Scope

This is a performance preview. The editor supports looping rows. Section sequencing and take editing live in the Timeline UI and project JSON. The planned named section language, complete timeline round trips, verified cue monitoring, calibrated display sync, device recovery and full-set endurance testing remain open. Local storage can be cleared or unavailable. Export important work. Test with your intended hardware before performing.

- [Implementation plan](docs/implementation-plan.md)
- [First playable loop](openspec/changes/add-first-live-loop/proposal.md) · [Design](openspec/changes/add-first-live-loop/design.md) · [Tasks](openspec/changes/add-first-live-loop/tasks.md)
- [Full live sets](openspec/changes/add-live-sets/proposal.md) · [Design](openspec/changes/add-live-sets/design.md) · [Tasks](openspec/changes/add-live-sets/tasks.md)

Code and documentation use [MIT](LICENSE). Original artwork, voices, scores and patterns use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Credits and third-party notices](docs/credits.txt).

## Desktop preview

The native build currently supports editing plain loop scores, playback, keyboard launch and a separate GL stage. Use F5 to play or stop, Ctrl/⌘ + Enter to launch, Escape to cancel, F2 to show the stage and Ctrl/⌘ + S to save to the displayed user-data path. Open a score by passing its path to the executable. Click notes to cycle pitches or right-click for a rest. The browser has the complete library, missions and timeline UI.

Download a platform artifact from [Verify Musik](https://github.com/stbange/musik/actions/workflows/verify.yml) when available. Extract the entire folder and run `musik` or `musik.exe`. On Linux and macOS use `chmod +x musik` if extraction lost the executable permission. Desktop builds are unsigned.

To build locally, install OpenGL development headers and SDL3 development libraries or let CMake build SDL3 from source. Keep the executable, `assets` and `scripts` together.

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DMUSIK_BUNDLED_SDL=ON
cmake --build build --config Release --parallel
ctest --test-dir build -C Release --output-on-failure
cmake --install build --prefix build/package --component studio --config Release
```

On Linux the host test uses offscreen OpenGL and dummy audio. For C line coverage configure a fresh GCC build with `-DCMAKE_C_FLAGS=--coverage` and run `python3 tests/coverage.py build` after CTest. This includes host component checks, in addition to headless unit tests. Lua line coverage is checked by CTest through the Lua debug line table. Run `npm ci` and `npm test` with Node 24 for JS unit coverage and catalogue validation. The separate Playwright suite is excluded from coverage.
