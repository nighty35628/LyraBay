package io.github.lyrabay.android;

import android.os.SystemClock;
import android.util.Base64;
import androidx.media3.common.C;
import androidx.media3.exoplayer.audio.TeeAudioProcessor;
import java.nio.ByteBuffer;
import org.json.*;

// The tee passes a read-only view of decoded audio. Never open a microphone or a second stream.
final class SpectrumSink implements TeeAudioProcessor.AudioBufferSink {
  private final byte[] pcm = new byte[2048];
  private int next, filled, rate, stride;
  private long updated;
  private volatile long requested;

  @Override
  public synchronized void flush(int sampleRateHz, int channels, int encoding) {
    rate = sampleRateHz;
    stride = encoding == C.ENCODING_PCM_16BIT ? channels * 2 : 0;
    filled = next = 0;
    updated = 0;
  }

  @Override
  public void handleBuffer(ByteBuffer data) {
    long now = SystemClock.elapsedRealtime();
    if (now - requested > 750) return;
    synchronized (this) {
      if (stride <= 0) return;
      int first = data.position() + Math.max(0, data.remaining() / stride - 1024) * stride;
      for (int i = first; i + stride <= data.limit(); i += stride) {
        pcm[next++] = data.get(i);
        pcm[next++] = data.get(i + 1);
        if (next == pcm.length) next = 0;
        filled = Math.min(pcm.length, filled + 2);
      }
      updated = now;
    }
  }

  String read() throws JSONException {
    requested = SystemClock.elapsedRealtime();
    byte[] copy = new byte[pcm.length];
    int hz;
    synchronized (this) {
      if (filled < pcm.length || requested - updated > 700) return "null";
      System.arraycopy(pcm, next, copy, 0, pcm.length - next);
      System.arraycopy(pcm, 0, copy, pcm.length - next, next);
      hz = rate;
    }
    return new JSONObject()
        .put("rate", hz)
        .put("pcm", Base64.encodeToString(copy, Base64.NO_WRAP))
        .toString();
  }
}
