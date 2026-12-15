import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { type Look } from "./looks";
import { audioFrame } from "./player";
import { Analyzer, frameSize, bins } from "./spectrum";
import { reduceMotion, useUI } from "./ui";
import { Atmosphere, Cover, type Palette } from "./art";

export function useMotion() {
  const [ok, set] = useState(() => !reduceMotion() && !document.hidden);
  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => set(!reduceMotion() && !document.hidden);
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-motion"] });
    mq.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    update();
    return () => {
      observer.disconnect();
      mq.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return ok;
}
export function Backdrop({
  look,
  tint,
  art,
  active,
}: {
  look: Look;
  tint: Palette;
  art?: string;
  active: boolean;
}) {
  return (
    <>
      {look.backdrop !== "solid" && (
        <Atmosphere tint={tint} active={active && look.backdrop === "flow"} />
      )}
      {art && look.backdrop === "blur" && (
        <div className="frost" aria-hidden>
          <Cover id={art} size={384} eager />
        </div>
      )}
    </>
  );
}
export function Platter({
  look,
  playing,
  children,
}: {
  look: Look;
  playing: boolean;
  children: ReactNode;
}) {
  const face = useRef<HTMLDivElement>(null);
  const turn = useRef<Animation | null>(null);
  const phase = useRef(0);
  const moving = useMotion();
  const rotate = moving && look.movement === "spin" && ["round", "vinyl"].includes(look.cover);
  useLayoutEffect(() => {
    if (!rotate || !face.current) return;
    const animation = face.current.animate([{ rotate: "0deg" }, { rotate: "360deg" }], {
      duration: 28000,
      iterations: Infinity,
    });
    animation.pause();
    animation.currentTime = phase.current;
    animation.playbackRate = 0;
    turn.current = animation;
    return () => {
      phase.current = Number(animation.currentTime ?? 0) % 28000;
      animation.cancel();
      turn.current = null;
    };
  }, [rotate]);
  useEffect(() => {
    const animation = turn.current;
    if (!animation) return;
    const activeTurn = animation;
    const from = animation.playbackRate,
      to = playing ? 28 / look.period : 0;
    if (!from && !to) return;
    const started = performance.now();
    if (playing) animation.play();
    let raf = 0;
    function ramp(now: number) {
      const x = Math.min(1, Math.max(0, (now - started) / (playing ? 850 : 550)));
      activeTurn.playbackRate = from + (to - from) * x * (2 - x);
      if (x < 1) raf = requestAnimationFrame(ramp);
      else if (!playing) activeTurn.pause();
    }
    raf = requestAnimationFrame(ramp);
    return () => cancelAnimationFrame(raf);
  }, [playing, rotate, look.period]);
  return (
    <div className="platter" data-cover={look.cover} data-live={playing} data-movement={look.movement}>
      <div className="spindle" ref={face}>
        {children}
      </div>
    </div>
  );
}
function paint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  values: Float32Array,
  ring: boolean,
  trace: Look["trace"],
  gain: number,
  color: string,
) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = ctx.strokeStyle = color;
  ctx.lineCap = "round";
  const count = ring ? 112 : Math.min(58, Math.max(10, Math.round(w / 6)));
  const bar = ring ? Math.max(1.35, w * 0.008) : Math.max(1.5, Math.min(4, (w / count) * 0.48));
  ctx.lineWidth = trace === "wave" ? 2 : bar;
  ctx.beginPath();
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const index = (ring ? Math.abs(2 * t - 1) : t) * (bins - 1);
    const k = Math.floor(index);
    // A short meter must still represent every frequency band.
    let level = values[k] + (values[Math.min(k + 1, bins - 1)] - values[k]) * (index - k);
    if (count < bins) {
      const start = Math.floor((i * bins) / count);
      const end = Math.floor(((i + 1) * bins) / count);
      for (let j = start; j < end; j++) level = Math.max(level, values[j]);
    }
    const amplitude = level * gain;
    const length = ring ? w * (0.006 + 0.061 * amplitude) : Math.max(2, (h - 4) * amplitude);
    const a = (2 * Math.PI * i) / count,
      dx = ring ? Math.sin(a) : 0,
      dy = ring ? -Math.cos(a) : -1;
    let x = ring ? w / 2 + dx * w * 0.416 : ((i + 0.5) * w) / count;
    let y = ring ? h / 2 + dy * w * 0.416 : trace === "spectrum" ? h - 2 : (h + length) / 2;
    if (trace === "wave") {
      if (!ring) y = h * 0.5 + Math.sin(4 * Math.PI * t) * length * 0.48;
      else {
        x += dx * length;
        y += dy * length;
      }
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    } else if (trace === "dots") {
      for (let n = 0; n <= length; n += bar * 1.9) {
        const cx = x + n * dx,
          cy = y + n * dy;
        ctx.moveTo(cx + bar / 2, cy);
        ctx.arc(cx, cy, bar / 2, 0, 2 * Math.PI);
      }
    } else {
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx * length, y + dy * length);
    }
  }
  if (ring && trace === "wave") ctx.closePath();
  if (trace === "dots") ctx.fill();
  else ctx.stroke();
}
export function Meter({
  look,
  active,
  preview = false,
}: {
  look: Look;
  active: boolean;
  preview?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const moving = useMotion();
  const { t } = useUI();
  const [missing, mark] = useState(false);
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d");
    if (!ctx) return;
    const levels = new Float32Array(bins),
      signal = new Float32Array(frameSize),
      fft = new Analyzer();
    let w = 0,
      h = 0,
      alive = true,
      timer = 0,
      misses = 0;
    const redraw = () =>
      paint(
        ctx,
        w,
        h,
        levels,
        look.meter === "ring",
        look.trace,
        look.intensity / 100,
        getComputedStyle(canvas).color,
      );
    const observer = new ResizeObserver(() => {
      const ratio = Math.min(2, devicePixelRatio);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * ratio);
      canvas.height = Math.round(h * ratio);
      ctx.scale(ratio, ratio);
      redraw();
    });
    observer.observe(canvas);
    mark(false);
    async function frame() {
      if (!alive) return;
      let data: Float32Array | undefined;
      if (w && h) {
        if (preview) {
          const now = performance.now() / 450;
          for (let i = 0; i < bins; i++)
            levels[i] = 0.14 + 0.7 * Math.sin(i * 0.71 + now) * Math.sin(i * 0.71 + now);
        } else {
          const rate = await audioFrame(signal).catch(() => 0);
          if (!alive) return;
          if (rate) {
            data = fft.read(signal, rate);
            canvas.dataset.sampleRate = String(rate);
          }
          if (rate && misses >= 36) mark(false);
          misses = rate ? 0 : misses + 1;
          if (misses === 36) mark(true);
          for (let i = 0; i < bins; i++) levels[i] = Math.max(levels[i] * 0.84, data?.[i] || 0);
        }
        redraw();
      }
      timer = window.setTimeout(frame, misses >= 36 ? 500 : 44);
    }
    if (active && moving) void frame();
    else if (preview)
      for (let i = 0; i < bins; i++) levels[i] = 0.15 + 0.63 * Math.abs(Math.sin(i * 1.2));
    return () => {
      alive = false;
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [moving, active, look.meter, look.trace, look.intensity, preview]);
  return (
    <canvas
      className={"audio-meter meter-" + look.meter}
      ref={ref}
      aria-hidden="true"
      data-source={preview ? "demo" : missing ? "unavailable" : "player"}
      title={missing ? t("No audio data for this stream", "当前音源未提供频谱数据") : undefined}
    />
  );
}
