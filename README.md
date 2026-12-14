[Musik on GitHub Pages](https://stbange.github.io/musik/) · Planned web build

# Musik

A live coding instrument for performing with sound, text and movable beat grids.

```text
tempo 80
haze   [D3 - - -]
glass  [A4 . D5]
```

A four-beat pad and a three-beat melody meet every twelve beats. Change D5 to E5 with a block or in code. The audience keeps hearing the original until you press **Launch**. Your new phrase enters on the next beat.

Learn through short missions in a retro 3D observatory, play a set with a dedicated audience view, then turn the performance into an editable timeline.

**Planning stage.** The link above is the deployment target. No playable build has been published yet.

- [Concept and detailed implementation plan](docs/implementation-plan.md)
- [First playable loop](openspec/changes/add-first-live-loop/proposal.md) · [Design](openspec/changes/add-first-live-loop/design.md) · [Tasks](openspec/changes/add-first-live-loop/tasks.md)
- [Full live sets](openspec/changes/add-live-sets/proposal.md) · [Design](openspec/changes/add-live-sets/design.md) · [Tasks](openspec/changes/add-live-sets/tasks.md)

The planned application uses C, SDL3, OpenGL and editable Lua scripts on Windows, Linux, macOS and the web via Emscripten. Controls adapt to mobile browsers. Sounds, graphics and scripts remain separate files.

Project code and documentation use the [MIT license](LICENSE). Original art, sounds and authored musical content use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Third-party works retain their own licenses.
