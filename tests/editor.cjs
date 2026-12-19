// Deterministic host doubles. No clock, device or network is required.
const { JSDOM } = require("jsdom");
const fs = require("node:fs"),
  vm = require("node:vm"),
  path = require("node:path");
const assert = require("node:assert/strict");
const file = (n) => fs.readFileSync("docs/" + n);
const wasm = new WebAssembly.Module(file("audio.wasm"));
function testContext(publicView = false) {
  const dom = new JSDOM(file("index.html").toString(), {
    url: "https://example.org/musik/" + (publicView ? "#stage" : ""),
  });
  const { window } = dom,
    { document, location, localStorage } = window;
  const dlg = document.querySelector("dialog");
  dlg.showModal = () => (dlg.open = true);
  dlg.close = () => (dlg.open = false);
  const e = new WebAssembly.Instance(wasm).exports;
  e._initialize();
  const heap = new Uint8Array(e.memory.buffer);
  const buffer = Buffer.from(heap.buffer);
  const app = {
    HEAPU8: heap,
    _input: e.input,
    _field: e.field,
    _sample_add: e.sample_add,
    _draw() {},
    ccall(name, ret, types, args) {
      if (name !== "setup") return 1;
      return e.setup(args[0], args[1]);
    },
    cwrap: (name) =>
      name === "lesson"
        ? (n, i, flags) =>
            i === 7 || i === 8
              ? n >= 13
                ? "tempo 120 seed 29\nglass [C5 G5 C4 D4] step 1/2"
                : ""
              : i === 2
                ? flags & (1 << (n - 1))
                  ? "lit"
                  : ""
                : "Lesson " + n
        : (ptr) => {
            const pos = e.parse(ptr);
            return buffer.toString("utf8", pos, buffer.indexOf(0, pos));
          },
  };
  let playerClass, player;
  class Worklet {
    constructor(ctx, name, options) {
      const processor = new playerClass(options);
      this.processor = processor;
      this.port = {
        postMessage: (data) => processor.port.onmessage({ data }),
        close() {},
      };
      processor.port.postMessage = (data) => this.port.onmessage({ data });
    }
    connect() {
      player = this.processor;
    }
    disconnect() {}
  }
  const context = vm.createContext({
    window,
    document,
    localStorage,
    location,
    console,
    TextEncoder,
    TextDecoder,
    WebAssembly,
    matchMedia: () => ({ matches: false }),
    opener: { postMessage() {} },
    MessageChannel: class {
      port2 = { close() {}, postMessage: () => this.port1.onmessage() };
      port1 = {
        close() {},
        postMessage: (data) => this.port2.onmessage?.({ data }),
      };
    },
    confirm: () => true,
    structuredClone,
    Musik: async () => app,
    fetch: async (url) => new Response(file(url)),
    requestAnimationFrame: () => {},
    sampleRate: 48000,
    currentTime: 0,
    AudioWorkletProcessor: class {
      port = {};
    },
    registerProcessor: (name, k) => (playerClass = k),
    AudioContext: class {
      audioWorklet = { addModule: async () => {} };
      resume() {}
    },
    AudioWorkletNode: Worklet,
    Blob,
    URL,
    setTimeout: (f) => f(),
  });
  const run = (code) => vm.runInContext(code, context);
  for (const name of [
    "player.js",
    "order.js",
    "setlist.js",
    "library.js",
    "app.js",
  ])
    vm.runInContext(file(name).toString(), context, {
      filename: path.resolve("docs", name),
    });
  const tick = (n = 1, stereo = false) => {
    const out = [[new Float32Array(128), new Float32Array(128)]];
    for (let i = 0; i < n; i++) player.process([], out);
    return stereo ? out[0] : out[0][0];
  };
  const get = (id) => document.getElementById(id);
  function click(text) {
    const option = Array.from(get("body").querySelectorAll("button")).find(
      (b) => b.textContent === text,
    );
    assert(option, "missing " + text);
    option.click();
  }
  return { get, run, click, tick, window, document, localStorage };
}
async function ready(t) {
  for (let i = 0; i < 100; i++) {
    if (t.run("sky && (publicView || starter!==undefined)")) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw Error("boot timeout");
}
function connectStage(t, frames) {
  t.window.open = () => ({
    postMessage(type, origin, [port]) {
      assert.equal(type, "stage");
      assert.equal(origin, t.window.location.origin);
      port.onmessage = ({ data }) => {
        frames.push(data);
        if (!t.paused) port.postMessage("shown");
      };
    },
    close() {
      this.closed = true;
    },
  });
  t.get("stage").click();
  t.click("Open projector");
  const origin = t.window.location.origin,
    source = t.run("projector");
  t.window.onmessage({ origin, source: {}, data: "ready" });
  t.window.onmessage({
    origin: "https://unrelated.invalid",
    source,
    data: "ready",
  });
  assert(!t.run("stagePort"));
  t.window.onmessage({ origin, source, data: "ready" });
}
async function checkDisplay() {
  const t = testContext(),
    control = testContext();
  await Promise.all([ready(t), ready(control)]);
  const { get, window, document, run, tick, click } = t;
  const key = (code) =>
    document.dispatchEvent(
      new window.KeyboardEvent("keydown", {
        code,
        key: code,
        altKey: code.startsWith("Key"),
      }),
    );
  const first = run("score") + "\n# secret-path";
  const change = first.replace("D5", "E5");
  const edit = (ctx, text) => ctx.run("edit(" + JSON.stringify(text) + ")");
  const play = (n) => {
    for (let i = 0; i < n; i++)
      assert.deepEqual(tick(1, true), control.tick(1, true));
  };
  for (const ctx of [t, control]) {
    edit(ctx, first);
    await ctx.run("start()");
  }
  play(1);
  get("record").click();
  const frames = [];
  connectStage(t, frames);
  assert(frames[0].pulse > 0);
  edit(t, "secret-invalid [");
  assert(get("launch").disabled);
  get("files").click();
  play(30);
  get("dismiss").click();
  for (const ctx of [t, control]) {
    edit(ctx, change);
    ctx.get("launch").click();
  }
  key("KeyP");
  assert(get("skytext").textContent.includes("D5"));
  key("KeyB");
  assert(document.body.classList.contains("dark"));
  play(90);
  assert.equal(JSON.stringify(frames.at(-1)), '{"black":true}');
  get("previewBlack").click();
  key("Escape");
  assert(run("queued && !preview && !black"));
  play(120);
  assert(!/secret|E5|queued|invalid|hints/.test(JSON.stringify(frames)));
  assert(frames.at(-1).text.includes("D5"));
  play(50);
  assert(frames.at(-1).text.includes("E5"));
  assert(!JSON.stringify(frames).includes("secret"));
  get("stageTools").click();
  const check = get("body").querySelector("input");
  check.click();
  assert.equal(frames.at(-1).text, "");
  assert.equal(frames.at(-1).slots.length, 0);
  check.click();
  click("Close projector");
  const lost = new window.Event("webglcontextlost", { cancelable: true });
  get("canvas").dispatchEvent(lost);
  assert(lost.defaultPrevented && !run("sky"));
  play(300);
  get("canvas").dispatchEvent(new window.Event("webglcontextrestored"));
  assert(run("sky && recording && take.length===2"));
  connectStage(t, frames);
  assert.equal(frames.at(-1).beat, 2);
  assert(frames.at(-1).text.includes("E5"));
  get("stageTools").click();
  click("Preview here");
  get("returnStage").click();
  assert(run("!preview && recording"));
  const n = frames.length;
  t.paused = true;
  play(600);
  assert.equal(frames.length, n + 1);
  t.paused = false;
  run("stagePort.onmessage()");
  assert.equal(frames.length, n + 2);
  assert.equal(frames.at(-1).beat, 4);
  window.dispatchEvent(new window.Event("pagehide"));
  assert(frames.at(-1).black);
  console.log(
    "Private drafts, delayed publication, blackout and reconnect with uninterrupted stereo and capture passed",
  );
}
async function evolvingMissions() {
  const t = testContext();
  await ready(t);
  const { get, run, tick, click, document } = t;
  const hit = (name) => get(name).click();
  const edit = (text) => run("edit(" + JSON.stringify(text) + ")");
  const original = run("score");
  const start = "tempo 120 seed 29\nglass [C5 G5 C4 D4] step 1/2";
  const cue = () => {
    hit("cueFirst");
    tick(980);
  };
  hit("mission");
  click("13 · Lesson 13");
  assert(get("cueFirst").disabled);
  assert.equal(run("score"), original);
  hit("example");
  await new Promise((resolve) => setImmediate(resolve));
  assert(tick(8).some((x) => x !== 0));
  assert(run("audition && !running && !take.length && !progress"));
  click("Stop preview");
  click("Use starter");
  assert.equal(run("score"), start);
  hit("undo");
  assert.equal(run("score"), original);
  hit("retry");
  assert.equal(run("score"), start);
  hit("hint");
  hit("hint");
  assert(document.querySelector(".name.hinted"));
  hit("hint");
  assert(get("cueFirst").classList.contains("hinted"));
  await run("start()");
  tick();
  hit("example");
  assert(document.querySelector("#body button").disabled);
  hit("dismiss");
  cue();
  assert.equal(run("drill"), 7);
  edit(start + " move pan -50 50 4 triangle");
  hit("cueFirst");
  hit("cancel");
  tick(1000);
  assert.equal(run("progress"), 0);
  hit("launch");
  tick(200);
  assert.equal(run("drill"), 5);
  hit("cueFirst");
  tick(370);
  assert.equal(run("drill"), 1);
  assert.equal(run("progress"), 0);
  edit(start);
  tick(610);
  assert.equal(run("progress"), 4096);
  assert.equal(run("score"), start);
  hit("next");
  edit(start + " every 2 rotate");
  hit("cueFirst");
  tick(220);
  hit("hide");
  tick(900);
  assert.equal(run("progress"), 4096);
  hit("mission");
  click("14 · Lesson 14");
  tick(800);
  assert.equal(run("progress"), 4096);
  cue();
  assert.equal(run("progress"), 12288);
  hit("next");
  const phrase = start + " pick 0 0 7 12";
  edit(phrase);
  cue();
  assert.equal(run("drill"), 2);
  assert(!get("guide").textContent.includes("Complete"));
  tick(1000);
  assert.equal(run("drill"), 2);
  edit(phrase.replace("29", "42"));
  cue();
  assert.equal(run("drill"), 3);
  assert.equal(run("progress"), 12288);
  hit("retry");
  edit(phrase);
  cue();
  assert.equal(run("drill"), 2);
  edit(phrase.replace("G5", "F5"));
  cue();
  assert.equal(run("drill"), 3);
  edit(phrase);
  cue();
  assert.equal(run("progress"), 28672);
  assert.equal(get("stars").childElementCount, 3);
  const fresh = testContext();
  fresh.localStorage.setItem("musik-1", t.localStorage.getItem("musik-1"));
  await ready(fresh);
  assert.equal(fresh.run("level"), 15);
  assert.equal(fresh.run("progress"), 28672);
  assert(fresh.get("guide").textContent.includes("Complete"));
  fresh.get("example").click();
  await new Promise((resolve) => setImmediate(resolve));
  fresh.tick(1);
  assert(fresh.get("body").textContent.includes("First bar"));
  fresh.tick(750);
  assert(fresh.get("body").textContent.includes("Same seed again"));
  fresh.tick(750);
  assert(!fresh.run("audition || running || take.length"));
  assert.equal(fresh.run("progress"), 28672);
  hit("next");
  assert.equal(run("level"), 16);
  hit("play");
  console.log(
    "Cue from bar one, private reference, sweep, pass change, mismatched seed, retry and persistence passed",
  );
}

async function solveMissions() {
  const t = testContext();
  await ready(t);
  const { get, run, tick, window } = t;
  const start = run("score");
  const edit = (s) => run("edit(" + JSON.stringify(s) + ")");
  const hit = (id) => get(id).click();
  const check = (n) => {
    const earned = () => run("progress") & (1 << (n - 1));
    for (let j = 0; j < 50 && !earned(); j++) tick(100);
    assert(earned(), "mission " + n);
    assert(get("guide").textContent.includes("Complete"));
    hit("next");
  };
  await run("start()");
  tick();
  const raised = start.replace("D5", "E5");
  edit(raised);
  hit("launch");
  tick(600);
  check(1);
  const together = raised.replace("E5]", "E5 .]");
  edit(together);
  hit("launch");
  tick(300);
  check(2);
  hit("launch");
  edit(raised);
  tick(300);
  check(3);
  hit("launch");
  hit("cancel");
  check(4);
  let add = raised + "\nharp [D4 . A4]";
  edit(add);
  hit("launch");
  tick(300);
  check(5);
  add += " vol 50";
  edit(add);
  hit("launch");
  tick(300);
  check(6);
  add += " chance 65";
  edit(add);
  hit("launch");
  tick(300);
  check(7);
  add = add.replace("D3", "D3+A3");
  edit(add);
  hit("launch");
  tick(300);
  check(8);
  add = add.replace("] vol", "] step 1/2 vol");
  edit(add);
  hit("launch");
  tick(300);
  check(9);
  hit("record");
  edit(start);
  hit("launch");
  tick(300);
  hit("record");
  check(10);
  hit("dismiss");
  window.open = () => ({ postMessage() {} });
  hit("stage");
  t.click("Open projector");
  assert.equal(run("progress & 1024"), 0);
  window.onmessage({
    origin: window.location.origin,
    source: run("projector"),
    data: "ready",
  });
  check(11);
  hit("takes");
  t.click("▶ Replay");
  await new Promise((resolve) => setImmediate(resolve));
  tick();
  assert.equal(run("progress & 2048"), 0);
  check(12);
  assert(!run("running"));
  assert.equal(run("progress"), 4095);
  assert.equal(get("stars").querySelectorAll("img").length, 12);
  console.log("Original 12 host mission triggers and lantern rewards passed");
}

async function missionBoundaries() {
  const t = testContext();
  await ready(t);
  const { get, run, tick, document, window } = t;
  const hit = (id) => get(id).click();
  const initial = run("score"),
    raised = initial.replace("D5", "E5");
  const edit = (s) => run("edit(" + JSON.stringify(s) + ")");
  const frame = () => run("frame(lastFrame+50)");
  const cell = document.querySelector(".cells button");
  cell.focus();
  cell.dispatchEvent(
    new window.KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" }),
  );
  assert.equal(document.activeElement, cell.nextElementSibling);
  document.activeElement.dispatchEvent(
    new window.KeyboardEvent("keydown", { bubbles: true, key: "ArrowLeft" }),
  );
  assert.equal(document.activeElement, cell);
  await run("start()");
  tick();
  hit("hint");
  frame();
  assert(get("phase").textContent.includes("Chime in 2"));
  hit("hint");
  assert.equal(document.querySelector("#paint .hinted").textContent, "D5");
  assert.equal(document.querySelector(".cells .hinted").textContent, "D5");
  hit("hint");
  assert(get("launch").classList.contains("hinted"));
  edit(raised);
  tick(600);
  frame();
  assert.equal(run("progress"), 0);
  assert(!document.querySelector("#paint .sounding"));
  hit("launch");
  assert(!run("progress"));
  hit("cancel");
  tick(900);
  assert(!run("progress"));
  edit(raised.replace("E5]", "E5] chance 0"));
  hit("launch");
  tick(900);
  assert(!run("progress"));
  hit("play");
  edit(raised);
  await run("start()");
  tick(600);
  assert(!run("progress"));
  hit("launch");
  tick(900);
  assert(!run("progress"));
  hit("retry");
  assert.equal(run("score"), initial);
  assert.equal(run("live.text"), raised);
  hit("undo");
  assert.equal(run("score"), raised);
  hit("play");
  edit(initial);
  await run("start()");
  tick();
  edit(raised);
  hit("launch");
  tick(300);
  assert(!run("progress"));
  tick(300);
  frame();
  assert.equal(run("progress"), 1);
  assert.equal(document.querySelector("#paint .sounding").textContent, "E5");
  assert.equal(document.querySelector(".cells .sounding").textContent, "E5");
  hit("retry");
  tick(900);
  assert(!get("guide").textContent.includes("Complete"));
  assert.equal(run("progress"), 1);
  hit("next");
  hit("hint");
  hit("hint");
  assert(document.querySelector(".more.hinted"));
  hit("hide");
  assert(!document.querySelector(".hinted"));
  edit(raised.replace("E5]", "E5 .]"));
  hit("launch");
  tick(1300);
  assert.equal(run("progress"), 1);
  const fresh = testContext();
  fresh.localStorage.setItem("musik-1", t.localStorage.getItem("musik-1"));
  await ready(fresh);
  assert(fresh.document.querySelector(".lesson").hidden);
  assert.equal(fresh.run("progress"), 1);
  assert.equal(fresh.run("score"), run("score"));
  fresh.get("mission").click();
  fresh.click("2 · Lesson 2");
  assert(!fresh.document.querySelector(".lesson").hidden);
  await fresh.run("start([{text:score,offset:0,span:1}])");
  fresh.tick(400);
  assert.equal(fresh.run("progress"), 1);
  console.log("Confirmed live attack, retry, replay and free-play boundaries");
}

// Repeat the middle missions with different instruments, periods, the Escape
// key and missed beats. Each attempt starts in a clean studio.
async function alternateMissions() {
  const examples = [
    [2, "bell [C4 . . .]\nharp [A4 . B4 . D5 . E5 .] step 1/2"],
    [3, "harp [C5 A4]"],
    [4, "bell [G4 D4]"],
    [5, "bell [G4] at 1.2\nharp [F4 . C5 .]\nhaze [B2 - - - - -]"],
    [6, "haze [C3 -] vol 50 at 1.3"],
    [7, "bell [G4] chance 65"],
  ];
  for (const [number, voices] of examples) {
    const t = testContext();
    await ready(t);
    const { run, get, tick, window, document } = t;
    const hit = (id) => get(id).click();
    hit("mission");
    t.click(number + " · Lesson " + number);
    await run("start()");
    tick();
    const draft = "tempo 120 seed 3\n" + voices;
    run("edit(" + JSON.stringify(draft) + ")");
    hit("launch");
    if (number === 4) {
      const stale = run("queued");
      hit("launch");
      run("node.port.postMessage({cancel:" + stale + "})");
      const target = run("queued");
      assert(target > stale);
      tick(320);
      assert.equal(run("live.id"), target);
      // A cancel packet that arrived after its beat must not be acknowledged.
      run("node.port.postMessage({cancel:live.id})");
      assert.equal(run("live.text"), draft);
    } else hit("cancel");
    tick(400);
    assert.equal(run("progress"), 0);
    hit("retry");
    assert.equal(run("score"), run("starter"));
    hit("undo");
    assert.equal(run("score"), draft);
    hit("launch");
    if (number === 3) {
      get("tempo").value = 104;
      get("tempo").onchange();
    }
    if (number === 4)
      document.dispatchEvent(
        new window.KeyboardEvent("keydown", { key: "Escape" }),
      );
    tick(320);
    if (number === 2 || number === 5) assert.equal(run("progress"), 0);
    tick(2400);
    assert.equal(run("progress"), 1 << (number - 1), "alternate " + number);
    const state = run("[live.text,score].join('|')");
    hit("hide");
    assert.equal(run("[live.text,score].join('|')"), state);
    hit("play");
  }
  console.log(
    "Alternate solutions, missed cues and retry for missions 2–7 passed",
  );
}
async function browseSounds() {
  const t = testContext();
  await ready(t);
  const { get, run, tick, click, document, window, localStorage } = t;
  const sel = (selector) => document.querySelector(selector);
  const hit = (selector) => sel(selector).click();
  const turn = () => new Promise((resolve) => setImmediate(resolve));
  const show = () => run("catalogue()");
  const first = run("score");
  const edit = (value) => run("edit(" + JSON.stringify(value) + ")");
  const change = (s, v) => {
    const el = sel(s);
    el.value = v;
    el.onchange();
  };
  const index = run("Library.index");
  const pack = JSON.parse(file("assets/collections.json"));
  const read = run("read");
  const sample = ["Melody", "Dawn motif", "bell [D5]"];
  for (const bad of [
    ["wrong"],
    ["Other", "Dawn", "glass [E5]"],
    ["Scene", "Demo", "bad"],
    ["Voice", "glass", "glass [C4]"],
    ["Voice", "missing", "glass [C4]"],
  ])
    assert.throws(() => index(pack, ["glass"], [bad], read));
  assert.throws(() => index({ ...pack, version: 3 }, [], [], read));
  assert.throws(() => index(pack, [], [sample, sample], read));
  assert(!run("library"));
  await show();
  assert.equal(run("library.items.length"), 1117);
  click("Melody");
  change('[aria-label="All styles"]', "Ambient");
  change('[aria-label="All lengths"]', "3");
  assert.equal(document.querySelectorAll(".lib-item").length, 15);
  const arrow = (key) =>
    sel(".lib-item[aria-pressed=true]").dispatchEvent(
      new window.KeyboardEvent("keydown", { key }),
    );
  arrow("ArrowDown");
  assert.equal(sel(".lib-title h3").textContent, "Dawn Meltwater");
  arrow("ArrowUp");
  assert.equal(sel(".lib-title h3").textContent, "Dawn Sundial");
  click("Dawn Sundial");
  change(".lib-fit select", "-2");
  assert.equal(sel(".lib-strip").textContent, "D5·G4·C5·");
  assert.equal(sel(".lib-fit small").textContent, "G4 – D5");
  assert(sel(".lib-detail pre").textContent.includes("vol 70 transpose -2"));
  hit(".lib-star");
  hit(".lib-listen");
  await turn();
  assert(tick().some((n) => n !== 0));
  assert(sel(".lib-strip .lit"));
  assert(!run("running || meter || node || id || progress || take.length"));
  tick(1200);
  assert(!run("audition"));
  assert(!sel(".lib-strip .lit"));
  assert.equal(run("score"), first);
  hit(".lib-listen");
  hit(".lib-cancel");
  await turn();
  assert(!run("audition"));
  assert(tick().every((n) => n === 0));
  await show();
  click("★ Favorites");
  assert.equal(sel(".lib-title h3").textContent, "Dawn Sundial");
  hit(".lib-star");
  assert(!sel(".lib-item"));
  click("Chords");
  change(".lib-fit select", "2");
  assert.equal(sel(".lib-strip span").textContent, "B2+D3+F#3");
  hit(".lib-mix input");
  hit(".lib-listen");
  await turn();
  tick();
  assert(run("audition.player"));
  hit(".lib-listen");
  assert(!run("audition"));
  hit(".lib-keep");
  assert(run('score.includes("vol 65 transpose 2")'));
  get("undo").click();
  assert.equal(run("score"), first);
  await show();
  click("Scene");
  change(".lib-fit select", "-2");
  assert.equal(
    sel(".lib-detail pre").textContent.split("transpose -2").length,
    4,
  );
  hit(".lib-layer");
  assert.equal(run("rows.length"), 5);
  assert.equal(run("current.tempo"), 80);
  get("undo").click();
  const raw =
    "# Łódź\r\ntempo 96 seed 58\r\n  glass [D4 . A4] vol 080 at 6.1  # preserve";
  edit(raw);
  await run("catalogue(0)");
  click("bell");
  assert.equal(
    sel(".lib-detail pre").textContent,
    "tempo 96 seed 58\nbell [D4 . A4] vol 080 at 6.1  # preserve",
  );
  hit(".lib-listen");
  await turn();
  assert(tick().some((x) => x !== 0));
  hit(".lib-keep");
  assert.equal(run("score"), raw.replace("glass", "bell"));
  await show();
  click("Melody");
  hit(".lib-layer");
  assert(run("score").startsWith(raw.replace("glass", "bell") + "\r\n"));
  edit("tempo 80\n" + "bell [D4]\n".repeat(12));
  await show();
  assert(sel(".lib-layer").disabled && !sel(".lib-mix"));
  hit(".lib-cancel");
  edit("tempo 80\nbell [");
  await show();
  assert(sel(".lib-layer").disabled);
  assert(sel(".lib-note").textContent.includes("Repair"));
  hit(".lib-cancel");
  edit(first);
  await show();
  hit(".lib-listen");
  await turn();
  run("audition.player.onprocessorerror()");
  assert(sel(".lib-note").textContent.includes("stopped"));
  run('ctx.resume=()=>Promise.reject(Error("device unavailable"))');
  hit(".lib-listen");
  await turn();
  assert(sel(".lib-note").textContent.includes("unavailable"));
  assert(!run("audition"));
  hit(".lib-listen");
  sel("#dialog").oncancel();
  await turn();
  assert(!run("audition"));
  hit(".lib-cancel");
  // Delay the preview's audio device until after a live playback starts.
  await show();
  run(
    "let releaseDevice; ctx.resume=()=>new Promise(resolve=>releaseDevice=resolve)",
  );
  hit(".lib-listen");
  assert(run("audition && !audition.player"));
  hit(".lib-cancel");
  run("ctx.resume=async()=>{}");
  // Compare actual stereo blocks to an independent uninterrupted performance.
  const control = testContext();
  await ready(control);
  await Promise.all([run("start()"), control.run("start()")]);
  run("releaseDevice()");
  await turn();
  assert(!run("audition"));
  assert.deepEqual(tick(1, true), control.tick(1, true));
  const publicFrames = [];
  connectStage(t, publicFrames);
  get("record").click();
  const captured = JSON.parse(run("JSON.stringify(take)"));
  await show();
  click("Melody");
  assert(sel(".lib-listen").disabled);
  assert(!sel(".lib-mix"));
  sel(".lib-listen").onclick();
  assert(!run("audition"));
  hit(".lib-layer");
  for (let i = 0; i < 700; i++)
    assert.deepEqual(tick(1, true), control.tick(1, true));
  // The same live phrase continues for three beats while browsing.
  assert.deepEqual(JSON.parse(run("JSON.stringify(take)")), [
    { ...captured[0], span: 3, endFrame: 108000 },
  ]);
  assert(
    publicFrames.length > 1 &&
      publicFrames.every((frame) => !frame.text.includes("vol 70")),
  );
  assert.equal(run("live.text"), first);
  get("launch").click();
  const queued = run("queued");
  await show();
  sel(".lib-item").dispatchEvent(
    new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
  );
  assert.equal(run("queued"), queued);
  assert(!get("dialog").open);
  tick(300);
  assert.equal(run("live.id"), queued);
  assert.equal(run("take.length"), 2);
  assert(publicFrames.at(-1).text.includes("vol 70"));
  run("stop()");
  control.run("stop()");
  // Lazy requests must not write to a newer modal, including after a failure.
  run(
    'library=null; const realFetch=fetch; fetch=async url=>url.endsWith("/library.json")?{ok:false}:realFetch(url)',
  );
  const pending = show();
  get("files").click();
  await pending;
  assert(!get("body").textContent.includes("Library unavailable"));
  await show();
  assert.equal(document.querySelectorAll(".lib-item").length, 146);
  run(
    'lagoon=null; fetch=async url=>url.endsWith("/lagoon.json")?{ok:false}:realFetch(url)',
  );
  await show();
  assert(get("body").textContent.includes("Lagoon unavailable"));
  click("Melody");
  assert.equal(document.querySelectorAll(".lib-item").length, 264);
  assert(!run("library"));
  run("fetch=realFetch");
  await show();
  assert.equal(run("library.items.length"), 1117);
  change('[aria-label="All collections"]', "Lagoon");
  for (const [tab, count] of [
    ["Voice", 16],
    ["Rhythm", 64],
    ["Scene", 3],
    ["Chords", 8],
    ["Melody", 32],
  ]) {
    click(tab);
    assert.equal(document.querySelectorAll(".lib-item").length, count);
  }
  click("Lagoon Sand Letters");
  change(".lib-fit select", "-2");
  assert.match(
    sel(".lib-detail pre").textContent,
    /transpose -2 every 2 reverse/,
  );
  assert.match(sel(".lib-note").textContent, /10 beats/);
  assert.match(sel(".lib-detail").textContent, /crisp string/);
  sel(".lib-mix input").checked = true;
  const before = run("score");
  hit(".lib-listen");
  await turn();
  const bar = run("Math.ceil(48000 * 60 / read(score).tempo / 128)");
  tick(bar * 5 + 15);
  assert(sel(".lib-strip span:last-child.lit"));
  hit(".lib-cancel");
  assert.equal(run("score"), before);
  localStorage.setItem("musik-favorites-1", "broken");
  await show();
  const storage = Object.getPrototypeOf(localStorage),
    put = storage.setItem;
  storage.setItem = () => {
    throw Error("quota");
  };
  hit(".lib-star");
  assert(sel(".lib-warning").textContent.includes("unavailable"));
  storage.setItem = put;
  console.log(
    "Auditions, key fit, cancellation and unchanged live audio with capture passed",
  );
}

async function setListTests() {
  const t = testContext();
  await ready(t);
  const { run, click, get, document, tick, window } = t;
  const turn = () => new Promise((r) => setImmediate(r));
  const hit = (id) => get(id).click();
  const one = (s) => document.querySelector(s);
  const list = run("SetList"),
    order = run("Order");
  const clip = (text, span = 1) => ({ text, span, offset: 0 });
  const song = (title, ...clips) => ({ title, clips });
  const a = clip("tempo 80\nhaze [D3 - - -] # secret");
  const a2 = clip("tempo 80\nglass [A4 . F5]", 8);
  const b = clip("tempo 120\npluck [D5 . E5]");
  const b2 = clip("tempo 120\nmist [F3 - - -]");
  const c = clip("tempo 96\nbell [C5 D5 E5] step 1/3");
  const bad = clip("tempo 88\nlost_voice [D5]");
  const songs = [
    song("One", a, a2),
    song("Unavailable", bad),
    song("Two", b, b2),
    song("Three", c),
  ];
  assert(list.valid(songs));
  assert(!list.valid([song(" ", a)]));
  assert(!list.valid(Array(25).fill(songs[0])));
  assert(!list.valid([song("Broken", { ...a, span: -1 })]));
  assert(!list.valid([song("Oversize", clip("x".repeat(524288)))]));
  const issue = (first) =>
    list.prepare(song("Test", first), run("read"), run("voices")).error;
  assert.match(issue(bad), /Missing voice lost_voice/);
  assert.match(
    issue(clip("tempo 80\npattern x = lost_voice [A4]\nx")),
    /Missing voice lost_voice/,
  );
  assert.match(issue(clip("tempo 30\nhaze [C5]")), /Tempo/);
  assert.match(issue({ ...a, part: " test for 1 beats * 129" }), /128 passes/);
  assert.match(
    issue({
      ...a,
      part: " test for 1 beats * 100",
      text: a.text + "x".repeat(1500),
    }),
    /128 KiB/,
  );
  const irregular = { ...a, part: " \t!moon from 1 for 1 beats  " };
  assert.equal(order.boundary(order.boundary(irregular)).part, irregular.part);
  assert.equal(order.seek(irregular, 1).part, " \t!moon from 2 for 1 beats  ");
  assert.equal(
    order.detach(irregular, "sky", b.text).part,
    " \t!sky from 1 for 1 beats  ",
  );
  assert.equal(
    order.code(order.parse("song" + irregular.part, [irregular])),
    "song" + irregular.part,
  );

  hit("sets");
  await one(".setDemo").onclick();
  await turn();
  assert(get("body").textContent.includes("3 / 3 playable"));
  assert.equal(run("preflight(setlist[0]).seconds"), 20);
  click("Edit");
  assert.equal(run("take.length"), 2);
  click("Undo order");
  assert.equal(run("take.length"), 0);
  hit("dismiss");
  hit("sets");
  click("+ Draft");
  const input = one('[aria-label="Song 4 name"]');
  input.value = "Original";
  input.onchange();
  one('[aria-label="Move up song 4"]').click();
  assert.equal(run("setlist[2].title"), "Original");
  one('[aria-label="Move down song 3"]').click();
  one('[aria-label="Remove song 4"]').click();
  assert.equal(run("setlist.length"), 3);
  const make = document.createElement.bind(document);
  let chooser;
  document.createElement = (tag) => {
    const el = make(tag);
    if (tag === "input") chooser = el;
    return el;
  };
  async function pick(raw) {
    click("+ File");
    Object.defineProperty(chooser, "files", {
      value: [
        { name: "Watch.musik.json", size: raw.length, text: async () => raw },
      ],
    });
    await chooser.onchange();
  }
  await pick("{");
  assert(get("body").textContent.includes("version 1"));
  await pick(JSON.stringify({ format: 2, score: "" }));
  assert.equal(run("setlist.length"), 3);
  await pick(bad.text);
  assert(one(".setRow:last-of-type .setLaunch").disabled);
  click("Use draft");
  assert(!one(".setRow:last-of-type .setLaunch").disabled);
  await pick(JSON.stringify({ format: 1, score: a.text, take: [b, b2] }));
  assert.equal(run("setlist[4].clips.length"), 2);
  const beforeLagoon = run("score");
  await one(".setLagoon").onclick();
  assert.equal(run("setlist.length"), 8);
  assert.equal(run("score"), beforeLagoon);
  assert(!run("running"));
  assert.equal(run("preflight(setlist[5]).timeline.length"), 4);
  const rename = one('[aria-label="Song 6 name"]');
  rename.value = "My Lagoon";
  rename.onchange();
  await one(".setLagoon").onclick();
  assert.equal(run("setlist[8].title"), "Stillwater");
  assert.equal(run("setlist[5].title"), "My Lagoon");
  one(".setRow:last-of-type button[title='Edit a copy in Timeline']").click();
  assert.equal(run("take.length"), 4);
  assert(run("Order.code(take)").includes("open_water for 6 bars"));
  click("Undo order");
  hit("dismiss");
  hit("sets");
  run("fetch=async()=>{throw Error('offline')}");
  await one(".setDemo").onclick();
  assert(get("body").textContent.includes("connection"));
  run("setlist=Array(24).fill(setlist[0])");
  click("+ Draft");
  assert(get("body").textContent.includes("24 songs"));
  run("setlist=" + JSON.stringify(songs) + ";songDeck();showSets()");
  assert(document.querySelectorAll(".setLaunch")[1].disabled);
  click("Launch");
  await turn();
  hit("record");
  const feed = [];
  const rendered = [];
  const play = (n) => {
    for (let i = 0; i < n; i++) rendered.push(tick(1, true));
  };
  play(1);
  connectStage(t, feed);
  const first = run("live.id");
  assert.equal(run("score"), a.text);
  assert.equal(run("nextSong().title"), "Two");
  run("launchSong(setlist[1])");
  assert(!run("queued"));
  play(280);
  assert.equal(run("live.id"), first);
  // Only 32 output frames until automatic section 2. Override it then cancel.
  hit("nextSong");
  assert(get("nowSong").textContent.includes("Two"));
  hit("cancel");
  play(1);
  assert.equal(run("live.text"), a2.text);
  assert.equal(run("meter.beat"), 1);
  assert.equal(run("meter.local"), 0);
  assert(!JSON.stringify(feed).includes("pluck"));
  one("#songs button:last-child").click();
  document.dispatchEvent(
    new window.KeyboardEvent("keydown", { code: "KeyN", altKey: true }),
  );
  assert.equal(run("versions.size"), 3);
  run("edit('tempo 80\\n# unfinished draft')");
  play(281);
  assert.equal(run("live.text"), b.text);
  assert.equal(run("meter.tempo"), 120);
  assert.equal(run("meter.beat"), 2);
  assert(run("score.includes('unfinished draft')"));
  hit("editLive");
  play(188);
  assert.equal(run("score"), b2.text);
  hit("nextSong");
  play(187);
  assert.equal(run("meter.beat"), 4);
  assert.equal(run("live.text"), c.text);
  play(300);
  assert.equal(run("meter.beat"), 5);
  assert.equal(run("nextSong().title"), "One");
  assert(run("recording && running && !replay"));
  assert(
    !/secret|lost_voice|unfinished|Unavailable/.test(JSON.stringify(feed)),
  );
  hit("record");
  assert.equal(run("take.length"), 5);
  assert(run("validOriginal(take)"));
  const code = run("Order.code(take)");
  assert.equal(
    code,
    "song !p1 for 1 beats, p2 for 1 beats, !p3 for 1 beats, p4 for 1 beats, !p5 for 2 beats",
  );
  click("Song start");
  assert(!run("Order.code(take)").startsWith("song !"));
  click("Undo order");
  assert.equal(run("Order.code(take)"), code);
  click("▶ Replay");
  await turn();
  for (const expected of rendered) assert.deepEqual(tick(1, true), expected);
  tick(200);
  assert(!run("running"));
  hit("sets");
  click("+ Timeline");
  assert.equal(run("setlist[4].clips.length"), 5);
  const restored = testContext();
  restored.localStorage.setItem("musik-1", t.localStorage.getItem("musik-1"));
  await ready(restored);
  assert.equal(restored.run("setlist[4].clips.length"), 5);
  assert.equal(restored.run("Order.code(take)"), code);
  assert(!restored.get("setBar").hidden);
  restored.run(
    "AudioContext.prototype.resume=async()=>{throw Error('Device missing')}",
  );
  restored.get("sets").click();
  await turn();
  assert(restored.get("body").textContent.includes("Audio unavailable"));
  restored.run("AudioContext.prototype.resume=async()=>{}");
  restored.click("Retry audio");
  await turn();
  assert(restored.get("body").textContent.includes("Audio loaded"));
  console.log(
    "Prepared set, offline launch, last-quantum cancellation, private edits and sample-identical multi-tempo replay passed",
  );
}

async function receiptTests() {
  const t = testContext(),
    control = testContext();
  const prior = JSON.parse(file("assets/dusk.musik.json"));
  const text = "tempo 240\nglass [C5 G5] step 1/4";
  t.localStorage.setItem("musik-1", JSON.stringify(prior));
  await Promise.all([ready(t), ready(control)]);
  for (const host of [t, control]) {
    host.run("edit(" + JSON.stringify(text) + ")");
    if (host === t) {
      host.get("record").click();
      host.click("Replace take");
      await new Promise((resolve) => setImmediate(resolve));
    } else await host.run("start()");
    host.tick();
  }
  const { run, get, tick } = t;
  // Block delivery on the UI side, keeping FIFO order and audio uninterrupted.
  const port = run("node.processor.port"),
    deliver = port.postMessage,
    held = [];
  port.postMessage = (d) => held.push(d);
  for (let i = 0; i < 8000; i++)
    assert.deepEqual(tick(1, true), control.tick(1, true));
  assert.equal(held.length, 65);
  assert(held.at(-1).overflow && held.slice(0, -1).every((d) => d.receipt));
  const boundary = held.at(-2).nextFrame;
  port.postMessage = deliver;
  held.forEach(deliver);
  assert(run("running && !recording && !node.processor.outstanding"));
  assert.equal(run("recovered.at(-1).endFrame"), boundary);
  assert.equal(run("recovered[0].span"), boundary / 12000);
  assert.match(get("info").textContent, /missing beat/);
  assert.deepEqual(tick(1, true), control.tick(1, true));
  assert.equal(run("meter.beat"), Math.floor((8001 * 128) / 12000));
  const saved = t.localStorage.getItem("musik-1");
  assert.deepEqual(JSON.parse(saved).take, prior.take);
  const reopened = testContext();
  reopened.localStorage.setItem("musik-1", saved);
  await ready(reopened);
  assert.equal(reopened.run("recovered[0].endFrame"), boundary);
  reopened.get("reviewTake").click();
  reopened.click("Open recovered take");
  assert(reopened.run("original===true && !running"));
  // A discontinuity must also be caught without an overflow message, whether
  // it arrives on a new launch or within one clip.
  for (const launch of [true, false]) {
    const h = testContext();
    await ready(h);
    h.get("record").click();
    await new Promise((resolve) => setImmediate(resolve));
    h.tick();
    const end = h.run("meter.nextFrame");
    if (launch) h.run("launch()");
    const port = h.run("node.processor.port"),
      post = port.postMessage;
    port.postMessage = (d) => {
      if (d.beat === 1) {
        if (launch) d.firstFrame++;
        else d.beat++;
      }
      post(d);
    };
    h.tick(Math.ceil(end / 128));
    assert(h.run("running && !recording && recovered.length===1"));
    assert.equal(h.run("recovered[0].endFrame"), end);
  }
  console.log(
    "Bounded receipts, identical stereo through stalls, missing beats and frame gaps passed",
  );
}

async function arrangementMissions() {
  const t = testContext();
  await ready(t);
  const { run, get, click, tick } = t;
  const hit = (name) => get(name).click();
  const turn = () => new Promise((resolve) => setImmediate(resolve));
  const play = async () => {
    run("timeline()");
    click("▶ Replay");
    await turn();
  };
  const thin = "tempo 240\nhaze [D3 A3]",
    wide = thin + "\nglass [D5 F5]";
  const edit = (text) => run("edit(" + JSON.stringify(text) + ")");
  const order = (text) =>
    run("orderEdit(Order.parse(" + JSON.stringify(text) + ",take))");
  const rules = run("Order");
  const pair = {
    text: thin,
    span: 4,
    offset: 0,
    part: " pulse for 4 beats * 2",
  };
  const [first, second] = rules.split(pair);
  const changed = rules.detach(second, "answer", wide);
  const history = [{ take: [pair] }];
  assert.equal(rules.exception([first, changed], history).index, 1);
  assert.equal(rules.exception([changed, first], history).index, 0);
  assert(!rules.exception([changed, changed], history));
  assert(!rules.exception([first, rules.seek(changed, 1)], history));
  assert(!rules.exception([first], history));
  const full = [first, changed, first];
  const shorter = [first, rules.resize(changed, 2), first];
  assert(rules.trimmed(shorter, full));
  assert(!rules.trimmed(full, shorter));
  assert(!rules.trimmed([rules.resize(first, 2), changed, first], full));
  assert(!rules.trimmed([first, rules.seek(shorter[1], 1), first], full));
  assert(!rules.trimmed([first, { ...shorter[1], text: thin }, first], full));
  run("chooseLesson(16)");
  hit("example");
  await turn();
  tick(1510);
  assert(!run("audition || running || take.length || progress"));
  click("Append practice pair");
  assert(get("body").textContent.includes("Lesson 16"));
  click("Make unique");
  const base = run("take[0].text");
  const change = (text) => {
    edit(text);
    run("timeline()");
    const last = Array.from(t.document.querySelectorAll(".clip")).at(-1);
    Array.from(last.querySelectorAll("button"))
      .find((b) => b.textContent === "Use draft")
      .click();
    assert.equal(run("take.at(-1).text"), text);
  };
  change(base + "\nbell [D5] chance 0 at 1.2");
  await play();
  tick(1510);
  assert(!run("progress || running"));
  assert(get("feedback").textContent);
  change(base + "\nglass [G5] at 1.3");
  await play();
  tick(1100);
  assert(!run("progress"));
  tick(100);
  assert.equal(run("progress"), 1 << 15);
  tick(310);
  hit("next");
  assert(!get("cueFirst").hidden);
  hit("example");
  await turn();
  click("Use starter");
  edit(thin);
  await run("start()");
  tick();
  edit(wide);
  hit("cueFirst");
  hit("cancel");
  tick(94);
  assert.equal(run("progress"), 1 << 15);
  hit("launch");
  tick(94);
  assert.equal(run("progress"), 1 << 15);
  edit(thin);
  hit("cueFirst");
  tick(94);
  edit(wide + " mute");
  hit("cueFirst");
  tick(94);
  assert.equal(run("progress"), 1 << 15);
  edit(wide + "\nbell [G4]");
  hit("cueFirst");
  tick(94);
  assert.equal(run("progress"), 3 << 15);
  hit("play");
  hit("next");
  edit(thin);
  hit("record");
  click("Replace take");
  await turn();
  tick();
  edit(wide);
  hit("launch");
  tick(200);
  edit(thin);
  hit("launch");
  tick(100);
  hit("record");
  assert.deepEqual(Array.from(run("take.map(t=>t.span)")), [1, 2, 1]);
  const before = run("Order.code(take)");
  await play();
  order(before.replace("for 2 beats", "for 1 beats"));
  tick(380);
  assert.equal(run("progress"), 3 << 15);
  await play();
  tick(100);
  hit("play");
  assert.equal(run("progress"), 3 << 15);
  await play();
  tick(100);
  hit("retry");
  tick(190);
  assert.equal(run("progress"), 3 << 15);
  await play();
  tick(290);
  assert.equal(run("progress"), 7 << 15);
  assert.equal(run("original[1].span"), 2);
  const next = testContext();
  next.localStorage.setItem("musik-1", t.localStorage.getItem("musik-1"));
  await ready(next);
  assert(next.run("level===18 && progress===(7<<15)"));
  hit("next");
  assert.equal(run("level"), 1);
  console.log(
    "Detached one-shot, denser section cue, captured trim and interrupted attempts passed",
  );
}

async function recoveryTests() {
  const turn = () => new Promise((resolve) => setImmediate(resolve));
  const key = "musik-1";
  const boot = async (raw) => {
    const t = testContext();
    if (raw != null) t.localStorage.setItem(key, raw);
    await ready(t);
    return t;
  };
  const old = JSON.parse(file("assets/dusk.musik.json"));
  const baseline = JSON.stringify(old);
  const t = await boot(baseline);
  const { run, window, tick, get, click, localStorage } = t;
  const raw = () => localStorage.getItem(key);
  const saved = () => JSON.parse(raw());
  const draft = "tempo 80\r\nglass [A4 . D5]\r\n# café · 東京\r\n";
  const invalid = draft + "bell [";
  const edit = (text) => run("edit(" + JSON.stringify(text) + ")");
  const frames = [];
  connectStage(t, frames);
  assert.equal(raw(), baseline);
  get("hide").click();
  edit(draft);
  get("record").click();
  click("Replace take");
  await turn();
  tick(855);
  assert.deepEqual(saved().take, old.take);
  assert.deepEqual(saved().capture, [
    {
      text: draft,
      beat: 0,
      offset: 0,
      span: 4,
      firstFrame: 0,
      endFrame: 144000,
      sampleRate: 48000,
    },
  ]);
  const revised = draft.replace("D5", "E5");
  edit(revised);
  get("launch").click();
  edit(invalid);
  assert.equal(saved().capture.length, 1);
  tick(300);
  assert.equal(saved().capture.length, 2);
  assert.equal(saved().capture[1].offset, 4);
  assert.equal(saved().score, invalid);
  assert.equal(saved().lastValid, revised);
  tick(300);
  assert.equal(saved().capture[1].span, 1);
  window.dispatchEvent(new window.Event("pagehide"));
  assert.equal(saved().capture[1].span, 2);
  tick(300);
  t.document.dispatchEvent(new window.Event("visibilitychange"));
  assert.equal(saved().capture[1].span, 3);
  const checkpoint = raw();
  const storage = Object.getPrototypeOf(localStorage);
  const put = storage.setItem;
  storage.setItem = () => {
    throw Error("quota");
  };
  const player = run("node");
  tick(1240);
  assert.equal(raw(), checkpoint);
  assert(!get("storageWarning").hidden);
  assert.match(get("info").textContent, /Recording/);
  assert(run("recording && running && meter.beat>=10"));
  assert.equal(run("node"), player);
  assert(frames.at(-1).text.includes("E5"));
  assert(!JSON.stringify(frames).includes("Autosave"));
  const download = async (ctx) => {
    let capture;
    const create = ctx.document.createElement.bind(ctx.document);
    ctx.document.createElement = (tag) => {
      const element = create(tag);
      if (tag === "a")
        element.click = () => {
          capture = fetch(element.href).then((r) => r.text());
        };
      return element;
    };
    return () => capture;
  };
  const exported = await download(t);
  get("rescue").click();
  const copy = JSON.parse(await exported());
  assert.equal(copy.score, invalid);
  assert.equal(copy.take[1].span, run("meter.beat-3"));
  assert(!("progress" in copy));
  get("files").click();
  click("Export previous timeline");
  assert.deepEqual(JSON.parse(await exported()).take, old.take);
  get("dismiss").click();
  get("retrySave").click();
  assert(!get("storageWarning").hidden);
  storage.setItem = put;
  get("retrySave").click();
  assert(get("storageWarning").hidden);
  assert.deepEqual(saved().capture, copy.take);
  assert.deepEqual(saved().take, old.take);
  storage.setItem = () => {
    throw Error("full again");
  };
  edit(invalid + "a");
  assert.equal(get("retrySave").textContent, "Retry save");
  storage.setItem = put;
  edit(invalid);
  assert(!get("storageWarning").hidden);
  assert.equal(get("retrySave").textContent, "Dismiss");
  get("retrySave").click();
  assert(get("storageWarning").hidden);
  get("record").click();
  assert.deepEqual(saved().take, copy.take);
  assert(!saved().capture);
  run("stop()");

  const reopened = await boot(checkpoint);
  const recovered = JSON.parse(checkpoint).capture;
  const fileText = await download(reopened);
  assert(reopened.run("!running && !recording && !node"));
  assert.equal(reopened.run("score"), invalid);
  assert(!reopened.get("recovery").hidden);
  assert.match(reopened.get("recoveryText").textContent, /7 beats/);
  reopened.get("files").click();
  reopened.click("Restore valid draft");
  assert.equal(reopened.run("score"), revised);
  reopened.get("undo").click();
  assert.equal(reopened.run("score"), invalid);
  reopened.get("record").click();
  assert(!reopened.run("recording"));
  reopened.click("Export current project");
  assert.deepEqual(JSON.parse(await fileText()).take, old.take);
  reopened.click("Export recovered take");
  assert.deepEqual(JSON.parse(await fileText()).take, recovered);
  reopened.click("Open recovered take");
  assert(reopened.get("recovery").hidden);
  assert.equal(
    reopened.run("Order.code(take)"),
    "song p1 for 4 beats, p2 from 5 for 3 beats",
  );
  reopened.click("Undo order");
  assert.deepEqual(JSON.parse(reopened.run("JSON.stringify(take)")), old.take);
  assert(!JSON.parse(reopened.localStorage.getItem(key)).capture);
  const discard = await boot(checkpoint);
  discard.get("reviewTake").click();
  discard.run("confirm=()=>false");
  discard.click("Discard interrupted take");
  assert(discard.run("!!recovered"));
  discard.run("confirm=()=>true");
  discard.click("Discard interrupted take");
  assert(!discard.run("recovered"));
  assert.deepEqual(
    JSON.parse(discard.localStorage.getItem(key)).take,
    old.take,
  );

  const fullAtStop = await boot(baseline);
  fullAtStop.get("record").click();
  fullAtStop.click("Replace take");
  await turn();
  fullAtStop.tick(300);
  const lastGood = fullAtStop.localStorage.getItem(key);
  const backend = Object.getPrototypeOf(fullAtStop.localStorage);
  const write = backend.setItem;
  backend.setItem = () => {
    throw Error("full at stop");
  };
  fullAtStop.get("record").click();
  assert.equal(fullAtStop.localStorage.getItem(key), lastGood);
  assert(fullAtStop.run("running && !recording && recovered.length === 1"));
  assert.deepEqual(
    JSON.parse(fullAtStop.run("JSON.stringify(take)")),
    old.take,
  );
  backend.setItem = write;
  fullAtStop.get("dismiss").click();
  fullAtStop.get("retrySave").click();
  const retried = JSON.parse(fullAtStop.localStorage.getItem(key));
  assert.deepEqual(retried.take, old.take);
  assert.equal(retried.capture[0].text, old.score);
  fullAtStop.run("stop()");

  const failed = await boot(baseline);
  failed.run("AudioContext.prototype.resume=async()=>{throw Error('failed')}");
  failed.get("record").click();
  failed.click("Replace take");
  await turn();
  assert(!failed.run("recording || running"));
  assert.deepEqual(JSON.parse(failed.localStorage.getItem(key)).take, old.take);
  const fault = await boot(baseline);
  fault.get("record").click();
  fault.click("Replace take");
  await turn();
  fault.tick(300);
  fault.run("node.onprocessorerror()");
  assert(fault.run("!recording && !running && recovered.length === 1"));
  assert(!fault.get("recovery").hidden);
  const snapshot = JSON.parse(fault.localStorage.getItem(key));
  assert.deepEqual(snapshot.take, old.take);
  assert.equal(snapshot.capture[0].text, old.score);
  const pasted = await boot(baseline);
  const oversized = "[A4]".repeat(4097);
  pasted.run("edit(" + JSON.stringify(oversized) + ")");
  assert.equal(pasted.get("paint").childElementCount, 0);
  const resume = await boot(pasted.localStorage.getItem(key));
  assert.equal(resume.run("score"), oversized);
  assert.equal(resume.run("lastValid"), old.score);
  assert.throws(() =>
    resume.run("loadProject({format:1,score,sections:[],take:[]})"),
  );
  resume.run('edit("glass [D4] # text\\u2028more")');
  assert(resume.get("paint").textContent.includes("more"));
  // Newer or incomplete stores must survive unchanged and be downloadable.
  const future = JSON.stringify(
    { ...old, format: 9, unknown: "keep" },
    null,
    4,
  );
  const locked = await boot(future);
  assert(locked.run("saveBlocked"));
  assert.equal(locked.localStorage.getItem(key), future);
  const original = await download(locked);
  locked.get("files").click();
  locked.click("Download original save");
  assert.equal(await original(), future);
  const broken = await boot(JSON.stringify({ ...old, capture: [{ span: 0 }] }));
  assert(broken.run("saveBlocked"));
  const competing = await boot(baseline);
  competing.localStorage.setItem(key, future);
  competing.run("edit(starter)");
  assert(competing.run("saveBlocked"));
  assert.equal(competing.localStorage.getItem(key), future);
  const denied = testContext();
  denied.run("localStorage={getItem(){throw Error('blocked')}}");
  await ready(denied);
  assert(!denied.get("storageWarning").hidden);
  assert(denied.get("retrySave").hidden);
  // A pending replacement must not append an extra beat at the clip limit.
  const full = await boot();
  await full.run("start()");
  full.tick();
  full.get("record").click();
  full.run(
    "previousTake=[{text:score,offset:0,span:7}];take=Array.from({length:2048},(_,i)=>({...take[0],beat:i}));meter.beat=2048;recordBlock()",
  );
  assert(
    full.run(
      "running && !recording && recovered.length===2048 && recovered.at(-1).span===1 && take.length===1 && take[0].span===7",
    ),
  );
  assert.match(full.get("info").textContent, /Maximum take/);
  assert(full.tick().some((x) => x !== 0));
  full.run(
    "recovered=null;recording=true;previousTake=[];take.at(-1).span=100000;recordBeat()",
  );
  assert(full.run("running && !recording"));
  assert.match(full.get("info").textContent, /Maximum clip/);
  assert(full.run("recovered[0].span === 100000 && take.length===0"));
  assert(
    full.run(`(() => {
    const {timeline} = playPlan(Array(2048).fill(recovered[0]));
    return timeline[0].id !== timeline[2047].id &&
      new Set(timeline.map(c => c.bytes)).size === 1;
  })()`),
  );
  console.log(
    "Interrupted take, draft recovery, failed starts, quota, export, conflicting saves and capture limits passed",
  );
}

// Compare the grid and the ordered score events at twelfth-beat resolution.
// Keep rests, holds and spelling in the controls, and compare sounding pitches
// separately. The worklet tests cover the seeded playback decisions.
function scoreTrace(grid) {
  const events = [];
  const controls = Array.from(grid.rows, (r, i) => {
    r.notes.forEach((n, j) => {
      if (n.pitch >= 0)
        events.push([
          12 * Math.max(0, r.at) + (12 * j) / r.division,
          i,
          ...(n.tones ?? [n.pitch]),
        ]);
    });
    return [
      r.voice,
      r.division,
      r.volume,
      r.fade,
      r.target,
      r.chance,
      r.transpose,
      r.at,
      r.sound,
      r.motion,
      ...r.notes.map((n) => n.text),
    ];
  });
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return [grid.tempo, controls, events];
}
function linkedCorpus(run) {
  const read = run("read");
  const sounds = run("Library").index(
    JSON.parse(file("assets/collections.json")),
    run("voices"),
    [
      ...JSON.parse(file("assets/library.json")),
      ...run("Library").lagoonEntries(JSON.parse(file("assets/lagoon.json"))),
    ],
    read,
  );
  const corpus = Array.from(sounds, (s) =>
    s.type === "Scene" ? s.text : "tempo 80\n" + s.text,
  );
  corpus.push(
    file("assets/start.musik").toString(),
    file("assets/tides.musik").toString(),
    file("assets/lagoon.musik").toString(),
    ...JSON.parse(file("assets/dusk.musik.json")).sections,
  );
  for (const song of JSON.parse(file("assets/lagoon.json")).songs)
    for (const clip of song.clips) corpus.push(clip.text);
  for (const song of JSON.parse(file("assets/night-set.json")))
    for (const clip of song.clips) corpus.push(clip.text);
  for (const raw of corpus) {
    const original = read(raw, true);
    const rows = original.rows;
    const prefix = raw.slice(0, rows[0].start);
    const defs = Array.from(
      rows,
      (r, i) => "pattern p" + i + " = " + raw.slice(r.name, r.close + 1) + "\n",
    ).join("");
    let uses = raw;
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      uses = uses.slice(0, r.name) + "p" + i + uses.slice(r.close + 1);
    }
    const named = prefix + defs + uses.slice(prefix.length);
    const scan = read(named, true);
    assert.deepEqual(scoreTrace(scan), scoreTrace(original));
    let restored = named;
    for (const r of [...scan.rows].reverse()) {
      restored =
        restored.slice(0, r.use) +
        named.slice(r.name, r.close + 1) +
        restored.slice(r.use + r.pattern.id.length);
    }
    assert.equal(prefix + restored.slice(prefix.length + defs.length), raw);
  }
  console.log(
    corpus.length,
    "shipped scores match after naming every layer and restoring the original bytes",
  );
}

