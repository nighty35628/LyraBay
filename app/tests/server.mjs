import { createServer } from "node:http";
import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { albums, tracks, people, lyrics, coverArt } from "./gallery.mjs";
const pictures = new Map();
const silence = () => {
  const n = 8000 * 216;
  const b = Buffer.alloc(44 + n * 2);
  b.write("RIFF");
  b.writeUInt32LE(b.length - 8, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(n * 2, 40);
  return b;
};
const wav = silence();
export async function fixture(port = 0, { testTone = false } = {}) {
  const audio = testTone ? Buffer.from(wav) : wav;
  if (testTone)
    for (let i = 0; i < (audio.length - 44) / 2; i++)
      audio.writeInt16LE(Math.round(14000 * Math.sin((2 * Math.PI * 440 * i) / 8000)), 44 + 2 * i);
  if (!pictures.size) {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
    try {
      const page = await browser.newPage();
      const titles = albums.map((a) => a.name),
        artists = albums.map((a) => a.artist);
      for (let index = 0; index < albums.length; index++)
        pictures.set(
          index,
          Buffer.from(await page.evaluate(coverArt, { index, titles, artists }), "base64"),
        );
    } finally {
      await browser.close();
    }
  }
  const lists = [
    { id: "a", name: "By the sea", entry: tracks.slice(0, 8), songCount: 8, coverArt: "3" },
    { id: "b", name: "Late nights", entry: tracks.slice(12, 25), songCount: 13, coverArt: "8" },
  ];
  const stars = { song: [tracks[5]], album: [albums[3]], artist: [people[0]] };
  const stats = { stream: 0, actions: [], authErrors: 0 };
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    const file = url.pathname.slice(1) || "index.html";
    const params = url.searchParams;
    const id = params.get("id");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Range");
    res.setHeader("Cache-Control", "no-store");
    if (req.method === "OPTIONS") return res.end();
    if (!file.startsWith("rest/")) {
      if (!/^[a-z0-9.-]+$/i.test(file) || file.startsWith(".")) {
        res.writeHead(404);
        return res.end();
      }
      const data = await readFile(resolve("out/web", file)).catch(() => null);
      if (!data) {
        res.writeHead(404);
        return res.end();
      }
      res.setHeader(
        "Content-Type",
        {
          js: "text/javascript",
          png: "image/png",
          css: "text/css",
          html: "text/html",
          woff2: "font/woff2",
          webmanifest: "application/manifest+json",
        }[file.split(".").pop()] || "text/plain",
      );
      return res.end(data);
    }
    const method = file.split("/").at(-1).replace(".view", "");
    const respond = (data) => {
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          "subsonic-response": { status: "ok", version: "1.16.1", serverVersion: "test", ...data },
        }),
      );
    };
    if (
      params.get("t") !==
        createHash("md5")
          .update("sample" + params.get("s"))
          .digest("hex") ||
      params.has("p")
    ) {
      stats.authErrors++;
      return respond({ status: "failed", error: { code: 40 } });
    }
    stats.actions.push(method);
    switch (method) {
      case "getCoverArt": {
        const n = (Number(id) - 1) % albums.length;
        if (!(n >= 0)) {
          res.writeHead(404);
          return res.end();
        }

        res.setHeader("Content-Type", "image/jpeg");
        return res.end(pictures.get(n));
      }
      case "getAlbumList2":
        return respond({
          albumList2: {
            album: params.get("type") === "newest" ? [...albums.slice(1), albums[0]] : albums,
          },
        });
      case "getAlbum":
        return respond({
          album: { ...albums.find((a) => a.id === id), song: tracks.filter((s) => s.albumId === id) },
        });
      case "getArtists":
        return respond({ artists: { index: [{ name: "A", artist: people }] } });
      case "getArtist":
        return respond({
          artist: { ...people.find((a) => a.id === id), album: albums.filter((a) => a.artistId === id) },
        });
      case "getRandomSongs":
        return respond({ randomSongs: { song: tracks.filter((_, i) => i % 6 === 0) } });
      case "getPlaylists":
        return respond({ playlists: { playlist: lists } });
      case "getPlaylist":
        return respond({ playlist: lists.find((a) => a.id === id) });
      case "createPlaylist": {
        const entry = tracks.filter((x) => x.id === params.get("songId"));
        const value = {
          id: String(lists.length),
          name: params.get("name"),
          entry,
          songCount: entry.length,
        };
        lists.push(value);
        return respond({ playlist: value });
      }
      case "updatePlaylist": {
        const list = lists.find((item) => item.id === params.get("playlistId"));
        if (list) {
          list.entry.push(tracks.find((x) => x.id === params.get("songIdToAdd")));
          list.songCount++;
        }
        return respond({});
      }
      case "star":
      case "unstar": {
        const k = id ? "song" : params.has("albumId") ? "album" : "artist";
        const value = { song: tracks, album: albums, artist: people }[k].find(
          (v) => v.id === (id || params.get(k + "Id")),
        );
        stars[k] = stars[k].filter((x) => x !== value);
        if (method === "star" && value) stars[k].push(value);
        return respond({});
      }
      case "getStarred2":
        return respond({ starred2: stars });
      case "getLyricsBySongId":
        return respond({
          lyricsList: {
            structuredLyrics: [
              {
                lang: "en",
                synced: true,
                line: lyrics.map((value, i) => ({ start: 10000 * i, value })),
              },
              {
                lang: "zho",
                synced: true,
                offset: 150,
                line: [
                  "沿河再转最后一个弯",
                  "慢车驶离车站",
                  "你画了一道银线",
                  "横过寂静的水面",
                  "我们把整座城折起",
                  "让阳光照进来",
                  "我听见潮水归来",
                  "当白昼渐渐褪去",
                  "我们停在余晖里",
                  "再多停留一会儿",
                  "在天空与海浪相接的地方",
                  "所有灯火都变成金色",
                  "相隔半个世界",
                  "我依然看得清你",
                  "穿过暮色走回家",
                  "又归于寂静",
                ].map((value, i) => ({ start: 10000 * i + 150, value })),
              },
            ],
          },
        });
      case "search3": {
        const q = (params.get("query") || "").trim().toLowerCase();
        const matches = (list) =>
          list.filter((x) => [x.name, x.artist, x.album, x.title].join(" ").toLowerCase().includes(q));
        return respond({
          searchResult3: { album: matches(albums), artist: matches(people), song: matches(tracks) },
        });
      }
      case "stream": {
        stats.stream++;
        res.setHeader("Content-Type", "audio/wav");
        res.setHeader("Accept-Ranges", "bytes");
        const range = req.headers.range?.match(/bytes=(\d+)-(\d*)/);
        let data = audio;
        if (range) {
          const start = +range[1],
            end = range[2] ? Math.min(wav.length - 1, +range[2]) : wav.length - 1;
          res.statusCode = 206;
          res.setHeader("Content-Range", "bytes " + start + "-" + end + "/" + wav.length);
          data = audio.subarray(start, end + 1);
        }
        res.setHeader("Content-Length", data.length);
        return res.end(data);
      }
      default:
        return respond({});
    }
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  return { url: "http://127.0.0.1:" + server.address().port, server, stats };
}
if (fileURLToPath(import.meta.url) === process.argv[1]) fixture(4173).then((x) => console.log(x.url));
