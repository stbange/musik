const missionCount = 18;
const evolving = () => level >= 13 && level <= 15;
const $ = (id) => document.getElementById(id);
const source = $("source"),
  grid = $("grid"),
  dialog = $("dialog"),
  body = $("body"),
  canvas = $("canvas");
const publicView = location.hash === "#stage";
document.body.classList.toggle("public", publicView);
const enc = new TextEncoder(),
  dec = new TextDecoder();
const bytes = (s) => enc.encode(s + "\0");
const colors = ["#78ebd5", "#ffb278", "#c8aeff", "#80baff", "#f98fbb"];
let mod,
  parse,
  field,
  mission,
  voices,
  library,
  bank,
  samples,
  wasm,
  sky = false,
  starter;
let score = "",
  rows = [],
  error = "",
  history = [],
  future = [],
  selected,
  drag;
let ctx,
  node,
  running = false,
  loading = false,
  id = 0,
  live,
  queued,
  targetBeat,
  versions = new Map(),
  meter;
let take = [],
  original,
  recording = false,
  sections = [],
  setlist = [],
  lastSong,
  replay = false,
  progress = 0,
  level = 1,
  hintDepth = 0,
  retrying = false,
  freePlay = false,
  trainingSince = 0,
  sessionId = 1,
  drill = 0,
  reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
let projector,
  stagePort,
  stageBusy = false,
  stageDirty = false,
  preview = false,
  showCode = true,
  stagePulse = 0,
  black = false,
  stagePos = 0,
  lengths = [4, 3],
  lastFrame = 0;
const append = (parent, tag, text, cls = "") => {
  const n = document.createElement(tag);
  n.textContent = text;
  n.className = cls;
  parent.append(n);
  return n;
};
function button(parent, text, click, cls = "choice") {
  const b = append(parent, "button", text, cls);
  b.onclick = click;
  return b;
}
function modal(title) {
  silence();
  $("heading").textContent = title;
  body.replaceChildren();
  if (!dialog.open) dialog.showModal();
}
function cues() {
  const deck = $("deck");
  deck.replaceChildren();
  deck.hidden = !sections.length;
  if (deck.hidden) return;
  append(deck, "small", "LAUNCH");
  sections.forEach((s, i) => {
    const b = button(
      deck,
      i +
        1 +
        "  " +
        read(s)
          .rows.map((r) => r.voice)
          .join(" + "),
      () => cue(i),
      "cue",
    );
    b.title =
      "Launch section " + (i + 1) + (i < 9 ? " (Alt+" + (i + 1) + ")" : "");
  });
  cueStatus();
}
function cueStatus() {
  const pending = versions.get(queued)?.text;
  Array.from($("deck").querySelectorAll(".cue")).forEach((el, i) => {
    el.classList.toggle("live", live?.text === sections[i]);
    el.classList.toggle("pending", pending === sections[i]);
  });
}
function cue(i) {
  if (!sections[i] || loading) return;
  if (dialog.open) dialog.close();
  edit(sections[i]);
  if (running) launch(score, true);
  else start();
}
// Commit the last finished timeline and any in-progress recording in the
// same storage write. A failed setItem leaves both previous values intact.
let saveBlocked = false,
  savedRaw = null,
  previousTake,
  recovered,
  lastValid;
