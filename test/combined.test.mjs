import test from "node:test";
import assert from "node:assert/strict";
import { caption } from "../src/topics.cjs";
import { position } from "../src/puzzle-core.mjs";
import { grade, gradingMode, setGrading } from "../src/judging.mjs";
test("Combined captions rely on explicit public tags only", () => {
  const row = { meta: '{"tags":"capturingDefender mateIn2"}' };
  assert.equal(caption(row, false, "combined"), "消除防御·二步杀");
  assert.equal(caption(row, true, "combined"), "Remove defender · Mate in 2");
  assert.equal(caption({ ...row, printLabel: "A" }, false, "combined"), "A");
  assert.equal(caption({ ...row, printLabel: "A" }, false, "off"), "");
  for (const [tags, want] of [
    ["fork", "双击"],
    ["mateIn1", "一步杀"],
    ["middlegame", ""],
  ])
    assert.equal(
      caption(
        { meta: JSON.stringify({ tags }), answer: "Qh7#" },
        false,
        "combined",
      ),
      want,
    );
});
test("Attacks, undefended targets and guards after a move", () => {
  const verify = (rank, goal, target) =>
    grade(
      position("4k3/" + rank + "/8/8/3p4/8/4P3/4K1N1 w - - 0 1"),
      null,
      "Nf3",
      { mode: "goal", goal, target },
    ).ok;
  assert.equal(verify("8", "attack", "d4"), true);
  assert.equal(verify("8", "loose", "d4"), true);
  assert.equal(verify("3r4", "loose", "d4"), false);
  assert.equal(verify("8", "guard", "e2"), false);
  assert.equal(verify("8", "guard", ""), null);
  assert.equal(
    grade(position("4k3/8/8/8/3P4/8/8/4K1N1 w - - 0 1"), null, "Nf3", {
      mode: "goal",
      goal: "guard",
      target: "d4",
    }).ok,
    true,
  );
});
test("Local basket overrides and type preferences are reversible", () => {
  let value;
  const store = { getItem: () => value, setItem: (k, v) => (value = v) };
  const get = () =>
    gradingMode({ id: 1, category: "lichess" }, { mode: "multi" }, store);
  setGrading(["type:lichess"], "teacher", store);
  assert.equal(get(), "teacher");
  setGrading(["id:1", "id:2"], "strict", store);
  assert.equal(get(), "strict");
  setGrading(["id:1"], null, store);
  assert.equal(get(), "teacher");
});
import {
  distribute,
  answerRows,
  checkNotes,
  conflict,
} from "../src/arrange.mjs";
import { cleanTemplate } from "../src/exchange.mjs";
import { lesson } from "../src/handout.mjs";
import starter from "../src/starter.json" with { type: "json" };
import { editableBoard } from "../src/word.mjs";
test("Handouts inherit combined labels and honor the privacy switch", () => {
  const row = { ...starter[0], meta: JSON.stringify({ tags: "fork mateIn1" }) };
  assert.match(lesson(row, 0, { labelMode: "combined" }).title, /双击·一步杀/);
  assert.match(
    lesson(row, 0, { labelMode: "combined", english: true }).title,
    /Fork · Mate in 1/,
  );
  assert.doesNotMatch(
    lesson(row, 0, { labelMode: "combined", showLabels: false }).title,
    /双击|一步杀/,
  );
});
test("Spacing respects unequal widths, locks and page boundaries", () => {
  const a = [0, 15, 50].map((x, index) => ({
    index,
    x,
    w: index === 1 ? 20 : 10,
    page: 0,
  }));
  assert.deepEqual(distribute(a, [2, 1, 0], "x"), [
    [0, 0],
    [1, 5],
    [2, 0],
  ]);
  a[1].locked = true;
  assert.throws(() => distribute(a, [0, 1, 2], "x"));
  a[1].locked = false;
  a[1].page = 1;
  assert.throws(() => distribute(a, [0, 1, 2], "x"));
});
test("No free text leaks into reusable template files", () => {
  const defaults = {
    response: "lines",
    title: "test",
    card: false,
    notes: [],
    blocks: [],
    grids: [],
    breaks: [],
  };
  const saved = cleanTemplate(
    {
      ...defaults,
      blocks: [{ response: "judge", instruction: "private" }],
      grids: [{ heading: "private" }],
      notes: [{ text: "private" }],
      title: "private",
      answer: "private",
    },
    defaults,
  );
  assert.doesNotMatch(JSON.stringify(saved), /private/);
  assert.equal(saved.blocks[0].response, "judge");
  assert.throws(() => cleanTemplate({ response: "<script>" }, defaults));
});
test("Answer cards preserve move numbering without supplying moves", () => {
  assert.deepEqual(answerRows("moves", 2, true), [
    "1...   __________",
    "2.   ______   ______",
  ]);
  assert.equal(answerRows("judge", 3).length, 1);
  assert.equal(answerRows("choice", 0).length, 0);
});
test("Free notes are bounded and checked against board rectangles", () => {
  const note = { page: 0, x: 20, y: 20, w: 60, h: 10, text: "A" };
  assert.throws(() => checkNotes([{ ...note, x: -1 }]));
  const l = {
    pages: [
      [{ x: 0, y: 0, w: 100, h: 100, cells: [{ x: 20, y: 28, w: 40, h: 30 }] }],
    ],
    notes: checkNotes([note]),
    margin: 5,
    header: 10,
    footer: 0,
  };
  assert.equal(conflict(l), 1);
  l.notes[0].y = 70;
  assert.equal(conflict(l), 0);
});
test("Word symbols use all 64 cells and reverse board coordinates", () => {
  const item = { board: "k7/8/8/8/8/8/8/7K", black: true },
    o = { light: "#ffffff", dark: "#abcdef" };
  const xml = editableBoard(item, "solver", 60, o);
  assert.equal(xml.match(/<w:tc>/g).length, 64);
  assert.ok(xml.indexOf("♔") < xml.indexOf("♚"));
});
