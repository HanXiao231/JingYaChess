import test from "node:test";
import assert from "node:assert/strict";
import { caption, matches } from "../src/topics.cjs";
test("Intersect category, phase and mate length, and accept either selected motif", () => {
  const selected = new Set([
    "tactical",
    "middlegame",
    "mateIn2",
    "pin",
    "fork",
  ]);
  for (const s of [
    "fork middlegame mateIn2",
    "中局、两步杀、牵制",
    "中局 二步杀 双击",
  ])
    assert(matches(s, "", selected));
  for (const s of [
    "pin middlegame mateIn3",
    "pin endgame mateIn2",
    "mateIn2 middlegame skewer",
    "fork middlegame",
  ])
    assert(!matches(s, "", selected));
  assert(!matches("middlegame", "Qf2+ Kh3 Rh1#", new Set(["mateIn2"])));
});
test("Only public topics and explicit worksheet labels reach captions", () => {
  const row = {
    body: JSON.stringify({
      tags: "pin mateIn2",
      private: "private",
      answer: "secret",
    }),
  };
  assert.equal(caption(row, false), "二步杀");
  assert.equal(caption(row, false, "motif"), "牵制");
  assert.equal(caption(row, true), "Mate in 2");
  assert.equal(caption({ ...row, printLabel: "专项" }, false), "专项");
  assert.equal(caption({ ...row, printLabel: "专项" }, false, "off"), "");
  assert.equal(
    caption({ body: JSON.stringify({ tags: "confidential" }) }, false),
    "",
  );
});
