// Used only by the iOS Simulator and Android instrumentation targets.
// The local fixture returns silent PCM. All commands go through real UI controls.
(() => {
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const el = (s) => document.querySelector(s);
  const click = (s) => {
    const node = el(s);
    if (!node) throw Error("Missing " + s);
    node.closest("button")?.click();
  };
  async function until(step, check) {
    window.testStep = step;
    for (let i = 0; i < 120; i++) {
      if (check()) return;
      await delay(200);
    }
    throw Error(step);
  }
  function fill(name, value) {
    const field = el("input[name=" + name + "]");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  }
  async function run() {
    const platform = document.documentElement.dataset.host;
    if (!["ios", "android"].includes(platform)) throw Error("Missing native bridge");
    await until("sign-in form", () => el("form .primary"));
    fill("address", "http://127.0.0.1:4173");
    fill("user", "Nova");
    fill("password", "sample");
    await delay(250);
    click("form .primary");
    await until("album artwork", () => el(".jacket img")?.naturalWidth > 0);
    click(".spot-copy .primary");
    await until("native audio", () => Number(el(".middle input")?.value) > 0.4);
    click(".dock-left .track");
    await until("now playing", () => el(".stage .main-art img")?.naturalWidth > 0);
    await delay(800);
    click(".stage .lucide-ellipsis");
    await until("style menu", () => el("dialog .lucide-sliders-horizontal"));
    click("dialog .lucide-sliders-horizontal");
    await until("style studio", () => el('[data-preset="vinyl"]'));
    click('[data-preset="vinyl"]');
    await until("rotating record", () => el(".stage [data-cover=vinyl]") && el(".stage .meter-top"));
    click("dialog .close");
    await until("native PCM samples", () => Number(el(".stage .meter-top")?.dataset.sampleRate) > 0);
    click(".stage .lucide-ellipsis");
    await until("reopen menu", () => el("dialog .lucide-sliders-horizontal"));
    click("dialog .lucide-sliders-horizontal");
    await until("classic preset", () => el('[data-preset="classic"]'));
    click('[data-preset="classic"]');
    await until("restore classic", () => el(".stage [data-cover=rounded]"));
    click("dialog .close");
    const initialArt = el(".main-art img").currentSrc;
    const tone = el(".stage").style.getPropertyValue("--tone");
    click(".stage .lucide-skip-forward");
    await until("next track", () => el(".stage h1")?.textContent === "Leaving the City");
    await until("new palette", () => el(".stage").style.getPropertyValue("--tone") !== tone);
    await until("continued playback", () => Number(el(".timeline.large input")?.value) > 0.6);
    click(".modes button:first-child");
    await until("lyrics", () => el(".verses button:nth-of-type(4)"));
    document.querySelectorAll(".verses button")[3].click();
    await until("lyric seek", () => Number(el(".timeline.large input")?.value) >= 30);
    await delay(1200);
    await until("audio after seek", () => Number(el(".timeline.large input")?.value) > 30.5);
    click(".modes button:last-child");
    await until("queue", () => document.querySelectorAll(".queue-item").length === 6);
    click(".modes button:nth-child(2)");
    await until("cover page", () => el(".stage.solo"));
    click(".stage .play");
    await until("pause", () => el(".stage .play .lucide-play"));
    // A successful playback callback can precede the first composited frame
    // when switching back from a hidden panel, especially on software GPUs.
    await until("second cover", () => {
      const img = el(".main-art .art:last-child img");
      return (
        img?.naturalWidth > 0 &&
        img.currentSrc !== initialArt &&
        img.getBoundingClientRect().width > 100 &&
        !el(".main-art .depart") &&
        Number(getComputedStyle(img).opacity) > 0.99
      );
    });
    await el(".main-art img").decode();
    for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
    await delay(900);
    if (
      el(".main-art").getBoundingClientRect().left < 0 ||
      el(".controls.large").getBoundingClientRect().bottom > innerHeight + 2
    )
      throw Error("Overflow");
    window.testStep = "PASS";
  }
  run().catch((err) => {
    window.testStep = "FAIL " + err.message;
  });
  return true;
})();