async function patternTests() {
  const t = testContext();
  await ready(t);
  const { get, run, tick, click, document } = t;
  const one = (s) => document.querySelector(s);
  const all = (s) => Array.from(document.querySelectorAll(s));
  const set = (el, value) => {
    el.value = value;
    el.oninput?.();
    el.onchange?.();
  };
  const edit = (text) => run("edit(" + JSON.stringify(text) + ")");
  const score = () => run("score");
  const draft =
    "# Łódź · 水\r\ntempo 80 seed 12\r\n  glass \t[C#4 . D5] vol 055  # tail\r\nhaze [D3 - - -]";
  edit(draft);
  one(".name").click();
  click("Name pattern");
  set(one(".patternName input"), "3bad");
  click("Create pattern");
  assert.equal(score(), draft);
  set(one(".patternName input"), "drift");
  const first =
    "# Łódź · 水\r\ntempo 80 seed 12\r\npattern drift = glass \t[C#4 . D5]\r\n  drift vol 055  # tail\r\nhaze [D3 - - -]";
  assert.equal(one(".patternPreview").textContent, first);
  click("Create pattern");
  assert.equal(score(), first);
  assert(!get("links").hidden);
  assert.equal(get("paint").textContent, first.replaceAll("\r", "") + "\n");
  get("undo").click();
  assert.equal(score(), draft);
  get("redo").click();
  one(".name").click();
  click("Add linked layer");
  const twice = score();
  assert.equal((twice.match(/drift vol/g) || []).length, 2);
  assert.equal(all(".patternTag").length, 2);
  all(".row")[1].querySelector(".cells button:nth-child(3)").click();
  assert.equal(all(".linkedFocus").length, 2);
  assert.equal(all(".cells .focus").length, 2);
  assert.match(one(".linkNote").textContent, /all 2 layers/);
  click("E5");
  assert.equal(score(), twice.replace("D5", "E5"));
  assert.equal(run("rows[0].notes[2].text+rows[1].notes[2].text"), "E5E5");
  get("undo").click();
  all(".name")[1].click();
  click("Make unique");
  set(one(".patternName input"), "drift");
  assert.match(one("#body .bad").textContent, /already/);
  set(one(".patternName input"), "answer");
  click("Create copy");
  const detached = score();
  assert(detached.includes("pattern answer = glass \t[C#4 . D5]\r\n"));
  all(".row")[1].querySelector(".cells button:nth-child(3)").click();
  click("E5");
  assert.equal(run("rows[0].notes[2].text+rows[1].notes[2].text"), "D5E5");
  get("undo").click();
  assert.equal(score(), detached);
  get("undo").click();
  assert.equal(score(), twice);
  get("links").click();
  click("Rename");
  set(one(".patternName input"), "new_drift");
  click("Rename all");
  assert.equal(score(), twice.replaceAll("drift", "new_drift"));
  get("undo").click();
  get("links").click();
  click("+ Link drift");
  assert.equal(score(), twice + "\r\ndrift");
  all(".name")[3].click();
  click("↑ Move up");
  assert.equal(run("rows[2].pattern.id"), "drift");
  assert.equal(
    get("source").value.slice(
      get("source").selectionStart,
      get("source").selectionEnd,
    ),
    "drift",
  );
  get("undo").click();
  get("undo").click();
  get("undo").click();
  assert.equal(score(), first);
  one(".name").click();
  click("Remove");
  get("links").click();
  click("Remove unused");
  assert(!score().includes("drift"));
  get("undo").click();
  get("undo").click();
  assert.equal(score(), first);
  const linked =
    "tempo 80\npattern x = glass [A4 - E5] step 1/2 vol 20 to 70 over 8 transpose 7\nx\nx  vol  055  to  0 over  4 at 4.1 # local";
  edit(linked);
  one(".name").click();
  click("Apply");
  assert.equal(score(), linked);
  one(".name").click();
  let selects = all("#body select");
  set(selects[0], "1");
  set(selects[1], "100");
  set(selects[3], "0");
  set(selects[6], "Steady");
  click("Apply");
  assert.equal(
    score(),
    linked.replace("\nx\n", "\nx step 1/1 vol 100 transpose 0\n"),
  );
  assert.equal(run("rows[0].fade"), 0);
  get("undo").click();
  all(".name")[1].click();
  set(all("#body select")[2], "65");
  click("Apply");
  assert.equal(score(), linked.replace("4 at 4.", "4 chance 65 at 4."));
  get("undo").click();
  await run("catalogue(1)");
  click("bell");
  assert.equal(
    one(".lib-detail pre").textContent,
    "tempo 80\nbell [A4 - E5] step 1/2 vol 55 to 0 over 4 transpose 7 at 4.1",
  );
  click("Apply voice");
  assert.equal(score(), linked.replace("glass", "bell"));
  assert(run('rows.every(r=>r.voice==="bell")'));
  edit(draft);
  one(".name").click();
  selects = all("#body select");
  set(selects[6], "Fade");
  set(selects[7], "80");
  const beats = one(".fadeBeats");
  beats.value = 4097;
  click("Apply");
  assert.equal(score(), draft);
  beats.value = 12;
  click("Apply");
  assert.equal(score(), draft.replace("055", "55 to 80 over 12"));
  get("files").click();
  click("Try Afterglow · linked patterns");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(score(), file("assets/drift.musik").toString());
  assert.equal(run("rows[2].fade"), 16);
  get("undo").click();
  assert.equal(score(), draft.replace("055", "55 to 80 over 12"));
  const shape =
    "tempo 80 \tseed  092 # 塔\r\npattern sky = glass [A4+C5\t -   .\tD5 - -]\r\nsky\r\nsky vol 40";
  edit(shape);
  const rotate = (how) => {
    all(".name")[1].click();
    set(one(".transformBox select"), how);
  };
  rotate("Reverse");
  assert(one(".patternPreview").textContent.includes("D5 - - . A4+C5 -"));
  const seed = one(".transformBox input");
  seed.value = 0;
  click("Apply");
  assert.equal(score(), shape);
  seed.value = 14;
  click("Apply");
  assert.equal(
    score(),
    shape
      .replace("092", "14")
      .replace("A4+C5\t -   .\tD5 - -", "D5\t -   -\t. A4+C5 -"),
  );
  get("undo").click();
  assert.equal(score(), shape);
  rotate("Rotate left");
  click("Apply");
  assert.equal(
    score(),
    shape.replace("A4+C5\t -   .\tD5 - -", ".\t D5   -\t- A4+C5 -"),
  );
  rotate("Rotate right");
  click("Apply");
  assert.equal(score(), shape);
  edit(linked);
  rotate("Reverse");
  one(".transformBox input").value = 8;
  click("Apply");
  assert.equal(
    score(),
    linked.replace("80", "80 seed 8").replace("A4 - E5", "E5 A4 -"),
  );
  edit("tempo 80\nglass [A4]vol 20");
  one(".name").click();
  click("Name pattern");
  set(one(".patternName input"), "star");
  click("Create pattern");
  assert.equal(score(), "tempo 80\npattern star = glass [A4]\nstar vol 20");

  // Each compiled use has its own phase and overrides, but one source token.
  edit(linked);
  const frames = [];
  connectStage(t, frames);
  await run("start()");
  tick(20);
  run("frame(200)");
  assert(run("rows[0].notes[0].token===rows[1].notes[0].token"));
  assert(one("#paint .sounding"));
  assert(!frames.at(-1).text.includes("local"));
  assert(frames.at(-1).text.includes("vol 20 to 70 over 8"));
  get("record").click();
  const revised = linked.replace("E5", "F5");
  edit(revised);
  assert(!frames.at(-1).text.includes("F5"));
  get("launch").click();
  edit(revised.replace("pattern x", "pattern invalid"));
  assert(get("launch").disabled);
  tick(280);
  assert(frames.at(-1).text.includes("F5"));
  assert(!frames.at(-1).text.includes("invalid"));
  get("record").click();
  assert.equal(run("take[0].text"), linked);
  assert.equal(run("take[1].text"), revised);
  get("dismiss").click();
  get("play").click();
  const demo = JSON.parse(file("assets/dusk.musik.json"));
  run("loadProject(" + JSON.stringify(demo) + ")");
  get("takes").click();
  const before = one(".song").value;
  const bloom = demo.take[1].text;
  const pass = all(".sectionLinks input").find(
    (el) => el.type === "number" && el.max === "2",
  );
  const group = pass.closest(".sectionLinks");
  const detach = group.querySelectorAll("button")[1];
  pass.value = 3;
  detach.click();
  assert.equal(one(".song").value, before);
  pass.value = 2;
  detach.click();
  assert.equal(
    one(".song").value,
    "song dusk for 3 bars, bloom for 6 bars, p1 for 6 bars, dusk for 3 bars",
  );
  assert.equal(run("take[2].text"), bloom);
  assert.equal(run("Order.expand(take).reduce((a,t)=>a+t.span,0)"), 72);
  get("dismiss").click();
  edit(bloom.replace("A5", "C6"));
  get("takes").click();
  all(".clip")[2]
    .querySelectorAll("button")
    .forEach((el) => {
      if (el.textContent === "Use draft") el.click();
    });
  assert.equal(run("take[1].text"), bloom);
  assert.equal(run("take[2].text"), bloom.replace("A5", "C6"));
  click("Undo order");
  click("Undo order");
  assert.equal(one(".song").value, before);
  const id = one(".sectionLinks input");
  set(id, "bloom");
  assert(one(".sectionLinks button").disabled);
  set(id, "bad-name");
  assert(one(".sectionLinks button").disabled);
  set(id, "night");
  click("Rename section");
  assert.equal(one(".song").value, before.replaceAll("dusk", "night"));
  click("Undo order");
  assert.equal(one(".song").value, before);
  const repeated = {
    part: "  !echo from 8 for 4 beats * 5  ",
    span: 4,
    offset: 7,
    text: first,
  };
  const order = run("Order");
  assert.throws(() => order.unique(repeated, 6, "new_echo"));
  for (let n = 1; n <= 5; n++) {
    const split = order.unique(repeated, n, "new_echo");
    const expanded = order.expand(split);
    assert.equal(expanded.length, 5);
    expanded.forEach((c, j) => {
      assert.equal(c.text, first);
      assert.equal(c.offset, 7);
      assert(order.term(c.part).entry);
      assert.equal(order.term(c.part).name, j + 1 === n ? "new_echo" : "echo");
    });
  }
  // Compare a live seeded fade, a private change and a beat launch with a
  // second, freshly booted worklet replaying the persisted arrangement.
  const recorded = testContext();
  await ready(recorded);
  const example = file("assets/drift.musik")
    .toString()
    .replace(
      "vol 60",
      "vol 60 wave square env 20 300 65 800 low 900 25 pan -30 delay 375 35 30 room 40 move cutoff 300 2300 8 sine move room 0 80 4 ease move pan -70 70 6 triangle every 2 shuffle pick 0 7 12",
    );
  recorded.run("edit(" + JSON.stringify(example) + ")");
  await recorded.run("start()");
  recorded.get("record").click();
  const audio = [],
    events = [];
  const trace = (e) => [
    e.state(2),
    e.state(3),
    e.state(4),
    e.state(6),
    e.state(8),
    e.state(9),
    e.state(10),
    e.state(11),
  ];
  const liveEngine = recorded.run("node.processor.e");
  for (let i = 0; i < 4700; i++) {
    if (i === 210)
      recorded.run(
        'edit(score.replace("over 16","over 8").replace("seed 19","seed 33").replace("E5 .","G5 .").replace("low 900","high 1200").replace("35 30","45 50"))',
      );
    if (i === 310) recorded.get("launch").click();
    audio.push(recorded.tick(1, true));
    events.push(trace(liveEngine));
  }
  recorded.get("record").click();
  const replay = testContext();
  replay.localStorage.setItem(
    "musik-1",
    recorded.localStorage.getItem("musik-1"),
  );
  await ready(replay);
  assert.equal(replay.run("take.length"), 2);
  assert.equal(replay.run("take[1].offset"), 2);
  replay.get("takes").click();
  replay.click("▶ Replay");
  await new Promise((resolve) => setImmediate(resolve));
  const replayEngine = replay.run("node.processor.e");
  for (const [i, block] of audio.entries()) {
    assert.deepEqual(replay.tick(1, true), block);
    assert.deepEqual(trace(replayEngine), events[i]);
  }

  console.log(
    "Named and independent patterns, fades, private launches and single-pass timeline changes passed",
  );
}

