import { useState, type CSSProperties } from "react";
import {
  Album,
  AudioLines,
  Disc3,
  Feather,
  Focus,
  Mic2,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Check,
  Bookmark,
  SkipForward,
} from "lucide-react";
import { usePlayer, current } from "./player";
import { useUI, Icon, Toggle } from "./ui";
import {
  styleVars,
  looks,
  themes,
  classic,
  patchLook,
  presets,
  options,
  bounds,
  type Look,
} from "./looks";
import { Backdrop, Platter, Meter } from "./visuals";
import { ChangingArt, usePalette, tintStyle } from "./art";

const labels = {
  cover: ["Square|方形", "Rounded|圆角", "Round|圆形", "Vinyl|黑胶唱片", "Hidden|隐藏"],
  movement: ["Still|静止", "Spin|旋转", "Breathe|呼吸"],
  meter: ["Off|关闭", "Top right|右上角", "Bottom|底部", "Ring|环绕唱片"],
  trace: ["Bars|竖条", "Wave|波浪", "Spectrum|频谱", "Dots|点阵"],
  backdrop: ["Cover colors|封面取色", "Blurred cover|模糊封面", "Flow|流动渐变", "Solid|深色纯色"],
  change: ["Slide|左右滑动", "Dissolve|淡入淡出", "Swap record|唱片更换", "Zoom|缩放"],
  layout: [
    "Adaptive|自适应",
    "Side by side|左右布局",
    "Stacked|上下布局",
    "Lyrics first|专注歌词",
    "Cover first|沉浸封面",
  ],
  controls: ["Always show|常驻", "Auto hide|自动隐藏", "Minimal|精简"],
  language: ["Original|仅原文", "Bilingual|双语", "Current line|仅当前句翻译", "Translation|仅译文"],
  align: ["Left|靠左", "Center|居中"],
};
const sections = {
  design: "Presets|预设",
  cover: "Cover|封面",
  light: "Effects|光效",
  words: "Lyrics|歌词",
  layout: "Layout|布局",
};
const names = [
  "Classic|经典",
  "Vinyl|黑胶",
  "Immersive|沉浸",
  "Pulse|律动",
  "Quiet|纯净",
  "Lyrics|歌词",
];
const icons = [Album, Disc3, Focus, AudioLines, Feather, Mic2];
function Preview({ look }: { look: Look }) {
  const { t } = useUI();
  const p = usePlayer();
  const [offset, change] = useState(0);
  const [playing, play] = useState(true);
  const tracks = p.items.length ? p.items.map((e) => e.song) : p.recent;
  const idx = Math.max(
    0,
    p.items.findIndex((e) => e.id === p.currentID),
  );
  const song = tracks[(idx + offset) % tracks.length] || current(p);
  const tint = usePalette(song?.coverArt, 384);
  const hidden = look.cover === "hidden" || look.layout === "lyrics";
  return (
    <div
      className="preview-screen"
      data-backdrop={look.backdrop}
      data-change={look.change}
      data-hidden={hidden}
      data-layout={look.layout}
      style={{ ...styleVars(look), ...tintStyle(tint) } as CSSProperties}
    >
      <Backdrop look={look} tint={tint} active={playing} art={song?.coverArt} />
      <div className="preview-tools">
        <span>{t("Live preview", "样式预览")}</span>
        {look.meter === "top" && <Meter look={look} active={playing} preview />}
        <Icon
          glyph={playing ? Pause : Play}
          label={playing ? t("Pause animation", "暂停预览") : t("Start animation", "播放预览")}
          size={15}
          fill
          onClick={() => play(!playing)}
        />
        {tracks.length > 1 && (
          <Icon
            glyph={SkipForward}
            size={15}
            fill
            label={t("Preview next cover", "预览换封面")}
            onClick={() => change((i) => i + 1)}
          />
        )}
      </div>
      <div className="preview-main">
        {!hidden && (
          <div className="preview-disc">
            {look.meter === "ring" && <Meter look={look} active={playing} preview />}
            <Platter look={look} playing={playing}>
              <ChangingArt
                id={song?.coverArt}
                name={song?.title || "LyraBay"}
                songKey={song?.coverArt || song?.id || "preview"}
                playing={playing}
                direction={1}
              />
            </Platter>
          </div>
        )}
        <div className="preview-lines">
          <span>{song?.title || "LyraBay"}</span>
          <b>{look.language === "translated" ? "我们停在余晖里" : "We’re caught in the afterglow"}</b>
          {(look.language === "both" || look.language === "current") && <small>我们停在余晖里</small>}
        </div>
      </div>
      {(look.meter === "bottom" || (hidden && look.meter === "ring")) && (
        <Meter look={{ ...look, meter: "bottom" }} active={playing} preview />
      )}
    </div>
  );
}
export function Studio({ initial = "design" }: { initial?: keyof typeof sections }) {
  const look = looks.use(),
    saved = themes.use();
  const { t } = useUI();
  const [section, select] = useState(initial);
  const [name, rename] = useState("");
  const loc = (s: string) => {
    const [en, zh] = s.split("|");
    return t(en, zh);
  };
  const same = (v: Look) => JSON.stringify(look) === JSON.stringify(v);
  function pick(key: keyof typeof options, title: string) {
    return (
      <label className="preference">
        <span>{loc(title)}</span>
        <select
          data-setting={key}
          value={look[key]}
          onChange={(e) => {
            const value = e.target.value;
            const patch: Partial<Look> = { [key]: value };
            if (key === "cover") {
              if (!["vinyl", "round"].includes(value) && look.movement === "spin")
                patch.movement = "still";
              if (!["vinyl", "round"].includes(value) && look.meter === "ring") patch.meter = "bottom";
              if (value !== "hidden" && look.layout === "lyrics") patch.layout = "auto";
              if (value === "hidden") patch.layout = "lyrics";
            }
            if (key === "movement" && value === "spin") {
              if (!["vinyl", "round"].includes(look.cover)) patch.cover = "round";
              if (look.layout === "lyrics") patch.layout = "auto";
            }
            if (key === "layout" && value !== "lyrics" && look.cover === "hidden")
              patch.cover = "rounded";
            if (key === "meter" && value === "ring") {
              if (!["vinyl", "round"].includes(look.cover)) patch.cover = "round";
              if (look.layout === "lyrics") patch.layout = "auto";
            }
            patchLook(patch);
          }}
        >
          {options[key].map((v, i) => (
            <option value={v} key={v}>
              {loc(labels[key][i])}
            </option>
          ))}
        </select>
      </label>
    );
  }
  function range(key: keyof typeof bounds, title: string, unit = "%") {
    const [min, max, step] = bounds[key];
    return (
      <label className="preference slider-choice">
        <span>{loc(title)}</span>
        <input
          type="range"
          data-setting={key}
          min={min}
          max={max}
          step={step}
          value={look[key]}
          style={{ "--fill": ((look[key] - min) / (max - min)) * 100 + "%" } as CSSProperties}
          onChange={(e) => patchLook({ [key]: +e.target.value })}
        />
        <output>
          {look[key]}
          {unit}
        </output>
      </label>
    );
  }
  function toggle(key: "soften" | "phonetic" | "karaoke" | "caption", label: string) {
    return <Toggle checked={look[key]} label={loc(label)} change={(v) => patchLook({ [key]: v })} />;
  }
  return (
    <div className="studio">
      <Preview look={look} />
      <div className="studio-tabs">
        {(Object.keys(sections) as (keyof typeof sections)[]).map((k) => (
          <button key={k} data-section={k} aria-pressed={section === k} onClick={() => select(k)}>
            {loc(sections[k])}
          </button>
        ))}
      </div>
      <div className="studio-scroll" key={section}>
        {section === "design" && (
          <>
            <div className="style-tiles">
              {Object.keys(presets).map((key, i) => {
                const Glyph = icons[i],
                  selected = same(presets[key]);
                return (
                  <button
                    key={key}
                    aria-pressed={selected}
                    data-preset={key}
                    onClick={() => looks.set(presets[key])}
                  >
                    <Glyph size={22} />
                    {loc(names[i])}
                    {selected && <Check size={13} />}
                  </button>
                );
              })}
            </div>
            <form
              className="save-look"
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim() || saved.length >= 24) return;
                themes.set([...saved, { name: name.trim(), look }]);
                rename("");
              }}
            >
              <input
                placeholder={t("Name a custom style", "自定义样式名称")}
                aria-label={t("Style name", "样式名称")}
                maxLength={30}
                value={name}
                onChange={(e) => rename(e.target.value)}
              />
              <button className="soft" type="submit" disabled={!name.trim() || saved.length >= 24}>
                <Bookmark size={16} />
                {t("Save", "保存")}
              </button>
            </form>
            {saved.map((x, i) => (
              <div className="saved-look" key={i}>
                <button aria-pressed={same(x.look)} onClick={() => looks.set(x.look)}>
                  {x.name}
                </button>
                <Icon
                  glyph={Trash2}
                  size={15}
                  label={t("Delete ", "删除 ") + x.name}
                  onClick={() => themes.set(saved.filter((_, j) => i !== j))}
                />
              </div>
            ))}
          </>
        )}
        {section === "cover" && (
          <>
            {pick("cover", "Shape|封面样式")}
            {look.cover !== "hidden" && (
              <>
                {pick("movement", "Animation|封面动效")}
                {look.movement === "spin" && range("period", "One rotation|每圈用时", " s")}
                {pick("change", "Track transition|切歌过渡")}
              </>
            )}
            {toggle("caption", "Current lyric on cover view|封面页显示当前歌词")}
          </>
        )}
        {section === "light" && (
          <>
            {pick("meter", "Visualizer|律动位置")}
            {look.meter !== "off" && (
              <>
                {pick("trace", "Pattern|律动样式")}
                {range("intensity", "Height|律动幅度")}
                <small>
                  {t(
                    "Live audio in Now Playing. The preview uses sample data.",
                    "播放页跟随实际音频，预览使用模拟数据。",
                  )}
                </small>
              </>
            )}
            {pick("backdrop", "Background|播放背景")}
            {look.backdrop === "blur" && range("blur", "Blur|模糊", " px")}
            {look.backdrop !== "solid" && (
              <>
                {range("light", "Brightness|亮度")}
                {range("saturation", "Saturation|饱和度")}
              </>
            )}
            {look.backdrop === "flow" && range("drift", "Flow period|光影周期", " s")}
          </>
        )}
        {section === "words" && (
          <>
            {pick("language", "Text|歌词显示")}
            {pick("align", "Alignment|对齐")}
            {range("size", "Text size|字号")}
            {range("weight", "Weight|字重", "")}
            {range("spacing", "Line height|行距")}
            {toggle("soften", "Blur inactive lines|虚化非当前行")}
            {toggle("phonetic", "Romanization|显示音译")}
            {toggle("karaoke", "Word highlighting|逐字高亮")}
            <small>
              {t(
                "Translations and timing come from your music server.",
                "翻译、音译和逐字时间来自音乐服务器。",
              )}
            </small>
          </>
        )}
        {section === "layout" && (
          <>
            {pick("layout", "Opening layout|打开播放页时")}
            {pick("controls", "Playback controls|控制栏")}
            <small>
              {t(
                "Compact screens adapt automatically. Tap or move to reveal hidden controls.",
                "小屏会自动适配。轻触屏幕或移动鼠标可唤回隐藏的控件。",
              )}
            </small>
          </>
        )}
        <button className="restore-look" onClick={() => looks.set(classic)}>
          <RotateCcw size={14} />
          {t("Restore defaults", "恢复默认样式")}
        </button>
      </div>
    </div>
  );
}
