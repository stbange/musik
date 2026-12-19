[Musik on GitHub Pages](https://stbange.github.io/musik/) · Web preview in `main/docs` · Deployment via GitHub Actions

# Musik

A live coding instrument for performing with sound, text and movable beat grids. The browser preview is playable. Use a current desktop browser with WebGL 2 and AudioWorklet. Files need HTTPS or localhost.

## Your first minute

1. Start at a comfortable volume. Press **Play**. The glass melody takes three beats and the pad takes four. Watch the orbits align every nine seconds.
2. Click **D5** and choose **E5**, or change the note directly in Source. Listen for a few beats. Your draft stays private.
3. Press **Launch** or Ctrl/⌘ + Enter. The change lands on the next beat while both phrases keep their position. The new note sounds when its slot comes around.
4. Press **Next**. Add a rest to Glass with **+** and launch again to make the two orbits agree. Undo an edit with Ctrl/⌘ + Z, then launch the previous version to hear it.
5. Open **Timeline**, save sections, start recording and launch changes. Use the saved section buttons or Alt + 1–9 to cue them from their first beat. End the take, adjust beat lengths, move blocks and replay. Use **Project → Export project** to keep a portable copy. Opening another project replaces local sections, the set list and the take.

```text
tempo 80
haze   [D3 - - -]
glass  [A4 . D5]
```

Open **Syntax** for note names, holds, chords, subdivisions, volume and seeded probability. Click an instrument name to adjust layer settings. Drag its handle to reorder or use Move up/down. Library selections open a preview. Choose **Layer** to add a phrase or **Keep as draft** to replace the current score.

## Play Lagoon

Open **Project → Try Lagoon · ambient ensemble**, then press **Play**. The glass line takes seven beats. The plucked string takes five and runs backwards on every second pass. Try removing `every 2 reverse` and pressing **Launch**. The two loops still meet every 35 beats, but the string now plays the same way each time.

To build your own version, stop and choose **Library → All collections → Lagoon**. Pick **Chords → Lagoon Shoals → Keep as draft**. Reopen Lagoon, select **Melody → Lagoon Pier Light**, tick **Listen with draft** and press **Listen**. Choose **Layer** and try adding **Rhythm → Lagoon Shoreline**. All three parts share D minor. Try searching for `bell`, `shaker`, `bass` or `bowed` within the relevant tab.

**Set list → Add Lagoon set** appends three songs without starting playback. **Launch** performs one, **Edit** opens a copy of its four sections in Timeline, and the final section loops until you stop or cue another song. In **Library → Scene**, each song’s second section is available on its own.

| Song | BPM | What to listen for |
| --- | ---: | --- |
| Stillwater | 64 | A seven-beat bell drifts across the eight-beat pad. Bowed glass joins in the second section. |
| Rain Map | 78 | Water drops and brushed reeds play in triplets. The middle fills up with plucked strings, then thins back out. |
| Night Ferry | 92 | A low kick holds four beats against a seven-beat bass line. The bass switches to five beats in open water. |

The [Lagoon pack](docs/assets/lagoon.json) adds 12 synth voices, four original sampled instruments, 32 melodies, 64 rhythms and eight chord progressions. On desktop, open [assets/lagoon.musik](docs/assets/lagoon.musik) with the executable. Press **Ctrl/⌘ + L** to find Lagoon phrases or **Ctrl/⌘ + K**, then **G** to add its three songs.

## Shape a sound

1. Open **Project → Try Night Harbour · sound design**. This changes the draft and keeps your timeline. Undo restores the previous draft.
2. While stopped, click **Haze → Sound & effects**. Choose **Listen** to hear the pad alone. Try changing **Cutoff** from 780 to 2400 Hz. Press **Listen** again to hear the brighter version.
3. Choose **Apply sound**, then **Play**. The first Glass layer plays a dotted echo. A second version gradually fades in an octave higher.
4. While playing, open the second Glass layer's **Sound & effects**, change **Channel** to **Solo**, then apply. The audience still hears all four layers. Press **Launch** or Ctrl/⌘ + Enter to isolate the melody on the next beat. Undo and launch again to bring the other layers back.

**Listen** plays a short isolated phrase from its start, ignoring placement, mute and solo. It is unavailable during playback and recording. **Reset** prepares the original instrument sound. Apply to write the change to your draft. Closing the panel discards unapplied changes.

### Play the two sampled voices

Search **Library** for **Silk** (looped pad) or **Opal** (struck glass), or paste this into Source.

```text
tempo 80
silk [A3+E4 - - - G3+D4 - - -] vol 55 room 40
opal [A4 . E5 . B4 .] pan 30 delay 375 35 25 room 30
```

## Evolve a loop while you play

1. Open **Project → Try Tidal Lights · automation**. Click **Glass → Automation**. This eight-cell pattern takes four beats. Compare passes one and two. Every second pass shuffles the phrase, and the dash travels with its note.
2. While stopped, press **Listen** to audition Glass alone. Switch **Transform** to **Reverse** and try **Octaves**. Change **Seed** to hear another repeatable set of choices. The seed affects all layers, including their chance decisions.
3. Choose **Pan** and drag the middle of the sine curve down. The ends set the starting position. Set **Beats** to 16 to make one round trip take four bars. **Apply** writes the draft. Press **Play** to hear the full arrangement.
4. During playback, open **Haze → Automation → Cutoff** and raise **To**. **Apply** keeps the change private. Press **Launch** to bring it in on the next beat. The held chord finishes its original sweep. Listen to the next chord for the change.

The pass list shows pitch and order before chance and muting. It shows the first three passes and either pass four or the first affected pass if that comes later. Isolated previews start at the beginning of the layer and last up to 32 beats. Use **Timeline** to capture your launches and replay the same variations.

## Play two versions of one melody

Open **Project → Try Afterglow · linked patterns**. This changes only the draft. Press **Play** from stopped to hear the full fade. A faster layer rises over 16 beats, and the bell lands at bar five. If you're already playing, **Launch** keeps the current beat, so the fade may already be over. Undo restores the previous draft.

```text
tempo 80 seed 19
pattern drift = glass [A4 . E5 . D5 .]
haze [D3+A3 - - - F3+C4 - - -] vol 55
drift vol 60
drift step 1/2 vol 0 to 40 over 16 chance 65 transpose 7
bell [D6 -] vol 30 at 5.1
```

1. Click **E5** in either Glass row and choose **F5**. Both grids change and the source changes in one place. Listen before pressing **Launch**.
2. Click the second **Glass** label, choose **Make unique**, check the proposed name and choose **Create copy**. Edit a note in the new row. The original melody stays intact.
3. In the new row's controls, change **Note order** to **Reverse** or **Rotate left**. Review the notes and choose **Apply**. A chord travels with its holds. **Seed** affects chance decisions across this whole score. Launch when ready.

To build your own, click a layer name and choose **Name pattern**. **Add linked layer** copies the current layer settings. **Links** adds another use with the definition's defaults, renames all references or removes unused definitions. Voice and note edits affect every use in this score. Per-layer settings override the definition.

Put up to 32 definitions after the tempo and before the playing layers. Names begin with a lowercase letter, use lowercase letters, digits and underscores, and have a 32-character limit. Reserve `tempo` and `pattern`. A definition contains one instrument and a literal grid. Only its uses sound, and only the uses accept `at`. The usual 12-layer and 16 KiB limits apply. Definitions are local to a score. Saving a section captures its own copy.

### Vary a single pass in Timeline

Open **Project → Open Dusk & Bloom** after exporting any work you want to keep. In **Timeline**, expand **Section · bloom**, choose pass 2 and press **Make unique**. The second pass gets a fresh name and keeps its six bars. Click that clip's instrument list to open the phrase, edit a note and choose **Use draft** on the new clip. **Undo order** twice reverses the replacement and the split. To give a section a memorable name, use **Rename section**. It updates every matching reference in the song order.


## Perform a set in the browser

1. Choose **Set list → Add night set**. Wait for **Audio loaded** and check that all three songs are playable. No music starts during this check.
2. Press **Launch** beside **Low Tide**. At 72 BPM you have eight beats before the second section begins. Let that section loop while you prepare your next move.
3. Choose **Record take**, then press **Alt + N** or **Next song** to bring in **Glasshouse** at 96 BPM. The current beat finishes at the outgoing tempo. Tap **Cancel** or press Escape before the switch to stay with the original song.
4. Tap **Home Signal** in the song strip to jump to 84 BPM. You can jump to any playable song. **Next song** skips unavailable songs and wraps around to the beginning.
5. End the take. In Timeline, **Song start** and a `!` before a phrase name mark the same transition. For example, `song !p1 for 8 beats, p2 for 4 beats, !p3 for 2 bars` fades the old mix over 25 ms when p3 begins. The take includes the actual launch order and tempos.

The editor follows each section until you change the draft. A private edit survives the next automatic section change. **Edit live phrase** brings the current phrase into the editor. Launching a manual edit or a saved section takes over from the song order. The new loop continues until your next cue.

### Build your own set

- **+ Draft** keeps a snapshot of the editor. **+ Timeline** keeps a copy of the whole order, including repeats, offsets and song starts. **+ File** adds a local plain-text score or version 1 project. If a project has a take, the take supplies the arrangement.
- Change the name directly, move a song with the arrows or choose **Edit** to open a copy in Timeline. Use **Undo order** to return to the previous timeline. Add your edited copy with **+ Timeline**. Removing a song from the list leaves the playing version alone.
- Each row shows the opening tempo, number of clips, duration of one pass, synth collections and estimated score payload. The last clip continues looping until another cue or Stop. A missing instrument disables just that song. Replace it with a valid draft or fix the source and add the file again.
- Export the project to keep the set. Opening another project replaces the set list too. The list holds up to 24 songs and 512 KiB of serialized data. Each song can have up to 128 expanded clips and 128 KiB of expanded score text. These limits cover score data. The engine, instrument bank, graphics and runtime allocations are shared.

To play offline in the current tab, open Set list while connected and wait for the audio check. Open any library or projector you intend to use before disconnecting. Keep the studio in the foreground. A reload or a new projector window needs the site to be reachable. Rehearse on the intended device before a show.


## Soundcheck

Press **Play** and choose **Stage**. The diamonds track the first two repeating phrases. Played notes light up the sky and water. The code follows the live version, with the current cell highlighted and triggered notes underlined. Comments and private edits stay in the studio.

- **One screen** · Choose **Preview here** or press Alt + P. Tap **Back to studio** or press Escape to resume editing. A mirrored display shows the studio when you return.
- **Two screens** · Extend the desktop, choose **Open projector** and move the new window to the audience screen. Allow pop-ups if needed. Only the studio plays audio. Use **•••** to hide the code and counter or close the projector.
- **Blackout** · Press Alt + B or choose **Blackout**. The music and recording continue. Press the shortcut again, tap the dark preview or choose **Restore**. A projector reopened during blackout stays dark.
- **Rehearse recovery** · Record the starter loop. Edit D5 to E5, then Launch. Close the audience window and open it again from Stage. Check the beat counter and end the take. Replay both sections in Timeline.

Keep the studio in the foreground. WebGL 2 is needed for the landscape. If the browser restores a lost graphics context, Musik rebuilds the scene. If the window stays blank, close it and open a new projector. The display follows the engine clock. Output latency and projector lag depend on the device.

## Find a counterline

1. While stopped, open **Library → Melody**. Choose **Ambient** and **3 beats**. Try **Dawn Sundial** or **Harbor Low tide**. Use ↑ and ↓ in the results to compare phrases. A star saves a favorite in this browser.
2. Press **Listen** to play a short excerpt through the main output. Check **Listen with draft** and press **Listen** again to hear the phrase over your own loop. The preview lasts four to sixteen beats. The grid follows changes such as a reversed second pass. Close it with **Cancel** or Escape.
3. Try **C minor**. The preview grid shows sounding pitches and the source gains `transpose -2`. The original notes stay editable. The pitch range includes every note in a chord. Trigger-only rhythms have no key selector.
4. Choose **Layer** to append the selection at your current tempo or **Keep as draft** to replace the private draft. A scene has its own tempo when kept. Undo reverses either edit. For just an instrument swap, click an existing layer name and choose **Change voice**.
5. Press **Play** to start from stopped. While playing or recording, the library offers visual previews only. Edit the private draft and press **Launch** to send a change to the next beat. The audience display and recorded take follow the live version.

The browser library contains **140 synth voices, six sampled voices, 296 melodies, 576 rhythms, 72 chord sequences and 27 scenes**. Search combines words across names, instruments, styles and written notes. Length uses beats, so a six-cell pattern at double speed matches three beats. Scenes can have several loop lengths. The browser fetches the catalogue on first use and keeps it in memory until reload. Open it once before taking a session offline.

## Practice a live change

The counter in the sky tracks the first two repeating phrases. The filled tile follows time, including rests. An underline in the grid and Source means the engine played a note in that cell. Use the left and right arrows to move between tiles. The same underline appears on the live tokens in Stage. Hints and private edits stay in the studio.

**Hint** cycles through a musical cue, a control and a worked example. In First light, watch the countdown to Glass cell three, then look for the dashed outlines. Listen for E5 after Launch. Muted notes and notes skipped by chance earn nothing. When you hear the new chime, a lantern appears. **Next** advances and **Skip** moves on without a reward.

| Mission | Try this |
| --- | --- |
| 1–2 · First light and Two orbits | Raise the chime, then add a rest. Listen for both first notes together every four beats. |
| 3–4 · In motion and Hold the floor | Launch just after a beat and keep typing. On the next attempt press **Cancel** or Escape before the beat. If you miss, try again. |
| 5 · Countercurrent | Bring back four against three or try four against six. Start both loops with notes. Wait for them to meet every twelve beats. |
| 6–9 · Closer through Slipstream | Launch a quieter layer, seeded chance, a chord and a double-speed phrase. Listen for each change. |
| 10–12 · Take two through Night watch | Record two sections, open Stage, then replay a take all the way through. |
| 13–15 · Open the sky through Same stars | Perform a sweep, transform a later pass and repeat a seeded bar. |
| 16–18 · One exception through Shorter bridge | Change one repeat, cue a fuller beat and tighten a recording. |

Only the selected mission earns a lantern. **Retry** resets the private draft to the starter in missions 1–9 and 13–15. Undo restores your draft until you leave the page. Missions 10–12 and 16–18 keep your draft and arrangement on Retry. **Free play** hides the prompts and pauses scoring. **Missions** reopens any lesson. The browser remembers this choice and earned lanterns locally. Switching missions leaves playback alone.

### Rehearse an arrangement

Choose any of these browser missions from **Missions**. While stopped, **Hear example** plays a short arrangement through your speakers without changing the draft, take or progress. **Hint** and the prompt inside **Timeline** guide you through your own version.

- **16 · One exception**. Choose **Hear example → Append practice pair** to add a four-beat loop twice. **Undo order** removes the addition. Open **Section → Make unique** on the repeat. Tap the instrument names on the detached pass. Add `bell [A4] at 1.2` on a new line in Source. Return to **Timeline**, choose **Use draft** on that pass and **Replay**. Listen for the bell on its second beat. Use any voice at a new position within the clip. Finish in the same session while the linked passes are still in undo history.
- **17 · Crossfade**. Choose **Hear example → Use starter**, press **Play**, then add `glass [E5 A4]` to the draft on a new line. **Cue bar 1** lets the old notes decay as the new phrase begins. The first beat must start more layers together than struck in the preceding beat. Cueing a saved section works too.
- **18 · Shorter bridge**. Try the [Moonrise take](#rearrange-a-recorded-take) or record three clips with two launches. Allow at least two beats in the middle. End the take and shorten only the middle duration using the beat control or **Song order → Apply order**. Let **Replay** finish. The sources, start offsets, song boundaries and opening and closing durations must match **As played**. Try **Restore original** for another attempt.

### Rehearse evolving phrases

Open **Missions → 13 · Open the sky**. While stopped, press **Hear example**. It plays through the main output, so check the volume first. The example uses its own audio player and leaves the draft, take, stage and lanterns alone. During playback, **View example** shows the score silently. Missions 1–2, 5–9 and 13–18 include examples.

1. Choose **Use starter** to put the practice phrase in your private draft. Undo restores the previous draft. Press **Play**.
2. Click the instrument name, open **Automation**, make the change below and press **Apply**. Editing Source works too.
3. Press **Cue bar 1** or Ctrl/⌘ + Shift + Enter while the mission is active. The draft starts at its first beat on the next beat. **Launch** still keeps your current position. Both are real live changes and will appear in a recording.

| Mission | Try this in the starter | What earns a lantern |
| --- | --- | --- |
| 13 · Open the sky | On Haze, choose Cutoff, Ease and 4 beats. | Finish a sweep of at least four beats with different endpoints. Keep the layer sounding near both ends. Sine and triangle loops also need sound near the turning point. Pan, room and level work too. |
| 14 · Turn the tide | Set Glass to Reverse every 2 passes. | Hear a note on an ordinary pass, then hear a note move to a different step on a later pass. Rotate and Shuffle also work. Skip makes the pass silent. |
| 15 · Same stars | Choose Fifths with seed 29. Cue bar 1, wait for **First bar saved**, then cue it again while still playing. | Two different pitch shifts must sound on one layer within four beats. The second bar must match the first bar's seed, tempo, layers, instruments, note starts, pitches and holds. |

Try changing the seed between cues in **Same stars**. A mismatch keeps the original reference so you can restore the seed and try again. Stopping, leaving the lesson or choosing **Retry** clears that comparison. Completed lanterns stay saved. The comparison uses musical events, so the same hold written on a finer grid still counts. Mix and effect settings can differ.

## Place a sound in musical time

Click a layer name, choose **Once**, set the bar and beat, and press **Apply**. To play a chord, click a cell, choose **Build chord**, pick up to four notes across octaves, then choose **Apply chord**. Launch when you’re ready.

```text
tempo 80
haze   [D3+A3 - - -]
glass  [A4 . E5]
bell   [A4] vol 55 transpose 12 at 6.1
```

The bell sounds A5 once at bar six, beat one, 15 seconds after the section starts. A revision keeps the current position. To hear an entrance that has already passed, cue the saved section again. Without `at`, a layer loops.

Write optional modifiers in this order after the closing bracket.

| Modifier | Effect |
| --- | --- |
| `step 1/3` | Three cells per beat. Divisors 1 through 4 are supported. |
| `vol 55` | Layer volume from 0 to 100. |
| `vol 10 to 80 over 8` | Fade linearly over 1–4096 beats, starting at section beat one or the layer's placement. The final level holds across loops. New attacks after a launch use the current fade position. Already sounding notes continue their original fade. |
| `chance 80` | Chance of playing a cell, in percent. Set a repeatable seed after the tempo. |
| `transpose -5` | Shift every pitch in the layer by up to 12 semitones either way. Written notes stay intact. |
| `at 6.1` | Play a single pass from the specified position. Bars run from 1 to 25,000 and beats from 1 to 4. |

### Sound modifiers

Add these **after** the timing modifiers on a playing layer, in the order shown. Each is optional. Two uses of a named melody can have completely different sounds. Click the instrument name and choose **Sound & effects** to edit the same values in the browser.

| Example | What you hear |
| --- | --- |
| `wave saw` | Replace the preset oscillator or sample with `sine`, `triangle`, `saw` or `square`. The instrument still supplies its gain and default envelope. |
| `env 10 200 60 800` | Attack and decay in milliseconds (0–5000 each), sustain level (0–100%), release (1–10000 ms). Holds extend the note. Release begins at the current level even during a slow attack. One-shot samples end when their audio runs out. |
| `low 900 25` | Low-pass filter. Use `high` for high-pass. Cutoff is 20–20000 Hz, capped at 45% of the output sample rate. Resonance runs from 0 to 100. |
| `pan -40` | Position the dry voice from −100 (left) to 100 (right). Zero centers the voice. Omit for the preset's moving stereo position. |
| `delay 375 35 25` | Replace the preset echo with a centered delay. Set time (1–1000 ms), feedback (0–85%) and send (0–100%). A zero send turns echo off. At 80 BPM, 375 ms is half a beat. |
| `room 30` | Send 0–100% to a shared stereo reverb. |
| `mute` or `solo` | Mute this layer or isolate the soloed layers. Launch to change the live mix. |

The engine shares 64 voices across the layers. New notes use the launched oscillator, envelope, filter, pan and send levels. Held notes keep their original settings. Mute and solo fade excluded voices over 25 ms. Shared reverb and preset echo tails may still be audible. Each custom delay belongs to a row. Changing its time, removing it or muting the row clears the repeats. A new song clears the previous song’s effects.

In **Timeline**, a saved section starts with a one-bar block or enough whole bars to fit its one-time parts, up to 100,000 beats. Open **Pattern fit** under any clip. Solid segments are full cycles or placed phrases. Stripes mark partial cycles. **Start beat** chooses the first beat of the source to play and **Passes** changes its repeat count. Trimming a clip can put an entrance outside playback. The timeline flags the silent part and keeps its source for later edits.

### Automation and generative variations

Append rules to a playing layer after timing and sound settings. They can appear in any order. Each target, `every` and `pick` can occur once per layer. Two uses of a named pattern can have different rules.

```text
tempo 80 seed 29
haze [D3+A3 - - - F3+C4 - - -] vol 55 move cutoff 280 2400 16 sine move level 45 100 8 ease
glass [A4 - . E5 . D5 G4 .] step 1/2 vol 55 move pan -75 75 8 sine every 2 shuffle pick 0 0 7 12
```

| Example | What changes |
| --- | --- |
| `move cutoff 280 2400 16 sine` | Open the filter from 280 to 2400 Hz over eight beats and close it over eight more. Use 20–20000 Hz. Defaults to low-pass and follows the filter type and resonance if specified. |
| `move pan -75 75 8 triangle` | Move between two stereo positions and back at a constant speed. Replaces fixed pan. Use −100 to 100. |
| `move room 10 85 12 line` | Raise the reverb send linearly over 12 beats and hold it at 85%. Replaces the fixed send. Use 0–100%. |
| `move level 45 100 8 ease` | Ease from 45% to 100% of the layer's volume or current fade level. Use 0–100%. |
| `every 2 shuffle` | Shuffle on passes 2, 4, 6 and so on. Alternatives are `reverse`, `rotate` (one group left) and `skip` (no new attacks). Use 1–64 on loops. Chords, notes and their holds move together. Rests occupy their own groups. |
| `pick 0 0 7 12` | Choose a shift in semitones for each attack, on top of any transpose. A chord gets one shift. Repeat numbers to increase their weight. Supply one to eight integers from −12 to 12. |

All four targets accept all four curves. The duration is 1–4096 beats. `line` and `ease` settle at the destination. `sine` and `triangle` repeat a full round trip. The clock starts at the beginning of the section or the layer's `at` position and continues across phrase repeats. A revision or trimmed clip joins the curve at its musical position. The score seed (1–999999, default 1) and local step determine pitch choices, so matching layers can move together. A shuffle uses the pass number. Replaying a section from its beginning repeats its variations.

## Rearrange a recorded take

Export your current project before opening a demo. **Project → Open Moonrise · 15 s** loads a [20-beat recording](docs/assets/moonrise.musik.json) with three sections. Choose **Replay** to hear a pad and chime, a live revision at beat eight and a new section at beat thirteen.

```text
song dusk for 7 beats, dusk_2 from 8 for 5 beats, bloom for 8 beats
```

The middle block plays five beats starting at the eighth beat of its phrase. Its new melody and seed join the running clock. Try shortening that block to three beats. Bloom now enters on beat eleven. The whole arrangement lasts 13.5 seconds at 80 BPM.

| In Timeline | Mouse or touch | Keyboard |
| --- | --- | --- |
| Move a block | Drag its name to another position, or use ↑ and ↓ in the clip controls. | Focus the name and press ← or →. |
| Change length or passes | Drag the beat or × count left or right. Tap the value to type it. For passes, choose **Set timing**. | Focus either value and press ← or → to change it by one. |
| Split at a precise point | Set **After beat** or **After pass** and choose **Split**. | Tab to the same field and button. Press Enter on the button. |
| Cancel or undo | Release to commit one edit. **Undo order** reverses it. | Escape during a drag cancels the gesture. |

When music is running, **Launch timeline** queues the displayed order for the next beat. It plays once and stops. A later edit stays private and **Cancel** withdraws a pending launch. **Replay** starts immediately from the beginning with a fresh player. To loop the ending, add the timeline to your set list and launch it as a song.

**As played** keeps the most recent recording even after you remove every working block. Open a row to inspect the exact source, sample rate and frame range. Beat numbers start at one on the transport. Frame numbers start at zero and the end frame is exclusive. Tempo, automation and the seed come from the frozen source. A recording begun during playback includes the current beat. Sounds already ringing before that beat are outside the recording.

- **Restore original** replaces the working order in one undoable edit. **Undo order** brings your arrangement back.
- **Export original** saves the recorded order as a project. **Project → Export project** includes both versions once you edit the timeline. Both options include your private draft and saved sections, so check the file before sharing.
- Completing a replacement recording replaces the stored original. Export the previous timeline first to keep its history. The browser keeps one original per project. Projects still need the same instruments for matching playback.

## Play a miniature set

Use **Project → Open Dusk & Bloom**. Export your work first because loading a project replaces your sections, set list and take. Press **Replay** to hear a 54-second ambient set. Its order is editable in Timeline.

```text
song dusk for 3 bars, bloom for 6 bars * 2, dusk for 3 bars
```

Bar 9 brings in a high bell. Listen for it again at bar 15. To make a variation, **Split** the two passes of bloom, open the second block by clicking its instrument names, change its notes and choose **Use draft** on that block. **Update all** changes every linked use. **Undo order** reverses arrangement edits. **Split** defaults to the midpoint on a single clip and keeps the second part in phase. On a repeated block it defaults to separating the last pass.

Use a name already on the timeline and write `from 8 for 5 beats` to hear five beats starting at the eighth beat of that phrase. Choose **Apply order** to update the blocks. Closing discards uncommitted order text. Changing the timeline leaves the current sound alone. **Replay** starts the order from the beginning. Save up to 256 passes per block and 2,048 expanded clips per take, subject to browser storage. The library, sections, timeline, take source and display all run in your browser.

## Recover a browser session

While recording, Musik keeps your previous timeline and a separate copy of the new take in this browser. It updates the copy when a section starts, every four beats of the current section and when the tab goes into the background. Only beats reported by the audio engine count. A sudden interruption can lose changes since the last successful save.

- **If the editor falls behind**, music keeps playing. The mixer skips meter updates first. If a beat report is lost or the audio frame ranges stop lining up, recording stops. Choose **Review take** for the continuous portion through the last confirmed beat. Later music is outside that take.
- **After a reload**, playback stays stopped. Choose **Review take**. You can export both versions, discard the interrupted take or open it in Timeline. **Undo order** brings back the previous timeline in the same session.
- **Before ending a replacement take**, use **Project → Export previous timeline** to keep both versions. A successful save at the end of the take commits the new timeline.
- **If recording fills up or the final save fails**, the previous timeline stays in place. Choose **Review take → Export recovered take** for the new performance and **Export current project** for the old one. Keep the tab open until you have backups. **Retry save** keeps both versions for review.
- **If your draft has a syntax error**, Musik keeps the unfinished text. **Project → Restore valid draft** returns to the last version that parsed successfully, when available. Undo brings back the unfinished text.
- **If autosave fails**, keep the tab open and choose **Export project**. During recording this includes the new take through the latest reported beat. Free up storage and choose **Retry save**. If a checkpoint succeeds first, choose **Dismiss** to close the confirmation. If another tab changed the project, export your edits before reloading. If the saved format is unreadable, use **Project → Download original save** to keep a copy.

Use the same browser, address and port to resume. Export important work before clearing site data or leaving a private window.

## Try it locally

The tested web build and loose assets are in this repository. [Download main](https://github.com/stbange/musik/archive/refs/heads/main.zip), extract it, then run this from its root and open [localhost](http://localhost:3000/).

```sh
python3 -m http.server 3000 --bind 127.0.0.1 --directory docs
```

GitHub Pages uses **Settings → Pages → GitHub Actions**. The Pages workflow checks the catalogue and audio render before publishing `docs/` from `main`.

## Build and test

C17, CMake 3.22+, Node.js 22+, Emscripten 4.0.21 for web. CMake downloads and verifies SDL3 and Lua. Activate the SDK first. Rebuild the three generated files whenever engine or renderer sources change.

```sh
./build-web.sh
cmake -S . -B build-tests -DTEST_ONLY=ON
cmake --build build-tests
ctest --test-dir build-tests --output-on-failure
node tests/catalog.cjs
```

For the headless CMake preset run `cmake --preset headless`, `cmake --build --preset headless` and `ctest --preset headless`. The `studio` preset includes desktop targets.

For the browser suite, leave the local server running in a separate terminal.

```sh
npm ci
npm test
npx playwright install chromium
npm run browser
```

The browser suite includes a 137 BPM desktop recording exported to an independent touch browser context. To pass the real browser download through the native importer and exporter first, set `MUSIK_NATIVE_HOST` to the absolute path of the Linux `check_host` executable. To verify the separate native recording as well, set `MUSIK_NATIVE_TAKE` to the absolute path of `scratch/Musik/OrbitTests/take.musik.json` under the Linux CTest build directory before running `node tests/transfer.cjs`. Set `CHROMIUM` to an installed executable or `MUSIK_URL` to another test server. Run `npx --yes @fission-ai/openspec@2.4.1 validate --all --strict --no-interactive` to check the specifications.

For the offline timing check run these commands from the project root. Both renders check all onsets against the same rational clock at 44.1 kHz and 137 BPM over 30 minutes. This uses simulated time and does not measure hardware dropouts.

```sh
cc -std=c17 -O3 -DMUSIK_TRACE -Isrc tests/endurance.c src/engine.c -lm -o build-tests/endurance
./build-tests/endurance
```

Run `node tests/performance.cjs --hour` for one simulated hour using three scores and 100 live changes. Without the flag it checks the 54-second example. Add `--set` to `--hour` for the three two-section songs from `docs/assets/night-set.json`. This checks 202 section starts against the expected render blocks across 100 changes at 72, 96 and 84 BPM. These simulations use the shipped audio worklet and WebAssembly. In addition, the Linux workflow runs 100,000 deterministic parser mutations with AddressSanitizer and UndefinedBehaviorSanitizer.

## Extend the preview

- `src/engine.c` parses the score and generates audio. A second Wasm instance runs in the audio worklet. The C engine owns the sample clock. `docs/app.js` handles browser editing, storage and interaction.
- In format 1 project files, `original: true` means the current take is still the recording. After an edit, `original` contains the unchanged clips while `take` holds the working timeline. Projects without this optional field still load. The audio worklet reports frame boundaries from the mixer clock. Storage and editing stay on the main thread.
- `docs/assets/night-set.json` contains three original songs. Each has a title and an ordered array of clips. Each clip holds score text, a zero-based beat offset and a beat span. `docs/setlist.js` validates and prepares these scores in memory.
- `docs/assets/voices.txt` contains one preset per line. Fields are name, attack seconds, decay seconds, modulation depth, frequency ratio, detune, echo send, gain and type (0 held, 1 percussive, 2 noise, 3 kick, 4 partials). Adjust an existing line, reload and run the catalogue check.
- `docs/assets/library.json` holds editable phrases and scenes. A phrase entry looks like `["Melody", "Dawn Sundial", "glass [E5 . A4 . D5 .] step 1/2 vol 70"]`. A Scene includes the tempo and all its rows. Keep category and title pairs unique and stable because local favorites use those pairs.
- `docs/assets/collections.json` supplies pack version 1, shared attribution, collection styles and voice examples. The collection is the title’s first word. For voices, the prefix before the underscore identifies it, with unprefixed voices in Dawn. The reference minor tonic uses pitch class 2 for D. Keep new material in the pack scale for key fitting. Styles are browsing suggestions. The older collections include generated variations. Lagoon uses hand-written scores and searchable instrument descriptions.
- `docs/assets/lagoon.json` holds credits, version, meter, tempo range, phrase triples and song clips. Keep the Lagoon prefix on phrase titles. Use a single instrument per phrase and the same score format for each song section. The web app fetches this file on first library use or when adding the Lagoon set. The six small WAV files load at startup so saved projects can play immediately.
- `node tests/catalog.cjs --levels` prints RMS and peak for each Lagoon render. `node tests/performance.cjs --pcm` writes each full arrangement as raw 48 kHz stereo audio under `build/lagoon/`. To listen locally with FFmpeg, run `ffplay -f s16le -ar 48000 -ch_layout stereo "build/lagoon/Rain Map.s16le"`.
- `node tests/catalog.cjs` checks the inventory, parses the scores in the shipped C audio module and checks for a signal from every item. `node tests/rehearsal.cjs` exercises the arrangement missions, keyboard input and recovery from a stalled message channel in Chromium. The editor tests compare the live stereo mix to a separate uninterrupted render during visual preview, then verify capture and Stage at Launch.
- `docs/scripts/mission.lua` contains the eighteen prompts and completion checks. The host supplies achievement flags. The audio engine reports note attacks after placement, gain and chance checks. `src/training.c` checks pitch, chords and phrase alignment on the rendered version. Edit and reload. The two shader files in `docs/assets` control the stage. Project imports contain data only.

### Change a mission

Try changing an instruction in `scripts/mission.lua` beside the program. The web copy is in `docs/scripts`. Reload the browser or restart the desktop program. The web editor reports a paused lesson in free play if a script fails. To customize the first prompt while keeping all the original tests and missions, append this to the script.

```lua
local previous = mission
function mission(n, event, flags)
  if MUSIK_API == 1 and n == 1 and event == 1 then
    return "Play. Raise D5 to E5, launch it and wait for Glass to return."
  end
  return previous(n, event, flags)
end
```

API version 1 passes a mission number from 1 to 18, an event and a bit mask of achievements. Return a short string of at most 255 UTF-8 bytes. Event 0 requests the title, 1 the prompt, and 2 completion. Return an empty string for incomplete or "lit" for complete. Events 3, 4 and 5 request successive hints. Event 6 requests the success message. Events 7 and 8 request optional example and starter scores. Event 9 requests practice feedback and uses the third argument for the rehearsal result code from `src/engine.h`. Events 10 and 11 request an example walkthrough and a Timeline prompt for missions 16–18. The desktop requests event 21 for its prompt and 23–25 for its hints, falling back to the shared wording. Bit zero corresponds to mission one. The browser saves progress locally. Desktop tracks it for the current session. Keep scripts below 64 KiB. Each call has a 50,000-instruction budget and the VM has a 512 KiB allocation limit. The host opens no standard libraries. Only install scripts you trust. Project files cannot load scripts.

### Add a sampled voice

Put a file such as `chime.wav` in `assets/` beside the installed executable, or `docs/assets/` for the web build. Add `chime 69 0 0` to `samples.txt` in that folder, then restart or reload and play `chime [A4 . E5]`. The name must be unique and use 1–23 lowercase ASCII letters, digits or underscores. No paths or extensions go in the manifest.

- Use a canonical 44-byte WAV header followed by mono little-endian 16-bit PCM, 8–96 kHz and 2–32,000 frames. Extra metadata chunks and compressed formats are unsupported.
- The four fields are the name, MIDI root note (24–107), loop start and exclusive loop end in frames. Use `0 0` for a one-shot or try `silk 57 0 22050` for a one-second loop at 22,050 Hz. Choose matching loop boundaries to avoid clicks.
- The first eight nonempty lines are loaded at startup, with a combined limit of 160 synth and sample voices. Missing or invalid samples are skipped. A score referencing an unavailable voice needs repair before playback. Projects contain names, so keep the WAV and manifest with the project when moving between devices.
- Silk, Opal and the four Lagoon WAVs are original synthesized recordings released under CC BY 4.0. Include credits and the applicable licenses for any sounds you distribute.

## Scope

This is a performance preview. The editor supports looping rows and named patterns within a score. Section sequencing and take editing live in Timeline and project JSON. Musical sources and the order line use separate editors. The planned combined language for pattern and section definitions, sub-beat placement starts, verified cue monitoring, calibrated display sync, device recovery and full-set endurance testing remain open. Local storage can be cleared or unavailable. Export important work. Test with your intended hardware before performing.

- [Remaining implementation plan to 1.0](ROADMAP.md) · [Original design and milestones](docs/implementation-plan.md)
- [First playable loop](openspec/changes/add-first-live-loop/proposal.md) · [Design](openspec/changes/add-first-live-loop/design.md) · [Tasks](openspec/changes/add-first-live-loop/tasks.md)
- [Full live sets](openspec/changes/add-live-sets/proposal.md) · [Design](openspec/changes/add-live-sets/design.md) · [Tasks](openspec/changes/add-live-sets/tasks.md)

Code and documentation use [MIT](LICENSE). Original artwork, voices, scores and patterns use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Credits and third-party notices](docs/credits.txt).

## Desktop preview

The native build supports Source and grid editing, manual launches, editable take recording, replay and a separate OpenGL stage. Use F5 to play or stop, Ctrl/⌘ + Enter to launch, Escape to cancel and Ctrl/⌘ + S to save to the displayed user-data path. Open a score by passing its path to the executable.

On an extended desktop, press **F2** to show or hide the OpenGL audience window. Use **F6** for blackout and restore, **F7** for reduced motion and **F8** to hide or show live code. The stage window accepts only those four keys.

Open `assets/drift.musik` for a linked example. Rows marked with `@` share the named definition. Click notes to cycle pitches or right-click for a rest. Type definitions, fades and sound modifiers in Source on desktop. Try opening `assets/harbor.musik` for an example with effects. Open `assets/tides.musik` for automation. Click a layer name to edit curves, pass transforms, pitch presets and the score seed. Click to advance a control, right-click to go back and click **< Grid** to return. Use Source for precise values and custom pitch lists. The draggable curve, pass preview, isolated audition, graphical naming and volume fade controls are available in the browser. Use F1 for hints, F3 to cycle through all 18 missions and free play, and F4 to retry. Retry loads a starter for missions 1–9, 13–15 and 17. During playback use Ctrl/⌘ + Shift + Enter to cue your draft from bar one. Ctrl/⌘ + Z restores the last draft. Use the browser for editing song order as text, linking repeats and keeping mission progress between sessions.

### Open a browser project on desktop

1. In the [web studio](https://stbange.github.io/musik/), choose **Project → Export project**. Keep the downloaded file as a backup.
2. Stop desktop playback with **F5** if needed. Drop the JSON file on the editor, press **Ctrl/⌘ + O** to choose a file or pass its path to the executable. Try `assets/dusk.musik.json` for repeated sections or `assets/moonrise.musik.json` for a recorded performance.
3. Review the counts. **Enter** replaces the local draft, saved sections, timeline, original and set list. **Esc** keeps the current project. Opening a project never starts audio. Resolve any interrupted recording first.
4. **F10** opens Timeline. **F11** replays the arrangement. A draft can contain unfinished code. Correct it before launching from Source.
5. Press **Ctrl/⌘ + Shift + S** to write the entire project, including your private draft, to `project.musik.json` in the SDL preferences folder. The browser opens it with **Project → Import project**. For a take without the private draft use **F10**, then **E**.

Desktop reads format 1 JSON up to 8 MB, 16 KiB per score, 128 saved sections up to 1 MiB together, and 2,048 expanded passes each for the timeline and original. Each has about 2 MiB for distinct scores. One phrase can repeat up to 256 times. A written song term can use 255 UTF-8 bytes. Larger arrangements need shortening in the browser first. Each repeat gets its own timeline row. Editing a pass separates its group on export. Other groups keep their names, spacing and bar units. Original frame ranges keep their recording rate. Desktop playback runs at 48 kHz. A failed import leaves the existing checkpoint intact.

### Explore the desktop library

Press **Ctrl/⌘ + L**, type `ambient sundial` and press **Right** three times. Select **Dawn Sundial** with the arrow keys or a click. Press **Ctrl/⌘ + P** while stopped to hear four beats on the main output. During a performance you can browse the pattern grids silently. **Shift + Enter** layers the selection at your draft tempo. **Enter** replaces the draft. **Esc** closes the library. **Ctrl/⌘ + Z** undoes an insertion and **Ctrl/⌘ + Enter** launches the edit.

The desktop reads the same 1,117 items from the loose music files. **Tab** cycles categories, **Left / Right** filters by whole beats and **Page Up / Down** moves by eight results. Scenes can combine lengths, so selecting Scenes clears the length filter. **Ctrl/⌘ + F** stars the selected item, **Ctrl/⌘ + B** toggles favorites and **Ctrl/⌘ + Backspace** resets the filters. Favorites stay on this computer.

### Perform a desktop set

Open **Ctrl/⌘ + K**. Press **N** to append Night or **G** for Lagoon. Choose a ready song and press **Enter**. While it plays, press **Alt + N** to cue the next ready song. **Esc** cancels a queued change. Listen for the previous song to keep its place. The final phrase loops until you launch something else or stop. **F9** records the actual changes, including song starts.

| Set list key | Action |
| --- | --- |
| A / T | Add the private draft as a 16-beat loop or snapshot the edited timeline. |
| Up / Down or click | Select a song. Check the message below the list for an unavailable voice or unsupported score. |
| Page Up / Page Down | Move the selection earlier or later. |
| Ctrl/⌘ + R | Type a new title, then Enter to save or Esc to cancel. |
| Delete | Remove the selected song. Live and queued songs keep their prepared copies. |
| Tab | Switch to saved sections. A saves the draft, Enter cues a section and Shift + Enter opens it in Source. Alt + 1–9 cues the first nine directly. |
| E | Export the full project, including the set list. |

Each set holds up to 24 songs and 512 KiB of compact JSON. A ready song fits 128 passes and 128 KiB of expanded score text. The desktop checks each song separately. An unavailable song stays in the project and **Alt + N** skips it.

### Record a desktop take

1. Press **F9** to start a take. During playback, capture starts on the next beat. If you have an earlier arrangement, a second press confirms replacement when the new take finishes. **Esc** cancels the confirmation.
2. Change a note and press **Ctrl/⌘ + Enter**. Let the new version play for a few beats. Change the phrase again and press **Ctrl/⌘ + Shift + Enter** to restart it from beat one. The audience and recorder receive only performed versions.
3. Press **F9** to end the take and open Timeline while music continues. **F5** stops playback and also finishes a running take. Select the middle clip and press **Left** to shorten it by one beat.
4. Press **F11** to replay from the beginning. Playback uses a snapshot, so edits stay private until you replay again. **F5** stops early. For a live launch, stop replay first.

| Desktop Timeline | Action |
| --- | --- |
| F10 or Esc | F10 toggles Timeline. Esc returns to Source. |
| Up / Down or click a row | Select a clip. The orange block marks selection and mint marks playback. |
| Left / Right | Trim or extend the selected clip by a beat. |
| Page Up / Page Down | Move earlier or later. |
| D / Delete | Repeat as an independent copy or remove a clip. |
| Enter / U | Open the selected phrase in Source. Edit it, return with F10 and press U to apply the draft to just that clip. |
| Z / F12 | Undo the last arrangement edit or restore the original recorded take. |
| E | Export the arrangement and original to `take.musik.json`. Open it in the browser with **Project → Import project**. |

For **One exception**, record a four-beat loop, press **D**, then **Enter**. Add `bell [A4] at 1.2` on a new line. Press **F10**, **U** and **F11**. For **Crossfade**, start one repeating layer and cue two together from bar one. For **Shorter bridge**, trim a middle clip of a three-clip recording and let replay finish.

### Recover a desktop take

The studio keeps one local arrangement in `timeline.mtk` in the SDL preferences folder beside `loop.musik`. A checkpoint includes the draft at save time, sections, set list, original, edited timeline and any unfinished recording. Desktop reads earlier timeline checkpoints and upgrades them on the next save. Editing a set or saving a section also writes a checkpoint. Export explicitly to keep later Source edits. The editor saves at each performed change and every four beats within a clip. An abrupt exit can lose changes since the last successful save. On reopening, playback stays stopped.

In Timeline, press **P** to export the partial take to `interrupted.musik.json` and **E** to export the previous arrangement. Press **R** twice to open the partial take in place of the previous arrangement or **Delete** twice to discard the partial take. Use **S** to retry a failed save. An unreadable checkpoint is protected against automatic replacement. Back it up before moving it out of the preferences folder.

Each export reuses its filename. Move an export elsewhere to keep multiple versions. Desktop and browser takes hold up to **2,048 clips** with up to 100,000 beats per clip. One prepared song still holds 128 passes. Desktop shows remaining clips and KiB while recording. Each take stores identical scores once, including all comments and spacing. There are 2,097,280 bytes for distinct score text including one terminator per score. Browser storage depends on the device.

When either desktop limit is reached, music continues and Timeline offers the captured portion for recovery. If a final save fails, the new take stays in memory alongside the previous arrangement. Use **P** and **E** before closing, or **S** to save both for review. The previous checkpoint remains readable. Portable JSON repeats the text at each launch and has an 8 MB transfer limit. An oversized desktop export leaves any prior export untouched. Back up `timeline.mtk` for large sessions.

### Download or build the desktop studio

Download a platform artifact from [Verify Musik](https://github.com/stbange/musik/actions/workflows/verify.yml) when available. Extract the entire folder and run `musik` or `musik.exe`. On Linux and macOS use `chmod +x musik` if extraction lost the executable permission. Desktop builds are unsigned.

To build locally, install OpenGL development headers and SDL3 development libraries or let CMake build SDL3 from source. CMake fetches the pinned MIT-licensed yyjson 0.12.0 parser for desktop projects. The installed package includes `assets/yyjson.LICENSE`. Keep the executable, `assets` and `scripts` together.

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release -DMUSIK_BUNDLED_SDL=ON
cmake --build build --config Release --parallel
ctest --test-dir build -C Release --output-on-failure
cmake --install build --prefix build/package --component studio --config Release
```

On Linux the host test uses offscreen OpenGL and dummy audio. For C line coverage configure a fresh GCC build with `-DCMAKE_C_FLAGS=--coverage` and run `python3 tests/coverage.py build` after CTest. This includes host component checks, in addition to headless unit tests. Lua line coverage is checked by CTest through the Lua debug line table. Run `npm ci` and `npm test` with Node 24 for JS unit coverage and catalogue validation. The separate Playwright suite is excluded from coverage.

### Rehearse a full set offline

With the Linux Release build above and `npm ci`, run `node tests/full_set.cjs build/check_host`. Allow several minutes. This uses a temporary preferences folder, offscreen SDL and two independent instances of the editor and WebAssembly audio processor in Node. It performs Night for an accelerated hour at 48 kHz, with 100 song changes and 202 section starts. It checks recovery at start 129, replays the desktop export on the web engine and replays the web recording in a fresh desktop process. Both channels are compared within each renderer up to the final 128-frame stop fade. This measures recording and replay correctness. Physical audio dropouts and device changes need a real-time rehearsal.

To include the Chromium check, install the Playwright browser with `npx playwright install chromium` and point `MUSIK_URL` at a running studio. For example, run `python3 -m http.server 3000 --bind 127.0.0.1 --directory docs` in another terminal and then `MUSIK_URL=http://127.0.0.1:3000/ node tests/full_set.cjs build/check_host`. This opens the desktop export, trims clip 201, reloads the project and checks all 202 original entries before starting replay.
