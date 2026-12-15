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
assert.equal(e.setup(send(get("voices.txt")), 48000), 128);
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
const metadata = JSON.parse(get("collections.json"));
assert.equal(Object.keys(metadata.collections).length, 8);
assert(metadata.credit.includes("CC BY 4.0"));
const sounds = library.index(metadata, voices, entries, (score) => {
  assert.equal(buffer[e.parse(send(score))], 0, score);
  const rows = [];
  for (let row = 0; row < e.field(-1, 0, 0); row++) {
    rows.push({
      notes: { length: e.field(row, -1, 4) },
      division: e.field(row, -1, 6),
    });
  }
  return { tempo: e.field(-1, 0, 1), rows };
});
assert.equal(sounds.length, 992);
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
  Voice: 128,
  Melody: 264,
  Chords: 64,
  Rhythm: 512,
  Scene: 24,
});
assert.deepEqual(silent, []);
console.log("All 992 sounds have metadata and produced a signal");
