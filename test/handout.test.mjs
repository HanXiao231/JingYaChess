import test from "node:test";
import assert from "node:assert/strict";
import { lesson, blocks, figure } from "../src/handout.mjs";
import { insertLine, question } from "../src/puzzle-core.mjs";
import { INITIAL_FEN } from "../src/game.mjs";
import starter from "../src/starter.json" with { type: "json" };
import base from "../src/lichess-base.json" with { type: "json" };
test("A mate includes the actual final position and checked king", () => {
  const section = lesson(starter[0], 0),
    g = section.questions[0].groups[0];
  assert.equal(g.cards.length, 2);
  assert.equal(g.cards[1].king, 4);
  assert.match(g.cards[1].title, /Qe2#.*将死/);
  assert.match(figure(g.cards[1], { orientation: "black" }), /rotate\(/);
  assert.equal(
    lesson(starter[0], 0, { mode: "quick" }).questions[0].groups[0].cards
      .length,
    0,
  );
});
test("Replay alternatives from the fork and keep wrong lines opt-in", () => {
  const q = question();
  insertLine(INITIAL_FEN, q.root, [], "e4 e5 Nf3 Nc6");
  insertLine(INITIAL_FEN, q.root, [], "e4 c5 Nf3");
  insertLine(INITIAL_FEN, q.root, [], "f3 e5 g4 Qh4#");
  q.root.children[1].correct = false;
  q.root.children[0].children[0].key = true;
  q.root.children[0].children[0].note = "Center";
  const row = {
    fen: INITIAL_FEN,
    body: JSON.stringify({ questions: [q], private: "PRIVATE" }),
  };
  const main = lesson(row, 0);
  assert.equal(main.questions[0].groups.length, 2);
  const [a, b] = main.questions[0].groups;
  assert.equal(a.moves[0].after, b.moves[0].before);
  assert.equal(b.moves[0].text, "1... c5");
  assert.equal(a.cards.length, 4);
  assert.doesNotMatch(JSON.stringify(main), /PRIVATE|Qh4/);
  const both = lesson(row, 0, { lines: "errors", mode: "pair", english: true });
  assert.equal(both.questions[0].groups[2].wrong, true);
  assert.equal(both.questions[0].groups[2].cards.length, 8);
  assert.equal(both.questions[0].groups[2].moves.at(-1).state, "Checkmate");
  assert.doesNotMatch(
    JSON.stringify(lesson(row, 0, { notes: false })),
    /Center/,
  );
  assert.equal(
    lesson(row, 0, { lines: "first" }).questions[0].groups[0].moves.length,
    1,
  );
  assert.ok(blocks([both], { mode: "pair" }).some((x) => x.kind === "error"));
});
test("Castling arrow and UCI point to the king destination", () => {
  const row = { fen: "4k3/8/8/8/8/8/8/4K2R w K - 0 1", answer: "O-O" };
  const g = lesson(row, 0, { notation: "uci" }).questions[0].groups[0];
  assert.equal(g.moves[0].text, "1. e1g1");
  assert.deepEqual(g.cards[0].arrow, [4, 6]);
});
test("All 10,000 packaged solutions replay from the printed position", () => {
  for (const row of [...starter, ...base]) {
    const g = lesson(row, 0).questions[0].groups[0];
    assert.equal(g.moves.length, row.answer.split(" ").length, String(row.id));
  }
});
test("Geometric coverage includes defenders and rotated coordinates", () => {
  const group = lesson(starter[0], 0, { coverage: true }).questions[0]
    .groups[0];
  const last = group.cards.at(-1);
  assert.ok(last.defenders.includes(21));
  assert.ok(last.attackers.includes(4));
  assert.match(figure(last, { orientation: "black" }), /#1864ac/);
});
test("Black-first handout starts at one even for an advanced game", () => {
  const item = lesson(
    {
      fen: INITIAL_FEN.replace(" w ", " b ").replace("0 1", "0 42"),
      answer: "e5 Nf3",
    },
    0,
  );
  assert.deepEqual(
    item.questions[0].groups[0].moves.map((m) => m.text),
    ["1... e5", "2. Nf3"],
  );
});
test("Handout groups paired moves like a printed key", () => {
  const item = lesson({ fen: INITIAL_FEN, answer: "e4 e5 Nf3 Nc6" }, 0);
  const moves = blocks([item], { mode: "quick" }).find(
    (x) => x.kind === "moves",
  );
  assert.match(moves.text, /1\. e4\s+e5\s+2\. Nf3\s+Nc6/);
});
