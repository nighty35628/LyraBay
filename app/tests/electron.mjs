import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { _electron } from "playwright";
import { fixture } from "./server.mjs";

// Exercise the actual preload, sandbox, custom media protocol and renderer.
// Keep this test independent of the developer's account and OS keyring.
const { url, server, stats } = await fixture(0, { testTone: true });
const sandbox = await mkdtemp(join(tmpdir(), "lyrabay-test-"));
let app;
try {
  const start = join(sandbox, "start.cjs");
  await writeFile(
    start,
    [
      "const {app,safeStorage}=require('electron')",
      "safeStorage.isAsyncEncryptionAvailable=async()=>false",
      "app.on('browser-window-created',(_,w)=>{w.once('ready-to-show',()=>{w.webContents.setAudioMuted(true);setImmediate(()=>w.hide())})})",
      "require(" + JSON.stringify(resolve("out/desktop/main.cjs")) + ")",
    ].join("\n"),
  );
  app = await _electron.launch({
    executablePath: process.env.ELECTRON_PATH,
    args: ["--user-data-dir=" + join(sandbox, "profile"), start],
    timeout: 45000,
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(25000);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.fill('[name="address"]', url);
  await page.fill('[name="user"]', "Nova");
  await page.fill('[name="password"]', "sample");
  await page.click("form .primary");
  await page.waitForSelector(".jacket img");
  assert.equal(await page.evaluate(() => typeof window.require), "undefined");
  assert.equal(await page.evaluate(() => document.documentElement.dataset.host), "desktop");
  console.log("PASS sandbox, sign-in, library, artwork");
  await page.click(".spot-copy .primary");
  await page.waitForFunction(() => Number(document.querySelector(".middle input")?.value) > 0.4);
  assert.ok(stats.stream > 0);
  console.log("PASS stream and playback");
  await page.click(".dock-left .track");
  await page.waitForSelector(".lyrics");
  await page.click(".stage .lucide-ellipsis");
  await page.click("dialog .lucide-sliders-horizontal");
  await page.click('[data-preset="vinyl"]');
  await page.click("dialog .close");
  await page.waitForFunction(() => {
    const canvas = document.querySelector(".stage .meter-top");
    if (!canvas?.dataset.sampleRate) return false;
    const data = canvas
      .getContext("2d")
      .getImageData(0, 0, canvas.width, Math.floor(canvas.height / 3)).data;
    return data.some((x) => x > 0);
  });
  console.log("PASS desktop stream spectrum");
  await page.locator(".verses button").nth(4).click();
  await page.waitForFunction(() => Number(document.querySelector(".stage input")?.value) > 40);
  await page.click(".stage .play");
  await page.waitForSelector(".stage .play .lucide-play");
  console.log("PASS synchronized lyrics and seek");
  await page.click(".stage .lucide-ellipsis");
  await page.locator("dialog .preference:has(input)").first().click();
  await page.locator("dialog .preference:has(input)").nth(1).click();
  const activePanels = () =>
    app.evaluate(
      ({ BrowserWindow }) =>
        BrowserWindow.getAllWindows().filter((w) => w.webContents.getURL().endsWith("/float.html"))
          .length,
    );
  for (let i = 0; i < 80 && (await activePanels()) !== 2; i++) await page.waitForTimeout(100);
  assert.equal(await activePanels(), 2);
  const mini = app.windows().find((w) => w.url().endsWith("/float.html"));
  assert.ok(mini);
  await mini.waitForSelector("strong:not(:empty)", { state: "attached" });
  await page.locator("dialog .preference:has(input)").nth(1).click();
  await page.locator("dialog .preference:has(input)").first().click();
  await page.click("dialog .close");
  console.log("PASS floating lyrics and mini player");
  await page.keyboard.press("Escape");
  await page.waitForSelector(".workspace:not(.backstage)");
  await page.reload();
  await page.waitForSelector(".dock.has-song");
  assert.ok(Number(await page.locator(".middle input").inputValue()) > 39);
  assert.equal(stats.authErrors, 0);
  assert.deepEqual(errors, []);
  console.log("PASS queue restore");
} finally {
  await app?.close();
  server.closeAllConnections();
  server.close();
  await rm(sandbox, { recursive: true, force: true, maxRetries: 5 });
}
