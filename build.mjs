// Assemble a versioned Windows build without overwriting local teaching data.
import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import { Resvg } from "@resvg/resvg-js";
import pngToIco from "png-to-ico";
import { rcedit } from "rcedit";
import { mark } from "./src/pieces.mjs";
import catalog from "./tactics.cjs";
const { version } = JSON.parse(fs.readFileSync("package.json", "utf8"));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error("Invalid version");
const dest = process.env.JY_BUILD_DIR || "release/静雅棋境-" + version;
if (["本地数据", "棋谱库"].some((dir) => fs.existsSync(path.join(dest, dir))))
  throw Error("请用干净的新版本目录构建，避免混入已有备课数据");
const out = dest + "/resources/app";
if (process.argv.includes("--dist")) {
  fs.cpSync(".build/sf19/stockfish", dest + "/engine", { recursive: true });
  fs.cpSync(".build/electron", dest, {
    recursive: true,
    filter: (s) => !s.endsWith("default_app.asar"),
  });
}
fs.mkdirSync(out + "/src", { recursive: true });
fs.copyFileSync("src/share.cjs", out + "/src/share.cjs");
fs.copyFileSync("src/topics.cjs", out + "/src/topics.cjs");
fs.copyFileSync("src/prep.cjs", out + "/src/prep.cjs");
fs.copyFileSync("src/plan.cjs", out + "/src/plan.cjs");
catalog.buildCatalog(out + "/starter.sqlite", [
  ...JSON.parse(fs.readFileSync("src/starter.json", "utf8")),
  ...JSON.parse(fs.readFileSync("src/lichess-base.json", "utf8")),
]);
fs.cpSync("model", dest + "/model", { recursive: true });
const cmapDir = "node_modules/pdfjs-dist/cmaps";
const cmap = Object.fromEntries(
  fs
    .readdirSync(cmapDir)
    .filter((x) => x.endsWith(".bcmap"))
    .map((x) => [
      x.slice(0, -6),
      fs.readFileSync(path.join(cmapDir, x)).toString("base64"),
    ]),
);
fs.writeFileSync(out + "/maps.mjs", "export default " + JSON.stringify(cmap));
fs.copyFileSync(cmapDir + "/LICENSE", out + "/cmaps-LICENSE.txt");
for (const f of ["pdf.min.mjs", "pdf.worker.min.mjs"])
  fs.copyFileSync("node_modules/pdfjs-dist/build/" + f, out + "/" + f);
fs.copyFileSync("src/index.html", out + "/index.html");
fs.copyFileSync("src/class.css", out + "/class.css");
fs.copyFileSync("src/style.css", out + "/style.css");
for (const f of [
  "portable.cjs","care.cjs","bank.cjs","bank-db.cjs","bank-ipc.cjs",
  "engine.cjs","analysis-queue.cjs",
  "src/analysis.css",
  "src/scan.css",
  "src/appearance.css",
  "main.cjs",
  "pgn-ipc.cjs",
  "storage.cjs",
  "print.cjs",
  "tactics.cjs",
  "src/page-text.ps1",
  "src/tactics.css",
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
    version: version,
  }),
);
await build({
  entryPoints:["upgrade.cjs"],platform:"node",bundle:true,outfile:out+"/upgrade.cjs"
});
await build({
  entryPoints: ["src/lichess.mjs"],
  platform: "node",
  bundle: true,
  outfile: out + "/puzzle-core.cjs",
});
await build({
  entryPoints: ["src/pgn-worker.mjs"], bundle: true, outfile: out + "/pgn-worker.js",
});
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
    "product-version": version,
    "file-version": version,
  });
}
fs.cpSync("examples", dest + "/示例棋谱", { recursive: true });
for (const [name, lic] of Object.entries({
  pdfjs: "pdfjs-dist/LICENSE",
  fflate: "fflate/LICENSE",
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

import {createHash} from 'node:crypto';
const resources=['resources/app/starter.sqlite','engine/stockfish-windows-x86-64-universal.exe','model/board.json','model/styles.json'];
fs.writeFileSync(out+'/resources.json', JSON.stringify(Object.fromEntries(resources.filter(f=>fs.existsSync(dest+'/'+f)).map(f=>[f,createHash('sha256').update(fs.readFileSync(dest+'/'+f)).digest('hex')]))));
