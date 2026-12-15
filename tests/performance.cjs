// Offline worklet simulation. Run with --hour for 100 live changes between
// three scores. This checks audio frames, not the physical device or UI clock.
const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const read = (name) => fs.readFileSync("docs/" + name);
const bytes = (s) => new TextEncoder().encode(s + "\0");
let Player;
const context = vm.createContext({
  sampleRate: 48000,
  currentTime: 0,
  registerProcessor: (_, k) => (Player = k),
  AudioWorkletProcessor: class {
    port = {};
  },
});
vm.runInContext(read("player.js").toString(), context);
const makePlayer = (samples) =>
  new Player({
    processorOptions: {
      module: new WebAssembly.Module(read("audio.wasm")),
      bank: bytes(read("assets/voices.txt").toString()),
      samples,
    },
  });
const node = makePlayer();
const song = JSON.parse(read("assets/dusk.musik.json"));
const scores = [read("assets/start.musik").toString(), ...song.sections];
const long = process.argv.includes("--hour");
// Each 35-second segment contains a whole number of beats at all
// three tempos. Expect a second receipt eight beats after each launch.
const show = long && process.argv.includes("--set");
const songs = show && JSON.parse(read("assets/night-set.json"));
const tempos = [72, 96, 84];
const changes = Array.from({ length: 101 }, (_, i) => i * 35 * 48000);
const boundaries = [];
let base = 0;
for (let i = 0; i < changes.length; i++) {
  boundaries.push(base, base + 8);
  base += (tempos[i % 3] * 35) / 60;
}
const starts = [],
  expected = show
    ? boundaries
    : long
      ? Array.from({ length: 101 }, (_, i) => 47 * i)
      : [0, 12, 36, 60];
let peak = 0,
  power = 0,
  last = 0,
  ended = 0,
  next = 0;
node.port.postMessage = (data) => {
  if (data.target != null) return;
  if (data.ended) ended++;
  if (data.id !== last) {
    if (show) {
      const n = Math.floor(starts.length / 2);
      const tempo = tempos[n % 3];
      assert.equal(data.id, starts.length + 1);
      assert.equal(data.tempo, tempo);
      assert.equal(data.local, 0);
      const frame =
        changes[n] + (starts.length % 2 ? (8 * 60 * 48000) / tempo : 0);
      assert.equal(
        Math.round(data.time * 48000),
        Math.floor(Math.ceil(frame) / 128) * 128,
      );
    }
    last = data.id;
    starts.push(data.beat);
  }
};
if (!long) {
  vm.runInContext(read("order.js").toString(), context);
  const order = vm.runInContext("Order", context);
  const clips = order.expand(order.materialize(song.take));
  // Solo the demo bell in a second renderer. Count real onsets and inspect
  // the first sample of each attack, independently of the timeline display.
  const bell = makePlayer();
  const bellFrames = [];
  const solo = clips.map((t, i) => ({
    id: i + 1,
    reset: true,
    offset: t.offset,
    span: t.span,
    bytes: bytes(
      t.text
        .split("\n")
        .filter((line) => /^(tempo |bell )/.test(line))
        .join("\n") + "\nhaze [.]",
    ),
  }));
  bell.port.onmessage({ data: { timeline: solo } });
  bell.port.postMessage = () => {};
  const output = [[new Float32Array(128), new Float32Array(128)]];
  let events = 0;
  for (let frame = 0; frame < 54 * 48000; frame += 128) {
    bell.process([], output);
    if (bell.e.state(4) !== events) {
      events++;
      assert.equal(bell.e.state(4), events);
      const first = output[0][0].findIndex((sample) => sample !== 0);
      assert(first >= 0);
      bellFrames.push(frame + first);
    }
  }
  assert.deepEqual(bellFrames, [32 * 36000, 56 * 36000]);
  const timeline = clips.map((t, i) => ({
    id: i + 1,
    reset: true,
    offset: t.offset,
    span: t.span,
    bytes: bytes(t.text),
  }));
  node.port.onmessage({ data: { timeline } });
}
const frames = (long ? 3600 : 54) * 48000;
const out = [[new Float32Array(128), new Float32Array(128)]];
for (let i = 0; i < frames; i += 128) {
  if (show) {
    if (next < changes.length && i >= changes[next] - 12000) {
      const timeline = songs[next % 3].clips.map((clip, j) => ({
        id: next * 2 + j + 1,
        entry: j === 0,
        reset: true,
        span: clip.span,
        offset: clip.offset,
        bytes: bytes(clip.text),
      }));
      node.port.onmessage({ data: { timeline, hold: true } });
      next++;
    }
  } else if (
    long &&
    next < expected.length &&
    i >= expected[next] * 36000 - 12000
  ) {
    const msg = {
      id: next + 1,
      reset: true,
      offset: 0,
      bytes: bytes(scores[next % 3]),
    };
    node.port.onmessage({ data: msg });
    next++;
  }
  context.currentTime = i / 48000;
  assert.equal(node.process([], out), long || i + 128 < frames);
  for (const channel of out[0])
    for (const v of channel) {
      peak = Math.max(peak, Math.abs(v));
      power += v * v;
    }
}
assert.equal(ended, long ? 0 : 1);
assert.deepEqual(starts, expected);
assert(peak < 1 && peak > 0.01);
console.log(
  frames,
  "stereo frames,",
  starts.length,
  "section starts, peak",
  peak,
  "RMS",
  Math.sqrt(power / (2 * frames)),
);

