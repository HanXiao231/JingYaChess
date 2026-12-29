// Package only the project's own artwork. No screenshots or network training.
import { Resvg } from "@resvg/resvg-js";
import { piece } from "./src/pieces.mjs";
import fs from "node:fs";
const templates = [];
for (const color of ["white", "black"])
  for (const [letter, role] of Object.entries({
    k: "king",
    q: "queen",
    r: "rook",
    b: "bishop",
    n: "knight",
    p: "pawn",
  })) {
    for (let style = 0; style < 4; style++)
      for (const scale of [0.91, 1, 1.08]) {
        const body = piece({ role, color }, style)
          .replace(
            "<svg ",
            '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" ',
          )
          .replace(
            "<g fill=",
            '<g transform="translate(32 32) scale(' +
              scale +
              ') translate(-32 -32)" fill=',
          );
        const { pixels } = new Resvg(body, {
          font: { loadSystemFonts: false },
        }).render();
        const buf = Buffer.alloc(24 * 24 * 2);
        for (let i = 0; i < 576; i++) {
          let a = 0,
            y = 0;
          for (let j = 0; j < 16; j++) {
            const k =
              ((Math.floor(i / 24) * 4 + (j >> 2)) * 96 +
                (i % 24) * 4 +
                (j % 4)) *
              4;
            a += pixels[k + 3];
            y +=
              ((pixels[k] * 0.299 +
                pixels[k + 1] * 0.587 +
                pixels[k + 2] * 0.114) *
                pixels[k + 3]) /
              255;
          }
          buf[i * 2] = Math.round(a / 16);
          buf[i * 2 + 1] = Math.round(y / 16);
        }
        templates.push([
          color === "white" ? letter.toUpperCase() : letter,
          buf.toString("base64"),
        ]);
      }
  }
fs.mkdirSync("model", { recursive: true });
fs.writeFileSync("model/board.json", JSON.stringify({ version: 1, templates }));
