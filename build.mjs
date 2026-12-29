import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import { Resvg } from "@resvg/resvg-js";
import pngToIco from "png-to-ico";
import { rcedit } from "rcedit";
import { mark } from "./src/pieces.mjs";
const dest = "release/静雅棋境-0.5.0";
const out = dest + "/resources/app";
if (process.argv.includes("--dist")) {
  fs.cpSync(".build/sf19/stockfish", dest + "/engine", { recursive: true });
  fs.cpSync(".build/electron", dest, {
    recursive: true,
    filter: (s) => !s.endsWith("default_app.asar"),
  });
}
fs.mkdirSync(out, { recursive: true });
fs.cpSync("model", dest + "/model", { recursive: true });
fs.copyFileSync("src/index.html", out + "/index.html");
fs.copyFileSync("src/class.css", out + "/class.css");
fs.copyFileSync("src/style.css", out + "/style.css");
for (const f of [
  "engine.cjs",
  "src/analysis.css",
  "src/scan.css",
  "main.cjs",
  "storage.cjs",
  "src/books.css",
  "preload.cjs",
])
  fs.copyFileSync(f, out + "/" + path.basename(f));
fs.writeFileSync(
  out + "/package.json",
  JSON.stringify({
    name: "jingya-chess",
    productName: "静雅棋境",
    main: "main.cjs",
    version: "0.5.0",
  }),
);
await build({
  entryPoints: ["src/app.mjs"],
  bundle: true,
  outfile: out + "/bundle.js",
  loader: { ".tsv": "text", ".pgn": "text" },
  legalComments: "eof",
});
const png = new Resvg(mark, { fitTo: { mode: "width", value: 256 } })
  .render()
  .asPng();
fs.writeFileSync(out + "/icon.ico", await pngToIco(png));
if (process.argv.includes("--dist")) {
  const exe = dest + "/静雅棋境.exe";
  fs.renameSync(dest + "/electron.exe", exe);
  await rcedit(path.resolve(exe), {
    icon: path.resolve(out + "/icon.ico"),
    "version-string": {
      ProductName: "静雅棋境",
      FileDescription: "静雅棋境 · 国际象棋教学",
      OriginalFilename: "静雅棋境.exe",
      CompanyName: "ChessRealm",
    },
    "product-version": "0.5.0",
    "file-version": "0.5.0",
  });
}
fs.cpSync("examples", dest + "/示例棋谱", { recursive: true });
for (const [name, lic] of Object.entries({
  dompurify: "dompurify/LICENSE",
  chessops: "chessops/LICENSE.txt",
  result: "@badrap/result/LICENSE",
  lucide: "lucide/LICENSE",
}))
  fs.copyFileSync("node_modules/" + lic, out + "/" + name + "-LICENSE.txt");
if (fs.existsSync("使用说明.md"))
  fs.copyFileSync("使用说明.md", dest + "/使用说明.txt");
for (const f of ["COPYING.txt", "revision.txt"])
  fs.copyFileSync("openings/" + f, out + "/openings-" + f);
