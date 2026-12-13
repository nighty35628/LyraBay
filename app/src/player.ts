import { useSyncExternalStore } from "react";
import { nativePlayer, invoke, request, streamURL, getArt } from "./api";
import { Queue } from "./queue";
import { artist, type Command, type PlayerState, type Profile, type Song } from "./types";

const blank = (): PlayerState => ({
  items: [],
  currentID: null,
  repeatMode: "off",
  shuffled: false,
  phase: "idle",
  elapsed: 0,
  duration: 0,
  volume: 0.7,
  transcoding: false,
  recent: [],
  reportPlays: false,
  preferMP3: false,
});
let state = blank();
let playhead = 0;
const observers = new Set<() => void>(),
  ticks = new Set<() => void>();
function subscribe(callback: () => void) {
  observers.add(callback);
  return () => {
    observers.delete(callback);
  };
}
function tick(callback: () => void) {
  ticks.add(callback);
  return () => {
    ticks.delete(callback);
  };
}
export const snapshot = () => state;
export const position = () => playhead;
export function usePlayer() {
  return useSyncExternalStore(subscribe, snapshot);
}
export function useElapsed() {
  return useSyncExternalStore(tick, position);
}
export function current(p = state) {
  return p.items.find((item) => item.id === p.currentID)?.song;
}
const clamp = (n: number, max: number) => Math.max(0, Math.min(n, max));
function publish(patch: Partial<PlayerState>) {
  if (patch.elapsed != null && playhead !== patch.elapsed) {
    playhead = patch.elapsed;
    ticks.forEach((notify) => notify());
  }
  if (
    Object.keys(patch).some(
      (k) => k !== "elapsed" && patch[k as keyof PlayerState] !== state[k as keyof PlayerState],
    )
  ) {
    state = { ...state, ...patch, elapsed: playhead };
    observers.forEach((notify) => notify());
  }
}

let revision = -1,
  epoch = 0,
  serial = 0,
  received = 0;
