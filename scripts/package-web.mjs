import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { resolve, basename } from "node:path";

const files = [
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
];
const actual = (await readdir("out/web")).sort();
if (JSON.stringify(actual) !== JSON.stringify(files))
  throw Error("Unexpected assets. Check out/web before distributing.");
const pkg = JSON.parse(await readFile("package.json", "utf8"));
await mkdir("dist", { recursive: true });
const archive = resolve("dist/LyraBay-" + pkg.version + "-Web.zip");
await rm(archive, { force: true });
if (process.platform === "win32") execFileSync("tar", ["-acf", archive, ...files], { cwd: "out/web" });
else execFileSync("zip", ["-X", "-q", archive, ...files], { cwd: "out/web" });
await writeFile(
  archive + ".sha256",
  createHash("sha256")
    .update(await readFile(archive))
    .digest("hex") +
    "  " +
    basename(archive) +
    "\n",
);
console.log("Created " + basename(archive));
