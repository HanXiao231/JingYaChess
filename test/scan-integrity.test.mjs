import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildCatalog, openCatalog } from "../tactics.cjs";
import * as core from "../src/puzzle-core.mjs";
import { INITIAL_FEN } from "../src/game.mjs";
const a = {
    title: "First",
    fen: INITIAL_FEN,
    number: "1",
    answer: "e4",
    tags: "opening",
  },
  b = { ...a, answer: "d4" };
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jy-scan-")),
    base = path.join(dir, "base.sqlite");
  buildCatalog(base, []);
  let cat = openCatalog(dir, base, false, core);
  t.after(() => {
    cat.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  return {
    cat,
    reopen() {
      cat.close();
      return (cat = openCatalog(dir, base, false, core));
    },
  };
}
test("Same-batch alternatives require review before any write", (t) => {
  const { cat } = fixture(t);
  const [first, prior] = cat.scanCheck([a, b], core);
  assert.equal(first, null);
  assert.equal(prior.batch, 0);
  assert.equal(prior.same, false);
  assert.throws(() => cat.scanBatch([a, b], core), /review/i);
  assert.equal(cat.query({ category: "mine" }).total, 0);
  assert.equal(
    cat.scanBatch([a, { ...b, choice: "keep", prior }], core).length,
    2,
  );
});
test("Ignore counters, preserve turn, castling and en passant", (t) => {
  const { cat } = fixture(t);
  cat.scanBatch([a], core);
  const later = { ...a, fen: a.fen.replace("0 1", "6 12") };
  assert.equal(cat.scanCheck([later], core)[0].same, true);
  assert.deepEqual(cat.scanBatch([later], core), []);
  for (const r of [
    { ...a, fen: a.fen.replace("KQkq", "-") },
    { ...a, fen: a.fen.replace(" w ", " b "), answer: "e5" },
  ])
    assert.equal(cat.scanCheck([r], core)[0], null);
  const ep = { ...a, fen: "4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2", answer: "Kf2" };
  cat.scanBatch([ep], core);
  assert.equal(
    cat.scanCheck([{ ...ep, fen: ep.fen.replace("d6", "-") }], core)[0],
    null,
  );
});
test("Undo protects folders, baskets and courses, never recycles the tail after restart", (t) => {
  const { cat, reopen } = fixture(t);
  const [x, y, z, w] = cat.scanBatch(
    [1, 2, 3, 4].map((i) => ({ ...a, title: String(i) })),
    core,
  );
  cat.workspace({
    active: 0,
    sets: [{ ids: [y], locks: [] }],
    directories: [{ path: "A", ids: [x] }],
  });
  assert.deepEqual(cat.undoScan([z]), { removed: 1, kept: 3 });
  const next = reopen();
  assert.ok(next.scanBatch([b], core)[0] > w);
  assert.deepEqual(
    next
      .query({ category: "mine", filter: { directory: "A" } })
      .rows.map((r) => r.answer),
    ["e4"],
  );
});
test("Merge batch tags into a new copy, defer alternatives and reject outdated decisions", (t) => {
  const { cat } = fixture(t);
  const extra = { ...a, tags: "fork" };
  const [, prior] = cat.scanCheck([a, extra], core);
  assert.equal(
    cat.scanBatch(
      [a, { ...extra, prior, choice: "merge" }, { ...b, choice: "defer" }],
      core,
    ).length,
    2,
  );
  assert.ok(
    cat
      .query({ category: "mine" })
      .rows.some((r) => JSON.stringify(r).includes("opening fork")),
  );
  const [match] = cat.scanCheck([b], core);
  assert.throws(() =>
    cat.scanBatch(
      [{ ...b, choice: "keep", prior: { ...match, rev: 99 } }],
      core,
    ),
  );
});
test("Legacy folder references reserve their numbers without deleting data", (t) => {
  const { cat } = fixture(t);
  cat.workspace({
    active: 0,
    sets: [{ ids: [], locks: [] }],
    directories: [{ path: "old", ids: [1000001] }],
  });
  assert.ok(cat.scanBatch([a], core)[0] > 1000001);
  assert.deepEqual(
    cat.query({ category: "mine", filter: { directory: "old" } }).rows,
    [],
  );
});
