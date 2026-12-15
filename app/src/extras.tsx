import { useState, useEffect, useSyncExternalStore } from "react";
import { Moon, SlidersHorizontal } from "lucide-react";
import { mac, desktop, invoke } from "./api";
import { useUI, SettingsLink, Toggle } from "./ui";
import { looks } from "./looks";
import { usePlayer, command, current, useElapsed, followDesktopLyrics } from "./player";
import { artist } from "./types";
import { nowLine, useText } from "./verses";

let overlays = { mini: false, lyrics: false, locked: false };
const notify = new Set<() => void>();
function update(value: Partial<typeof overlays>) {
  overlays = { ...overlays, ...value };
  notify.forEach((fn) => fn());
}
function watch(fn: () => void) {
  notify.add(fn);
  return () => {
    notify.delete(fn);
  };
}
const useWindows = () => useSyncExternalStore(watch, () => overlays);
export function overlayEvent(event: string) {
  if (event === "miniClosed") update({ mini: false });
  if (event === "lyricsClosed") update({ lyrics: false, locked: false });
  if (event === "lyricsLocked") update({ locked: true });
}
export function hideWindows() {
  update({ mini: false, lyrics: false, locked: false });
}
export function Windows() {
  const enabled = useWindows();
  const p = usePlayer();
  const song = current(p);
  const text = useText(song, enabled.lyrics);
  const line = nowLine(text, useElapsed(), looks.use());
  const { error, t } = useUI();
  const main = line?.main || song?.title || "LyraBay";
  const sub = line?.translation || line?.reading || (!line && song ? artist(song) : "");
  useEffect(() => {
    followDesktopLyrics(enabled.lyrics);
    return () => followDesktopLyrics(false);
  }, [enabled.lyrics]);
  const playing = p.phase === "playing" || p.phase === "loading";
  useEffect(() => {
    if (!mac && !desktop) return;
    void invoke({
      action: "windows",
      ...enabled,
      main,
      sub,
      title: song?.title || "LyraBay",
      artist: song ? artist(song) : "",
      playing,
      chinese: t("en", "zh") === "zh",
    }).catch(error);
  }, [enabled, main, sub, song?.title, song?.artist, playing, t, error]);
  useEffect(
    () => () => {
      void invoke({ action: "windows", mini: false, lyrics: false }).catch(() => {});
    },
    [],
  );
  return null;
}
function sleepLabel(sleep: number, zh: boolean) {
  if (sleep === -1) return zh ? "本首结束" : "End of track";
  return Math.max(0, Math.ceil((sleep - Date.now()) / 60000)) + (zh ? " 分钟" : " min");
}
export function SleepBadge() {
  const { t, dialog } = useUI();
  const { sleep } = usePlayer();
  const [, tick] = useState(0);
  useEffect(() => {
    if (sleep <= 0) return;
    const timer = setInterval(() => tick((v) => v + 1), 15000);
    return () => clearInterval(timer);
  }, [sleep]);
  if (!sleep) return null;
  return (
    <button className="timer-badge" onClick={() => dialog({ kind: "sleep" })}>
      <Moon size={14} />
      {sleepLabel(sleep, t("en", "zh") === "zh")}
    </button>
  );
}
export function Sleep() {
  const { t, dialog } = useUI();
  const p = usePlayer();
  const [mins, change] = useState(30);
  function set(value: number) {
    command({ kind: "sleep", value: value > 0 ? Date.now() + value * 60000 : value });
    dialog(null);
  }
  return (
    <>
      <div className="sleep-panel">
        <Moon size={28} />
        <strong>{p.sleep ? sleepLabel(p.sleep, t("en", "zh") === "zh") : t("Off", "未开启")}</strong>
        {p.sleep > 0 && (
          <small>
            {t("Pause at ", "预计暂停时间 ")}
            {new Date(p.sleep).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </small>
        )}
      </div>
      <div className="minutes">
        {[15, 30, 45, 60].map((x) => (
          <button className="soft" key={x} onClick={() => set(x)}>
            {x}
            {t(" min", " 分钟")}
          </button>
        ))}
      </div>
      <label className="preference">
        <span>
          {t("Custom", "自定义")} · {mins}
          {t(" min", " 分钟")}
        </span>
        <input type="range" min="1" max="180" value={mins} onChange={(e) => change(+e.target.value)} />
      </label>
      <div className="settings-group">
        <button className="preference" onClick={() => set(mins)}>
          {t("Pause after ", "播放 ")}
          {mins}
          {t(" minutes", " 分钟后暂停")}
        </button>
        <button className="preference" disabled={!p.currentID} onClick={() => set(-1)}>
          {t("Stop after this track", "播完当前歌曲后停止")}
        </button>
        {p.sleep !== 0 && (
          <button className="preference destructive" onClick={() => set(0)}>
            {t("Cancel timer", "关闭定时")}
          </button>
        )}
      </div>
    </>
  );
}
export function Extras() {
  const { t, dialog } = useUI();
  const p = usePlayer();
  const enabled = useWindows();
  return (
    <div className="settings-group">
      <SettingsLink
        label={t("Player style", "播放页样式")}
        icon={SlidersHorizontal}
        action={() => dialog({ kind: "styles" })}
      />
      <SettingsLink
        label={t("Sleep timer", "睡眠定时")}
        desc={p.sleep ? sleepLabel(p.sleep, t("en", "zh") === "zh") : undefined}
        icon={Moon}
        action={() => dialog({ kind: "sleep" })}
      />
      {(mac || desktop) && (
        <>
          <Toggle
            label={t("Floating mini player", "迷你播放器")}
            checked={enabled.mini}
            change={(mini) => update({ mini })}
          />
          <Toggle
            label={t("Desktop lyrics", "桌面歌词")}
            checked={enabled.lyrics}
            change={(lyrics) => update({ lyrics, locked: false })}
          />
          {enabled.lyrics && (
            <Toggle
              label={t("Lock desktop lyrics", "锁定桌面歌词")}
              description={t("Clicks pass through. Unlock here.", "鼠标点击将穿透窗口，可在这里解锁。")}
              checked={enabled.locked}
              change={(locked) => update({ locked })}
            />
          )}
        </>
      )}
    </div>
  );
}
