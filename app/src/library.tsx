import { useState, useEffect, useRef, useCallback, type ReactNode, type DependencyList } from "react";
import {
  Play,
  Pause,
  Plus,
  ChevronRight,
  ChevronLeft,
  Disc3,
  Search,
  Radio,
  RefreshCw,
  RotateCw,
  LibraryBig,
  AudioLines,
  Heart,
  History,
  Music2,
  ArrowDownUp,
  ListMusic,
  LoaderCircle,
} from "lucide-react";
import { request, explain } from "./api";
import {
  type Album,
  type Song,
  type Artist,
  type Playlist,
  type Route,
  type LibraryResult,
  artist,
  time,
  mixTracks,
} from "./types";
import { usePlayer, command, current, snapshot } from "./player";
import { Atmosphere, Cover, tintStyle, usePalette, useSource } from "./art";
import {
  AlbumCard,
  Albums,
  ArtistCard,
  Bars,
  Busy,
  Empty,
  HeartButton,
  Icon,
  navIcons,
  PlayButtons,
  PlaylistCard,
  Rail,
  Songs,
  title,
  useUI,
} from "./ui";

export interface HomeData {
  latest: Album[];
  spotlight: Album[];
  mix: Song[];
}
export async function loadHome(): Promise<HomeData> {
  const [albums, random, songs] = await Promise.all([
    request("getAlbumList2", { type: "newest", size: 20 }),
    request("getAlbumList2", { type: "random", size: 10 }).catch(() => null),
    request("getRandomSongs", { size: 42 }).catch(() => null),
  ]);
  const latest = albums.albumList2?.album || [];
  let picks = random?.albumList2?.album || [];
  if (!picks.length) picks = latest;
  const visible = picks.filter((a) => a.coverArt);
  const spotlight = [...visible, ...picks.filter((a) => !a.coverArt)].slice(0, 5);
  const mix = mixTracks(songs?.randomSongs?.song || [], snapshot().recent);
  return { latest, spotlight, mix };
}
function Spotlight({
  albums,
  index,
  setIndex,
}: {
  albums: Album[];
  index: number;
  setIndex: (n: number) => void;
}) {
  const { t, navigate, startAlbum } = useUI();
  const p = usePlayer();
  const a = albums[index] || albums[0];
  const tint = usePalette(a.coverArt);
  const now = current(p)?.albumId === a.id;
  const playing = now && p.phase === "playing";
  const go = () => navigate({ kind: "album", value: a });
  const next = (n: number) => setIndex((index + albums.length + n) % albums.length);
  const start = useRef<number>(0);
  useSource(albums[(index + 1) % albums.length]?.coverArt, 384);
  const length = Array.from(a.name).reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 1 : 0.55), 0);
  return (
    <section
      className="spotlight"
      style={tintStyle(tint)}
      aria-label={t("Spotlight", "专辑推荐")}
      onTouchStart={(e) => (start.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        const d = e.changedTouches[0].clientX - start.current;
        if (Math.abs(d) > 65) next(d > 0 ? -1 : 1);
      }}
    >
      <Atmosphere tint={tint} active={playing} />
      <div className="spot-copy">
        <div className="eyebrow">
          <span className="wave">
            <AudioLines size={17} />
          </span>
          {now
            ? t("Now playing", "正在播放")
            : a.songCount === 1
              ? t("Featured single", "单曲推荐")
              : t("In the spotlight", "专辑推荐")}
        </div>
        <div key={a.id} className="record-title">
          <h1 className={length > 21 ? "long" : length > 11 ? "medium" : ""}>
            <button onClick={go} title={a.name}>
              {a.name}
            </button>
          </h1>
          <p>
            <button onClick={go}>{artist(a)}</button>
            {!!a.year && (
              <>
                <span>·</span>
                {a.year}
              </>
            )}
          </p>
        </div>
        <div className="buttons">
          <button className="primary" onClick={() => (now ? command({ kind: "toggle" }) : startAlbum(a))}>
            {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
            {playing ? t("Pause", "暂停") : t("Play", "播放")}
          </button>
          <HeartButton target={{ kind: "albumId", value: a }} className="soft" />
          {a.songCount === 1 && (
            <Icon
              className="soft"
              glyph={Radio}
              label={t("Start radio with this song", "从这首开启电台")}
              onClick={() => startAlbum(a, true)}
            />
          )}
        </div>
      </div>
      <button
        className={"record" + (playing ? " turning" : "")}
        aria-label={t("Open album ", "打开专辑 ") + a.name}
        onClick={go}
      >
        <span className="disc">
          <span className="vinyl">
            <Cover name={a.name} id={a.coverArt} eager size={960} />
          </span>
        </span>
        <Cover className="jacket" key={a.id} name={a.name} id={a.coverArt} eager size={960} />
      </button>
      {albums.length > 1 && (
        <div className="picks">
          <Icon
            glyph={ChevronLeft}
            size={16}
            label={t("Previous album", "上一张专辑")}
            onClick={() => next(-1)}
          />
          {albums.map((album, i) => (
            <button
              key={album.id}
              aria-label={album.name}
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
            >
              <i />
            </button>
          ))}
          <Icon
            glyph={ChevronRight}
            size={16}
            label={t("Next album", "下一张专辑")}
            onClick={() => next(1)}
          />
        </div>
      )}
    </section>
  );
}

