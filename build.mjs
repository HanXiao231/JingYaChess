import fs from "node:fs";
import path from "node:path";
import { build } from "esbuild";
import { Resvg } from "@resvg/resvg-js";
import pngToIco from "png-to-ico";
import { rcedit } from "rcedit";
import { mark } from "./src/pieces.mjs";
const dest = "release/棋境-0.2.0";
const out = dest + "/resources/app";
if (process.argv.includes("--dist")) {
  fs.cpSync(".build/electron", dest, {
    recursive: true,
    filter: (s) => !s.endsWith("default_app.asar"),
  });
}
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync("src/index.html", out + "/index.html");
fs.copyFileSync("src/class.css", out + "/class.css");
fs.copyFileSync("src/style.css", out + "/style.css");
for (const f of ["main.cjs", "preload.cjs"]) fs.copyFileSync(f, out + "/" + f);
fs.writeFileSync(
  out + "/package.json",
  JSON.stringify({
    name: "chessrealm",
    productName: "棋境",
    main: "main.cjs",
    version: "0.2.0",
  }),
);
await build({
  entryPoints: ["src/app.mjs"],
  bundle: true,
  outfile: out + "/bundle.js",
  loader: { ".pgn": "text" },
  legalComments: "eof",
});
const png = new Resvg(mark, { fitTo: { mode: "width", value: 256 } })
  .render()
  .asPng();
fs.writeFileSync(out + "/icon.ico", await pngToIco(png));
if (process.argv.includes("--dist")) {
  const exe = dest + "/棋境.exe";
  fs.renameSync(dest + "/electron.exe", exe);
  await rcedit(path.resolve(exe), {
    icon: path.resolve(out + "/icon.ico"),
    "version-string": {
      ProductName: "棋境",
      FileDescription: "棋境 · 国际象棋教学",
      OriginalFilename: "棋境.exe",
      CompanyName: "ChessRealm",
    },
    "product-version": "0.2.0",
    "file-version": "0.2.0",
  });
}
fs.cpSync("examples", dest + "/示例棋谱", { recursive: true });
for (const [name, lic] of Object.entries({
  chessops: "chessops/LICENSE.txt",
  result: "@badrap/result/LICENSE",
  lucide: "lucide/LICENSE",
}))
  fs.copyFileSync("node_modules/" + lic, out + "/" + name + "-LICENSE.txt");
if (fs.existsSync("使用说明.md"))
  fs.copyFileSync("使用说明.md", dest + "/使用说明.txt");
