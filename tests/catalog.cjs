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