async function automationTests() {
  const t = testContext();
  await ready(t);
  const { get, run, tick, click, document, window } = t;
  const one = (selector) => document.querySelector(selector);
  const open = (row = 2) => {
    one(".row:nth-child(" + row + ") .name").click();
    click("Automation");
  };
  const input = (name) =>
    Array.from(document.querySelectorAll(".automation label")).find(
      (l) => l.firstChild.textContent === name,
    ).lastElementChild;
  const set = (name, value) => {
    const el = input(name);
    assert(!el.disabled, name);
    el.value = value;
    el.dispatchEvent(new window.Event("input", { bubbles: true }));
  };
  const prefix =
    "# Łódź\r\ntempo 80 seed 0029\r\npattern p = glass [A4+C5 - . D5]\r\np\r\np vol 055";
  const rules =
    "\tpick  0 +07 -12  move  pan -070 +80 08 sine\tevery  2 reverse";
  const comment = "  # move level 1 1 1 ease · ł\r\n";
  const raw = prefix + rules + comment;
  run("edit(" + JSON.stringify(raw) + ")");
  open();
  assert.equal(input("From").value, "-70");
  assert.equal(one(".passList .changed span").textContent, "Pass 2");
  click("Apply");
  assert.equal(run("score"), raw);
  open();
  set("Beats", 4097);
  assert(one(".soundActions .primary").disabled);
  click("Room");
  assert.equal(input("From").value, "-70");
  set("Beats", 6);
  set("Pitch choices · st", "0 1.5");
  assert(one(".soundHint.bad").textContent.includes("eight"));
  assert(!one(".passList div"));
  set("Pitch choices · st", "0 7 -12");
  click("Room");
  set("Curve", "line");
  const plot = one(".autoPlot");
  plot.getBoundingClientRect = () => ({
    top: 0,
    left: 0,
    width: 100,
    height: 100,
  });
  plot.setPointerCapture = () => {};
  plot.hasPointerCapture = () => true;
  plot.onpointerdown({ clientX: 0, clientY: 120 });
  plot.onpointermove({ clientY: 50 });
  plot.onlostpointercapture();
  plot.onpointerdown({ clientX: 80, clientY: -20 });
  assert.equal(input("From").value, "50");
  assert.equal(input("To").value, "100");
  click("Listen");
  await new Promise((resolve) => setImmediate(resolve));
  assert(tick(6).some((x) => x !== 0));
  click("Stop preview");
  assert.equal(run("score"), raw);
  click("Apply");
  const revised = raw
    .replace("-070 +80 08 sine", "-070 +80 6 sine")
    .replace("reverse", "reverse move room 50 100 16 line");
  assert.equal(run("score"), revised);
  assert.equal(run("rows[0].motion"), "");
  assert(!run("modifiers(rows[1])").includes("ł"));
  get("undo").click();
  assert.equal(run("score"), raw);
  open();
  click("Clear rules");
  click("Apply");
  assert.equal(run("score"), prefix + comment);
  open();
  set("Curve", "triangle");
  one(".autoPlot").getBoundingClientRect = plot.getBoundingClientRect;
  one(".autoPlot").setPointerCapture = () => {};
  one(".autoPlot").onpointerdown({ clientX: 50, clientY: 50 });
  assert.equal(input("To").value, "632");
  click("Level");
  set("Curve", "ease");
  set("Beats", 1);
  set("Transform", "skip");
  set("Every N passes", 6);
  assert.equal(one(".passList .changed").textContent, "Pass 6Skip");
  set("Seed · whole score", 74);
  click("Minor");
  click("Apply");
  assert.equal(
    run("score"),
    prefix.replace("0029", "74") +
      " move cutoff 320 632 8 triangle move level 25 100 1 ease every 6 skip pick 0 3 7 10" +
      comment,
  );
  one(".row:nth-child(2) .name").click();
  const play = Array.from(document.querySelectorAll(".settings select")).find(
    (s) => s.parentElement.firstChild.textContent === "Play",
  );
  play.value = "Once";
  click("Apply");
  assert(get("body").textContent.includes("Remove the pass transform"));
  get("dismiss").click();
  run('edit("tempo 80\\nglass [C4] at 1.2 move level 0 70 4 line")');
  open(1);
  assert(input("Transform").disabled);
  assert.equal(document.querySelectorAll(".passList div").length, 1);
  click("Apply");
  get("files").click();
  click("Try Lagoon · ambient ensemble");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(run("score"), file("assets/lagoon.musik").toString());
  get("files").click();
  click("Try Tidal Lights · automation");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(run("score"), file("assets/tides.musik").toString());
  await run("start()");
  tick();
  open();
  assert(one(".soundActions button").disabled);
  set("Transform", "rotate");
  click("Apply");
  assert(run("live.text.includes('shuffle') && score.includes('rotate')"));
  get("launch").click();
  tick(300);
  assert(run("live.text.includes('rotate')"));
  get("play").click();
  console.log(
    "Automation curves, draggable endpoints, pass preview, layered edits and Launch passed",
  );
}

