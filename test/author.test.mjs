import { test } from "node:test";
import assert from "node:assert/strict";
import { INITIAL_FEN as f } from "chessops/fen";
import {
  question,
  makeRecord,
  insertLine,
  follow,
  fromPGN,
  mainLine,
} from "../src/puzzle-core.mjs";
test("Illegal setups and illegal suffixes never enter the formal tree", () => {
  const q = question();
  for (const fen of [
    "8/8/8/8/8/8/8/8 w - - 0 1",
    "k7/8/8/8/8/8/4K3/6K1 w - - 0 1",
    "k7/8/8/8/8/8/4K3/R7 w - - 0 1",
  ])
    assert.throws(() => makeRecord({ fen, questions: [q] }));
  assert.throws(() => insertLine(f, q.root, [], "e4 e5 a1a8"), /#3/);
  assert.equal(q.root.children.length, 0);
});
test("Multiple questions, SAN, UCI and nested PGN branches round trip", () => {
  const a = question(),
    b = question();
  insertLine(f, a.root, [], "1.e4 e7e5 Nf3");
  insertLine(f, a.root, [0], "c5 Nf3");
  insertLine(f, b.root, [], "d4");
  assert.equal(mainLine(a.root), "e4 e5 Nf3");
  const doc = makeRecord({ fen: f, questions: [a, b] });
  assert.equal(mainLine(doc.questions[1].root), "d4");
  const p = fromPGN("1. e4 e5 (1... c5 2. Nf3 (2. Nc3)) 2. Nf3 *", 1);
  assert.equal(follow(p.fen, p.root, [1, 1]).node.san, "Nc3");
  assert.throws(() => fromPGN("1. e4 *", 2));
});
