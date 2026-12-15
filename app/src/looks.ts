import { useSyncExternalStore, type CSSProperties } from "react";

export const options = {
  cover: ["square", "rounded", "round", "vinyl", "hidden"],
  movement: ["still", "spin", "breathe"],
  meter: ["off", "top", "bottom", "ring"],
  trace: ["bars", "wave", "spectrum", "dots"],
  backdrop: ["art", "blur", "flow", "solid"],
  change: ["slide", "fade", "swap", "zoom"],
  layout: ["auto", "side", "stack", "lyrics", "cover"],
  controls: ["always", "auto", "minimal"],
  language: ["original", "both", "current", "translated"],
  align: ["left", "center"],
} as const;
export const bounds = {
  period: [12, 60, 2],
  intensity: [30, 100, 5],
  blur: [4, 50, 2],
  light: [35, 115, 5],
  saturation: [0, 170, 5],
  drift: [8, 60, 2],
  size: [70, 155, 5],
  weight: [400, 800, 50],
  spacing: [100, 200, 5],
} as const;
export type Look = { -readonly [K in keyof typeof options]: (typeof options)[K][number] } & {
  [K in keyof typeof bounds]: number;
} & { soften: boolean; phonetic: boolean; karaoke: boolean; caption: boolean };
export const classic: Look = {
  cover: "rounded",
  movement: "still",
  meter: "off",
  trace: "bars",
  backdrop: "flow",
  change: "slide",
  layout: "auto",
  controls: "always",
  language: "original",
  align: "left",
  period: 28,
  intensity: 75,
  light: 100,
  blur: 30,
  saturation: 100,
  drift: 21,
  size: 100,
  weight: 750,
  spacing: 135,
  soften: false,
  phonetic: false,
  karaoke: true,
  caption: false,
};
export const presets: Record<string, Look> = {
  classic,
  vinyl: {
    ...classic,
    cover: "vinyl",
    movement: "spin",
    meter: "top",
    language: "current",
    change: "swap",
    caption: true,
  },
  immersive: {
    ...classic,
    cover: "round",
    movement: "breathe",
    meter: "bottom",
    trace: "wave",
    layout: "cover",
    controls: "auto",
    change: "fade",
    caption: true,
    backdrop: "blur",
  },
  pulse: {
    ...classic,
    cover: "round",
    meter: "ring",
    trace: "spectrum",
    change: "zoom",
    saturation: 135,
    drift: 12,
    caption: true,
  },
  quiet: {
    ...classic,
    cover: "square",
    backdrop: "solid",
    change: "fade",
    controls: "minimal",
    layout: "cover",
  },
  lyrics: {
    ...classic,
    layout: "lyrics",
    cover: "hidden",
    align: "center",
    size: 120,
    language: "both",
    soften: true,
    light: 60,
    backdrop: "art",
  },
};
export function readLook(input: unknown): Look {
  const l = { ...classic };
  if (!input || typeof input !== "object") return l;
  const raw = input as Record<string, unknown>;
  for (const k of Object.keys(l) as (keyof Look)[]) {
    const v = raw[k];
    if (k in options) {
      if (typeof v === "string" && (options[k as keyof typeof options] as readonly string[]).includes(v))
        Object.assign(l, { [k]: v });
    } else if (k in bounds) {
      const [lo, hi] = bounds[k as keyof typeof bounds];
      if (typeof v === "number" && Number.isFinite(v))
        Object.assign(l, { [k]: Math.min(hi, Math.max(lo, v)) });
    } else if (typeof v === "boolean") Object.assign(l, { [k]: v });
  }
  return l;
}
export function styleVars(look: Look): CSSProperties {
  return {
    "--spin-period": look.period + "s",
    "--beat": look.intensity / 100,
    "--mist": look.blur + "px",
    "--light": look.light / 100,
    "--saturation": look.saturation / 100,
    "--drift": look.drift + "s",
    "--lyric-scale": look.size / 100,
    "--lyric-weight": look.weight,
    "--leading": look.spacing / 100,
    "--align": look.align,
  } as CSSProperties;
}
export function startTab(layout: Look["layout"], narrow: boolean) {
  return layout === "cover" || (layout === "auto" && narrow) ? "cover" : "lyrics";
}
export function storage<T>(key: string, initial: T, normalize: (raw: any) => T) {
  let value = initial;
  try {
    value = normalize(JSON.parse(localStorage.getItem(key) || "null"));
  } catch {}
  const listeners = new Set<() => void>();
  const subscribe = (fn: () => void) => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  };
  const get = () => value;
  const set = (v: T) => {
    value = normalize(v);
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
    listeners.forEach((f) => f());
  };
  return { get, set, use: () => useSyncExternalStore(subscribe, get) };
}
export const looks = storage("LyraBay.look.v1", classic, readLook);
export const patchLook = (changes: Partial<Look>) => looks.set({ ...looks.get(), ...changes });
export const themes = storage<{ name: string; look: Look }[]>("LyraBay.themes.v1", [], (v) =>
  Array.isArray(v)
    ? v
        .filter((x) => typeof x?.name === "string" && x.name.trim())
        .slice(0, 24)
        .map((x) => ({ name: x.name.slice(0, 30), look: readLook(x.look) }))
    : [],
);
