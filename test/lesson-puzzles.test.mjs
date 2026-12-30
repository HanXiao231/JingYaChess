import test from "node:test";
import assert from "node:assert/strict";
import { Study, fen } from "../src/game.mjs";
import {
  origin,
  draft,
  extend,
  restore,
  portable,
  resolve,
} from "../src/lesson-puzzles.mjs";
const game = () => Study.load("1. e4 e5 (1... c5 2. Nf3 d6) 2. Bc4 *");
test("Capture exact side line and strip private data", () => {
  const s = game(),
    n = s.root.children[0].children[1];
  const item = draft(n, ["Nf3", "Nc3"]);
  item.private = "secret";
  const v = portable({ body: JSON.stringify(item), fen: item.fen });
  assert.equal(v.fen, fen(n.pos));
  assert.equal(v.questions[0].root.children.length, 2);
  assert.ok(!JSON.stringify(v).includes("secret"));
  assert.equal(restore(v, -1).answer, v.answer);
  assert.throws(() => draft(n, ["e4"]));
});
test("Preview, append once, retain cursor and reject stale routes", () => {
  const s = game(),
    n = s.root.children[0].children[1],
    r = origin(n),
    before = s.pgn(),
    at = s.at;
  assert.equal(extend(s, r, ["Nc3"]), 1);
  assert.equal(s.pgn(), before);
  assert.equal(extend(s, r, ["Nc3"], true), 1);
  assert.equal(extend(s, r, ["Nc3"]), 0);
  assert.equal(s.at, at);
  assert.equal(n.children[0].data.san, "Nf3");
  s.promote(n);
  assert.throws(() => resolve(s, r));
});