function project(clips = take) {
  // Until the first edit the timeline itself is the original performance.
  const source =
    clips === recovered || (recording && clips === take) ? true : original;
  return { format: 1, score, sections, take: clips, setlist, original: source };
}
function saveWarning(message, blocked = false) {
  saveBlocked = blocked;
  $("storageWarning").hidden = false;
  $("storageWarning").classList.remove("saved");
  if ($("storageText").textContent !== message)
    $("storageText").textContent = message;
  $("retrySave").hidden = blocked;
  $("retrySave").textContent = "Retry save";
}
function save() {
  if (!parse || saveBlocked) return false;
  try {
    if (localStorage.getItem("musik-1") !== savedRaw) {
      saveWarning(
        "Another tab changed the project. Export this copy before reloading.",
        true,
      );
      return false;
    }
    const capture = recording ? take : recovered;
    const raw = JSON.stringify({
      ...project(recording ? previousTake : take),
      ...(capture?.length ? { capture } : {}),
      ...(error && lastValid ? { lastValid } : {}),
      progress,
      level,
      freePlay,
    });
    if (raw !== savedRaw) {
      localStorage.setItem("musik-1", raw);
      savedRaw = raw;
    }
    // Don't move a live song cue under a finger reaching for Retry.
    const bar = $("storageWarning");
    if (!bar.hidden && !bar.classList.contains("saved")) {
      bar.classList.add("saved");
      $("storageText").textContent =
        "Autosave resumed. The latest changes are saved in this browser.";
      $("retrySave").textContent = "Dismiss";
    }
    return true;
  } catch {
    saveWarning(
      "Autosave failed. Export your work or free up browser storage and retry.",
    );
    return false;
  }
}
function exportFile(raw, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([raw], { type: "application/json" }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function exportProject() {
  exportFile(
    JSON.stringify(
      project(recording && !take.length ? previousTake : take),
      null,
      2,
    ),
    "night.musik.json",
  );
}
$("retrySave").onclick = () => {
  if (save()) $("storageWarning").hidden = true;
};
$("rescue").onclick = exportProject;

function recoveryNotice() {
  $("recovery").hidden = !recovered;
  if (recovered) {
    const beats = recovered.reduce((sum, t) => sum + t.span, 0);
    $("recoveryText").textContent =
      "Interrupted recording · " +
      beats +
      (beats === 1 ? " beat" : " beats") +
      " recovered";
  }
}
function reviewTake() {
  modal("Interrupted recording");
  append(
    body,
    "p",
    $("recoveryText").textContent +
      ". Your previous timeline is still available. You can export both before choosing.",
  );
  append(body, "pre", Order.code(Order.materialize(recovered)));
  button(body, "Open recovered take", () => {
    const clips = recovered;
    recovered = null;
    recoveryNotice();
    orderEdit(clips, true);
  });
  button(body, "Export recovered take", () =>
    exportFile(
      JSON.stringify(project(recovered), null, 2),
      "recovered.musik.json",
    ),
  );
  button(body, "Export current project", exportProject);
  button(body, "Discard interrupted take", () => {
    if (
      !confirm(
        "Discard the interrupted recording and keep the current timeline?",
      )
    )
      return;
    recovered = null;
    recoveryNotice();
    save();
    dialog.close();
  });
  append(
    body,
    "p",
    "Opening the recovered take replaces the timeline. Undo order restores the previous one in this session.",
  );
}
$("reviewTake").onclick = reviewTake;

function read(raw, showPitches = false) {
  if (raw.includes("\0") || bytes(raw).length > 16385)
    return { error: "Use up to 16 KiB of plain text" };
  const error = parse(raw);
  if (error) return { error };
  const data = enc.encode(raw);
  const offset = (p) => dec.decode(data.subarray(0, p)).length;
  const patterns = [];
  for (let i = 0; i < field(-1, -1, 3); i++) {
    const start = offset(field(-1, i, 3));
    const id = raw.slice(start).match(/^\w+/)[0];
    const line =
      1 + Math.max(raw.lastIndexOf("\n", start), raw.lastIndexOf("\r", start));
    const end = start + raw.slice(start).match(/^[^\r\n]*/)[0].length;
    patterns.push({ start, id, line, end });
  }
  const rows = [];
  for (let i = 0; i < field(-1, -1, 0); i++) {
    const f = (k) => field(i, -1, k),
      at = (k) => offset(f(k));
    const notes = [];
    for (let j = 0; j < f(4); j++) {
      const start = offset(field(i, j, 0)),
        end = offset(field(i, j, 1));
      const note = {
        start,
        end,
        pitch: field(i, j, 2),
        text: raw.slice(start, end),
      };
      if (showPitches && note.pitch >= 0 && note.text !== "x") {
        note.tones = note.text.split("+").map((_, k) => field(i, j, 2 + k));
      }
      notes.push(note);
    }
    const start = at(0);
    function suffix(key) {
      const first = at(key),
        last = at(key + 1);
      const before = first - raw.slice(start, first).match(/[ \t]*$/)[0].length;
      return [before, first === last ? before : last];
    }
    const [soundStart, soundEnd] = suffix(14);
    const [motionStart, motionEnd] = suffix(16);
    rows.push({
      start,
      use: start + raw.slice(start).match(/^[ \t]*/)[0].length,
      pattern: patterns[f(11) - 1],
      sound: raw.slice(soundStart, soundEnd),
      soundEnd,
      motion: raw.slice(motionStart, motionEnd),
      motionStart,
      motionEnd,
      fade: f(12),
      target: f(13),
      end: at(1),
      name: at(2),
      voice: voices[f(3)],
      close: at(5),
      notes,
      division: f(6),
      volume: f(7),
      chance: f(8),
      transpose: f(9),
      at: f(10),
    });
  }
  return {
    rows,
    patterns,
    tempo: field(-1, 0, 1),
    pos: offset(field(-1, 0, 2)),
  };
}
function paint() {
  const dest = $("paint");
  dest.replaceChildren();
  // A large paste can exceed the score limit. Keep it editable without
  // creating a span for every token in an unplayable draft.
  if (source.value.length > 16384) {
    dest.textContent = source.value;
    $("numbers").textContent = "";
    source.onscroll();
    return;
  }
  const lines = source.value.split("\n");
  let start = 0;
  lines.forEach((s) => {
    const end = start + s.length;
    const uses = rows.filter((r) => r.name >= start && r.name < end);
    const ref = rows.find((r) => r.pattern && r.start === start);
    const row = uses[0] ?? ref;
    if (row) {
      const color = colors[rows.indexOf(row) % colors.length];
      const key = ref ? ref.pattern.id : row.voice;
      const name = (ref ? ref.use : row.name) - start;
      append(dest, "span", s.slice(0, name));
      const first = append(dest, "b", key);
      first.style.color = color;
      if (ref) ref.token = first;
      let pos = name + key.length;
      if (!ref)
        row.notes.forEach((n, j) => {
          append(dest, "span", s.slice(pos, n.start - start));
          const token = append(dest, "span", n.text);
          token.style.color = color;
          uses.forEach((r) => (r.notes[j].token = token));
          pos = n.end - start;
        });
      const tail = s.slice(pos),
        comment = tail.indexOf("#");
      if (comment < 0) append(dest, "span", tail);
      else {
        append(dest, "span", tail.slice(0, comment));
        append(dest, "em", tail.slice(comment));
      }
    } else {
      const comment = s.search(/^\s*#|[ \t]#/);
      append(dest, "span", comment < 0 ? s : s.slice(0, comment));
      if (comment >= 0) append(dest, "em", s.slice(comment));
    }
    dest.append("\n");
    start = end + (score.startsWith("\r\n", end) ? 2 : 1);
  });
  $("numbers").textContent = lines.map((_, i) => i + 1).join("\n");
  source.onscroll();
}
source.onscroll = () => {
  $("paint").scrollTop = $("numbers").scrollTop = source.scrollTop;
  $("paint").scrollLeft = source.scrollLeft;
};
let current;
function edit(raw, remember = true, persist = true) {
  if (remember && raw !== score) {
    history.push(score);
    if (history.length > 100) history.shift();
    future = [];
  }
  score = raw;
  if (source.value !== raw.replace(/\r\n?/g, "\n")) source.value = raw;
  current = read(raw);
  error = current.error || "";
  rows = current.rows || [];
  if (!error) {
    lastValid = score;
    $("tempo").value = current.tempo;
  }
  $("message").textContent =
    error || "✓  Ready   ·   " + rows.length + " layers";
  $("message").classList.toggle("bad", !!error);
  $("undo").disabled = !history.length;
  $("redo").disabled = !future.length;
  paint();
  build();
  hintTargets();
  status();
  if (persist) save();
}
function patch(start, end, s) {
  const v = score.slice(0, start) + s + score.slice(end);
  edit(v);
  if (dialog.open) dialog.close();
  const a = v.slice(0, start).replace(/\r\n?/g, "\n").length;
  source.setSelectionRange(a, a + s.length);
  highlight();
}
function undo(redo = false) {
  const from = redo ? future : history,
    to = redo ? history : future;
  if (from.length) {
    to.push(score);
    edit(from.pop(), false);
  }
}
$("undo").onclick = () => undo();
$("redo").onclick = () => undo(true);
source.oninput = () => {
  const old = score.replace(/\r\n?/g, "\n"),
    s = source.value;
  let i = 0,
    j = 0;
  while (i < s.length && s[i] === old[i]) i++;
  while (
    j < Math.min(s.length, old.length) - i &&
    s[s.length - 1 - j] === old[old.length - 1 - j]
  )
    j++;
  const start = rawIndex(i),
    end = rawIndex(old.length - j);
  edit(
    score.slice(0, start) +
      s
        .slice(i, s.length - j)
        .replace(/\n/g, score.includes("\r\n") ? "\r\n" : "\n") +
      score.slice(end),
  );
  highlight();
};
function rawIndex(i) {
  let j = 0;
  while (i-- > 0 && j < score.length) {
    if (score[j] === "\r" && score[j + 1] === "\n") j++;
    j++;
  }
  return j;
}
function highlight() {
  const at = rawIndex(source.selectionStart);
  const selected = rows.find(
    (r) =>
      r.pattern &&
      ((at >= r.use && at < r.use + r.pattern.id.length) ||
        (at >= r.pattern.line && at <= r.pattern.end)),
  )?.pattern;
  for (const r of rows) {
    r.block.classList.toggle(
      "linkedFocus",
      !!selected && r.pattern === selected,
    );
    r.notes.forEach((n) =>
      n.el.classList.toggle("focus", at >= n.start && at < n.end),
    );
  }
}
source.onclick = source.onkeyup = highlight;
$("tempo").onchange = () => {
  if (!error)
    patch(
      current.pos,
      current.pos + score.slice(current.pos).match(/^\d+/)[0].length,
      String(Math.max(40, Math.min(240, Math.round(+$("tempo").value)))),
    );
};
function move(i, j) {
  if (error || i === j || !rows[j]) return;
  const values = rows.map((r) => score.slice(r.start, r.end));
  values.splice(j, 0, ...values.splice(i, 1));
  let s = score;
  for (let k = rows.length - 1; k >= 0; k--)
    s = s.slice(0, rows[k].start) + values[k] + s.slice(rows[k].end);
  edit(s);
  dialog.close();
  const moved = rows[j];
  source.setSelectionRange(
    score.slice(0, moved.use).replace(/\r\n?/g, "\n").length,
    score.slice(0, moved.end).replace(/\r\n?/g, "\n").length,
  );
  grid.querySelectorAll(".name")[j].focus();
}
function newline() {
  return score.includes("\r\n") ? "\r\n" : "\n";
}
function barBeat(at) {
  return Math.floor(at / 4) + 1 + "." + ((at % 4) + 1);
}
function slotAt(r, pos) {
  if (r.motion?.includes("every") && meter?.slots) {
    const index = live.rows.indexOf(r);
    if (index >= 0) return meter.slots[index];
  }
  if (r.at < 0) return Math.floor(pos * r.division) % r.notes.length;
  const step = Math.floor((pos - r.at) * r.division);
  return step >= 0 && step < r.notes.length ? step : -1;
}
// Preserve spelling, spacing and explicit defaults for untouched modifiers.
// The audience calls this without source, so comments never cross windows.
function modifiers(values, original, raw = "") {
  const parts = new Map();
  let end = 0;
  const code = raw.split("#", 1)[0];
  for (const m of code.matchAll(
    /([ \t]*)(step 1\/|vol |chance |transpose |at )([ \t]*[+-]?[ \t]*\d+(?:\.[ \t]*\d+)?(?:[ \t]*to [ \t]*\d+[ \t]*over [ \t]*\d+)?)/g,
  )) {
    parts.set(m[2], m);
    end = m.index + m[0].length;
  }
  let result = "";
  for (const [key, prefix, base] of [
    ["division", "step 1/", 1],
    ["volume", "vol ", 100],
    ["chance", "chance ", 100],
    ["transpose", "transpose ", 0],
    ["at", "at ", -1],
  ]) {
    const old = parts.get(prefix);
    const volume = key === "volume";
    const same =
      values[key] === original?.[key] &&
      (!volume ||
        (values.fade === original.fade && values.target === original.target));
    if (same) result += old?.[0] ?? "";
    else if (
      values[key] !== base ||
      (volume && values.fade) ||
      (original?.pattern && key !== "at")
    ) {
      result +=
        (old?.[1] ?? " ") +
        prefix +
        (key === "at" ? barBeat(values.at) : values[key]);
      if (volume && values.fade)
        result += " to " + values.target + " over " + values.fade;
    }
  }
  if (!original && values.sound)
    result += " " + values.sound.trim().replace(/[ \t]+/g, " ");
  if (!original && values.motion)
    result += " " + values.motion.trim().replace(/[ \t]+/g, " ");
  return result + raw.slice(end);
}
function linkedRows(pattern) {
  return rows.filter((r) => r.pattern === pattern);
}
function sharedNote(parent, r) {
  if (!r.pattern) return;
  const uses = linkedRows(r.pattern).length;
  append(
    parent,
    "p",
    r.pattern.id +
      " · " +
      (uses === 1
        ? "One use."
        : "Notes and voice change together on all " +
          uses +
          " layers. Use Make unique to edit just one."),
    "linkNote",
  );
}
// Reuse, rename or copy in a single undo step. Validate the preview before
// touching the draft, including the byte limit after expanding a definition.
function namePattern(row, rename) {
  const pattern = rename ?? row.pattern;
  modal(rename ? "Rename pattern" : pattern ? "Make unique" : "Name pattern");
  const label = append(body, "label", "Pattern name", "patternName");
  const input = append(label, "input", "");
  input.maxLength = 32;
  input.autocapitalize = "off";
  input.spellcheck = false;
  const base = (pattern?.id ?? row.voice).slice(0, 29);
  let name = base,
    n = 2;
  while (current.patterns.some((p) => p.id === name)) name = base + "_" + n++;
  input.value = rename ? pattern.id : name;
  append(
    body,
    "p",
    rename
      ? "Rename the definition and all its uses in this score."
      : pattern
        ? "Copy the definition for just this layer. Other uses stay linked."
        : "Share this voice and its notes. Timing, volume and pitch settings stay on the layer.",
  );
  const preview = append(body, "pre", "", "patternPreview");
  const warning = append(body, "p", "", "bad");
  let next;
  const saveName = button(
    body,
    rename ? "Rename all" : pattern ? "Create copy" : "Create pattern",
    () => {
      edit(next);
      dialog.close();
    },
  );
  input.oninput = () => {
    const id = input.value;
    warning.textContent =
      !/^[a-z][a-z0-9_]{0,31}$/.test(id) || ["pattern", "tempo"].includes(id)
        ? "Start with a lowercase letter. Use letters, digits and underscores, up to 32 characters."
        : current.patterns.some((p) => p.id === id && p !== rename)
          ? "Name already in use."
          : "";
    if (rename) {
      next = score;
      for (const pos of [
        pattern.start,
        ...linkedRows(pattern).map((r) => r.use),
      ].reverse())
        next = next.slice(0, pos) + id + next.slice(pos + pattern.id.length);
    } else {
      const replacementEnd = pattern
        ? row.use + pattern.id.length
        : row.close + 1;
      const bodyText = pattern
        ? score.slice(pattern.start + pattern.id.length, pattern.end)
        : " = " + score.slice(row.name, row.close + 1);
      const insert = rows[0].start;
      next =
        score.slice(0, insert) +
        "pattern " +
        id +
        bodyText +
        newline() +
        score.slice(insert, row.use) +
        id +
        (/^[a-z]/.test(score.slice(replacementEnd)) ? " " : "") +
        score.slice(replacementEnd);
    }
    if (!warning.textContent) warning.textContent = read(next).error || "";
    saveName.disabled = !!warning.textContent || next === score;
    preview.textContent = next;
  };
  input.oninput();
  input.select();
}
$("links").onclick = () => {
  modal("Named patterns");
  append(
    body,
    "p",
    "Add a linked layer, then change its speed, pitch or start beat. Edit a note to change every linked layer.",
  );
  for (const p of current.patterns) {
    const uses = linkedRows(p).length;
    const box = append(body, "div", "", "patternEntry");
    append(box, "pre", score.slice(p.start, p.end));
    button(box, "+ Link " + p.id, () =>
      patch(
        score.length,
        score.length,
        (/[\r\n]$/.test(score) ? "" : newline()) + p.id,
      ),
    ).disabled =
      rows.length >= 12 || bytes(score + newline() + p.id).length > 16385;
    button(box, "Rename", () => namePattern(null, p));
    if (!uses) button(box, "Remove unused", () => patch(p.line, p.end, ""));
    else append(box, "small", uses + " linked");
  }
};

// The C parser has already validated this slice and excluded the comment.
// Retain the original bytes for each untouched group, including signed pan.
function soundControls(r) {
  modal("Sound · " + r.voice);
  dialog.scrollTop = 0;
  const panel = append(body, "div", "", "soundPanel");
  const parts = {};
  for (const match of r.sound.matchAll(
    /([ \t]*)(wave[ \t]+[a-z]+|[a-z]+(?:[ \t]+[+-]?[ \t]*\d+)*)/g,
  )) {
    const [key, ...values] = match[2]
      .replace(/([+-])[ \t]+/g, "$1")
      .split(/[ \t]+/);
    parts[key] = { raw: match[0], gap: match[1], values };
  }
  const group = (name) => {
    const el = append(panel, "fieldset", "");
    append(el, "legend", name);
    return append(el, "div", "", "settings");
  };
  function choose(parent, label, options, value) {
    const el = append(append(parent, "label", label), "select", "");
    for (const [k, v] of Object.entries(options))
      append(el, "option", v).value = k;
    el.value = value;
    return el;
  }
  function num(parent, label, init, min, max) {
    const el = append(append(parent, "label", label), "input", "");
    el.type = "number";
    el.required = true;
    el.min = min;
    el.max = max;
    el.value = Number(init);
    return el;
  }
  const sourceBox = group("Voice & mix");
  const wave = choose(
    sourceBox,
    "Waveform",
    {
      "": "Preset",
      sine: "Sine",
      triangle: "Triangle",
      saw: "Saw",
      square: "Square",
    },
    parts.wave?.values[0] ?? "",
  );
  const play = choose(
    sourceBox,
    "Channel",
    { "": "Normal", mute: "Mute", solo: "Solo" },
    parts.mute ? "mute" : parts.solo ? "solo" : "",
  );
  const stereo = choose(
    sourceBox,
    "Stereo",
    { "": "Preset", pan: "Fixed pan" },
    parts.pan ? "pan" : "",
  );
  const pan = num(
    sourceBox,
    "Pan · L / R",
    parts.pan?.values[0] ?? 0,
    -100,
    100,
  );
  const amplitude = group("Envelope");
  const env = choose(
    amplitude,
    "Shape",
    { "": "Preset", env: "ADSR" },
    parts.env ? "env" : "",
  );
  const curve = append(amplitude, "div", "", "curve");
  curve.setAttribute("aria-hidden", "true");
  const envRow = append(amplitude.parentElement, "div", "", "settings");
  const ev = parts.env?.values ?? [15, 240, 65, 800];
  const attack = num(envRow, "Attack · ms", ev[0], 0, 5000);
  const decay = num(envRow, "Decay · ms", ev[1], 0, 5000);
  const sustain = num(envRow, "Sustain · %", ev[2], 0, 100);
  const release = num(envRow, "Release · ms", ev[3], 1, 10000);
  const tone = group("Tone & space");
  const filter = choose(
    tone,
    "Filter",
    { "": "Off", low: "Low-pass", high: "High-pass" },
    parts.low ? "low" : parts.high ? "high" : "",
  );
  const fv = (parts.low ?? parts.high)?.values ?? [1200, 20];
  const cutoff = num(tone, "Cutoff · Hz", fv[0], 20, 20000);
  const resonance = num(tone, "Resonance · %", fv[1], 0, 100);
  const room = num(tone, "Room · %", parts.room?.values[0] ?? 0, 0, 100);
  const echo = group("Delay");
  const delay = choose(
    echo,
    "Echo",
    { "": "Preset", delay: "Custom" },
    parts.delay ? "delay" : "",
  );
  const dv = parts.delay?.values ?? [Math.round(30000 / current.tempo), 35, 25];
  const time = num(echo, "Time · ms", dv[0], 1, 1000);
  const feedback = num(echo, "Feedback · %", dv[1], 0, 85);
  const mix = num(echo, "Send · %", dv[2], 0, 100);
  const code = append(panel, "pre", "", "soundCode");
  const hint = append(panel, "small", "", "soundHint");
  hint.setAttribute("role", "status");
  const actions = append(panel, "div", "", "soundActions");
  const hear = button(actions, "Listen", () => {
    if (audition) return silence();
    hear.textContent = "Stop preview";
    const text = auditionLayer(r, tail, r.motion, Number(scoreSeed()[2] || 1));
    listen(
      { text, rows: [r], offset: 0 },
      () => {},
      (err) => {
        hear.textContent = "Listen";
        if (err) hint.textContent = err;
      },
    );
  });
  button(actions, "Reset", () => {
    for (const el of panel.querySelectorAll("select")) el.value = "";
    room.value = 0;
    update();
  });
  const apply = button(
    actions,
    "Apply sound",
    () => {
      silence();
      patch(r.soundEnd - r.sound.length, r.soundEnd, tail);
    },
    "primary",
  );
  let tail;
  function update() {
    silence();
    pan.disabled = !stereo.value;
    for (const n of [attack, decay, sustain, release]) n.disabled = !env.value;
    cutoff.disabled = resonance.disabled = !filter.value;
    time.disabled = feedback.disabled = mix.disabled = !delay.value;
    const invalid = Array.from(panel.querySelectorAll("input")).find(
      (el) => !el.checkValidity(),
    );
    const total = +attack.value + +decay.value + +release.value + 600;
    const peak = (100 * attack.value) / total;
    const drop = peak + (100 * decay.value) / total;
    const level = 100 - sustain.value;
    curve.textContent = env.value ? "" : "Instrument envelope";
    if (env.value) {
      const area = append(curve, "div", "");
      area.style.clipPath =
        "polygon(0 100%, " +
        peak +
        "% 0, " +
        drop +
        "% " +
        level +
        "%, " +
        (100 - (100 * release.value) / total) +
        "% " +
        level +
        "%, 100% 100%)";
    }
    function emit(key, ...values) {
      if (!key) return "";
      const prev = parts[key];
      const v = values.map((el) => (el === wave ? el.value : +el.value));
      if (
        prev &&
        v.every(
          (x, i) => x === (key === "wave" ? prev.values[i] : +prev.values[i]),
        )
      )
        return prev.raw;
      return (prev?.gap || " ") + [key, ...v].join(" ");
    }
    tail =
      emit(wave.value ? "wave" : "", wave) +
      emit(env.value, attack, decay, sustain, release) +
      emit(filter.value, cutoff, resonance) +
      emit(stereo.value, pan) +
      emit(delay.value, time, feedback, mix) +
      emit(+room.value || parts.room?.values[0] == 0 ? "room" : "", room) +
      emit(play.value);
    const changed =
      score.slice(0, r.soundEnd - r.sound.length) +
      tail +
      score.slice(r.soundEnd);
    const problem = invalid
      ? invalid.parentElement.firstChild.textContent +
        " must be an integer from " +
        invalid.min +
        " to " +
        invalid.max +
        "."
      : read(changed).error;
    code.textContent = tail.trim() || "Preset sound";
    apply.disabled = !!problem;
    hear.disabled = !!problem || !canListen();
    hint.textContent =
      problem ||
      (canListen()
        ? "Listen isolates this layer. Apply edits the draft."
        : "Private draft · Launch to hear changes on the beat.");
    hint.classList.toggle("bad", !!problem);
  }
  panel.oninput = update;
  update();
}

function scoreSeed(text = score, data = current) {
  return text.slice(data.pos).match(/^(\d+)(?:[ \t]*seed [ \t]*(\d+))?/);
}
function withSeed(text, value) {
  const header = scoreSeed();
  if (value === Number(header[2] || 1)) return text;
  const end = current.pos + header[0].length;
  return (
    text.slice(0, end - (header[2]?.length || 0)) +
    (header[2] ? "" : " seed ") +
    value +
    text.slice(end)
  );
}
function auditionLayer(r, sound, motion, seed) {
  return (
    "tempo " +
    current.tempo +
    " seed " +
    seed +
    "\n" +
    r.voice +
    " [" +
    r.notes.map((n) => n.text).join(" ") +
    "]" +
    modifiers({ ...r, sound: "", motion: "", at: -1 }) +
    sound.replace(/(mute|solo)$/, "") +
    motion
  );
}

// Reuse validated C offsets. Keep every unchanged rule, including whitespace,
// in its original position even when the controls appear in another order.
function motionControls(index) {
  const r = rows[index];
  modal("Automation · " + (r.pattern?.id ?? r.voice));
  dialog.scrollTop = 0;
  const original = new Map();
  for (const match of r.motion.matchAll(
    /([ \t]+)((?:move|pick|every)\b.*?)(?=[ \t]+(?:move|pick|every)\b|$)/g,
  )) {
    const tokens = match[2].split(/[ \t]+/);
    let key = tokens.shift();
    if (key === "move") key = tokens.shift();
    original.set(key, { gap: match[1], raw: match[0], tokens });
  }
  const specs = {
    cutoff: ["Cutoff", "Hz", 20, 20000, 320, 3200, 8],
    pan: ["Pan", "", -100, 100, -75, 75, 8],
    room: ["Room", "%", 0, 100, 10, 75, 16],
    level: ["Level", "%", 0, 100, 25, 100, 4],
  };
  const box = append(body, "div", "", "soundPanel automation");
  const targets = append(box, "div", "", "autoTargets");
  const lanes = {};
  let active;
  const plot = append(box, "div", "", "autoPlot");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 500 100");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  plot.append(svg);
  const path = document.createElementNS(svg.namespaceURI, "polyline");
  svg.append(path);
  const caption = append(box, "div", "", "autoCaption");
  const form = append(box, "div", "", "settings");
  function select(parent, name, options) {
    const sel = append(append(parent, "label", name), "select", "");
    for (const [key, text] of Object.entries(options))
      append(sel, "option", text).value = key;
    return sel;
  }
  function num(parent, name, min, max, value) {
    const input = append(append(parent, "label", name), "input", "");
    input.type = "number";
    input.required = true;
    input.min = min;
    input.max = max;
    input.value = value;
    return input;
  }
  const shape = select(form, "Curve", {
    "": "Off",
    line: "Linear",
    ease: "Ease",
    sine: "Sine loop",
    triangle: "Triangle loop",
  });
  const from = num(form, "From", 0, 100, 0);
  const to = num(form, "To", 0, 100, 0);
  const beats = num(form, "Beats", 1, 4096, 8);
  const tabs = {};
  for (const [key, [label, , , , a, b, d]] of Object.entries(specs)) {
    const [start, end, span, kind] = original.get(key)?.tokens ?? [a, b, d, ""];
    lanes[key] = [+start, +end, +span, kind];
    tabs[key] = button(targets, label, () => show(key), "autoTarget");
  }
  function show(key) {
    if (
      active &&
      shape.value &&
      ![from, to, beats].every((n) => n.reportValidity())
    )
      return;
    active = key;
    const [, , min, max] = specs[key];
    const [a, b, d, kind] = lanes[key];
    for (const n of [from, to]) {
      n.min = min;
      n.max = max;
    }
    from.value = a;
    to.value = b;
    beats.value = d;
    shape.value = kind;
    update();
  }
  function draw() {
    const [title, unit, min, max] = specs[active];
    const [a, b, d, kind] = lanes[active];
    const loop = kind === "sine" || kind === "triangle";
    const points = [];
    for (let i = 0; i <= 100; i++) {
      const t = i / 100;
      const amount =
        kind === "sine"
          ? 0.5 - 0.5 * Math.cos(t * 2 * Math.PI)
          : kind === "triangle"
            ? 1 - Math.abs(2 * t - 1)
            : kind === "ease"
              ? t * t * (3 - 2 * t)
              : t;
      const value = a + (b - a) * amount;
      const height =
        active === "cutoff"
          ? Math.log(Math.max(min, value) / min) / Math.log(max / min)
          : (value - min) / (max - min);
      points.push(5 + i * 4.9 + "," + (94 - 88 * height));
    }
    path.setAttribute("points", points.join(" "));
    plot.classList.toggle("inactive", !kind);
    caption.textContent = kind
      ? title +
        " · " +
        a +
        " → " +
        b +
        (loop ? " → " + a : "") +
        unit +
        " · " +
        d +
        (d === 1 ? " beat" : " beats") +
        (loop ? " · repeats" : " · holds")
      : "Choose a curve to automate " + title.toLowerCase() + ".";
    plot.title = "Drag near the start or peak to change its value.";
  }
  let drag;
  function stretch(event) {
    const bounds = plot.getBoundingClientRect();
    const [, , min, max] = specs[active];
    const fraction = Math.min(
      1,
      Math.max(0, ((event.clientY - bounds.top) / bounds.height - 0.06) / 0.88),
    );
    drag.value = Math.round(
      active === "cutoff"
        ? min * (max / min) ** (1 - fraction)
        : max - (max - min) * fraction,
    );
    update();
  }
  plot.onpointerdown = (event) => {
    if (!shape.value) return;
    const bounds = plot.getBoundingClientRect(),
      x = (event.clientX - bounds.left) / bounds.width;
    const loop = shape.value === "sine" || shape.value === "triangle";
    drag = loop ? (x < 0.25 || x > 0.75 ? from : to) : x < 0.5 ? from : to;
    plot.setPointerCapture(event.pointerId);
    stretch(event);
  };
  plot.onpointermove = (event) => {
    if (drag && plot.hasPointerCapture(event.pointerId)) stretch(event);
  };
  plot.onlostpointercapture = () => (drag = null);
  const variation = append(box, "fieldset", "");
  append(variation, "legend", "Generative variations");
  const fields = append(variation, "div", "", "settings");
  const effect = select(fields, "Transform", {
    "": "Off",
    reverse: "Reverse",
    rotate: "Rotate left",
    shuffle: "Shuffle",
    skip: "Skip",
  });
  const [period, mode] = original.get("every")?.tokens ?? [2, ""];
  effect.value = mode;
  effect.disabled = r.at >= 0;
  const every = num(fields, "Every N passes", 1, 64, +period);
  const seed = num(
    fields,
    "Seed · whole score",
    1,
    999999,
    Number(scoreSeed()[2] || 1),
  );
  const picks = append(
    append(fields, "label", "Pitch choices · st"),
    "input",
    "",
  );
  picks.placeholder = "0 7 12";
  picks.value = original.get("pick")?.tokens.join(" ") ?? "";
  const presets = append(variation, "div", "", "pitchChoices");
  for (const [label, list] of [
    ["As written", ""],
    ["Octaves", "0 12 -12"],
    ["Fifths", "0 0 7 12"],
    ["Minor", "0 3 7 10"],
  ]) {
    button(presets, label, () => {
      picks.value = list;
      update();
    });
  }
  const passes = append(variation, "div", "", "passList");
  const preview = append(box, "pre", "", "soundCode");
  const hint = append(box, "small", "", "soundHint");
  hint.setAttribute("role", "status");
  const actions = append(box, "div", "", "soundActions");
  let next, tail;
  const hear = button(actions, "Listen", () => {
    if (audition) return silence();
    hear.textContent = "Stop preview";
    listen(
      {
        text: auditionLayer(r, r.sound, tail, +seed.value),
        rows: [r],
        offset: 0,
        previewBeats: Math.min(
          32,
          Math.max(8, Math.ceil((4 * r.notes.length) / r.division)),
        ),
      },
      () => {},
      (err) => {
        hear.textContent = "Listen";
        if (err) hint.textContent = err;
      },
    );
  });
  button(actions, "Clear rules", () => {
    for (const lane of Object.values(lanes)) lane[3] = "";
    shape.value = effect.value = picks.value = "";
    update();
  });
  const apply = button(
    actions,
    "Apply",
    () => {
      silence();
      edit(next);
      dialog.close();
    },
    "primary",
  );
  function update() {
    silence();
    from.disabled = to.disabled = beats.disabled = !shape.value;
    every.disabled = !effect.value;
    lanes[active] = [+from.value, +to.value, +beats.value, shape.value];
    for (const [key, tab] of Object.entries(tabs)) {
      tab.setAttribute("aria-pressed", key === active);
      tab.classList.toggle("automated", !!lanes[key][3]);
    }
    draw();
    const shifts = picks.value
      .trim()
      .split(/[ \t]+/)
      .filter(Boolean);
    let problem = "";
    const invalid = Array.from(box.querySelectorAll("input")).find(
      (el) => !el.checkValidity(),
    );
    if (invalid)
      problem =
        invalid.parentElement.firstChild.textContent +
        " must be an integer from " +
        invalid.min +
        " to " +
        invalid.max +
        ".";
    if (
      shifts.length > 8 ||
      shifts.some((n) => !/^[-+]?\d+$/.test(n) || Math.abs(+n) > 12)
    )
      problem =
        "Choose up to eight shifts from −12 to 12, separated by spaces.";
    tail = "";
    for (const key of new Set([
      ...original.keys(),
      ...Object.keys(lanes),
      "every",
      "pick",
    ])) {
      const old = original.get(key);
      const values =
        key === "pick"
          ? shifts.map(Number)
          : key === "every"
            ? effect.value
              ? [+every.value, effect.value]
              : []
            : lanes[key][3]
              ? lanes[key]
              : [];
      if (!values.length) continue;
      if (old && values.length === old.tokens.length) {
        let i = lanes[key] ? -2 : -1;
        tail += old.raw.replace(/\S+/g, (token) => {
          const value = values[i++];
          if (
            value === undefined ||
            (typeof value === "number" && value === +token)
          )
            return token;
          return String(value);
        });
      } else
        tail +=
          (old?.gap ?? " ") +
          (lanes[key] ? "move " : "") +
          key +
          " " +
          values.join(" ");
    }
    next = withSeed(
      score.slice(0, r.motionStart) + tail + score.slice(r.motionEnd),
      +seed.value,
    );
    const data = problem ? null : read(next, true);
    problem ||= data?.error;
    preview.textContent = tail.trim() || "No automation or variations";
    apply.disabled = !!problem;
    hear.disabled = !!problem || !canListen();
    hint.textContent =
      problem ||
      (r.at >= 0
        ? "Placed once · pass transforms are for loops."
        : "Pitch preview precedes chance. Apply edits the private draft.");
    hint.classList.toggle("bad", !!problem);
    passes.replaceChildren();
    if (problem) return;
    const noteName = (n) =>
      ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"][
        ((n % 12) + 12) % 12
      ] +
      (Math.floor(n / 12) - 1);
    const show =
      r.at >= 0 ? [1] : [1, 2, 3, effect.value ? Math.max(4, +every.value) : 4];
    for (const pass of show) {
      const notes = [];
      for (let j = 0; j < r.notes.length; j++) {
        const step = field(index, (pass - 1) * r.notes.length + j, 16);
        if (step < 0) break;
        const note = data.rows[index].notes[step % 64],
          shift = Math.floor(step / 64) - 12;
        notes.push(
          note.tones
            ? note.tones.map((n) => noteName(n + shift)).join("+")
            : note.text,
        );
      }
      const line = append(passes, "div", "");
      append(line, "span", "Pass " + pass);
      append(line, "code", notes.length ? notes.join(" ") : "Skip");
      if (effect.value && pass % +every.value === 0) line.className = "changed";
    }
  }
  box.oninput = update;
  show(Object.keys(lanes).find((k) => lanes[k][3]) ?? "cutoff");
}

function controls(i) {
  const r = rows[i];
  modal("Layer · " + r.voice);
  sharedNote(body, r);
  button(body, "Sound & effects", () => soundControls(r), "soundOpen");
  button(body, "Automation", () => motionControls(i), "motionOpen");
  button(body, "Change voice", () => catalogue(i));
  if (!r.pattern || linkedRows(r.pattern).length > 1)
    button(body, r.pattern ? "Make unique" : "Name pattern", () =>
      namePattern(r),
    ).disabled = current.patterns.length >= 32;
  if (i) button(body, "↑ Move up", () => move(i, i - 1));
  if (i < rows.length - 1) button(body, "↓ Move down", () => move(i, i + 1));
  if (rows.length < 12)
    button(body, r.pattern ? "Add linked layer" : "Duplicate", () =>
      patch(r.end, r.end, newline() + score.slice(r.start, r.end)),
    );
  if (rows.length > 1) button(body, "Remove", () => patch(r.start, r.end, ""));
  const fields = append(body, "div", "", "settings");
  function choice(parent, label, choices, value, suffix = "") {
    const el = append(parent, "label", label);
    const sel = append(el, "select", "");
    for (const v of new Set([...choices, value])) {
      const opt = append(sel, "option", v + suffix);
      opt.value = v;
    }
    sel.value = value;
    return sel;
  }
  const percentages = Array.from({ length: 101 }, (_, i) => 100 - i);
  const speed = choice(fields, "Speed", [1, 2, 3, 4], r.division, "×");
  const volume = choice(fields, "Volume", percentages, r.volume, "%");
  const chance = choice(fields, "Chance", percentages, r.chance, "%");
  const transpose = choice(
    fields,
    "Transpose",
    Array.from({ length: 25 }, (_, i) => i - 12),
    r.transpose,
    " st",
  );
  transpose.title = "Semitones above or below the written pitch";
  const placement = append(body, "div", "", "settings placement");
  const once = choice(
    placement,
    "Play",
    ["Loop", "Once"],
    r.at < 0 ? "Loop" : "Once",
  );
  const barLabel = append(placement, "label", "Bar");
  const bar = append(barLabel, "input", "");
  bar.type = "number";
  bar.min = 1;
  bar.max = 25000;
  bar.required = true;
  bar.value = Math.floor(Math.max(0, r.at) / 4) + 1;
  const beat = choice(
    placement,
    "Beat",
    [1, 2, 3, 4],
    1 + (Math.max(0, r.at) % 4),
  );
  const fadeBox = append(body, "div", "", "settings placement");
  const mode = choice(
    fadeBox,
    "Volume shape",
    ["Steady", "Fade"],
    r.fade ? "Fade" : "Steady",
  );
  const target = choice(
    fadeBox,
    "End volume",
    percentages,
    r.fade ? r.target : 0,
    "%",
  );
  const duration = append(append(fadeBox, "label", "Fade beats"), "input", "");
  duration.className = "fadeBeats";
  duration.type = "number";
  duration.required = true;
  duration.min = 1;
  duration.max = 4096;
  duration.value = r.fade || 8;
  mode.onchange = () => {
    target.disabled = duration.disabled = mode.value === "Steady";
  };
  mode.onchange();
  const transformBox = append(body, "div", "", "settings transformBox");
  const order = choice(
    transformBox,
    "Note order",
    ["Keep", "Reverse", "Rotate left", "Rotate right"],
    "Keep",
  );
  const seedLabel = append(transformBox, "label", "Seed · whole score");
  const seed = append(seedLabel, "input", "");
  seed.type = "number";
  seed.min = 1;
  seed.max = 999999;
  seed.required = true;
  seed.value = Number(scoreSeed()[2] || 1);
  const preview = append(body, "pre", "", "patternPreview");
  let notes;
  order.onchange = () => {
    // Move whole attacks (including all their holds). Keep the original
    // whitespace in each slot even when the new note has a different width.
    const groups = [];
    for (const n of r.notes) {
      if (n.text === "-") groups.at(-1).push(n.text);
      else groups.push([n.text]);
    }
    if (order.value === "Reverse") groups.reverse();
    if (order.value === "Rotate left") groups.push(groups.shift());
    if (order.value === "Rotate right") groups.unshift(groups.pop());
    notes = groups.flat();
    preview.hidden = order.value === "Keep";
    preview.textContent =
      (r.pattern?.id ?? r.voice) + " [" + notes.join(" ") + "]";
  };
  order.onchange();

  const info = append(body, "p", "", "timing");
  function describe() {
    const loop = once.value === "Loop";
    bar.disabled = beat.disabled = loop;
    const duration = Number((r.notes.length / +speed.value).toFixed(3));
    info.textContent =
      (loop ? "Repeats every " : "Plays once for ") +
      duration +
      (duration === 1 ? " beat" : " beats") +
      (loop ? "." : " from the selected position in the section.");
  }
  once.onchange = speed.onchange = describe;
  describe();
  button(body, "Apply", () => {
    if (!bar.disabled && !bar.reportValidity()) return;
    if (!duration.disabled && !duration.reportValidity()) return;
    if (!seed.reportValidity()) return;
    const next = {
      fade: duration.disabled ? 0 : +duration.value,
      target: target.disabled ? 0 : +target.value,
      division: +speed.value,
      volume: +volume.value,
      chance: +chance.value,
      transpose: +transpose.value,
      at: once.value === "Loop" ? -1 : 4 * (+bar.value - 1) + (+beat.value - 1),
    };
    const from = r.pattern ? r.use + r.pattern.id.length : r.close + 1;
    const tail = modifiers(next, r, score.slice(from, r.end));
    let text = score.slice(0, from) + tail + score.slice(r.end);
    if (order.value !== "Keep") {
      for (let j = notes.length - 1; j >= 0; j--) {
        const n = r.notes[j];
        text = text.slice(0, n.start) + notes[j] + text.slice(n.end);
      }
    }
    text = withSeed(text, +seed.value);
    if (next.at >= 0 && r.motion.includes("every")) {
      info.textContent =
        "Remove the pass transform in Automation before placing this layer once.";
      return;
    }
    if (bytes(text).length > 16385) {
      info.textContent =
        "The score would exceed 16 KiB. Shorten it before applying.";
      return;
    }
    edit(text);
    dialog.close();
  });
}
function choose(r, j) {
  const n = r.notes[j],
    s = n?.start ?? r.close,
    e = n?.end ?? s;
  let last = j;
  while (r.notes[last + 1]?.text === "-") last++;
  const end = r.notes[last]?.end ?? e;
  const pick = (x) =>
    x === "." && last > j
      ? patch(s, end, "." + score.slice(e, end).replaceAll("-", "."))
      : patch(s, e, (n ? "" : " ") + x);
  const normal = score.slice(0, s).replace(/\r\n?/g, "\n").length;
  source.setSelectionRange(normal, normal + e - s);
  highlight();
  modal(r.voice + " · Cell " + (j + 1));
  sharedNote(body, r);
  let octave = +(n?.text.match(/\d/)?.[0] || 4);
  const select = append(body, "select", "");
  select.setAttribute("aria-label", "Octave");
  for (let i = 1; i <= 7; i++) {
    const o = append(select, "option", "Octave " + i);
    o.value = i;
  }
  select.value = octave;
  const pitches = n && /^[A-G]/.test(n.text) ? n.text.split("+") : [];
  const compose = button(
    body,
    pitches.length > 1 ? "Edit chord" : "Build chord",
    () => {
      compose.hidden = true;
      tones.hidden = apply.hidden = false;
      update();
    },
  );
  const tones = append(body, "div", "", "tones");
  const apply = button(body, "Apply chord", () => pick(pitches.join("+")));
  tones.hidden = apply.hidden = true;
  const keys = append(body, "div", "");
  function update() {
    const chord = compose.hidden;
    if (chord) {
      tones.replaceChildren();
      append(tones, "small", "Toggle up to four pitches across octaves");
      pitches.forEach((p, i) => {
        const remove = button(tones, p + " ×", () => {
          pitches.splice(i, 1);
          update();
        });
        remove.setAttribute("aria-label", "Remove " + p);
      });
      apply.disabled = !pitches.length;
    }
    keys.replaceChildren();
    for (const name of [
      "C",
      "C#",
      "D",
      "D#",
      "E",
      "F",
      "F#",
      "G",
      "G#",
      "A",
      "A#",
      "B",
    ]) {
      const note = name + select.value;
      const at = pitches.indexOf(note);
      const b = button(keys, note, () => {
        if (!chord) return pick(note);
        if (at < 0) pitches.push(note);
        else pitches.splice(at, 1);
        update();
      });
      if (chord) {
        b.disabled = pitches.length === 4 && at < 0;
        b.setAttribute("aria-pressed", String(at >= 0));
      }
      if (at >= 0) b.style.color = colors[0];
    }
  }

  select.onchange = update;
  update();
  button(body, "x Trigger", () => pick("x"));
  button(body, "· Rest", () => pick("."));
  if (j && r.notes[j - 1].text !== ".") button(body, "— Hold", () => pick("-"));
  if (n && r.notes.length > 1)
    button(body, "Remove cell", () =>
      last > j && (!j || r.notes[j - 1].text === ".")
        ? patch(
            s,
            end,
            score.slice(r.notes[j + 1].start, end).replaceAll("-", "."),
          )
        : patch(j ? r.notes[j - 1].end : s, j ? e : r.notes[1].start, ""),
    );
  if (n && r.notes.length < 64)
    button(body, "Insert rest after", () => patch(end, end, " ."));
}
function build() {
  $("links").hidden = !!error || !current.patterns.length;
  if (!error) grid.replaceChildren();
  if (error) {
    grid.querySelector("p")?.remove();
    const warning = append(
      grid,
      "p",
      grid.children.length
        ? "Last valid grid · read-only. Repair the source to edit."
        : "Repair the source to resume grid editing.",
    );
    grid.prepend(warning);
    grid.querySelectorAll("button").forEach((el) => {
      el.classList.remove("on", "sounding", "hinted");
      el.disabled = true;
      el.draggable = false;
    });
    drag = null;
    return;
  }
  rows.forEach((r, i) => {
    const row = append(grid, "div", "", "row");
    r.block = row;
    row.style.setProperty("--c", colors[i % colors.length]);
    const handle = button(row, "⠿", () => controls(i), "handle");
    handle.setAttribute("aria-label", "Move " + r.voice);
    handle.draggable = true;
    handle.ondragstart = (e) => {
      drag = i;
      e.dataTransfer.setData("text/plain", r.voice);
    };
    handle.ondragend = () => (drag = null);
    row.ondragover = (e) => e.preventDefault();
    row.ondrop = (e) => {
      e.preventDefault();
      if (drag != null) move(drag, i);
    };
    const name = button(row, r.voice, () => controls(i), "name");
    if (r.pattern) {
      const count = linkedRows(r.pattern).length;
      append(
        name,
        "small",
        r.pattern.id + " · " + count + (count === 1 ? " use" : " uses"),
        "patternTag",
      );
    }
    if (r.sound)
      append(
        name,
        "small",
        /mute$/.test(r.sound)
          ? "Muted"
          : /solo$/.test(r.sound)
            ? "Solo"
            : (r.sound.match(/wave\s+(\w+)/)?.[1] ?? "Sound") + " · FX",
        "patternTag",
      );
    if (r.motion)
      append(
        name,
        "small",
        r.motion.match(/every\s+\d+\s+(\w+)/)?.[1] ??
          (r.motion.includes("pick") ? "Pitch choices" : "Automation"),
        "patternTag",
      );
    if (r.fade)
      append(
        name,
        "small",
        r.volume + "→" + r.target + "% · " + r.fade + " beats",
        "patternTag",
      );
    append(name, "small", r.notes.length + " cells · " + r.division + "×");
    if (r.at >= 0 || r.transpose)
      append(
        name,
        "small",
        [
          r.at >= 0 ? "At " + barBeat(r.at) : "",
          r.transpose ? (r.transpose > 0 ? "+" : "") + r.transpose + " st" : "",
        ]
          .filter(Boolean)
          .join(" · "),
        "placement-tag",
      );
    const cells = append(row, "div", "", "cells");
    cells.onkeydown = (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const next =
        event.key === "ArrowLeft"
          ? event.target.previousElementSibling
          : event.target.nextElementSibling;
      next?.focus();
    };
    r.notes.forEach((n, j) => {
      n.el = button(
        cells,
        n.text === "." ? "·" : n.text === "-" ? "—" : n.text,
        () => choose(r, j),
        n.text === "." ? "rest" : "note",
      );
      n.el.title = r.voice + " · cell " + (j + 1);
    });
    if (r.notes.length < 64) {
      r.more = button(cells, "+", () => choose(r, r.notes.length), "more");
      r.more.title = "Add cell";
    }
  });
}
function position(beat) {
  return (
    String(1 + Math.floor(beat / 4)).padStart(2, "0") + "." + (1 + (beat % 4))
  );
}
function status() {
  $("play").disabled = loading || (!running && !!error);
  $("play").textContent = loading
    ? "Starting…"
    : running
      ? "■  Stop"
      : "▶  Play";
  $("launch").disabled = !running || !!error || loading;
  $("cueFirst").disabled = $("launch").disabled;
  $("example").textContent = running ? "View example" : "Hear example";
  $("cancel").hidden = !queued;
  $("status").textContent = !running
    ? "Stopped"
    : queued
      ? targetBeat == null
        ? "Queued · next beat"
        : "Queued · " + position(targetBeat)
      : live?.text === score
        ? "Playing"
        : "Private draft";
  $("record").textContent = recording ? "■ End take" : "● Record take";
  $("record").classList.toggle("bad", recording);
  cueStatus();
  songStatus();
}
function notify(text) {
  $("info").textContent = text;
}
function hintTargets() {
  const point = !freePlay && hintDepth === 2;
  for (const r of rows) {
    const note = r.notes[2];
    const glass = point && r.voice === "glass";
    note?.el.classList.toggle("hinted", glass && level === 1);
    note?.token?.classList.toggle("hinted", glass && level === 1);
    r.more?.classList.toggle("hinted", glass && level === 2);
    r.block
      .querySelector(".name")
      ?.classList.toggle("hinted", point && evolving());
  }
  $("cueFirst").classList.toggle("hinted", hintDepth === 3);
  $("takes").classList.toggle(
    "hinted",
    point && (level === 16 || level === 18),
  );
  $("record").classList.toggle(
    "hinted",
    !freePlay && level === 18 && hintDepth === 1,
  );
  $("launch").classList.toggle(
    "hinted",
    !freePlay && hintDepth === 3 && level <= 9,
  );
}
function showLesson() {
  document.querySelector(".lesson").hidden = freePlay;
  const stars = $("stars");
  stars.replaceChildren();
  for (let n = 0; n < missionCount; n++)
    if (progress & (1 << n)) {
      const lamp = append(stars, "img", "");
      lamp.src = "assets/lantern.svg";
      lamp.alt = "";
      lamp.style.left = 7 + ((n * 19) % 85) + "%";
      lamp.style.bottom = 22 + ((n * 37) % 57) + "%";
      lamp.style.animationDelay = -n * 1.7 + "s";
    }
  $("level").textContent =
    "MISSION " + String(level).padStart(2, "0") + " / " + missionCount;
  const title = mission(level, 0, 0);
  const done = !retrying && mission(level, 2, progress);
  document.querySelector(".medal").textContent = done ? "✓" : "✦";
  const hint = mission(level, 1, 0);
  const failed = !title || !hint;
  $("title").textContent = failed ? "Free play" : title;
  $("guide").textContent = failed
    ? "Missions paused. Check scripts/mission.lua, then reload."
    : done
      ? "✓ Complete · " + (mission(level, 6, 0) || hint)
      : hint;
  $("next").hidden = $("retry").hidden = $("mission").disabled = failed;
  $("example").hidden = failed || !mission(level, 7, 0);
  $("cueFirst").hidden = failed || (!evolving() && level !== 17) || !!done;
  if (done || freePlay) $("feedback").textContent = "";
  $("hint").hidden = failed || !!done;
  $("tip").hidden = failed || !!done || !hintDepth;
  $("hint").textContent = ["Hint", "Hint 2", "Hint 3", "Hide tip"][hintDepth];
  $("tip").textContent = $("tip").hidden
    ? ""
    : hintDepth + "/3 · " + mission(level, hintDepth + 2, 0);
  $("next").textContent = done ? "Next →" : "Skip →";
  hintTargets();
}
function practicing() {
  return !freePlay && (retrying || !(progress & (1 << (level - 1))));
}
function earn(mask) {
  const goal = 1 << (level - 1);
  if (!(mask & goal) || !practicing()) return;
  progress |= goal;
  retrying = false;
  hintDepth = 0;
  showLesson();
  save();
}
function chooseLesson(n, retry = false) {
  freePlay = !n;
  if (n) level = n;
  trainingSince = id;
  sessionId++;
  drill = 0;
  $("feedback").textContent = "";
  retrying = retry;
  hintDepth = 0;
  if (retry && level <= 9) edit(starter);
  if (retry && evolving()) {
    const phrase = mission(level, 8, 0);
    if (phrase && !read(phrase).error) edit(phrase);
  }
  showLesson();
  save();
}
$("cueFirst").onclick = () => launch(score, true);
$("example").onclick = () => {
  const text = mission(level, 7, 0);
  const data = read(text);
  modal(mission(level, 0, 0) + " · Example");
  const practice = mission(level, 8, 0);
  const arranged = level >= 16;
  if (arranged) {
    append(body, "p", mission(level, 10, 0));
    append(body, "pre", practice, "practiceExample");
  }
  append(body, "pre", text, "practiceExample");
  const issue = data.error || (arranged && read(practice).error);
  if (issue) {
    append(body, "p", issue, "bad");
    return;
  }
  const note = append(
    body,
    "p",
    canListen()
      ? "Private preview · your draft stays unchanged."
      : "Stop playback to listen privately.",
  );
  const hear = button(body, "Listen", () => {
    if (audition) return silence();
    hear.textContent = "Stop preview";
    listen(
      {
        text,
        rows: data.rows,
        offset: 0,
        previewBeats: level === 5 ? 13 : level === 15 ? 4 : 8,
        repeatBar: level === 15,
        phrases: arranged
          ? [
              [practice, 4],
              [text, level === 18 ? 2 : 4],
              ...(level === 18 ? [[practice, 4]] : []),
            ]
          : null,
      },
      (position, id) => {
        if (level !== 15) return;
        const message =
          (id === 1 ? "First bar" : "Same seed again") +
          " · beat " +
          (1 + Math.min(3, Math.floor(position))) +
          " of 4";
        if (note.textContent !== message) note.textContent = message;
      },
      (err) => {
        hear.textContent = "Listen";
        if (err) note.textContent = err;
        else if (level === 15)
          note.textContent = "The same seed repeats the same pitch choices.";
      },
    );
  });
  if (level === 16) {
    button(body, "Append practice pair", () => {
      silence();
      orderEdit([
        ...take,
        {
          text: practice,
          span: 4,
          offset: 0,
          part: " " + Order.fresh(take) + " for 4 beats * 2",
        },
      ]);
    }).disabled =
      recording || Order.expand(Order.materialize(take)).length > 2046;
  } else if (practice && !read(practice).error)
    button(body, "Use starter", () => {
      silence();
      chooseLesson(level, true);
      if (arranged) edit(practice);
      dialog.close();
    });
  hear.disabled = !canListen();
  if (!hear.disabled) hear.click();
};
$("hint").onclick = () => {
  hintDepth = (hintDepth + 1) % 4;
  showLesson();
};
$("retry").onclick = () => chooseLesson(level, true);
$("next").onclick = () => chooseLesson((level % missionCount) + 1);
$("hide").onclick = () => chooseLesson(0);
$("mission").onclick = () => {
  modal("Missions");
  for (let i = 1; i <= missionCount; i++)
    button(
      body,
      (progress & (1 << (i - 1)) ? "✓ " : "") + i + " · " + mission(i, 0, 0),
      () => {
        chooseLesson(i);
        dialog.close();
      },
    );
};

function snapshot(
  text,
  reset = false,
  offset = 0,
  span = 0,
  clip,
  entry = false,
) {
  const data = clip?.data ?? read(text);
  if (data.error) throw Error(data.error);
  const item = { id: ++id, text, reset, offset, span, entry, ...data };
  versions.set(id, item);
  return { id, reset, offset, span, entry, bytes: clip?.buffer ?? bytes(text) };
}
let moduleReady, audition;
async function warmAudio() {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: "interactive" });
    moduleReady = ctx.audioWorklet.addModule("player.js");
  }
  await Promise.all([ctx.resume(), moduleReady]);
}
async function audioNode(receipts = false) {
  await warmAudio();
  return new AudioWorkletNode(ctx, "musik", {
    numberOfInputs: 0,
    outputChannelCount: [2],
    processorOptions: { module: wasm, bank: bytes(bank), samples, receipts },
  });
}
function disconnect(player) {
  player.port.onmessage = player.onprocessorerror = null;
  player.disconnect();
  player.port.postMessage({ stop: true });
  player.port.close();
}
function silence(error) {
  if (!audition) return;
  const { player, done } = audition;
  audition = null;
  if (player) disconnect(player);
  done(error);
}
function canListen() {
  return !running && !loading && !recording;
}
async function listen(info, position, done) {
  if (!canListen()) return done("Stop playback to listen.");
  silence();
  const request = (audition = { done });
  try {
    const player = await audioNode();
    if (request !== audition || !dialog.open || !canListen()) {
      disconnect(player);
      return;
    }
    request.player = player;
    player.onprocessorerror = () => {
      if (request === audition) silence("Preview stopped. Try again.");
    };
    player.port.onmessage = ({ data }) => {
      if (request !== audition) return;
      if (data.ended) silence();
      else position(data.local + data.fraction, data.id, data.slots);
    };
    // A separate worklet owns this short audition. No transport IDs,
    // take receipts, mission events or Stage messages are generated.
    const span =
      info.previewBeats ??
      Math.min(
        8,
        Math.max(
          4,
          ...info.rows.map((r) => Math.ceil(r.notes.length / r.division)),
        ),
      );
    const clip = {
      id: 1,
      bytes: bytes(info.text),
      reset: true,
      offset: info.offset,
      span,
    };
    player.port.postMessage({
      timeline: info.phrases
        ? info.phrases.map(([text, span], i) => ({
            ...clip,
            id: i + 1,
            bytes: bytes(text),
            span,
          }))
        : info.repeatBar
          ? [clip, { ...clip, id: 2 }]
          : [clip],
    });
    player.connect(ctx.destination);
  } catch {
    if (request === audition) {
      ctx = null;
      silence("Preview unavailable. Check the audio device and retry.");
    }
  }
}
dialog.oncancel = () => silence();
dialog.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  // Dismissing the library must never cancel a queued live launch.
  e.preventDefault();
  e.stopPropagation();
  $("dismiss").click();
});
dialog.onclose = () => {
  if (!dialog.open) silence();
};

