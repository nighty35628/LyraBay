import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { getArt } from "./api";

export type Palette = { main: string; side: string; accent: string };
const fallback: Palette = { main: "115 68 115", side: "43 81 114", accent: "255 195 190" };
const rgb = (nums: number[]) => nums.map((x) => Math.max(0, Math.min(255, Math.round(x)))).join(" ");
function adjust(c: number[], gain: number, mix = 0) {
  const gray = c.reduce((sum, n) => sum + n, 0) / 3;
  const bright = Math.max(...c) || 1;
  return rgb(c.map((n) => (Math.max(0, gray + (n - gray) * 1.22) * gain) / bright + mix));
}
// Quantize the cover offscreen once. Weight chroma, coverage and tonal separation.
export function sample(pixels: Uint8ClampedArray): Palette {
  const bins = new Map<number, { sum: number[]; weight: number }>();
  for (let i = 0; i < pixels.length; i += 4) {
    const c = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const high = Math.max(...c),
      low = Math.min(...c);
    if (high <= 14 || pixels[i + 3] < 128) continue;
    const key = (c[0] >> 5) * 64 + (c[1] >> 5) * 8 + (c[2] >> 5);
    const b = bins.get(key) || { sum: [0, 0, 0], weight: 0 };
    const w = (0.11 + Math.pow((high - low) / high, 1.4)) * (0.1 + high / 255);
    c.forEach((v, j) => {
      b.sum[j] += v * w;
    });
    b.weight += w;
    bins.set(key, b);
  }
  const colors = Array.from(bins.values(), (b) => ({
    color: b.sum.map((n) => n / b.weight),
    weight: b.weight,
  })).sort((a, b) => b.weight - a.weight);
  if (!colors.length) return fallback;
  const first = colors[0].color;
  let best = 0,
    side = first.slice().reverse();
  for (const next of colors.slice(1)) {
    const delta = next.color.map((n, i) => n / Math.max(...next.color) - first[i] / Math.max(...first));
    const score = Math.hypot(...delta) * Math.pow(next.weight, 0.25);
    if (score > best) {
      best = score;
      side = next.color;
    }
  }
  if (Math.max(...first) - Math.min(...first) < 16 && Math.max(...side) - Math.min(...side) < 25)
    return { main: "80 94 113", side: "95 77 75", accent: "221 233 255" };
  const vivid = Math.max(...first) - Math.min(...first) < 24 ? side : first;
  return { main: adjust(first, 134), side: adjust(side, 112), accent: adjust(vivid, 114, 147) };
}
export function palette(src: string) {
  return new Promise<Palette>((resolve) => {
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 36;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(image, 0, 0, 36, 36);
        resolve(sample(ctx.getImageData(0, 0, 36, 36).data));
      } catch {
        resolve(fallback);
      }
    };
    image.onerror = () => resolve(fallback);
    image.src = src;
  });
}

const cache = new Map<string, string>(),
  pending = new Map<string, Promise<string>>(),
  colors = new Map<string, Palette>();
let epoch = 0,
  total = 0;
let running = 0;
const tasks: Array<() => void> = [];
function run<T>(fn: () => Promise<T>, urgent: boolean) {
  return new Promise<T>((yes, no) => {
    const start = () => {
      running++;
      fn()
        .then(yes, no)
        .finally(() => {
          running--;
          tasks.shift()?.();
        });
    };
    if (running < 6) start();
    else if (urgent) tasks.unshift(start);
    else tasks.push(start);
  });
}
export function clearImages() {
  epoch++;
  cache.clear();
  pending.clear();
  colors.clear();
  total = 0;
}
function read(id: string, size: number) {
  const key = size + "." + id;
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return Promise.resolve(cached);
  }
  const found = pending.get(key);
  if (found) return found;
  const now = epoch;
  const work = run(async () => {
    if (now !== epoch) return "";
    const src = await getArt(id, size);
    if (now !== epoch) return "";
    total += src.length;
    cache.set(key, src);
    while (total > 32 * 1024 * 1024 || cache.size > 320) {
      const k = cache.keys().next().value!;
      total -= cache.get(k)!.length;
      cache.delete(k);
    }
    return src;
  }, size >= 640).finally(() => {
    if (now === epoch) pending.delete(key);
  });
  pending.set(key, work);
  return work;
}

