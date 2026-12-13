package io.github.lyrabay.android;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import org.json.*;

/** Runs without a device against the same Android JSON classes as the app. */
public final class AndroidChecks {
  static void expect(boolean value) {
    if (!value) throw new AssertionError();
  }

  static JSONObject song(String id) throws Exception {
    return new JSONObject().put("title", "Track " + id).put("id", id).put("path", "Private");
  }

  static void offline() throws Exception {
    Queue q = new Queue();
    JSONArray list = new JSONArray().put(song("a")).put(song("b")).put(song("a")).put(song("c"));
    q.replace(list, 1, false);
    expect(!q.storage().toString().contains("Private"));
    expect(!q.items.get(2).id.equals(q.items.get(0).id));
    String id = q.items.get(1).id;
    q.shuffle();
    expect(q.position() == 0 && q.isCurrent(id));
    q.enqueue(new JSONArray().put(song("insert")), true);
    expect(q.items.get(1).song.getString("id").equals("insert"));
    q.record();
    q.record();
    expect(q.recent.size() == 1);
    Queue restored = Queue.restore(new JSONObject(q.storage().toString()));
    restored.shuffle();
    expect(restored.position() == 1 && restored.isCurrent(id));
    expect(restored.items.get(2).song.getString("id").equals("insert"));
    restored.cycle();
    restored.cycle();
    expect(restored.advance(1, true) && restored.isCurrent(id));
    expect(restored.remove(id) && restored.song().getString("id").equals("insert"));
    restored.keep();
    expect(restored.items.size() == 1);
    expect(!restored.json(restored.revision).has("items"));
    System.out.println("PASS Android queue, reorder, duplicates, repeat, history and persistence");
  }

  static void live() throws Exception {
    BufferedReader input =
        new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8));
    JSONObject account =
        new JSONObject()
            .put("address", input.readLine())
            .put("user", input.readLine())
            .put("password", input.readLine());
    Navidrome client = new Navidrome(account);
    expect(!new JSONObject(client.profile()).has("password"));
    client.ping();
    JSONObject response =
        new JSONObject(
            client.request(
                "search3",
                new JSONObject()
                    .put("query", "")
                    .put("albumCount", 0)
                    .put("artistCount", 0)
                    .put("songCount", 500)));
    JSONArray songs =
        response
            .getJSONObject("subsonic-response")
            .getJSONObject("searchResult3")
            .getJSONArray("song");
    expect(songs.length() > 0);
    HashSet<String> types = new HashSet<>();
    for (int i = 0; i < songs.length(); i++) {
      JSONObject s = songs.getJSONObject(i);
      String suffix = s.getString("suffix");
      if (!types.add(suffix)) continue;
      String id = s.getString("id");
      expect(client.art(s.getString("coverArt"), 144).length > 20);
      String path = client.stream(id, false, 0);
      expect(!path.equals(client.stream(id, false, 0)));
      HttpURLConnection connection = (HttpURLConnection) new URL(path).openConnection();
      connection.setInstanceFollowRedirects(false);
      connection.setRequestProperty("Range", "bytes=0-4095");
      connection.setReadTimeout(18000);
      try (InputStream stream = connection.getInputStream()) {
        expect(stream.read(new byte[1024]) > 0);
      } finally {
        connection.disconnect();
      }
    }
    System.out.println(
        "PASS Android request signing, library, cover art and stream reads for "
            + types.size()
            + " formats");
  }

  public static void main(String[] args) {
    try {
      offline();
      if (args.length > 0 && "--live".equals(args[0])) live();
    } catch (Throwable t) {
      System.err.println("FAIL " + t.getClass().getSimpleName());
      for (StackTraceElement frame : t.getStackTrace())
        if (frame.getClassName().startsWith("io.github.lyrabay"))
          System.err.println(frame.getClassName() + " line " + frame.getLineNumber());
      System.exit(1);
    }
  }
}