// Render the complete arrangements through the shipped worklet, including
// samples and section changes. Optionally keep stereo PCM for listening.
if (!long) {
  const pack = JSON.parse(read("assets/lagoon.json"));
  const samples = read("assets/samples.txt")
    .toString()
    .trim()
    .split(/\r?\n/)
    .map((line) => ({
      entry: bytes(line),
      wav: read("assets/" + line.split(" ")[0] + ".wav"),
    }));
  assert.equal(pack.songs.length, 3);
  for (const song of pack.songs) {
    const player = makePlayer(samples);
    const timeline = song.clips.map((clip, i) => ({
      ...clip,
      id: i + 1,
      reset: true,
      bytes: bytes(clip.text),
    }));
    const tempo = Number(timeline[0].text.split(" ")[1]);
    const sections = [];
    let beats = 0;
    for (const clip of timeline) {
      sections.push(beats);
      beats += clip.span;
      assert(clip.text.startsWith("tempo " + tempo + " "));
    }
    const length = Math.ceil((beats * 60 * 48000) / tempo);
    const heard = [];
    let lastId = 0,
      complete = false,
      peak = 0,
      power = 0;
    player.port.postMessage = (data) => {
      if (data.ended) complete = true;
      else if (data.id !== lastId) {
        lastId = data.id;
        heard.push(data.beat);
        assert.equal(data.local, 0);
      }
    };
    player.port.onmessage({ data: { timeline, hold: false } });
    const pcm = process.argv.includes("--pcm")
      ? Buffer.alloc(length * 4)
      : null;
    for (let i = 0; i < length; i += 128) {
      context.currentTime = i / 48000;
      const more = player.process([], out);
      assert.equal(more, i + 128 < length, song.title);
      for (let j = 0; j < 128 && i + j < length; j++)
        for (let c = 0; c < 2; c++) {
          const v = out[0][c][j];
          peak = Math.max(peak, Math.abs(v));
          power += v * v;
          if (pcm) pcm.writeInt16LE(Math.round(v * 32767), (i + j) * 4 + c * 2);
        }
    }
    const rms = Math.sqrt(power / (2 * length));
    console.log(
      song.title,
      tempo,
      "BPM",
      heard,
      "peak",
      peak.toFixed(3),
      "RMS",
      rms.toFixed(4),
    );
    assert.deepEqual(heard, sections);
    assert(complete && peak < 1 && rms > 0.001, song.title);
    if (pcm) {
      fs.mkdirSync("build/lagoon", { recursive: true });
      fs.writeFileSync(
        "build/lagoon/" + song.title.replace(/[^a-zA-Z0-9 ]/g, "_") + ".s16le",
        pcm,
      );
    }
  }
}
