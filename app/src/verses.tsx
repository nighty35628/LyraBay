import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { AudioLines, Settings2, Type, Minus, Plus, RotateCcw } from "lucide-react";
import { fetchLyrics } from "./api";
import { type Song, lineAt, lineTime, time } from "./types";
import { arrange, content, normalizeLyrics, type TrackText, type Selection, type Cue } from "./lyrics";
import { looks, storage, patchLook } from "./looks";
import { useElapsed, command, usePlayer } from "./player";
import { Icon, reduceMotion, useUI } from "./ui";

const prefsKey = (identity: string) => "LyraBay.verses." + identity;
export function forgetLyrics(identity: string) {
  if (owner === identity) {
    store = undefined;
    owner = "";
  }
  try {
    localStorage.removeItem(prefsKey(identity));
  } catch {}
}
let store: ReturnType<typeof selections> | undefined,
  owner = "";
function selections(identity: string) {
  return storage<{ id: string; choice: Selection }[]>(prefsKey(identity), [], (v) =>
    Array.isArray(v)
      ? v
          .filter((x) => typeof x?.id === "string" && x.choice && typeof x.choice === "object")
          .slice(0, 500)
      : [],
  );
}
const empty: Selection = {};
export function useText(song: Song | undefined, needed: boolean) {
  const { profile } = useUI();
  if (!store || owner !== profile.identity) {
    owner = profile.identity;
    store = selections(owner);
  }
  const saved = store;
  const records = saved.use();
  const choice = records.find((x) => x.id === song?.id)?.choice ?? empty;
  const [data, put] = useState<{ id: string; list: TrackText[]; error?: boolean }>();
  const [serial, retry] = useState(0);
  useEffect(() => {
    if (!needed || !song || data?.id === song.id) return;
    let live = true;
    fetchLyrics(song)
      .then(normalizeLyrics)
      .then(
        (list) => {
          if (live) put({ id: song.id, list });
        },
        () => {
          if (live) put({ id: song.id, list: [], error: true });
        },
      );
    return () => {
      live = false;
    };
  }, [needed, song?.id, serial]);
  const list = song && data?.id === song.id ? data.list : undefined;
  const result = useMemo(() => (list ? arrange(list, choice) : undefined), [list, choice]);
  return {
    list,
    result,
    choice,
    error: data?.error,
    retry: () => {
      put(undefined);
      retry((x) => x + 1);
    },
    choose: (change: Selection) => {
      if (!song) return;
      saved.set([
        { id: song.id, choice: { ...choice, ...change } },
        ...records.filter((x) => x.id !== song.id),
      ]);
    },
  };
}
export type TextState = ReturnType<typeof useText>;
export function nowLine(text: TextState, elapsed: number, look = looks.get()) {
  const l = text.result?.track;
  if (!l) return;
  const i = lineAt(l, elapsed);
  return i < 0 ? undefined : content(l.line[i], look, true);
}
export function Caption({ text }: { text: TextState }) {
  const line = nowLine(text, useElapsed(), looks.use());
  if (!line) return null;
  return (
    <div key={line.main} className="live-caption">
      <strong>{line.main}</strong>
      {line.reading && <small>{line.reading}</small>}
      {line.translation && <small>{line.translation}</small>}
    </div>
  );
}
function Sung({ line, time }: { line: Cue; time: number }) {
  const { phase } = usePlayer();
  const [tick, set] = useState(time);
  useEffect(() => {
    set(time);
    if (phase !== "playing") return;
    const start = performance.now();
    let timer = 0;
    // Schedule only upcoming word boundaries, and resync on each native position sample.
    function step() {
      const now = time + performance.now() - start;
      set(now);
      const next = line.words?.find((w) => w.start > now);
      if (next && next.start - time < 500) timer = window.setTimeout(step, Math.ceil(next.start - now));
    }
    step();
    return () => clearTimeout(timer);
  }, [line, time, phase]);
  return (
    <>
      {line.words?.map((w, i) => (
        <span key={i} className={tick >= w.start ? "sung" : "unsung"}>
          {w.value}
        </span>
      ))}
    </>
  );
}
function useFollow(el: RefObject<HTMLDivElement | null>, index: number, track: TrackText) {
  const manual = useRef(0);
  const [follow, set] = useState(true);
  const style = looks.use();
  useEffect(() => {
    if (!follow || !el.current) return;
    const box = el.current;
    const scroll = () => {
      const row = box.querySelector<HTMLElement>("[aria-current=true]");
      if (row)
        box.scrollTo({
          top: row.offsetTop + (row.offsetHeight - box.clientHeight) / 2,
          behavior: reduceMotion() ? "auto" : "smooth",
        });
    };
    scroll();
    const observer = new ResizeObserver(scroll);
    observer.observe(box);
    return () => observer.disconnect();
  }, [follow, index, track, style]);
  useEffect(() => () => clearTimeout(manual.current), []);
  function hold() {
    if (index < 0) return;
    set(false);
    clearTimeout(manual.current);
    manual.current = window.setTimeout(() => set(true), 4500);
  }
  return { follow, hold, resume: () => set(true) };
}
export function Verses({ text }: { text: TextState }) {
  const { t, dialog } = useUI();
  const { list, choose, choice } = text;
  const { track, original, hasTranslation, hasReading } = text.result!;
  const look = looks.use();
  const elapsed = useElapsed();
  const index = lineAt(track, elapsed);
  const el = useRef<HTMLDivElement>(null);
  const { follow, hold, resume } = useFollow(el, index, track);
  const [more, show] = useState(false);
  const delay = choice.delay || 0;
  const options = list!.map((l, i) => (
    <option key={i} value={i}>
      {l.lang || t("Version", "版本")} · {i + 1}
    </option>
  ));
  const translated = look.language !== "original";
  return (
    <div className="lyrics">
      <div className="verse-tools">
        {hasTranslation && (
          <button
            aria-label={t("Translation", "显示翻译")}
            aria-pressed={translated}
            onClick={() => patchLook({ language: translated ? "original" : "both" })}
          >
            {t("TR", "译")}
          </button>
        )}
        {hasReading && (
          <button
            aria-label={t("Romanization", "音译")}
            aria-pressed={look.phonetic}
            onClick={() => patchLook({ phonetic: !look.phonetic })}
          >
            {t("Aa", "音")}
          </button>
        )}
        <Icon
          glyph={Type}
          size={17}
          label={t("Lyric style", "歌词样式")}
          onClick={() => dialog({ kind: "styles", section: "words" })}
        />
        <Icon
          glyph={Settings2}
          size={17}
          label={t("Lyrics timing and versions", "时间校准与歌词版本")}
          aria-expanded={more}
          onClick={() => show(!more)}
        />
      </div>
      {more && (
        <div className="verse-options">
          {list!.length > 1 && (
            <>
              <label>
                {t("Original", "原文")}
                <select
                  aria-label={t("Lyrics language", "歌词语言")}
                  value={original}
                  onChange={(e) => {
                    choose({ original: +e.target.value, translation: undefined, reading: undefined });
                    resume();
                  }}
                >
                  {options}
                </select>
              </label>
              {(["translation", "reading"] as const).map((key) => (
                <label key={key}>
                  {key === "translation" ? t("Translation", "翻译") : t("Romanization", "音译")}
                  <select
                    value={choice[key] ?? "auto"}
                    onChange={(e) =>
                      choose({ [key]: e.target.value === "auto" ? undefined : +e.target.value })
                    }
                  >
                    <option value="auto">{t("Auto", "自动")}</option>
                    {options.filter((_, i) => i !== original)}
                  </select>
                </label>
              ))}
            </>
          )}
          <div className="sync-adjust">
            <Icon
              glyph={Minus}
              size={15}
              label={t("Earlier", "歌词提前")}
              disabled={delay <= -10000}
              onClick={() => choose({ delay: delay - 100 })}
            />
            <output>
              {t("Delay ", "延迟 ")}
              {(delay / 1000).toFixed(1)} s
            </output>
            <Icon
              glyph={Plus}
              size={15}
              label={t("Later", "歌词推迟")}
              disabled={delay >= 10000}
              onClick={() => choose({ delay: delay + 100 })}
            />
            <Icon
              glyph={RotateCcw}
              size={15}
              label={t("Reset timing", "还原时间")}
              onClick={() => choose({ delay: 0 })}
            />
          </div>
        </div>
      )}
      <div
        ref={el}
        className={"verses" + (index < 0 ? " plain" : "") + (look.soften ? " soften" : "")}
        tabIndex={0}
        onWheel={hold}
        onTouchMove={hold}
        onKeyDown={(e) => {
          if (["ArrowUp", "ArrowDown", "PageDown", "PageUp"].includes(e.key)) hold();
        }}
      >
        {track.line.map((l, i) => {
          const at = lineTime(track, i),
            active = i === index;
          const row = content(l, look, active);
          const body = (
            <>
              {active && look.karaoke && l.words?.length && row.main === l.value.trim() ? (
                <Sung line={l} time={elapsed * 1000 + (track.offset || 0)} />
              ) : (
                row.main
              )}
              {row.reading && <small className="phonetic">{row.reading}</small>}
              {row.translation && <small className="translated">{row.translation}</small>}
            </>
          );
          return at == null ? (
            <p key={i}>{body}</p>
          ) : (
            <button
              key={i}
              title={time(at)}
              aria-current={active}
              onClick={() => {
                command({ kind: "seek", value: at });
                resume();
              }}
            >
              {body}
            </button>
          );
        })}
      </div>
      {!follow && (
        <button className="soft resync" onClick={resume}>
          <AudioLines size={16} />
          {t("Follow", "跟随歌词")}
        </button>
      )}
    </div>
  );
}
