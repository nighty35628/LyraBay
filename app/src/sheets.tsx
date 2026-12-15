import { useState, useRef, useEffect, type FormEvent } from "react";
import {
  ArrowRight,
  AudioLines,
  CircleAlert,
  Disc3,
  Eye,
  EyeOff,
  Heart,
  Languages,
  ListEnd,
  ListMusic,
  ListPlus,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  MicVocal,
  Music2,
  Plus,
  Radio,
  Server,
  ShieldCheck,
  Volume2,
  X,
} from "lucide-react";
import { Studio } from "./studio";
import { Extras, Sleep } from "./extras";
import { connect, explain, request, web, mac, invoke } from "./api";
import { Cover } from "./art";
import { command, usePlayer } from "./player";
import { artist, info, type Profile, type Song, type Translate } from "./types";
import { Brand, Close, Icon, SettingsLink, Toggle, type DialogState, useUI } from "./ui";

export interface Preferences {
  chinese: boolean;
  changeLanguage: () => void;
  motion: boolean;
  changeMotion: (enabled: boolean) => void;
  appearance: string;
  changeAppearance: (s: string) => void;
}
export function Login({
  t,
  changeLanguage,
  ready,
  initialError,
}: {
  t: Translate;
  changeLanguage: () => void;
  ready: (p: Profile) => void;
  initialError: string;
}) {
  const [address, set] = useState("");
  const [visible, show] = useState(false),
    [busy, working] = useState(false);
  const [error, message] = useState(initialError);
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    message("");
    working(true);
    const data = new FormData(event.currentTarget);
    try {
      ready(
        await connect({
          address,
          user: String(data.get("user")),
          password: String(data.get("password")),
        }),
      );
    } catch (err) {
      message(explain(err, t));
      working(false);
    }
  }
  const explicitHTTP = address.trim().toLowerCase().startsWith("http://");
  return (
    <main className="login-page">
      <button className="language soft" onClick={changeLanguage}>
        <Languages size={17} />
        {t("简体中文", "English")}
      </button>
      <div className="sign-in">
        <div className="intro">
          <div className="print">
            <div className="moon" />
            <div className="water" />
            <div className="orbit" />
            <img src="./logo.png" alt="" />
          </div>
          <Brand />
        </div>
        <form onSubmit={login}>
          <div className="mobile-brand">
            <Brand />
          </div>
          <h1>{t("Connect your library", "连接你的音乐库")}</h1>
          <p>{t("Sign in with your Navidrome account.", "使用 Navidrome 账号登录。")}</p>
          <label>
            {t("Server address", "服务器地址")}
            <span className="field">
              <Server size={18} />
              <input
                type="text"
                name="address"
                inputMode="url"
                value={address}
                onChange={(e) => set(e.target.value)}
                autoCapitalize="none"
                autoComplete="url"
                autoCorrect="off"
                required
                spellCheck={false}
                placeholder="https://music.example.org"
              />
            </span>
          </label>
          <label>
            {t("Username", "用户名")}
            <span className="field">
              <Music2 size={18} />
              <input
                name="user"
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                required
                spellCheck={false}
                autoComplete="username"
              />
            </span>
          </label>
          <label>
            {t("Password", "密码")}
            <span className="field">
              <LockKeyhole size={18} />
              <input
                name="password"
                type={visible ? "text" : "password"}
                autoComplete="current-password"
                required
              />
              <Icon
                glyph={visible ? EyeOff : Eye}
                size={18}
                label={visible ? t("Hide password", "隐藏密码") : t("Show password", "显示密码")}
                onClick={() => show(!visible)}
              />
            </span>
          </label>
          {error && (
            <div role="alert" className="form-error">
              {error}
            </div>
          )}
          {explicitHTTP && (
            <small className="warn">
              <CircleAlert size={15} />
              {t("HTTP is unencrypted. Prefer HTTPS.", "HTTP 连接未加密，建议使用 HTTPS。")}
            </small>
          )}
          <button className="primary" disabled={busy}>
            {busy ? (
              <LoaderCircle className="spin" size={18} />
            ) : (
              <>
                {t("Connect", "连接")}
                <ArrowRight size={18} />
              </>
            )}
          </button>
          <small>
            <ShieldCheck size={16} />
            {web
              ? t("Login is held in this tab only.", "登录信息只在当前标签页有效。")
              : t("Credentials stay on this device.", "登录信息只保存在本机。")}
          </small>
        </form>
      </div>
    </main>
  );
}

