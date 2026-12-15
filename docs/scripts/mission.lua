-- Each mission sets a flag when its performance gesture is observed.
local missions = {
 {"First light", "Press Play. Change D5 to E5 in Glass, then Launch. Listen for the new note."},
 {"Two orbits", "Add a rest to Glass with + and launch its new four-beat orbit."},
 {"In motion", "Put a draft on deck. Edit again after Launch but before the next beat."},
 {"Hold the floor", "Launch a change, then press Cancel before the next beat."},
 {"Countercurrent", "Layer a third voice from the Library and launch it."},
 {"Closer", "Add vol 50 after a closing bracket and launch the quieter voice."},
 {"Uncertainty", "Add chance 65 after a phrase, then launch it to let notes skip."},
 {"Overtones", "Write D3+A3 in place of D3 and launch the chord."},
 {"Slipstream", "Put step 1/2 directly after ] to double a phrase’s speed. Launch it."},
 {"Take two", "Start a take and launch a second section. End the take."},
 {"Soundcheck", "Open the Stage view. Confirm the editor stays private."},
 {"Night watch", "Replay your recorded section order with Replay."}
}
function mission(n, event, flags)
 local m = missions[n]
 if not m then return "" end
 if event == 0 then return m[1] end
 if event == 1 then return m[2] end
 if (flags & (1 << (n-1))) ~= 0 then return "lit" end
 return ""
end
