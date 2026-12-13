import {
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useMemo,
  memo,
} from "react";
import {
  Airplay,
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Disc3,
  Ellipsis,
  ListMusic,
  Mic2,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
  X,
  AudioLines,
  Radio,
} from "lucide-react";
import { apple, iOS, fetchLyrics, invoke } from "./api";
import { type Lyric, type Entry, artist, info, lineAt, lineTime, time } from "./types";
import { command, current, useElapsed, usePlayer } from "./player";
import { Atmosphere, ChangingArt, Cover, tintStyle, usePalette } from "./art";
import { type Tab, Bars, Busy, Empty, HeartButton, Icon, PlayToggle, reduceMotion, useUI } from "./ui";

export function useNarrow() {
  const [narrow, set] = useState(
    () => matchMedia("(max-width: 760px), (max-height: 510px) and (pointer: coarse)").matches,
  );
  useEffect(() => {
    const q = matchMedia("(max-width: 760px), (max-height: 510px) and (pointer: coarse)");
    const listen = () => set(q.matches);
    q.addEventListener("change", listen);
    return () => q.removeEventListener("change", listen);
  }, []);
  return narrow;
}
function styleProgress(progress: number) {
  return { "--fill": Math.min(100, Math.max(0, progress * 100)) + "%" } as CSSProperties;
}
function Progress({ large = false }: { large?: boolean }) {
  const { t } = useUI();
  const { duration } = usePlayer();
  const at = useElapsed();
  const [preview, scrub] = useState<number | null>(null);
  const dragging = useRef(false);
  const when = Math.max(0, Math.min(preview ?? at, duration));
  const seek = (value: number) => {
    command({ kind: "seek", value });
    scrub(null);
  };
  const offset = (event: ReactPointerEvent<HTMLInputElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return duration * Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
  };
  return (
    <div
      className={"timeline" + (large ? " large" : "")}
      style={styleProgress(duration ? when / duration : 0)}
    >
      <span>{time(when)}</span>
      <input
        type="range"
        aria-label={t("Playback position", "播放进度")}
        max={duration || 1}
        disabled={!duration}
        min={0}
        step={0.1}
        value={when}
        aria-valuetext={time(when) + " / " + time(duration)}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.preventDefault();
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          scrub(offset(e));
        }}
        onPointerMove={(e) => {
          if (dragging.current && e.isPrimary) scrub(offset(e));
        }}
        onPointerUp={(e) => {
          if (!dragging.current || !e.isPrimary) return;
          dragging.current = false;
          seek(offset(e));
        }}
        onPointerCancel={() => {
          dragging.current = false;
          scrub(null);
        }}
        onBlur={() => {
          if (dragging.current) {
            dragging.current = false;
            scrub(null);
          }
        }}
        onChange={(e) => {
          const s = Number(e.target.value);
          if (dragging.current) scrub(s);
          else seek(s);
        }}
        onKeyDown={(e) => {
          if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
            e.preventDefault();
            seek(when + (e.key === "ArrowLeft" ? -5 : 5));
          }
        }}
      />
      <span>{time(duration)}</span>
    </div>
  );
}
function SmallProgress() {
  const { duration } = usePlayer();
  const at = useElapsed();
  return (
    <div className="thin-meter" aria-hidden="true">
      <i style={{ transform: "scaleX(" + (duration ? Math.min(at / duration, 1) : 0) + ")" }} />
    </div>
  );
}
function Level() {
  const { t } = useUI();
  const { volume } = usePlayer();
  return (
    <div className="volume">
      <Icon
        size={18}
        glyph={!volume ? VolumeX : volume > 0.52 ? Volume2 : Volume1}
        label={volume ? t("Mute", "静音") : t("Unmute", "取消静音")}
        onClick={() => command({ kind: "mute" })}
      />
      <input
        aria-label={t("Volume", "音量")}
        type="range"
        min="0"
        max="1"
        step="0.01"
        value={volume}
        aria-valuetext={Math.round(volume * 100) + "%"}
        style={styleProgress(volume)}
        onChange={(e) => command({ kind: "volume", value: Number(e.target.value) })}
      />
    </div>
  );
}
function Controls({ large = false }: { large?: boolean }) {
  const { t } = useUI();
  const p = usePlayer();
  const index = p.items.findIndex((e) => e.id === p.currentID);
  const hasNext = index >= 0 && (index + 1 < p.items.length || p.repeatMode === "all");
  const size = large ? 28 : 19;
  const repeat =
    p.repeatMode === "one"
      ? t("Repeat one", "单曲循环")
      : p.repeatMode === "all"
        ? t("Repeat all", "列表循环")
        : t("Repeat off", "顺序播放");
  return (
    <div className={"controls" + (large ? " large" : "")}>
      <Icon
        glyph={Shuffle}
        size={large ? 20 : 17}
        label={t("Shuffle", "随机播放")}
        aria-pressed={p.shuffled}
        className="mode"
        disabled={p.items.length < 2}
        onClick={() => command({ kind: "shuffle" })}
      />
      <Icon
        glyph={SkipBack}
        fill
        size={size}
        disabled={!p.currentID}
        label={t("Previous", "上一首")}
        onClick={() => command({ kind: "previous" })}
      />
      <PlayToggle big={large} />
      <Icon
        glyph={SkipForward}
        fill
        size={size}
        disabled={!hasNext}
        label={t("Next", "下一首")}
        onClick={() => command({ kind: "next" })}
      />
      <Icon
        glyph={p.repeatMode === "one" ? Repeat1 : Repeat}
        className="mode"
        size={large ? 20 : 17}
        label={repeat}
        aria-pressed={p.repeatMode !== "off"}
        disabled={!p.currentID}
        onClick={() => command({ kind: "repeat" })}
      />
    </div>
  );
}
function RoutePicker() {
  const { error } = useUI();
  return apple ? (
    <Icon
      glyph={Airplay}
      size={19}
      label="AirPlay"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        void invoke({ action: "airplay", x: r.x, y: r.y, width: r.width, height: r.height }).catch(error);
      }}
    />
  ) : null;
}
export function Dock({ hidden }: { hidden: boolean }) {
  const { t, open, mix } = useUI();
  const p = usePlayer(),
    song = current(p);
  const next = !!song && (p.items.at(-1)?.id !== p.currentID || p.repeatMode === "all");
  return (
    <footer className={"dock" + (song ? " has-song" : "")}>
      <div className="dock-left">
        <button
          className="track"
          onClick={() => (song ? open() : mix())}
          aria-label={
            song ? t("Open Now Playing", "展开正在播放") : t("Start library radio", "播放私人电台")
          }
        >
          {song ? (
            <Cover
              className={hidden ? "" : "shared-art"}
              name={song.title}
              id={song.coverArt}
              size={144}
              eager
            >
              <span className="row-go">
                <ChevronUp size={21} />
              </span>
            </Cover>
          ) : (
            <span className="empty-record">
              <Radio size={23} />
            </span>
          )}
          <span className="meta">
            <strong key={song?.id}>{song?.title || t("Library radio", "私人电台")}</strong>
            <small>
              {song
                ? p.phase === "failed"
                  ? t("Playback failed · Retry", "播放失败，点按播放重试")
                  : artist(song)
                : t("Play a mix", "从音乐库随机播放")}
            </small>
          </span>
        </button>
        {song && <HeartButton target={{ kind: "id", value: song }} />}
      </div>
      <div className="middle">
        <Controls />
        <Progress />
      </div>
      <div className="dock-right">
        <Level />
        <RoutePicker />
        <Icon
          glyph={Mic2}
          size={19}
          label={t("Lyrics", "歌词")}
          disabled={!song}
          onClick={() => open("lyrics")}
        />
        <Icon glyph={ListMusic} label={t("Queue", "播放队列")} onClick={() => open("queue")} />
      </div>
      <div className="mobile-keys">
        <PlayToggle />
        <Icon
          glyph={SkipForward}
          size={19}
          fill
          disabled={!next}
          onClick={() => command({ kind: "next" })}
          label={t("Next", "下一首")}
        />
        <Icon glyph={ListMusic} label={t("Queue", "播放队列")} onClick={() => open("queue")} />
      </div>
      <SmallProgress />
    </footer>
  );
}
function Lyrics({ lyrics }: { lyrics: Lyric[] }) {
  const { t } = useUI();
  const [lang, select] = useState(0);
  const el = useRef<HTMLDivElement>(null);
  const manual = useRef(0);
  const [follow, setFollow] = useState(true);
  const elapsed = useElapsed();
  const lyric = lyrics[lang] || lyrics[0];
  const index = lineAt(lyric, elapsed);
  const scrollToLine = () => {
    const box = el.current;
    const line = box?.querySelector<HTMLElement>("[aria-current=true]");
    if (box && line)
      box.scrollTo({
        top: line.offsetTop + (line.offsetHeight - box.clientHeight) * 0.5,
        behavior: reduceMotion() ? "auto" : "smooth",
      });
  };
  useEffect(() => {
    if (follow) scrollToLine();
  }, [follow, index, lyric]);
  useEffect(() => {
    const resize = () => {
      if (follow) scrollToLine();
    };
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [follow]);
  useEffect(() => () => clearTimeout(manual.current), []);
  function hold() {
    if (index < 0) return;
    setFollow(false);
    clearTimeout(manual.current);
    manual.current = window.setTimeout(() => setFollow(true), 4500);
  }
  if (!lyric) return <Empty icon={Mic2}>{t("No lyrics for this track", "这首歌暂时没有歌词")}</Empty>;
  return (
    <div className="lyrics">
      {lyrics.length > 1 && (
        <select
          value={lang}
          aria-label={t("Lyrics language", "歌词语言")}
          onChange={(e) => {
            select(Number(e.target.value));
            setFollow(true);
          }}
        >
          {lyrics.map((l, i) => (
            <option key={i} value={i}>
              {l.lang || t("Version ", "版本 ") + (i + 1)}
            </option>
          ))}
        </select>
      )}
      <div
        ref={el}
        className={"verses" + (index < 0 ? " plain" : "")}
        tabIndex={0}
        onWheel={hold}
        onTouchMove={hold}
        onKeyDown={(e) => {
          if (["ArrowUp", "ArrowDown", "PageDown", "PageUp"].includes(e.key)) hold();
        }}
      >
        {lyric.line.map((l, i) => {
          const at = lineTime(lyric, i);
          const label = l.value.trim() || "♪";
          return at == null ? (
            <p key={i}>{label}</p>
          ) : (
            <button
              key={i}
              title={time(at)}
              aria-current={index === i}
              onClick={() => {
                command({ kind: "seek", value: at });
                setFollow(true);
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
      {!follow && (
        <button className="soft resync" onClick={() => setFollow(true)}>
          <AudioLines size={16} />
          {t("Follow", "跟随歌词")}
        </button>
      )}
    </div>
  );
}
function QueuePanel() {
  const { t, mix } = useUI();
  const p = usePlayer();
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current;
    const row = box?.querySelector<HTMLElement>("[aria-current=true]");
    if (row && box) box.scrollTop = Math.max(0, row.offsetTop - 24);
  }, [p.currentID, p.shuffled]);
  return (
    <div className="queue-panel">
      {p.items.length ? (
        <>
          <div className="queue-head">
            <span>{p.items.length + t(" tracks", " 首歌曲")}</span>
            <button
              className="soft"
              disabled={p.items.length <= 1}
              onClick={() => command({ kind: "clear" })}
            >
              {t("Keep current", "只保留当前歌曲")}
            </button>
          </div>
          <div className="queue-scroller" ref={ref}>
            {p.items.map((entry, index) => (
              <QueueItem
                entry={entry}
                key={entry.id}
                first={index === 0}
                last={index === p.items.length - 1}
                active={entry.id === p.currentID}
                playing={entry.id === p.currentID && p.phase === "playing"}
              />
            ))}
          </div>
        </>
      ) : (
        <Empty icon={ListMusic} button={t("Start radio", "播放电台")} action={() => mix()}>
          {t("Your queue is empty.", "队列里还没有歌曲。")}
        </Empty>
      )}
    </div>
  );
}
const QueueItem = memo(function QueueItem({
  entry,
  active,
  playing,
  first,
  last,
}: {
  entry: Entry;
  active: boolean;
  playing: boolean;
  first: boolean;
  last: boolean;
}) {
  const { id, song } = entry;
  const { t } = useUI();
  return (
    <div className="queue-item" aria-current={active}>
      <button className="track" onClick={() => command({ kind: "select", id })}>
        <Cover name={song.title} id={song.coverArt} size={144}>
          {active && <Bars playing={playing} />}
        </Cover>
        <span className="meta">
          <strong>{song.title}</strong>
          <small>{artist(song)}</small>
        </span>
      </button>
      <div className="qkeys">
        <Icon
          glyph={ArrowUp}
          size={16}
          label={t("Move up", "上移")}
          disabled={first}
          onClick={() => command({ kind: "move", by: -1, id })}
        />
        <Icon
          glyph={ArrowDown}
          size={16}
          label={t("Move down", "下移")}
          disabled={last}
          onClick={() => command({ kind: "move", by: 1, id })}
        />
        <Icon
          glyph={X}
          size={16}
          label={t("Remove", "移除")}
          onClick={() => command({ kind: "remove", id })}
        />
      </div>
      <span className="duration">{time(song.duration)}</span>
    </div>
  );
});

export function Stage({
  tab,
  select,
  close,
  narrow,
}: {
  tab: Tab;
  select: (x: Tab) => void;
  close: () => void;
  narrow: boolean;
}) {
  const { t, dialog, navigate, mix } = useUI();
  const p = usePlayer();
  const song = current(p);
  const tint = usePalette(song?.coverArt);
  const [lyric, setLyric] = useState<{ id: string; items: Lyric[]; error?: boolean }>();
  const [retry, setRetry] = useState(0);
  const focus = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const previous = useRef(p.currentID);
  const gesture = useRef<{ x: number; y: number; at: number; active: boolean } | null>(null);
  const playing = p.phase === "playing";
  const canShow = tab !== "cover";
  const calculated = useMemo(() => {
    const a = p.items.findIndex((x) => x.id === previous.current),
      b = p.items.findIndex((x) => x.id === p.currentID);
    return a > b ? -1 : 1;
  }, [p.currentID, p.items]);
  useEffect(() => {
    previous.current = p.currentID;
  }, [p.currentID]);
  useEffect(() => {
    if (!song || tab !== "lyrics" || lyric?.id === song.id) return;
    let active = true;
    fetchLyrics(song).then(
      (items) => {
        if (active) setLyric({ id: song.id, items });
      },
      () => {
        if (active) setLyric({ id: song.id, items: [], error: true });
      },
    );
    return () => {
      active = false;
    };
  }, [song?.id, tab, retry]);
  useEffect(() => {
    focus.current?.querySelector("button")?.focus({ preventScroll: true });
  }, []);
  const touch = (event: ReactPointerEvent<HTMLElement>) => {
    if (
      event.button !== 0 ||
      (event.target as HTMLElement).closest("button,input,select,.queue-scroller,.verses")
    )
      return;
    gesture.current = { x: event.clientX, y: event.clientY, at: Date.now(), active: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  function move(event: ReactPointerEvent<HTMLElement>) {
    const g = gesture.current;
    if (!g || !stage.current || reduceMotion()) return;
    const dx = event.clientX - g.x,
      dy = event.clientY - g.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 8 && !g.active) return;
    g.active = true;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    stage.current.style.setProperty(
      "--dx",
      (horizontal ? Math.max(-80, Math.min(80, dx * 0.34)) : 0) + "px",
    );
    stage.current.style.setProperty(
      "--dy",
      (!horizontal ? Math.min(95, Math.max(0, dy * 0.46)) : 0) + "px",
    );
    stage.current.classList.add("dragging");
  }
  function release(event: ReactPointerEvent<HTMLElement>) {
    const g = gesture.current;
    gesture.current = null;
    if (!g || !stage.current) return;
    stage.current.style.removeProperty("--dx");
    stage.current.style.removeProperty("--dy");
    stage.current.classList.remove("dragging");
    if (event.type === "pointercancel") return;
    const dx = event.clientX - g.x,
      dy = event.clientY - g.y;
    const len = Date.now() - g.at < 270 ? 42 : 76;
    if (dy > len && dy > Math.abs(dx) * 1.15) {
      close();
      return;
    }
    if (Math.abs(dx) > Math.abs(dy) * 1.35 && Math.abs(dx) > len) {
      if (dx < 0) command({ kind: "next" });
      else {
        const i = p.items.findIndex((x) => x.id === p.currentID);
        if (i > 0) command({ kind: "select", id: p.items[i - 1].id });
        else command({ kind: "previous" });
      }
    }
  }
  const change = (target: Tab) => select(tab === target ? "cover" : target);
  const lyrics = t("Lyrics", "歌词"),
    queue = t("Queue", "播放队列"),
    cover = t("Cover", "封面");
  const label =
    p.phase === "failed"
      ? t("Couldn’t play this track", "暂时无法播放")
      : playing
        ? t("Now playing", "正在播放")
        : p.phase === "loading"
          ? t("Buffering", "缓冲中")
          : t("Now playing", "正在播放");
  return (
    <div
      className={"stage " + (canShow ? "with-panel " : "solo ") + "tab-" + tab}
      ref={stage}
      style={tintStyle(tint)}
      role="region"
      aria-label={label}
      onPointerDown={touch}
      onPointerMove={move}
      onPointerCancel={release}
      onPointerUp={release}
    >
      <Atmosphere tint={tint} active={playing} />
      <header className="stage-head" ref={focus}>
        <Icon glyph={ChevronDown} size={25} label={t("Collapse player", "收起播放页")} onClick={close} />
        <span className="overline">
          {playing && <Bars />}
          {label}
        </span>
        <div className="right-keys">
          <RoutePicker />
          {song && (
            <Icon
              glyph={Ellipsis}
              label={t("Song options", "歌曲操作")}
              onClick={() => dialog({ kind: "menu", song })}
            />
          )}
        </div>
      </header>
      <div className="stage-center">
        <div className="stage-left">
          {song ? (
            <div className="sleeve-wrap">
              <div className="main-art shared-art">
                <ChangingArt
                  name={song.title}
                  id={song.coverArt}
                  songKey={p.currentID!}
                  playing={playing}
                  direction={calculated}
                />
              </div>
            </div>
          ) : (
            <button className="start-radio" onClick={() => mix()}>
              <Radio size={54} />
              {t("Start radio", "播放电台")}
            </button>
          )}
          <div className="stage-info">
            {song && (
              <div className="now-title" key={p.currentID}>
                <div className="meta">
                  <h1 title={song.title}>{song.title}</h1>
                  <button
                    className="byline"
                    disabled={!song.artistId}
                    onClick={() =>
                      navigate({ kind: "artist", value: { id: song.artistId!, name: artist(song) } })
                    }
                  >
                    {artist(song)}
                  </button>
                </div>
                <div className="now-keys">
                  <HeartButton target={{ kind: "id", value: song }} />
                </div>
              </div>
            )}
            <Progress large />
            <Controls large />
            {song && (
              <div className="quality" title={info(song)}>
                {p.transcoding ? "MP3 · " + t("Transcoded", "转码") : info(song) || song.album}
              </div>
            )}
          </div>
        </div>
        {canShow && (
          <section className="stage-right">
            <div className="panel-tabs">
              <button aria-pressed={tab === "lyrics"} onClick={() => select("lyrics")}>
                <Mic2 size={16} />
                {lyrics}
              </button>
              <button aria-pressed={tab === "queue"} onClick={() => select("queue")}>
                <ListMusic size={18} />
                {queue}
              </button>
            </div>
            <div className="panel-contents" key={tab}>
              {tab === "queue" ? (
                <QueuePanel />
              ) : !song ? (
                <Empty>{t("Choose a track first.", "先播放一首歌曲。")}</Empty>
              ) : lyric?.id !== song.id ? (
                <Busy />
              ) : lyric.error ? (
                <Empty
                  icon={Mic2}
                  action={() => {
                    setLyric(undefined);
                    setRetry((x) => x + 1);
                  }}
                >
                  {t("Lyrics unavailable.", "未能载入歌词。")}
                </Empty>
              ) : !lyric.items.length ? (
                <Empty icon={Mic2} action={() => select("queue")} button={t("View queue", "查看播放队列")}>
                  {t("No lyrics for this track", "这首歌暂时没有歌词")}
                </Empty>
              ) : (
                <Lyrics lyrics={lyric.items} key={song.id} />
              )}
            </div>
          </section>
        )}
      </div>
      <footer className="stage-foot">
        <div className="foot-side">{!iOS && <Level />}</div>
        <div className="modes">
          <Icon
            glyph={Mic2}
            label={lyrics}
            aria-pressed={tab === "lyrics"}
            onClick={() => change("lyrics")}
          />
          <Icon
            glyph={Disc3}
            label={cover}
            aria-pressed={tab === "cover"}
            onClick={() => select("cover")}
          />
          <Icon
            glyph={ListMusic}
            label={queue}
            aria-pressed={tab === "queue"}
            onClick={() => change("queue")}
          />
        </div>
        <div className="foot-side">
          {song?.albumId && (
            <button
              className="album-ref"
              onClick={() =>
                navigate({
                  kind: "album",
                  value: {
                    id: song.albumId!,
                    name: song.album || "",
                    coverArt: song.coverArt,
                    artist: song.artist,
                  },
                })
              }
            >
              <Disc3 size={16} />
              <span>{song.album}</span>
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
