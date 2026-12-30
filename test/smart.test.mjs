import test from "node:test";
import assert from "node:assert/strict";
import {
  estimate,
  weights,
  levelLabel,
  compare,
  fromEngine,
  audit,
} from "../src/smart.mjs";
import { position } from "../src/puzzle-core.mjs";
import { INITIAL_FEN } from "../src/game.mjs";
import starter from "../src/starter.json" with { type: "json" };
const result = (move, value, rank = 1, depth = 12) => ({
  pv: [move],
  rank,
  depth,
  kind: "cp",
  value,
});
test("Teaching levels respect complexity and configurable weights", () => {
  const easy = estimate(starter[0]);
  const rich = {
    fen: INITIAL_FEN,
    answer: "e4 e5 Nf3 Nc6 Bb5 a6",
    tags: "pin",
  };
  assert.ok(estimate(rich).level > easy.level);
  assert.equal(
    estimate(
      rich,
      weights.map(() => 0),
    ).level,
    1,
  );
  assert.match(levelLabel(9), /★★★★★/);
  assert.equal(levelLabel(5, true, "ten"), "Level 5/10");
});
test("Compare a move outside the shortlist at a common depth", async () => {
  const p = position(INITIAL_FEN),
    root = [result("e2e4", 45)];
  const pair = async (moves) => {
    assert.deepEqual(moves, ["e2e4", "a2a3"]);
    return [result("e2e4", 45), result("a2a3", 21, 2)];
  };
  assert.equal((await compare(p, "a3", root, 0.24, pair)).ok, true);
  assert.equal((await compare(p, "a3", root, 0.23, pair)).ok, false);
  assert.equal(
    (
      await compare(p, "a3", root, 0.24, async () => [
        ...root,
        result("a2a3", 23, 2, 9),
      ])
    ).ok,
    null,
  );
  assert.equal((await compare(p, "a3", [], 0, pair)).ok, null);
});
test("An engine draft is replayed and an audit leaves the answer unchanged", async () => {
  const first = { ...result("e2e4", 42), pv: ["e2e4", "e7e5", "g1f3"] };
  const draft = fromEngine(INITIAL_FEN, [first], 3);
  assert.equal(draft.answer, "e4 e5 Nf3");
  const before = JSON.stringify(draft);
  let i = 0;
  const report = await audit(
    draft,
    { tolerance: 0.2 },
    async () => [result(first.pv[i++], 15)],
    () => false,
    () => {},
  );
  assert.deepEqual(
    report.map((r) => r.ok),
    [true, true, true],
  );
  assert.equal(JSON.stringify(draft), before);
  assert.throws(() =>
    fromEngine(INITIAL_FEN, [first, result("d2d4", 40, 2)], 3, true),
  );
  assert.throws(() => fromEngine(INITIAL_FEN, [result("a1a8", 200)], 1));
});
