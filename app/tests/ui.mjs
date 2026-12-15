import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, webkit } from "playwright";
import { fixture } from "./server.mjs";

const gallery = process.argv.includes("--gallery");
const dir = "out/screens";
await mkdir(dir, { recursive: true });

const logs = [];
async function run(
  browser,
  width,
  height,
  { mobile = false, zh = false, tag = "test", reduce = false, quick = false } = {},
) {
  // Every viewport edits playlists and favorites. Never reuse the preceding case's server state.
  const { url, server, stats } = await fixture();
  const ctx = await browser.newContext({
    viewport: { width, height },
    hasTouch: mobile,
    isMobile: mobile,
    locale: zh ? "zh-CN" : "en-US",
    reducedMotion: reduce ? "reduce" : "no-preference",
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8500);
  page.on("pageerror", (e) => logs.push(width + " " + e.message.split("?")[0]));
  page.on("request", (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(url)) logs.push("Unexpected external request");
  });
  const click = async (selector) => page.locator(selector).first().click();
  const shot = async (label) => {
    if (!gallery || quick) return;
    await page.waitForTimeout(760);
    await page.screenshot({ path: dir + "/" + label + tag + ".jpg", quality: 93 });
  };
  async function fits(selector) {
    const bad = await page.locator(selector).evaluateAll((nodes) =>
      nodes
        .filter((el) => {
          if (!el.getClientRects().length) return false;
          const r = el.getBoundingClientRect();
          return r.left < -2 || r.right > innerWidth + 2 || r.bottom > innerHeight + 2 || r.top < -2;
        })
        .map((el) => [el.className, el.getBoundingClientRect().toJSON()]),
    );
    assert.deepEqual(bad, [], width + "×" + height + " overflow " + JSON.stringify(bad));
  }
  try {
    await page.goto(url);
    await page.fill('[name="address"]', url);
    await page.fill('[name="user"]', "Nova");
    await page.fill('[name="password"]', "sample");
    await click(".sign-in .primary");
    await page.waitForSelector(".jacket img");
    await page.waitForFunction(() => document.querySelector(".jacket img")?.naturalWidth > 0);
    if (height > 550) await fits(".spotlight,.record,.picks,.mobile-tabs,.dock");
    await click(".spot-copy .primary");
    await page.waitForFunction(() => Number(document.querySelector(".middle input")?.value) > 0.25);
    await page.evaluate(() => (document.querySelector(".scroll").scrollTop = 0));
    await shot("home");
    await click(".dock-left .track");
    await page.waitForSelector(".stage .main-art img");
    await page.waitForTimeout(reduce ? 50 : 640);
    assert.equal(await page.locator(".shared-art").count(), 1);
    await fits(
      ".stage-head,.stage-foot,.main-art,.now-title,.controls.large,.stage .quality,.stage .timeline,.stage-right",
    );
    if (reduce) assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
    if (quick) {
      console.log("PASS compact layout", width, height);
      return;
    }
    const seek = page.locator(".timeline.large input");
    // The view-transition overlay can still intercept a raw drag on a busy runner.
    await seek.hover({ trial: true });
    const box = await seek.boundingBox();
    await page.mouse.move(box.x + 14, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.385, box.y + box.height / 2, { steps: 7 });
    await page.mouse.up();
    await page.waitForFunction(() => Number(document.querySelector(".timeline.large input").value) > 76);
    await shot("player");
    if (mobile) await click(".modes button:first-child");
    await page.waitForSelector(".verses [aria-current=true]");
    if (mobile) await shot("lyrics");
    await page.locator(".verses button").nth(3).click();
    await page.waitForFunction(() => {
      const x = Number(document.querySelector(".timeline.large input").value);
      return x >= 30 && x < 36;
    });
    await click(".modes button:last-child");
    await page.waitForSelector(".queue-item");
    assert.equal(await page.locator(".queue-item").count(), 6);
    await shot("queue");
    if (!mobile) await page.locator(".queue-item").nth(2).hover();
    await page.locator(".queue-item").nth(2).locator(".qkeys button").last().click();
    assert.equal(await page.locator(".queue-item").count(), 5);
    await click(".modes button:nth-child(2)");
    await page.waitForSelector(".main-art");
    const tone = await page.locator(".stage").evaluate((el) => el.style.getPropertyValue("--tone"));
    const art = await page.locator(".main-art").boundingBox();
    const x = art.x + art.width * 0.77,
      y = art.y + art.height * 0.45;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 115, y + 5, { steps: 6 });
    await page.mouse.up();
    await page.waitForFunction(
      (prev) => document.querySelector(".stage").style.getPropertyValue("--tone") !== prev,
      tone,
    );
    assert.match(await page.locator(".now-title").innerText(), /Leaving/);
    await page.waitForTimeout(790);
    await shot("switch");
    await click(".stage .play");
    await page.waitForSelector(".stage .play .lucide-play");
    await click(".stage-head button");
    await page.waitForSelector(".workspace:not(.backstage)");
    await page.waitForTimeout(600);
    if (!mobile) {
      await click(".rail-scroll .card-art");
      await page.waitForSelector(".detail .row");
      await shot("album");
      await click(".row .icon:has(.lucide-ellipsis)");
      await page.waitForSelector("dialog");
      await click(".preference:has(.lucide-list-plus)");
      await click("dialog .preference:has(.lucide-plus)");
      await page.fill("dialog .field input", "River");
      await click("dialog .primary");
      await page.waitForFunction(() => document.querySelector("aside").innerText.includes("River"));
      await click(".detail .icon:has(.lucide-heart)");
      await page.waitForSelector(".detail .icon.liked");
      await page.fill(".searchbox input", "Stillwater");
      await page.waitForSelector(".search .row");
      assert.equal(await page.locator(".search .row").count(), 6);
      await click("aside .user");
      await page.selectOption("dialog .preference select >> nth=1", "light");
      assert.equal(await page.locator("html").getAttribute("data-theme"), "light");
      await click("dialog .close");
    } else {
      await click(".mobile-tabs button:last-child");
      await page.waitForSelector(".collection");
      await click(".collection button:nth-child(3)");
      await page.waitForSelector(".songs .row");
    }
    const storage = await page.evaluate(() => JSON.stringify(localStorage));
    assert(!storage.includes("sample") && !storage.includes(url));
    // Paused media can keep a range request open indefinitely. Check the
    // active view's actual artwork and the fresh sign-in form on reload.
    await page.waitForFunction(
      (selector) => {
        const art = document.querySelector(selector);
        return art instanceof HTMLImageElement && art.complete && art.naturalWidth > 0;
      },
      mobile ? ".songs .row .art img" : ".search .row .art img",
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("form [name=password]");
    for (const name of ["address", "user", "password"]) {
      assert.equal(await page.locator("form input[name=" + name + "]").inputValue(), "");
    }
    console.log("PASS stream, artwork, lyrics, queue, navigation, session privacy", width, height);
  } catch (e) {
    await page.screenshot({ path: dir + "/failure-" + width + ".jpg", quality: 87 });
    throw e;
  } finally {
    await ctx.close();
    server.closeAllConnections();
    server.close();
    assert.equal(stats.authErrors, 0);
    assert(stats.stream > 0);
  }
}
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch(
    engine === chromium ? { executablePath: process.env.CHROME_PATH } : {},
  );
  try {
    if (engine === chromium) {
      await run(browser, 1360, 850, { tag: "" });
      await run(browser, 1280, 810, { zh: true, tag: "-cn" });
      await run(browser, 360, 800, { mobile: true, tag: "-android", reduce: true });
      await run(browser, 810, 385, { mobile: true, quick: true });
    } else {
      await run(browser, 390, 844, { mobile: true, zh: true, tag: "-iphone" });
      await run(browser, 320, 568, { mobile: true, quick: true });
      await run(browser, 768, 1024, { mobile: true, quick: true });
      await run(browser, 1024, 640, { quick: true, reduce: true });
    }
  } finally {
    await browser.close();
  }
}
assert.deepEqual(logs, []);
console.log("PASS no external requests or page errors");
