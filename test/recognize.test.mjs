import test from "node:test";
import assert from "node:assert/strict";
import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs";
import { piece } from "../src/pieces.mjs";
import { locate } from "../src/locate.mjs";
import {
  calibrate,
  loadTemplates,
  recognize,
  arrangement,
} from "../src/recognize.mjs";
const templates = loadTemplates(
  JSON.parse(fs.readFileSync("model/board.json", "utf8")),
);
const fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR";
function sample(style, flipped, size, colors) {
  const cell = size / 8,
    x0 = 97,
    y0 = 52;
  const board = fen.replaceAll("/", "").replaceAll("8", "........");
  let svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    (size + 275) +
    '" height="' +
    (size + 107) +
    '"><rect width="100%" height="100%" fill="#282933"/>';
  for (let i = 0; i < 64; i++) {
    const x = i % 8,
      y = i >> 3,
      c = board[flipped ? 63 - i : i];
    svg +=
      '<g transform="translate(' +
      (x0 + cell * x) +
      " " +
      (y0 + cell * y) +
      ") scale(" +
      cell / 64 +
      ')"><rect width="64" height="64" fill="' +
      colors[(x + y) % 2] +
      '"/>';
    if (c !== ".")
      svg += piece(
        {
          role: {
            k: "king",
            q: "queen",
            r: "rook",
            b: "bishop",
            n: "knight",
            p: "pawn",
          }[c.toLowerCase()],
          color: c.toLowerCase() === c ? "black" : "white",
        },
        style,
      )
        .replace(/^<svg[^>]+>/, "")
        .replace("</svg>", "");
    svg += "</g>";
  }
  const rendered = new Resvg(svg + "</svg>", {
    font: { loadSystemFonts: false },
  }).render();
  return {
    width: rendered.width,
    height: rendered.height,
    data: rendered.pixels,
  };
}
test("synthetic Jingya boards with borders, four piece sets, rotation and monochrome", () => {
  for (let i = 0; i < 4; i++) {
    const flip = i % 2 === 1;
    const image = sample(
      i,
      flip,
      320 + 72 * i,
      [
        ["#fff", "#b6b6b6"],
        ["#ebecd0", "#739553"],
        ["#f0d9b5", "#b58863"],
        ["#dce9fa", "#7d91ae"],
      ][i],
    );
    const box = locate(image);
    assert.ok(
      Math.abs(box.x - 97) < 2 && Math.abs(box.y - 52) < 2 && !box.uncertain,
    );
    assert.equal(arrangement(recognize(image, box, templates), flip), fen);
  }
});
test("low contrast image prompts manual crop, invalid resources rejected", () => {
  const blank = {
    width: 160,
    height: 128,
    data: new Uint8ClampedArray(160 * 128 * 4).fill(243),
  };
  assert.ok(locate(blank).uncertain);
  assert.throws(() => loadTemplates({ version: 1, templates: [["k", "123"]] }));
  assert.throws(() => recognize(blank, { size: 200, x: 0, y: 0 }, templates));
});
test("custom sample works on a different rendering size and reversed view", () => {
  const colors = ["#ddfada", "#5e937e"];
  const source = sample(1, true, 400, colors),
    target = sample(1, false, 560, colors);
  const calibration = calibrate(source, locate(source), true);
  assert.equal(calibration.length, 32);
  assert.equal(
    arrangement(recognize(target, locate(target), calibration)),
    fen,
  );
  assert.throws(() =>
    calibrate(
      { width: 120, height: 120, data: new Uint8Array(120 * 120 * 4) },
      { x: 0, y: 0, size: 120 },
      false,
    ),
  );
});
