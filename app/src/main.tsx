import {
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
  useCallback,
  useMemo,
  type CSSProperties,
} from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import {
  ChevronLeft,
  ChevronRight,
  Settings2,
  Search,
  RotateCw,
  Ellipsis,
  Settings,
  Plus,
  Heart,
  ListMusic,
  Library,
  House,
  Radio,
  Volume2,
  X,
  LoaderCircle,
} from "lucide-react";
import { explain, mac, apple, android, web, desktop, logout, request, session, invoke } from "./api";
import {
  type Profile,
  type Translate,
  type Route,
  type Playlist,
  type LibraryResult,
  type Song,
  type Album,
  mixTracks,
} from "./types";
import { clearImages, Cover, tintStyle, usePalette } from "./art";
import { type HomeData, Home, LibraryView, loadHome } from "./library";
import { command, current, position, snapshot, startPlayer, stopPlayer, usePlayer } from "./player";
import { Dock, Stage, useNarrow } from "./transport";
import { Login, type Preferences, Sheet } from "./sheets";
import {
  Brand,
  Busy,
  Empty,
  Icon,
  type DialogState,
  type Favorite,
  type Tab,
  type UI,
  UIContext,
  navIcons,
  title,
  reduceMotion,
  useUI,
} from "./ui";
import { looks, startTab } from "./looks";
import { forgetLyrics } from "./verses";
import { Windows, hideWindows, overlayEvent } from "./extras";
import "./style.css";
import "./style-player.css";

const host = mac ? "mac" : apple ? "ios" : android ? "android" : desktop ? "desktop" : "web";
document.documentElement.dataset.host = host;
const systemLanguage =
  navigator.language.toLowerCase().startsWith("zh") || navigator.language.endsWith("-CN");
function setting(key: string, fallback: string) {
  try {
    return localStorage.getItem("LyraBay." + key) || fallback;
  } catch {
    return fallback;
  }
}
function persist(key: string, value: string) {
  try {
    localStorage.setItem("LyraBay." + key, value);
  } catch {}
}
function App() {
  const [profile, setProfile] = useState<Profile | null>();
  const [initialError, setError] = useState("");
  const [language, change] = useState(() => setting("language", systemLanguage ? "zh" : "en"));
  const [motion, setMotion] = useState(() => setting("motion", "on") === "on");
  const [appearance, setAppearance] = useState(() => setting("appearance", "dark"));
  const chinese = language === "zh";
  const t = useCallback<Translate>((en, zh) => (chinese ? zh : en), [chinese]);
  const prefs: Preferences = {
    chinese,
    changeLanguage: () => change(chinese ? "en" : "zh"),
    motion,
    changeMotion: setMotion,
    appearance,
    changeAppearance: setAppearance,
  };
  useLayoutEffect(() => {
    const el = document.documentElement;
    el.lang = chinese ? "zh-Hans" : "en";
    el.dataset.motion = motion ? "on" : "off";
    const query = matchMedia("(prefers-color-scheme:light)");
    const apply = () => {
      el.dataset.theme = appearance === "system" ? (query.matches ? "light" : "dark") : appearance;
    };
    apply();
    query.addEventListener("change", apply);
    persist("language", language);
    persist("appearance", appearance);
    persist("motion", el.dataset.motion);
    return () => query.removeEventListener("change", apply);
  }, [language, motion, appearance]);
  useEffect(() => {
    session().then(setProfile, (e) => {
      setError(explain(e, t));
      setProfile(null);
    });
  }, []);
  if (profile === undefined)
    return (
      <div className="launch">
        <img width="78" height="78" alt="LyraBay" src="./logo.png" />
      </div>
    );
  if (!profile)
    return (
      <Login
        t={t}
        changeLanguage={prefs.changeLanguage}
        initialError={initialError}
        ready={setProfile}
      />
    );
  return (
    <Shell
      profile={profile}
      t={t}
      prefs={prefs}
      exit={() => {
        setError("");
        setProfile(null);
      }}
    />
  );
}