export function useSource(id?: string, size = 384) {
  const key = size + "." + id;
  const [loaded, setLoaded] = useState<{ key: string; src: string }>();
  useEffect(() => {
    let ok = true;
    if (id)
      read(id, size)
        .then((src) => {
          if (ok) setLoaded({ key, src });
        })
        .catch(() => {});
    return () => {
      ok = false;
    };
  }, [key, id, size]);
  if (!id) return;
  if (loaded?.key === key) return loaded.src;
  return cache.get(key) || cache.get("960." + id) || cache.get("384." + id) || cache.get("144." + id);
}
export function usePalette(id?: string, size = 960) {
  const src = useSource(id, size);
  const [tint, setTint] = useState<Palette>(fallback);
  useEffect(() => {
    if (!id) {
      setTint(fallback);
      return;
    }
    let live = true;
    const existing = colors.get(id);
    if (existing) setTint(existing);
    else if (src)
      void palette(src).then((p) => {
        if (!live) return;
        if (colors.size > 300) colors.delete(colors.keys().next().value!);
        colors.set(id, p);
        setTint(p);
      });
    return () => {
      live = false;
    };
  }, [src, id]);
  return tint;
}
export const tintStyle = (p: Palette) =>
  ({ "--tone": p.main, "--tone2": p.side, "--accent": p.accent }) as CSSProperties;
export function Atmosphere({ tint, active = false }: { tint: Palette; active?: boolean }) {
  const [under, setUnder] = useState(tint);
  useEffect(() => {
    const timer = setTimeout(() => setUnder(tint), 1000);
    return () => clearTimeout(timer);
  }, [tint]);
  return (
    <div aria-hidden="true" className={"atmosphere" + (active ? " drift" : "")}>
      {under !== tint && (
        <div className="wash underneath" style={tintStyle(under)}>
          <div className="lights" />
        </div>
      )}
      <div key={tint.main + tint.side} className="wash" style={tintStyle(tint)}>
        <div className="lights" />
      </div>
    </div>
  );
}
export function Cover({
  id,
  size = 384,
  name = "",
  className = "",
  eager = false,
  children,
}: {
  id?: string;
  size?: number;
  name?: string;
  className?: string;
  eager?: boolean;
  children?: ReactNode;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, set] = useState(eager || !window.IntersectionObserver);
  useEffect(() => {
    if (visible || !ref.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((x) => x.isIntersecting)) {
          set(true);
          observer.disconnect();
        }
      },
      { rootMargin: "160px" },
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [visible]);
  const src = useSource(visible ? id : undefined, size);
  const hue =
    Array.from(name || id || "Lyra").reduce((a, c) => ((a * 33) ^ c.charCodeAt(0)) >>> 0, 0) % 360;
  return (
    <span className={"art " + className} ref={ref} style={{ "--h": hue } as CSSProperties}>
      {src ? (
        <img key={id} src={src} alt="" draggable={false} />
      ) : (
        <span aria-hidden className="sleeve">
          <i />
          <b />
          <em />
        </span>
      )}
      {children}
    </span>
  );
}
export function ChangingArt({
  songKey,
  id,
  name,
  playing,
  direction,
}: {
  songKey: string;
  id?: string;
  name: string;
  playing: boolean;
  direction: number;
}) {
  const loaded = useSource(id, 960);
  const [top, setTop] = useState({ songKey, id, name });
  const [old, setOld] = useState<typeof top>();
  useEffect(() => {
    if (top.songKey === songKey) return;
    const change = () => {
      setOld(top);
      setTop({ songKey, id, name });
    };
    if (!id || loaded) {
      change();
      return;
    }
    const timer = setTimeout(change, 420);
    return () => clearTimeout(timer);
  }, [songKey, id, name, loaded, top]);
  useEffect(() => {
    if (!old) return;
    const timeout = setTimeout(() => setOld(undefined), 760);
    return () => clearTimeout(timeout);
  }, [old]);
  return (
    <div className={"changing-art " + (playing ? "is-playing " : "") + (direction < 0 ? "reverse" : "")}>
      {old && <Cover key={old.songKey} id={old.id} size={960} name={old.name} eager className="depart" />}
      <Cover
        key={top.songKey}
        id={top.id}
        size={960}
        name={top.name}
        eager
        className={old ? "arrive" : ""}
      />
    </div>
  );
}
