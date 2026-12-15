const fs = require("node:fs"),
  assert = require("node:assert/strict");
const get = (name) => fs.readFileSync("docs/assets/" + name, "utf8");
const e = new WebAssembly.Instance(
  new WebAssembly.Module(fs.readFileSync("docs/audio.wasm")),
).exports;
e._initialize();
const ptr = e.input(),
  buffer = Buffer.from(e.memory.buffer);
function send(value) {
  assert(Buffer.byteLength(value) < 65535);
  buffer.write(value + "\0", ptr);
  return ptr;
}
assert.equal(e.setup(send(get("voices.txt")), 48000), 140);
const entries = JSON.parse(get("library.json"));
const scores = new Set();
for (const [type, name, text] of entries) {
  const score = type === "Scene" ? text : "tempo 80\n" + text;
  const result = e.parse(send(score));
  assert.equal(buffer[result], 0, name);
  assert(!scores.has(score), name + " duplicate");
  scores.add(score);
}
console.log(
  scores.size,
  "distinct library entries accepted by the audio module",
);

const vm = require("node:vm");
const library = vm.runInNewContext(
  fs.readFileSync("docs/library.js", "utf8") + "\nLibrary",
);
const voices = get("voices.txt")
  .trim()
  .split("\n")
  .map((line) => line.split(" ")[0]);
for (const entry of get("samples.txt").trim().split(/\r?\n/)) {
  const name = entry.split(" ")[0];
  const wav = fs.readFileSync("docs/assets/" + name + ".wav");
  const pos = send(entry) + Buffer.byteLength(entry) + 1;
  wav.copy(buffer, pos);
  assert(e.sample_add(ptr, pos, wav.length), name);
  if (name.startsWith("lagoon_")) {
    const last = wav.length - 2;
    // The bowed loop closes on the same slope as its first sample.
    if (name === "lagoon_bow") {
      const seam = wav.readInt16LE(44) - wav.readInt16LE(last);
      const start = wav.readInt16LE(46) - wav.readInt16LE(44);
      assert(Math.abs(seam - start) < 10, name);
    } else assert(Math.abs(wav.readInt16LE(last)) < 10, name);
  }
  voices.push(name);
}
const metadata = JSON.parse(get("collections.json"));
const lagoon = JSON.parse(get("lagoon.json"));
entries.push(...library.lagoonEntries(lagoon));
assert.equal(Object.keys(metadata.collections).length, 9);
assert(metadata.credit.includes("CC BY 4.0"));
const sounds = library.index(metadata, voices, entries, (score) => {
  assert.equal(buffer[e.parse(send(score))], 0, score);
  const rows = [];
  for (let row = 0; row < e.field(-1, 0, 0); row++) {
    rows.push({
      voice: voices[e.field(row, -1, 3)],
      notes: { length: e.field(row, -1, 4) },
      division: e.field(row, -1, 6),
    });
  }
  return { tempo: e.field(-1, 0, 1), rows };
});
assert.equal(sounds.length, 1117);
const counts = {};
const silent = [];
for (const item of sounds) {
  assert(item.collection in metadata.collections, item.id);
  counts[item.type] = (counts[item.type] || 0) + 1;
  e.stop();
  const text = item.type === "Scene" ? item.text : "tempo 80\n" + item.text;
  assert.equal(buffer[e.parse(send(text))], 0, item.id);
  e.commit(1, 1, 0);
  let heard = false;
  for (let i = 0; i < 200 && !heard; i++) {
    const out = new Float32Array(e.memory.buffer, e.render(2048), 4096);
    heard = out.some((x) => Math.abs(x) > 0.0001);
  }
  if (!heard) silent.push(item.id);
}
assert.deepEqual(counts, {
  Voice: 146,
  Melody: 296,
  Chords: 72,
  Rhythm: 576,
  Scene: 27,
});
assert.deepEqual(silent, []);
console.log("All 1117 sounds have metadata and produced a signal");
// Compare hit timing on a common 12-tick beat, ignoring instrument, pitch,
// repeated copies of the same bar, grid resolution and effect settings.
const timings = new Set(),
  contours = new Set(),
  scoresByType = {},
  renders = new Set();
