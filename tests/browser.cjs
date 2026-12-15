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
  const libraryRequests = [];
  page.on("request", (r) => {
    if (/\/(library|collections|lagoon)\.json$/.test(r.url()))
      libraryRequests.push(r.url());
  });
  page.on("pageerror", (e) => errors.push(e.message));
  // Measure the actual output of the worklet in an independent analyser.
  await page.addInitScript(() => {
    window.activePlayers = new Set();
    window.peakPlayers = 0;
    const original = AudioWorkletNode.prototype.connect;
    const disconnect = AudioWorkletNode.prototype.disconnect;
    AudioWorkletNode.prototype.disconnect = function () {
      window.activePlayers.delete(this);
      return disconnect.call(this);
    };
    AudioWorkletNode.prototype.connect = function (destination) {
      window.activePlayers.add(this);
      window.peakPlayers = Math.max(
        window.peakPlayers,
        window.activePlayers.size,
      );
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
  await page.waitForSelector('#play:enabled:has-text("Play")');
  await page.waitForSelector(".row");
  assert.equal(await page.locator(".row").count(), 2);
  const code = page.locator("#source");
  const initial = await code.inputValue();
  assert.equal(libraryRequests.length, 0);
  await click("#library");
  await click('.lib-tab:text("Melody")');
  assert.equal(libraryRequests.length, 3);
  await page.getByLabel("All styles").selectOption("Ambient");
  await page.getByLabel("All lengths").selectOption("3");
  await page.getByLabel("Search library").fill("sundial");
  assert.equal(await page.locator(".lib-item").count(), 1);
  assert.equal(await page.locator(".lib-title h3").innerText(), "Dawn Sundial");
  await page.getByLabel("Fit to minor key").selectOption("-2");
  assert.equal(
    await page.locator(".lib-strip span").first().textContent(),
    "D5",
  );
  const phrase = "glass [E5 . A4 . D5 .] step 1/2 vol 70 transpose -2";
  assert(
    (await page.locator(".lib-detail pre").textContent()).includes(phrase),
  );
  assert(
    await page
      .locator("#dialog")
      .evaluate((d) => d.scrollWidth <= d.clientWidth),
  );
  await click(".lib-star");
  await click(".lib-listen");
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  await page.waitForSelector(".lib-strip .lit");
  assert.equal(await code.inputValue(), initial);
  assert.equal(await page.locator("#status").innerText(), "Stopped");
  await click(".lib-mix input");
  assert.equal(await page.evaluate(() => window.activePlayers.size), 0);
  await click(".lib-listen");
  await page.waitForFunction(
    () => window.activePlayers.size === 1 && window.signalLevel() > 0.001,
  );
  await click(".lib-layer");
  assert.equal(await page.evaluate(() => window.activePlayers.size), 0);
  assert.equal(await code.inputValue(), initial + phrase);
  await click("#undo");
  assert.equal(await code.inputValue(), initial);
  await click("#library");
  await click('.lib-tab:text("Favorites")');
  assert.equal(await page.locator(".lib-item").count(), 1);
  await click(".lib-listen");
  await page.waitForFunction(() => window.activePlayers.size === 1);
  if (mobile) await click(".lib-cancel");
  else await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.activePlayers.size === 0);
  assert.equal(await code.inputValue(), initial);
  await click("#library");
  await page.getByLabel("All collections").selectOption("Lagoon");
  assert.equal(await page.locator(".lib-item").count(), 16);
  await page.getByLabel("Search library").fill("marimba");
  assert.equal(await page.locator(".lib-item").innerText(), "lagoon_shell");
  await click(".lib-listen");
  await page.waitForFunction(
    () => window.activePlayers.size === 1 && window.signalLevel?.() > 0.001,
  );
  await click(".lib-layer");
  assert.match(await code.inputValue(), /lagoon_shell \[A4 C5/);
  await click("#undo");
  assert.equal(await code.inputValue(), initial);
  console.log("Lagoon sample preview, layer and undo passed");
  // Name an existing layer, make a linked variation and detach it.
  await click(".row:nth-child(2) .name");
  await click('button:text("Name pattern")');
  await page.getByLabel("Pattern name", { exact: true }).fill("drift");
  await click('button:text("Create pattern")');
  assert.match(await code.inputValue(), /pattern drift = glass\s+\[A4 . D5\]/);
  await click("#links");
  await click('button:text("+ Link drift")');
  const second = ".row:nth-child(2)";
  const third = ".row:nth-child(3)";
  const lastCell = " .cells button:nth-child(3)";
  await click(third + lastCell);
  await page.waitForSelector('.linkNote:has-text("2 layers")');
  await click('button:text-is("E5")');
  assert.equal(await page.locator(second + lastCell).innerText(), "E5");
  await click(third + " .name");
  await page.getByLabel("Volume shape").selectOption("Fade");
  await page.getByLabel("End volume").selectOption("25");
  await page.getByLabel("Fade beats").fill("12");
  await page
    .getByRole("combobox", { name: "Transpose", exact: true })
    .selectOption("7");
  await click('button:text-is("Apply")');
  const linkedText = await code.inputValue();
  assert.match(linkedText, /drift vol 100 to 25 over 12 transpose 7$/);
  await click(third + " .name");
  await click('button:text("Make unique")');
  await click('button:text("Create copy")');
  await click(third + lastCell);
  await click('button:text-is("F5")');
  assert.equal(await page.locator(second + lastCell).innerText(), "E5");
  assert.equal(await page.locator(third + lastCell).innerText(), "F5");
  await click("#undo");
  await click("#undo");
  assert.equal(await code.inputValue(), linkedText);
  await click(second + " .name");
  await page.getByLabel("Note order").selectOption("Reverse");
  await page.getByLabel("Seed · whole score").fill("77");
  await page.waitForSelector('.patternPreview:has-text("[E5 . A4]")');
  await click('button:text-is("Apply")');
  assert.match(await code.inputValue(), /tempo 80 seed 77/);
  assert.equal(await page.locator(third + lastCell).innerText(), "A4");
  await click("#undo");
  assert.equal(await code.inputValue(), linkedText);
  await click("#files");
  await click('button:has-text("Try Afterglow")');
  await page.waitForSelector('.patternTag:has-text("16 beats")');
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await click("#play");
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  await code.fill((await code.inputValue()).replace("over 16", "over 8"));
  await page.waitForSelector('#status:has-text("Private draft")');
  await click("#launch");
  await page.waitForSelector('#status:has-text("Playing")');
  await click("#play");
  await code.fill(initial);
  assert.equal(await page.locator(".row").count(), 2);
  console.log(
    "Linked notes, fade, detached edit, undo and Afterglow playback passed",
  );

  await click("#files");
  await click('button:has-text("Night Harbour")');
  await click(".row:first-child .name:has-text('saw')");
  await click(".soundOpen");
  await page.getByLabel("Cutoff · Hz").fill("1600");
  await page.getByLabel("Feedback · %").fill("86");
  assert(await page.locator(".soundActions .primary").isDisabled());
  await page.getByLabel("Feedback · %").fill("35");
  await page.getByLabel("Send · %").fill("25");
  await click('button:text-is("Listen")');
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  assert((await code.inputValue()).includes("low 780"));
  await click('button:text-is("Stop preview")');
  await page.waitForFunction(() => window.activePlayers.size === 0);
  await click('button:text-is("Apply sound")');
  assert.match(
    await code.inputValue(),
    /low 1600 24 pan -20 delay 375 35 25 room 42/,
  );
  await click("#play");
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  await click(second + " .name");
  await click(".soundOpen");
  assert(await page.locator(".soundActions button").first().isDisabled());
  await page
    .getByRole("combobox", { name: "Channel", exact: true })
    .selectOption("solo");
  await click('button:text-is("Apply sound")');
  await page.waitForSelector('#status:has-text("Private draft")');
  await click("#launch");
  await page.waitForSelector('#status:has-text("Playing")');
  await click("#play");
  await code.fill(initial);
  await code.fill(
    "tempo 80\nsilk [A3+E4 - - -] room 40\nopal [A4 . E5] delay 375 35 25",
  );
  await click("#play");
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  await click("#play");
  await code.fill(initial);
  console.log("Night Harbour, isolated sound preview, delay and solo passed");

  await click("#files");
  await click('button:has-text("Tidal Lights")');
  await page.waitForSelector('.patternTag:has-text("shuffle")');
  await click(second + " .name");
  await click(".motionOpen");
  assert.equal(await page.locator(".passList div").count(), 4);
  assert.equal(
    await page.locator(".passList .changed code").first().textContent(),
    "G4 . A4 - . . D6 B5",
  );
  await page
    .getByRole("combobox", { name: "Curve", exact: true })
    .selectOption("triangle");
  await page.getByLabel("To", { exact: true }).fill("45");
  await click('button:text-is("Octaves")');
  await click('button:text-is("Listen")');
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  await click('button:text-is("Stop preview")');
  await click(".soundActions .primary");
  assert.match(
    await code.inputValue(),
    /move pan -75 45 8 triangle every 2 shuffle pick 0 12 -12/,
  );
  await click("#play");
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  await click(second + " .name");
  await click(".motionOpen");
  await page
    .getByRole("combobox", { name: "Transform", exact: true })
    .selectOption("skip");
  assert.equal(
    await page.locator(".passList .changed code").first().textContent(),
    "Skip",
  );
  await click(".soundActions .primary");
  await page.waitForSelector('#status:has-text("Private draft")');
  await click("#launch");
  await page.waitForSelector('#status:has-text("Playing")');
  await click("#play");
  await code.fill(initial);
  console.log(
    "Tidal Lights, pass preview, isolated variations, curves and Launch passed",
  );

  await click(".row:nth-child(2) .name");
  await page
    .getByRole("combobox", { name: "Transpose", exact: true })
    .selectOption("-5");
  await page
    .getByRole("combobox", { name: "Play", exact: true })
    .selectOption("Once");
  await page.getByLabel("Bar", { exact: true }).fill("6");
  await page
    .getByRole("combobox", { name: "Beat", exact: true })
    .selectOption("3");
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  const scheduled = initial.replace("D5]", "D5] transpose -5 at 6.3");
  assert.equal(await code.inputValue(), scheduled);
  await click(".row:nth-child(2) .cells button:nth-child(3)");
  await page.getByText("Build chord", { exact: true }).click();
  await page.getByRole("button", { name: "A5", exact: true }).click();
  await page.getByText("Apply chord", { exact: true }).click();
  assert.equal(await code.inputValue(), scheduled.replace("D5", "D5+A5"));
  await click("#undo");
  await click("#undo");
  assert.equal(await code.inputValue(), initial);
  await click("#play");
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  await page.waitForSelector('#phase:has-text("Meet in")');
  await click("#hint");
  await page.waitForSelector('#phase:has-text("Chime")');
  await click("#hint");
  assert.equal(await page.locator("#paint .hinted").textContent(), "D5");
  assert.equal(await page.locator(".cells .hinted").textContent(), "D5");
  await click("#hint");
  assert(await page.locator("#launch.hinted").isVisible());
  await click(".row:nth-child(2) .cells button:nth-child(3)");
  await page.getByRole("button", { name: "E5", exact: true }).click();
  assert.equal(await code.inputValue(), initial.replace("D5", "E5"));
  await page.waitForSelector('#status:text("Private draft")');
  if (mobile) await click("#launch");
  else await page.keyboard.press("Control+Enter");
  await page.waitForSelector('#status:text("Playing")');
  await page.waitForSelector('#guide:text("Complete")');
  await page.waitForSelector('#paint .sounding:text("E5")');
  await click("#retry");
  assert.equal(await code.inputValue(), initial);
  assert(!(await page.locator("#guide").textContent()).includes("Complete"));
  await code.fill(initial.replace("D5", "E5"));
  await click("#launch");
  await page.waitForSelector('#guide:text("Complete")');
  await click("#next");
  if (mobile) {
    await click(".row:nth-child(2) .more");
    await page.getByText("· Rest", { exact: true }).tap();
  } else await code.fill(initial.replace("D5", "E5 ."));
  assert.equal(await code.inputValue(), initial.replace("D5", "E5 ."));
  await click("#launch");
  await page.waitForSelector('#guide:text("Complete")');
  await page.waitForSelector('#phase:has-text("glass 1/4")');
  await click("#hide");
  assert(!(await page.locator(".lesson").isVisible()));
  await click("#undo");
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
  const rawOrder = await page.locator(".song").inputValue();
  await click('.clip button:text("Repeat")');
  await click(".played > summary");
  await page.waitForSelector(".receipts summary");
  assert.match(await page.locator(".receipts").innerText(), /BPM · seed/);
  await click('button:text("Restore original")');
  assert.equal(await page.locator(".song").inputValue(), rawOrder);
  assert(await page.locator(".launchOrder").isEnabled());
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
  await click("#record");
  await page.getByText("Replace take", { exact: true }).click();
  await page.evaluate(() => {
    window.savedOpen = window.open;
    window.open = () => null;
  });
  await click("#stage");
  await click("#openProjector");
  await page.waitForSelector('#body:has-text("Allow pop-ups")');
  await page.evaluate(() => {
    window.open = window.savedOpen;
  });
  await click("#previewStage");
  await page.waitForSelector('#skytext:has-text("D5")');
  assert(!(await code.isVisible()));
  assert(!(await page.locator("#stars").isVisible()));
  const previewBeat = await page.locator("#stageMeter").textContent();
  if (mobile) await click("#previewBlack");
  else await page.keyboard.press("Alt+b");
  await page.waitForSelector("body.dark", { state: "attached" });
  assert(!(await page.locator("#canvas").isVisible()));
  await page.waitForTimeout(950);
  await page.waitForFunction(() => window.signalLevel() > 0.001);
  if (mobile) await page.touchscreen.tap(100, 140);
  else await page.keyboard.press("Alt+b");
  await page.waitForFunction(
    (before) => document.getElementById("stageMeter").textContent !== before,
    previewBeat,
  );
  if (mobile) await click("#returnStage");
  else await page.keyboard.press("Escape");
  assert(await code.isVisible());
  const connect = async () => {
    await click('#stage:text("Stage")');
    const [projector] = await Promise.all([
      page.waitForEvent("popup"),
      click("#openProjector"),
    ]);
    projector.on("pageerror", (e) => errors.push(e.message));
    return projector;
  };
  const stage = await connect();
  await stage.waitForSelector('#skytext:has-text("glass")');
  await stage.waitForSelector("#skytext mark.sounding");
  assert(!(await stage.locator("#previewBar").isVisible()));
  await click("#stage");
  await stage.waitForSelector("body.dark", { state: "attached" });
  assert(!(await stage.locator("#canvas").isVisible()));
  assert(!(await stage.locator("#skytext").isVisible()));
  await click("#stage");
  await stage.waitForSelector("#skytext mark.active");
  await click("#stageTools");
  await click("#body input[type=checkbox]");
  await stage.waitForSelector("#skytext:empty", { state: "attached" });
  await click("#body input[type=checkbox]");
  await click("#dismiss");
  await stage.waitForSelector("#skytext mark.active");
  if (!mobile) {
    const lost = await stage.evaluate(() => {
      const gl = document.getElementById("canvas").getContext("webgl2");
      window.loss = gl?.getExtension("WEBGL_lose_context");
      window.loss?.loseContext();
      return !!window.loss;
    });
    if (lost) {
      await stage.waitForSelector("#canvas.lost");
      await page.waitForFunction(() => window.signalLevel() > 0.001);
      await stage.evaluate(() => window.loss.restoreContext());
      await stage.waitForSelector("#canvas:not(.lost)");
      console.log("Projector WebGL context restored during recording");
    }
  }
  await stage.reload();
  await stage.waitForSelector('#skytext:has-text("D5")');
  await code.fill("tempo 80\nhaze [ # private-sentinel");
  await page.waitForSelector("#message.bad");
  assert((await stage.locator("#skytext").innerText()).includes("D5"));
  assert(
    !(await stage.locator("body").innerText()).includes("private-sentinel"),
  );
  await click("#undo");
  await click("#library");
  await click('.lib-tab:text("Favorites")');
  assert(await page.isDisabled(".lib-listen"));
  assert((await page.locator(".lib-note").innerText()).includes("Visual only"));
  await click(".lib-layer");
  await page.waitForSelector('#status:text("Private draft")');
  assert.equal(await page.evaluate(() => window.activePlayers.size), 1);
  assert(!(await stage.locator("#skytext").innerText()).includes("vol 70"));
  await click("#undo");
  assert(!(await stage.locator("#phase").isVisible()));
  assert(!(await stage.locator(".lesson").isVisible()));
  assert(!(await stage.locator("#skytext").innerText()).includes("#"));
  await code.fill(initial.replace("D5", "F5"));
  await page.waitForTimeout(900);
  assert(!(await stage.locator("#skytext").innerText()).includes("F5"));
  await click("#launch");
  await stage.waitForSelector('#skytext:has-text("F5")');
  const placed =
    "tempo 80\nhaze [D3 - - -]\nbell [A4] transpose 12 at 24.1 # private";
  await code.fill(placed);
  assert(!(await stage.locator("#skytext").innerText()).includes("24.1"));
  await click("#launch");
  await stage.waitForSelector('#skytext:has-text("at 24.1")');
  assert(!(await stage.locator("#skytext").innerText()).includes("private"));
  assert.equal(await stage.locator("#skytext mark.active").count(), 1);
  await click("#stage");
  await stage.waitForSelector("body.dark", { state: "attached" });
  await stage.close();
  const again = await connect();
  await again.waitForSelector("body.dark", { state: "attached" });
  await click('#stage:text("Restore")');
  await again.waitForSelector('#skytext:has-text("at 24.1")');
  assert.equal(await page.evaluate(() => window.activePlayers.size), 1);
  await page.waitForFunction(() => window.signalLevel() > 0.001);
  await again.close();
  await click('#record:has-text("End take")');
  await page.waitForSelector(".clip");
  assert((await page.locator(".clip").count()) >= 3);
  await click("#dismiss");
  await click("#play");
  await click("#library");
  await page.getByText("Scene", { exact: true }).click();
  await page.locator(".list").getByText("Dawn Rise", { exact: true }).click();
  await page.getByText("Keep as draft", { exact: true }).click();
  await page.waitForSelector('#message:text("Ready")');
  assert.equal(await page.evaluate(() => window.peakPlayers), 1);
  assert.equal(await page.evaluate(() => window.activePlayers.size), 0);
  const saved = await code.inputValue();
  await page.reload();
  await page.waitForSelector('#play:enabled:has-text("Play")');
  assert.equal(await code.inputValue(), saved);
  await click("#library");
  await click('.lib-tab:text("Favorites")');
  assert.equal(await page.locator(".lib-title h3").innerText(), "Dawn Sundial");
  await click(".lib-cancel");
  assert(!(await page.locator(".lesson").isVisible()));
  await click("#mission");
  await page.getByText("✓ 1 · First light", { exact: true }).click();
  await page.waitForSelector('#guide:text("Complete")');
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  // Hear a private reference, perform a sweep and compare two seeded bars.
  await click("#mission");
  await click('button:has-text("Open the sky")');
  await click("#example");
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  assert.equal(await code.inputValue(), saved);
  await click('button:text-is("Use starter")');
  await page.waitForFunction(() => window.activePlayers.size === 0);
  assert.match(await code.inputValue(), /haze .*wave saw$/);
  await click(".row:first-child .name");
  await click(".motionOpen");
  await page
    .getByRole("combobox", { name: "Curve", exact: true })
    .selectOption("ease");
  await page.getByLabel("Beats", { exact: true }).fill("4");
  await click(".soundActions .primary");
  await click("#play");
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  await click("#cueFirst");
  await page.waitForSelector('#feedback:has-text("sweep")');
  await page.waitForSelector('#guide:text("Complete")');
  await click("#next");
  await click("#retry");
  const exercise = await code.inputValue();
  await code.fill(exercise + " every 2 reverse");
  await click("#cueFirst");
  await page.waitForSelector('#guide:text("Complete")');
  await click("#next");
  await click("#retry");
  await click(".row:first-child .name");
  await click(".motionOpen");
  await click('button:text-is("Fifths")');
  await click(".soundActions .primary");
  await click("#cueFirst");
  await page.waitForSelector('#feedback:has-text("First bar saved")');
  assert(!(await page.locator("#guide").textContent()).includes("Complete"));
  if (mobile) await click("#cueFirst");
  else await page.keyboard.press("Control+Shift+Enter");
  await page.waitForSelector('#guide:has-text("Both bars matched")');
  await click("#play");
  await code.fill(saved);
  await page.reload();
  await page.waitForSelector('#guide:has-text("Both bars matched")');
  assert.equal(await code.inputValue(), saved);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log(
    "Private target, sweep, transformed pass, seeded bar comparison and lantern persistence passed",
  );
  await click("#files");
  page.once("dialog", (d) => d.accept());
  await page.getByText("Open Dusk & Bloom · 54 s").click();
  await page.waitForSelector(".clip");
  assert.equal(await page.locator(".clip").count(), 3);
  await page.locator(".fit summary").nth(1).click();
  assert(await page.getByText("Song 9.1, 15.1", { exact: true }).isVisible());
  const order = page.locator(".song");
  const original = await order.inputValue();
  assert.equal(
    original,
    "song dusk for 3 bars, bloom for 6 bars * 2, dusk for 3 bars",
  );
  // Reorder the ending, then shorten its phrase and add a pass.
  const segments = page.locator(".segment");
  const historyBack = () =>
    page.getByText("Undo order", { exact: true }).click();
  assert(
    await page
      .locator("#dialog")
      .evaluate((d) => d.scrollWidth <= d.clientWidth),
  );
  if (mobile) {
    await page.getByLabel("Scroll to later blocks").tap();
    await page.locator(".clip").nth(2).getByTitle("Move earlier").tap();
    await page.locator(".clip").nth(1).getByTitle("Move earlier").tap();
  } else {
    await segments.first().scrollIntoViewIfNeeded();
    const drag = async (target, dx, abort = false) => {
      const r = await target.boundingBox();
      const x = r.x + r.width / 2,
        y = r.y + r.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + dx, y, { steps: 10 });
      if (abort) await page.keyboard.press("Escape");
      await page.mouse.up();
    };
    const delta =
      (await segments.first().boundingBox()).x -
      (await segments.last().boundingBox()).x;
    await drag(segments.last(), delta, true);
    assert.equal(await order.inputValue(), original);
    await drag(segments.last(), delta);
    await segments.nth(1).press("ArrowLeft");
    await historyBack();
  }
  assert.equal(
    await order.inputValue(),
    "song dusk for 3 bars, dusk for 3 bars, bloom for 6 bars * 2",
  );
  const durationHandle = page.locator(".adjustbeats").first();
  if (mobile) {
    await durationHandle.tap();
    const field = page.getByLabel("Duration in beats").first();
    await field.fill("4");
    await field.blur();
    await page
      .locator(".clip")
      .first()
      .getByText("Repeat", { exact: true })
      .tap();
  } else {
    const rect = await durationHandle.boundingBox();
    await page.mouse.move(rect.x + 32, rect.y + 18);
    await page.mouse.down();
    await page.mouse.move(rect.x - 64, rect.y + 18, { steps: 6 });
    await page.mouse.up();
    await page.locator(".adjustpasses").first().press("ArrowRight");
  }
  assert.equal(
    await order.inputValue(),
    "song dusk for 1 bars * 2, dusk for 3 bars, bloom for 6 bars * 2",
  );
  await historyBack();
  await page.getByLabel("After beat").first().fill("3");
  await click(".splitPoint button");
  assert.match(
    await order.inputValue(),
    /^song dusk for 3 beats, dusk from 4 for 1 beats,/,
  );
  for (let i = 0; i < (mobile ? 4 : 3); i++) await historyBack();
  assert.equal(await order.inputValue(), original);
  console.log("Arrange by gesture, precision split and undo passed");
  const clip = page.locator(".clip").nth(1);
  await clip.locator(".fit summary").click();
  await clip.getByLabel("Passes").fill("3");
  await clip.getByLabel("Start beat").fill("2");
  await clip.getByText("Set timing").click();
  assert((await order.inputValue()).includes("bloom from 2 for 6 bars * 3"));
  await page.getByText("Undo order", { exact: true }).click();
  assert.equal(await order.inputValue(), original);
  await page.getByText("Split", { exact: true }).nth(1).click();
  assert.equal(await page.locator(".clip").count(), 4);
  await page.getByText("Undo order", { exact: true }).click();
  assert.equal(await order.inputValue(), original);
  await clip.locator(".sectionLinks summary").click();
  await clip.getByLabel("Pass to detach").fill("2");
  await clip.getByText("Make unique", { exact: true }).click();
  assert.equal(
    await order.inputValue(),
    "song dusk for 3 bars, bloom for 6 bars, p1 for 6 bars, dusk for 3 bars",
  );
  await page.getByText("Undo order", { exact: true }).click();
  assert.equal(await order.inputValue(), original);
  await order.fill("song bloom from 21 for 1 beats, dusk for 1 beats");
  await page.getByText("Apply order").click();
  await page.getByText("▶ Replay").click();
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  await page.waitForSelector('#status:text("Stopped")');
  await page.reload();
  await page.waitForSelector('#play:enabled:has-text("Play")');
  await click("#takes");
  assert.equal(
    await order.inputValue(),
    "song bloom from 21 for 1 beats, dusk for 1 beats",
  );
  // Preload the edited timeline, a missing instrument and three complete
  // songs. Disconnect before the first player is created in this page.
  await click("#dismiss");
  await click("#hide");
  await click("#sets");
  await click('button:text("+ Timeline")');
  const [choose] = await Promise.all([
    page.waitForEvent("filechooser"),
    click('button:text("+ File")'),
  ]);
  await choose.setFiles({
    name: "Broken.musik",
    mimeType: "text/plain",
    buffer: Buffer.from("tempo 80\nlost_voice [A4]"),
  });
  await page.waitForSelector('.setList:has-text("Missing voice lost_voice")');
  await click(".setDemo");
  await page.waitForSelector(
    '.setReady:has-text("4 / 5 playable"):has-text("Audio loaded")',
  );
  assert(await page.locator(".setLaunch").nth(1).isDisabled());
  const requests = [];
  const onRequest = (r) => requests.push(r.url());
  page.on("request", onRequest);
  await page.context().setOffline(true);
  await click(".setLaunch:visible:not(:disabled)");
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  await page.waitForSelector('#nowSong:has-text("2 of 2")');
  assert((await code.inputValue()).includes("# Dusk"));
  await click("#record");
  await click('button:text("Replace take")');
  assert(await page.locator("#songs .cue").nth(1).isDisabled());
  if (mobile) await click("#nextSong");
  else await page.keyboard.press("Alt+n");
  await page.waitForSelector('#songs .live:has-text("Low Tide")');
  assert.equal(await page.locator("#tempo").inputValue(), "72");
  await click('#songs .cue:has-text("Glasshouse")');
  await page.waitForSelector('#songs .live:has-text("Glasshouse")');
  assert.equal(await page.locator("#tempo").inputValue(), "96");
  await click("#nextSong");
  await page.waitForSelector('#songs .live:has-text("Home Signal")');
  assert.equal(await page.locator("#tempo").inputValue(), "84");
  await page.waitForFunction(() => window.signalLevel() > 0.001);
  assert.equal(await page.evaluate(() => window.peakPlayers), 1);
  await click("#record");
  assert((await page.locator(".clip").count()) >= 4);
  // Recording started inside Dusk, before the three subsequent song launches.
  const orderText = await order.inputValue();
  assert.match(orderText, /^song p1 /);
  assert.equal(orderText.match(/!/g)?.length, 3);
  for (const name of ["harbor_haze", "keys", "mist"]) {
    assert(
      (await page.locator(".clip").allTextContents()).some((text) =>
        text.includes(name),
      ),
    );
  }
  await click("#dismiss");
  await click("#play");
  assert.equal(await page.evaluate(() => window.activePlayers.size), 0);
  await page.context().setOffline(false);
  page.off("request", onRequest);
  assert.deepEqual(requests, []);
  await page.reload();
  await page.waitForSelector('#songs .cue:has-text("Glasshouse")');
  assert.equal(await page.locator("#songs .cue").count(), 5);
  assert(await page.locator("#songs .cue").nth(1).isDisabled());
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log(
    "Offline set, unavailable song, tempo changes, recording and persistence passed",
  );
  // Interrupt a replacement take with a private, unfinished revision.
  await click("#takes");
  const priorOrder = await order.inputValue();
  await click("#dismiss");
  const working = "tempo 120\nhaze [D3 - - -]\nglass [A4 . D5]";
  const revision = working.replace("D5", "E5");
  const unfinished = revision + "\nbell [";
  await code.fill(working);
  await click("#record");
  await click('button:text("Replace take")');
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem("musik-1")).capture?.[0].span >= 4,
  );
  await code.fill(revision);
  await click("#launch");
  await page.waitForFunction(
    () => JSON.parse(localStorage.getItem("musik-1")).capture?.length === 2,
  );
  await page.evaluate(() => {
    window.savedSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === "musik-1")
        throw new DOMException("Full", "QuotaExceededError");
      return window.savedSetItem.call(this, key, value);
    };
  });
  await code.fill(unfinished);
  await page.waitForSelector("#message.bad");
  await page.waitForSelector("#storageWarning");
  await page.waitForFunction(() => window.signalLevel() > 0.001);
  assert.equal(await page.evaluate(() => window.activePlayers.size), 1);
  await page.evaluate(() => {
    Storage.prototype.setItem = window.savedSetItem;
  });
  // The next checkpoint succeeds without a tap. Leave the bar in place
  // until dismissed so a song cue never takes the retry button's place.
  await page.waitForSelector('#retrySave:text("Dismiss")');
  assert(await page.locator("#storageWarning.saved").isVisible());
  await click("#retrySave");
  await page.waitForSelector("#storageWarning", { state: "hidden" });
  await page.reload();
  await page.waitForSelector("#recovery");
  assert.equal(await code.inputValue(), unfinished);
  assert.equal(await page.evaluate(() => window.activePlayers.size), 0);
  await click("#files");
  await click('button:text("Restore valid draft")');
  assert.equal(await code.inputValue(), revision);
  await click("#reviewTake");
  await click('button:text("Open recovered take")');
  assert.equal(await page.locator(".clip").count(), 2);
  await click('button:text("Undo order")');
  assert.equal(await order.inputValue(), priorOrder);
  await click("#dismiss");
  console.log(
    "Storage retry, silent recovery, draft restore and timeline undo passed",
  );
  await click("#sets");
  await click(".setLagoon");
  await page.waitForSelector(
    '.setReady:has-text("7 / 8 playable"):has-text("Audio loaded")',
  );
  const end = page.locator(".setRow").last();
  assert.equal(await end.locator("input").inputValue(), "Night Ferry");
  assert.match(await end.textContent(), /4 clips/);
  assert.equal(await page.evaluate(() => window.activePlayers.size), 0);
  await end.locator(".setLaunch").click();
  await page.waitForFunction(() => window.signalLevel?.() > 0.001);
  await page.waitForSelector('#nowSong:has-text("1 of 4")');
  await click("#play");
  await page.waitForSelector('#status:text("Stopped")');
  console.log("Lagoon set append and launch passed");
  if (!mobile) {
    await page.route("**/scripts/mission.lua", (route) =>
      route.fulfill({ body: "function mission() while true do end end" }),
    );
    await page.route("**/assets/library.json", (route) =>
      route.fulfill({ status: 404, body: "missing" }),
    );
    await page.route("**/assets/silk.wav", (route) =>
      route.fulfill({ status: 404 }),
    );
    await page.route("**/assets/opal.wav", (route) =>
      route.fulfill({ body: "not a wave" }),
    );
    await page.reload();
    await page.waitForSelector('#play:enabled:has-text("Play")');
    assert.equal(await page.locator("#title").textContent(), "Free play");
    await click("#library");
    await page.waitForSelector('#body:has-text("voices only")');
    assert.equal(await page.locator(".lib-item").count(), 144);
    await click("#dismiss");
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
