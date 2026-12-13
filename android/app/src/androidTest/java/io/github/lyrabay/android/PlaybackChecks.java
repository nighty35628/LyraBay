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

  // The fixture's second sleeve has both pale sky and dark mountains.
  // Verify the actual surface, not just the DOM or a completed audio command.
  private boolean coverVisible(android.graphics.Bitmap frame) {
    int w = frame.getWidth(), h = frame.getHeight();
    int dark = 255, light = 0;
    for (int y = h * 20 / 100; y < h * 44 / 100; y += 6) {
      for (int x = w / 5; x < w * 4 / 5; x += 6) {
        int value = android.graphics.Color.green(frame.getPixel(x, y));
        dark = Math.min(dark, value);
        light = Math.max(light, value);
      }
    }
    return light - dark > 90;
  }

  private void verifyFrame() throws Exception {
    CompletableFuture<Void> rendered = new CompletableFuture<>();
    runOnMainSync(
        () ->
            page.postVisualStateCallback(
                1L,
                new WebView.VisualStateCallback() {
                  @Override
                  public void onComplete(long id) {
                    rendered.complete(null);
                  }
                }));
    rendered.get(20, TimeUnit.SECONDS);
    for (int attempt = 0; attempt < 12; attempt++) {
      SystemClock.sleep(600);
      android.graphics.Bitmap screen = getUiAutomation().takeScreenshot();
      if (screen == null) continue;
      try {
        if (!coverVisible(screen)) continue;
        try (OutputStream out = getTargetContext().openFileOutput("android.png", 0)) {
          screen.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out);
        }
        return;
      } finally {
        screen.recycle();
      }
    }
    throw new AssertionError("second album cover did not reach the display");
  }

  @Override
  public void onStart() {
    String status;
    try {
      status = runPlayer();
      if ("PASS".equals(status)) verifyFrame();
    } catch (Throwable e) {
      status = "FAIL " + e;
    }
    Bundle result = new Bundle();
    result.putString("playback", status);
    finish("PASS".equals(status) ? Activity.RESULT_OK : Activity.RESULT_CANCELED, result);
  }
}
