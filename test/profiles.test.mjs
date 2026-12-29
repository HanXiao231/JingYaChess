import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { valid } from "../src/profiles.mjs";
import { indexOpenings, endNode } from "../src/analysis-core.mjs";
import { Study } from "../src/game.mjs";
test("offline profiles contain complete sets and reject damaged data", () => {
  const styles = JSON.parse(fs.readFileSync("model/styles.json"));
  assert.equal(styles.length, 15);
  assert.ok(styles.every(valid));
  assert.equal(
    valid({ ...styles[0], features: styles[0].features.slice(1, 2) }),
    false,
  );
  assert.equal(valid({ name: "a", features: [null] }), false);
  styles[0].features[0][1][0] = Infinity;
  assert.equal(valid(styles[0]), false);
});
test("opening names and transposed position index", () => {
  const rows = fs.readFileSync("openings/all.tsv", "utf8");
  const zh = JSON.parse(fs.readFileSync("openings/zh.json"));
  for (const row of rows.split(/\r?\n/)) {
    const [eco, name] = row.split("\t");
    if (eco && eco !== "eco") assert.ok(zh[name.split(":")[0]], name);
  }
  const positions = JSON.parse(fs.readFileSync("openings/positions.json"));
  const game = endNode(Study.load("1. Nf3 d5 2. d4 *"));
  const query = indexOpenings("D02\tDemo\t1. d4 d5 2. Nf3", positions);
  assert.equal(query(game)?.transposed, true);
  assert.ok(!query(endNode(Study.load("1. d4 d5 2. Nf3 *")))?.transposed);
});
