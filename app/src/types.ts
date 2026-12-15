export interface Song {
  id: string;
  title: string;
  artist?: string;
  displayArtist?: string;
  artistId?: string;
  album?: string;
  albumId?: string;
  coverArt?: string;
  duration?: number;
  suffix?: string;
  samplingRate?: number;
  bitRate?: number;
  bitDepth?: number;
  track?: number;
  year?: number;
  starred?: string;
}
export interface Album {
  id: string;
  name: string;
  artist?: string;
  displayArtist?: string;
  artistId?: string;
  coverArt?: string;
  year?: number;
  songCount?: number;
  duration?: number;
  song?: Song[];
  starred?: string;
}
export interface Artist {
  id: string;
  name: string;
  coverArt?: string;
  albumCount?: number;
  album?: Album[];
  starred?: string;
}
export interface Playlist {
  id: string;
  name: string;
  coverArt?: string;
  songCount?: number;
  duration?: number;
  entry?: Song[];
  owner?: string;
}
export interface Lyric {
  lang?: string;
  offset?: number;
  synced?: boolean;
  line: { value: string; start?: number }[];
}
export interface LibraryResult {
  song?: Song[];
  album?: Album[];
  artist?: Artist[];
}
export interface Payload {
  status: string;
  version?: string;
  serverVersion?: string;
  error?: { code: number };
  albumList2?: LibraryResult;
  searchResult3?: LibraryResult;
  randomSongs?: LibraryResult;
  starred2?: LibraryResult;
  album?: Album;
  artist?: Artist;
  artists?: { index?: LibraryResult[] };
  playlist?: Playlist;
  playlists?: { playlist?: Playlist[] };
  lyricsList?: { structuredLyrics?: Lyric[] };
  lyrics?: { value?: string };
}
export interface Profile {
  address: string;
  user: string;
  identity: string;
  version?: string;
  persistent: boolean;
}
export type Route =
  | { kind: "home" | "songs" | "playlists" | "history" | "albums" | "artists" | "favorites" | "library" }
  | { kind: "album"; value: Album }
  | { kind: "artist"; value: Artist }
  | { kind: "playlist"; value: Playlist }
  | { kind: "search"; query: string };
export type Phase = "idle" | "loading" | "playing" | "paused" | "failed";
export type Loop = "off" | "one" | "all";
export interface Entry {
  id: string;
  song: Song;
}
export interface PlayerState {
  items: Entry[];
  currentID: string | null;
  repeatMode: Loop;
  shuffled: boolean;
  phase: Phase;
  elapsed: number;
  duration: number;
  volume: number;
  transcoding: boolean;
  recent: Song[];
  reportPlays: boolean;
  preferMP3: boolean;
  sleep: number;
  fade: boolean;
}
export type Command =
  | { kind: "play" | "enqueue"; songs: Song[]; index?: number; shuffle?: boolean; next?: boolean }
  | {
      kind:
        | "toggle"
        | "pause"
        | "resume"
        | "previous"
        | "next"
        | "shuffle"
        | "repeat"
        | "clear"
        | "clearHistory"
        | "mute";
    }
  | { kind: "seek" | "volume" | "sleep"; value: number }
  | { kind: "reportPlays" | "preferMP3" | "fade"; on: boolean }
  | { kind: "select" | "remove"; id: string }
  | { kind: "move"; id: string; by: number };
export type Params = Record<string, number | string | boolean>;
export type Translate = (en: string, zh: string) => string;
export const artist = (item: Song | Album) => item.displayArtist || item.artist || "—";
export function time(n = 0) {
  if (!Number.isFinite(n) || n < 0) return "0:00";
  const parts = [Math.floor(n / 60) % 60, Math.floor(n % 60)].map((x) => String(x).padStart(2, "0"));
  return n >= 3600 ? Math.floor(n / 3600) + ":" + parts.join(":") : Math.floor(n / 60) + ":" + parts[1];
}
export function info(s: Song) {
  return [
    s.suffix?.toUpperCase(),
    s.bitDepth && s.bitDepth + " bit",
    s.samplingRate && s.samplingRate / 1000 + " kHz",
    s.bitRate && s.bitRate + " kbps",
  ]
    .filter(Boolean)
    .join(" · ");
}
export function lineAt(lyric: Lyric | undefined, elapsed: number) {
  if (!lyric || lyric.synced === false) return -1;
  const at = elapsed * 1000 + (lyric.offset || 0);
  for (let i = lyric.line.length - 1; i >= 0; i--) {
    const n = lyric.line[i].start;
    if (n != null && n <= at) return i;
  }
  return -1;
}
export function lineTime(lyric: Lyric, index: number) {
  const start = lyric.line[index]?.start;
  return lyric.synced === false || start == null
    ? null
    : Math.max(0, (start - (lyric.offset || 0)) / 1000);
}
export function mixTracks(pool: Song[], recent: Song[], seed?: Song) {
  const seen = new Set(seed ? [seed.id] : []);
  const pending = pool.filter((x) => !seen.has(x.id) && !!seen.add(x.id));
  const history = new Set(recent.slice(0, 30).map((x) => x.id));
  const output: Song[] = seed ? [seed] : [];
  const key = (x: Song) => x.artistId || artist(x).toLowerCase();
  while (pending.length) {
    const last = output.slice(-4).map(key);
    const score = (x: Song) =>
      (key(x) === last.at(-1) ? 4 : 0) + (history.has(x.id) ? 2 : 0) + (last.includes(key(x)) ? 1 : 0);
    let best = 0;
    for (let n = 1; n < pending.length; n++) {
      if (!score(pending[best])) break;
      if (score(pending[n]) < score(pending[best])) best = n;
    }
    output.push(pending.splice(best, 1)[0]);
  }
  return output;
}
