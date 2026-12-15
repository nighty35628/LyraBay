import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
import { mkdir } from "node:fs/promises";
import { fixture } from "./server.mjs";
const dir = "out/styles";
await mkdir(dir, { recursive: true });
const gallery = process.argv.includes("--gallery");
async function test(engine, width, height, mobile = false) {
  const { url, server } = await fixture(0, { testTone: engine === chromium });
  const browser = await engine.launch(
    engine === chromium ? { executablePath: process.env.CHROME_PATH, args: ["--mute-audio"] } : {},
  );
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    locale: "zh-CN",
    reducedMotion: "no-preference",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(7000);
  const click = (s) => page.locator(s).first().click();
  const shot = async (name) => {
    if (!gallery) return;
    await page.waitForTimeout(620);
    await page.screenshot({ path: dir + "/" + width + "-" + name + ".jpg", quality: 90 });
  };
  const studio = async () => {
    await click(".stage .lucide-ellipsis");
    await click("dialog .lucide-sliders-horizontal");
    await page.waitForSelector(".studio");
  };
  const apply = async (preset) => {
    await click('[data-preset="' + preset + '"]');
    await click("dialog .close");
    await page.waitForTimeout(200);
  };
  const fit = async () => {
    const outside = await page
      .locator(
        ".stage .stage-head,.stage .stage-foot,.main-art,.controls.large,.stage .timeline,.stage .now-title,.verse-tools,.stage .meter-bottom,.preview-screen,.studio-tabs",
      )
      .evaluateAll((nodes) =>
        nodes
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return (
              r.width > 0 &&
              (r.left < -3 || r.right > innerWidth + 3 || r.top < -3 || r.bottom > innerHeight + 3)
            );
          })
          .map((el) => [el.className, el.getBoundingClientRect().toJSON()]),
      );
    assert.deepEqual(outside, []);
  };
  try {
    await page.goto(url);
    await page.fill('[name="address"]', url);
    await page.fill('[name="user"]', "Nova");
    await page.fill('[name="password"]', "sample");
    await click("form .primary");
    await page.waitForSelector(".jacket img");
    await click(".spot-copy .primary");
    await page.waitForFunction(() => Number(document.querySelector(".middle input").value) > 0.25);
    await click(".dock-left .track");
    await page.waitForSelector(".main-art img");
    await page.waitForTimeout(600);
    await studio();
    await click('[data-preset="vinyl"]');
    await shot("studio");
    await fit();
    await page.fill(".save-look input", "Test");
    await click(".save-look button");
    await click('[data-section="light"]');
    await page.selectOption('[data-setting="meter"]', "bottom");
    await shot("effects");
    await click('[data-section="design"]');
    await click(".saved-look button");
    await click("dialog .close");
    await page.waitForSelector(".stage .meter-top");
    if (engine === chromium) {
      await page.waitForFunction(
        () => Number(document.querySelector(".stage .meter-top")?.dataset.sampleRate) > 0,
      );
      await page.waitForFunction(() => {
        const canvas = document.querySelector(".stage .meter-top"),
          g = canvas.getContext("2d");
        const data = g.getImageData(0, 0, canvas.width, Math.floor(canvas.height / 3)).data;
        return data.some((x) => x > 0);
      });
    }
    await page.waitForTimeout(930);
    await fit();
    await shot("vinyl");
    const rotation = () =>
      page.locator(".stage .spindle").evaluate((el) => el.getAnimations()[0].currentTime);
    const before = await rotation();
    await page.waitForTimeout(230);
    assert.ok((await rotation()) > before);
    await click(".stage .play");
    await page.waitForSelector(".stage .lucide-play");
    await page.waitForTimeout(850);
    const paused = await rotation();
    await page.waitForTimeout(170);
    assert.equal(await rotation(), paused);
    if (mobile) await click(".modes button:first-child");
    await page.waitForSelector(".translated");
    assert.equal(await page.locator(".translated").count(), 1);
    await click(".verse-tools button:first-child");
    await page.waitForSelector(".translated", { state: "detached" });
    await click(".verse-tools button:first-child");
    assert.equal(await page.locator(".translated").count(), 16);
    await click(".verse-tools button:last-child");
    await click(".sync-adjust button:nth-of-type(2)");
    assert.match(await page.locator(".sync-adjust output").innerText(), /0\.1/);
    await click(".verse-tools button:last-child");
    await page.locator(".verses button").nth(8).click();
    await page.waitForFunction(
      () => Number(document.querySelector(".stage .timeline input").value) > 80,
    );
    await shot("words");
    await click(".stage .play");
    for (const preset of ["pulse", "lyrics", "immersive", "quiet", "classic"]) {
      await studio();
      await apply(preset);
      if (preset === "pulse" && mobile) await click(".modes button:nth-child(2)");
      await fit();
      await shot(preset);
    }
    await studio();
    await click('[data-preset="vinyl"]');
    await click('[data-section="light"]');
    await page.selectOption('[data-setting="meter"]', "off");
    await click("dialog .close");
    assert.equal(await page.locator(".stage .audio-meter,.stage .overline .bars").count(), 0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(
      () => document.querySelector(".stage .spindle").getAnimations().length === 0,
    );
    await click(".stage .lucide-ellipsis");
    await click("dialog .lucide-moon");
    await click(".minutes button");
    await page.waitForSelector(".timer-badge");
    await click(".timer-badge");
    await click(".sleep-panel ~ .settings-group .destructive");
    await page.waitForSelector(".timer-badge", { state: "detached" });
    await page.reload({ waitUntil: "domcontentloaded" });
    const local = await page.evaluate(() =>
      Object.fromEntries(Object.entries(localStorage).filter(([k]) => /themes|look|verses/.test(k))),
    );
    assert.match(JSON.stringify(local), /Test/);
    assert.match(Object.values(local).join(""), /"delay":100/);
    assert.ok(!JSON.stringify(local).includes(url));
    assert.deepEqual(errors, []);
    console.log("PASS style studio, presets, rotation, lyrics, timers and persistence", width, height);
  } catch (e) {
    await page.screenshot({ path: dir + "/" + width + "-fail.jpg" });
    console.log("Errors", errors);
    throw e;
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
}
await test(chromium, 1320, 855);
await test(webkit, 390, 844, true);
await test(chromium, 320, 568, true);
