import { build, context } from "esbuild";
import { readFile, writeFile, cp, mkdir, copyFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import process from "node:process";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
const serve = process.argv.includes("--serve");
const output = "out/web";
await mkdir(output, { recursive: true });
await cp("app/public", output, { recursive: true });
await copyFile(
  "node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2",
  output + "/manrope.woff2",
);
await copyFile("docs/icon.png", output + "/logo.png");
const notices = [await readFile("LICENSE", "utf8")];
for (const pkg of [
  "react",
  "react-dom",
  "scheduler",
  "js-md5",
  "lucide-react",
  "@fontsource-variable/manrope",
]) {
  const license = "node_modules/" + pkg + (pkg === "js-md5" ? "/LICENSE.txt" : "/LICENSE");
  notices.push(pkg + "\n" + (await readFile(license, "utf8")));
}
await writeFile(output + "/licenses.txt", notices.join("\n\n"));
const options = {
  entryPoints: ["app/src/main.tsx"],
  outfile: output + "/app.js",
  bundle: true,
  minify: !serve,
  target: ["safari17", "chrome112", "firefox115"],
  format: "iife",
  external: ["*.woff2"],
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  charset: "utf8",
  legalComments: "inline",
};
if (serve) {
  const ctx = await context(options);
  await ctx.watch();
  const { port } = await ctx.serve({ host: "127.0.0.1", port: 4173, servedir: output });
  console.log("LyraBay preview at http://127.0.0.1:" + port);
} else {
  await build(options);
  const files = (await readdir(output)).filter((f) => f !== "sw.js").sort();
  const hash = createHash("sha256");
  for (const file of files) hash.update(await readFile(output + "/" + file));
  const code = await readFile("app/sw.js", "utf8");
  hash.update(code);
  await writeFile(
    output + "/sw.js",
    code.replace("__FILES__", JSON.stringify(files)).replace("__REV__", hash.digest("hex").slice(0, 12)),
  );
  console.log("Built LyraBay in " + output);
}