function playPlan(sequence, session) {
  // A replay can revisit the same section thousands of times. Share its
  // parsed rows and encoded bytes while keeping receipts and ids per pass.
  const scores = new Map();
  const timeline = sequence.map((t, i) => {
    if (!session && !scores.has(t.text))
      scores.set(t.text, { data: read(t.text), buffer: bytes(t.text) });
    const prev = sequence[i - 1];
    const entry =
      (!!session && i === 0) ||
      (t.part ? Order.term(t.part).entry : t.entry === true);
    const continued = prev && t.offset === prev.offset + prev.span;
    const d = snapshot(
      t.text,
      !continued,
      t.offset,
      t.span,
      session ? t : scores.get(t.text),
      entry,
    );
    const item = versions.get(d.id);
    item.session = session;
    item.planStart = d.id - i;
    item.index = i;
    item.replay = !session;
    return d;
  });
  if (!session && practicing()) {
    if (level === 16) {
      const pass = Order.exception(sequence, pastOrders);
      if (pass) {
        const item = versions.get(timeline[pass.index].id);
        const prior = new Set(read(pass.text).rows.map((r) => r.at));
        item.placements = item.rows.reduce(
          (mask, r, i) =>
            r.at >= item.offset &&
            r.at < item.offset + item.span &&
            !prior.has(r.at)
              ? mask | (1 << i)
              : mask,
          0,
        );
      }
    }
    if (level === 18)
      versions.get(timeline.at(-1).id).trimmed = Order.trimmed(
        sequence,
        original,
      );
  }
  return { timeline, hold: !!session };
}
async function start(sequence, session) {
  if (loading) return;
  silence();
  loading = true;
  status();
  try {
    versions.clear();
    node = await audioNode(true);
    node.onprocessorerror = () => {
      stop(true);
      $("message").textContent = "Audio stopped. Press Play to retry.";
    };
    node.port.onmessage = receive;
    node.connect(ctx.destination);
    node.port.postMessage(
      sequence ? playPlan(sequence, session) : snapshot(score, true),
    );
    replay = !!sequence && !session;
    running = true;
  } catch (e) {
    stop();
    $("message").textContent = "Audio unavailable · " + e.message;
    ctx = null;
  }
  loading = false;
  status();
}
function stop(interrupted = false) {
  if (recording) endTake(interrupted);
  running = false;
  drill = 0;
  $("feedback").textContent = "";
  replay = false;
  queued = live = meter = lastSong = null;
  stagePos = 0;
  $("phase").textContent = "";
  if (node) {
    disconnect(node);
    node = null;
  }
  versions.clear();
  status();
  sendStage();
}
function launch(text = score, reset = false) {
  if (!running || loading || read(text).error) return;
  const d = snapshot(text, reset);
  versions.get(d.id).performed = true;
  if (!freePlay && evolving()) {
    d.goal = level;
    d.sessionId = sessionId;
  }
  queue(d, d.id);
}
function queue(data, first) {
  targetBeat = null;
  queued = first;
  node.port.postMessage(data);
  status();
}
function recordBlock() {
  if (!live || !meter) return;
  const last = take.at(-1);
  if (last) {
    last.span = meter.beat - last.beat;
    last.endFrame = meter.firstFrame;
    if (last.span <= 0) take.pop();
  }
  if (take.length >= 2048) {
    endTake(true);
    notify("Maximum take length · review the captured portion");
    return;
  }
  take.push({
    text: live.text,
    ...(live.entry ? { entry: true } : {}),
    ...(last && !live.reset ? { revision: true } : {}),
    beat: meter.beat,
    firstFrame: meter.firstFrame,
    endFrame: meter.nextFrame,
    sampleRate: meter.sampleRate,
    offset: meter.local,
    span: 1,
  });
  save();
}
// Track only beats acknowledged by the worklet. Long loops need a checkpoint
// too, even if no other section is launched before the tab closes.
function recordBeat() {
  const last = take.at(-1);
  if (!last) return;
  if (last.span === 100000) {
    endTake(true);
    notify("Maximum clip length · review the captured portion");
    return;
  }
  last.span = meter.beat - last.beat + 1;
  last.endFrame = meter.nextFrame;
  if (last.span % 4 === 0) save();
}
function interruptCapture() {
  if (!recording) return;
  endTake(true);
  notify("Recording stopped · missing beat reports. Review the saved portion.");
}
function endTake(interrupted = false) {
  recording = false;
  // Commit a replacement before clearing the previous timeline or its undo
  // history. A quota error at Stop still leaves both exports available.
  let committed = false;
  if (!interrupted && take.length) {
    const prior = original;
    original = true;
    committed = save();
    if (!committed) original = prior;
  }
  if (!committed && take.length) {
    recovered = take;
    take = previousTake;
    recoveryNotice();
    notify(
      interrupted
        ? "Recording interrupted · review the take"
        : "Take in memory · export or retry save",
    );
  } else if (!take.length) {
    take = previousTake;
    notify("No beats captured · timeline unchanged");
  } else {
    pastOrders = futureOrders = [];
    if (take.length > 1) earn(512);
    notify(
      "Take complete · " +
        take.length +
        (take.length === 1 ? " section" : " sections"),
    );
  }
  previousTake = null;
  if (!committed) save();
  status();
}