const detailed = process.argv.includes("--levels");
assert.equal(lagoon.credit, metadata.credit);
assert.equal(lagoon.license, "https://creativecommons.org/licenses/by/4.0/");
assert.equal(lagoon.minorTonic, metadata.minorTonic);
for (const item of sounds) {
  const extra = item.collection === lagoon.name;
  if (item.type === "Rhythm") {
    const cells = item.text.match(/\[(.*?)\]/)[1].split(/\s+/);
    const ticks = (12 * item.duration) / cells.length;
    const pattern = cells
      .map((x) => (x === "." || x === "-" ? "." : "x").padEnd(ticks, "."))
      .join("");
    const cycle = pattern.slice(0, (pattern + pattern).indexOf(pattern, 1));
    if (extra) assert(!timings.has(cycle), item.name);
    timings.add(cycle);
  }
  if (item.type === "Melody") {
    // Match melodies even if transposed or played by another instrument.
    assert.equal(buffer[e.parse(send("tempo 80\n" + item.text))], 0);
    const notes = [];
    let first;
    for (let i = 0; i < e.field(0, -1, 4); i++) {
      const n = e.field(0, i, 2);
      if (n < 0) continue;
      if (extra) assert([0, 2, 4, 5, 7, 9, 10].includes(n % 12), item.name);
      first ??= n;
      notes.push([(12 * i) / e.field(0, -1, 6), n - first]);
    }
    const contour = JSON.stringify([item.duration, notes]);
    if (extra) assert(!contours.has(contour), item.name);
    contours.add(contour);
  }
  if (!extra) continue;
  scoresByType[item.type] = (scoresByType[item.type] || 0) + 1;
  if (item.type !== "Scene") assert(item.description, item.name);
  e.stop();
  const text = item.type === "Scene" ? item.text : "tempo 80\n" + item.text;
  assert.equal(buffer[e.parse(send(text))], 0, item.name);
  e.commit(1, 1, 0);
  const frames = Math.ceil(
    (48000 * 60 * (item.duration ?? 16)) / e.field(-1, 0, 1),
  );
  let peak = 0,
    power = 0;
  const hash = require("node:crypto").createHash("sha256");
  for (let i = 0; i < frames; i += 2048) {
    const length = Math.min(2048, frames - i);
    const out = new Float32Array(e.memory.buffer, e.render(length), length * 2);
    hash.update(out);
    for (const v of out) {
      peak = Math.max(peak, Math.abs(v));
      power += v * v;
    }
  }
  const rms = Math.sqrt(power / (2 * frames));
  if (detailed) console.log(rms.toFixed(5), peak.toFixed(4), item.id);
  assert(peak < 0.7 && rms > 0.001 && rms < 0.095, item.name);
  const signature = hash.digest("hex");
  assert(!renders.has(signature), item.name);
  renders.add(signature);
}
assert.deepEqual(scoresByType, {
  Voice: 16,
  Melody: 32,
  Chords: 8,
  Rhythm: 64,
  Scene: 3,
});
console.log(
  "Lagoon ·",
  renders.size,
  "distinct complete phrase and scene renders",
);

// Cost is reported for the current host. Scheduling and device latency
// need a separate hardware run.
for (const [name, text] of [
  ["Tidal Lights", get("tides.musik")],
  ["Night Harbour", get("harbor.musik")],
  ["Lagoon", get("lagoon.musik")],
  [
    "12 layers",
    "tempo 240\n" +
      Array(12)
        .fill(
          "haze [C3+G3+C4+E4] step 1/4 vol 30 wave saw env 20 300 70 550 low 1300 35 delay 375 45 30 room 40 move cutoff 300 4200 8 sine move pan -70 70 4 triangle move room 0 95 16 ease move level 15 95 8 sine every 2 shuffle pick 0 7 12",
        )
        .join("\n"),
  ],
]) {
  e.stop();
  assert.equal(buffer[e.parse(send(text))], 0);
  e.commit(1, 1, 0);
  const frames = 48000 * 8;
  const start = performance.now();
  let peak = 0,
    power = 0;
  for (let i = 0; i < frames; i += 128) {
    const block = new Float32Array(e.memory.buffer, e.render(128), 256);
    for (const x of block) {
      peak = Math.max(peak, Math.abs(x));
      power += x * x;
    }
  }
  const elapsed = performance.now() - start;
  assert(peak < 1 && peak > 0.01 && power > 0, name);
  console.log(
    name,
    "8 s offline · peak",
    peak.toFixed(3),
    "RMS",
    Math.sqrt(power / (2 * frames)).toFixed(3),
    "·",
    Math.round(elapsed),
    "ms",
  );
}
