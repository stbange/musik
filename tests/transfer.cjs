// Exercise a real project download, then import into a fresh touch context.
// Both browsers use the published project format and independent storage.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const url = process.env.MUSIK_URL || "http://localhost:3000/";
const draft =
  "tempo 137 seed 71\nlagoon_pearl [D4 . A4] pick 0 0 12\n# original · café";
async function download(page, name) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#dialog").getByText(name, { exact: true }).click(),
  ]);
  const chunks = [];
  for await (const chunk of await file.createReadStream()) chunks.push(chunk);
  return Buffer.concat(chunks);
}
// Optionally pass the real download through the SDL host before mobile import.
function throughDesktop(buffer) {
  const fs = require("node:fs");
  const path = require("node:path");
  const folder = fs.mkdtempSync(
    path.join(require("node:os").tmpdir(), "musik-test-"),
  );
  const file = path.join(folder, "input.musik.json");
  const out = path.join(folder, "output.musik.json");
  try {
    fs.writeFileSync(file, buffer);
    require("node:child_process").execFileSync(
      process.env.MUSIK_NATIVE_HOST,
      ["--roundtrip", file, out],
      {
        env: {
          ...process.env,
          SDL_VIDEO_DRIVER: "offscreen",
          SDL_AUDIO_DRIVER: "dummy",
          XDG_DATA_HOME: folder,
          MESA_SHADER_CACHE_DISABLE: "true",
        },
        timeout: 30000,
      },
    );
    const data = fs.readFileSync(out);
    const before = JSON.parse(buffer),
      after = JSON.parse(data);
    for (const key of ["score", "sections", "setlist", "original"])
      assert.deepEqual(after[key], before[key]);
    assert.deepEqual(
      after.take,
      before.take.map(({ part, text, span, offset, revision }) => ({
        part,
        text,
        span,
        offset,
        ...(revision ? { revision } : {}),
      })),
    );
    console.log(
      "Browser download opened and re-exported by the native SDL host",
    );
    return data;
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
}
async function test(browser) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForSelector("#play:enabled");
  await page.fill("#source", draft);
  await page.click("#record");
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem("musik-1")).capture?.[0].span >= 4,
  );
  const revision = draft.replace("71", "33").replace("A4", "F4");
  await page.fill("#source", revision);
  await page.click("#launch");
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem("musik-1")).capture?.length === 2,
  );
  await page.click("#record");
  await page.click('.clip button:text("Repeat")');
  const edited = await page.locator(".song").inputValue();
  await page.getByText("＋ Save section", { exact: true }).click();
  await page.click("#dismiss");
  await page.click("#play");
  await page.click("#sets");
  await page.getByText("+ Timeline", { exact: true }).click();
  await page.click("#dismiss");
  await page.click("#files");
  const buffer = await download(page, "Export project");
  const project = JSON.parse(buffer);
  assert.equal(project.original.length, 2);
  assert.deepEqual(project.sections, [revision]);
  assert.deepEqual(project.setlist[0].clips, project.take);
  const [first, second] = project.original;
  assert.equal(first.text, draft);
  assert.equal(second.text, revision);
  assert.equal(first.firstFrame, 0);
  assert.equal(
    first.endFrame,
    Math.ceil((first.span * first.sampleRate * 60) / 137),
  );
  assert.equal(first.endFrame, second.firstFrame);
  await page.close();

  const touch = await browser.newPage({
    viewport: { width: 360, height: 700 },
    isMobile: true,
    hasTouch: true,
  });
  touch.on("pageerror", (e) => errors.push(e.message));
  await touch.goto(url);
  await touch.waitForSelector("#play:enabled");
  await touch.tap("#files");
  const [pick] = await Promise.all([
    touch.waitForEvent("filechooser"),
    touch.tap('button:text("Import project")'),
  ]);
  touch.once("dialog", (d) => d.accept());
  await pick.setFiles({
    name: "set.musik.json",
    mimeType: "application/json",
    buffer: process.env.MUSIK_NATIVE_HOST ? throughDesktop(buffer) : buffer,
  });
  await touch.waitForSelector("#dialog", { state: "hidden" });
  assert.equal(await touch.locator("#source").inputValue(), revision);
  await touch.tap("#takes");
  assert.equal(await touch.locator(".song").inputValue(), edited);
  await touch.tap(".played > summary");
  await touch.waitForSelector(".receipts summary");
  assert.match(
    await touch.locator(".receipts").innerText(),
    /137 BPM · seed 33/,
  );
  const saved = JSON.parse(await download(touch, "Export original"));
  assert.deepEqual(saved.take, project.original);
  await touch.tap('button:text("Restore original")');
  const restored = await touch.locator(".song").inputValue();
  assert.equal(restored, "song" + first.part + "," + second.part);
  await touch.tap('button:text("Undo order")');
  assert.equal(await touch.locator(".song").inputValue(), edited);
  await touch.tap("#dismiss");
  await touch.tap("#play");
  await touch.waitForSelector('#status:text("Playing")');
  await touch.tap("#takes");
  await touch.tap(".launchOrder");
  await touch.waitForSelector('#status:text("Private draft")');
  await touch.waitForSelector('#status:text("Stopped")');
  await touch.reload();
  await touch.waitForSelector("#play:enabled");
  await touch.tap("#takes");
  assert.equal(await touch.locator(".song").inputValue(), edited);
  assert.deepEqual(errors, []);
  console.log(
    "137 BPM capture, desktop export, touch import, original, undo and beat launch passed",
  );
}
// Set MUSIK_NATIVE_TAKE to the export produced by the Linux platform test.
async function nativeTake(browser, path) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForSelector("#play:enabled");
  await page.click("#files");
  const [pick] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.click('button:text("Import project")'),
  ]);
  page.once("dialog", (d) => d.accept());
  await pick.setFiles(path);
  await page.waitForSelector("#dialog", { state: "hidden" });
  assert.match(await page.inputValue("#source"), /café "x"/);
  await page.click("#takes");
  assert.equal(
    await page.inputValue(".song"),
    "song p1 for 2 beats, p2 from 3 for 2 beats, p3 for 2 beats",
  );
  await page.click(".played > summary");
  const original = JSON.parse(await download(page, "Export original"));
  assert.deepEqual(
    original.take.map((c) => [c.span, c.firstFrame, c.endFrame]),
    [
      [2, 0, 42044],
      [3, 42044, 78044],
      [2, 78044, 138044],
    ],
  );
  await page.click('button:text("▶ Replay")');
  await page.waitForSelector('#status:text("Playing")');
  await page.waitForSelector('#status:text("Stopped")');
  assert.deepEqual(errors, []);
  await page.close();
  console.log(
    "Native take opened in browser with correct score, trim and frame ranges",
  );
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    await test(browser);
    if (process.env.MUSIK_NATIVE_TAKE)
      await nativeTake(browser, process.env.MUSIK_NATIVE_TAKE);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