function receive({ data: d }) {
  if (!running) return;
  if (d.overflow) {
    interruptCapture();
    node.port.postMessage({ resumeReports: true });
    return;
  }
  if (d.receipt) node.port.postMessage({ ack: true });
  if (!versions.has(d.id)) return;
  if (d.target != null) {
    if (queued === d.id) {
      targetBeat = d.target;
      status();
    }
    return;
  }
  if (d.cancelled || d.superseded) {
    if (d.cancelled && d.id > trainingSince) earn(8);
    const plan = versions.get(d.id).planStart;
    if (plan)
      for (const [key, v] of versions)
        if (v.planStart === plan) versions.delete(key);
    versions.delete(d.id);
    return;
  }
  if (d.ended) {
    if (replay && d.id > trainingSince) {
      earn(2048);
      if (versions.get(d.id).trimmed) earn(1 << 17);
    }
    const missed =
      replay &&
      d.id > trainingSince &&
      (level === 16 || level === 18) &&
      practicing();
    stop();
    if (missed) $("feedback").textContent = mission(level, 9, 7);
    return;
  }
  const newBeat = meter?.beat !== d.beat;
  const change = d.id !== live?.id;
  if (recording && (newBeat || change)) {
    const last = take.at(-1);
    if (
      last &&
      (d.beat !== last.beat + last.span ||
        d.firstFrame !== last.endFrame ||
        d.sampleRate !== last.sampleRate)
    )
      interruptCapture();
  }
  meter = d;
  if (change) {
    const previous = live;
    live = versions.get(d.id);
    $("feedback").textContent = "";
    replay = !!live.replay;
    if (live.session) lastSong = live.session.song;
    live.raised =
      retrying ||
      previous?.rows.some(
        (r) => r.voice === "glass" && r.notes[2]?.pitch === 74,
      );
    for (const key of versions.keys()) if (key < live.id) versions.delete(key);
    if (queued && queued <= live.id) {
      if (live.performed && live.id > trainingSince && score !== live.text)
        earn(4);
      queued = null;
    }
    if (recording) recordBlock();
    live.loops = live.rows.filter((r) => r.at < 0).slice(0, 2);
    lengths = [0, 1].map((i) => {
      const r = live.loops[i];
      return r ? r.notes.length / r.division : i ? 3 : 4;
    });
    // Only follow the performing section while the editor is untouched.
    // A private edit made between Launch and the beat always wins.
    if (live.session && score === live.session.follow) {
      live.session.follow = live.text;
      edit(live.text);
    } else status();
  }
  if (recording && !change && newBeat) recordBeat();
  if (live.performed && live.id > trainingSince) {
    earn(live.raised ? d.evidence : d.evidence & ~1);
    if (evolving() && d.drill && practicing()) {
      if (d.drill === 6) earn(1 << (level - 1));
      else if (
        d.drill !== drill ||
        change ||
        (level === 15 && d.drill === 1 && newBeat)
      ) {
        $("feedback").textContent =
          d.drill === 1
            ? level === 15
              ? "Listening · beat " + (d.local + 1) + " of 4"
              : level === 14
                ? "Listening for a moved note…"
                : "Listening for a full sweep…"
            : mission(level, 9, d.drill);
      }
      drill = d.drill;
    }
  }
  if (live.id > trainingSince && practicing()) {
    if (level === 16 && live.replay && live.placements & d.attacks)
      earn(1 << 15);
    else if (level === 17 && change && live.performed) {
      const count = (mask) => mask.toString(2).split("1").length - 1;
      if (
        live.reset &&
        d.outgoing &&
        d.local === 0 &&
        count(d.attacks) > count(d.outgoing)
      )
        earn(1 << 16);
      else $("feedback").textContent = mission(level, 9, 7);
    } else if (level === 18 && change && live.trimmed)
      $("feedback").textContent = "Let the final clip finish…";
  }
  if (recording && (newBeat || change))
    notify(
      "Recording · beat " +
        (d.beat + 1) +
        " · " +
        (2048 - take.length) +
        " clips left",
    );
  sendStage();
}
$("play").onclick = () => (running ? stop() : start());
$("launch").onclick = () => launch();
$("cancel").onclick = () => {
  if (queued) {
    node.port.postMessage({ cancel: queued });
    queued = null;
    status();
  }
};
$("record").onclick = () => {
  if (recovered) return reviewTake();
  if (loading) return;
  if (recording) {
    endTake();
    if (recovered) reviewTake();
    else timeline();
    return;
  }
  if (replay || versions.get(queued)?.replay || (!running && error)) {
    notify("Stop replay or repair the score first");
    return;
  }
  const begin = () => {
    dialog.close();
    previousTake = take;
    take = [];
    recording = true;
    if (!running) start();
    else recordBlock();
    status();
  };
  if (take.length || original) {
    modal("New take");
    append(
      body,
      "p",
      "Your previous timeline stays available during recording. Use Project → Export previous timeline before finishing the new take to keep both.",
    );
    button(body, "Replace take", begin);
  } else if (running || !error) begin();
};
let pastOrders = [],
  futureOrders = [];
