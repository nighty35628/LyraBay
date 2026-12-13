package io.github.lyrabay.android;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;
import org.json.*;

final class Navidrome {
  private static final Set<String> METHODS =
      new HashSet<>(
          Arrays.asList(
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
              "scrobble"));
  private static final Set<String> PARAMS =
      new HashSet<>(
          Arrays.asList(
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
              "timeOffset"));
  private static final SecureRandom entropy = new SecureRandom();
  final String address, user, identity;
  private final String password;
  String version = "";

  Navidrome(JSONObject login) throws Exception {
    address = login.getString("address");
    user = login.getString("user").trim();
    password = login.getString("password");
    URI u = new URI(address);
    if (!("https".equals(u.getScheme()) || "http".equals(u.getScheme()))
        || u.getHost() == null
        || u.getUserInfo() != null
        || u.getFragment() != null
        || u.getQuery() != null
        || u.getPort() > 65535
        || u.getPort() == 0) throw new IOException("address");
    if (password.isEmpty() || user.isEmpty()) throw new IOException("login");
    identity = hash("SHA-256", address + "\n" + user);
  }

  private static String hex(byte[] input) {
    StringBuilder result = new StringBuilder(input.length * 2);
    for (byte b : input) result.append(Integer.toHexString((b & 255) | 256).substring(1));
    return result.toString();
  }

  private static String hash(String algorithm, String message) throws Exception {
    return hex(
        MessageDigest.getInstance(algorithm).digest(message.getBytes(StandardCharsets.UTF_8)));
  }

  private static String escape(String s) throws Exception {
    return URLEncoder.encode(s, "UTF-8");
  }

  private URL endpoint(String method, JSONObject args) throws Exception {
    byte[] salt = new byte[16];
    entropy.nextBytes(salt);
    String s = hex(salt);
    StringBuilder builder =
        new StringBuilder(address)
            .append("/rest/")
            .append(method)
            .append(".view?v=1.16.1&c=LyraBay&f=json&u=")
            .append(escape(user))
            .append("&s=")
            .append(s)
            .append("&t=")
            .append(hash("MD5", password + s));
    if (args != null)
      for (Iterator<String> it = args.keys(); it.hasNext(); ) {
        String k = it.next();
        if (PARAMS.contains(k))
          builder.append("&").append(k).append("=").append(escape(args.getString(k)));
      }
    return new URL(builder.toString());
  }

  private byte[] data(String method, JSONObject args, int limit) throws Exception {
    HttpURLConnection c = (HttpURLConnection) endpoint(method, args).openConnection();
    c.setConnectTimeout(15000);
    c.setReadTimeout(22000);
    c.setUseCaches(false);
    c.setInstanceFollowRedirects(false);
    try {
      int status = c.getResponseCode();
      if (status == 401) throw new IOException("login");
      if (status == 403) throw new IOException("denied");
      if (status == 404) throw new IOException("missing");
      if (status != 200 || c.getContentLengthLong() > limit) throw new IOException("reply");
      try (InputStream stream = c.getInputStream();
          ByteArrayOutputStream output = new ByteArrayOutputStream()) {
        byte[] buf = new byte[16384];
        int len;
        while ((len = stream.read(buf)) != -1) {
          if (output.size() + len > limit) throw new IOException("reply");
          output.write(buf, 0, len);
        }
        return output.toByteArray();
      }
    } finally {
      c.disconnect();
    }
  }

  String request(String method, JSONObject parameters) throws Exception {
    if (!METHODS.contains(method)) throw new IOException("denied");
    return new String(data(method, parameters, 32 * 1024 * 1024), StandardCharsets.UTF_8);
  }

  void ping() throws Exception {
    JSONObject payload = new JSONObject(request("ping", null)).getJSONObject("subsonic-response");
    if (!"ok".equals(payload.optString("status"))) throw new IOException("login");
    version = payload.optString("serverVersion", payload.optString("version"));
  }

  byte[] art(String id, int size) throws Exception {
    return data(
        "getCoverArt",
        new JSONObject().put("id", id).put("size", Math.max(32, Math.min(size, 1200))),
        12 * 1024 * 1024);
  }

  String stream(String id, boolean transcode, int offset) throws Exception {
    JSONObject p = new JSONObject().put("id", id).put("format", transcode ? "mp3" : "raw");
    if (transcode && offset > 0) p.put("timeOffset", offset);
    return endpoint("stream", p).toString();
  }

  String profile() throws JSONException {
    return new JSONObject()
        .put("address", address)
        .put("user", user)
        .put("identity", identity)
        .put("persistent", true)
        .put("version", version)
        .toString();
  }

  byte[] privateData() throws JSONException {
    return new JSONObject()
        .put("address", address)
        .put("user", user)
        .put("password", password)
        .toString()
        .getBytes(StandardCharsets.UTF_8);
  }
}
