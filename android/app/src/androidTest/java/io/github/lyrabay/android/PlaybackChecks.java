package io.github.lyrabay.android;

import android.app.*;
import android.content.Intent;
import android.os.*;
import android.view.ViewGroup;
import android.webkit.WebView;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import org.json.JSONArray;

/** Uses the local silent library via adb reverse. Packaged only in the test APK. */
public final class PlaybackChecks extends Instrumentation {
  private WebView page;

  @Override
  public void onCreate(Bundle args) {
    super.onCreate(args);
    start();
  }

  private String runScript(String code) throws Exception {
    CompletableFuture<String> reply = new CompletableFuture<>();
    runOnMainSync(() -> page.evaluateJavascript(code, reply::complete));
    return new JSONArray("[" + reply.get(10, TimeUnit.SECONDS) + "]").optString(0, "");
  }

  private String runPlayer() throws Exception {
    String script;
    try (InputStream source = getContext().getAssets().open("play.js");
        java.util.Scanner contents = new java.util.Scanner(source, StandardCharsets.UTF_8.name())) {
      script = contents.useDelimiter("\\A").next();
    }
    Intent intent =
        new Intent(getTargetContext(), MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    Activity current = startActivitySync(intent);
    runOnMainSync(
        () -> {
          ViewGroup root = current.findViewById(android.R.id.content);
          page = (WebView) root.getChildAt(0);
        });
    String last = "launch";
    boolean launched = false;
    for (int i = 0; i < 360; i++) {
      SystemClock.sleep(350);
      if (!launched) {
        if (!"true".equals(runScript("!!document.querySelector('form .primary')"))) continue;
        runScript(script);
        launched = true;
      }
      String stage = runScript("window.testStep || 'wait'");
      if (!last.equals(stage)) {
        Bundle progress = new Bundle();
        progress.putString("step", stage);
        sendStatus(1, progress);
      }
      last = stage;
      if (stage.startsWith("FAIL") || "PASS".equals(stage)) return stage;
    }
    return "FAIL timed out during " + last;
  }

  @Override
  public void onStart() {
    String status;
    try {
      status = runPlayer();
      if ("PASS".equals(status)) {
        android.graphics.Bitmap screen = getUiAutomation().takeScreenshot();
        if (screen != null) {
          try (OutputStream out = getTargetContext().openFileOutput("android.png", 0)) {
            screen.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out);
          }
          screen.recycle();
        }
      }
    } catch (Throwable e) {
      status = "FAIL " + e;
    }
    Bundle result = new Bundle();
    result.putString("playback", status);
    finish("PASS".equals(status) ? Activity.RESULT_OK : Activity.RESULT_CANCELED, result);
  }
}
