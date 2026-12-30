import test from "node:test";
import assert from "node:assert/strict";
import { layout, presets } from "../src/worksheet.mjs";
import {
  arrange,
  conflict,
  numberLabel,
  readOverrides,
} from "../src/arrange.mjs";
import { exchange, readSheet } from "../src/exchange.mjs";
import starter from "../src/starter.json" with { type: "json" };
const opts = {
  ...presets.classic,
  free: true,
  coords: true,
  numbering: "page",
  startNo: 5,
  grids: [{ rows: 2, cols: 2, heading: "示范" }],
  blocks: [
    {
      dx: 3,
      dy: 2,
      locked: true,
      orientation: "black",
      lines: 2,
      scale: 75,
      instruction: "注意将军",
    },
  ],
};
const calculate = (o) =>
  arrange(
    layout(13, o),
    o,
    Array.from({ length: 13 }, () => ({ prompt: "", answer: "" })),
  );
test("Per-page overrides, local numbering and repeated copies", () => {
  const l = calculate(opts);
  assert.deepEqual(
    l.pages.map((p) => p[0].cells.length),
    [4, 6, 3],
  );
  assert.equal(numberLabel(opts, 4, l.placements[4].local, 57), "05");
  assert.equal(l.placements[0].orientation, "black");
  assert.equal(l.placements[0].lines, 2);
  assert.equal(conflict(l), 0);
  const copies = calculate({ ...opts, copies: 2, landscape: true });
  assert.equal(
    copies.pages[0][1].cells[0].x - copies.pages[0][0].cells[0].x,
    148.5,
  );
});
test("Positions outside margins and overlapping blocks are rejected", () => {
  assert.equal(conflict(calculate({ ...opts, blocks: [{ dx: 40 }] })), 1);
  assert.equal(conflict(calculate({ ...opts, blocks: [{ dy: -90 }] })), 1);
  assert.throws(() => readOverrides("blocks", [{ dx: "2mm" }]));
  assert.throws(() => readOverrides("grids", [{ cols: 0 }]));
});
test("JYWS round-trip includes only approved page and block settings", () => {
  const o = {
    ...opts,
    teacher: true,
    blocks: [{ ...opts.blocks[0], private: "omit" }],
  };
  const rows = starter.slice(0, 3);
  const output = exchange("jyws", rows, [], o, false, "");
  assert.ok(!new TextDecoder().decode(output).includes("omit"));
  const { options } = readSheet(new TextDecoder().decode(output), opts);
  assert.deepEqual(options.blocks, opts.blocks);
  assert.deepEqual(options.grids, opts.grids);
});
