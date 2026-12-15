import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Keep each component ordered and stay within Android's versionCode limit.
export function parseTag(tag) {
  const match =
    /^v(0|[1-9]\d{0,3})\.(0|[1-9]\d{0,2})\.(0|[1-9]\d{0,2})(-check)?$/.exec(
      tag,
    );
  if (!match) throw Error("Use vMAJOR.MINOR.PATCH or vMAJOR.MINOR.PATCH-check");
  const [, major, minor, patch, check] = match;
  const build =
    Number(major) * 1_000_000 + Number(minor) * 1000 + Number(patch);
  if (!build || build > 2_100_000_000)
    throw Error("Version outside Android's build number range");
  return {
    version: [major, minor, patch].join("."),
    build,
    check: Boolean(check),
  };
}

export function stamp(version, root = ".") {
  const meta = parseTag("v" + version);
  if (meta.check) throw Error("Expected a numeric version");
  const build = String(meta.build);
  const changes = new Map();
  function replace(path, pattern, value, count = 1) {
    const file = resolve(root, path);
    const original = changes.get(file) ?? readFileSync(file, "utf8");
    if (original.match(pattern)?.length !== count)
      throw Error("Unexpected version fields in " + path);
    changes.set(
      file,
      original.replace(pattern, (_, prefix) => prefix + value),
    );
  }
  for (const name of ["package.json", "package-lock.json"]) {
    const file = resolve(root, name);
    const pkg = JSON.parse(readFileSync(file, "utf8"));
    pkg.version = version;
    if (name === "package-lock.json") pkg.packages[""].version = version;
    changes.set(file, JSON.stringify(pkg, null, 2) + "\n");
  }
  const mac = "Resources/Info.plist";
  replace(
    mac,
    /(<key>CFBundleShortVersionString<\/key>\s*<string>)[\d.]+/g,
    version,
  );
  replace(mac, /(<key>CFBundleVersion<\/key>\s*<string>)\d+/g, build);
  const android = "android/app/build.gradle";
  replace(android, /(versionName\s+")[\d.]+/g, version);
  replace(android, /(versionCode\s+)\d+/g, build);
  replace("ios/project.yml", /(MARKETING_VERSION:\s*)[\d.]+/g, version);
  replace("ios/project.yml", /(CURRENT_PROJECT_VERSION:\s*)\d+/g, build);
  const ios = "ios/LyraBay.xcodeproj/project.pbxproj";
  replace(ios, /(MARKETING_VERSION = )[\d.]+/g, version, 2);
  replace(ios, /(CURRENT_PROJECT_VERSION = )\d+/g, build, 2);
  replace(
    "app/src/sheets.tsx",
    /(<small className="footnote">LyraBay )[\d.]+/g,
    version,
  );
  for (const [path, contents] of changes) writeFileSync(path, contents);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (process.argv[2] === "--plan") {
    const plan = parseTag(process.env.GITHUB_REF_NAME);
    const latest = process.env.LATEST_TAG;
    if (!plan.check && latest && plan.build <= parseTag(latest).build)
      throw Error("Release must be newer than " + latest);
    for (const [k, v] of Object.entries(plan))
      appendFileSync(process.env.GITHUB_OUTPUT, k + "=" + v + "\n");
    console.log(plan);
  } else {
    stamp(process.env.RELEASE_VERSION);
  }
}
