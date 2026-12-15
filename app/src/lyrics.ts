import { type Lyric, lineTime } from "./types";
import type { Look } from "./looks";

export type Cue = {
  value: string;
  start?: number;
  words?: { value: string; start: number }[];
  translated?: string;
  reading?: string;
};
export type TrackText = Omit<Lyric, "line"> & { line: Cue[] };
export type Selection = { original?: number; translation?: number; reading?: number; delay?: number };

const ms = (m: RegExpMatchArray) => +m[1] * 60000 + +m[2] * 1000 + +(m[3] || "").padEnd(3, "0");
export function parsePlain(value: string): Lyric {
  const raw = value.split(/\r?\n/);
  const line: Cue[] = [];
  for (const row of raw) {
    const times = [...row.matchAll(/\[(\d+):(\d\d)(?:[.:](\d{1,3}))?\]/g)];
    if (!times.length) continue;
    const last = times.at(-1)!;
    const body = row.slice(last.index! + last[0].length).trim();
    for (const stamp of times) line.push({ value: body, start: ms(stamp) });
  }
  return line.length
    ? {
        synced: true,
        offset: Number(value.match(/\[offset:([+-]?\d+)\]/i)?.[1] || 0),
        line: line.sort((a, b) => a.start! - b.start!),
      }
    : { synced: false, line: raw.map((value) => ({ value })) };
}
function parseWords(c: Cue): Cue {
  const marks = [...c.value.matchAll(/<(\d+):(\d\d)(?:[.:](\d{1,3}))?>/g)];
  if (!marks.length) return c;
  const words: Cue["words"] = [];
  const prefix = c.value.slice(0, marks[0].index);
  if (prefix) words.push({ value: prefix, start: c.start ?? ms(marks[0]) });
  marks.forEach((m, i) => {
    const value = c.value.slice(m.index! + m[0].length, marks[i + 1]?.index);
    if (value) words.push({ start: ms(m), value });
  });
  return { ...c, words, value: words.map((w) => w.value).join("") };
}
const han = (s: string) => /[\u3400-\u9fff]/.test(s) && !/[\u3040-\u30ff\uac00-\ud7af]/.test(s);
const foreign = (s: string) => /[a-z\u3040-\u30ff\uac00-\ud7af\u0400-\u04ff]/i.test(s);
const chinese = (l: Lyric) => /^(zh|zho|chi|cmn|chs|cht|中文)($|[-_])/i.test(l.lang || "");
const phonetic = (l: Lyric) => /roman|romaji|pinyin|latn|phonetic|音译|拼音/i.test(l.lang || "");
export function normalizeLyrics(list: Lyric[]): TrackText[] {
  return list.map((src) => {
    let l = src;
    if (!src.line.some((c) => Number.isFinite(c.start))) {
      const parsed = parsePlain(src.line.map((c) => c.value).join("\n"));
      if (parsed.synced) l = { ...src, ...parsed, offset: src.offset ?? parsed.offset };
    }
    const line: Cue[] = [];
    for (const row of l.line) {
      if (typeof row.value !== "string") continue;
      const prev = line.at(-1);
      const split = row.value
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (split.length === 2 && han(split[1]) && foreign(split[0]) && !han(split[0])) {
        line.push(parseWords({ ...row, value: split[0], translated: split[1] }));
      } else if (
        prev &&
        !prev.translated &&
        row.start != null &&
        row.start === prev.start &&
        han(row.value) &&
        foreign(prev.value) &&
        !han(prev.value)
      ) {
        prev.translated = row.value;
      } else line.push(parseWords(row));
    }
    return { ...l, line };
  });
}
// Work on each track's playback clock. A missing translation must never shift every later line.
function pair(a: TrackText, b: TrackText | undefined, key: "reading" | "translated") {
  if (!b || b === a || a.synced === false || b.synced === false) return;
  const candidates = b.line
    .map((line, i) => ({ text: line.value.trim(), at: lineTime(b, i) }))
    .filter((c): c is { text: string; at: number } => c.at !== null && !!c.text)
    .sort((x, y) => x.at - y.at);
  let j = 0;
  a.line.forEach((line, i) => {
    const at = lineTime(a, i);
    if (at === null || !line.value.trim()) return;
    while (j < candidates.length && candidates[j].at < at - 0.45) j++;
    while (
      j + 1 < candidates.length &&
      Math.abs(candidates[j + 1].at - at) < Math.abs(candidates[j].at - at)
    )
      j++;
    const match = candidates[j],
      next = lineTime(a, i + 1);
    if (
      !match ||
      Math.abs(match.at - at) > 0.45 ||
      (next !== null && Math.abs(next - match.at) < Math.abs(at - match.at))
    )
      return;
    j++;
    if (line.value.trim() !== match.text) line[key] = match.text;
  });
}
export function arrange(list: TrackText[], choice: Selection = {}) {
  const preferred = list.findIndex((l) => !phonetic(l) && !chinese(l) && l.synced !== false);
  const original =
    choice.original != null && list[choice.original] ? choice.original : preferred < 0 ? 0 : preferred;
  const source = list[original];
  if (!source) return;
  const translation =
    choice.translation ??
    (chinese(source) ? -1 : list.findIndex((l, i) => i !== original && chinese(l) && !phonetic(l)));
  const reading = choice.reading ?? list.findIndex((l, i) => i !== original && phonetic(l));
  const track: TrackText = { ...source, line: source.line.map((l) => ({ ...l })) };
  if (translation !== original) pair(track, list[translation], "translated");
  if (reading !== original && reading !== translation) pair(track, list[reading], "reading");
  track.offset = (track.offset || 0) - (choice.delay || 0);
  return {
    original,
    translation,
    reading,
    track,
    hasTranslation: track.line.some((l) => l.translated),
    hasReading: track.line.some((l) => l.reading),
  };
}
export function content(c: Cue, look: Look, active: boolean) {
  const translated =
    c.translated && (look.language === "both" || (active && look.language === "current"));
  return {
    main: look.language === "translated" && c.translated ? c.translated : c.value.trim() || "♪",
    translation: translated ? c.translated : undefined,
    reading: look.phonetic ? c.reading : undefined,
  };
}
