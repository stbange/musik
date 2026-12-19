// Feed the SDL recording through the actual editor, AudioWorklet processor
// and Wasm mixer. Use a second studio to perform the same hour independently.
const { testContext, ready } = require("./editor.cjs");
const fs = require("node:fs");
const assert = require("node:assert/strict");
async function run(input, output) {
  const imported = JSON.parse(fs.readFileSync(input, "utf8"));
  assert.equal(imported.original.length, 202);
  const a = testContext(),
    b = testContext();
  await Promise.all([ready(a), ready(b)]);
  assert(b.run("loadProject(" + JSON.stringify(imported) + ")"));
  await b.run("start(Order.expand(Order.materialize(take)))");
  a.run(
    "setlist=" +
      fs.readFileSync("docs/assets/night-set.json", "utf8") +
      ";songDeck()",
  );
  await a.run("launchSong(setlist[0])");
  a.get("record").click();
  assert(a.run("recording"));
  const live = a.run("node.processor"),
    replay = b.run("node.processor");
  assert.equal(new Set(replay.pending.timeline.map((d) => d.bytes)).size, 6);
  const stereo = () => [[new Float32Array(128), new Float32Array(128)]];
  const x = stereo(),
    y = stereo(),
    frames = 3600 * 48000,
    change = 35 * 48000;
  for (let i = 0; i < frames; i += 128) {
    if (i > 0 && i % change === 0 && i <= 100 * change)
      a.run("launchSong(setlist[" + ((i / change) % 3) + "])");
    assert(live.process([], x));
    const more = replay.process([], y);
    assert.equal(more, i + 128 < frames);
    if (!more) break;
    for (let k = 0; k < 2; k++)
      for (let j = 0; j < 128; j++)
        if (x[0][k][j] !== y[0][k][j])
          assert.fail("Replay mismatch at frame " + (i + j));
    if (i === 64 * change) {
      const stored = JSON.parse(a.localStorage.getItem("musik-1"));
      assert.equal(stored.capture.length, 129);
      const reboot = testContext();
      reboot.localStorage.setItem("musik-1", JSON.stringify(stored));
      await ready(reboot);
      assert(
        reboot.run(
          "!running && !recording && recovered.length===129 && !saveBlocked",
        ),
      );
      assert.deepEqual(
        JSON.parse(reboot.run("JSON.stringify(recovered)")),
        stored.capture,
      );
    }
  }
  a.run("endTake()");
  const project = JSON.parse(a.run("JSON.stringify(project())"));
  assert.equal(project.original, true);
  assert.deepEqual(project.take, imported.original);
  assert.deepEqual(project.setlist, imported.setlist);
  fs.writeFileSync(output, JSON.stringify(project), { flag: "wx" });
  console.log(
    "Browser replay matched both live channels up to the stop fade. All 202 recording receipts matched SDL.",
  );
}
// Also exercise the actual import picker and a late edit when a running
// site is supplied. The hour of PCM is compared in the offline test above.
async function browserCheck(input) {
  const { chromium } = require("playwright");
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(process.env.MUSIK_URL);
    await page.waitForSelector("#play:enabled");
    await page.click("#files");
    const [picker] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.click('button:text("Import project")'),
    ]);
    page.once("dialog", (dialog) => dialog.accept());
    await picker.setFiles(input);
    await page.waitForSelector("#dialog", { state: "hidden" });
    await page.click("#takes");
    const clips = page.getByLabel("Duration in beats", { exact: true });
    await clips.first().waitFor();
    assert.equal(await clips.count(), 202);
    await clips.nth(200).fill("7");
    await clips.nth(200).press("Tab");
    await page.waitForFunction(
      () => JSON.parse(localStorage.getItem("musik-1")).take[200].span === 7,
    );
    await page.reload();
    // The private draft deliberately contains an unfinished edit. The
    // timeline must still replay the last acknowledged music.
    await page.waitForSelector("#message.bad");
    assert(await page.isDisabled("#play"));
    await page.click("#takes");
    assert.equal(await clips.nth(200).inputValue(), "7");
    await page.click(".played > summary");
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.click('button:text("Export original")'),
    ]);
    const archived = JSON.parse(fs.readFileSync(await file.path(), "utf8"));
    const original = JSON.parse(fs.readFileSync(input, "utf8")).original;
    assert.deepEqual(
      archived.take.map(({ part, ...receipt }) => receipt),
      original,
    );
    await page.click('button:text("▶ Replay")');
    await page.waitForSelector(
      '#status:text("Playing"), #status:text("Private draft")',
    );
    assert.deepEqual(errors, []);
    console.log(
      "Chromium reopened the edit at clip 201 and exported all 202 original receipts.",
    );
  } finally {
    await browser.close();
  }
}
// Invoke with a Linux Release build of check_host. Keep user preferences
// and generated recordings isolated, including across process restarts.
async function rehearsal(host) {
  assert(
    process.platform === "linux" && host,
    "Usage on Linux: node tests/full_set.cjs build/check_host",
  );
  const { spawnSync } = require("node:child_process");
  const dir = fs.mkdtempSync(require("node:os").tmpdir() + "/musik-show-");
  const input = dir + "/desktop.json",
    output = dir + "/web.json";
  function desktop(mode, file) {
    const r = spawnSync(host, [mode, file], {
      encoding: "utf8",
      env: {
        ...process.env,
        SDL_VIDEO_DRIVER: "offscreen",
        SDL_AUDIO_DRIVER: "dummy",
        MESA_SHADER_CACHE_DISABLE: "true",
        XDG_DATA_HOME: dir,
      },
    });
    if (r.error) throw r.error;
    const report = r.stdout + r.stderr;
    console.log(report.trim());
    assert.equal(r.status, 0);
    const match = report.match(/PCM (\d+)/);
    assert(match);
    return match[1];
  }
  try {
    const live = desktop("--full-set", input);
    if (process.env.MUSIK_URL) await browserCheck(input);
    await run(input, output);
    assert.equal(desktop("--replay-set", output), live);
    console.log("The desktop mix survived both transfers and a fresh process.");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const test =
  process.argv[2] === "--browser"
    ? browserCheck(process.argv[3])
    : rehearsal(process.argv[2]);
test.catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