function orderEdit(
  next,
  recordingSource = original === true ? take : original,
) {
  const revised = Order.materialize(next);
  Order.expand(revised);
  pastOrders.push({ take, original });
  original = recordingSource;
  if (pastOrders.length > 50) pastOrders.shift();
  futureOrders = [];
  take = revised;
  save();
  timeline();
}
function restoreOrder(from, to) {
  to.push({ take, original });
  ({ take, original } = from.pop());
  save();
  timeline();
}
// Work in integer cells. A clip can start partway through an existing loop.
function patternFit(parent, tracks, clip, firstBeat, passes) {
  const details = append(parent, "details", "", "fit");
  const summary = append(details, "summary", "Pattern fit");
  let outside = 0;
  tracks.forEach((r, i) => {
    const n = r.notes.length,
      cells = clip.span * r.division;
    const item = append(details, "div", "", "fit-row");
    const desc = append(item, "div", "");
    append(desc, "b", r.voice);
    const strip = append(item, "div", "", "fit-strip");
    item.style.setProperty("--c", colors[i % colors.length]);
    if (r.at < 0) {
      const phase = (clip.offset * r.division) % n;
      const head = phase ? Math.min(cells, n - phase) : 0;
      const loops = Math.floor((cells - head) / n);
      const tail = (cells - head) % n;
      const terms = [];
      if (head) terms.push(head + " cells from " + (phase + 1));
      if (loops) terms.push(loops + (loops === 1 ? " cycle" : " cycles"));
      if (tail) terms.push(tail + (tail === 1 ? " cell" : " cells"));
      append(desc, "span", terms.join(" + "));
      if (head) append(strip, "i", "", "crop").style.flexGrow = head;
      if (loops) {
        const mid = append(strip, "i", "", "cycles");
        mid.style.flexGrow = loops * n;
        mid.style.backgroundSize = 100 / loops + "% 100%";
      }
      if (tail) append(strip, "i", "", "crop").style.flexGrow = tail;
    } else {
      const delta = r.at - clip.offset;
      const begin = delta * r.division;
      const left = Math.max(0, begin),
        right = Math.min(cells, begin + n);
      if (right <= left) {
        outside++;
        append(desc, "span", "Outside clip · silent", "bad");
        return;
      }
      const at = firstBeat + delta;
      const places = Array.from({ length: Math.min(4, passes) }, (_, j) =>
        barBeat(at + j * clip.span),
      );
      const caption =
        begin < 0
          ? "Starts before clip"
          : "Song " + places.join(", ") + (passes > 4 ? " …" : "");
      append(desc, "span", caption + (right - left < n ? " · cropped" : ""));
      const once = append(strip, "i", "", right - left < n ? "crop" : "");
      once.style.marginLeft = (100 * left) / cells + "%";
      once.style.width = (100 * (right - left)) / cells + "%";
    }
  });
  if (outside) summary.textContent += " · " + outside + " outside clip";
  return details;
}

// Allow intentional crops in recorded takes. New blocks get enough whole
// bars to include each one-time phrase, up to the song duration limit.
function initialSpan(rows) {
  let end = 4;
  for (const r of rows)
    if (r.at >= 0) end = Math.max(end, r.at + r.notes.length / r.division);
  return Math.min(100000, 4 * Math.ceil(end / 4));
}
// A pointer drag only previews its destination. On release, commit a
// single order edit, just as for one press of an arrow key.
function timelineHandle(handle, band, i, start, max, unit, commit) {
  const block = band.children[i];
  const move = unit === "position";
  const hint = band.nextElementSibling.querySelector(".orderHint");
  const help = hint.textContent;
  let gesture, suppressClick;
  const tap = handle.onclick;
  handle.onclick = (event) => {
    if (!event.detail || !suppressClick) tap();
  };
  const clamp = (n) => Math.max(1, Math.min(max, n));
  function apply(value) {
    if (
      value === start ||
      !handle.isConnected ||
      handle.closest("fieldset").disabled
    )
      return;
    const target = move ? value - 1 : i;
    commit(value);
    const next = body
      .querySelectorAll(".band .orderBlock")
      [target].querySelector("." + handle.className);
    next.focus({ preventScroll: true });
    next.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }
  handle.onkeydown = (e) => {
    if (gesture && e.key === "Escape") {
      e.stopPropagation();
      e.preventDefault();
      cancel();
      return;
    }
    if (gesture || e.altKey || e.ctrlKey || e.metaKey) return;
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    apply(clamp(start + (e.key === "ArrowLeft" ? -1 : 1)));
  };
  handle.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary || handle.closest("fieldset").disabled)
      return;
    suppressClick = false;
    handle.focus({ preventScroll: true });
    handle.setPointerCapture(e.pointerId);
    gesture = { id: e.pointerId, x: e.clientX, value: start };
  };
  handle.onpointermove = (e) => {
    if (gesture?.id !== e.pointerId) return;
    const dx = e.clientX - gesture.x;
    if (Math.abs(dx) < 6 && !suppressClick) return;
    suppressClick = true;
    block.classList.add("dragging");
    if (move) {
      const blocks = Array.from(band.children);
      const rect = band.getBoundingClientRect();
      if (e.clientX < rect.left + 18) band.scrollLeft -= 16;
      if (e.clientX > rect.right - 18) band.scrollLeft += 16;
      const to = blocks.findIndex(
        (el) => el.getBoundingClientRect().right >= e.clientX,
      );
      gesture.value = to < 0 ? max : to + 1;
      band.querySelector(".destination")?.classList.remove("destination");
      blocks[gesture.value - 1].classList.add("destination");
    } else {
      gesture.value = clamp(start + Math.round(dx / 12));
    }
    if (!move)
      handle.textContent =
        unit === "beats" ? gesture.value + " beats" : "× " + gesture.value;
    hint.textContent =
      (move ? "Move to " : "Set ") + unit + " · " + gesture.value;
  };
  function cancel() {
    if (!gesture) return;
    const { id } = gesture;
    gesture = null;
    block.classList.remove("dragging");
    band.querySelector(".destination")?.classList.remove("destination");
    hint.textContent = help;
    if (!move)
      handle.textContent = unit === "beats" ? start + " beats" : "× " + start;
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
  }
  handle.onpointerup = (e) => {
    if (gesture?.id !== e.pointerId) return;
    const value = gesture.value;
    cancel();
    apply(value);
  };
  handle.onpointercancel = handle.onlostpointercapture = cancel;
}

