import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import prep from "../src/prep.cjs";
import { buildCatalog, openCatalog } from "../tactics.cjs";
import * as core from "../src/puzzle-core.mjs";
import { INITIAL_FEN } from "../src/game.mjs";
test("Carry only chosen public fields and increment the numeric suffix", () => {
  const source = {
    id: 1,
    rev: 4,
    source: "A",
    title: "T",
    number: "p2-009",
    private: "personal",
    questions: [{}],
    lineAudit: {},
    answer: "e4",
  };
  assert.deepEqual(
    prep.inherit(source, [
      "number",
      "source",
      "private",
      "id",
      "answer",
      "lineAudit",
      "questions",
    ]),
    { source: "A", number: "p2-010" },
  );
  assert.equal(prep.nextNumber("999"), "1000");
  assert.equal(prep.nextNumber("Test"), "Test");
  assert.equal(
    prep.nextNumber("A-99999999999999999999"),
    "A-100000000000000000000",
  );
});
test("Square filters distinguish colors, ranks and empty squares", () => {
  assert.ok(prep.matchBoard(INITIAL_FEN, prep.squares("Ke1 ke8，.a3 Rh1 ra8")));
  assert.ok(!prep.matchBoard(INITIAL_FEN, prep.squares("Ke8")));
  assert.throws(() => prep.squares("Ke1 ke1"));
  assert.throws(() => prep.squares("Ka9"));
  assert.throws(() => prep.criteria({ usedFrom: "2026-02-29" }));
  assert.throws(() =>
    prep.criteria({ usedFrom: "2026-02-02", usedTo: "2026-02-01" }),
  );
});
test("Combined filter, audit invalidation and local dates agree across read-only worker and catalog", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jy190-")),
    base = path.join(dir, "starter.sqlite");
  buildCatalog(base, []);
  const cat = openCatalog(dir, base, false, core);
  t.after(() => {
    cat.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const root = core.question();
  core.insertLine(INITIAL_FEN, root.root, [], "e4 e5");
  root.root.children[0].note = "central pawn";
  const item = core.makeRecord({ fen: INITIAL_FEN, questions: [root] });
  item.lineAudit = { fen: INITIAL_FEN, answer: item.answer, state: "pass" };
  const first = cat.save(item);
  const q = core.question();
  core.insertLine(INITIAL_FEN, q.root, [], "d4");
  core.insertLine(INITIAL_FEN, q.root, [], "c4");
  const other = cat.save(
    core.makeRecord({
      fen: INITIAL_FEN,
      questions: [q],
      private: "not public",
      reviewedAt: "2026",
    }),
  );
  const db = new DatabaseSync(path.join(dir, "personal.sqlite"));
  for (const [id, when] of [
    [first, "2026-11-03T23:59:59.999"],
    [other, "2026-11-04T00:00:00"],
  ])
    db.prepare("INSERT INTO usage VALUES(?,?,?,?)").run(
      id,
      "A",
      "lesson",
      new Date(when).toISOString(),
    );
  db.close();
  const filter = {
    squares: "Ke1 .e4",
    explanation: "yes",
    firstChoices: "one",
    auditState: "pass",
    usedFrom: "2026-11-03",
    usedTo: "2026-11-03",
  };
  const exported = cat.query({ filter, exportBank: true });
  cat.query({ filter: { squares: "ke1", explanation: "no" } });
  assert.deepEqual(
    [...exported].map((r) => r.id),
    [first],
  );
  const reader = openCatalog(dir, base, true, core);
  try {
    for (const c of [cat, reader]) {
      assert.equal(c.query({ filter, countOnly: true }).total, 1);
      assert.deepEqual(
        c.query({ filter }).rows.map((r) => r.id),
        [first],
      );
      assert.deepEqual(
        c
          .query({
            filter: {
              usedMode: "unused",
              usedTo: filter.usedTo,
              explanation: "no",
              firstChoices: "many",
              auditState: "none",
            },
          })
          .rows.map((r) => r.id),
        [other],
      );
      assert.equal(
        c.query({ filter: { usedFrom: "2026-11-04", auditState: "pass" } })
          .total,
        0,
      );
    }
  } finally {
    reader.close();
  }
  cat.save({ ...item, id: first, rev: 1, answer: "Nf3" });
  assert.equal(cat.query({ filter: { auditState: "pass" } }).total, 0);
});
