package io.github.lyrabay.android;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.media.*;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.*;
import androidx.media3.common.C;
import androidx.media3.common.MediaItem;
import androidx.media3.common.PlaybackException;
import androidx.media3.common.Player;
import androidx.media3.common.audio.AudioProcessor;
import androidx.media3.exoplayer.DefaultRenderersFactory;
import androidx.media3.exoplayer.ExoPlayer;
import androidx.media3.exoplayer.audio.AudioSink;
import androidx.media3.exoplayer.audio.DefaultAudioSink;
import androidx.media3.exoplayer.audio.TeeAudioProcessor;
import java.util.concurrent.*;
import org.json.*;

/**
 * The service owns the queue and audio clock. No WebView timers are needed while the screen is
 * locked.
 */
public final class PlaybackService extends Service {
  private static final String CHANNEL = "lyrabay.music";
  private static final int NOTIFICATION = 42;
  private static final long ACTIONS =
      PlaybackState.ACTION_PLAY
          | PlaybackState.ACTION_PAUSE
          | PlaybackState.ACTION_PLAY_PAUSE
          | PlaybackState.ACTION_SKIP_TO_NEXT
          | PlaybackState.ACTION_SKIP_TO_PREVIOUS
          | PlaybackState.ACTION_SEEK_TO
          | PlaybackState.ACTION_STOP;
  private final Handler main = new Handler(Looper.getMainLooper());
  private final ExecutorService io = Executors.newFixedThreadPool(2);
  private final AudioAttributes attributes =
      new AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_MEDIA)
          .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
          .build();
  private MediaSession session;
  private NotificationManager manager;
  private AudioManager audio;
  private AudioFocusRequest focus;
  private boolean focused, resumeOnGain, foreground;
  private Queue queue = new Queue();
  Navidrome client;
  private SharedPreferences store;
  private ExoPlayer player;
  private SpectrumSink spectrum;
  private boolean fade;
  private long sleep;
  private String sleepEntry;
  private android.animation.ValueAnimator ramp;
  private final Runnable alarm =
      () -> {
        if (sleep > 0) {
          setSleep(0);
          pause(false);
        }
      };

  String spectrum() throws JSONException {
    return spectrum == null ? "null" : spectrum.read();
  }

  private void setSleep(long value) {
    main.removeCallbacks(alarm);
    sleep = value;
    sleepEntry = value == -1 && queue.position() >= 0 ? queue.items.get(queue.position()).id : null;
    if (value > 0) main.postDelayed(alarm, Math.max(0, value - System.currentTimeMillis()));
  }

  private void cancelRamp() {
    if (ramp != null) {
      ramp.removeAllListeners();
      ramp.cancel();
      ramp = null;
    }
  }

  private void fadeTo(float target, Runnable finish) {
    cancelRamp();
    final ExoPlayer p = player;
    if (p == null) return;
    ramp = android.animation.ValueAnimator.ofFloat(p.getVolume(), target);
    ramp.setDuration(260);
    ramp.addUpdateListener(
        a -> {
          if (player == p) p.setVolume((float) a.getAnimatedValue());
        });
    ramp.addListener(
        new android.animation.AnimatorListenerAdapter() {
          @Override
          public void onAnimationEnd(android.animation.Animator animation) {
            if (player == p) finish.run();
          }
        });
    ramp.start();
  }

  private Bitmap artwork;
  private String phase = "idle";
  private double elapsed, duration, offset, listened, last, volume = .7, previous = .7, pending;
  private long savedAt, startedAt;
  private boolean prepared, autoplay, transcoding, started, submitted, report, prefer;
  private final Runnable idle =
      () -> {
        if (!active()) {
          stopControls();
          stopSelf();
        }
      };
  private final BroadcastReceiver unplugged =
      new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent intent) {
          if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) pause(false);
        }
      };
  private final Runnable tick =
      new Runnable() {
        public void run() {
          if (player == null || !active()) return;
          if (sleep > 0 && System.currentTimeMillis() >= sleep) {
            alarm.run();
            return;
          }
          if (!prepared) {
            if (SystemClock.elapsedRealtime() - startedAt > 30000) {
              failure();
              return;
            }
          } else {
            try {
              double now = offset + player.getCurrentPosition() / 1000.;
              double delta = now - last;
              if (player.isPlaying() && delta > 0 && delta < 1.5) {
                listened += delta;
                if (!submitted && duration > 0 && listened >= Math.min(240, duration / 2.)) {
                  submitted = true;
                  scrobble(true);
                }
              }
              elapsed = now;
              last = now;
              if (SystemClock.elapsedRealtime() - savedAt > 12000) save();
            } catch (IllegalStateException ignored) {
            }
          }
          main.postDelayed(this, 300);
        }
      };

  final class LocalBinder extends Binder {
    PlaybackService get() {
      return PlaybackService.this;
    }
  }

  @Override
  public IBinder onBind(Intent intent) {
    return new LocalBinder();
  }

  @Override
  public void onCreate() {
    super.onCreate();
    manager = getSystemService(NotificationManager.class);
    NotificationChannel channel =
        new NotificationChannel(CHANNEL, "LyraBay", NotificationManager.IMPORTANCE_LOW);
    channel.setSound(null, null);
    channel.setShowBadge(false);
    manager.createNotificationChannel(channel);
    audio = getSystemService(AudioManager.class);
    focus =
        new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
            .setAudioAttributes(attributes)
            .setWillPauseWhenDucked(true)
            .setOnAudioFocusChangeListener(
                change -> {
                  if (change == AudioManager.AUDIOFOCUS_GAIN) {
                    focused = true;
                    if (resumeOnGain) {
                      resumeOnGain = false;
                      resume();
                    }
                  } else if (change == AudioManager.AUDIOFOCUS_LOSS) {
                    focused = false;
                    pause(false);
                  } else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT
                      || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
                    if (active()) pause(true);
                  }
                },
                main)
            .build();
    session = new MediaSession(this, "LyraBay");
    session.setCallback(
        new MediaSession.Callback() {
          @Override
          public void onPlay() {
            resume();
          }

          @Override
          public void onPause() {
            pause(false);
          }

          @Override
          public void onStop() {
            pause(false);
            stopControls();
            stopSelf();
          }

          @Override
          public void onSkipToNext() {
            next(false);
          }

          @Override
          public void onSkipToPrevious() {
            previousSong();
          }

          @Override
          public void onSeekTo(long position) {
            seek(position / 1000.);
          }
        },
        main);
    session.setSessionActivity(openApp());
    IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
    if (Build.VERSION.SDK_INT >= 33)
      registerReceiver(unplugged, filter, Context.RECEIVER_NOT_EXPORTED);
    else registerReceiver(unplugged, filter);
  }

  @Override
  public int onStartCommand(Intent intent, int flags, int startId) {
    String action = intent == null ? null : intent.getAction();
    if ("previous".equals(action)) previousSong();
    else if ("next".equals(action)) next(false);
    else if ("play".equals(action)) resume();
    else if ("pause".equals(action)) pause(false);
    else if ("stop".equals(action)) {
      pause(false);
      stopControls();
      stopSelf();
    }
    return START_NOT_STICKY;
  }

  @Override
  public void onDestroy() {
    save();
    release();
    stopControls();
    abandon();
    session.release();
    unregisterReceiver(unplugged);
    io.shutdownNow();
    main.removeCallbacksAndMessages(null);
    super.onDestroy();
  }

  private String name(JSONObject song) {
    return song.optString("title", "LyraBay");
  }

  private String artist(JSONObject song) {
    return song.optString("displayArtist", song.optString("artist", ""));
  }

  private boolean active() {
    return "playing".equals(phase) || "loading".equals(phase);
  }

  void connect(Navidrome server) {
    disconnect(false);
    client = server;
    store = getSharedPreferences("player-" + server.identity, MODE_PRIVATE);
    try {
      String saved = store.getString("state", null);
      if (saved == null) return;
      JSONObject state = new JSONObject(saved);
      queue = Queue.restore(state);
      volume = Math.max(0, Math.min(1, state.optDouble("volume", .7)));
      report = state.optBoolean("reportPlays", false);
      fade = state.optBoolean("fade", false);
      prefer = state.optBoolean("preferMP3", false);
      if (queue.song() != null) {
        phase = "paused";
        duration = queue.song().optDouble("duration", 0);
        elapsed = Math.max(0, state.optDouble("elapsed", 0));
        if (elapsed >= duration - .5) elapsed = 0;
      }
    } catch (JSONException ignored) {
      queue = new Queue();
    }
  }

  void disconnect(boolean forget) {
    setSleep(0);
    release();
    stopControls();
    abandon();
    if (store != null) {
      if (forget) store.edit().clear().apply();
      else save();
    }
    client = null;
    store = null;
    queue = new Queue();
    artwork = null;
    duration = elapsed = offset = 0;
    started = submitted = report = prefer = transcoding = resumeOnGain = false;
    fade = false;
    phase = "idle";
    if (forget) stopSelf();
  }

  private JSONObject state(JSONObject result) throws JSONException {
    return result
        .put("phase", phase)
        .put("volume", volume)
        .put("elapsed", elapsed)
        .put("duration", duration)
        .put("transcoding", transcoding)
        .put("fade", fade)
        .put("preferMP3", prefer)
        .put("reportPlays", report);
  }

  String snapshot(long revision) throws JSONException {
    return state(queue.json(revision)).put("sleep", sleep).toString();
  }

  void save() {
    if (store == null) return;
    try {
      savedAt = SystemClock.elapsedRealtime();
      store.edit().putString("state", state(queue.storage()).toString()).apply();
    } catch (JSONException ignored) {
    }
  }

  void act(JSONObject data) throws Exception {
    if (client == null) return;
    String id = data.optString("id");
    boolean on = data.optBoolean("on"), wasActive = active();
    switch (data.optString("kind")) {
      case "sleep":
        setSleep(data.optLong("value", 0));
        break;
      case "fade":
        fade = on;
        break;
      case "play":
        queue.replace(
            data.getJSONArray("songs"), data.optInt("index", 0), data.optBoolean("shuffle"));
        open(0, true, false, false);
        break;
      case "enqueue":
        boolean empty = queue.song() == null;
        queue.enqueue(data.getJSONArray("songs"), data.optBoolean("next"));
        if (empty) open(0, false, false, false);
        break;
      case "pause":
        smoothPause();
        break;
      case "resume":
        resume();
        break;
      case "toggle":
        if (wasActive) smoothPause();
        else resume();
        break;
      case "previous":
        previousSong();
        break;
      case "next":
        next(false);
        break;
      case "seek":
        seek(data.getDouble("value"));
        break;
      case "volume":
        level(Math.max(0, Math.min(1, data.getDouble("value"))));
        break;
      case "mute":
        if (volume > 0) {
          previous = volume;
          level(0);
        } else level(previous);
        break;
      case "reportPlays":
        report = on;
        break;
      case "preferMP3":
        prefer = on;
        break;
      case "select":
        if (queue.isCurrent(id)) {
          if (wasActive) pause(false);
          else resume();
        } else if (queue.select(id)) open(0, true, false, false);
        break;
      case "remove":
        if (queue.remove(id)) open(0, wasActive, false, false);
        break;
      case "shuffle":
        queue.shuffle();
        break;
      case "repeat":
        queue.cycle();
        break;
      case "clear":
        queue.keep();
        break;
      case "clearHistory":
        queue.clearHistory();
        break;
      case "move":
        queue.move(id, data.optInt("by"));
        break;
      default:
        return;
    }
    save();
  }

  private void release() {
    main.removeCallbacks(tick);
    cancelRamp();
    spectrum = null;
    prepared = false;
    autoplay = false;
    pending = 0;
    if (player != null) {
      ExoPlayer old = player;
      player = null;
      old.release();
    }
  }

  private boolean activate() {
    main.removeCallbacks(idle);
    try {
      if (!foreground) {
        startForegroundService(new Intent(this, PlaybackService.class));
        startForeground(NOTIFICATION, notification());
        foreground = true;
      }
      if (!focused)
        focused = audio.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
      if (!focused) throw new IllegalStateException("focus");
      session.setActive(true);
      return true;
    } catch (RuntimeException unavailable) {
      phase = "failed";
      stopControls();
      stopSelf();
      return false;
    }
  }

  private void abandon() {
    if (focused) audio.abandonAudioFocusRequest(focus);
    focused = false;
  }

  private void level(double n) {
    volume = n;
    if (player != null) {
      cancelRamp();
      if (!active()) player.pause();
      player.setVolume((float) n);
    }
  }

  private void open(double at, boolean play, boolean retry, boolean same) {
    release();
    JSONObject song = queue.song();
    if (sleepEntry != null && !queue.isCurrent(sleepEntry)) setSleep(0);
    if (song == null || client == null) {
      phase = "idle";
      elapsed = duration = 0;
      stopControls();
      abandon();
      stopSelf();
      return;
    }
    if (!same) {
      started = false;
      listened = 0;
      submitted = false;
      artwork = null;
    }
    elapsed = at;
    last = at;
    duration = song.optDouble("duration", 0);
    transcoding = prefer || retry;
    boolean byServer = transcoding && !"mp3".equalsIgnoreCase(song.optString("suffix"));
    offset = byServer ? Math.floor(at) : 0;
    pending = at - offset;
    phase = play ? "loading" : "paused";
    if (!play) {
      if (session.isActive()) broadcast();
      save();
      return;
    }
    if (!activate()) return;
    autoplay = true;
    try {
      SpectrumSink samples = new SpectrumSink();
      spectrum = samples;
      DefaultRenderersFactory factory =
          new DefaultRenderersFactory(this) {
            @Override
            protected AudioSink buildAudioSink(
                Context context, boolean floatOutput, boolean playbackParameters) {
              return new DefaultAudioSink.Builder(context)
                  .setAudioProcessors(new AudioProcessor[] {new TeeAudioProcessor(samples)})
                  .build();
            }
          };
      final ExoPlayer media =
          new ExoPlayer.Builder(this, factory).setWakeMode(C.WAKE_MODE_LOCAL).build();
      player = media;
      level(volume);
      media.addListener(
          new Player.Listener() {
            @Override
            public void onPlaybackStateChanged(int state) {
              if (player != media) return;
              if (state == Player.STATE_READY && !prepared) {
                prepared = true;
                if (media.getDuration() > 0 && !transcoding) duration = media.getDuration() / 1000.;
                if (pending > 0) {
                  media.seekTo(Math.round(pending * 1000));
                  pending = 0;
                }
                if (autoplay) startAudio();
              } else if (state == Player.STATE_ENDED && autoplay) {
                if (duration > 0 && offset + media.getCurrentPosition() / 1000. + 5 < duration)
                  failure();
                else next(true);
              }
            }

            @Override
            public void onPlayerError(PlaybackException error) {
              if (player == media) failure();
            }
          });
      media.setMediaItem(
          MediaItem.fromUri(client.stream(song.getString("id"), transcoding, (int) offset)));
      startedAt = SystemClock.elapsedRealtime();
      media.prepare();
      broadcast();
      main.post(tick);
      String cover = song.optString("coverArt");
      if (!cover.isEmpty() && artwork == null) {
        final Navidrome origin = client;
        io.execute(
            () -> {
              try {
                byte[] bytes = origin.art(cover, 480);
                Bitmap img = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                main.post(
                    () -> {
                      if (player == media && client == origin) {
                        artwork = img;
                        broadcast();
                      }
                    });
              } catch (Exception ignored) {
              }
            });
      }
    } catch (Exception e) {
      failure();
    }
    save();
  }

  private void scrobble(boolean submission) {
    if (!report || client == null || queue.song() == null) return;
    final Navidrome origin = client;
    final String id = queue.song().optString("id");
    io.execute(
        () -> {
          try {
            origin.request(
                "scrobble", new JSONObject().put("id", id).put("submission", submission));
          } catch (Exception ignored) {
          }
        });
  }

  private void startAudio() {
    if (!prepared || player == null) return;
    try {
      cancelRamp();
      player.setVolume(fade ? 0f : (float) volume);
      player.play();
      if (fade) fadeTo((float) volume, () -> {});
      phase = "playing";
      if (!started) {
        started = true;
        queue.record();
        save();
        scrobble(false);
      }
      broadcast();
      main.removeCallbacks(tick);
      main.post(tick);
    } catch (IllegalStateException e) {
      failure();
    }
  }

  private void failure() {
    if (!transcoding && queue.song() != null) {
      open(elapsed, autoplay, true, true);
    } else {
      release();
      phase = "failed";
      broadcast();
      abandon();
      cooldown();
      save();
    }
  }

  private void smoothPause() {
    if (fade && prepared && player != null && player.isPlaying()) fadeTo(0f, () -> pause(false));
    else pause(false);
  }

  private void pause(boolean transientLoss) {
    cancelRamp();
    resumeOnGain = transientLoss;
    if (!active()) {
      if (!transientLoss) abandon();
      return;
    }
    autoplay = false;
    main.removeCallbacks(tick);
    if (prepared && player != null) {
      try {
        player.pause();
        elapsed = offset + player.getCurrentPosition() / 1000.;
      } catch (IllegalStateException ignored) {
      }
    }
    phase = "paused";
    if (!transientLoss) abandon();
    broadcast();
    cooldown();
    save();
  }

  private void cooldown() {
    if (foreground) {
      stopForeground(STOP_FOREGROUND_DETACH);
      foreground = false;
    }
    main.removeCallbacks(idle);
    main.postDelayed(idle, 180000);
  }

  private void resume() {
    if (active() || queue.song() == null) return;
    resumeOnGain = false;
    if (player == null) {
      open(elapsed, true, transcoding, started);
      return;
    }
    phase = "loading";
    if (!activate()) return;
    autoplay = true;
    if (prepared) startAudio();
    else {
      startedAt = SystemClock.elapsedRealtime();
      main.removeCallbacks(tick);
      main.post(tick);
    }
  }

  private void next(boolean automatic) {
    boolean stop = automatic && (sleep == -1 || sleep > 0 && sleep <= System.currentTimeMillis());
    if (stop) setSleep(0);
    if (!stop && queue.advance(1, automatic)) open(0, true, false, false);
    else if (automatic) {
      release();
      elapsed = 0;
      phase = "paused";
      started = false;
      abandon();
      broadcast();
      cooldown();
      save();
    }
  }

  private void previousSong() {
    if (elapsed > 3 || !queue.advance(-1, false)) seek(0);
    else open(0, true, false, false);
  }

  private void seek(double target) {
    if (queue.song() == null) return;
    elapsed = last = Math.max(0, Math.min(target, Math.max(0, duration - .1)));
    if (player == null) {
      save();
      return;
    }
    if (transcoding && !"mp3".equalsIgnoreCase(queue.song().optString("suffix"))) {
      open(elapsed, active(), true, true);
      return;
    }
    if (prepared) player.seekTo(Math.round(elapsed * 1000));
    else pending = elapsed;
    broadcast();
    save();
  }

  private PendingIntent openApp() {
    Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
    return PendingIntent.getActivity(
        this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
  }

  private PendingIntent action(String name) {
    Intent event = new Intent(this, PlaybackService.class).setAction(name);
    return PendingIntent.getService(
        this, 0, event, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
  }

  private Notification notification() {
    JSONObject song = queue.song();
    boolean playing = active();
    Notification.Builder b =
        new Notification.Builder(this, CHANNEL)
            .setContentTitle(song == null ? "LyraBay" : name(song))
            .setContentText(song == null ? "" : artist(song))
            .setSmallIcon(R.drawable.ic_note)
            .setContentIntent(openApp())
            .setDeleteIntent(action("stop"))
            .setOnlyAlertOnce(true)
            .setOngoing(playing)
            .setShowWhen(false)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setStyle(
                new Notification.MediaStyle()
                    .setMediaSession(session.getSessionToken())
                    .setShowActionsInCompactView(0, 1, 2))
            .addAction(android.R.drawable.ic_media_previous, "Previous", action("previous"))
            .addAction(
                playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                playing ? "Pause" : "Play",
                action(playing ? "pause" : "play"))
            .addAction(android.R.drawable.ic_media_next, "Next", action("next"));
    if (artwork != null) b.setLargeIcon(artwork);
    return b.build();
  }

  private void broadcast() {
    JSONObject song = queue.song();
    if (song == null || !session.isActive()) return;
    MediaMetadata.Builder meta =
        new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, name(song))
            .putString(MediaMetadata.METADATA_KEY_ARTIST, artist(song))
            .putString(MediaMetadata.METADATA_KEY_ALBUM, song.optString("album"))
            .putLong(MediaMetadata.METADATA_KEY_DURATION, (long) (duration * 1000));
    if (artwork != null) meta.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, artwork);
    session.setMetadata(meta.build());
    int state =
        "playing".equals(phase)
            ? PlaybackState.STATE_PLAYING
            : "loading".equals(phase)
                ? PlaybackState.STATE_BUFFERING
                : "failed".equals(phase) ? PlaybackState.STATE_ERROR : PlaybackState.STATE_PAUSED;
    session.setPlaybackState(
        new PlaybackState.Builder()
            .setActions(ACTIONS)
            .setState(
                state, (long) (elapsed * 1000), state == PlaybackState.STATE_PLAYING ? 1f : 0f)
            .build());
    manager.notify(NOTIFICATION, notification());
  }

  private void stopControls() {
    main.removeCallbacks(idle);
    if (session != null) {
      session.setActive(false);
      session.setMetadata(null);
      session.setPlaybackState(
          new PlaybackState.Builder().setState(PlaybackState.STATE_STOPPED, 0, 0).build());
    }
    stopForeground(STOP_FOREGROUND_REMOVE);
    foreground = false;
    manager.cancel(NOTIFICATION);
  }
}