async function soundTests() {
  const t = testContext();
  await ready(t);
  const { get, run, tick, click, document, window } = t;
  const one = (selector) => document.querySelector(selector);
  const open = (row = 2) => {
    one(".row:nth-child(" + row + ") .name").click();
    click("Sound & effects");
  };
  const set = (name, value) => {
    const el = Array.from(document.querySelectorAll(".soundPanel label")).find(
      (l) => l.firstChild.textContent === name,
    ).lastElementChild;
    assert(!el.disabled, name);
    el.value = value;
    el.dispatchEvent(new window.Event("input", { bubbles: true }));
  };
  const prefix =
    "# Łódź\r\ntempo 80 seed 12\r\npattern p = glass [A4 . D5]\r\np\r\np vol 055";
  const comment = "  # low 50 50 · secret\r\n";
  const fx =
    "  wave  saw env 10  300 50 900\tlow 0880 40 pan + 030 delay 375 35 025 room 20 solo";
  const raw = prefix + fx + comment;
  run("edit(" + JSON.stringify(raw) + ")");
  open();
  click("Apply sound");
  assert.equal(run("score"), raw);
  open();
  set("Feedback · %", 86);
  assert(one(".soundActions .primary").disabled);
  assert(one(".soundHint").textContent.includes("85"));
  set("Feedback · %", 40);
  click("Listen");
  await new Promise((resolve) => setImmediate(resolve));
  assert(tick(2).some((x) => x !== 0));
  assert(run("audition && !running && !take.length"));
  click("Stop preview");
  assert(!run("audition"));
  assert.equal(run("score"), raw);
  click("Apply sound");
  const revised = raw.replace("375 35 025", "375 40 25");
  assert.equal(run("score"), revised);
  assert.equal(run("rows[0].sound"), "");
  assert(!run("modifiers(rows[1])").includes("secret"));
  assert(run("modifiers(rows[1])").endsWith("delay 375 40 25 room 20 solo"));
  one(".row:nth-child(2) .name").click();
  one(".settings select").value = 2;
  click("Apply");
  assert.equal(run("score"), revised.replace("vol", "step 1/2 vol"));
  get("undo").click();
  get("undo").click();
  assert.equal(run("score"), raw);
  open();
  click("Reset");
  click("Apply sound");
  assert.equal(run("score"), prefix + comment);
  open();
  set("Waveform", "square");
  set("Shape", "env");
  set("Attack · ms", 25);
  set("Filter", "high");
  set("Cutoff · Hz", 470);
  set("Stereo", "pan");
  set("Pan · L / R", -70);
  set("Echo", "delay");
  set("Room · %", 45);
  set("Channel", "mute");
  click("Apply sound");
  assert.equal(
    run("score"),
    prefix +
      " wave square env 25 240 65 800 high 470 20 pan -70 delay 375 35 25 room 45 mute" +
      comment,
  );
  open();
  set("Channel", "solo");
  click("Apply sound");
  assert(run("score").endsWith("45 solo" + comment));
  get("files").click();
  click("Try Night Harbour · sound design");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(run("score"), file("assets/harbor.musik").toString());
  await run("start()");
  tick();
  open(1);
  assert(one(".soundActions button").disabled);
  set("Cutoff · Hz", 2000);
  click("Apply sound");
  assert(run("live.text.includes('low 780') && score.includes('low 2000')"));
  get("launch").click();
  tick(300);
  assert(run("live.text.includes('low 2000')"));
  get("play").click();
  console.log(
    "Sound controls, audition, invalid feedback, private mix, undo and Launch passed",
  );
}

