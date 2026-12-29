import { test } from "node:test";
import assert from "node:assert/strict";
import { INITIAL_FEN as f } from "chessops/fen";
import { position, insertLine, question } from "../src/puzzle-core.mjs";
import { grade, forced, engineGrade } from "../src/judging.mjs";
test("Strict, multi, error, target and teacher decisions stay separate", () => {
  const p = position(f),
    { root } = question();
  for (const m of ["e4", "d4", "a4"]) insertLine(f, root, [], m);
  root.children[2].correct = false;
  assert.equal(grade(p, root, "d4", { mode: "strict" }).ok, false);
  assert.equal(grade(p, root, "d4", { mode: "multi" }).ok, true);
  assert.equal(grade(p, root, "a4", { mode: "multi" }).ok, false);
  assert.equal(
    grade(p, root, "Nf3", { mode: "goal", goal: "reach", target: "f3" }).ok,
    true,
  );
  assert.equal(grade(p, root, "Nf3", { mode: "teacher" }).ok, null);
  assert.equal(
    grade(p, root, "e4", { mode: "goal", goal: "mate", limit: 2 }).ok,
    false,
  );
  assert.equal(
    grade(p, root, "e4", { mode: "goal", goal: "material" }).ok,
    false,
  );
  assert.equal(forced(p, "white", 3, { nodes: 0 }), null);
});
test("Reject stalemate and non-forcing lines, accept short mates", () => {
  const p = position("8/8/8/8/8/3Q1K2/8/4k3 w - - 0 1");
  assert.equal(
    grade(p, null, "Qe2#", { mode: "goal", goal: "mate", limit: 2 }).ok,
    true,
  );
  assert.equal(
    forced(position("k7/2Q5/2K5/8/8/8/8/8 b - - 0 1"), "white", 1),
    false,
  );
});
test("UCI scores use centipawns from the same side and depth", () => {
  const results = [
    { kind: "cp", depth: 15, value: -20, pv: ["a"] },
    { kind: "cp", depth: 15, value: -50, pv: ["b"] },
  ];
  assert.equal(engineGrade(results, "b", 0.3), true);
  assert.equal(engineGrade(results, "b", 0.1), false);
  assert.equal(engineGrade(results, "c", 0), null);
  results[1].depth = 12;
  assert.equal(engineGrade(results, "b", 1), null);
});
