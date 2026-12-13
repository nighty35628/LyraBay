import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
const name = "LyraBay-" + version + "-iOS-Source";
const dest = resolve("dist", name + ".zip");
const stage = await mkdtemp(resolve("out", "ios-source-"));
// Copy named inputs only. A developer's workspace can also contain signing
// material, UI state, derived data and local provisioning profiles.
const files = [
  "LICENSE",
  "ios/README.md",
  "ios/LyraBayMobile.swift",
  "ios/PlaybackTests.swift",
  "Tests/Mobile/play.js",
  "ios/Info.plist",
  "ios/project.yml",
  "ios/Assets.xcassets/Contents.json",
  "ios/Assets.xcassets/AppIcon.appiconset/Contents.json",
  "ios/Assets.xcassets/AppIcon.appiconset/AppIcon.png",
  "ios/LyraBay.xcodeproj/project.pbxproj",
  "ios/LyraBay.xcodeproj/project.xcworkspace/contents.xcworkspacedata",
  "ios/LyraBay.xcodeproj/xcshareddata/xcschemes/LyraBay.xcscheme",
  ...["ArtworkStore", "Bridge", "LocalStore", "Player"].map((x) => "Sources/LyraBay/" + x + ".swift"),
  ...["Models", "Queue", "Service"].map((x) => "Sources/HarborKit/" + x + ".swift"),
  ...[
    "app.css",
    "app.js",
    "icon-192.png",
    "icon-512.png",
    "index.html",
    "licenses.txt",
    "logo.png",
    "manifest.webmanifest",
    "manrope.woff2",
    "sw.js",
  ].map((file) => "out/web/" + file),
];
try {
  for (const file of files) {
    const copy = join(stage, name, file);
    await mkdir(dirname(copy), { recursive: true });
    await copyFile(file, copy);
  }
  await mkdir("dist", { recursive: true });
  await rm(dest, { force: true });
  if (process.platform === "win32") execFileSync("tar", ["-acf", dest, name], { cwd: stage });
  else execFileSync("zip", ["-X", "-q", "-r", dest, name], { cwd: stage });
  await writeFile(
    dest + ".sha256",
    createHash("sha256")
      .update(await readFile(dest))
      .digest("hex") +
      "  " +
      basename(dest) +
      "\n",
  );
  console.log("Created " + basename(dest));
} finally {
  await rm(stage, { recursive: true, force: true });
}
