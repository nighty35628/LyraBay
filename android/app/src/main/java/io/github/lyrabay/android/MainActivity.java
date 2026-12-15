package io.github.lyrabay.android;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.*;
import android.graphics.Color;
import android.os.*;
import android.view.*;
import android.webkit.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;

public final class MainActivity extends Activity {
  private static final String ORIGIN = "https://appassets.androidplatform.net/";
  private static final String INDEX = ORIGIN + "index.html";
  private static final Set<String> FILES =
      new HashSet<>(
          Arrays.asList(
              "index.html",
              "app.js",
              "app.css",
              "logo.png",
              "icon-192.png",
              "icon-512.png",
              "manifest.webmanifest",
              "manrope.woff2",
              "licenses.txt"));
  private static final Set<String> SAFE_ERRORS =
      new HashSet<>(
          Arrays.asList(
              "login", "denied", "address", "reply", "missing", "keychain", "unsupported"));
  private final ExecutorService workers = Executors.newFixedThreadPool(6);
  private WebView page;
  private PlaybackService service;
  private boolean bound;
  private int generation;
  private Vault vault;
  private final ServiceConnection connection =
      new ServiceConnection() {
        public void onServiceConnected(ComponentName name, IBinder binder) {
          service = ((PlaybackService.LocalBinder) binder).get();
          if (page != null) page.loadUrl(INDEX);
        }

        public void onServiceDisconnected(ComponentName name) {
          service = null;
        }
      };

