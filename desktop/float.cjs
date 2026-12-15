const { ipcRenderer } = require("electron");
window.addEventListener("DOMContentLoaded", () => {
  const q = (s) => document.querySelector(s);
  document
    .querySelectorAll("button")
    .forEach((btn) => btn.addEventListener("click", () => ipcRenderer.send("float-control", btn.id)));
  ipcRenderer.on("float-state", (_, v) => {
    const mini = v.mode === "mini";
    document.body.className = v.mode;
    document.documentElement.lang = v.chinese ? "zh-Hans" : "en";
    q("strong").textContent = mini ? v.title : v.main;
    q("small").textContent = mini ? v.artist : v.sub;
    q("#toggle").textContent = v.playing ? "Ⅱ" : "▶";
    const labels = v.chinese
      ? ["上一首", "播放或暂停", "下一首", "锁定，在设置里解锁", "关闭"]
      : ["Previous", "Play or pause", "Next", "Lock · Unlock in Settings", "Close"];
    document.querySelectorAll("button").forEach((btn, i) => {
      btn.title = labels[i];
      btn.setAttribute("aria-label", labels[i]);
    });
  });
});