function Sidebar({ route }: { route: Route }) {
  const { profile, t, navigate, dialog, lists } = useUI();
  const link = (k: Exclude<keyof typeof navIcons, "search">) => {
    const Glyph = navIcons[k];
    const active =
      route.kind === k ||
      (k === "albums" && route.kind === "album") ||
      (k === "artists" && route.kind === "artist");
    return (
      <button
        className="nav-item"
        aria-label={title(k, t)}
        title={title(k, t)}
        aria-current={active ? "page" : undefined}
        key={k}
        onClick={() => navigate({ kind: k })}
      >
        <Glyph size={19} />
        <span>{k === "playlists" ? t("All playlists", "全部歌单") : title(k, t)}</span>
      </button>
    );
  };
  return (
    <aside>
      <Brand />
      <nav>
        {link("home")}
        {link("favorites")}
        {link("history")}
        <h3>{t("Library", "音乐库")}</h3>
        {link("albums")}
        {link("artists")}
        {link("songs")}
        <h3>
          <button onClick={() => navigate({ kind: "playlists" })}>{title("playlists", t)}</button>
          <Icon
            label={t("New playlist", "新建歌单")}
            size={17}
            glyph={Plus}
            onClick={() => dialog({ kind: "create" })}
          />
        </h3>
        {link("playlists")}
        {lists.map((value) => (
          <button
            key={value.id}
            className="nav-item playlist-link"
            aria-label={value.name}
            title={value.name}
            aria-current={route.kind === "playlist" && route.value.id === value.id ? "page" : undefined}
            onClick={() => navigate({ kind: "playlist", value })}
          >
            <Cover id={value.coverArt} size={144} name={value.name} />
            <span>{value.name}</span>
          </button>
        ))}
      </nav>
      <button
        className="user"
        onClick={() => dialog({ kind: "settings" })}
        aria-label={t("Settings", "设置")}
      >
        <span className="avatar">{profile.user.slice(0, 1).toUpperCase()}</span>
        <span className="meta">
          <strong>{profile.user}</strong>
          <small>Navidrome</small>
        </span>
        <Settings size={18} />
      </button>
    </aside>
  );
}
function MobileTabs({ route, search }: { route: Route; search: () => void }) {
  const { t, navigate } = useUI();
  return (
    <nav className="mobile-tabs">
      {(["home", "search", "favorites", "library"] as const).map((k) => {
        const active =
          k === route.kind || (k === "library" && !["home", "search", "favorites"].includes(route.kind));
        const Glyph = navIcons[k];
        return (
          <button
            key={k}
            aria-current={active ? "page" : undefined}
            onClick={() => (k === "search" ? search() : navigate({ kind: k }))}
          >
            <Glyph
              size={21}
              fill={active && (k === "home" || k === "favorites") ? "currentColor" : "none"}
            />
            {k === "home" ? t("Home", "首页") : k === "favorites" ? t("Saved", "喜欢") : title(k, t)}
          </button>
        );
      })}
    </nav>
  );
}
type Place = { route: Route; scroll: number };
const first: Place = { route: { kind: "home" }, scroll: 0 };
function Shell({
  profile,
  t,
  prefs,
  exit,
}: {
  profile: Profile;
  t: Translate;
  prefs: Preferences;
  exit: () => void;
}) {
  const [home, setHome] = useState<HomeData>();
  const [failure, setFailure] = useState<unknown>();
  const [stamp, update] = useState(0),
    [busy, wait] = useState(false);
  const [featured, setFeatured] = useState(0);
  const [stars, setStars] = useState<LibraryResult>({}),
    [lists, setLists] = useState<Playlist[]>([]);
  const [tab, select] = useState<Tab>("cover");
  const [stage, full] = useState(false);
  const [sheet, dialog] = useState<DialogState | null>(null);
  const [message, notify] = useState("");
  const timer = useRef(0);
  const [history, setHistory] = useState<{ places: Place[]; index: number }>({
    places: [first],
    index: 0,
  });
  const scroller = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [composing, compose] = useState(false);
  const [typing, type] = useState(false);
  const narrow = useNarrow();
  const { index, places } = history;
  const { route, scroll } = places[index];
  const p = usePlayer();
  const theme = usePalette(current(p)?.coverArt);
  const toast = useCallback((s: string) => {
    notify(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => notify(""), 3200);
  }, []);
  const error = useCallback((e: unknown) => toast(explain(e, t)), [toast, t]);
  const refresh = useCallback(() => update((n) => n + 1), []);
  const lastTrigger = useRef<HTMLElement | null>(null);
  const transition = (on: boolean, next?: Tab) => {
    if (stage === on) {
      if (next) select(next);
      return;
    }
    if (on) lastTrigger.current = document.activeElement as HTMLElement;
    const apply = () => {
      full(on);
      if (next) select(next);
    };
    if (!document.startViewTransition || reduceMotion() || !p.currentID) {
      apply();
      return;
    }
    document.startViewTransition(() => flushSync(apply));
  };
  const open = (target?: Tab) => transition(true, target || startTab(looks.get().layout, narrow));
  const close = () => {
    transition(false);
  };
  const storeScroll = () =>
    places.map((x, i) =>
      i === index && scroller.current ? { ...x, scroll: scroller.current.scrollTop } : x,
    );
  const navigate = (target: Route, replace = false) => {
    dialog(null);
    if (stage) close();
    if (target.kind !== "search") {
      setQuery("");
      type(false);
      search.current?.blur();
    }
    if (target.kind === route.kind && !("value" in target) && target.kind !== "search") {
      scroller.current?.scrollTo({ top: 0, behavior: reduceMotion() ? "auto" : "smooth" });
      return;
    }
    const prev = storeScroll().slice(0, replace ? index : index + 1);
    const all = [...prev, { route: target, scroll: 0 }].slice(-60);
    setHistory({ places: all, index: all.length - 1 });
  };
  function jump(delta: number) {
    if (stage) {
      close();
      return;
    }
    const next = places[index + delta];
    if (!next) return;
    type(false);
    setQuery(next.route.kind === "search" ? next.route.query : "");
    setHistory({ places: storeScroll(), index: index + delta });
  }
  const focusSearch = () => {
    if (stage) close();
    if (narrow && route.kind !== "search") navigate({ kind: "search", query: "" });
    setTimeout(() => {
      search.current?.focus();
      search.current?.select();
    }, 30);
  };
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroll;
  }, [route]);
  useEffect(() => {
    if (!stage && lastTrigger.current) {
      lastTrigger.current.focus({ preventScroll: true });
      lastTrigger.current = null;
    }
  }, [stage]);
  useEffect(() => {
    if (!typing || composing) return;
    const timer = setTimeout(() => {
      if (query.trim() || narrow)
        navigate({ kind: "search", query: query.trim() }, route.kind === "search");
      else if (route.kind === "search" && index > 0) jump(-1);
    }, 220);
    return () => clearTimeout(timer);
  }, [query, typing, composing]);
  useEffect(() => {
    startPlayer(profile, error);
    return () => {
      stopPlayer();
      clearTimeout(timer.current);
    };
  }, [profile]);
  useEffect(() => {
    let live = true;
    setFailure(null);
    wait(true);
    loadHome()
      .then(
        (data) => {
          if (live) {
            setHome(data);
            setFeatured(0);
          }
        },
        (err) => {
          if (live) setFailure(err);
        },
      )
      .finally(() => {
        if (live) wait(false);
      });
    request("getStarred2")
      .then((x) => {
        if (live) setStars(x.starred2 || {});
      })
      .catch((e) => {
        if (live) error(e);
      });
    request("getPlaylists")
      .then((x) => {
        if (live) setLists(x.playlists?.playlist || []);
      })
      .catch((e) => {
        if (live) error(e);
      });
    return () => {
      live = false;
    };
  }, [stamp]);
  useEffect(() => {
    if (p.phase === "failed")
      toast(
        t("Couldn’t play this song. Try MP3 in Settings.", "播放失败，请尝试在设置中开启优先播放 MP3。"),
      );
  }, [p.phase]);
  async function mix(seed?: Song) {
    try {
      const songs = mixTracks(
        (await request("getRandomSongs", { size: 50 })).randomSongs?.song || [],
        snapshot().recent,
        seed,
      );
      if (!songs.length) {
        toast(t("No songs available.", "音乐库中暂无歌曲。"));
        return;
      }
      command({ kind: "play", songs });
    } catch (e) {
      error(e);
    }
  }
  let marked = (target: Favorite) =>
    !!(target.kind === "id" ? stars.song : target.kind === "albumId" ? stars.album : stars.artist)?.some(
      (v) => v.id === target.value.id,
    );
  const pending = useRef(new Set<string>());
  async function favorite(target: Favorite) {
    const key = target.kind + ":" + target.value.id;
    if (pending.current.has(key)) return;
    pending.current.add(key);
    const on = !marked(target);
    try {
      await request(on ? "star" : "unstar", { [target.kind]: target.value.id });
      setStars((prev) => {
        const field = target.kind === "id" ? "song" : target.kind === "albumId" ? "album" : "artist";
        const data = (prev[field] || []).filter((v) => v.id !== target.value.id);
        return { ...prev, [field]: on ? [target.value, ...data] : data };
      });
    } catch (e) {
      error(e);
    } finally {
      pending.current.delete(key);
    }
  }
  async function startAlbum(album: Album, radio = false) {
    try {
      const songs = (await request("getAlbum", { id: album.id })).album?.song || [];
      if (!songs.length) toast(t("This album is empty.", "专辑里还没有歌曲。"));
      else if (radio) await mix(songs[0]);
      else command({ kind: "play", songs });
    } catch (e) {
      error(e);
    }
  }
  async function forget() {
    try {
      await logout();
      hideWindows();
      forgetLyrics(profile.identity);
      stopPlayer(true);
      clearImages();
      exit();
    } catch (e) {
      error(e);
    }
  }
  const actions: Record<string, () => void> = {
    search: focusSearch,
    back: () => jump(-1),
    forward: () => jump(1),
    settings: () => dialog({ kind: "settings" }),
    refresh,
    toggle: () => (current() ? command({ kind: "toggle" }) : void mix()),
    previous: () => command({ kind: "previous" }),
    next: () => command({ kind: "next" }),
    focus: () => (stage ? close() : current() && open()),
    queue: () => (stage && tab === "queue" ? close() : open("queue")),
    lyrics: () => (stage && tab === "lyrics" ? close() : open("lyrics")),
    star: () => {
      const song = current();
      if (song) void favorite({ kind: "id", value: song });
    },
    repeat: () => command({ kind: "repeat" }),
    shuffle: () => command({ kind: "shuffle" }),
    escape: () => {
      if (sheet) dialog(null);
      else if (stage) close();
      else if (document.activeElement === search.current) search.current?.blur();
      else if (index) jump(-1);
      else if (android) void invoke({ action: "background" });
    },
  };
  useEffect(() => {
    window.lyraAction = (key) => {
      overlayEvent(key);
      actions[key]?.();
    };
    const relay = (event: Event) => window.lyraAction?.((event as CustomEvent<string>).detail);
    if (desktop) window.addEventListener("lyrabay-action", relay);
    function shortcuts(event: KeyboardEvent) {
      if (event.isComposing || sheet) return;
      const el = event.target as HTMLElement;
      if (el.matches("input,select,textarea,[contenteditable]") && !event.metaKey && !event.ctrlKey) {
        if (event.key === "Escape") {
          el.blur();
          event.preventDefault();
        }
        return;
      }
      const modifier = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      const map: Record<string, string> = modifier
        ? event.shiftKey
          ? { s: "shuffle", r: "repeat" }
          : {
              p: "toggle",
              f: "search",
              l: "focus",
              d: "star",
              j: "queue",
              y: "lyrics",
              r: "refresh",
              ",": "settings",
              "[": "back",
              "]": "forward",
              arrowleft: "previous",
              arrowright: "next",
            }
        : { escape: "escape", " ": "toggle" };
      if (!modifier && key === " " && el.tagName === "BUTTON" && el.matches(":focus-visible")) return;
      if (map[key]) {
        event.preventDefault();
        actions[map[key]]();
      } else if (!modifier && (key === "arrowleft" || key === "arrowright")) {
        event.preventDefault();
        command({ kind: "seek", value: position() + (key === "arrowleft" ? -5 : 5) });
      }
    }
    window.addEventListener("keydown", shortcuts);
    return () => {
      window.removeEventListener("lyrabay-action", relay);
      delete window.lyraAction;
      window.removeEventListener("keydown", shortcuts);
    };
  });
  const ui: UI = {
    t,
    profile,
    navigate,
    open,
    dialog,
    toast,
    error,
    refresh,
    mix,
    startAlbum,
    favorite,
    marked,
    lists,
    stars,
    stamp,
  };
  const inSearch = route.kind === "search";
  const key = "value" in route ? route.value.id : route.kind;
  return (
    <UIContext.Provider value={ui}>
      <div className="shell" style={tintStyle(theme)}>
        <div className={"workspace" + (stage ? " backstage" : "")} inert={stage}>
          <Sidebar route={route} />
          <div className={"library " + route.kind}>
            <header className="toolbar">
              <div className="history">
                <Icon
                  label={t("Back", "后退")}
                  glyph={ChevronLeft}
                  size={21}
                  onClick={() => jump(-1)}
                  disabled={index === 0}
                />
                <Icon
                  label={t("Forward", "前进")}
                  glyph={ChevronRight}
                  size={21}
                  onClick={() => jump(1)}
                  disabled={index + 1 === places.length}
                />
              </div>
              {narrow &&
                !inSearch &&
                (route.kind === "home" ? (
                  <Brand />
                ) : (
                  <div className="back-label">
                    <Icon
                      glyph={ChevronLeft}
                      label={t("Back", "后退")}
                      onClick={() => jump(-1)}
                      disabled={!index}
                    />
                    <span>LyraBay</span>
                  </div>
                ))}
              <div className="searchbox">
                <Search size={17} />
                <input
                  type="search"
                  ref={search}
                  value={query}
                  aria-label={t("Search", "搜索")}
                  placeholder={t("Songs, artists, albums", "搜索歌曲、艺人、专辑")}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    type(true);
                  }}
                  onCompositionStart={() => compose(true)}
                  onCompositionEnd={() => compose(false)}
                />
                {query ? (
                  <Icon
                    glyph={X}
                    size={15}
                    label={t("Clear", "清空")}
                    onClick={() => {
                      type(true);
                      setQuery("");
                      search.current?.focus();
                    }}
                  />
                ) : (
                  <kbd>{mac ? "⌘ F" : "Ctrl F"}</kbd>
                )}
              </div>
              <Icon
                glyph={RotateCw}
                label={t("Refresh library", "刷新音乐库")}
                className={"reload" + (busy ? " waiting" : "")}
                size={17}
                onClick={refresh}
                disabled={busy}
              />
              <Icon
                label={t("Settings", "设置")}
                glyph={Settings}
                onClick={() => dialog({ kind: "settings" })}
                className="mobile-settings"
              />
            </header>
            <main className="scroll" ref={scroller}>
              <div className="page" key={route.kind + key}>
                {route.kind === "home" ? (
                  failure ? (
                    <Empty action={refresh}>{explain(failure, t)}</Empty>
                  ) : home ? (
                    <Home data={home} index={featured} setIndex={setFeatured} />
                  ) : (
                    <Busy />
                  )
                ) : (
                  <LibraryView route={route} />
                )}
              </div>
            </main>
          </div>
          <Dock hidden={stage} />
          <MobileTabs route={route} search={focusSearch} />
        </div>
        {(mac || desktop) && <Windows />}
        {stage && <Stage tab={tab} select={select} close={close} narrow={narrow} />}
        {sheet && <Sheet key={sheet.kind} data={sheet} prefs={prefs} forget={forget} />}
        {message && (
          <div role="status" className="toast" key={message}>
            {message}
          </div>
        )}
      </div>
    </UIContext.Provider>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
if (web && "serviceWorker" in navigator && location.protocol === "https:")
  navigator.serviceWorker.register("./sw.js").catch(() => {});