function timeline() {
  if (!recording) take = Order.materialize(take);
  const sequence = recording ? [] : Order.expand(take);
  const beats = take.reduce(
    (n, x) => n + x.span * (x.part ? Order.term(x.part).count : 1),
    0,
  );
  modal("Timeline · " + beats + " beats");
  const coach = level >= 16 && practicing() && mission(level, 11, 0);
  append(
    body,
    "p",
    coach ||
      "Save a draft to cue it live. Launch restarts the phrase on the next beat. Record captures only what you play.",
  );
  button(body, "＋ Save section", () => {
    sections.push(score);
    cues();
    save();
    timeline();
  }).disabled = !!error;
  button(body, recording ? "End take" : "Record", () => {
    dialog.close();
    $("record").click();
  });
  sections.forEach((s, i) => {
    const box = append(body, "div", "");
    button(box, "Section " + (i + 1), () => {
      edit(s);
      dialog.close();
    });
    button(box, "Launch", () => cue(i));
    const span = initialSpan(read(s).rows);
    button(box, "+ " + span + " beats", () =>
      orderEdit([...take, { text: s, offset: 0, span }]),
    ).disabled = recording || sequence.length >= 2048;
    button(box, "×", () => {
      sections.splice(i, 1);
      cues();
      save();
      timeline();
    }).setAttribute("aria-label", "Remove section " + (i + 1));
  });
  if (recording) return;
  if (pastOrders.length || futureOrders.length) {
    button(body, "Undo order", () =>
      restoreOrder(pastOrders, futureOrders),
    ).disabled = !pastOrders.length;
    button(body, "Redo order", () =>
      restoreOrder(futureOrders, pastOrders),
    ).disabled = !futureOrders.length;
  }
  if (original) {
    const clips = original === true ? take : Order.materialize(original);
    const log = append(body, "details", "", "played");
    const length = clips.at(-1).beat + clips.at(-1).span - clips[0].beat;
    append(log, "summary", "As played · " + length + " beats");
    const list = append(log, "div", "", "receipts");
    log.ontoggle = () => {
      if (!log.open || list.childElementCount) return;
      for (const [i, t] of clips.entries()) {
        const data = read(t.text);
        const seed = scoreSeed(t.text, data)[2] || 1;
        const start = t.beat + 1;
        const action = t.entry
          ? "Song"
          : !i
            ? "Start"
            : t.revision
              ? "Revision"
              : "Section";
        const receipt = append(list, "details", "");
        append(
          receipt,
          "summary",
          start +
            "–" +
            (t.beat + t.span) +
            " · " +
            action +
            " · " +
            Order.term(t.part).name +
            " from " +
            (t.offset + 1) +
            " · " +
            data.tempo +
            " BPM · seed " +
            seed,
        );
        if (t.firstFrame !== undefined)
          append(
            receipt,
            "small",
            "Frame " +
              t.firstFrame +
              " · " +
              (t.endFrame - t.firstFrame) +
              " frames at " +
              t.sampleRate +
              " Hz",
          );
        append(receipt, "pre", t.text);
      }
    };
    button(log, "Restore original", () => orderEdit(clips, true)).disabled =
      original === true;
    button(log, "Export original", () =>
      exportFile(
        JSON.stringify({ ...project(clips), original: true }, null, 2),
        "original.musik.json",
      ),
    );
  }
  if (!take.length) return;
  append(body, "h3", "Captured arrangement");
  const line = append(body, "textarea", "", "song");
  line.value = Order.code(take);
  line.setAttribute("aria-label", "Song order");
  line.spellcheck = false;
  line.autocapitalize = "off";
  const warning = append(body, "div", "", "bad");
  warning.setAttribute("role", "status");
  const apply = button(body, "Apply order", () => {
    try {
      orderEdit(Order.parse(line.value, take));
    } catch (e) {
      warning.textContent = e.message;
    }
  });
  apply.disabled = true;
  const revert = button(body, "Revert", () => timeline());
  revert.disabled = true;
  const controls = append(body, "fieldset", "", "arrange");
  const otherEdits = [...body.querySelectorAll("button:enabled")].filter(
    (b) => b !== apply && b !== revert && b.textContent !== "Export original",
  );
  line.oninput = () => {
    const dirty = line.value !== Order.code(take);
    controls.disabled = dirty;
    for (const action of otherEdits) action.disabled = dirty;
    apply.disabled = revert.disabled = !dirty;
    warning.textContent = dirty
      ? "Apply or revert before replaying. Closing discards this order edit."
      : "";
  };
  button(controls, "▶ Replay", () => {
    const seq = sequence;
    stop();
    dialog.close();
    start(seq);
  });
  if (running)
    button(
      controls,
      "Launch timeline",
      () => {
        if (!running || loading || recording) return;
        const plan = playPlan(sequence);
        queue(plan, plan.timeline[0].id);
        dialog.close();
      },
      "launchOrder",
    ).title = "Play this order once from the next beat";
  const scores = new Map(take.map((t) => [t.text, null]));
  for (const key of scores.keys()) scores.set(key, read(key));
  const time = sequence.reduce(
    (sum, t) => sum + (60 * t.span) / scores.get(t.text).tempo,
    0,
  );
  append(
    controls,
    "small",
    "  " + beats / 4 + " bars · " + Number(time.toFixed(2)) + " s",
  );
  const band = append(controls, "div", "", "band");
  const navigation = append(controls, "div", "", "orderNav");
  function scroll(direction, label) {
    button(navigation, direction < 0 ? "◀" : "▶", () =>
      band.scrollBy({ left: direction * band.clientWidth * 0.8 }),
    ).setAttribute("aria-label", label);
  }
  scroll(-1, "Scroll to earlier blocks");
  append(
    navigation,
    "small",
    "Drag a name to move it. Drag beats or passes to adjust. Use ← → on any handle.",
    "orderHint",
  ).setAttribute("role", "status");
  scroll(1, "Scroll to later blocks");
  const numClips = sequence.length;
  const names = new Map();
  for (const t of take) {
    const name = Order.term(t.part).name;
    const info = names.get(name) ?? {
      color: colors[names.size % colors.length],
      uses: 0,
    };
    info.uses++;
    names.set(name, info);
  }
  let beat = 1;
  take.forEach((t, i) => {
    const { count, name, entry } = Order.term(t.part);
    const x = scores.get(t.text);
    const box = append(controls, "div", "", "clip");
    const { color, uses } = names.get(name);
    box.style.setProperty("--clip", color);
    const label =
      (entry ? "!" : "") +
      name +
      " · " +
      t.span +
      " beats" +
      (count > 1 ? " × " + count : "");
    const block = append(band, "div", "", "orderBlock");
    block.style.setProperty("--clip", color);
    block.style.flexGrow = t.span * count;
    const segment = button(
      block,
      (entry ? "!" : "") + name,
      () => {
        box.scrollIntoView({ block: "center" });
        box.querySelector("button").focus();
      },
      "segment",
    );
    segment.setAttribute("aria-label", "Move block " + (i + 1) + " · " + label);
    segment.dataset.beat = beat;
    const move = (position) => orderEdit(Order.move(take, i, position - 1));
    timelineHandle(segment, band, i, i + 1, take.length, "position", move);
    segment.title = "Beat " + beat + " · " + label;
    append(
      box,
      "small",
      "BEAT " +
        beat +
        "  /  " +
        name +
        "  ·  " +
        x.tempo +
        " BPM" +
        (t.offset ? "  ·  FROM " + (t.offset + 1) : ""),
    );
    const firstBeat = beat - 1;
    beat += t.span * count;
    const open = button(box, x.rows.map((r) => r.voice).join(" + "), () => {
      edit(t.text);
      dialog.close();
    });
    open.title = "Open phrase as private draft";
    const fit = patternFit(box, x.rows, t, firstBeat, count);
    const trim = append(fit, "div", "", "trim");
    function field(label, limit, value) {
      const input = append(append(trim, "label", label), "input", "");
      input.type = "number";
      input.required = true;
      input.min = 1;
      input.max = limit;
      input.value = value;
      return input;
    }
    const start = field("Start beat", 10000001, t.offset + 1);
    const passes = field(
      "Passes",
      Math.min(256, 2048 - numClips + count),
      count,
    );
    button(trim, "Set timing", () => {
      if (!start.reportValidity() || !passes.reportValidity()) return;
      const changed = Order.seek(t, +start.value - 1);
      replace(
        +passes.value === count
          ? changed
          : Order.repeat(changed, +passes.value),
      );
      body.querySelectorAll(".fit")[i].open = true;
    });
    const editRow = append(box, "div", "");
    const size = append(editRow, "input", "");
    size.type = "number";
    size.min = 1;
    size.max = 100000;
    size.style.width = "82px";
    size.value = t.span;
    size.setAttribute("aria-label", "Duration in beats");
    const replace = (...items) =>
      orderEdit([...take.slice(0, i), ...items, ...take.slice(i + 1)]);
    size.required = true;
    size.onchange = () => {
      if (size.reportValidity() && +size.value !== t.span)
        replace(Order.resize(t, +size.value));
    };
    for (const [unit, field, value, limit, action] of [
      ["beats", size, t.span, 100000, Order.resize],
      ["passes", passes, count, +passes.max, Order.repeat],
    ]) {
      const adjust = button(
        block,
        unit === "beats" ? value + " beats" : "× " + value,
        () => {
          if (field === passes) fit.open = true;
          field.focus();
          field.select();
        },
        "adjust" + unit,
      );
      adjust.setAttribute(
        "aria-label",
        "Adjust " + unit + " of block " + (i + 1) + " · " + value,
      );
      adjust.title = "Drag or press ← → to change " + unit + ". Tap to type.";
      timelineHandle(adjust, band, i, value, limit, unit, (n) =>
        replace(action(t, n)),
      );
    }
    append(editRow, "span", " beats ");
    button(editRow, "Song start", () =>
      replace(Order.boundary(t)),
    ).setAttribute("aria-pressed", String(entry));
    button(editRow, "Repeat", () =>
      replace(Order.repeat(t, count + 1)),
    ).disabled = count >= 256 || numClips >= 2048;
    const maxCut =
      count > 1 ? count - 1 : Math.min(t.span - 1, 10000000 - t.offset);
    if (maxCut >= 1 && (count > 1 || numClips < 2048)) {
      const split = append(box, "div", "", "splitPoint");
      const label = append(
        split,
        "label",
        count > 1 ? "After pass" : "After beat",
      );
      const cut = append(label, "input", "");
      cut.type = "number";
      cut.min = 1;
      cut.max = maxCut;
      cut.required = true;
      cut.value = count > 1 ? maxCut : Math.min(maxCut, Math.floor(t.span / 2));
      button(split, "Split", () => {
        if (cut.reportValidity()) replace(...Order.split(t, +cut.value));
      });
    }
    if (i) button(editRow, "↑", () => move(i)).title = "Move earlier";
    if (i + 1 < take.length)
      button(editRow, "↓", () => move(i + 2)).title = "Move later";
    const links = append(box, "details", "", "sectionLinks");
    append(
      links,
      "summary",
      "Section · " + name + (uses > 1 || count > 1 ? " · linked" : ""),
    );
    const group = append(links, "div", "", "trim");
    const id = append(append(group, "label", "Section name"), "input", "");
    id.type = "text";
    id.value = name;
    id.maxLength = 32;
    id.autocapitalize = "off";
    const rename = button(group, "Rename section", () => {
      orderEdit(
        take.map((c) =>
          Order.term(c.part).name === name
            ? Order.detach(c, id.value, c.text)
            : c,
        ),
      );
    });
    const issue = append(links, "span", "", "bad");
    id.oninput = () => {
      issue.textContent = !/^[a-z][a-z0-9_]{0,31}$/.test(id.value)
        ? "Use a lowercase name, e.g. dusk."
        : names.has(id.value) && id.value !== name
          ? "Section name already in use."
          : "";
      rename.disabled = !!issue.textContent || id.value === name;
    };
    id.oninput();
    if (count > 1 || uses > 1) {
      const unique = append(links, "div", "", "trim");
      const pass = append(
        append(unique, "label", "Pass to detach"),
        "input",
        "",
      );
      pass.type = "number";
      pass.min = 1;
      pass.max = count;
      pass.required = true;
      pass.value = count;
      button(unique, "Make unique", () => {
        if (!pass.reportValidity()) return;
        replace(...Order.unique(t, +pass.value, Order.fresh(take)));
      });
      append(
        links,
        "p",
        "Make one pass independent, keeping its timing and sound. Open its phrase to edit, then choose Use draft on the new clip.",
      );
    }
    button(editRow, "Use draft", () =>
      replace(
        uses > 1
          ? Order.detach(t, Order.fresh(take), score)
          : { ...t, text: score },
      ),
    ).disabled = !!error;
    if (uses > 1) {
      button(editRow, "Update all " + name, () =>
        orderEdit(
          take.map((c) =>
            Order.term(c.part).name === name ? { ...c, text: score } : c,
          ),
        ),
      ).disabled = !!error;
    }
    button(editRow, "×", () => replace()).setAttribute(
      "aria-label",
      "Remove clip " + (i + 1),
    );
  });
  if (band.scrollWidth <= band.clientWidth) navigation.classList.add("fits");
  append(
    controls,
    "p",
    "Repeat links another pass. Open Section to rename it or make one pass unique. Split after a pass or beat. The second half keeps its place in the phrase. Use draft changes every pass of this block. A start of 1 is the first beat of the phrase. Song start (!) fades the previous song and seeks to the chosen start.",
  );
}

