import { test } from "node:test";
import assert from "node:assert/strict";
import { presets, readLook, classic, startTab } from "../src/looks";
import { Analyzer, frameSize } from "../src/spectrum";
import { arrange, normalizeLyrics, parsePlain, content } from "../src/lyrics";
import { lineAt, lineTime } from "../src/types";
test("presets round-trip and damaged settings degrade to bounded defaults", () => {
  assert.equal(Object.keys(presets).length, 6);
  for (const look of Object.values(presets))
    assert.deepEqual(readLook(JSON.parse(JSON.stringify(look))), look);
  assert.deepEqual(readLook({ cover: "bogus", size: NaN, soften: 5 }), classic);
  assert.equal(readLook({ period: -5 }).period, 12);
  assert.equal(startTab("auto", true), "cover");
  assert.equal(startTab("lyrics", true), "lyrics");
});
test("FFT distinguishes bass and treble and leaves silence still", () => {
  const analyzer = new Analyzer();
  const data = new Float32Array(frameSize);
  assert.ok(analyzer.read(data, 48000).every((x) => x === 0));
  const strongest = (hz: number) => {
    for (let i = 0; i < frameSize; i++) data[i] = 0.5 * Math.sin((2 * Math.PI * hz * i) / 48000);
    const spectrum = analyzer.read(data, 48000);
    assert.ok(Math.max(...spectrum) > 0.8);
    return spectrum.indexOf(Math.max(...spectrum));
  };
  assert.ok(strongest(95) + 16 < strongest(7500));
});
test("versions align by effective time despite offsets, missing lines and romanization", () => {
  const src = normalizeLyrics([
    {
      lang: "zh-Hans",
      synced: true,
      offset: 550,
      line: [
        { start: 550, value: "一" },
        { start: 4400, value: "三" },
      ],
    },
    {
      lang: "en",
      synced: true,
      line: [
        { start: 0, value: "A" },
        { start: 2000, value: "B" },
        { start: 4000, value: "C" },
      ],
    },
    { lang: "ja-Latn", synced: true, line: [{ start: 2010, value: "Bee" }] },
  ]);
  const p = arrange(src, { delay: 200 })!;
  assert.equal(p.original, 1);
  assert.equal(p.hasReading, true);
  assert.deepEqual(
    p.track.line.map((x) => x.translated),
    ["一", undefined, "三"],
  );
  assert.equal(p.track.line[1].reading, "Bee");
  assert.equal(lineTime(p.track, 1), 2.2);
  assert.equal(lineAt(p.track, 2.18), 0);
  assert.equal(content(p.track.line[1], { ...classic, language: "translated" }, true).main, "B");
  assert.equal(content(p.track.line[2], presets.vinyl, false).translation, undefined);
  assert.equal(content(p.track.line[2], presets.vinyl, true).translation, "三");
  assert.equal(arrange(src, { original: 0 })!.hasTranslation, false);
});
test("plain, repeated timestamps, embedded translations and enhanced LRC", () => {
  assert.equal(parsePlain("a\nb").synced, false);
  const p = arrange(
    normalizeLyrics([
      parsePlain(
        "[offset:100]\n[00:01.20]<00:01.20>Blue <00:01.850>sky\n[00:01.20]蓝天\n[00:06.1][00:08.1]Again",
      ),
    ]),
  )!;
  assert.equal(p.track.line.length, 3);
  assert.equal(p.track.line[0].value, "Blue sky");
  assert.equal(p.track.line[0].translated, "蓝天");
  assert.equal(p.track.line[0].words?.[1].start, 1850);
  assert.equal(lineTime(p.track, 0), 1.1);
  assert.equal(lineTime(p.track, 2), 8);
});
test("do not pair untimed duplicates by index", () => {
  const result = arrange(
    normalizeLyrics([
      { lang: "eng", synced: false, line: [{ value: "First" }] },
      { lang: "zho", synced: false, line: [{ value: "一" }] },
    ]),
  )!;
  assert.equal(result.hasTranslation, false);
  assert.equal(result.track.line[0].value, "First");
});
