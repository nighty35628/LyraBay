// Assemble the two x64 portable builds from an exact, checksum-verified runtime.
// Only out/desktop (never the repository or user data) goes into the application archive.
import { downloadArtifact } from "@electron/get";
import { createPackage, listPackage } from "@electron/asar";
import extract from "extract-zip";
import { mkdir, readFile, rename, rm, writeFile, copyFile } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { basename, join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { Resource, NtExecutable, NtExecutableResource, Data } from "resedit";
import pngToIco from "png-to-ico";
import { appPath, manifest } from "./desktop.mjs";

const checksum = async (file) => {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
};
const version = manifest.devDependencies.electron;
const expected = JSON.parse(await readFile("node_modules/electron/checksums.json", "utf8"));
const root = resolve("dist");
await mkdir(root, { recursive: true });
const targets = process.argv.slice(2);
async function windowsExe(dir) {
  const exe = NtExecutable.from(await readFile(join(dir, "electron.exe")), { ignoreCert: true });
  const res = NtExecutableResource.from(exe);
  const group = Resource.IconGroupEntry.fromEntries(res.entries)[0];
  const icon = Data.IconFile.from(await pngToIco("app/public/icon-512.png"));
  Resource.IconGroupEntry.replaceIconsForResource(
    res.entries,
    group?.id ?? 101,
    group?.lang ?? 1033,
    icon.icons.map((x) => x.data),
  );
  for (const vi of Resource.VersionInfo.fromEntries(res.entries)) {
    const [major, minor, patch] = manifest.version.split(".").map(Number);
    vi.setFileVersion(major, minor, patch, 0, 1033);
    vi.setProductVersion(major, minor, patch, 0, 1033);
    vi.setStringValues(
      { lang: 1033, codepage: 1200 },
      {
        FileDescription: "LyraBay",
        ProductName: "LyraBay",
        InternalName: "LyraBay",
        CompanyName: "LyraBay contributors",
        OriginalFilename: "LyraBay.exe",
        LegalCopyright: "LyraBay contributors",
      },
    );
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(exe);
  await writeFile(join(dir, "LyraBay.exe"), Buffer.from(exe.generate()));
  await rm(join(dir, "electron.exe"));
}

for (const platform of targets.length ? targets : ["win32", "linux"]) {
  if (!["win32", "linux"].includes(platform)) throw Error("Use win32 or linux");
  const win = platform === "win32";
  const label = win ? "Windows" : "Linux";
  const filename = "electron-v" + version + "-" + platform + "-x64.zip";
  const archive = process.env.LYRABAY_RUNTIME_CACHE
    ? join(process.env.LYRABAY_RUNTIME_CACHE, filename)
    : await downloadArtifact({ version, artifactName: "electron", platform, arch: "x64" });
  if (!expected[filename] || (await checksum(archive)) !== expected[filename])
    throw Error("Unexpected checksum for " + filename);
  console.log("Verified " + filename);
  const base = resolve("out", "portable-" + platform);
  const dir = join(base, "LyraBay");
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  await extract(archive, { dir });
  await rm(join(dir, "resources", "default_app.asar"));
  const asar = join(dir, "resources", "app.asar");
  await createPackage(appPath, asar);
  const entries = listPackage(asar).map((x) => x.replaceAll("\\", "/"));
  if (
    entries.some(
      (x) => !/^\/(main\.cjs|preload\.cjs|float\.(cjs|html)|package\.json|web(\/[\w.-]+)?)$/.test(x),
    )
  )
    throw Error("Unexpected files in app.asar");
  await copyFile("LICENSE", join(dir, "LICENSE-LyraBay.txt"));
  if (win) await windowsExe(dir);
  else {
    await rename(join(dir, "electron"), join(dir, "lyrabay"));
    await copyFile("app/public/icon-512.png", join(dir, "lyrabay.png"));
  }
  const output = join(
    root,
    "LyraBay-" + manifest.version + "-" + label + "-x64." + (win ? "zip" : "tar.gz"),
  );
  await rm(output, { force: true });
  if (win && process.platform !== "win32")
    execFileSync("zip", ["-q", "-X", "-r", output, "LyraBay"], { cwd: base });
  else {
    // Host account names do not belong in public tar headers.
    const gnu = execFileSync("tar", ["--version"], { encoding: "utf8" }).includes("GNU tar");
    const ownership = gnu
      ? ["--owner=0", "--group=0", "--numeric-owner"]
      : ["--uid", "0", "--gid", "0", "--uname", "root", "--gname", "root"];
    const args = win ? ["-acf", output] : ["-czf", output, ...ownership];
    execFileSync("tar", [...args, "LyraBay"], {
      cwd: base,
      env: { ...process.env, COPYFILE_DISABLE: "1" },
    });
  }
  await writeFile(output + ".sha256", (await checksum(output)) + "  " + basename(output) + "\n");
  console.log("Created " + basename(output));
}