$("takes").onclick = timeline;
let lagoon;
async function loadLagoon() {
  if (lagoon) return lagoon;
  const pack = JSON.parse(await asset("assets/lagoon.json"));
  if (
    pack?.version !== 1 ||
    pack.name !== "Lagoon" ||
    !Array.isArray(pack.entries) ||
    !SetList.valid(pack.songs) ||
    !pack.songs.length ||
    pack.songs.some((song) => song.clips.length < 2)
  )
    throw Error("Check the Lagoon pack");
  lagoon = pack;
  return pack;
}
async function catalogue(target) {
  if (!parse) return;
  modal(target == null ? "Sound library" : "Choose a voice");
  const root = append(body, "div", "Loading sounds…", "library");
  const changeVoice = target != null;
  const row = rows[target];
  function prepare(entry, shift) {
    const header = error
      ? "tempo 80"
      : score
          .slice(0, rows[0].start)
          .match(/^[ \t]*tempo[^\r\n#]*/m)[0]
          .trim();
    let text = changeVoice
      ? header +
        "\n" +
        entry.name +
        (row.pattern
          ? score.slice(row.name + row.voice.length, row.close + 1) +
            modifiers(row)
          : score.slice(row.name + row.voice.length, row.end))
      : entry.type === "Scene"
        ? entry.text
        : header + "\n" + entry.text;
    let data = read(text, true);
    if (data.error) return data;
    if (shift) {
      for (const r of [...data.rows].reverse()) {
        if (!r.notes.some((n) => n.tones)) continue;
        const end = r.close + 1;
        const tail = modifiers(
          { ...r, transpose: r.transpose + shift },
          r,
          text.slice(end, r.end),
        );
        text = text.slice(0, end) + tail + text.slice(r.end);
      }
      data = read(text, true);
      if (data.error) return data;
    }
    const added = text.slice(data.rows[0].start).replace(/\r?\n/g, newline());
    const layer = (score.endsWith("\n") ? "" : newline()) + added;
    const mixedText = changeVoice
      ? score.slice(0, row.name) +
        entry.name +
        score.slice(row.name + row.voice.length)
      : score + layer;
    const mix = read(mixedText);
    const offset = changeVoice ? Math.max(0, row.at) : 0;
    const layerError = error
      ? "Repair the source before layering."
      : !changeVoice && rows.length + data.rows.length > 12
        ? "Remove a layer first. The limit is 12."
        : mix.error;
    const previewBeats = Math.min(
      16,
      Math.max(
        4,
        ...data.rows.map((r) => {
          const passes = Number(r.motion.match(/every\s+(\d+)/)?.[1] ?? 1);
          return Math.ceil((r.notes.length * passes) / r.division);
        }),
      ),
    );
    return {
      ...data,
      previewBeats,
      text,
      layer,
      layerError,
      offset,
      mix: {
        ...mix,
        text: mixedText,
        offset,
        previewBeats,
        previewRow: changeVoice ? target : rows.length,
      },
    };
  }
  function close() {
    silence();
    dialog.close();
  }
  function apply(entry, info, layer) {
    silence();
    if (changeVoice) {
      const end = row.name + row.voice.length;
      patch(row.name, end, entry.name);
    } else if (layer) {
      patch(score.length, score.length, info.layer);
    } else {
      edit(info.text);
      close();
    }
  }
  try {
    if (!library) {
      const [pack, entries, extra] = await Promise.all([
        asset("assets/collections.json").then(JSON.parse),
        asset("assets/library.json")
          .then(JSON.parse)
          .catch(() => null),
        loadLagoon().catch(() => null),
      ]);
      if (!root.isConnected || !dialog.open) return;
      const items = Library.index(pack, voices, entries ?? [], read);
      if (!entries) {
        append(
          body,
          "p",
          "Library unavailable · voices only. Reopen to retry.",
        );
        return open(items, pack.credit);
      }
      try {
        if (
          extra?.credit !== pack.credit ||
          extra.minorTonic !== pack.minorTonic
        )
          throw Error();
        const available = Library.lagoonEntries(extra).filter(([, , text]) =>
          text
            .split("\n")
            .every(
              (row) =>
                row.startsWith("tempo ") || voices.includes(row.split(" ")[0]),
            ),
        );
        items.push(...Library.index(pack, [], available, read));
        if (available.length < extra.entries.length + extra.songs.length)
          append(
            body,
            "p",
            "Some Lagoon instruments are missing. Reload to retry.",
          );
        library = { items, credit: pack.credit };
      } catch {
        lagoon = null;
        append(body, "p", "Lagoon unavailable · reopen to retry.");
        return open(items, pack.credit);
      }
    }
    open(library.items, library.credit);
  } catch (e) {
    root.textContent = "Library unavailable · " + e.message;
  }
  function open(items, credit) {
    if (!root.isConnected || !dialog.open) return;
    root.replaceChildren();
    Library.browse({
      root,
      items: changeVoice ? items.filter((x) => x.type === "Voice") : items,
      credit,
      append,
      button,
      changeVoice,
      prepare,
      apply,
      canListen,
      listen,
      silence,
      slotAt,
      close,
    });
  }
}
$("library").onclick = $("add").onclick = () => catalogue();
$("studio").onclick = () => source.focus();
$("dismiss").onclick = () => {
  silence();
  dialog.close();
};
const plans = new WeakMap();
function preflight(song) {
  if (!plans.has(song)) plans.set(song, SetList.prepare(song, read, voices));
  return plans.get(song);
}
function nextSong() {
  const index = setlist.indexOf(lastSong);
  for (let step = 1; step <= setlist.length; step++) {
    const song = setlist[(index + step) % setlist.length];
    if (!preflight(song).error) return song;
  }
}
function songStatus() {
  if (!setlist.length) return;
  const pending = versions.get(queued)?.session?.song;
  const active = live?.session?.song;
  const next = nextSong();
  $("nextSong").disabled = loading || !next;
  $("nextSong").title = next
    ? "Launch " + next.title + " (Alt + N)"
    : "Check the set list";
  $("editLive").hidden = !active || live.text === score;
  const count = active && preflight(active).timeline.length;
  $("nowSong").textContent = pending
    ? "Queued · " + pending.title
    : active
      ? active.title +
        "   /   " +
        (live.index + 1) +
        " of " +
        count +
        (live.index + 1 === count ? "   ·   Looping" : "")
      : next
        ? "Next · " + next.title
        : "No songs ready";
  Array.from($("songs").children).forEach((b, i) => {
    b.classList.toggle("live", active === setlist[i]);
    b.classList.toggle("pending", pending === setlist[i]);
    b.disabled = loading || !!preflight(setlist[i]).error;
  });
}
function songDeck() {
  $("setBar").hidden = !setlist.length;
  const deck = $("songs");
  deck.replaceChildren();
  setlist.forEach((song, i) => {
    const plan = preflight(song);
    const b = button(
      deck,
      i + 1 + "  " + song.title,
      () => launchSong(song),
      "cue",
    );
    b.title = plan.error || "Launch · " + plan.tempo + " BPM";
  });
  songStatus();
}
function launchSong(song) {
  if (!song || loading) return;
  const plan = preflight(song);
  if (plan.error) return;
  dialog.close();
  const session = { song, follow: score };
  if (!running) return start(plan.timeline, session);
  const data = playPlan(plan.timeline, session);
  queue(data, data.timeline[0].id);
}
$("nextSong").onclick = () => launchSong(nextSong());
$("editLive").onclick = () => {
  live.session.follow = live.text;
  edit(live.text);
};

function showSets() {
  if (!parse) return;
  modal("Set list");
  const panel = append(body, "div", "", "setList");
  const ready = append(panel, "div", "", "setReady");
  const count = setlist.filter((s) => !preflight(s).error).length;
  append(ready, "strong", count + " / " + setlist.length + " playable");
  const status = append(ready, "span", "Checking audio…");
  // Warm the worklet on the performer's gesture so even the first song
  // can start offline. No player is connected until a deliberate launch.
  warmAudio()
    .then(() => {
      status.textContent = "Audio loaded · keep this tab open";
    })
    .catch(() => {
      if (!running) ctx = null;
      status.textContent = "Audio unavailable";
      button(ready, "Retry audio", showSets);
    });
  append(
    panel,
    "p",
    "Launch starts a song on the next beat. Its sections play in order, then the last one loops. Alt + N cues the next playable song.",
  );
  const actions = append(panel, "div", "", "setActions");
  const warning = append(panel, "div", "", "bad");
  warning.setAttribute("role", "status");
  function update(songs) {
    if (!dialog.open || !panel.isConnected) return;
    if (!SetList.valid(songs)) {
      warning.textContent =
        "Use up to 24 songs and 512 KiB total. Check the file and beat ranges.";
      return;
    }
    setlist = songs;
    songDeck();
    save();
    showSets();
  }
  function add(title, clips) {
    update([...setlist, { title, clips }]);
  }
  const draftClips = () => [
    { text: score, offset: 0, span: initialSpan(rows) },
  ];
  for (const [label, className, load] of [
    [
      "night",
      "setDemo",
      async () => JSON.parse(await asset("assets/night-set.json")),
    ],
    [
      "Lagoon",
      "setLagoon",
      async () => structuredClone((await loadLagoon()).songs),
    ],
  ]) {
    const demo = button(
      actions,
      "Add " + label + " set",
      async () => {
        demo.disabled = true;
        try {
          const examples = await load();
          update([...setlist, ...examples]);
        } catch {
          warning.textContent =
            "Could not load the " +
            label +
            " set. Check the connection and retry.";
        } finally {
          demo.disabled = false;
        }
      },
      className,
    );
  }
  button(actions, "+ Draft", () =>
    add("Loop " + (setlist.length + 1), draftClips()),
  ).disabled = !!error;
  button(actions, "+ Timeline", () =>
    add("Take " + (setlist.length + 1), take.slice()),
  ).disabled = recording || !take.length;
  button(actions, "+ File", () => {
    const f = document.createElement("input");
    f.type = "file";
    f.accept = ".json,.musik,.txt";
    f.onchange = async () => {
      try {
        const file = f.files[0];
        if (file.size > 524288) throw Error();
        const raw = await file.text();
        const data = raw.trim().startsWith("{")
          ? JSON.parse(raw)
          : { score: raw, format: 1 };
        if (data.format !== 1 || typeof data.score !== "string") throw Error();
        const title = file.name.replace(/(\.musik)?\.[^.]+$/i, "").slice(0, 48);
        add(
          title,
          data.take?.length
            ? data.take
            : [{ text: data.score, span: 4, offset: 0 }],
        );
      } catch {
        warning.textContent =
          "Choose a .musik score or a version 1 project under 512 KiB.";
      }
    };
    f.click();
  });
  if (!setlist.length) {
    append(panel, "h3", "Start a set");
    append(
      panel,
      "p",
      "Try three short night songs or the four-section Lagoon arrangements. You can also add your draft, a recorded timeline or a project file.",
    );
  }
  setlist.forEach((song, i) => {
    const plan = preflight(song);
    const row = append(panel, "div", "", "setRow");
    const line = append(row, "div", "", "setLine");
    append(line, "small", String(i + 1).padStart(2, "0"));
    const name = append(line, "input", "");
    name.maxLength = 48;
    name.value = song.title;
    name.setAttribute("aria-label", "Song " + (i + 1) + " name");
    name.onchange = () => {
      const title = name.value.trim();
      if (
        title &&
        SetList.valid(setlist.map((s) => (s === song ? { ...s, title } : s)))
      ) {
        song.title = title;
        songDeck();
        save();
      }
      name.value = song.title;
    };
    button(line, "Launch", () => launchSong(song), "setLaunch").disabled =
      loading || !!plan.error;
    const tail = append(row, "div", "", "setLine");
    if (plan.error) {
      append(tail, "span", plan.error, "bad");
      button(tail, "Use draft", () => {
        const next = setlist.slice();
        next[i] = { title: song.title, clips: draftClips() };
        update(next);
      }).disabled = !!error;
    } else {
      append(
        tail,
        "span",
        plan.tempo +
          " BPM · " +
          plan.timeline.length +
          " " +
          (plan.timeline.length === 1 ? "clip" : "clips") +
          " · " +
          Number(plan.seconds.toFixed(1)) +
          " s · " +
          plan.packs.join(" + ") +
          " · " +
          Math.ceil(plan.size / 1024) +
          " KiB",
      );
    }
    if (!plan.error) {
      const copy = button(tail, "Edit", () => {
        if (
          !take.length ||
          confirm(
            "Open a copy of this song in Timeline? Undo order restores the previous timeline.",
          )
        )
          orderEdit(song.clips.slice());
      });
      copy.title = "Edit a copy in Timeline";
      copy.disabled = recording;
    }
    for (const [arrow, step, label] of [
      ["↑", -1, "Move up"],
      ["↓", 1, "Move down"],
    ]) {
      const b = button(tail, arrow, () => {
        const songs = setlist.slice();
        songs.splice(i, 1);
        songs.splice(i + step, 0, song);
        update(songs);
      });
      b.disabled = !setlist[i + step];
      b.setAttribute("aria-label", label + " song " + (i + 1));
    }
    button(tail, "×", () => {
      if (confirm("Remove " + song.title + " from this set?"))
        update(setlist.filter((s) => s !== song));
    }).setAttribute("aria-label", "Remove song " + (i + 1));
  });
  if (setlist.length)
    append(
      panel,
      "p",
      "Edit opens a copy in Timeline. Times cover one pass. Allow up to " +
        Math.ceil(
          (2 * Math.max(...setlist.map((s) => preflight(s).size || 0))) / 1024,
        ) +
        " KiB for two songs’ score data. All songs share the loaded synth bank. Export your project to keep the set.",
    );
}
$("sets").onclick = showSets;

function validTake(clips) {
  if (
    !Array.isArray(clips) ||
    clips.length > 2048 ||
    clips.some(
      (t) =>
        !t ||
        !Number.isInteger(t.span) ||
        t.span < 1 ||
        t.span > 100000 ||
        !Number.isInteger(t.offset) ||
        t.offset < 0 ||
        t.offset > 10000000 ||
        typeof t.text !== "string" ||
        read(t.text).error,
    )
  )
    return false;
  try {
    Order.expand(Order.materialize(clips));
    return true;
  } catch {
    return false;
  }
}
function validOriginal(clips) {
  return (
    validTake(clips) &&
    clips.length > 0 &&
    clips.every(
      (t, i) =>
        Number.isSafeInteger(t.beat) &&
        t.beat >= 0 &&
        (!i || t.beat === clips[i - 1].beat + clips[i - 1].span) &&
        (t.firstFrame === undefined ||
          (Number.isSafeInteger(t.firstFrame) &&
            t.firstFrame >= 0 &&
            Number.isSafeInteger(t.endFrame) &&
            t.endFrame > t.firstFrame &&
            Number.isInteger(t.sampleRate) &&
            t.sampleRate >= 8000 &&
            t.sampleRate <= 192000 &&
            (!i ||
              (t.firstFrame === clips[i - 1].endFrame &&
                t.sampleRate === clips[i - 1].sampleRate)))) &&
        (!t.part || Order.term(t.part).count === 1),
    )
  );
}
function validProject(obj) {
  return (
    !!obj &&
    (obj.format === undefined || obj.format === 1) &&
    typeof obj.score === "string" &&
    (obj.setlist === undefined || SetList.valid(obj.setlist)) &&
    Array.isArray(obj.sections) &&
    obj.sections.every((s) => typeof s === "string" && !read(s).error) &&
    validTake(obj.take) &&
    (obj.original === undefined ||
      validOriginal(obj.original === true ? obj.take : obj.original))
  );
}
function loadProject(obj) {
  if (
    recording ||
    recovered ||
    obj.format !== 1 ||
    !validProject(obj) ||
    obj.score.length > 16384
  )
    throw Error();
  if (!confirm("Replace the current draft, saved sections, set list and take?"))
    return;
  setlist = obj.setlist ?? [];
  songDeck();
  sections = obj.sections;
  cues();
  pastOrders = futureOrders = [];
  take = obj.take;
  original = obj.original;
  lastValid = null;
  edit(obj.score);
  return true;
}
$("files").onclick = () => {
  modal("Project");
  append(
    body,
    "p",
    "Saved in this browser when storage is available. Export before switching devices.",
  );
  button(body, "Export project", exportProject);
  if (recording && (previousTake.length || original))
    button(body, "Export previous timeline", () =>
      exportFile(
        JSON.stringify(project(previousTake), null, 2),
        "previous.musik.json",
      ),
    );
  if (recovered) button(body, "Review interrupted take", reviewTake);
  if (error && lastValid)
    button(body, "Restore valid draft", () => {
      edit(lastValid);
      dialog.close();
    });
  if (
    !$("storageWarning").hidden &&
    !$("storageWarning").classList.contains("saved")
  ) {
    append(body, "p", $("storageText").textContent, "bad");
    if (saveBlocked && savedRaw !== null)
      button(body, "Download original save", () =>
        exportFile(savedRaw, "original-save.json"),
      );
  }
  button(body, "Import project", () => {
    const f = document.createElement("input");
    f.type = "file";
    f.onchange = async () => {
      try {
        if (f.files[0].size > 8000000 || recording) throw Error();
        const raw = await f.files[0].text();
        const obj = raw.trim().startsWith("{")
          ? JSON.parse(raw)
          : { score: raw, sections: [], take: [], format: 1 };
        if (obj?.format !== 1) {
          append(
            body,
            "p",
            "Unsupported project version. Your existing work is unchanged.",
            "bad",
          );
          return;
        }
        if (loadProject(obj)) dialog.close();
      } catch {
        append(
          body,
          "p",
          "Unable to open project. Check the file or stop recording first.",
        );
      }
    };
    f.click();
  }).disabled = recording || !!recovered;
  for (const [title, file] of [
    ["Open Dusk & Bloom · 54 s", "dusk"],
    ["Open Moonrise · 15 s", "moonrise"],
  ])
    button(body, title, async (event) => {
      const source = event.currentTarget;
      try {
        const data = await asset("assets/" + file + ".musik.json");
        if (!source.isConnected || !dialog.open) return;
        if (loadProject(JSON.parse(data))) timeline();
      } catch {
        append(body, "p", "Could not load the demo. Try reloading the studio.");
      }
    }).disabled = recording || !!recovered;
  for (const [title, file] of [
    ["Try Afterglow · linked patterns", "drift"],
    ["Try Night Harbour · sound design", "harbor"],
    ["Try Tidal Lights · automation", "tides"],
    ["Try Lagoon · ambient ensemble", "lagoon"],
  ])
    button(body, title, async (event) => {
      const button = event.currentTarget;
      const before = score;
      try {
        const example = await asset("assets/" + file + ".musik");
        if (!button.isConnected || !dialog.open || before !== score) return;
        if (read(example).error) throw Error();
        edit(example);
        dialog.close();
      } catch {
        if (button.isConnected)
          append(
            body,
            "p",
            "Could not load the example. Your draft is unchanged.",
            "bad",
          );
      }
    });
  button(body, "Restore first loop", () => {
    edit(starter);
    dialog.close();
  });
};
$("help").onclick = () => {
  modal("Score syntax");
  append(
    body,
    "pre",
    "tempo 80 seed 12\nhaze [D3+A3 - - -] vol 65\nglass [A4 . E5] step 1/2 chance 85\n\nRows loop independently unless placed once.\n.  rest    -  hold    x  trigger\nUse C1 to B7, sharps or flats.\nOrder: step 1/2, 1/3 or 1/4, vol 0–100, chance 0–100, transpose -12 to +12 semitones, at bar.beat.\n\nbell [A4] transpose 12 at 6.1\nSounds A5 once on bar 6, beat 1 of the section. A section cue restarts the count. Launching a revision keeps it.\nUp to 12 layers, 64 cells each.\n\npattern drift = glass [A4 . E5]\ndrift\ndrift vol 20 to 80 over 8 transpose 7 at 3.1\n\nDefine patterns below tempo and before layers. Use a name to play it. Linked notes change together. Layers can override the speed, volume, chance or transpose. A volume fade runs once over 1–4096 beats.\n\nSound & effects · add after timing, on playing layers only. All groups are optional, in this order.\n\nwave saw env 10 200 60 800 low 900 25 pan -40 delay 375 35 25 room 30 solo\n\nWave · sine, triangle, saw or square\nEnv · attack and decay in ms, sustain %, release in ms\nLow or high · cutoff Hz, resonance %\nPan · -100 left to 100 right\nDelay · time ms, feedback % (0–85), send % (0 for dry)\nRoom · reverb send %\nMute or solo · silence or isolate on Launch\n\nAutomation · add to a playing layer after sound settings.\n\nglass [A4 . E5] move pan -70 70 8 sine every 2 reverse pick 0 7 12\n\nMove · target, start, end, beats (1–4096), curve. Use cutoff (Hz), pan, room or level. Line and ease hold the end. Sine and triangle return and repeat.\nEvery · transform each Nth pass with reverse, rotate, shuffle or skip.\nPick · choose one of up to eight semitone shifts per attack (−12 to 12). The score seed makes choices repeatable.\n\nPlay starts the draft. Ctrl/⌘ + Enter launches on the next beat. Edits stay private until then. Open Timeline to record your changes.",
  );
};
$("about").onclick = () => {
  modal("Musik · Orbit Studio");
  append(
    body,
    "p",
    "C · SDL3 · OpenGL · Lua. Original sound design, scores and graphics by Musik contributors, CC BY 4.0. Code under MIT.",
  );
  const a = append(body, "a", "Credits and licenses");
  a.href = "credits.txt";
};
document.addEventListener("keydown", (e) => {
  if (dialog.open || publicView) return;
  if (e.altKey && (e.code === "KeyP" || e.code === "KeyB")) {
    e.preventDefault();
    if (!e.repeat) e.code === "KeyP" ? previewStage(!preview) : blackout();
    return;
  }
  if (preview) {
    if (e.key === "Escape") previewStage(false);
    return;
  }
  if (e.altKey && e.code === "KeyN" && setlist.length) {
    e.preventDefault();
    if (!e.repeat) $("nextSong").click();
    return;
  }
  if (e.altKey && /^Digit[1-9]$/.test(e.code)) {
    e.preventDefault();
    if (!e.repeat) cue(Number(e.code.at(-1)) - 1);
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (!e.repeat)
        $(
          e.shiftKey && !freePlay && !$("cueFirst").hidden
            ? "cueFirst"
            : "launch",
        ).click();
    }
    if (e.key.toLowerCase() === "z") {
      e.preventDefault();
      undo(e.shiftKey);
    }
  }
  if (e.key === "Escape") $("cancel").click();
});

// Only the acknowledged score crosses the port. Never forward the draft,
// full worklet message, project or even comments in a playing score.
function sendStage() {
  // One frame in flight. A slow projector catches up directly to the
  // latest beat without accumulating a queue of obsolete graphics.
  if (stageBusy) stageDirty = true;
  if ((!stagePort || stageBusy) && !preview) return;
  const pos = meter ? meter.local + meter.fraction : 0;
  const code = live && showCode && !black;
  if (code)
    live.publicText ??= live.rows
      .map(
        (r) =>
          r.voice +
          "  [" +
          r.notes.map((n) => n.text).join(" ") +
          "]" +
          modifiers(r),
      )
      .join("\n");
  const data = black
    ? { black: true }
    : {
        pos,
        lengths,
        reduced,
        pulse: meter?.pulse || 0,
        text: code ? live.publicText : "",
        tempo: code ? meter.tempo : 0,
        beat: code ? meter.beat : 0,
        triggers: code ? meter.triggers : 0,
        slots: code ? live.rows.map((r) => slotAt(r, pos)) : [],
      };
  if (stagePort && !stageBusy) {
    stageBusy = true;
    stagePort.postMessage(data);
  }
  if (preview) present(data);
}
function present(d) {
  document.body.classList.add("connected");
  document.body.classList.toggle("dark", !!d.black);
  if (d.black) return;
  lengths = d.lengths;
  stagePos = d.pos;
  stagePulse = d.pulse;
  reduced = d.reduced;
  const clock = $("stageMeter"),
    overlay = $("skytext");
  const time = d.text ? position(d.beat) + "   /   " + d.tempo + " BPM" : "";
  if (clock.textContent !== time) clock.textContent = time;
  const key = d.text + ":" + d.slots.join(",") + ":" + d.triggers;
  if (overlay.dataset.frame === key) return;
  overlay.dataset.frame = key;
  if (overlay.dataset.score !== d.text) {
    overlay.dataset.score = d.text;
    overlay.replaceChildren();
    if (!d.text) return;
    for (const line of d.text.split("\n")) {
      const start = line.indexOf("[") + 1,
        end = line.indexOf("]");
      const el = append(overlay, "div", line.slice(0, start));
      line
        .slice(start, end)
        .split(" ")
        .forEach((token, i) => {
          if (i) el.append(" ");
          append(el, "mark", token);
        });
      el.append(line.slice(end));
    }
  }
  Array.from(overlay.children).forEach((el, i) => {
    const cell = el.children[d.slots[i]];
    const old = el.querySelector(".active");
    if (old !== (cell ?? null)) {
      old?.removeAttribute("class");
      if (!cell) {
        el.scrollLeft = 0;
        return;
      }
      cell.className = "active";
      const x = cell.offsetLeft;
      if (
        x < el.scrollLeft ||
        x + cell.offsetWidth > el.scrollLeft + el.clientWidth
      )
        el.scrollLeft = Math.max(0, x - el.clientWidth / 3);
    }
    cell?.classList.toggle("sounding", !!(d.triggers & (1 << i)));
  });
}
function stageControls() {
  $("stage").textContent = projector
    ? black
      ? "Restore"
      : "Blackout"
    : "Stage";
  $("stageTools").hidden = !projector;
  $("previewBlack").textContent = black ? "Restore" : "Blackout";
}
function blackout() {
  if (!projector && !preview) return;
  black = !black;
  stageControls();
  sendStage();
}
function previewStage(on) {
  if (dialog.open) dialog.close();
  preview = on;
  document.body.classList.toggle("preview", on);
  document.body.classList.toggle("public", on);
  if (on) {
    earn(1024);
    sendStage();
    $("returnStage").focus();
  } else {
    document.body.classList.remove("dark", "connected");
    if (!projector) black = false;
    $("stage").focus({ preventScroll: true });
  }
  stageControls();
}
function disconnectStage() {
  stagePort?.close();
  stagePort = null;
  projector = null;
  stageControls();
}
function stageSetup(blocked = false) {
  modal("Audience display");
  if (blocked)
    append(
      body,
      "p",
      "Allow pop-ups for this site or choose Preview here.",
      "bad",
    );
  append(
    body,
    "p",
    "Use an extended display to keep drafts private. A mirrored screen shows your editor.",
  );
  if (black)
    append(body, "p", "Blackout is on. Use Restore when you are ready.");
  if (!projector)
    button(body, "Open projector", () => {
      projector = window.open(
        "./index.html#stage",
        "_blank",
        "popup,width=1080,height=680",
      );
      if (!projector) return stageSetup(true);
      dialog.close();
      stageControls();
    }).id = "openProjector";
  else
    button(body, "Close projector", () => {
      projector?.close();
      disconnectStage();
      dialog.close();
    });
  button(body, "Preview here", () => previewStage(true)).id = "previewStage";
  append(
    body,
    "p",
    "Preview fills this screen. Press Esc or tap Back to studio to edit again.",
  );
  const label = append(body, "label", "");
  const check = append(label, "input", "");
  check.type = "checkbox";
  check.checked = showCode;
  check.onchange = () => {
    showCode = check.checked;
    sendStage();
  };
  label.append(" Show live code and beat counter");
  append(
    body,
    "p",
    "Alt + P toggles preview. Alt + B blacks out both views. Tap a dark preview to restore.",
  );
}
$("stage").onclick = () => (projector ? blackout() : stageSetup());
$("stageTools").onclick = () => stageSetup();
$("returnStage").onclick = () => previewStage(false);
$("previewBlack").onclick = blackout;
window.onmessage = (e) => {
  if (e.origin !== location.origin) return;
  if (
    publicView &&
    opener &&
    e.source === opener &&
    e.data === "stage" &&
    e.ports?.length === 1
  ) {
    stagePort?.close();
    stagePort = e.ports[0];
    stagePort.onmessage = ({ data }) => {
      present(data);
      stagePort.postMessage("shown");
    };
  } else if (
    !publicView &&
    projector &&
    e.source === projector &&
    e.data === "ready"
  ) {
    stagePort?.close();
    const { port1, port2 } = new MessageChannel();
    stagePort = port1;
    stageBusy = stageDirty = false;
    port1.onmessage = () => {
      if (stagePort !== port1) return;
      stageBusy = false;
      if (stageDirty) {
        stageDirty = false;
        sendStage();
      }
    };
    projector.postMessage("stage", location.origin, [port2]);
    earn(1024);
    sendStage();
  }
};
if (!publicView) {
  window.addEventListener("pagehide", () => {
    if (recording) save();
    stagePort?.postMessage({ black: true });
  });
  document.addEventListener("visibilitychange", () => {
    if (recording && document.hidden) save();
  });
}

$("motion").onclick = () => {
  reduced = !reduced;
  sendStage();
  $("motion").textContent = reduced ? "Move sky" : "Pause sky";
  document.body.classList.toggle("still", reduced);
};
function phaseLabel() {
  const labels = live.loops.map(
    (r) => r.voice + " " + (slotAt(r, stagePos) + 1) + "/" + r.notes.length,
  );
  const glass =
    level === 1 &&
    hintDepth === 1 &&
    live.loops.find((r) => r.voice === "glass" && r.notes.length >= 3);
  if (glass) {
    const wait =
      (2 - slotAt(glass, stagePos) + glass.notes.length) % glass.notes.length;
    labels.push(
      wait
        ? "Chime in " + wait + (wait === 1 ? " step" : " steps")
        : "Chime cell",
    );
  } else if (meter.meeting) {
    const period = meter.meeting / 12;
    // Round up to the next beat for whole-beat loops, or the next
    // subdivision for fractional periods.
    const remaining = period - (stagePos % period);
    const wait = Number.isInteger(period)
      ? Math.ceil(remaining)
      : Math.ceil(remaining * 10) / 10;
    labels.push("Meet in " + wait + (wait === 1 ? " beat" : " beats"));
  }
  const text = labels.join(" · ");
  if ($("phase").textContent !== text) $("phase").textContent = text;
}
function frame(now) {
  requestAnimationFrame(frame);
  if (now - lastFrame < 33) return;
  lastFrame = now;
  if (projector?.closed) disconnectStage();
  if (publicView && opener?.closed) document.body.classList.add("dark");
  if (meter) {
    stagePos = meter.local + meter.fraction;
    $("counter").textContent = position(meter.beat);
    phaseLabel();
  }
  Array.from($("lights").children).forEach((el, i) =>
    el.classList.toggle("on", i === (meter?.beat || 0) % 4),
  );
  // A shared note stays lit while any of its uses sounds.
  for (const r of rows)
    if (r.pattern)
      for (const v of r.notes) v.token?.classList.remove("sounding");
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const n = live?.rows[i];
    const slot =
      n && n.voice === r.voice && r.transpose === n.transpose
        ? slotAt(n, stagePos)
        : -1;
    r.notes.forEach((v, j) => {
      const active = slot === j && v.text === n.notes[j]?.text;
      const triggered = active && !!(meter.triggers & (1 << i));
      v.el.classList.toggle("on", active);
      v.el.classList.toggle("sounding", triggered);
      if (!r.pattern || triggered)
        v.token?.classList.toggle("sounding", triggered);
      if (r.token && (slot === j || (slot < 0 && j === 0)))
        r.token.classList.toggle("sounding", triggered);
    });
  }
  if (sky && !document.body.classList.contains("dark")) {
    const box = canvas.getBoundingClientRect();
    if (!box.width) return;
    const w = Math.min(1600, Math.round(box.width)),
      h = Math.max(1, Math.round((box.height * w) / box.width));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    mod._draw(
      w,
      h,
      reduced ? 0 : now / 1000,
      reduced ? Math.floor(stagePos) : stagePos,
      lengths[0],
      lengths[1],
      reduced ? 0 : publicView ? stagePulse : meter?.pulse || 0,
    );
  }
}
async function asset(url) {
  const r = await fetch(url);
  if (!r.ok) throw Error("Missing " + url);
  return r.text();
}
async function loadSamples(m) {
  const manifest = await asset("assets/samples.txt").catch(() => "");
  const entries = manifest
    .split(/[\r\n]+/)
    .filter(Boolean)
    .slice(0, 8);
  const loaded = await Promise.all(
    entries.map(async (line) => {
      const name = line.match(/^([a-z0-9_]{1,23}) /)?.[1];
      if (!name || line.length > 128 || line.includes("\0")) return;
      try {
        const response = await fetch("assets/" + name + ".wav");
        if (
          !response.ok ||
          Number(response.headers.get("content-length")) > 64044
        )
          return;
        const wav = new Uint8Array(await response.arrayBuffer());
        if (wav.length > 64044) return;
        return { entry: bytes(line), wav, name };
      } catch {
        return;
      }
    }),
  );
  samples = [];
  for (const sample of loaded) {
    if (!sample) continue;
    const ptr = m._input(),
      offset = ptr + sample.entry.length;
    m.HEAPU8.set(sample.entry, ptr);
    m.HEAPU8.set(sample.wav, offset);
    if (m._sample_add(ptr, offset, sample.wav.length)) {
      samples.push(sample);
      voices.push(sample.name);
    }
  }
}
async function boot() {
  document.body.classList.toggle("still", reduced);
  $("motion").textContent = reduced ? "Move sky" : "Pause sky";
  const [m, vert, frag] = await Promise.all([
    Musik({ canvas }),
    asset("assets/sky.vert"),
    asset("assets/sky.frag"),
  ]);
  mod = m;
  sky = m.ccall("stage", "number", ["string", "string"], [vert, frag]);
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    sky = false;
    canvas.classList.add("lost");
  });
  canvas.addEventListener("webglcontextrestored", () => {
    sky = m.ccall("rebuild", "number", ["string", "string"], [vert, frag]);
    canvas.classList.toggle("lost", !sky);
  });
  if (!sky) $("night").textContent = "Graphics unavailable · try WebGL 2";
  if (publicView) {
    opener?.postMessage("ready", location.origin);
    requestAnimationFrame(frame);
    return;
  }
  let lessons;
  [bank, starter, lessons, wasm] = await Promise.all([
    asset("assets/voices.txt"),
    asset("assets/start.musik"),
    asset("scripts/mission.lua").catch(() => ""),
    fetch("audio.wasm")
      .then((r) => r.arrayBuffer())
      .then((b) => WebAssembly.compile(b)),
  ]);
  voices = bank
    .trim()
    .split("\n")
    .map((l) => l.split(" ")[0]);
  if (bytes(bank).length > 65536) throw Error("Voice file exceeds 64 KiB");
  m.HEAPU8.set(bytes(bank), m._input());
  if (!m.ccall("setup", "number", ["number", "number"], [m._input(), 48000]))
    throw Error("Check assets/voices.txt");
  await loadSamples(m);
  const script = bytes(lessons);
  const allowed = script.length <= 65536 && !lessons.includes("\0");
  if (allowed) m.HEAPU8.set(script, m._input());
  mission =
    allowed && m.ccall("lessons", "number", ["number"], [m._input()])
      ? m.cwrap("lesson", "string", ["number", "number", "number"])
      : () => "";
  field = m._field;
  const ptr = m._input();
  const parsePtr = m.cwrap("parse", "string", ["number"]);
  parse = (s) => {
    m.HEAPU8.set(bytes(s), ptr);
    return parsePtr(ptr);
  };
  let stored;
  try {
    savedRaw = localStorage.getItem("musik-1");
    if (savedRaw !== null) {
      stored = JSON.parse(savedRaw);
      if (
        !validProject(stored) ||
        (stored.capture !== undefined && !validOriginal(stored.capture))
      )
        throw Error();
    }
  } catch {
    // Preserve the original storage value even if a preset is unavailable.
    saveWarning(
      savedRaw === null
        ? "Browser storage unavailable. Export to keep your edits."
        : "Saved project could not be read. The original is protected in Project. Export new edits.",
      true,
    );
    stored = null;
  }
  if (stored) {
    take = stored.take;
    original = stored.original;
    if (stored.capture?.length) recovered = stored.capture;
    if (typeof stored.lastValid === "string" && !read(stored.lastValid).error)
      lastValid = stored.lastValid;
    sections = stored.sections || [];
    setlist = stored.setlist ?? [];
    level =
      Number.isInteger(stored.level) &&
      stored.level >= 1 &&
      stored.level <= missionCount
        ? stored.level
        : 1;
    freePlay = stored.freePlay === true;
    progress = Number.isInteger(stored.progress)
      ? stored.progress & ((1 << missionCount) - 1)
      : 0;
  }
  showLesson();
  cues();
  songDeck();
  recoveryNotice();
  edit(stored?.score ?? starter, false, !stored);
  requestAnimationFrame(frame);
}
boot().catch((e) => {
  console.error(e);
  $("status").textContent = "Unable to load · reload to retry";
  $("message").textContent = e.message;
});
