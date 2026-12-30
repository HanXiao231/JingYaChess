import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { exchange, readSheet } from "../src/exchange.mjs";
import { fromPGN, makeRecord } from "../src/puzzle-core.mjs";
import { printable, presets } from "../src/worksheet.mjs";
import maintenance from "../care.cjs";
import { openCatalog, buildCatalog } from "../tactics.cjs";
import starter from "../src/starter.json" with { type: "json" };
import { unzipSync, strFromU8 } from "fflate";
const { root, fen } = fromPGN("1. e4 (1. d4 d5) e5 *");
const puzzle = makeRecord({
  fen,
  questions: [{ zh: "=1+1", root }],
  private: "local-only",
});
const row = { id: 1, answer: puzzle.answer, body: JSON.stringify(puzzle), fen };
const defaults = { ...presets.classic, title: "Test", breaks: [] };
const generate = (format, teacher) =>
  exchange(
    format,
    [row],
    [{ ...printable(row, { teacher }), label: "=SUM(9)" }],
    { ...defaults, teacher },
    false,
    "",
  );
test("PGN preserves mainline and alternative answers", () => {
  const result = fromPGN(strFromU8(generate("pgn", true)));
  assert.deepEqual(result.root, root);
});
test("Student ZIP omits solutions and private notes, CSV treats formulas as text", () => {
  const files = unzipSync(generate("zip", false));
  for (const [name, data] of Object.entries(files)) {
    const text = name.endsWith("xlsx")
      ? strFromU8(unzipSync(data)["xl/worksheets/sheet1.xml"])
      : strFromU8(data);
    assert.doesNotMatch(text, /local-only|e4|d4/);
  }
  assert.match(strFromU8(files["sheet.csv"]), /'=SUM/);
  assert.throws(() => generate("jyws", false));
});
test("Teacher file round trip validates answers and opens in student view", () => {
  const text = strFromU8(generate("jyws", true));
  const result = readSheet(text, defaults);
  assert.equal(result.options.teacher, false);
  assert.equal(result.rows[0].answer, "e4 e5");
  assert.throws(() => readSheet(text.replace("e2e4", "e2e6"), defaults));
});
test("One automatic snapshot per day, manual retained, tampered backup refused", () => {
  const dir = fs.mkdtempSync(path.resolve(".build/backup-"));
  const file = path.join(dir, "base.sqlite");
  buildCatalog(file, starter);
  const cat = openCatalog(dir, file);
  try {
    const svc = maintenance.create(dir, {
      getVersion: () => "test",
      getAppMetrics: () => [],
    });
    svc.configure({ mode: "eco", keep: 2 });
    svc.daily(cat);
    svc.daily(cat);
    assert.equal(svc.info().backups.length, 1);
    const name = svc.backup(cat, "manual", { prefs: {} });
    for (let i = 0; i < 3; i++) svc.backup(cat, "batch");
    assert.equal(svc.info().backups.length, 3);
    const folder = svc.resolve(name);
    assert(svc.restore(folder).extras);
    fs.appendFileSync(path.join(folder, "desk.json"), "!");
    assert.throws(() => svc.restore(folder), /checksum/);
    assert.equal(cat.query().total, 64);
  } finally {
    cat.close();
  }
});
