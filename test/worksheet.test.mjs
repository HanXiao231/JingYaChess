import test from "node:test";
import assert from "node:assert/strict";
import { layout, printable, diagram, presets } from "../src/worksheet.mjs";
import fs from "node:fs";
const row = JSON.parse(fs.readFileSync("src/starter.json"))[0];
test("A4 two-up keeps both sequences identical and respects breaks", () => {
  const l = layout(10, { ...presets.mate2, breaks: [3] });
  assert.deepEqual(
    [l.width, l.height, l.size, l.cutX, l.cutY],
    [297, 210, 63, true, false],
  );
  assert.deepEqual(
    l.pages.map((p) => p[0].cells.length),
    [3, 4, 3],
  );
  for (const [a, b] of l.pages)
    assert.deepEqual(
      a.cells.map((c) => ({ ...c, x: c.x + 148.5 })),
      b.cells,
    );
  assert.throws(() => layout(12, { size: 160 }));
  assert.throws(() => layout(2, { rows: 0 }));
});
test("Student projection excludes all answers, wrong lines, metadata and notes", () => {
  const r = {
    ...row,
    body: JSON.stringify({
      private: "private",
      questions: [
        {
          zh: "题目",
          notes: "notes",
          root: {
            children: [
              { san: "Qe2#" },
              { san: "Qd1", correct: false },
              { san: "Qd2" },
            ],
          },
        },
      ],
    }),
  };
  const student = printable(r);
  assert.deepEqual(Object.keys(student), ["board", "black", "prompts"]);
  assert.deepEqual(student.prompts, ["题目"]);
  assert.deepEqual(printable(r, { teacher: true }).answers, [
    "1. Qe2# (1. Qd2)",
  ]);
  assert.ok(diagram(student).includes(">a</text>"));
  assert.notEqual(diagram(student), diagram(student, { orientation: "black" }));
  assert.throws(() => diagram(student, { dark: '" onload="' }));
});
test("Solutions restart at one and resume the correct side after a variation", () => {
  const key = (row) => printable(row, { teacher: true }).answers[0];
  assert.equal(
    key({ fen: "8/8/8/8/8/8/8/8 b - - 7 36", answer: "e5 Nf3 Nc6 Bb5" }),
    "1... e5 2. Nf3 Nc6 3. Bb5",
  );
  const root = {
    children: [
      {
        san: "e4",
        children: [{ san: "e5", children: [{ san: "Nf3" }] }, { san: "c5" }],
      },
      { san: "d4" },
    ],
  };
  assert.equal(
    key({ ...row, body: JSON.stringify({ questions: [{ root }] }) }),
    "1. e4 (1. d4) 1... e5 (1... c5) 2. Nf3",
  );
});
