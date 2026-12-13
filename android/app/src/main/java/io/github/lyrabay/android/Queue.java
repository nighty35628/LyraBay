package io.github.lyrabay.android;

import java.util.*;
import org.json.*;

final class Queue {
  static final class Entry {
    final String id;
    final JSONObject song;

    Entry(JSONObject song) throws JSONException {
      this(UUID.randomUUID().toString(), song);
    }

    Entry(String id, JSONObject song) throws JSONException {
      this.id = id;
      this.song =
          new JSONObject(
              song,
              new String[] {
                "id",
                "title",
                "artist",
                "artistId",
                "album",
                "albumId",
                "displayArtist",
                "coverArt",
                "track",
                "duration",
                "suffix",
                "samplingRate",
                "bitRate",
                "bitDepth",
                "year",
                "starred"
              });
      if (this.song.getString("id").isEmpty()) throw new JSONException("Missing song id");
    }

    JSONObject json() throws JSONException {
      return new JSONObject().put("id", id).put("song", song);
    }
  }

  final ArrayList<Entry> items = new ArrayList<>();
  final ArrayList<JSONObject> recent = new ArrayList<>();
  private ArrayList<String> linear;
  private String current = "";
  private String repeat = "off";
  long revision = 0;

  int index(String id) {
    for (int i = 0; i < items.size(); i++) if (items.get(i).id.equals(id)) return i;
    return -1;
  }

  int position() {
    return index(current);
  }

  JSONObject song() {
    int i = position();
    return i < 0 ? null : items.get(i).song;
  }

  private ArrayList<Entry> parse(JSONArray songs) throws JSONException {
    ArrayList<Entry> result = new ArrayList<>();
    for (int i = 0; i < songs.length(); i++) result.add(new Entry(songs.getJSONObject(i)));
    return result;
  }

  void replace(JSONArray songs, int at, boolean shuffle) throws JSONException {
    ArrayList<Entry> tracks = parse(songs);
    if (at < 0 || at >= tracks.size()) return;
    items.clear();
    items.addAll(tracks);
    linear = null;
    if (shuffle) {
      saveOrder();
      Collections.shuffle(items);
      at = 0;
    }
    current = items.get(at).id;
    revision++;
  }

  void enqueue(JSONArray songs, boolean next) throws JSONException {
    if (items.isEmpty()) {
      replace(songs, 0, false);
      return;
    }
    ArrayList<Entry> tracks = parse(songs);
    items.addAll(next ? position() + 1 : items.size(), tracks);
    if (linear != null) {
      int at = next ? linear.indexOf(current) + 1 : linear.size();
      for (Entry item : tracks) linear.add(at++, item.id);
    }
    revision++;
  }

  boolean select(String id) {
    if (index(id) < 0) return false;
    current = id;
    return true;
  }

  boolean isCurrent(String id) {
    return current.equals(id);
  }

  boolean remove(String id) {
    int i = index(id);
    if (i < 0) return false;
    boolean move = current.equals(id);
    items.remove(i);
    if (linear != null) linear.remove(id);
    if (items.isEmpty()) {
      linear = null;
      current = "";
    } else if (move) current = items.get(Math.min(items.size() - 1, i)).id;
    revision++;
    return move;
  }

  void move(String id, int by) {
    int at = index(id), to = at + by;
    if (at < 0 || to < 0 || to >= items.size()) return;
    items.add(to, items.remove(at));
    revision++;
  }

  void keep() {
    items.removeIf(e -> !current.equals(e.id));
    linear = null;
    revision++;
  }

  private void saveOrder() {
    linear = new ArrayList<>();
    for (Entry e : items) linear.add(e.id);
  }

  void shuffle() {
    if (items.isEmpty()) return;
    if (linear == null) {
      saveOrder();
      Entry playing = items.remove(position());
      Collections.shuffle(items);
      items.add(0, playing);
    } else {
      HashMap<String, Entry> store = new HashMap<>();
      for (Entry x : items) store.put(x.id, x);
      items.clear();
      for (String id : linear) if (store.containsKey(id)) items.add(store.get(id));
      linear = null;
    }
    revision++;
  }

  void cycle() {
    repeat = repeat.equals("off") ? "all" : repeat.equals("all") ? "one" : "off";
  }

  boolean advance(int by, boolean automatic) {
    int at = position();
    if (at < 0) return false;
    if (automatic && repeat.equals("one")) return true;
    int to = at + by;
    if (to < 0 || to >= items.size()) {
      if (!repeat.equals("all")) return false;
      to = by > 0 ? 0 : items.size() - 1;
    }
    current = items.get(to).id;
    return true;
  }

  void record() {
    JSONObject track = song();
    if (track == null) return;
    recent.removeIf(item -> item.optString("id").equals(track.optString("id")));
    recent.add(0, track);
    while (recent.size() > 100) recent.remove(recent.size() - 1);
    revision++;
  }

  void clearHistory() {
    recent.clear();
    revision++;
  }

  JSONObject json(long since) throws JSONException {
    JSONObject out =
        new JSONObject()
            .put("currentID", current)
            .put("repeatMode", repeat)
            .put("shuffled", linear != null)
            .put("revision", revision);
    if (since != revision) {
      JSONArray entries = new JSONArray();
      for (Entry e : items) entries.put(e.json());
      out.put("items", entries).put("recent", new JSONArray(recent));
    }
    return out;
  }

  JSONObject storage() throws JSONException {
    return json(-1).put("original", linear == null ? null : new JSONArray(linear));
  }

  static Queue restore(JSONObject saved) throws JSONException {
    Queue q = new Queue();
    JSONArray arr = saved.getJSONArray("items");
    HashSet<String> ids = new HashSet<>();
    for (int i = 0; i < arr.length(); i++) {
      JSONObject obj = arr.getJSONObject(i);
      String id = obj.getString("id");
      if (!ids.add(id)) throw new JSONException("Duplicate entry id");
      q.items.add(new Entry(id, obj.getJSONObject("song")));
    }
    if (!q.items.isEmpty() && !q.select(saved.getString("currentID")))
      throw new JSONException("No current song");
    q.repeat = saved.optString("repeatMode", "off");
    JSONArray order = saved.optJSONArray("original");
    if (order != null && order.length() == arr.length()) {
      ArrayList<String> values = new ArrayList<>();
      for (int i = 0; i < order.length(); i++) values.add(order.getString(i));
      if (ids.equals(new HashSet<>(values))) q.linear = values;
    }
    JSONArray played = saved.optJSONArray("recent");
    if (played != null)
      for (int i = 0; i < Math.min(100, played.length()); i++)
        q.recent.add(played.getJSONObject(i));
    q.revision++;
    return q;
  }
}
