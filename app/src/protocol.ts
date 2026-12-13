import { md5 } from "js-md5";
import type { Params, Payload, Profile, Song } from "./types";

export interface Login {
  address: string;
  user: string;
  password: string;
}

export const methods = new Set([
  "ping",
  "getAlbumList2",
  "getArtists",
  "getArtist",
  "getAlbum",
  "getStarred2",
  "search3",
  "getRandomSongs",
  "getPlaylists",
  "getPlaylist",
  "getLyricsBySongId",
  "getLyrics",
  "createPlaylist",
  "updatePlaylist",
  "star",
  "unstar",
  "scrobble",
]);
const fields = new Set([
  "id",
  "albumId",
  "artistId",
  "name",
  "type",
  "offset",
  "size",
  "artist",
  "title",
  "songCount",
  "songOffset",
  "albumCount",
  "albumOffset",
  "artistCount",
  "artistOffset",
  "query",
  "songId",
  "playlistId",
  "songIdToAdd",
  "submission",
  "format",
  "timeOffset",
]);

export function normalize({ address, user, password }: Login): Login {
  const raw = address.trim();
  if (!raw || raw.includes("\\") || /[\r\n\t]/.test(raw)) throw Error("address");
  let u: URL;
  try {
    u = new URL(raw.includes("://") ? raw : "https://" + raw);
  } catch {
    throw Error("address");
  }
  if (
    !["http:", "https:"].includes(u.protocol) ||
    !u.hostname ||
    u.port === "0" ||
    u.username ||
    u.password ||
    u.href.includes("?") ||
    u.href.includes("#")
  )
    throw Error("address");
  if (!password || !user.trim()) throw Error("login");
  return { address: u.href.replace(/\/+$/, "").replace(/\/rest$/, ""), user: user.trim(), password };
}

export function publicProfile(a: Login, persistent = false, version?: string): Profile {
  return {
    address: a.address,
    user: a.user,
    identity: md5(a.address + "\n" + a.user),
    persistent,
    version,
  };
}
export function apiUrl(a: Login, method: string, params: Params = {}) {
  if (!methods.has(method) && method !== "stream" && method !== "getCoverArt") throw Error("unsupported");
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
  const query = new URLSearchParams({
    u: a.user,
    s: salt,
    t: md5(a.password + salt),
    v: "1.16.1",
    c: "LyraBay",
    f: "json",
  });
  for (const [key, value] of Object.entries(params)) if (fields.has(key)) query.set(key, String(value));
  return a.address + "/rest/" + method + ".view?" + query;
}
export function parseReply(result: unknown): Payload {
  const reply = (result as { "subsonic-response"?: Payload } | null)?.["subsonic-response"];
  if (!reply?.status) throw Error("reply");
  if (reply.status !== "ok") {
    const code = reply.error?.code || 0;
    throw Error(
      code >= 40 && code < 50
        ? "login"
        : code === 50
          ? "denied"
          : code === 70
            ? "missing"
            : code === 20 || code === 30
              ? "unsupported"
              : "server",
    );
  }
  return reply;
}
export async function readServer(account: Login, method: string, params: Params = {}) {
  const response = await fetch(apiUrl(account, method, params), {
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(22000),
  });
  if (!response.ok)
    throw Error(
      response.status === 401
        ? "login"
        : response.status === 403
          ? "denied"
          : response.status === 404
            ? "missing"
            : "connection",
    );
  return response;
}
// Deliberately exclude server-side file paths, URL fields and arbitrary metadata from playback history.
const songKeys = [
  "id",
  "title",
  "artist",
  "displayArtist",
  "artistId",
  "album",
  "albumId",
  "coverArt",
  "duration",
  "suffix",
  "samplingRate",
  "bitRate",
  "bitDepth",
  "track",
  "year",
  "starred",
] as const;
export function cleanSong(song: Song): Song {
  const clean: Record<string, string | number> = {};
  for (const k of songKeys) {
    const v = song[k];
    if (typeof v === "string" || typeof v === "number") clean[k] = v;
  }
  return clean as unknown as Song;
}
