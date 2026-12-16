-- Each row holds a title, goal, three optional hints and a reward.
local missions = {
 {"First light", "Play. Change the third Glass cell from D5 to E5 and Launch.",
  "Watch the Glass count. The chime falls on cell three.",
  "Choose E5 on the D5 tile, or type E5 in its place.",
  "Press Launch or Ctrl+Enter. Wait for the new chime.",
  "The higher chime rang. The pad kept its place."},
 {"Two orbits", "Make both loops four beats long. Launch and hear them meet.",
  "Haze takes four beats. Glass comes around a beat early.",
  "Add a final rest to Glass with + or type a dot before ].",
  "Launch and wait for both first notes to strike together.",
  "Both phrases return together every four beats."},
 {"In motion", "Launch a change. Edit again before the next beat lands.",
  "Each Launch takes a snapshot. Your next idea stays private.",
  "Try 40 BPM for more time. Launch that tempo first.",
  "Launch just after a beat. Quickly type a space at the end.",
  "You kept editing while the previous version went live."},
 {"Hold the floor", "Launch a draft, then cancel before the next beat.",
  "Listen to the pulse. You have until the next downstroke.",
  "Launch just after a beat. Watch for Queued.",
  "Tap Cancel or press Escape while the change is queued.",
  "The engine dropped the cue. Your draft is still here."},
 {"Countercurrent", "Launch unequal loops that meet every twelve beats.",
  "The first two loops need a common return on beat thirteen.",
  "Try four against three. Give each loop a note on cell one.",
  "Launch haze [D3 - - -] and glass [A4 . E5]. Wait for the return.",
  "The two first notes met after drifting apart."},
 {"Closer", "Set one voice to half volume and Launch. Hear its next note.",
  "Try bringing a foreground melody into the background.",
  "Set volume to 50 on a sounding row.",
  "Type vol 50 after ] and before chance. Launch the edit.",
  "The new voice came in at half gain."},
 {"Uncertainty", "Give a voice a 65 percent chance. Launch and hear a hit.",
  "Chance gates each new note. Some beats will be silent.",
  "Try a short loop with a note on every beat.",
  "Launch glass [A4 E5] chance 65 and wait for a note.",
  "A note made it through the chance gate."},
 {"Overtones", "Launch two or more notes together in a single cell.",
  "An interval on a pad leaves room for the chime.",
  "Use + between pitches, with no spaces.",
  "Change D3 to D3+A3 and Launch. Listen for the fifth.",
  "You sounded a chord with one gesture."},
 {"Slipstream", "Double one phrase's speed. Launch it and hear a note.",
  "Change the spacing of cells while the tempo holds.",
  "Two steps per beat means each step lasts half a beat.",
  "Place step 1/2 right after ] and Launch.",
  "One voice is now moving at two steps per beat."},
 {"Take two", "Record a take with a live transition to a second section.",
  "Play the opening. Prepare a change in your private draft.",
  "Press Record take, then Launch and wait for the change.",
  "Press End take. Look for two sections on the timeline.",
  "Your transition is ready to edit on the timeline."},
 {"Soundcheck", "Check the audience display in Stage.",
  "Only the live score belongs on the audience display.",
  "Choose Open projector or Preview here.",
  "Use Alt + P to preview. Press Esc to return to the studio.",
  "Soundcheck complete. Try Blackout before the next cue."},
 {"Night watch", "Replay a take from start to finish without interrupting it.",
  "Open Timeline. A short take makes a good rehearsal.",
  "Check the order and number of beats in each section.",
  "Press Replay and let the transport stop by itself.",
  "The set reached its last beat. The observatory is yours."},
 {"Open the sky", "Sweep a control over 4+ beats. Play, then cue bar 1.",
  "Hear the start and end of the sweep on the same layer.",
  "Open a layer's Automation. Try Cutoff, Pan, Level or Room.",
  "Add move cutoff 240 3200 4 ease. Cue bar 1 and wait four beats.",
  "The sound travelled across the bar. Try a slower return."},
 {"Turn the tide", "Play a loop, then change its order on every second pass.",
  "Listen for the first note to arrive in a different place.",
  "In Automation set Transform to Reverse and Every N passes to 2.",
  "Add every 2 reverse to a melody. Cue bar 1 and hear pass two.",
  "You turned the phrase around without rewriting the notes."},
 {"Same stars", "Cue bar 1 twice with the same seed and pitch choices.",
  "Let four beats finish each time. Listen for two different shifts.",
  "Open Automation. Try Fifths with the score seed set to 29.",
  "Add pick 0 0 7 12. Cue bar 1, wait for the reference, then cue again.",
  "Both bars matched. Change the seed for a new performance."},
 {"One exception", "Detach one repeat. Add a one-time note and replay it.",
  "Hear example includes a pair you can append to Timeline.",
  "Open Section on a repeated block. Make unique, then open the new phrase.",
  "Add bell [A4] at 1.2 on a new line. Use draft on just that pass. Replay.",
  "One pass rings out. The rest keep their original sound."},
 {"Crossfade", "Cue a denser first beat while a simpler beat plays.",
  "Start with one layer striking every beat. Listen for its release.",
  "Add a second layer in your draft. Both should strike on beat one.",
  "Play the starter, add glass [E5 A4] on a new line, then Cue bar 1.",
  "Your new layers arrived together as the old sound faded."},
 {"Shorter bridge", "Shorten a middle clip of a recording and replay to the end.",
  "Record three clips. Launch two changes, allowing two or more beats between them.",
  "End take. In Timeline, compare the durations with As played.",
  "Shorten just the middle in beats or Song order. Replay all the way through.",
  "You brought the ending closer. As played still holds the original."}
}
-- Scores are data. The hosts parse them just like a user's private draft.
local pad = "tempo 80\nhaze [D3+A3 - - -] vol 55 wave saw"
local melody = "tempo 80 seed 29\nglass [A4 C5 E5 D5] step 1/2 vol 60"
local pulse = "tempo 100\nhaze [D3 A3] vol 55 room 28"
local wide = pulse .. "\nglass [E5 A4] vol 52"
local examples = {
 [1]="tempo 80\nhaze [D3 - - -]\nglass [A4 . E5]",
 [2]="tempo 80\nhaze [D3 - - -]\nglass [A4 . E5 .]",
 [5]="tempo 80\nhaze [D3 - - -]\nglass [A4 . D5]",
 [6]="tempo 80\nglass [A4 . E5] vol 50",
 [7]="tempo 80 seed 29\nglass [A4 E5] chance 65",
 [8]="tempo 80\nhaze [D3+A3 - - -]",
 [9]=melody,
 [13]=pad .. " move cutoff 240 3200 4 ease",
 [14]=melody .. " every 2 reverse",
 [15]=melody .. " pick 0 0 7 12",
 [16]=pulse .. "\nbell [A4] at 1.2",
 [17]=wide,
 [18]=wide
}
local starters = {[13]=pad, [14]=melody, [15]=melody, [16]=pulse, [17]=pulse, [18]=pulse}
local walkthrough = {
 [16]="Two passes of the same pulse. Only the second adds a bell on beat two.",
 [17]="One layer gives way to two. Cue bar 1 starts both voices together.",
 [18]="Play four beats, trim the middle from four to two, then return to the opening for four beats."
}
local timeline = {
 [16]="Open Section on a repeat and choose Make unique. Tap the new block's instrument names. Add a bell at 1.2 in Source, then return and Use draft on that block. Replay to hear the change.",
 [17]="Save a denser draft as a section. Play a simpler beat, then press Launch beside the saved section to restart on beat one.",
 [18]="Record a take with at least three clips. Compare As played with the timeline. Shorten a middle clip and Replay to the end."
}
local feedback = {
 [2]="First bar saved. Cue bar 1 again with the same seed.",
 [3]="Different bar. Restore the first phrase and seed, or retry.",
 [4]="Try another seed. Sound two different shifts in four beats.",
 [5]="The phrase was already in progress. Cue bar 1 to restart.",
 [8]="Keep the layer sounding through the sweep. Try a held chord."
}
local missing = {
 [13]="Add a 4+ beat move with different endpoints on a live layer.",
 [14]="Try every 2 reverse on a melody with at least two notes.",
 [15]="Add pitch choices to a live layer. Try pick 0 0 7 12.",
 [16]="Detach one pass, keep its timing and add a new placement that sounds inside it.",
 [17]="Cue from a sounding beat. Start more layers together on beat one.",
 [18]="Trim a middle duration only. Use Restore original to try again."
}
-- Native controls share the goals, evidence flags and rewards.
local desktop = {
 [10]={[1]="F9 record, launch a change, then F9 again to end the take.",
   [4]="Start recording with F9. Change a note and press Ctrl+Enter.",
   [5]="Wait for the change. Press F9 to see both clips."},
 [11]={[1]="Show the audience window with F2.",
   [4]="Press F2 in the studio to show the second window.",
   [5]="F6 toggles blackout. Press F2 again to hide the window."},
 [12]={[4]="Use F10 to check the order and lengths of your clips.",
   [5]="Press F11 and let the last beat finish."},
 [16]={[1]="Repeat a clip, place a note on one pass, then replay.",
   [3]="Record a four-beat loop with F9. Press D to repeat a clip.",
   [4]="Enter opens that copy. Add a one-time note in Source.",
   [5]="Try bell [A4] at 1.2. F10, U to apply, then F11 to hear it."},
 [17]={[4]="Add a second layer and cue it with Ctrl+Shift+Enter.",
   [5]="F4 loads a pulse. Play, add glass [E5], then Ctrl+Shift+Enter."},
 [18]={[3]="F9 starts a take. Launch two changes a few beats apart.",
   [4]="End with F9. Use Up/Down to select a middle clip.",
   [5]="Left trims one beat. Press F11 and let replay finish."}
}
function mission(n, event, flags)
 local m = missions[n]
 if not m then return "" end
 if event >= 21 and event <= 25 then
   event = event - 20
   if desktop[n] and desktop[n][event] then return desktop[n][event] end
 end
 if event == 0 then return m[1] end
 if event == 1 then return m[2] end
 if event >= 3 and event <= 6 then return m[event] end
 if event == 7 then return examples[n] or "" end
 if event == 11 then return timeline[n] or "" end
 if event == 10 then return walkthrough[n] or "" end
 if event == 8 then return starters[n] or "" end
 if event == 9 and flags == 7 then return missing[n] or "" end
 if event == 9 then return feedback[flags] or "" end
 if event == 2 and (flags & (1 << (n-1))) ~= 0 then return "lit" end
 return ""
end