function Settings({ prefs }: { prefs: Preferences }) {
  const { t, profile, dialog } = useUI();
  const p = usePlayer();
  const [menu, setMenu] = useState(true);
  useEffect(() => {
    if (mac)
      void invoke<boolean>({ action: "menu" })
        .then(setMenu)
        .catch(() => {});
  }, []);
  return (
    <>
      <div className="server-id">
        <div className="avatar">{profile.user.slice(0, 1).toUpperCase()}</div>
        <div className="meta">
          <strong>{profile.user}</strong>
          <small>{profile.address}</small>
          <small>
            {profile.persistent
              ? t("Saved on this device", "已保存在本机")
              : t("Session only", "仅本次会话有效")}
            {profile.version ? " · Navidrome " + profile.version : ""}
          </small>
        </div>
      </div>
      {profile.address.startsWith("http:") && (
        <small className="warn">
          <CircleAlert size={15} />
          {t("HTTP is unencrypted. Prefer HTTPS.", "当前为 HTTP 连接，建议使用 HTTPS。")}
        </small>
      )}
      <div className="settings-group">
        <label className="preference">
          <span>{t("Language", "语言")}</span>
          <select value={prefs.chinese ? "zh" : "en"} onChange={prefs.changeLanguage}>
            <option value="en">English</option>
            <option value="zh">简体中文</option>
          </select>
        </label>
        <label className="preference">
          <span>{t("Appearance", "外观")}</span>
          <select value={prefs.appearance} onChange={(e) => prefs.changeAppearance(e.target.value)}>
            <option value="dark">{t("Dark", "深色")}</option>
            <option value="light">{t("Light", "浅色")}</option>
            <option value="system">{t("System", "跟随系统")}</option>
          </select>
        </label>
        <Toggle
          label={t("Motion", "动态效果")}
          description={t(
            "Artwork transitions and moving light. Follows Reduce Motion.",
            "封面切换和流动光影。尊重系统减弱动态效果设置。",
          )}
          checked={prefs.motion}
          change={prefs.changeMotion}
        />
        {mac && (
          <Toggle
            label={t("Menu bar player", "菜单栏播放器")}
            checked={menu}
            change={(on) => {
              setMenu(on);
              void invoke({ action: "menu", on });
            }}
          />
        )}
      </div>
      <Extras />
      <div className="settings-group">
        <Toggle
          label={t("Fade on play and pause", "播放与暂停时淡入淡出")}
          checked={p.fade}
          change={(on) => command({ kind: "fade", on })}
        />
        <Toggle
          label={t("Prefer MP3", "优先播放 MP3")}
          description={t(
            "Applies from the next song. Requires transcoding on the server.",
            "下一首生效，需要服务器支持转码。",
          )}
          checked={p.preferMP3}
          change={(on) => command({ kind: "preferMP3", on })}
        />
        <Toggle
          label={t("Report plays", "上报播放记录")}
          description={t(
            "Send listening activity to your server.",
            "将播放进度和收听记录发送给音乐服务器。",
          )}
          checked={p.reportPlays}
          change={(on) => command({ kind: "reportPlays", on })}
        />
      </div>
      <button className="destructive preference" onClick={() => dialog({ kind: "forget" })}>
        <LogOut size={17} />
        {t("Forget server", "忘记服务器")}
      </button>
      <small className="footnote">LyraBay 2.4.0 · MIT</small>
    </>
  );
}
function SongMenu({ song }: { song: Song }) {
  const { t, dialog, mix, favorite, marked, navigate, toast } = useUI();
  const like = { kind: "id" as const, value: song };
  function enqueue(next: boolean) {
    command({ kind: "enqueue", songs: [song], next });
    dialog(null);
    toast(next ? t("Playing next", "已设为下一首") : t("Added to queue", "已加入播放队列"));
  }
  return (
    <>
      <div className="menu-track">
        <Cover id={song.coverArt} size={144} name={song.title} />
        <div className="meta">
          <strong>{song.title}</strong>
          <small>{artist(song)}</small>
          <small>{info(song)}</small>
        </div>
      </div>
      <Extras />
      <div className="settings-group">
        <SettingsLink
          label={t("Play next", "下一首播放")}
          action={() => enqueue(true)}
          icon={ListMusic}
        />
        <SettingsLink
          label={t("Add to queue", "添加到队列")}
          action={() => enqueue(false)}
          icon={ListEnd}
        />
        <SettingsLink
          label={t("Start radio from here", "从这首开启电台")}
          action={() => {
            mix(song);
            dialog(null);
          }}
          icon={Radio}
        />
      </div>
      <div className="settings-group">
        <SettingsLink
          label={marked(like) ? t("Remove from favorites", "取消喜欢") : t("Add to favorites", "喜欢")}
          action={() => {
            favorite(like);
            dialog(null);
          }}
          icon={Heart}
        />
        <SettingsLink
          label={t("Add to playlist", "添加到歌单")}
          action={() => dialog({ kind: "add", song })}
          icon={ListPlus}
        />
        {song.albumId && (
          <SettingsLink
            label={t("Go to album", "查看专辑")}
            action={() =>
              navigate({
                kind: "album",
                value: {
                  id: song.albumId!,
                  name: song.album || "",
                  artist: song.artist,
                  coverArt: song.coverArt,
                },
              })
            }
            icon={Disc3}
          />
        )}
        {song.artistId && (
          <SettingsLink
            label={t("Go to artist", "查看艺人")}
            action={() =>
              navigate({ kind: "artist", value: { id: song.artistId!, name: artist(song) } })
            }
            icon={MicVocal}
          />
        )}
      </div>
    </>
  );
}
function ListEditor({ data }: { data: Extract<DialogState, { kind: "add" | "create" }> }) {
  const { t, dialog, toast, lists, refresh } = useUI();
  const [name, edit] = useState(""),
    [busy, wait] = useState(false),
    [error, set] = useState("");
  async function save(id?: string) {
    if (busy) return;
    wait(true);
    try {
      if (id && data.song)
        await request("updatePlaylist", { playlistId: id, songIdToAdd: data.song.id });
      else if (name.trim())
        await request("createPlaylist", {
          name: name.trim(),
          ...(data.song ? { songId: data.song.id } : {}),
        });
      else return;
      toast(id ? t("Added to playlist", "已添加到歌单") : t("Playlist created", "歌单已创建"));
      dialog(null);
      refresh();
    } catch (e) {
      set(explain(e, t));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      {error && (
        <div className="form-error" role="alert">
          {error}
        </div>
      )}
      {data.kind === "add" ? (
        <>
          <SettingsLink
            icon={Plus}
            label={t("Create playlist", "新建歌单")}
            action={() => dialog({ kind: "create", song: data.song })}
          />
          {lists.map((l) => (
            <button key={l.id} disabled={busy} className="preference" onClick={() => save(l.id)}>
              <Cover size={144} id={l.coverArt} name={l.name} />
              {l.name}
            </button>
          ))}
        </>
      ) : (
        <form
          className="create"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label>
            {t("Playlist name", "歌单名称")}
            <div className="field">
              <input
                value={name}
                maxLength={180}
                autoFocus
                required
                onChange={(e) => edit(e.target.value)}
              />
            </div>
          </label>
          <button className="primary" disabled={!name.trim() || busy}>
            {t("Create", "创建")}
          </button>
        </form>
      )}
    </>
  );
}

export function Sheet({
  data,
  prefs,
  forget,
}: {
  data: DialogState;
  prefs: Preferences;
  forget: () => void;
}) {
  const { dialog, t } = useUI();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const title = {
    settings: t("Settings", "设置"),
    styles: t("Player style", "播放页样式"),
    sleep: t("Sleep timer", "睡眠定时"),
    menu: t("Song options", "歌曲操作"),
    forget: t("Forget this server?", "忘记这台服务器？"),
    clearHistory: t("Clear recent songs?", "清空最近播放？"),
    add: t("Add to playlist", "添加到歌单"),
    create: t("New playlist", "新建歌单"),
  }[data.kind];
  const close = () => dialog(null);
  return (
    <dialog
      ref={ref}
      className={data.kind === "styles" ? "studio-dialog" : undefined}
      aria-labelledby="sheet-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheet">
        <div className="sheet-header">
          <h2 id="sheet-title">{title}</h2>
          <Close action={close} />
        </div>
        {data.kind === "styles" ? (
          <Studio initial={data.section} />
        ) : data.kind === "sleep" ? (
          <Sleep />
        ) : data.kind === "settings" ? (
          <Settings prefs={prefs} />
        ) : data.kind === "menu" ? (
          <SongMenu song={data.song} />
        ) : data.kind === "add" || data.kind === "create" ? (
          <ListEditor data={data} />
        ) : (
          <>
            <p>
              {data.kind === "forget"
                ? t(
                    "Remove the saved connection, queue and listening history on this device?",
                    "将移除这台设备上的连接、播放队列和收听记录。",
                  )
                : t("This clears the local listening history only.", "只清空本机的收听记录。")}
            </p>
            <div className="buttons">
              <button className="soft" onClick={close}>
                {t("Cancel", "取消")}
              </button>
              <button
                className="primary danger"
                onClick={() => {
                  if (data.kind === "forget") forget();
                  else command({ kind: "clearHistory" });
                  close();
                }}
              >
                {data.kind === "forget" ? t("Forget", "忘记") : t("Clear", "清空")}
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
