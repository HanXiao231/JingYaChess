import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import bank from "../bank.cjs";
import * as core from "../src/lichess.mjs";
import { buildCatalog, openCatalog } from "../tactics.cjs";
import { exchange, readSheet } from "../src/exchange.mjs";
import { presets } from "../src/worksheet.mjs";
import { project } from "../src/share.cjs";
import starter from "../src/starter.json" with { type: "json" };
const dir = fs.mkdtempSync(path.resolve(".build/transfer-")),
  base = path.join(dir, "base.sqlite");
buildCatalog(base, starter);
function catalog(t) {
  const c = openCatalog(
    fs.mkdtempSync(path.join(dir, "db-")),
    base,
    false,
    core,
  );
  t.after(() => c.close());
  return c;
}
const { root, fen } = core.fromPGN("1. e4 (1. d4 d5) e5 *");
root.children[1].key = true;
root.children[1].grade = "4";
root.children[1].children[0].grade = 8;
const raw = core.makeRecord({
  fen,
  private: "TEST_SECRET",
  tags: "fork",
  title: "Title",
  source: "D:/secret.docx",
  questions: [
    { root, zh: "first", notes: "Explain", private: "NESTED_SECRET" },
  ],
});
const row = {
  id: 1000001,
  body: JSON.stringify(raw),
  meta: JSON.stringify(raw),
  answer: raw.answer,
  fen,
  used: 9,
  star: true,
  status: "best",
};
function install(c, id, r, separate = false) {
  const bundle = bank.unpack(
    bank.pack({ id, name: id, version: 1 }, [r]),
    core,
  );
  return c.banks.change("install", id, bundle, core, separate);
}
test("Different installation orders resolve the same portable course, not the same local ID", (t) => {
  const a = catalog(t),
    b = catalog(t);
  const p = { fen, answer: "e4" },
    q = { fen, answer: "d4" };
  install(a, "firstbank", p);
  install(a, "otherbank", q);
  install(b, "otherbank", q);
  const id = 1000000001,
    refs = a.banks.courseRows([id], core),
    entries = [{ id, ...refs[id] }];
  assert.equal(b.banks.matchCourse(entries, core).missing.length, 1);
  install(b, "firstbank", p);
  const result = b.banks.matchCourse(entries, core);
  assert.equal(result.mapped[id], 1000000002);
  assert.equal(
    b.banks.courseRows([1000000002], core)[1000000002].item.answer,
    "e4",
  );
  entries[0].item.answer = "c4";
  assert.throws(
    () => b.banks.matchCourse(entries, core),
    /Invalid course puzzle/,
  );
  b.banks.change("toggle", "firstbank");
  assert.throws(
    () => b.banks.courseRows([1000000002], core),
    /Missing puzzles/,
  );
});
test("Bank-specific tags and sources, union, export, filters, disable and remove", (t) => {
  const c = catalog(t);
  for (const [id, tag] of [
    ["firstbank", "opening"],
    ["otherbank", "middlegame"],
  ])
    install(c, id, { fen, answer: "e4", tags: tag, sourceId: id });
  const read = (banks) =>
    JSON.parse(c.query({ banks, number: 1000000001 }).rows[0].meta);
  assert.equal(read(["firstbank"]).tags, "opening");
  assert.equal(read(["otherbank"]).tags, "middlegame");
  assert.equal(read(["otherbank"]).sourceId, "otherbank");
  assert.deepEqual(
    new Set(read(["firstbank", "otherbank"]).tags.split(" ")),
    new Set(["opening", "middlegame"]),
  );
  assert.equal(
    c.query({ filter: { themes: ["middlegame"] }, banks: ["firstbank"] }).total,
    0,
  );
  assert.equal(
    c.query({ filter: { themes: ["middlegame"] }, banks: ["otherbank"] }).total,
    1,
  );
  assert.equal(
    bank.rowsFrom(c.query({ banks: ["otherbank"], exportBank: true }), core)[0]
      .tags,
    "middlegame",
  );
  c.banks.change("toggle", "firstbank");
  assert.equal(read().tags, "middlegame");
  c.banks.change("remove", "firstbank");
  assert.equal(read().tags, "middlegame");
});
test("Re-import matches personal content and isolates future edits", (t) => {
  const c = catalog(t);
  const id = c.save(raw);
  assert.deepEqual(install(c, "teachbank", raw), { added: 0, linked: 1 });
  assert.equal(c.query({ banks: ["teachbank"] }).rows[0].id, id);
  const before = JSON.parse(c.query({ category: "mine" }).rows[0].body);
  assert.equal(before.private, "TEST_SECRET");
  c.save({ ...before, title: "Edited" });
  assert.equal(
    JSON.parse(c.query({ banks: ["teachbank"] }).rows[0].body).title,
    "Title",
  );
  assert.equal(
    JSON.parse(c.query({ category: "mine" }).rows[0].body).title,
    "Edited",
  );
  const other = catalog(t);
  other.save(raw);
  assert.equal(install(other, "separate1", raw, true).added, 1);
});
test("JYWS, bank and course snapshots preserve grades and key moves but omit private fields", () => {
  const options = {
    ...presets.classic,
    teacher: true,
    secret: "SETTINGS_SECRET",
  };
  const s = Buffer.from(
    exchange("jyws", [row], [], options, false, ""),
  ).toString();
  assert.doesNotMatch(s, /SECRET|secret.docx|used|star"|status/);
  const sheet = readSheet(s, presets.classic);
  assert.equal(sheet.options.teacher, false);
  const item = project(row, core);
  const shared = bank.unpack(
    bank.pack(
      { id: "teachbank", name: "Shared", version: 1 },
      bank.rowsFrom([row], core),
    ),
    core,
  );
  for (const doc of [
    JSON.parse(sheet.rows[0].body),
    shared.items[0].item,
    item,
  ]) {
    assert.doesNotMatch(JSON.stringify(doc), /SECRET|secret.docx/);
    const n = doc.questions[0].root.children[1];
    assert.equal(n.grade, 4);
    assert.equal(n.key, true);
    assert.equal(n.children[0].grade, 8);
    assert.equal(doc.questions[0].notes, "Explain");
  }
});
test("Legacy shared tags can be restored from the exact original package; dependency warning counts only exclusive puzzles", (t) => {
  const where = fs.mkdtempSync(path.join(dir, "old-")),
    c = openCatalog(where, base, false, core);
  t.after(() => c.close());
  const pkg = bank.unpack(
    bank.pack({ name: "Old", id: "otherbank", version: 1 }, [
      { fen, answer: "e4", tags: "middlegame" },
    ]),
    core,
  );
  install(c, "firstbank", { fen, answer: "e4", tags: "opening" });
  c.banks.change("install", "otherbank", pkg, core);
  const id = 1000000001;
  assert.deepEqual(c.banks.impact("firstbank", [id], [id]), []);
  const legacy = new DatabaseSync(path.join(where, "personal.sqlite"));
  legacy.exec("DELETE FROM bank_profiles");
  legacy.close();
  assert.equal(c.banks.repair(pkg), 1);
  assert.equal(c.banks.repair(pkg, true), 1);
  assert.equal(c.banks.repair(pkg), 0);
  assert.equal(
    JSON.parse(c.query({ banks: ["otherbank"] }).rows[0].meta).tags,
    "middlegame",
  );
  c.banks.change("toggle", "otherbank");
  assert.deepEqual(c.banks.impact("firstbank", [id], [id]), [id]);
});
