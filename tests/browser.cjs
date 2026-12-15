const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const url = process.env.MUSIK_URL || "http://localhost:3000/";
async function test(browser, mobile) {
  const page = await browser.newPage({
    viewport: mobile
      ? { width: 360, height: 640 }
      : { width: 1400, height: 940 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Measure the actual output of the worklet in an independent analyser.
  await page.addInitScript(() => {
    const original = AudioWorkletNode.prototype.connect;
    AudioWorkletNode.prototype.connect = function (destination) {
      const meter = this.context.createAnalyser();
      original.call(this, meter);
      window.signalLevel = () => {
        const data = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(data);
        return Math.max(...data.map(Math.abs));
      };
      return original.call(this, destination);
    };
  });
  page.setDefaultTimeout(12000);
  await page.goto(url);
  const click = async (selector) =>
    mobile ? page.tap(selector) : page.click(selector);
  await page.waitForSelector("#play:enabled");
  await page.waitForSelector(".row");
  assert.equal(await page.locator(".row").count(), 2);
  const code = page.locator("#source");
  const initial = await code.inputValue();
  await click("#play");
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  await click(".row:nth-child(2) .cells button:nth-child(3)");
  await page.getByRole("button", { name: "E5", exact: true }).click();
  assert.equal(await code.inputValue(), initial.replace("D5", "E5"));
  await page.waitForSelector('#status:text("Private draft")');
  if (mobile) await click("#launch");
  else await page.keyboard.press("Control+Enter");
  await page.waitForSelector('#status:text("Playing")');
  await page.waitForSelector('#guide:text("Complete")');
  await click("#undo");
  assert.equal(await code.inputValue(), initial);
  await code.fill("tempo 80\nhaze [");
  await page.waitForSelector("#message.bad");
  assert(await page.isDisabled("#launch"));
  await page.waitForFunction(() => window.signalLevel() > 0.001);
  await click("#undo");
  await click("#record");
  await page.waitForTimeout(1000);
  await click("#launch");
  await page.waitForSelector('#status:text("Playing")');
  await click("#record");
  assert(await page.getByText("Captured arrangement").isVisible());
  await page.getByText("▶ Replay").click();
  await page.waitForSelector('#status:text("Stopped")');
  await click("#play");
  await click("#takes");
  await page.getByText("＋ Save section", { exact: true }).click();
  await click("#dismiss");
  await code.fill(initial.replace("D5", "G5"));
  if (mobile) await click("#deck .cue");
  else await page.keyboard.press("Alt+1");
  assert.equal(await code.inputValue(), initial);
  await page.waitForSelector('#status:text("Playing")');
  const [stage] = await Promise.all([
    page.waitForEvent("popup"),
    click("#stage"),
  ]);
  await stage.waitForSelector('#skytext:has-text("glass")');
  await stage.waitForSelector("#skytext mark");
  assert(!(await stage.locator("#skytext").innerText()).includes("#"));
  await code.fill(initial.replace("D5", "F5"));
  await page.waitForTimeout(900);
  assert(!(await stage.locator("#skytext").innerText()).includes("F5"));
  await click("#launch");
  await stage.waitForSelector('#skytext:has-text("F5")');
  await stage.close();
  await click("#play");
  await click("#library");
  await page.getByText("Scene", { exact: true }).click();
  await page.getByText("Dawn Rise", { exact: true }).click();
  await page.waitForSelector('#message:text("Ready")');
  const saved = await code.inputValue();
  await page.reload();
  await page.waitForSelector("#play:enabled");
  assert.equal(await code.inputValue(), saved);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await click("#files");
  page.once("dialog", (d) => d.accept());
  await page.getByText("Open Dusk & Bloom · 54 s").click();
  await page.waitForSelector(".clip");
  assert.equal(await page.locator(".clip").count(), 3);
  const order = page.locator(".song");
  const original = await order.inputValue();
  assert.equal(
    original,
    "song dusk for 3 bars, bloom for 6 bars * 2, dusk for 3 bars",
  );
  await page.getByText("Split", { exact: true }).nth(1).click();
  assert.equal(await page.locator(".clip").count(), 4);
  await page.getByText("Undo order", { exact: true }).click();
  assert.equal(await order.inputValue(), original);
  await order.fill("song bloom from 21 for 1 beats, dusk for 1 beats");
  await page.getByText("Apply order").click();
  await page.getByText("▶ Replay").click();
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  await page.waitForSelector('#status:text("Stopped")');
  await page.reload();
  await page.waitForSelector("#play:enabled");
  await click("#takes");
  assert.equal(
    await order.inputValue(),
    "song bloom from 21 for 1 beats, dusk for 1 beats",
  );
  if (!mobile) {
    await page.route("**/scripts/mission.lua", (route) =>
      route.fulfill({ body: "function mission() while true do end end" }),
    );
    await page.route("**/assets/library.json", (route) =>
      route.fulfill({ status: 404, body: "missing" }),
    );
    await page.reload();
    await page.waitForSelector("#play:enabled");
    assert.equal(await page.locator("#title").textContent(), "Free play");
    await click("#play");
    await page.waitForFunction(() => window.signalLevel?.() > 0.001);
    await click("#play");
    await page.waitForSelector('#status:text("Stopped")');
  }
  assert.deepEqual(errors, []);
  console.log(mobile ? "Touch" : "Desktop", "passed");
  await page.close();
}
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    await test(b, false);
    await test(b, true);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
