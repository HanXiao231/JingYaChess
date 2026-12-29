import test from "node:test";
import assert from "node:assert/strict";
import {
  start,
  duplicate,
  control,
  here,
  advance,
  step,
  finish,
  mirror,
  fenOf,
} from "../src/lecture-core.mjs";
import { position, question, insertLine } from "../src/puzzle-core.mjs";
import { parseSquare as sq } from "chessops/util";
import { destinations } from "../src/game.mjs";
const fen = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";
test("Lecture answers, branch selection, comparison and isolated ink", () => {
  const q = question();
  insertLine(fen, q.root, [], "O-O O-O-O");
  insertLine(fen, q.root, [], "O-O-O O-O");
  const row = { fen, body: JSON.stringify({ questions: [q] }) };
  const b = start(row),
    other = duplicate(b);
  advance(b, "O-O-O", true);
  assert.equal(here(b).ok, true);
  b.ink.push("a");
  assert.equal(other.ink.length, 0);
  step(other, 1);
  assert.equal(here(other).san, "O-O");
  finish(other);
  assert.equal(here(other).san, "O-O-O");
  step(other, -1);
  assert.equal(here(other).san, "O-O");
  assert.equal(other.show, false);
  assert.equal(mirror(row).answer, "O-O O-O-O");
  assert.equal(
    JSON.parse(mirror(row).body).questions[0].root.children.length,
    2,
  );
});
test("Classroom keeps incorrect position and offers manual rewind", () => {
  const b = start({ fen, answer: "O-O" });
  advance(b, "Ra2", true);
  assert.equal(here(b).ok, false);
  assert.notEqual(fenOf(b), fen);
  step(b, -1);
  assert.equal(fenOf(b), fen);
});
test("Board control includes pinned pieces without illegal moves", () => {
  const p = position("4r1k1/8/8/8/8/8/4R2n/4K3 w - - 0 1");
  const from = sq("e2");
  assert.equal(control(p, "links", from).get(sq("h2")), "danger");
  assert.equal(control(p, "links", from).get(sq("e1")), "guard");
  assert.ok(!destinations(p, from).includes(sq("h2")));
  assert.equal(control(p, "lines").get(from), "danger");
  assert.ok(control(p, "attack").has(from));
  assert.ok(control(p, "king").size);
  assert.equal(control(p, "off").size, 0);
  assert.ok(
    control(position("1r3k2/8/8/4N3/8/8/8/4K3 w - - 0 1"), "fork").has(
      sq("d7"),
    ),
  );
});
test("Reflected solutions preserve en passant and underpromotion", () => {
  for (const row of [
    { fen: "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2", answer: "exd6" },
    { fen: "4k3/P7/8/8/8/8/8/4K3 w - - 0 1", answer: "a8=N" },
  ]) {
    const copy = mirror(mirror(row));
    assert.equal(copy.fen, row.fen);
    assert.equal(copy.answer, row.answer);
  }
});
