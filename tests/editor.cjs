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
    _draw() {},
    ccall(name, ret, types, args) {
      if (name !== "setup") return 1;
      buffer.write(args[0] + "\0", e.input());
      return e.setup(e.input(), args[1]);
    },
    cwrap: (name) =>
      name === "lesson"
        ? (n, i) => "Lesson " + n
        : (ptr) => {
            const pos = e.parse(ptr);
            return buffer.toString("utf8", pos, buffer.indexOf(0, pos));
          },
  };
  let playerClass, player;
  class Worklet {
    constructor(ctx, name, options) {
      player = new playerClass(options);
      this.port = {
        postMessage: (data) => player.port.onmessage({ data }),
        close() {},
      };
      player.port.postMessage = (data) => this.port.onmessage({ data });
    }
    connect() {}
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
    confirm: () => true,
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
  for (const name of ["player.js", "app.js"])
    vm.runInContext(file(name).toString(), context, {
      filename: path.resolve("docs", name),
    });
  const tick = (n = 1) => {
    const out = [[new Float32Array(128), new Float32Array(128)]];
    for (let i = 0; i < n; i++) player.process([], out);
    return out[0][0];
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
async function tests() {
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
  run("edit(" + JSON.stringify(raw) + ")");
  input(el.value.replace("D5", "E5"));
  assert.equal(draft(), raw.replace("D5", "E5"));
  key("z");
  assert.equal(draft(), raw);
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
  click("bell");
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
  click("Use draft");
  assert.equal(run("take[0].span"), 2);
  click("×");
  hit("dismiss");
  await run("start()");
  assert(tick().some((x) => x !== 0));
  run("frame(100)");
  hit("motion");
  run("frame(200)");
  input("tempo 80\nhaze [");
  assert(get("launch").disabled);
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
  window.open = () => ({ postMessage: (m) => messages.push(m) });
  hit("stage");
  hit("stage");
  assert(messages.at(-1).black);
  hit("stage");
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
  stage.window.onmessage({
    origin: stage.window.location.origin,
    source: stage.run("opener"),
    data: messages.find((m) => m.text.includes("E5")),
  });
  assert(stage.get("skytext").textContent.includes("E5"));
  console.log("Editor and worklet checks passed");
}
tests().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