async function timelineTests() {
  const t = testContext();
  await ready(t);
  const { document, window, run, get, tick, click, localStorage } = t;
  const one = (s) => document.querySelector(s);
  const all = (s) => document.querySelectorAll(s);
  const demo = JSON.parse(file("assets/dusk.musik.json"));
  run("loadProject(" + JSON.stringify(demo) + ")");
  get("takes").click();
  const order = () => one(".song").value;
  const initial = order();
  const key = (el, key) =>
    el.dispatchEvent(
      new window.KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
      }),
    );
  const rule = run("Order");
  assert.throws(() => rule.move(demo.take, -1, 0));
  assert.throws(() => rule.split(demo.take[0], 12));
  assert.throws(() => rule.split(demo.take[1], 0));
  assert.equal(rule.split(demo.take[0], 3)[1].offset, 3);
  assert.throws(() => rule.split(rule.seek(demo.take[0], 10000000), 1));
  key(all(".segment")[2], "ArrowLeft");
  key(document.activeElement, "ArrowLeft");
  assert.equal(
    order(),
    "song dusk for 3 bars, dusk for 3 bars, bloom for 6 bars * 2",
  );
  assert.equal(document.activeElement, one(".segment"));
  const go = (node, x) => {
    node.setPointerCapture = () => {};
    node.hasPointerCapture = () => true;
    node.releasePointerCapture = () => {};
    node.onpointerdown({
      button: 0,
      pointerId: 3,
      isPrimary: true,
      clientX: 0,
    });
    node.onpointermove({ pointerId: 3, clientX: x });
  };
  go(one(".adjustbeats"), -96);
  assert.equal(one(".adjustbeats").textContent, "4 beats");
  assert.equal(run("take[0].span"), 12);
  one(".adjustbeats").onpointercancel();
  assert.equal(one(".adjustbeats").textContent, "12 beats");
  go(one(".adjustbeats"), -96);
  key(one(".adjustbeats"), "Escape");
  assert(get("dialog").open);
  assert.equal(run("pastOrders.length"), 2);
  go(one(".adjustbeats"), -96);
  one(".adjustbeats").onpointerup({ pointerId: 3 });
  assert.equal(
    order(),
    "song dusk for 1 bars, dusk for 3 bars, bloom for 6 bars * 2",
  );
  key(one(".adjustpasses"), "ArrowRight");
  key(document.activeElement, "ArrowRight");
  assert.equal(run("Order.expand(take).length"), 6);
  one(".splitPoint input").value = 1;
  click("Split");
  assert.equal(
    order(),
    "song dusk for 1 bars * 1, dusk for 1 bars * 2, dusk for 3 bars, bloom for 6 bars * 2",
  );
  click("Undo order");
  key(one(".adjustpasses"), "ArrowLeft");
  key(document.activeElement, "ArrowLeft");
  one(".splitPoint input").value = 3;
  click("Split");
  assert.equal(run("take[1].offset"), 3);
  assert.equal(run("take[1].span"), 1);
  click("↓");
  assert.equal(run("take[0].offset"), 3);
  click("↑");
  one(".adjustbeats").click();
  assert.equal(document.activeElement, one('[aria-label="Duration in beats"]'));
  one(".adjustpasses").click();
  assert.equal(document.activeElement, one(".trim input[max='256']"));
  const restored = testContext();
  restored.localStorage.setItem("musik-1", localStorage.getItem("musik-1"));
  await ready(restored);
  restored.get("takes").click();
  assert.equal(restored.run("Order.code(take)"), order());
  one(".song").value = "song bad";
  one(".song").oninput();
  assert(one(".arrange").disabled);
  click("Undo order");
  assert.equal(order(), "song bad");
  click("Revert");
  while (run("pastOrders.length")) click("Undo order");
  assert.equal(order(), initial);
  get("dismiss").click();
  await run("start()");
  tick(3);
  const first = run("live.id");
  get("takes").click();
  one(".song").value = "song bloom from 21 for 1 beats, dusk for 1 beats";
  one(".song").oninput();
  click("Apply order");
  click("Launch timeline");
  get("record").click();
  assert(!run("recording"));
  get("cancel").click();
  tick(15);
  assert.equal(run("versions.size"), 1);
  assert.equal(run("live.id"), first);
  get("takes").click();
  click("Launch timeline");
  get("takes").click();
  click("Undo order");
  assert.equal(order(), initial);
  tick(240);
  assert.equal(run("live.id"), first);
  tick(30);
  assert.equal(run("meter.local"), 20);
  assert.equal(run("live.text"), demo.sections[1]);
  tick(281);
  assert.equal(run("meter.local"), 0);
  assert.equal(run("live.text"), demo.sections[0]);
  tick(290);
  assert(!run("running"));
  console.log(
    "Private timeline gestures, exact splits, reload, cancellation and next-beat arrangement launch passed",
  );
}