export function Home({
  data,
  index,
  setIndex,
}: {
  data: HomeData;
  index: number;
  setIndex: (n: number) => void;
}) {
  const { t, navigate, mix, refresh, lists } = useUI();
  const p = usePlayer();
  if (!data.spotlight.length)
    return (
      <Empty icon={Disc3} action={refresh}>
        {t("No albums in this library yet.", "音乐库里还没有专辑。")}
      </Empty>
    );
  const recent = p.recent.slice(0, 12);
  return (
    <>
      <Spotlight albums={data.spotlight} index={index} setIndex={setIndex} />
      {!!data.latest.length && (
        <Rail heading={t("Recently added", "最近添加")} action={() => navigate({ kind: "albums" })}>
          {data.latest.map((a) => (
            <AlbumCard key={a.id} album={a} />
          ))}
        </Rail>
      )}
      {!!recent.length && (
        <Rail heading={t("Back in rotation", "最近播放")} action={() => navigate({ kind: "history" })}>
          {recent.map((s, i) => (
            <button
              className="recent-card"
              key={s.id}
              onClick={() => command({ kind: "play", songs: p.recent, index: i })}
            >
              <Cover name={s.title} id={s.coverArt} />
              <span className="meta">
                <strong>{s.title}</strong>
                <small>{artist(s)}</small>
              </span>
            </button>
          ))}
        </Rail>
      )}
      {!!data.mix.length && (
        <section className="mix">
          <div className="section-heading">
            <h2>
              <Radio size={22} />
              {t("Library radio", "私人电台")}
            </h2>
            <button className="soft" onClick={() => mix()}>
              <RefreshCw size={15} />
              {t("New mix", "换一组播放")}
            </button>
          </div>
          <div className="samples">
            {data.mix.slice(0, 8).map((s, i) => (
              <button
                className="sample"
                key={s.id}
                onClick={() => command({ kind: "play", songs: data.mix, index: i })}
              >
                <Cover name={s.title} id={s.coverArt} size={144}>
                  {current(p)?.id === s.id ? (
                    <Bars playing={p.phase === "playing"} />
                  ) : (
                    <span className="mini-play">
                      <Play size={18} fill="currentColor" />
                    </span>
                  )}
                </Cover>
                <span className="meta">
                  <strong>{s.title}</strong>
                  <small>{artist(s)}</small>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
      {!!lists.length && (
        <Rail heading={t("Your playlists", "你的歌单")} action={() => navigate({ kind: "playlists" })}>
          {lists.slice(0, 16).map((pl) => (
            <PlaylistCard key={pl.id} value={pl} />
          ))}
        </Rail>
      )}
    </>
  );
}

function useData<T>(load: () => Promise<T>, deps: DependencyList) {
  const { stamp } = useUI();
  const [result, setResult] = useState<{ value?: T; error?: unknown }>({});
  const [n, retry] = useState(0);
  useEffect(() => {
    let valid = true;
    setResult({});
    load().then(
      (value) => {
        if (valid) setResult({ value });
      },
      (error) => {
        if (valid) setResult({ error });
      },
    );
    return () => {
      valid = false;
    };
  }, [stamp, n, ...deps]);
  return { ...result, retry: () => retry(n + 1) };
}
function Output<T>({
  result,
  children,
}: {
  result: ReturnType<typeof useData<T>>;
  children: (value: T) => ReactNode;
}) {
  const { t } = useUI();
  if (result.error) return <Empty action={result.retry}>{explain(result.error, t)}</Empty>;
  if (!result.value) return <Busy />;
  return <>{children(result.value)}</>;
}
function PageTitle({ children, tools }: { children: ReactNode; tools?: ReactNode }) {
  return (
    <header className="page-title">
      <h1>{children}</h1>
      {tools}
    </header>
  );
}
function Results({ data, search = false }: { data: LibraryResult; search?: boolean }) {
  const { t } = useUI();
  const { song = [], album = [], artist: people = [] } = data;
  const [filter, set] = useState("all");
  if (!song.length && !album.length && !people.length)
    return search ? (
      <Empty icon={Search}>
        {t("No matches. Try another title or artist.", "没有匹配的结果，试试其他歌名或艺人。")}
      </Empty>
    ) : (
      <Empty icon={Heart}>
        {t("Tap the heart on a favorite song, artist or album.", "点按爱心，收藏喜欢的歌曲、艺人或专辑。")}
      </Empty>
    );
  const tabs = [
    ["all", t("All", "全部"), true],
    ["songs", t("Songs", "歌曲"), song.length],
    ["albums", t("Albums", "专辑"), album.length],
    ["artists", t("Artists", "艺人"), people.length],
  ] as const;
  const active = tabs.some((x) => x[0] === filter && x[2]) ? filter : "all";
  return (
    <>
      {tabs.filter((x) => x[2]).length > 2 && (
        <div className="filter">
          {tabs.map(
            ([k, text, n]) =>
              !!n && (
                <button key={k} aria-pressed={active === k} onClick={() => set(k)}>
                  {text}
                </button>
              ),
          )}
        </div>
      )}
      {!!song.length && active === "all" && (
        <div className="section-heading">
          <h2>
            <button onClick={() => set("songs")}>
              {title("songs", t)}
              <ChevronRight size={19} />
            </button>
          </h2>
          <PlayButtons songs={song} />
        </div>
      )}
      {!!song.length && active === "songs" && <PlayButtons songs={song} />}
      {!!song.length && (active === "songs" || active === "all") && (
        <Songs songs={active === "all" && (album.length || people.length) ? song.slice(0, 6) : song} />
      )}
      {!!album.length &&
        (active === "all" ? (
          <Rail heading={title("albums", t)} action={() => set("albums")}>
            {album.map((a) => (
              <AlbumCard key={a.id} album={a} />
            ))}
          </Rail>
        ) : (
          active === "albums" && <Albums items={album} />
        ))}
      {!!people.length &&
        (active === "all" ? (
          <Rail heading={title("artists", t)} action={() => set("artists")}>
            {people.map((a) => (
              <ArtistCard key={a.id} person={a} />
            ))}
          </Rail>
        ) : (
          active === "artists" && (
            <div className="grid">
              {people.map((a) => (
                <ArtistCard key={a.id} person={a} />
              ))}
            </div>
          )
        ))}
    </>
  );
}
function SearchResults({ query }: { query: string }) {
  const { t } = useUI();
  return (
    <>
      <PageTitle>{t("Search", "搜索")}</PageTitle>
      {!query ? (
        <Empty icon={Search}>
          {t("Find songs, albums and artists in your library.", "搜索音乐库中的歌曲、专辑和艺人。")}
        </Empty>
      ) : (
        <Pages key={query} kind="search" query={query} />
      )}
    </>
  );
}
function Pages({
  kind,
  query = "",
  order = "",
}: {
  kind: "search" | "songs" | "albums";
  query?: string;
  order?: string;
}) {
  const { t, stamp } = useUI(),
    [data, setData] = useState<LibraryResult>();
  const [busy, setBusy] = useState(false),
    [more, setMore] = useState(false),
    [error, setError] = useState<unknown>();
  const token = useRef(0);
  const fetchPage = useCallback(
    async (offset = 0) => {
      const n = ++token.current;
      setBusy(true);
      setError(null);
      const count = kind === "songs" ? 500 : kind === "albums" ? 90 : 60;
      const other = kind === "songs" ? 0 : count;
      try {
        const reply =
          kind === "albums"
            ? (await request("getAlbumList2", { type: order, size: count, offset })).albumList2
            : (
                await request("search3", {
                  query,
                  songCount: count,
                  albumCount: other,
                  artistCount: other,
                  songOffset: offset,
                  albumOffset: offset,
                  artistOffset: offset,
                })
              ).searchResult3;
        if (token.current !== n) return;
        const { song = [], artist = [], album = [] } = reply || {};
        setMore(Math.max(song.length, artist.length, album.length) >= count);
        setData((prev) =>
          offset
            ? {
                song: [...(prev?.song || []), ...song],
                album: [...(prev?.album || []), ...album],
                artist: [...(prev?.artist || []), ...artist],
              }
            : { song, artist, album },
        );
      } catch (e) {
        if (n === token.current) setError(e);
      } finally {
        if (n === token.current) setBusy(false);
      }
    },
    [kind, query, order],
  );
  useEffect(() => {
    setData(undefined);
    setMore(false);
    void fetchPage();
    return () => {
      token.current++;
    };
  }, [stamp, fetchPage]);
  const next = () =>
    fetchPage(Math.max(data?.song?.length || 0, data?.album?.length || 0, data?.artist?.length || 0));
  return (
    <>
      {data &&
        (kind === "songs" ? (
          <>
            <PlayButtons songs={data.song || []} />
            <Songs songs={data.song || []} />
          </>
        ) : kind === "albums" ? (
          data.album?.length ? (
            <Albums items={data.album} />
          ) : (
            <Empty>{t("No albums found.", "这里还没有专辑。")}</Empty>
          )
        ) : (
          <Results data={data} search />
        ))}
      {error ? (
        <Empty action={next}>{explain(error, t)}</Empty>
      ) : busy ? (
        <Busy />
      ) : (
        more && (
          <button className="soft more" onClick={next}>
            {t("Load more", "加载更多")}
          </button>
        )
      )}
    </>
  );
}
function AlbumPage() {
  const { t } = useUI(),
    [order, set] = useState("newest");
  return (
    <>
      <PageTitle
        tools={
          <label className="order">
            <ArrowDownUp size={16} />
            <select
              aria-label={t("Album order", "专辑排序")}
              value={order}
              onChange={(e) => set(e.target.value)}
            >
              <option value="newest">{t("Recently added", "最近添加")}</option>
              <option value="recent">{t("Recently played", "最近播放")}</option>
              <option value="frequent">{t("Most played", "最常播放")}</option>
              <option value="alphabeticalByName">{t("Album title", "专辑名称")}</option>
              <option value="alphabeticalByArtist">{t("Artist", "艺人名称")}</option>
            </select>
          </label>
        }
      >
        {title("albums", t)}
      </PageTitle>
      <Pages kind="albums" order={order} />
    </>
  );
}
function People() {
  const { t } = useUI();
  const result = useData(
    async () => (await request("getArtists")).artists?.index?.flatMap((x) => x.artist || []) || [],
    [],
  );
  return (
    <>
      <PageTitle>{title("artists", t)}</PageTitle>
      <Output result={result}>
        {(people) =>
          people.length ? (
            <div className="grid">
              {people.map((p) => (
                <ArtistCard person={p} key={p.id} />
              ))}
            </div>
          ) : (
            <Empty>{t("No artists found.", "这里还没有艺人。")}</Empty>
          )
        }
      </Output>
    </>
  );
}
function Detail({ route }: { route: Extract<Route, { kind: "album" | "artist" | "playlist" }> }) {
  const { t, navigate } = useUI();
  const { value, kind } = route;
  const result = useData(async () => {
    const response = await request(
      kind === "album" ? "getAlbum" : kind === "artist" ? "getArtist" : "getPlaylist",
      { id: value.id },
    );
    return response[kind] || value;
  }, [kind, value.id]);
  const item = result.value || value;
  const tracks =
    kind === "playlist"
      ? (item as Playlist).entry || []
      : kind === "album"
        ? (item as Album).song || []
        : [];
  const albums = kind === "artist" ? (item as Artist).album || [] : [];
  const a = item as Album;
  const tint = usePalette(item.coverArt);
  return (
    <div className="detail" style={tintStyle(tint)}>
      <div className={"detail-head " + kind}>
        <Atmosphere tint={tint} />
        <Cover id={item.coverArt} name={item.name} size={960} eager />
        <div className="detail-copy">
          <div className="eyebrow">
            {kind === "album"
              ? t("Album", "专辑")
              : kind === "artist"
                ? t("Artist", "艺人")
                : t("Playlist", "歌单")}
          </div>
          <h1>{item.name}</h1>
          <p>
            {kind === "album" && (
              <button
                disabled={!a.artistId}
                onClick={() => navigate({ kind: "artist", value: { name: artist(a), id: a.artistId! } })}
              >
                {artist(a)}
              </button>
            )}
            {kind === "playlist" && (item as Playlist).owner && <span>{(item as Playlist).owner}</span>}
            {a.year && <span>{a.year}</span>}
            {result.value && (
              <span>
                {kind === "artist"
                  ? albums.length + t(" albums", " 张专辑")
                  : tracks.length + t(" songs", " 首歌曲")}
              </span>
            )}
            {!!a.duration && <span>{time(a.duration)}</span>}
          </p>
          <div className="buttons">
            <PlayButtons songs={tracks} />
            {kind === "album" && <HeartButton className="soft" target={{ kind: "albumId", value: a }} />}
            {kind === "artist" && (
              <HeartButton className="soft" target={{ kind: "artistId", value: item as Artist }} />
            )}
          </div>
        </div>
      </div>
      <Output result={result}>
        {() =>
          kind === "artist" ? (
            <Albums items={albums} />
          ) : (
            <Songs songs={tracks} numbered={kind === "album"} />
          )
        }
      </Output>
    </div>
  );
}
function Lists() {
  const { lists, dialog, t } = useUI();
  return (
    <>
      <PageTitle
        tools={
          <button className="soft" onClick={() => dialog({ kind: "create" })}>
            <Plus size={17} />
            {t("New playlist", "新建歌单")}
          </button>
        }
      >
        {title("playlists", t)}
      </PageTitle>
      {lists.length ? (
        <div className="grid">
          {lists.map((pl) => (
            <PlaylistCard value={pl} key={pl.id} />
          ))}
        </div>
      ) : (
        <Empty icon={ListMusic}>
          {t("Create your first playlist.", "创建第一张歌单，收集喜欢的歌曲。")}
        </Empty>
      )}
    </>
  );
}
function LibraryIndex() {
  const { lists, dialog, navigate, t } = useUI();
  return (
    <>
      <PageTitle>{title("library", t)}</PageTitle>
      <div className="collection">
        {(["favorites", "albums", "songs", "artists", "history", "playlists"] as const).map((k) => {
          const Glyph = navIcons[k];
          return (
            <button key={k} onClick={() => navigate({ kind: k })}>
              <Glyph />
              {title(k, t)}
              <ChevronRight size={18} />
            </button>
          );
        })}
      </div>
      <div className="section-heading">
        <h2>{title("playlists", t)}</h2>
        <Icon
          glyph={Plus}
          label={t("New playlist", "新建歌单")}
          onClick={() => dialog({ kind: "create" })}
        />
      </div>
      <div className="grid">
        {lists.map((pl) => (
          <PlaylistCard key={pl.id} value={pl} />
        ))}
      </div>
    </>
  );
}
function Recent() {
  const { t, dialog } = useUI();
  const { recent } = usePlayer();
  return (
    <>
      <PageTitle
        tools={
          recent.length ? (
            <button className="soft" onClick={() => dialog({ kind: "clearHistory" })}>
              {t("Clear", "清空")}
            </button>
          ) : null
        }
      >
        {title("history", t)}
      </PageTitle>
      <PlayButtons songs={recent} />
      {recent.length ? (
        <Songs songs={recent} />
      ) : (
        <Empty icon={History}>
          {t("Songs played on this device will appear here.", "在这台设备上听过的歌曲会显示在这里。")}
        </Empty>
      )}
    </>
  );
}
export function LibraryView({ route }: { route: Route }) {
  const { t, stars } = useUI();
  switch (route.kind) {
    case "songs":
      return (
        <>
          <PageTitle>{title("songs", t)}</PageTitle>
          <Pages kind="songs" />
        </>
      );
    case "albums":
      return <AlbumPage />;
    case "artists":
      return <People />;
    case "history":
      return <Recent />;
    case "playlists":
      return <Lists />;
    case "favorites":
      return (
        <>
          <PageTitle>{title("favorites", t)}</PageTitle>
          <Results data={stars} />
        </>
      );
    case "album":
    case "playlist":
    case "artist":
      return <Detail route={route} />;
    case "search":
      return <SearchResults query={route.query} />;
    case "library":
      return <LibraryIndex />;
    default:
      return null;
  }
}