  @SuppressLint("SetJavaScriptEnabled")
  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    vault = new Vault(this);
    setVolumeControlStream(android.media.AudioManager.STREAM_MUSIC);
    page = new WebView(this);
    page.setBackgroundColor(Color.rgb(16, 16, 20));
    page.setOverScrollMode(View.OVER_SCROLL_NEVER);
    WebSettings settings = page.getSettings();
    settings.setJavaScriptEnabled(true);
    settings.setDomStorageEnabled(true);
    settings.setAllowFileAccess(false);
    settings.setAllowContentAccess(false);
    settings.setJavaScriptCanOpenWindowsAutomatically(false);
    settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
    WebView.setWebContentsDebuggingEnabled(false);
    page.setWebViewClient(
        new WebViewClient() {
          @Override
          public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !INDEX.equals(request.getUrl().toString());
          }

          @Override
          public WebResourceResponse shouldInterceptRequest(
              WebView view, WebResourceRequest request) {
            String uri = request.getUrl().toString();
            if ("GET".equals(request.getMethod()) && uri.startsWith(ORIGIN)) {
              String key = uri.substring(ORIGIN.length());
              if (FILES.contains(key)) {
                String type =
                    key.endsWith(".js")
                        ? "application/javascript"
                        : key.endsWith(".css")
                            ? "text/css"
                            : key.endsWith(".png")
                                ? "image/png"
                                : key.endsWith(".woff2")
                                    ? "font/woff2"
                                    : key.endsWith(".webmanifest")
                                        ? "application/manifest+json"
                                        : key.endsWith(".txt") ? "text/plain" : "text/html";
                try {
                  return new WebResourceResponse(
                      type, type.startsWith("text") ? "UTF-8" : null, getAssets().open(key));
                } catch (IOException ignored) {
                }
              }
            }
            return new WebResourceResponse(
                "text/plain",
                "UTF-8",
                403,
                "Forbidden",
                Collections.emptyMap(),
                new ByteArrayInputStream(new byte[0]));
          }

          @Override
          public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            if (view == page) {
              page = null;
              view.destroy();
              recreate();
            }
            return true;
          }
        });
    page.addJavascriptInterface(new Messages(), "LyraAndroid");
    setContentView(page);
    if (Build.VERSION.SDK_INT >= 30) {
      getWindow().setDecorFitsSystemWindows(false);
      page.setOnApplyWindowInsetsListener(
          (v, insets) -> {
            android.graphics.Insets edges =
                insets.getInsets(
                    WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout()
                        | WindowInsets.Type.ime());
            ViewGroup.MarginLayoutParams lp = (ViewGroup.MarginLayoutParams) v.getLayoutParams();
            if (lp.leftMargin != edges.left
                || lp.topMargin != edges.top
                || lp.rightMargin != edges.right
                || lp.bottomMargin != edges.bottom) {
              lp.setMargins(edges.left, edges.top, edges.right, edges.bottom);
              v.setLayoutParams(lp);
            }
            return WindowInsets.CONSUMED;
          });
      page.requestApplyInsets();
    }
    if (Build.VERSION.SDK_INT >= 33)
      getOnBackInvokedDispatcher()
          .registerOnBackInvokedCallback(
              android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
    bound =
        bindService(new Intent(this, PlaybackService.class), connection, Context.BIND_AUTO_CREATE);
  }

  private void back() {
    if (page == null || !INDEX.equals(page.getUrl())) {
      moveTaskToBack(true);
      return;
    }
    page.evaluateJavascript(
        "typeof window.lyraAction==='function' && (window.lyraAction('escape'),true)",
        result -> {
          if (!"true".equals(result)) moveTaskToBack(true);
        });
  }

  @Override
  public void onBackPressed() {
    back();
  }

  @Override
  protected void onStop() {
    if (service != null) service.save();
    super.onStop();
  }

  @Override
  protected void onDestroy() {
    generation++;
    if (bound) unbindService(connection);
    workers.shutdownNow();
    if (page != null) {
      page.removeJavascriptInterface("LyraAndroid");
      page.destroy();
      page = null;
    }
    super.onDestroy();
  }

  public final class Messages {
    @JavascriptInterface
    public void send(String message) {
      try {
        JSONObject args = new JSONObject(message);
        int id = args.getInt("requestID");
        runOnUiThread(() -> receive(id, args));
      } catch (JSONException ignored) {
      }
    }
  }

  private void reply(int id, String value, String error) {
    if (page == null || !INDEX.equals(page.getUrl())) return;
    String safe =
        error == null
            ? "null"
            : JSONObject.quote(SAFE_ERRORS.contains(error) ? error : "connection");
    page.evaluateJavascript(
        "window.lyraReply?.(" + id + "," + JSONObject.quote(value) + "," + safe + ")", null);
  }

  private void receive(int id, JSONObject data) {
    if (service == null || page == null || !INDEX.equals(page.getUrl())) {
      reply(id, "null", "connection");
      return;
    }
    String action = data.optString("action");
    try {
      if ("spectrum".equals(action)) {
        reply(id, service.spectrum(), null);
        return;
      }
      if ("player".equals(action) || "command".equals(action)) {
        if ("command".equals(action)) service.act(data);
        reply(id, service.snapshot(data.optLong("revision", -1)), null);
        return;
      }
      if ("background".equals(action)) {
        reply(id, "null", null);
        moveTaskToBack(true);
        return;
      }
      if ("logout".equals(action) || "login".equals(action)) generation++;
      final int token = generation;
      final Navidrome active = service.client;
      if ("session".equals(action) && active != null) {
        reply(id, active.profile(), null);
        return;
      }
      workers.execute(
          () -> {
            try {
              String answer;
              Navidrome client = active;
              switch (action) {
                case "session":
                  try {
                    client = vault.load();
                  } catch (Exception e) {
                    throw new IOException("keychain");
                  }
                  answer = client == null ? "null" : client.profile();
                  break;
                case "login":
                  client = new Navidrome(data);
                  client.ping();
                  try {
                    vault.save(client);
                  } catch (Exception e) {
                    throw new IOException("keychain");
                  }
                  answer = client.profile();
                  break;
                case "logout":
                  vault.clear();
                  client = null;
                  answer = "null";
                  break;
                case "request":
                  if (client == null) throw new IOException("login");
                  answer = client.request(data.getString("method"), data.optJSONObject("params"));
                  break;
                case "art":
                  if (client == null) throw new IOException("login");
                  answer =
                      "\""
                          + android.util.Base64.encodeToString(
                              client.art(data.getString("id"), data.optInt("size", 384)),
                              android.util.Base64.NO_WRAP)
                          + "\"";
                  break;
                default:
                  throw new IOException("unsupported");
              }
              final Navidrome result = client;
              runOnUiThread(
                  () -> {
                    if (service == null || generation != token) {
                      reply(id, "null", "denied");
                      return;
                    }
                    if ("logout".equals(action)) service.disconnect(true);
                    else if (("session".equals(action) || "login".equals(action)) && result != null)
                      service.connect(result);
                    reply(id, answer, null);
                  });
            } catch (Exception e) {
              final String reason = e.getMessage() == null ? "connection" : e.getMessage();
              runOnUiThread(() -> reply(id, "null", reason));
            }
          });
    } catch (Exception e) {
      reply(id, "null", "reply");
    }
  }
}