async function tests() {
  await receiptTests();
  await arrangementMissions();
  await timelineTests();
  await automationTests();
  await soundTests();
  await patternTests();
  await recoveryTests();
  await setListTests();
  await checkDisplay();
  await browseSounds();
  await alternateMissions();
  await missionBoundaries();
  await evolvingMissions();
  await solveMissions();
  const t = testContext();
  await ready(t);
  const { document, window, get, run, click, tick } = t;
  const el = get("source");
  const draft = () => run("score");
  const init = draft();
  const input = (s) => {
    el.value = s;
    el.oninput();
  };
  const hit = (id) => get(id).click();
  const key = (k) =>
    document.dispatchEvent(
      new window.KeyboardEvent("keydown", { key: k, ctrlKey: true }),
    );
  assert.equal(run("rows.length"), 2);
  assert(run('read("x".repeat(16500)).error'));
  const raw =
    "# Łódź\r\ntempo 80  \r\nhaze [D3 - - -]   # a\r\nglass [A4 . D5]";
  const projectGrid = run("read");
  const named = document.querySelector.bind(document);
  const custom =
    "# Łódź\r\ntempo 80\r\nbell [A4]\tvol   055  chance 100  # vol 12";
  run("edit(" + JSON.stringify(custom) + ")");
  named(".name").click();
  const params = Array.from(document.querySelectorAll("#body select"));
  params[3].value = 12;
  params[4].value = "Once";
  params[4].onchange();
  named(".placement input").value = 6;
  click("Apply");
  assert.equal(draft(), custom.replace("100  #", "100 transpose 12 at 6.1  #"));
  const changed = draft();
  const track = projectGrid(changed).rows[0];
  assert.equal(track.at, 20);
  assert.equal(track.transpose, 12);
  const slotAt = run("slotAt");
  assert.deepEqual(
    [0, 19.75, 20, 20.99, 21, 44].map((pos) => slotAt(track, pos)),
    [-1, -1, 0, 0, -1, -1],
  );
  assert.equal(run("modifiers(rows[0])"), " vol 55 transpose 12 at 6.1");
  assert.equal(named(".placement-tag").textContent, "At 6.1 · +12 st");
  named(".name").click();
  click("Apply");
  assert.equal(draft(), changed);
  named(".name").click();
  named(".placement select").value = "Loop";
  named(".placement select").onchange();
  click("Apply");
  assert.equal(draft(), changed.replace(" at 6.1", ""));
  hit("undo");
  assert.equal(draft(), changed);
  named(".cells button").click();
  click("Build chord");
  click("C4");
  click("C4");
  const octave = named('select[aria-label="Octave"]');
  octave.value = 5;
  octave.onchange();
  click("E5");
  click("F5");
  click("G5");
  assert(named("button[aria-pressed=false]").disabled);
  named(".tones button").click();
  click("Apply chord");
  assert.equal(draft(), changed.replace("A4", "E5+F5+G5"));
  named(".cells button").click();
  click("Edit chord");
  click("D5");
  click("Apply chord");
  assert.equal(draft(), changed.replace("A4", "E5+F5+G5+D5"));
  hit("undo");
  hit("undo");
  assert.equal(draft(), changed);
  named(".cells button").click();
  click("x Trigger");
  assert.equal(draft(), changed.replace("A4", "x"));
  hit("undo");
  const fit = run("patternFit");
  const demo = JSON.parse(file("assets/dusk.musik.json"));
  const box = document.createElement("div");
  fit(box, projectGrid(demo.sections[1]).rows, demo.take[1], 12, 2);
  assert(box.textContent.includes("Song 9.1, 15.1"));
  assert.equal(run("initialSpan")(projectGrid(demo.sections[1]).rows), 24);
  assert.equal(
    run("initialSpan")(
      projectGrid("tempo 80\nbell [A4 A4] step 1/2 at 2.4").rows,
    ),
    8,
  );
  const fitText = (text, offset, span) => {
    const el = document.createElement("div");
    fit(el, projectGrid("tempo 80\n" + text).rows, { offset, span }, 0, 1);
    return el.textContent;
  };
  assert(fitText("bell [A4 . C4]", 0, 8).includes("2 cycles + 2 cells"));
  assert(fitText("bell [A4 . C4]", 1, 3).includes("2 cells from 2 + 1 cell"));
  assert(fitText("bell [A4] at 6.1", 0, 8).includes("Outside clip"));
  assert(fitText("bell [A4 . D4] at 1.1", 1, 2).includes("Starts before clip"));
  hit("files");
  click("Restore first loop");
  linkedCorpus(run);
  let seed = 137;
  function whitespace() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return [" ", "   ", "\t", "\t  "][seed >>> 30];
  }
  for (let i = 0; i < 10000; i++) {
    const ending = i % 2 ? "\r\n" : "\n";
    const text =
      "# Łódź 🔊 " +
      i +
      ending +
      ending +
      "tempo" +
      whitespace() +
      "80" +
      ending +
      whitespace() +
      "glass" +
      whitespace() +
      "[" +
      whitespace() +
      "A4" +
      whitespace() +
      "." +
      whitespace() +
      "D5" +
      whitespace() +
      "]" +
      whitespace() +
      "transpose " +
      ((i % 25) - 12) +
      whitespace() +
      "at " +
      (1 + (i % 17)) +
      "." +
      ((i % 4) + 1) +
      whitespace() +
      "move pan -70 70 " +
      (1 + (i % 4096)) +
      whitespace() +
      ["line", "ease", "sine", "triangle"][i % 4] +
      whitespace() +
      "pick 0 7 " +
      ((i % 25) - 12) +
      whitespace() +
      "# coda " +
      (i % 3 ? ending : "");
    const named = text
      .replace(
        "glass",
        "pattern wind_" + i + whitespace() + "=" + whitespace() + "glass",
      )
      .replace(
        "]",
        "] vol 0 to " +
          (i % 101) +
          " over " +
          ((i % 4096) + 1) +
          ending +
          "wind_" +
          i +
          ending +
          "wind_" +
          i,
      );
    const shared = projectGrid(named, true);
    assert.equal(shared.rows.length, 2);
    const { start, end } = shared.rows[1].notes[2];
    const variation = named.slice(0, start) + "F#5" + named.slice(end);
    const rescan = projectGrid(variation);
    assert(
      rescan.rows.every(
        (r) =>
          r.notes[2].text === "F#5" &&
          r.fade === (i % 4096) + 1 &&
          r.target === i % 101,
      ),
    );
    const back =
      variation.slice(0, start) +
      "D5" +
      variation.slice(rescan.rows[0].notes[2].end);
    assert.equal(back, named);
    const [a, b] = shared.rows;
    const expanded =
      named.slice(0, a.pattern.line) +
      named.slice(a.name, a.pattern.end) +
      ending +
      named.slice(a.name, a.pattern.end) +
      named.slice(b.use + b.pattern.id.length);
    assert.deepEqual(
      scoreTrace(projectGrid(expanded, true)),
      scoreTrace(projectGrid(back, true)),
    );
    const grid = projectGrid(text);
    assert.equal(grid.tempo, 80);
    assert.equal(grid.rows[0].transpose, (i % 25) - 12);
    assert.equal(grid.rows[0].at, 4 * (i % 17) + (i % 4));
    const cell = grid.rows[0].notes[2];
    assert.equal(cell.text, "D5");
    const update = text.slice(0, cell.start) + "E5" + text.slice(cell.end);
    assert.equal(update, text.replace("D5", "E5"));
    const again = projectGrid(update).rows[0].notes[2];
    assert.equal(again.text, "E5");
    assert.equal(
      update.slice(0, again.start) + "D5" + update.slice(again.end),
      text,
    );
  }
  console.log("10,000 literal and 10,000 linked edits round-tripped");
  run("edit(" + JSON.stringify(raw) + ")");
  input(el.value.replace("D5", "E5"));
  assert.equal(draft(), raw.replace("D5", "E5"));
  key("z");
  assert.equal(draft(), raw);
  for (let i = 0; i < 10; i++) {
    run("build();paint()");
    assert.equal(draft(), raw);
  }
  hit("redo");
  const select = (s) => document.querySelector(s);
  select(".handle").click();
  click("↓ Move down");
  assert(draft().endsWith("haze [D3 - - -]   # a"));
  selectAll(".handle")[1].click();
  click("↑ Move up");
  function selectAll(s) {
    return document.querySelectorAll(s);
  }
  const handle = select(".handle");
  handle.ondragstart({ dataTransfer: { setData() {} } });
  const ev = { preventDefault() {} };
  selectAll(".row")[1].ondragover(ev);
  selectAll(".row")[1].ondrop(ev);
  handle.ondragend();
  assert(draft().includes("glass [A4 . E5]\r\nhaze"));
  hit("undo");
  select(".name").click();
  click("Duplicate");
  assert.equal(run("rows.length"), 3);
  select(".name").click();
  click("Remove");
  select(".name").click();
  const sliders = selectAll("select");
  sliders[0].value = 2;
  sliders[1].value = 50;
  sliders[2].value = 65;
  click("Apply");
  assert(draft().includes("step 1/2 vol 50 chance 65   # a"));
  select(".name").click();
  click("Change voice");
  await new Promise((resolve) => setImmediate(resolve));
  click("bell");
  click("Apply voice");
  assert(draft().includes("bell ["));
  select(".more").click();
  click("· Rest");
  assert(draft().includes("- .]"));
  select(".cells button").click();
  click("Insert rest after");
  assert(draft().includes("[D3 - - - . ."));
  select(".cells button:nth-child(5)").click();
  click("— Hold");
  select(".cells button:nth-child(5)").click();
  click("Remove cell");
  select(".cells button").click();
  select("select").value = "5";
  select("select").onchange();
  click("E5");
  assert(draft().includes("E5"));
  get("tempo").value = 93;
  get("tempo").onchange();
  assert(draft().includes("tempo 93"));
  hit("studio");
  hit("help");
  hit("dismiss");
  hit("about");
  hit("dismiss");
  hit("hide");
  hit("mission");
  click("2 · Lesson 2");
  hit("next");
  assert.equal(run("level"), 3);
  hit("library");
  click("Melody");
  const q = select("input[type=search]");
  q.value = "Dawn";
  q.oninput();
  select(".list button").click();
  click("Layer");
  assert.equal(run("rows.length"), 3);
  hit("files");
  click("Restore first loop");
  assert.equal(draft(), init);
  hit("takes");
  click("＋ Save section");
  click("Section 1");
  hit("takes");
  click("＋ Save section");
  click("+ 4 beats");
  click("+ 4 beats");
  click("↑");
  const size = select('input[aria-label="Duration in beats"]');
  size.value = 2;
  size.onchange();
  click("Repeat");
  assert.equal(run("Order.expand(take).length"), 3);
  click("Split");
  assert.equal(run("take.length"), 3);
  click("Split");
  assert.equal(run("take[1].offset"), 1);
  click("Update all p1");
  click("Undo order");
  click("Undo order");
  click("Redo order");
  click("Undo order");
  const setLine = (value) => {
    const line = select(".song");
    line.value = value;
    line.oninput();
    click("Apply order");
  };
  setLine("song unknown for 1 beats");
  assert(get("body").textContent.includes("Unknown phrase"));
  setLine("song p1 for 3 bars,  p1 for 6 bars * 2, p1 for 3 bars");
  assert.equal(run("Order.expand(take).reduce((a,t)=>a+t.span,0)"), 72);
  assert.equal(
    select(".song").value,
    "song p1 for 3 bars,  p1 for 6 bars * 2, p1 for 3 bars",
  );
  click("Undo order");
  const timing = selectAll(".trim input");
  timing[0].value = 3;
  timing[1].value = 4;
  click("Set timing");
  assert(select(".song").value.includes("p1 from 3 for 2 beats * 4"));
  select(".trim input").value = 8;
  click("Set timing");
  assert(select(".song").value.includes("p1 from 8 for 2 beats * 4"));
  click("Undo order");
  click("Undo order");
  click("Use draft");
  assert.equal(run("take[0].span"), 2);
  click("×");
  hit("dismiss");
  await run("start([{text:'bad',offset:0,span:1}])");
  assert(!run("running"));
  await run("start()");
  run("node.onprocessorerror()");
  assert(!run("running"));
  await run("start()");
  assert(tick().some((x) => x !== 0));
  document.dispatchEvent(
    new window.KeyboardEvent("keydown", { code: "Digit1", altKey: true }),
  );
  assert(run("queued"));
  assert.equal(get("status").textContent, "Queued · 01.2");
  hit("cancel");
  get("deck").querySelector("button").click();
  assert(run("queued"));
  hit("cancel");
  window.open = () => null;
  hit("stage");
  click("Open projector");
  assert(get("body").textContent.includes("Allow pop-ups"));
  hit("dismiss");
  run("frame(100)");
  hit("motion");
  run("frame(200)");
  input("tempo 80\nhaze [");
  assert(get("launch").disabled);
  assert(select(".cells button").disabled);
  hit("undo");
  input(el.value.replace("D5", "E5"));
  key("Enter");
  assert(run("queued"));
  hit("cancel");
  assert(!run("queued"));
  hit("launch");
  input(el.value.replace("E5", "F5"));
  tick(300);
  assert(run('live.text.includes("E5") && score.includes("F5")'));
  const messages = [];
  connectStage(t, messages);
  hit("stage");
  assert(messages.at(-1).black);
  run("projector.closed=true;frame(300)");
  connectStage(t, messages);
  assert(messages.at(-1).black);
  hit("stage");
  assert(!messages.at(-1).black);
  assert(!messages.at(-1).text.includes("F5"));
  hit("record");
  click("Replace take");
  hit("launch");
  tick(300);
  hit("record");
  assert.equal(run("take.length"), 2);
  click("▶ Replay");
  await new Promise((r) => setImmediate(r));
  tick(300);
  assert(run('live.text.includes("F5")'));
  tick(300);
  assert(!run("running"));
  hit("takes");
  click("Launch");
  await new Promise((r) => setImmediate(r));
  tick();
  hit("play");
  hit("files");
  const create = document.createElement.bind(document);
  let chooser, exported;
  document.createElement = (tag) => {
    const node = create(tag);
    if (tag === "input") {
      chooser = node;
      node.click = () => {};
    }
    if (tag === "a")
      node.click = () => {
        exported = node.download;
      };
    return node;
  };
  click("Export project");
  assert(exported.endsWith("json"));
  click("Import project");
  const project = JSON.stringify({
    format: 1,
    score: init,
    sections: [],
    take: [],
  });
  Object.defineProperty(chooser, "files", {
    value: [{ size: 1024, text: async () => project }],
  });
  await chooser.onchange();
  assert.equal(draft(), init);
  hit("files");
  click("Import project");
  await chooser.onchange();
  assert(get("body").textContent.includes("Unable to open"));
  hit("dismiss");
  const stage = testContext(true);
  await ready(stage);
  const port = { postMessage() {} };
  stage.window.onmessage({
    origin: stage.window.location.origin,
    source: stage.run("opener"),
    data: "stage",
    ports: [port],
  });
  port.onmessage({ data: messages.find((m) => m.text?.includes("E5")) });
  assert(stage.get("skytext").textContent.includes("E5"));
  assert(stage.get("skytext").querySelector("mark.active"));
  const broken = testContext();
  const backup = JSON.stringify({ score: init, sections: ["bad"], take: [] });
  broken.localStorage.setItem("musik-1", backup);
  await ready(broken);
  assert.equal(broken.run("score"), init);
  assert.equal(broken.localStorage.getItem("musik-1"), backup);
  assert(broken.run("saveBlocked"));
  // Match OpenSpec's partial-phrase capture at 80 BPM. One quantum is 128 frames.
  const jam = testContext();
  await ready(jam);
  const demo20 = JSON.parse(file("assets/moonrise.musik.json"));
  const [base, revision, bloom] = demo20.sections;
  jam.run("edit(" + JSON.stringify(base) + ")");
  jam.get("record").click();
  await new Promise((resolve) => setImmediate(resolve));
  const signal = [],
    events20 = [];
  let blocks = 0,
    playback = false;
  function until(beat) {
    const target = Math.ceil((beat * 36000) / 128) + 1;
    for (; blocks < target; blocks++) {
      const context = playback ? reopened : jam;
      const stereo = context.tick(1, true);
      if (blocks >= 5625) continue;
      const e = context.run("node?.processor.e");
      const events = e && [2, 3, 4, 5, 6, 7, 8, 9].map((n) => e.state(n));
      if (!playback) {
        signal.push(stereo);
        events20.push(events);
      } else if (blocks < 5624) {
        assert.deepEqual(stereo, signal[blocks]);
        assert.deepEqual(events, events20[blocks]);
      } else {
        // A finite replay fades out over its final 128 frames.
        for (const [i, channel] of stereo.entries())
          assert.deepEqual(
            channel,
            signal[blocks][i].map((x, j) => (x * (128 - j)) / 128),
          );
      }
    }
  }
  until(6);
  jam.run("launch(" + JSON.stringify(revision) + ")");
  until(8);
  jam.run('launch();$("cancel").click()');
  until(11);
  jam.run("launch(" + JSON.stringify(bloom) + ",true)");
  until(19.8);
  jam.get("record").click();
  until(20);
  const capture = JSON.parse(jam.run("JSON.stringify(take)"));
  assert.deepEqual(
    capture.map((c) => [c.span, c.offset, c.text]),
    [
      [7, 0, base],
      [5, 7, revision],
      [8, 0, bloom],
    ],
  );
  assert.equal(
    jam.run("Order.code(take)"),
    "song p1 for 7 beats, p2 from 8 for 5 beats, p3 for 8 beats",
  );
  for (const s of [
    "",
    "song p1 for 0 beats",
    "song p1 for 1 bars * 257",
    "song p1 from 0 for 1 beats",
    "song p1",
  ]) {
    assert.throws(() => jam.run("Order.parse(" + JSON.stringify(s) + ",take)"));
  }
  const namedCapture = capture.map((t, i) =>
    jam.run("Order").detach(t, ["dusk", "dusk_2", "bloom"][i], t.text),
  );
  assert.deepEqual(JSON.parse(JSON.stringify(namedCapture)), demo20.take);
  const saved = jam.localStorage.getItem("musik-1");
  const reopened = testContext();
  reopened.localStorage.setItem("musik-1", saved);
  await ready(reopened);
  reopened.get("takes").click();
  assert.equal(reopened.run("Order.code(take)"), jam.run("Order.code(take)"));
  // Erase the entire working order and restore the performance after reload.
  const archived = jam.run("Order.code(take)");
  for (let i = 0; i < 3; i++)
    jam.document.querySelector('[aria-label="Remove clip 1"]').click();
  const takeExport = jam.run("JSON.stringify(project())");
  const logged = JSON.parse(takeExport);
  assert(!logged.take.length);
  assert.equal(logged.original[1].revision, true);
  assert.equal(logged.original[1].beat, 7);
  assert.deepEqual(
    logged.original.map((t) => [t.firstFrame, t.endFrame]),
    [
      [0, 252000],
      [252000, 432000],
      [432000, 720000],
    ],
  );
  const bad = JSON.parse(takeExport);
  bad.original[1].beat = 8;
  assert(!jam.run("validProject(" + JSON.stringify(bad) + ")"));
  const back = testContext();
  back.localStorage.setItem("musik-1", jam.localStorage.getItem("musik-1"));
  await ready(back);
  back.get("takes").click();
  const journal = back.document.querySelector(".played");
  journal.open = true;
  journal.ontoggle();
  assert.match(
    journal.textContent,
    /8–12 · Revision · p2 from 8 · 80 BPM · seed 17/,
  );
  assert.equal(journal.querySelectorAll("pre")[1].textContent, revision);
  back.click("Restore original");
  assert.equal(back.run("Order.code(take)"), archived);
  back.click("Undo order");
  assert.equal(back.run("take.length"), 0);
  back.click("Redo order");
  assert.equal(back.run("Order.code(take)"), archived);
  reopened.run("loadProject(" + takeExport + ")");
  reopened.get("takes").click();
  reopened.click("Restore original");
  reopened.click("▶ Replay");
  playback = true;
  await new Promise((resolve) => setImmediate(resolve));
  blocks = 0;
  for (let i = 0; i < 20; i++) {
    until(i);
    assert.equal(reopened.run("meter.local"), i < 12 ? i : i - 12);
    assert.equal(
      reopened.run("live.text"),
      i < 7 ? base : i < 12 ? revision : bloom,
    );
  }
  until(20);
  assert(!reopened.run("running"));
  reopened.get("files").click();
  reopened.click("Open Moonrise · 15 s");
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(
    reopened.run("Order.code(take)"),
    "song dusk for 7 beats, dusk_2 from 8 for 5 beats, bloom for 8 beats",
  );
  assert(reopened.document.querySelector(".played"));
  console.log("20-beat capture, offset, persistence and replay passed");
  console.log("Editor and worklet checks passed");
}
module.exports = { testContext, ready };
if (require.main === module)
  tests().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
