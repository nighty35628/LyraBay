import { build } from "esbuild";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

export const appPath = resolve("out/desktop");
export const manifest = JSON.parse(await readFile("package.json", "utf8"));
export async function bundle() {
  await mkdir(appPath, { recursive: true });
  await cp("out/web", appPath + "/web", { recursive: true });
  for (const file of ["preload.cjs", "float.cjs", "float.html"])
    await cp("desktop/" + file, appPath + "/" + file);
  await build({
    entryPoints: ["desktop/main.ts"],
    outfile: appPath + "/main.cjs",
    bundle: true,
    platform: "node",
    format: "cjs",
    external: ["electron"],
    target: "node22",
    legalComments: "inline",
    minify: true,
  });
  await writeFile(
    appPath + "/package.json",
    JSON.stringify({
      name: "lyrabay",
      productName: "LyraBay",
      version: manifest.version,
      main: "main.cjs",
      license: "MIT",
    }),
  );
}
await bundle();
