const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const url = process.env.MUSIK_URL || "http://localhost:3000/";
async function rehearse(browser, mobile) {
  const page = await browser.newPage({
    viewport: mobile
      ? { width: 360, height: 720 }
      : { width: 1200, height: 800 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Simulate an editor which can't acknowledge reports. Keep commands and
  // real audio moving and deliver the delayed acknowledgements in order.
  if (!mobile)
    await page.addInitScript(() => {
      const connect = AudioWorkletNode.prototype.connect;
      AudioWorkletNode.prototype.connect = function (destination) {
        const port = this.port,
          send = port.postMessage.bind(port),
          held = [];
        port.postMessage = (data) => {
          if (window.stalled && data.ack) return held.push(data);
          if (data.resumeReports) {
            window.backlog = held.length;
            window.stalled = false;
            for (const packet of held) send(packet);
          }
          send(data);
        };
        return connect.call(this, destination);
      };
    });
  await page.goto(url);
  const hit = (selector) =>
    mobile ? page.tap(selector) : page.click(selector);
  const button = (name) => hit('#dialog button:text-is("' + name + '")');
  const saved = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem("musik-1")));
  const done = () => page.waitForSelector('#guide:has-text("Complete")');
  const stopped = () => page.waitForSelector('#status:has-text("Stopped")');
  await page.waitForSelector("#play:enabled");
  const source = page.locator("#source");
  const before = await source.inputValue();
  await hit("#mission");
  await button("16 · One exception");
  await hit("#example");
  assert.equal(await source.inputValue(), before);
  await button("Append practice pair");
  await hit(".sectionLinks summary");
  await button("Make unique");
  await hit(
    ':nth-match(.clip, 2) button[title="Open phrase as private draft"]',
  );
  await source.fill((await source.inputValue()) + "\nbell [A4] at 1.2");
  await hit("#takes");
  await hit(':nth-match(.clip, 2) button:text-is("Use draft")');
  await button("▶ Replay");
  await done();
  await stopped();
  await hit("#next");
  await hit("#example");
  await button("Use starter");
  const pulse = await source.inputValue();
  await hit("#play");
  await page.waitForSelector('#play:has-text("Stop")');
  const layer = "glass [E5 A4]";
  if (mobile) {
    await source.fill(pulse + "\n" + layer);
    await hit("#cueFirst");
  } else {
    // Programmatic fill alone cannot detect SDL intercepting real keys.
    await source.press("Control+End");
    await source.press("Enter");
    await source.pressSequentially(layer);
    assert.equal(await source.inputValue(), pulse + "\n" + layer);
    await source.press("Control+Shift+Enter");
  }
  await done();
  await hit("#play");
  await hit("#next");
  const thin = "tempo 240\nhaze [A3 E3]";
  await source.fill(thin);
  await hit("#record");
  await button("Replace take");
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem("musik-1")).capture?.length === 1,
  );
  await source.fill(thin + "\nglass [E5 G5]");
  if (mobile) await hit("#launch");
  else await source.press("Control+Enter");
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem("musik-1")).capture?.[1]?.span >= 4,
  );
  await source.fill(thin);
  await hit("#launch");
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem("musik-1")).capture?.length === 3,
  );
  await hit("#record");
  const duration = page.getByLabel("Duration in beats", { exact: true }).nth(1);
  const span = Number(await duration.inputValue());
  if (mobile) {
    await duration.tap();
    await duration.fill("2");
    await duration.blur();
  } else {
    await duration.press("Control+a");
    await duration.press("2");
    assert.equal(await duration.inputValue(), "2");
    await duration.press("Tab");
  }
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem("musik-1")).take[1].span === 2,
  );
  assert.equal((await saved()).original[1].span, span);
  await button("▶ Replay");
  await done();
  await stopped();
  await page.reload();
  await page.waitForSelector("#play:enabled");
  await done();
  assert.equal(await page.locator("#stars img").count(), 3);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log(
    mobile ? "Touch" : "Desktop",
    "passed all three arrangement missions and reload",
  );
  if (!mobile) {
    const previous = (await saved()).take;
    await page.evaluate(() => (window.stalled = true));
    await hit("#record");
    await button("Replace take");
    await page.waitForSelector("#recovery", { timeout: 45000 });
    assert.equal(await page.evaluate(() => window.backlog), 64);
    assert.deepEqual((await saved()).take, previous);
    const partial = (await saved()).capture;
    assert(partial[0].span > 1);
    await source.fill(thin + "\nbell [D5]");
    await hit("#launch");
    await page.waitForSelector('#status:has-text("Playing")');
    await page.reload();
    await page.waitForSelector("#recovery");
    assert.deepEqual((await saved()).capture, partial);
    console.log(
      "Real worklet receipt saturation, recovery and subsequent launch passed",
    );
  }
  assert.deepEqual(errors, []);
  await page.close();
}
// Terminate only this test renderer, bypassing pagehide and visibility saves.
// Chromium keeps the isolated context's storage alive for the replacement tab.
async function terminatedTake(browser) {
  const context = await browser.newContext();
  const tab = await context.newPage();
  await tab.goto(url);
  await tab.waitForSelector("#play:enabled");
  await tab.fill("#source", "tempo 120\nhaze [A3 E3]");
  await tab.click("#record");
  const checkpoint = await tab.waitForFunction(() => {
    const capture = JSON.parse(localStorage.getItem("musik-1"))?.capture;
    return capture?.[0].span >= 4 && capture;
  });
  const expected = await checkpoint.jsonValue();
  const client = await context.newCDPSession(tab);
  const crashed = tab.waitForEvent("crash");
  client.send("Page.crash").catch(() => {});
  await crashed;
  await tab.close();
  const recovered = await context.newPage();
  await recovered.goto(url);
  await recovered.waitForSelector("#recovery");
  assert.deepEqual(
    await recovered.evaluate(
      () => JSON.parse(localStorage.getItem("musik-1")).capture,
    ),
    expected,
  );
  assert.equal(await recovered.innerText("#status"), "Stopped");
  await context.close();
  console.log(
    "Abrupt renderer termination restored the last checkpoint without autoplay",
  );
}
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    await rehearse(browser, false);
    await rehearse(browser, true);
    if (browser.browserType().name() === "chromium")
      await terminatedTake(browser);
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
