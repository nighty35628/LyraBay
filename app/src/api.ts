import type { Login } from "./protocol";
import { apiUrl, methods, normalize, parseReply, publicProfile, readServer } from "./protocol";
import type { Params, Payload, Profile, Song, Lyric, Translate } from "./types";

type Call = Record<string, unknown> & { action: string };
declare global {
  interface Window {
    webkit?: { messageHandlers?: { lyra?: { postMessage: (data: Call) => Promise<string> } } };
    lyra?: { invoke: (data: Call) => Promise<string> };
    LyraAndroid?: { send: (data: string) => void };
    lyraReply?: (id: number, output: string, error?: string) => void;
    lyraAction?: (action: string) => void;
  }
}
export const apple = !!window.webkit?.messageHandlers?.lyra;
export const android = !!window.LyraAndroid;
export const desktop = !!window.lyra;
export const nativePlayer = apple || android;
export const web = !nativePlayer && !desktop;
export const mac = apple && !(/iPhone|iPad|iPod/.test(navigator.userAgent) || navigator.maxTouchPoints > 1);
export const iOS = apple && !mac;

const waiting = new Map<
  number,
  { resolve: (s: string) => void; reject: (e: Error) => void; timer: number }
>();
let sequence = 0;
if (android)
  window.lyraReply = (id, text, error) => {
    const task = waiting.get(id);
    if (!task) return;
    clearTimeout(task.timer);
    waiting.delete(id);
    if (error) task.reject(Error(error));
    else task.resolve(text);
  };
export async function invoke<T>(request: Call): Promise<T> {
  let text: string;
  if (apple) text = await window.webkit!.messageHandlers!.lyra!.postMessage(request);
  else if (desktop) text = await window.lyra!.invoke(request);
  else if (android) {
    text = await new Promise<string>((resolve, reject) => {
      const id = ++sequence;
      const timer = window.setTimeout(() => {
        waiting.delete(id);
        reject(Error("connection"));
      }, 30000);
      waiting.set(id, { resolve, reject, timer });
      window.LyraAndroid!.send(JSON.stringify({ ...request, requestID: id }));
    });
  } else throw Error("unsupported");
  const result = JSON.parse(text);
  if (result?.failure) throw Error(result.failure);
  return result as T;
}

let login: Login | null = null;
export async function session(): Promise<Profile | null> {
  return web ? login && publicProfile(login) : invoke({ action: "session" });
}
export async function connect(details: Login) {
  const parsed = normalize(details);
  if (!web) return invoke<Profile>({ action: "login", ...parsed });
  if (location.protocol === "https:" && parsed.address.startsWith("http://")) throw Error("insecure");
  const ping = parseReply(await (await readServer(parsed, "ping")).json());
  login = parsed;
  return publicProfile(parsed, false, ping.serverVersion || ping.version);
}
export async function logout() {
  if (!web) await invoke({ action: "logout" });
  login = null;
}
export async function request(method: string, params: Params = {}): Promise<Payload> {
  if (!methods.has(method)) throw Error("unsupported");
  return parseReply(
    web
      ? await (await readServer(login!, method, params)).json()
      : await invoke({ action: "request", method, params }),
  );
}
export async function getArt(id: string, size: number): Promise<string> {
  if (!web) {
    const encoded = await invoke<string>({ action: "art", id, size });
    return "data:" + mime(encoded) + ";base64," + encoded;
  }
  const data = await (await readServer(login!, "getCoverArt", { id, size })).blob();
  if (data.size > 12 * 1024 * 1024) throw Error("invalid-image");
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error("invalid-image"));
    reader.onload = () => {
      const payload = (reader.result as string).split(",")[1];
      resolve("data:" + mime(payload) + ";base64," + payload);
    };
    reader.readAsDataURL(data);
  });
}
function mime(base64: string) {
  if (base64.startsWith("UklGR")) return "image/webp";
  if (base64.startsWith("iVBOR")) return "image/png";
  if (base64.startsWith("R0lGOD")) return "image/gif";
  if (base64.startsWith("/9j/")) return "image/jpeg";
  if (base64.slice(4, 14).includes("ZnR5c")) return "image/avif";
  throw Error("invalid-image");
}
export function streamURL(id: string, mp3: boolean, base: number) {
  const p = { id, format: mp3 ? "mp3" : "raw", ...(base > 0 ? { timeOffset: base } : {}) };
  if (desktop)
    return (
      "lyra-stream://media/play?" +
      new URLSearchParams(Object.entries(p).map(([key, v]) => [key, String(v)]))
    );
  return apiUrl(login!, "stream", p);
}

export async function fetchLyrics(song: Song): Promise<Lyric[]> {
  try {
    const result = await request("getLyricsBySongId", { id: song.id });
    const lyrics = (result.lyricsList?.structuredLyrics || []).filter((x) =>
      x.line?.some((l) => l.value?.trim()),
    );
    if (lyrics.length) return lyrics.sort((a, b) => Number(b.synced) - Number(a.synced));
  } catch (e) {
    if (!["missing", "server", "unsupported", "reply"].includes((e as Error).message)) throw e;
  }
  const plain = (await request("getLyrics", { artist: song.artist || "", title: song.title })).lyrics
    ?.value;
  return plain?.trim() ? [{ synced: false, line: plain.split(/\r?\n/).map((value) => ({ value })) }] : [];
}
export function explain(e: unknown, t: Translate) {
  const reason = (e as Error)?.message || String(e);
  switch (reason) {
    case "login":
      return t("Check your username and password.", "请检查用户名和密码。");
    case "address":
      return t("Enter a valid server address.", "请输入有效的服务器地址。");
    case "keychain":
      return t("Unlock your device’s credential store and try again.", "请解锁设备的凭据存储后重试。");
    case "insecure":
      return t(
        "This secure web app needs an HTTPS music server. Use a native app for HTTP.",
        "网页端需要 HTTPS 音乐服务器。HTTP 连接请使用客户端。",
      );
    case "denied":
      return t("Your account cannot perform this action.", "当前账号没有此操作的权限。");
    case "reply":
    case "missing":
      return t(
        "Check the Navidrome address or refresh your library.",
        "请检查 Navidrome 地址，或刷新音乐库。",
      );
    case "unsupported":
      return t("Your server does not support this feature.", "服务器暂不支持此功能。");
    case "server":
      return t("The server could not complete the request.", "服务器未能完成请求。");
    default:
      return web
        ? t(
            "Connection failed. Check the address, HTTPS and CORS settings.",
            "连接失败，请检查地址、HTTPS 和跨域设置。",
          )
        : t(
            "Couldn’t reach your server. Check the connection and retry.",
            "无法访问服务器，请检查网络后重试。",
          );
  }
}