let timer: number | undefined;
let local: LocalPlayer | undefined;
let connected = false;
let onFailure: ((e: unknown) => void) | undefined;
type Snapshot = Partial<PlayerState> & { revision: number };
async function sync(cmd?: Command) {
  if (!connected || !nativePlayer) return;
  const generation = epoch,
    order = ++serial;
  try {
    const result = await invoke<Snapshot>(
      cmd ? { action: "command", ...cmd, revision } : { action: "player", revision },
    );
    if (generation !== epoch || order < received) return;
    received = order;
    const { revision: v, ...patch } = result;
    revision = v;
    publish(patch);
  } catch (e) {
    if (cmd) onFailure?.(e);
  }
}
async function poll() {
  const token = epoch;
  if (document.visibilityState !== "hidden") await sync();
  if (epoch === token && connected) {
    timer = window.setTimeout(
      poll,
      document.hidden ? 3000 : state.phase === "playing" || state.phase === "loading" ? 260 : 1000,
    );
  }
}
export function startPlayer(profile: Profile, errors: (e: unknown) => void) {
  connected = true;
  onFailure = errors;
  if (nativePlayer) {
    void poll();
    document.addEventListener("visibilitychange", onVisible);
  } else local = new LocalPlayer(profile);
}
function onVisible() {
  if (!document.hidden) void sync();
}
export function stopPlayer(erase = false) {
  connected = false;
  epoch++;
  revision = -1;
  document.removeEventListener("visibilitychange", onVisible);
  window.clearTimeout(timer);
  local?.dispose(erase);
  local = undefined;
  publish(blank());
}
export function command(cmd: Command) {
  if (nativePlayer) void sync(cmd);
  else local?.act(cmd);
}
const mediaAction: Partial<Record<MediaSessionAction, Command>> = {
  play: { kind: "resume" },
  pause: { kind: "pause" },
  previoustrack: { kind: "previous" },
  nexttrack: { kind: "next" },
  stop: { kind: "pause" },
};
class LocalPlayer {
  private audio = new Audio();
  private queue = new Queue();
  private key: string;
  private previous = 0.7;
  private offset = 0;
  private played = 0;
  private counted = false;
  private started = false;
  private last = 0;
  private lastSave = 0;
  private serial = 0;
  private ending = false;
  constructor(profile: Profile) {
    this.key = "LyraBay.player." + profile.identity;
    const defaults = blank();
    let pos = 0;
    try {
      const saved = JSON.parse(localStorage.getItem(this.key) || "{}");
      this.queue.restore(saved.queue || {});
      if (Array.isArray(saved.recent))
        defaults.recent = saved.recent.filter((x: Song) => x?.id && x.title).slice(0, 100);
      if (Number.isFinite(saved.volume)) defaults.volume = clamp(saved.volume, 1);
      defaults.reportPlays = saved.reportPlays === true;
      defaults.preferMP3 = saved.preferMP3 === true;
      if (
        Number.isFinite(saved.position) &&
        saved.position > 0 &&
        saved.position < (this.queue.song?.duration || 0) - 0.5
      )
        pos = saved.position;
    } catch {}
    this.audio.volume = defaults.volume;
    publish({
      ...defaults,
      ...this.data(),
      phase: this.queue.song ? "paused" : "idle",
      elapsed: pos,
      duration: this.queue.song?.duration || 0,
    });
    window.addEventListener("pagehide", this.save);
    if (navigator.mediaSession) {
      for (const [action, cmd] of Object.entries(mediaAction))
        try {
          navigator.mediaSession.setActionHandler(action as MediaSessionAction, () => this.act(cmd));
        } catch {}
      try {
        navigator.mediaSession.setActionHandler("seekto", ({ seekTime }) => {
          if (seekTime != null) this.act({ kind: "seek", value: seekTime });
        });
      } catch {}
    }
  }
  private data() {
    const { items, currentID, repeatMode, shuffled } = this.queue;
    return { items, currentID, repeatMode, shuffled };
  }
  private save = () => {
    this.lastSave = Date.now();
    try {
      localStorage.setItem(
        this.key,
        JSON.stringify({
          queue: this.queue,
          recent: state.recent,
          volume: state.volume,
          reportPlays: state.reportPlays,
          preferMP3: state.preferMP3,
          position: playhead,
        }),
      );
    } catch {}
  };
  private report(song: Song, submission: boolean) {
    if (state.reportPlays) request("scrobble", { id: song.id, submission }).catch(() => {});
  }
  private updateMedia(song: Song, serial: number) {
    if (!("mediaSession" in navigator)) return;
    const info = { title: song.title, artist: artist(song), album: song.album };
    try {
      navigator.mediaSession.metadata = new MediaMetadata(info);
      if (song.coverArt)
        void getArt(song.coverArt, 512)
          .then((src) => {
            if (this.serial === serial)
              navigator.mediaSession.metadata = new MediaMetadata({ ...info, artwork: [{ src }] });
          })
          .catch(() => {});
    } catch {}
  }
  private updateClock() {
    if (navigator.mediaSession && state.duration)
      try {
        navigator.mediaSession.setPositionState({
          duration: state.duration,
          position: clamp(playhead, state.duration),
          playbackRate: 1,
        });
      } catch {}
  }
  private play() {
    const index = this.serial;
    publish({ phase: "loading" });
    this.audio.play().catch((error) => {
      if (index !== this.serial || error.name === "AbortError") return;
      if (error.name === "NotAllowedError") publish({ phase: "paused" });
      else this.fail();
    });
  }
  private fail() {
    if (!state.transcoding && this.queue.song?.suffix?.toLowerCase() !== "mp3") {
      this.open(playhead, true, true, true);
    } else {
      this.serial++;
      this.audio.pause();
      publish({ phase: "failed" });
    }
  }
  private clearSource() {
    this.serial++;
    this.audio.pause();
    this.audio.removeAttribute("src");
    this.audio.load();
  }
  private open(at = 0, play = true, force = false, same = false) {
    const song = this.queue.song;
    this.clearSource();
    if (!song) {
      if (navigator.mediaSession) navigator.mediaSession.metadata = null;
      publish({ ...this.data(), phase: "idle", elapsed: 0, duration: 0, transcoding: false });
      return;
    }
    const ext = song.suffix?.toLowerCase() || "";
    const transcode =
      force ||
      state.preferMP3 ||
      (["ogg", "opus", "oga"].includes(ext) && !this.audio.canPlayType("audio/ogg"));
    this.offset = transcode && ext !== "mp3" ? Math.floor(at) : 0;
    if (!same) {
      this.started = false;
      this.played = 0;
      this.counted = false;
    }
    this.last = at;
    this.ending = false;
    const serial = this.serial;
    const a = (this.audio = new Audio());
    a.volume = state.volume;
    a.preload = play ? "auto" : "none";
    const valid = () => this.serial === serial;
    publish({
      ...this.data(),
      phase: play ? "loading" : "paused",
      elapsed: at,
      duration: song.duration || 0,
      transcoding: transcode,
    });
    a.onloadedmetadata = () => {
      if (!valid()) return;
      if (at > this.offset + 0.05 && !this.offset)
        try {
          a.currentTime = at;
        } catch {}
      if (Number.isFinite(a.duration) && a.duration > 0 && !transcode) publish({ duration: a.duration });
      this.updateClock();
    };
    a.onplaying = () => {
      if (!valid() || a.paused) return;
      publish({ phase: "playing" });
      if (!this.started) {
        this.started = true;
        this.report(song, false);
        publish({ recent: [song, ...state.recent.filter((s) => s.id !== song.id)].slice(0, 100) });
        this.save();
      }
      if (navigator.mediaSession) navigator.mediaSession.playbackState = "playing";
      this.updateClock();
    };
    a.onpause = () => {
      if (!valid() || a.ended || a.error) return;
      publish({ phase: "paused" });
      if (navigator.mediaSession) navigator.mediaSession.playbackState = "paused";
      this.save();
    };
    a.onwaiting = () => {
      if (valid() && !a.paused) publish({ phase: "loading" });
    };
    a.ontimeupdate = () => {
      if (!valid() || a.seeking || a.readyState === 0) return;
      const n = a.currentTime + this.offset;
      const delta = n - this.last;
      this.last = n;
      publish({ elapsed: n });
      if (!this.counted && delta > 0 && delta < 1.5 && state.phase === "playing" && state.duration > 0) {
        this.played += delta;
        if (this.played >= Math.min(240, state.duration / 2)) {
          this.counted = true;
          this.report(song, true);
        }
      }
      if (Date.now() - this.lastSave > 10000) this.save();
    };
    a.onended = () => {
      if (!valid() || this.ending) return;
      this.ending = true;
      if (state.duration > playhead + 5 && transcode) {
        this.fail();
        return;
      }
      if (this.queue.advance(1, true)) this.open();
      else {
        this.clearSource();
        publish({ phase: "paused", elapsed: 0 });
        if (navigator.mediaSession) navigator.mediaSession.playbackState = "paused";
      }
      this.save();
    };
    a.onerror = () => {
      if (valid()) this.fail();
    };
    a.src = streamURL(song.id, transcode, this.offset);
    this.updateMedia(song, serial);
    if (play) this.play();
  }
  act(cmd: Command): void {
    const q = this.queue,
      active = state.phase === "playing" || state.phase === "loading";
    switch (cmd.kind) {
      case "play":
        if (q.replace(cmd.songs, cmd.index, cmd.shuffle)) this.open();
        break;
      case "enqueue":
        if (q.append(cmd.songs, cmd.next)) this.open(0, false);
        break;
      case "toggle":
        return this.act({ kind: active ? "pause" : "resume" });
      case "pause":
        if (active) {
          this.audio.pause();
          publish({ phase: "paused" });
        }
        break;
      case "resume":
        if (!active && q.song) {
          if (!this.audio.getAttribute("src") || state.phase === "failed") this.open(playhead);
          else this.play();
        }
        break;
      case "previous":
        if (playhead > 3 || !q.advance(-1)) return this.act({ kind: "seek", value: 0 });
        this.open();
        break;
      case "next":
        if (q.advance(1)) this.open();
        break;
      case "select":
        if (cmd.id === q.currentID) return this.act({ kind: "toggle" });
        if (q.select(cmd.id)) this.open();
        break;
      case "seek": {
        if (!q.song) return;
        const to = clamp(cmd.value, Math.max(0, state.duration - 0.05));
        this.last = to;
        if (!this.audio.getAttribute("src")) publish({ elapsed: to });
        else if (
          (state.transcoding && q.song.suffix?.toLowerCase() !== "mp3") ||
          this.audio.readyState === 0
        )
          this.open(to, active, state.transcoding, true);
        else {
          this.audio.currentTime = to;
          publish({ elapsed: to });
          this.updateClock();
        }
        break;
      }
      case "mute":
        if (state.volume > 0) this.previous = state.volume;
        return this.act({ kind: "volume", value: state.volume ? 0 : this.previous });
      case "volume":
        this.audio.volume = clamp(cmd.value, 1);
        publish({ volume: clamp(cmd.value, 1) });
        break;
      case "shuffle":
        q.shuffle();
        break;
      case "repeat":
        q.repeatMode = q.repeatMode === "off" ? "all" : q.repeatMode === "all" ? "one" : "off";
        break;
      case "remove":
        if (q.remove(cmd.id)) this.open(0, active);
        break;
      case "clear":
        q.keep();
        break;
      case "move":
        q.move(cmd.id, cmd.by);
        break;
      case "clearHistory":
        publish({ recent: [] });
        break;
      case "reportPlays":
        publish({ reportPlays: cmd.on });
        break;
      case "preferMP3":
        publish({ preferMP3: cmd.on });
        break;
    }
    publish(this.data());
    this.save();
  }
  dispose(erase: boolean) {
    this.clearSource();
    window.removeEventListener("pagehide", this.save);
    try {
      if (erase) localStorage.removeItem(this.key);
      else this.save();
    } catch {}
    if (navigator.mediaSession) {
      navigator.mediaSession.metadata = null;
      for (const action of [...Object.keys(mediaAction), "seekto"])
        try {
          navigator.mediaSession.setActionHandler(action as MediaSessionAction, null);
        } catch {}
    }
  }
}
