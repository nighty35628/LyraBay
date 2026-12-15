import {
  type ButtonHTMLAttributes,
  type ReactNode,
  createContext,
  useContext,
  useRef,
  useEffect,
  useState,
  memo,
} from "react";
import {
  type LucideIcon,
  House,
  Library,
  Heart,
  Disc3,
  MicVocal,
  ListMusic,
  History,
  Music2,
  Ellipsis,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  Plus,
  Headphones,
  RotateCw,
  Search,
  AudioLines,
  ArrowRight,
  X,
} from "lucide-react";
import type { Album, Artist, LibraryResult, Playlist, Profile, Route, Song, Translate } from "./types";
import { artist, time } from "./types";
import { command, current, usePlayer } from "./player";
import { Cover } from "./art";

export type Tab = "cover" | "lyrics" | "queue";
export type Favorite =
  { kind: "id"; value: Song } | { kind: "albumId"; value: Album } | { kind: "artistId"; value: Artist };
export type DialogState =
  | { kind: "settings" | "forget" | "clearHistory" | "sleep" }
  | { kind: "styles"; section?: "words" }
  | { kind: "menu"; song: Song }
  | { kind: "create" | "add"; song?: Song };
export interface UI {
  t: Translate;
  profile: Profile;
  navigate: (route: Route) => void;
  open: (tab?: Tab) => void;
  dialog: (dialog: DialogState | null) => void;
  toast: (text: string) => void;
  error: (e: unknown) => void;
  refresh: () => void;
  mix: (song?: Song) => void;
  startAlbum: (a: Album, radio?: boolean) => void;
  favorite: (target: Favorite) => void;
  marked: (target: Favorite) => boolean;
  lists: Playlist[];
  stars: LibraryResult;
  stamp: number;
}
export const UIContext = createContext<UI>(null!);
export const useUI = () => useContext(UIContext);
export const navIcons = {
  home: House,
  albums: Disc3,
  songs: Music2,
  artists: MicVocal,
  playlists: ListMusic,
  history: History,
  favorites: Heart,
  library: Library,
  search: Search,
};
export type Nav = keyof typeof navIcons;
export function title(key: Nav, t: Translate) {
  return {
    home: t("Listen now", "现在就听"),
    albums: t("Albums", "专辑"),
    songs: t("Songs", "歌曲"),
    artists: t("Artists", "艺人"),
    playlists: t("Playlists", "歌单"),
    history: t("Recently played", "最近播放"),
    favorites: t("Favorites", "我喜欢的"),
    library: t("Library", "音乐库"),
    search: t("Search", "搜索"),
  }[key];
}
export function Icon({
  glyph: Glyph,
  label,
  className = "",
  size = 20,
  fill,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  glyph: LucideIcon;
  size?: number;
  fill?: boolean;
}) {
  return (
    <button type="button" className={"icon " + className} aria-label={label} title={label} {...props}>
      <Glyph aria-hidden width={size} height={size} fill={fill ? "currentColor" : "none"} />
      {children}
    </button>
  );
}
export function Brand() {
  return (
    <div className="brand">
      <img src="./logo.png" width="34" height="34" alt="" />
      LyraBay
    </div>
  );
}
export function Bars({ playing = true }: { playing?: boolean }) {
  return (
    <span aria-hidden className={"bars" + (playing ? " running" : "")}>
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}
export function HeartButton({ target, className = "" }: { target: Favorite; className?: string }) {
  const { t, favorite, marked } = useUI();
  const on = marked(target);
  return (
    <Icon
      className={className + (on ? " liked" : "")}
      glyph={Heart}
      fill={on}
      aria-pressed={on}
      label={on ? t("Remove from favorites", "取消喜欢") : t("Add to favorites", "喜欢")}
      onClick={(e) => {
        e.stopPropagation();
        favorite(target);
      }}
    />
  );
}
export function Busy() {
  const { t } = useUI();
  return (
    <div className="empty" role="status">
      <LoaderCircle className="spin" />
      {t("Loading…", "正在载入…")}
    </div>
  );
}
export function Empty({
  children,
  icon: Glyph = Headphones,
  action,
  button,
}: {
  children: ReactNode;
  icon?: LucideIcon;
  action?: () => void;
  button?: string;
}) {
  const { t } = useUI();
  return (
    <div className="empty">
      <Glyph size={34} />
      <div>{children}</div>
      {action && (
        <button className="soft" onClick={action}>
          {button ? null : <RotateCw size={16} />}
          {button || t("Try again", "再试一次")}
        </button>
      )}
    </div>
  );
}
export function PlayButtons({ songs }: { songs: Song[] }) {
  const { t } = useUI();
  if (!songs.length) return null;
  return (
    <div className="buttons">
      <button className="primary" onClick={() => command({ kind: "play", songs })}>
        <Play size={16} fill="currentColor" />
        {t("Play", "播放")}
      </button>
      <button className="soft" onClick={() => command({ kind: "play", songs, shuffle: true })}>
        <AudioLines size={17} />
        {t("Shuffle", "随机播放")}
      </button>
      <Icon
        glyph={Plus}
        label={t("Add to queue", "加入队列")}
        className="soft"
        onClick={() => command({ kind: "enqueue", songs })}
      />
    </div>
  );
}

export function Songs({
  songs,
  numbered = false,
  compact = false,
}: {
  songs: Song[];
  numbered?: boolean;
  compact?: boolean;
}) {
  const p = usePlayer(),
    { t } = useUI();
  const now = current(p);
  return (
    <div className={"songs" + (numbered ? " numbered" : "") + (compact ? " compact" : "")}>
      {songs.map((song, i) => (
        <SongRow
          key={song.id + "." + i}
          song={song}
          index={i}
          songs={songs}
          numbered={numbered}
          active={now?.id === song.id}
          playing={now?.id === song.id && p.phase === "playing"}
        />
      ))}
      {!songs.length && <Empty>{t("No tracks here yet.", "这里还没有歌曲。")}</Empty>}
    </div>
  );
}
const SongRow = memo(function SongRow({
  song,
  index,
  songs,
  numbered,
  active,
  playing,
}: {
  song: Song;
  index: number;
  songs: Song[];
  numbered: boolean;
  active: boolean;
  playing: boolean;
}) {
  const { t, dialog, navigate } = useUI();
  const menu = () => dialog({ kind: "menu", song });
  const title = artist(song);
  return (
    <div
      className={"row" + (active ? " current" : "")}
      onContextMenu={(e) => {
        e.preventDefault();
        menu();
      }}
    >
      <button
        className="track"
        onClick={() => command({ kind: "play", songs, index })}
        title={song.title + " · " + title}
        aria-label={t("Play ", "播放 ") + song.title}
      >
        <span className="track-image">
          {numbered ? (
            <span className="number">{song.track || index + 1}</span>
          ) : (
            <Cover id={song.coverArt} size={144} name={song.title} />
          )}
          {active && <Bars playing={playing} />}
          <span className="row-go">
            <Play fill="currentColor" size={15} />
          </span>
        </span>
        <span className="meta">
          <strong>{song.title}</strong>
          <small>{title}</small>
        </span>
      </button>
      {song.albumId ? (
        <button
          className="album-link"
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
          {song.album}
        </button>
      ) : (
        <span className="album-link">{song.album}</span>
      )}
      <HeartButton target={{ kind: "id", value: song }} />
      <span className="duration">{time(song.duration)}</span>
      <Icon glyph={Ellipsis} label={t("More options for ", "更多操作 ") + song.title} onClick={menu} />
    </div>
  );
});

export function AlbumCard({ album }: { album: Album }) {
  const { t, navigate, startAlbum } = useUI();
  const show = () => navigate({ kind: "album", value: album });
  return (
    <div className="album-card">
      <div className="card-top">
        <button className="card-art" onClick={show} aria-label={album.name}>
          <Cover name={album.name} id={album.coverArt} />
        </button>
        <Icon
          label={t("Play ", "播放 ") + album.name}
          glyph={Play}
          fill
          size={17}
          className="quick"
          onClick={() => startAlbum(album)}
        />
      </div>
      <button className="meta" onClick={show}>
        <strong title={album.name}>{album.name}</strong>
        <small>{artist(album)}</small>
      </button>
    </div>
  );
}
export function Albums({ items }: { items: Album[] }) {
  return (
    <div className="grid">
      {items.map((a) => (
        <AlbumCard album={a} key={a.id} />
      ))}
    </div>
  );
}
export function ArtistCard({ person }: { person: Artist }) {
  const { t, navigate } = useUI();
  return (
    <button className="artist-card" onClick={() => navigate({ kind: "artist", value: person })}>
      <Cover id={person.coverArt} name={person.name} />
      <strong>{person.name}</strong>
      {person.albumCount != null && <small>{person.albumCount + t(" albums", " 张专辑")}</small>}
    </button>
  );
}
export function PlaylistCard({ value }: { value: Playlist }) {
  const { t, navigate } = useUI();
  return (
    <button className="list-card" onClick={() => navigate({ kind: "playlist", value })}>
      <Cover id={value.coverArt} name={value.name} />
      <span className="meta">
        <strong>{value.name}</strong>
        <small>{(value.songCount || 0) + t(" tracks", " 首歌")}</small>
      </span>
    </button>
  );
}
export function Rail({
  heading,
  children,
  action,
}: {
  heading: string;
  children: ReactNode;
  action?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { t } = useUI();
  const [pos, update] = useState([false, false]);
  useEffect(() => {
    const node = ref.current!;
    const test = () => {
      const a = node.scrollLeft > 2,
        b = node.scrollWidth - node.clientWidth > node.scrollLeft + 2;
      update((prior) => (a === prior[0] && b === prior[1] ? prior : [a, b]));
    };
    test();
    const ro = new ResizeObserver(test);
    ro.observe(node);
    node.addEventListener("scroll", test);
    return () => {
      node.removeEventListener("scroll", test);
      ro.disconnect();
    };
  }, [children]);
  const go = (n: number) =>
    ref.current?.scrollBy({
      left: ref.current.clientWidth * 0.9 * n,
      behavior: reduceMotion() ? "auto" : "smooth",
    });
  return (
    <section className="rail">
      <div className="section-heading">
        <h2>
          {action ? (
            <button onClick={action}>
              {heading}
              <ChevronRight size={20} />
            </button>
          ) : (
            heading
          )}
        </h2>
        {(pos[0] || pos[1]) && (
          <div className="arrows">
            <Icon
              glyph={ChevronLeft}
              size={19}
              disabled={!pos[0]}
              label={t("Scroll left", "向左滚动")}
              onClick={() => go(-1)}
            />
            <Icon
              glyph={ChevronRight}
              size={19}
              disabled={!pos[1]}
              label={t("Scroll right", "向右滚动")}
              onClick={() => go(1)}
            />
          </div>
        )}
      </div>
      <div className="rail-scroll" ref={ref}>
        {children}
      </div>
    </section>
  );
}
export function reduceMotion() {
  return (
    document.documentElement.dataset.motion === "off" ||
    window.matchMedia("(prefers-reduced-motion:reduce)").matches
  );
}
export function SettingsLink({
  action,
  label,
  icon: Glyph,
  desc,
}: {
  action: () => void;
  label: string;
  icon: LucideIcon;
  desc?: string;
}) {
  return (
    <button className="preference" onClick={action}>
      <Glyph size={19} />
      <span>
        {label}
        {desc && <small>{desc}</small>}
      </span>
      <ArrowRight size={16} />
    </button>
  );
}
export function Toggle({
  checked,
  label,
  description,
  change,
}: {
  checked: boolean;
  label: string;
  description?: string;
  change: (a: boolean) => void;
}) {
  return (
    <label className="preference">
      <span>
        {label}
        {description && <small>{description}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => change(e.target.checked)}
      />
    </label>
  );
}
export function PlayToggle({ big = false }: { big?: boolean }) {
  const { t, mix } = useUI(),
    p = usePlayer();
  const play = p.phase === "playing",
    wait = p.phase === "loading";
  return (
    <Icon
      glyph={wait ? LoaderCircle : play ? Pause : Play}
      size={big ? 27 : 20}
      fill={!wait}
      className={"play" + (wait ? " waiting" : "") + (big ? " giant" : "")}
      label={play || wait ? t("Pause", "暂停") : t("Play", "播放")}
      onClick={() => (p.currentID ? command({ kind: "toggle" }) : mix())}
    />
  );
}
export function Close({ action }: { action: () => void }) {
  const { t } = useUI();
  return <Icon className="close" glyph={X} size={19} label={t("Close", "关闭")} onClick={action} />;
}
