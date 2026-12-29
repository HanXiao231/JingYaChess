// Build recognition profiles from local reference assets for the offline classifier.
import { smooth, printed } from "../src/printboard.mjs";
import fs from "node:fs";
import { PNG } from "pngjs";
import { Resvg } from "@resvg/resvg-js";
import { locate } from "../src/locate.mjs";
import { tile } from "../src/recognize.mjs";
import { profile, augment } from "../src/profiles.mjs";
const read = (n) => fs.readFileSync(".build/refs/" + n);
const styles = [];
for (const set of "cburnett merida rhosgfx chessnut fantasy spatial celtic mpchess kiwen-suwi firi".split(
  " ",
)) {
  const samples = [];
  for (const c of "wb")
    for (const p of "KQRBNP") {
      const svg = read(set + "-" + c + p + ".svg");
      const { pixels, width, height } = new Resvg(svg, {
        fitTo: { mode: "width", value: 96 },
        font: { loadSystemFonts: false },
      }).render();
      for (const bg of [230, 155, 100]) {
        const data = Uint8ClampedArray.from(
          pixels,
          (v, i) => v + bg * (1 - pixels[(i & ~3) + 3] / 255),
        );
        samples.push({
          code: c === "w" ? p : p.toLowerCase(),
          sample: tile({ width, height, data }, { size: 768, x: 0, y: 0 }, 0),
        });
      }
    }
  styles.push(profile("Lichess · " + set, samples));
}
const manifest = JSON.parse(fs.readFileSync(".build/manifest.json"));
for (const [name, file] of [
  ["Chess.com · 绿盘", "chesscom-italian-white.png"],
  ["Horsey", "lichess-italian-horsey.png"],
  ["黑白斜纹", "fen2image-italian.png"],
  ["灰阶视频棋盘", "whole-screen-two-boards.png"],
  ["浅蓝棋盘", "pale-blue-tds-board.png"],
]) {
  const raw = PNG.sync.read(read(file)),
    box = locate(raw),
    image = printed(raw, box) ? smooth(raw, box) : raw;
  const codes = manifest[file].fen
    .replaceAll("/", "")
    .replace(/[1-8]/g, (n) => ".".repeat(+n));
  const samples = [...codes].flatMap((code, i) =>
    code === "." ? [] : [{ code, sample: tile(image, box, i) }],
  );
  styles.push(profile(name, augment(samples)));
}
fs.writeFileSync("model/styles.json", JSON.stringify(styles));
