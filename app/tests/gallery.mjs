// Original, fictional record sleeves for UI tests and public screenshots.

const artists = [
  "Lumi North",
  "Avery Stone",
  "Noa Sora",
  "Paper House",
  "Lina Valen",
  "Élan",
  "Milo Finch",
  "Etta Rose",
  "Caio Sol",
  "Marin Ink",
  "Cora Vale",
  "Late Arrival",
  "Sam Noire",
  "Open Interval",
  "Remy Song",
  "Lola Wren",
];
const titles = [
  "Afterglow",
  "Soft Focus",
  "Stillwater",
  "Dusk Theory",
  "In Bloom",
  "Tidal",
  "Daybreak",
  "Northbound",
  "Fable",
  "Seasons",
  "White Noise",
  "Shores",
  "Curve",
  "Blue Hours",
  "Tangerine",
  "Wake",
];
export const albums = titles.map((name, i) => ({
  name,
  artist: artists[i],
  id: "album-" + i,
  artistId: "person-" + i,
  coverArt: String(i + 1),
  year: 2026 - (i % 5),
  duration: 1296,
  songCount: 6,
}));
export const people = artists.map((name, i) => ({
  id: "person-" + i,
  name,
  coverArt: String(i + 1),
  albumCount: 1,
}));
export const tracks = albums.flatMap((a, i) =>
  Array.from({ length: 6 }, (_, n) => ({
    id: "song-" + i + "-" + n,
    title: n ? ["", "Leaving the City", "Skyline", "Over the Waves", "Wanderer", "Adrift"][n] : a.name,
    artist: a.artist,
    album: a.name,
    albumId: a.id,
    artistId: a.artistId,
    coverArt: n === 1 && i === 0 ? "3" : a.coverArt,
    track: n + 1,
    year: a.year,
    duration: 216,
    suffix: "flac",
    samplingRate: 44100,
    bitDepth: 16,
    bitRate: 940,
  })),
);
export const lyrics = [
  "One last turn by the river",
  "A slow train leaves the station",
  "You drew a line of silver",
  "Across the quiet water",
  "We folded up the city",
  "And let the sunlight in",
  "I hear the tide returning",
  "As the daylight fades away",
  "We’re caught in the afterglow",
  "Stay a little longer",
  "Where the sky meets the waves",
  "And all the lights turn gold",
  "Half a world away",
  "Still I see you clearly",
  "Walking home through the blue",
  "Into the quiet again",
];
export function coverArt({ index, titles, artists }) {
  const d = 800,
    c = document.createElement("canvas"),
    g = c.getContext("2d");
  c.width = c.height = d;
  let seed = 1013 * (index + 22);
  const rand = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
  function rect(color, x = 0, y = 0, w = 800, h = 800) {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  }
  function circle(x, y, r, color) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  function gradient(colors, y0 = 0, y1 = 800, x = 0) {
    const z = g.createLinearGradient(0, y0, x, y1);
    colors.forEach((col, i) => z.addColorStop(i / (colors.length - 1), col));
    return z;
  }
  function radial(colors, x = 400, y = 400, r = 400) {
    const z = g.createRadialGradient(x, y, 0, x, y, r);
    colors.forEach((col, i) => z.addColorStop(i / (colors.length - 1), col));
    return z;
  }
  function text(str, x, y, size, color, style = "", align = "center", face = "Helvetica Neue") {
    g.textAlign = align;
    g.font = (style ? style + " " : "") + size + "px '" + face + "'";
    g.fillStyle = color;
    g.fillText(str, x, y, 746);
  }
  function trees(bg, y, amp, rough, slope = 0) {
    g.beginPath();
    g.moveTo(-10, 900);
    let n = rand() * 45;
    for (let x = -10; x <= 810; x += 2) {
      n = n * 0.989 + rand() * rough - rough / 2;
      g.lineTo(
        x,
        y +
          amp *
            (Math.sin(x * 0.011 + index + y) +
              0.43 * Math.sin(x * 0.027 + y * 0.031) +
              0.17 * Math.cos(x * 0.052 + y)) +
          n +
          (rand() - 0.5) * rough +
          slope * (x - 400),
      );
    }
    g.lineTo(810, 900);
    g.fillStyle = bg;
    g.fill();
  }
  const title = titles[index],
    artist = artists[index];
  switch (index % 8) {
    case 0: {
      rect(gradient(["#181929", "#522c4b", "#ae4b46", "#ff7a4e", "#ffbd7e", "#f38a63"], -20, 460));
      rect(radial(["#ffcc8a", "#ff916c77", "#ff978400"], 486, 352, 360));
      for (let n = 0; n < 1300; n++)
        rect("#ffe0ac0f", rand() * 800, rand() * 430, rand() * 190, rand() * 0.9);
      circle(486, 341, 106, "#fff3bd");
      trees("#a84f47", 409, 17, 4.1, 0.014);
      trees("#472c40", 445, 22, 6, 0.12);
      rect(gradient(["#ef9a6e", "#bd5355", "#572f46", "#191a2c", "#090f20"], 471, 800), 0, 471, 800, 330);
      for (let n = 0; n < 9000; n++) {
        const y = rand() ** 1.4,
          shine = rand() < 0.36;
        const span = 63 + 110 * y,
          x = shine ? 486 + (rand() + rand() - 1) * span : rand() * 800;
        rect(
          shine ? "#ffd79888" : "#1b102236",
          x,
          471 + 330 * y,
          rand() * 37 + 1,
          (rand() * 1.85 + 0.16) * (y + 0.23),
        );
      }
      trees("#2a1c31", 557, 22, 7, -0.38);
      trees("#120f20", 603, 48, 11, 0.51);
      trees("#12111f", 813, 52, 18, -0.65);
      for (let i = 0; i < 130; i++) circle(rand() * 800, rand() * 235, rand() * 1.2, "#fff9");
      text("A F T E R G L O W", 400, 116, 46, "#ffedda", "", "center", "Georgia");
      text("L  U  M  I     N  O  R  T  H", 400, 155, 14, "#ffedda", "bold");
      break;
    }
    case 1: {
      rect(gradient(["#121318", "#302831", "#826873"], 0, d, d));
      for (let i = 0; i < 10; i++) {
        g.save();
        g.translate(346, 382);
        g.rotate(i * 0.62 + 1.3);
        g.scale(1, 1.14);
        g.fillStyle = gradient(["#ffdcc0", "#ec936a", "#d83832bb", "#84182d33"], -416, 99);
        g.beginPath();
        g.moveTo(0, 100);
        g.bezierCurveTo(-62, 0, -207, -405, -20, -380);
        g.bezierCurveTo(121, -421, 140, -293, 0, 100);
        g.fill();
        for (let n = 0; n < 50; n++) {
          g.beginPath();
          g.moveTo(0, 90);
          g.bezierCurveTo(0, -80, rand() * 150 - 81, -310, rand() * 167 - 89, -344);
          g.strokeStyle = "#fdd1c519";
          g.stroke();
        }
        g.restore();
      }
      circle(357, 399, 103, radial(["#171217", "#3b1726", "#5a172300"], 357, 399, 103));
      text("Soft", 414, 472, 149, "#fff1de", "italic", "left", "Georgia");
      text("Focus", 378, 608, 149, "#fff1de", "italic", "left", "Georgia");
      text("AVERY STONE", 46, 752, 27, "#fff4e1", "bold", "left");
      break;
    }
    case 2: {
      rect(gradient(["#09455b", "#72afbe", "#cedbbf", "#f7edc8"], -80, 466));
      circle(550, 273, 51, "#f9ecce");
      trees("#81afae", 318, 18, 3, -0.04);
      trees("#508b99", 345, 35, 3, 0.09);
      trees("#24677c", 410, 47, 4, -0.18);
      trees("#11495b", 442, 57, 7, 0.25);
      rect(gradient(["#8fbabb", "#2e8194", "#0b334e"], 480, 800), 0, 480, 800, 320);
      for (let n = 0; n < 7000; n++)
        rect(
          n % 2 ? "#0a253e19" : "#d8eae534",
          rand() * 800,
          480 + rand() * 320,
          rand() * 25,
          rand() * 1.3,
        );
      rect("#141929", 473, 552, 60, 5);
      rect("#141929", 507, 528, 3, 25);
      circle(507, 525, 5, "#141929");
      text("Stillwater", 55, 130, 82, "#e6e9d6", "", "left", "Georgia");
      text("N O A   S O R A", 58, 174, 20, "#e6e9d6", "bold", "left");
      break;
    }
    case 3: {
      rect("#f8ecd3");
      for (let i = 0; i < 7; i++) {
        g.beginPath();
        g.ellipse(462, 382, 359 - i * 18, 318 - i * 30, -0.82, 0, Math.PI * 2);
        g.fillStyle = ["#201e23", "#d9422b", "#f39349", "#ece4cc", "#181c28", "#c83c28", "#f7a848"][i];
        g.fill();
      }
      text("DUSK", 35, 103, 103, "#232124", "900", "left", "Arial Black");
      text("THEORY", 34, 198, 103, "#232124", "900", "left", "Arial Black");
      text("P A P E R    H O U S E", 35, 760, 22, "#232124", "bold", "left");
      break;
    }
    case 4: {
      rect(gradient(["#0c2e28", "#3e6957", "#a5b889"], 0, d, d));
      for (let i = 0; i < 360; i++) {
        const x = rand() * 920 - 70,
          y = rand() * 950,
          r = 8 + rand() * 53;
        g.strokeStyle = "#2c4a20";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - 24, y + 124);
        g.stroke();
        for (let n = 0; n < 6; n++) {
          const a = n * 1.04;
          circle(
            x + Math.cos(a) * r * 0.49,
            y + Math.sin(a) * r * 0.39,
            r * 0.35,
            ["#f4d3d5", "#d7756c", "#ffd9ad", "#ece6c7", "#fd9587"][i % 5],
          );
        }
        circle(x, y, r * 0.17, "#7d4139");
      }
      rect("#11201627");
      text("in bloom", 400, 446, 146, "#fffaed", "italic", "center", "Georgia");
      text("L I N A    V A L E N", 400, 510, 27, "#fff9f1", "bold");
      break;
    }
    case 5: {
      rect("#131628");
      for (let i = 0; i < 270; i++) {
        const y = i * 4,
          amp = 90 + Math.sin(i * 0.024) * 100;
        g.beginPath();
        for (let x = -10; x < 820; x += 2)
          g.lineTo(x, y + amp * Math.sin(x * 0.01 + i * 0.015) + 55 * Math.sin(x * 0.008 - i * 0.01));
        g.lineWidth = 2;
        g.strokeStyle = ["#5e97ff", "#7cb5ff", "#d8f0ff", "#a58bff", "#657ffe"][i % 5];
        g.stroke();
      }
      text("TIDAL", 400, 461, 199, "#f9fdff", "bold");
      text("É L A N", 392, 531, 28, "#fff", "bold");
      break;
    }
    case 6: {
      rect(gradient(["#efb539", "#ffd44e", "#f59116"], 0, d, d));
      for (let i = 0; i < 12; i++) {
        g.save();
        g.translate(259, 511);
        g.rotate(0.525 * i);
        rect("#be461d", 0, -530, 27, 530);
        g.restore();
      }
      circle(259, 511, 155, "#fef0c5");
      text("Daybreak", 44, 136, 103, "#22202a", "bold", "left", "Georgia");
      text("milo finch", 50, 191, 40, "#252329", "italic", "left", "Georgia");
      break;
    }
    case 7: {
      rect(gradient(["#2e273f", "#896e9d", "#e6c6bb"], 0, 491));
      trees("#b4a1ad", 383, 36, 7, 0.08);
      trees("#624f78", 482, 80, 8, -0.11);
      trees("#2a2644", 557, 39, 6, 0.18);
      trees("#15172b", 721, 33, 6, -0.31);
      text("NORTHBOUND", 400, 389, 75, "#fcf2e8", "bold");
      text("E T T A   R O S E", 400, 449, 19, "#fff", "bold");
    }
  }
  if (index > 7) {
    rect("#2428583a");
    rect("#fff1eb", 62, 571, 673, 174);
    text(title, 97, 657, 64, "#222132", "bold", "left");
    text(artist, 100, 704, 25, "#39383d", "", "left");
  }
  const frame = g.getImageData(0, 0, d, d);
  for (let k = 0; k < frame.data.length; k += 4) {
    const n = (rand() - 0.5) * 23;
    frame.data[k] += n;
    frame.data[k + 1] += n;
    frame.data[k + 2] += n;
  }
  g.putImageData(frame, 0, 0);
  return c.toDataURL("image/jpeg", 0.91).split(",")[1];
}
