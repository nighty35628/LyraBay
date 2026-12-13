import type { Entry, Loop, Song } from "./types";
import { cleanSong } from "./protocol";

const make = (song: Song): Entry => ({
  id: Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(16).padStart(8, "0")).join(
    "",
  ),
  song: cleanSong(song),
});
function mix<T>(items: T[]) {
  for (let n = items.length - 1; n > 0; n--) {
    const i = Math.floor(Math.random() * (n + 1));
    [items[i], items[n]] = [items[n], items[i]];
  }
  return items;
}

export class Queue {
  items: Entry[] = [];
  currentID: string | null = null;
  original: string[] | null = null;
  repeatMode: Loop = "off";
  get index() {
    return this.items.findIndex((x) => x.id === this.currentID);
  }
  get song() {
    return this.items[this.index]?.song;
  }
  get shuffled() {
    return this.original !== null;
  }
  replace(songs: Song[], at = 0, shuffle = false) {
    if (!songs[at]) return false;
    this.items = songs.map(make);
    this.original = shuffle ? this.items.map((e) => e.id) : null;
    if (shuffle) mix(this.items);
    this.currentID = this.items[shuffle ? 0 : at].id;
    return true;
  }
  append(songs: Song[], next = false) {
    if (!this.currentID) return this.replace(songs);
    const newItems = songs.map(make);
    this.items = this.items.slice();
    this.items.splice(next ? this.index + 1 : this.items.length, 0, ...newItems);
    if (this.original)
      this.original.splice(
        next ? this.original.indexOf(this.currentID) + 1 : this.original.length,
        0,
        ...newItems.map((e) => e.id),
      );
    return false;
  }
  select(id: string) {
    if (!this.items.some((e) => e.id === id)) return false;
    this.currentID = id;
    return true;
  }
  shuffle() {
    if (!this.currentID) return;
    if (this.original) {
      const store = new Map(this.items.map((e) => [e.id, e]));
      this.items = this.original.map((id) => store.get(id)!).filter(Boolean);
      this.original = null;
    } else {
      this.original = this.items.map((e) => e.id);
      this.items = [this.items[this.index], ...mix(this.items.filter((e) => e.id !== this.currentID))];
    }
  }
  remove(id: string) {
    const i = this.items.findIndex((x) => x.id === id);
    if (i < 0) return false;
    this.items = this.items.filter((e) => e.id !== id);
    this.original = this.items.length && this.original ? this.original.filter((key) => key !== id) : null;
    if (this.currentID !== id) return false;
    this.currentID = this.items[Math.min(this.items.length - 1, i)]?.id || null;
    return true;
  }
  move(id: string, distance: number) {
    const i = this.items.findIndex((e) => e.id === id);
    if (i < 0 || !this.items[i + distance]) return;
    this.items = this.items.slice();
    this.items.splice(i + distance, 0, ...this.items.splice(i, 1));
  }
  keep() {
    this.items = this.items.filter((e) => e.id === this.currentID);
    this.original = null;
  }
  advance(direction: 1 | -1, automatic = false) {
    if (!this.currentID) return false;
    if (automatic && this.repeatMode === "one") return true;
    let next = this.index + direction;
    if (!this.items[next]) {
      if (this.repeatMode !== "all") return false;
      next = direction > 0 ? 0 : this.items.length - 1;
    }
    this.currentID = this.items[next].id;
    return true;
  }
  restore(data: Partial<Queue>) {
    const items = data.items;
    if (
      !Array.isArray(items) ||
      !items.length ||
      !items.every((e) => typeof e?.id === "string" && e.song?.id && e.song.title)
    )
      return;
    const ids = new Set(items.map((e) => e.id));
    if (ids.size !== items.length || !data.currentID || !ids.has(data.currentID)) return;
    this.items = items;
    this.currentID = data.currentID;
    if (data.repeatMode && ["one", "all", "off"].includes(data.repeatMode))
      this.repeatMode = data.repeatMode;
    if (
      data.original?.length === items.length &&
      data.original.every((id) => ids.has(id)) &&
      new Set(data.original).size === ids.size
    )
      this.original = data.original;
  }
}
