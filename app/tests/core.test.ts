import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { normalize, apiUrl, parseReply, publicProfile, cleanSong } from "../src/protocol";
import { lineAt, lineTime, mixTracks, time, type Song } from "../src/types";
import { Queue } from "../src/queue";

const songs: Song[] = ["A", "B", "C", "D"].map((id, i) => ({
  id,
  title: "song " + id,
  artist: i < 2 ? "same" : id,
}));
const login = {
  address: "https://music.example.org/host/rest/",
  user: " A+B ",
  password: "not a real password",
};
test("normalize subpaths without accepting credentials in an address", () => {
  assert.equal(normalize(login).address, "https://music.example.org/host");
  assert.equal(normalize({ ...login, address: "demo.invalid" }).address, "https://demo.invalid");
  for (const address of [
    "",
    "http://u:p@host/",
    "https://host/?token=foo",
    "javascript://host",
    "https://host:0",
    "ftp://host",
    "http://[",
    "http://a#anything",
  ]) {
    assert.throws(() => normalize({ ...login, address }));
  }
});
test("Subsonic digest uses new salt and preserves plus signs", () => {
  const account = normalize(login);
  const first = new URL(apiUrl(account, "search3", { query: "a+b 海岸", u: "untrusted" })),
    second = new URL(apiUrl(account, "ping"));
  const q = first.searchParams;
  assert.equal(q.get("u"), "A+B");
  assert.equal(q.get("query"), "a+b 海岸");
  assert.equal(first.pathname, "/host/rest/search3.view");
  assert.notEqual(q.get("s"), second.searchParams.get("s"));
  assert.equal(
    q.get("t"),
    createHash("md5")
      .update(account.password + q.get("s"))
      .digest("hex"),
  );
  assert(!q.has("p") && !JSON.stringify(publicProfile(account)).includes(account.password));
  assert.throws(() => apiUrl(account, "../other"));
  assert.throws(
    () => parseReply({ "subsonic-response": { status: "failed", error: { code: 40 } } }),
    /login/,
  );
  assert.throws(() => parseReply(null), /reply/);
});
test("a queue identifies repeated songs separately and drops unrelated server fields", () => {
  const q = new Queue();
  q.replace([songs[0], ...songs], 1);
  assert.notEqual(q.items[0].id, q.currentID);
  q.remove(q.items[0].id);
  assert.equal(q.song?.id, "A");
  q.remove(q.currentID!);
  assert.equal(q.song?.id, "B");
  assert.deepEqual(
    cleanSong({ ...songs[0], ...{ path: "/private/music", url: "http://example.org/" } }),
    songs[0],
  );
});
test("unshuffle preserves inserts and deletes, even after restoring a saved queue", () => {
  const q = new Queue();
  q.replace(songs, 1);
  const original = q.currentID;
  q.shuffle();
  assert.equal(q.index, 0);
  assert.equal(q.currentID, original);
  q.append([{ id: "F", title: "New" }], true);
  assert.equal(q.items[1].song.id, "F");
  q.remove(q.items.find((item) => item.song.id === "C")!.id);
  q.repeatMode = "all";
  const restored = new Queue();
  restored.restore(JSON.parse(JSON.stringify(q)));
  restored.shuffle();
  assert.deepEqual(
    restored.items.map((e) => e.song.id),
    ["A", "B", "F", "D"],
  );
  assert.equal(restored.currentID, original);
  assert.equal(restored.repeatMode, "all");
  restored.move(restored.items[0].id, 1);
  assert.equal(restored.index, 0);
  restored.keep();
  assert.equal(restored.items.length, 1);
});
test("repeat one applies only to natural completion", () => {
  const q = new Queue();
  q.replace(songs);
  q.repeatMode = "one";
  q.advance(1, true);
  assert.equal(q.index, 0);
  q.advance(1);
  assert.equal(q.index, 1);
  q.select(q.items.at(-1)!.id);
  assert(!q.advance(1));
  q.repeatMode = "all";
  assert(q.advance(1));
  assert.equal(q.index, 0);
  assert(q.advance(-1));
  assert.equal(q.index, 3);
});
test("lyrics offset and seek are inverses", () => {
  const lyric = {
    synced: true,
    offset: 230,
    line: [
      { start: 230, value: "first" },
      { start: 1230, value: "next" },
    ],
  };
  assert.equal(lineAt(lyric, 0.99), 0);
  assert.equal(lineAt(lyric, 1), 1);
  assert.equal(lineTime(lyric, 1), 1);
  assert.equal(lineAt({ ...lyric, synced: false }, 9), -1);
  assert.equal(time(3602), "1:00:02");
  assert.equal(time(Number.NaN), "0:00");
});
test("radio spaces artists and favors songs absent from recent history", () => {
  const output = mixTracks([...songs, songs[1]], [songs[2]], songs[0]);
  assert.deepEqual(
    output.map((x) => x.id),
    ["A", "D", "B", "C"],
  );
});
