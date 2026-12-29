import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import lib from "../tactics.cjs";
import { convert } from "../src/lichess.mjs";
import { question, insertLine, makeRecord } from "../src/puzzle-core.mjs";
import rows from "../src/lichess-base.json" with { type: "json" };
import local from "../src/starter.json" with { type: "json" };
test("The CC0 selection replays from the position AFTER the opponent move", () => {
  const unique = new Set();
  for (const r of rows) {
    const x = convert(
      [
        r.sourceId,
        r.original,
        r.moves,
        r.rating,
        r.deviation,
        r.likes,
        r.plays,
        r.tags,
        r.url,
      ].join(","),
    );
    assert.equal(x.fen, r.fen);
    assert.equal(x.answer, r.answer);
    const q = question();
    insertLine(x.fen, q.root, [], x.answer);
    unique.add(x.fen.split(" ").slice(0, 4).join(" "));
  }
  assert.equal(unique.size, 9936);
  assert.equal(rows.filter((x) => x.side === "w").length, 4968);
});
test("Topic, rating, basket order, exclusions, import and personal history", () => {
  const dir = fs.mkdtempSync(path.resolve(".build/catalog-")),
    file = path.join(dir, "base.sqlite");
  lib.buildCatalog(file, [...local, ...rows]);
  let c = lib.openCatalog(dir, file);
  try {
    for (const [category, count] of Object.entries({
      all: 10000,
      starter: 1000,
      mates: 2000,
      themes: 3000,
      mixed: 3000,
      endgames: 1000,
    })) {
      assert.equal(c.query({ category }).total, count);
      assert.equal(c.query({ category, side: "w" }).total, count / 2);
    }
    const subset = c.query({
      filter: { theme: "fork", min: 1200, max: 2300, pop: 80 },
    });
    assert.ok(subset.total > 20);
    for (const r of subset.rows) {
      const m = JSON.parse(r.meta);
      assert.ok(
        m.tags.includes("fork") && m.rating >= 1200 && m.rating <= 2300,
      );
    }
    const ids = [65, 3, 1];
    c.workspace({ ids });
    c.mark(ids, "A", "lesson");
    c.status([3], "disabled");
    assert.deepEqual(
      c.query({ category: "basket", ids }).rows.map((r) => r.id),
      ids,
    );
    assert.equal(c.query({ filter: { group: "A" } }).total, 9997);
    assert.deepEqual(c.query({ number: "3", draw: 1 }), []);
    assert.equal(c.query({ draw: 8, side: "b", exclude: ids }).length, 8);
    assert.equal(c.expand([rows[0]]), 0);
    const doc = makeRecord({
      fen: local[0].fen,
      title: "Title",
      questions: [question()],
    });
    assert.equal(c.importDocs([doc, doc]).added, 1);
    const r = JSON.parse(c.query({ category: "mine" }).rows[0].body);
    c.save({ ...r, title: "Revision" });
    assert.throws(() => c.save(r), /Version conflict/);
    assert.equal(c.history(r.id)[0].title, "Title");
    assert.equal(c.bulk([r.id], { tags: "New", zh: "Changed" }), 1);
    assert.equal(
      JSON.parse(c.query({ category: "mine" }).rows[0].body).tags,
      "New",
    );
    assert.equal(c.undo(), 1);
    assert.equal(
      JSON.parse(c.query({ category: "mine" }).rows[0].body).tags,
      undefined,
    );
    c.query({ toggle: 3 });
    const next = lib.openCatalog(path.join(dir, "new"), file);
    try {
      const report = next.importOld(path.join(dir, "personal.sqlite"), {
        makeRecord,
      });
      assert.equal(report.stars, 1);
      assert.equal(report.added, 1);
    } finally {
      next.close();
    }
    c.close();
    c = lib.openCatalog(dir, file);
    assert.deepEqual(c.workspace(), { ids });
  } finally {
    c.close();
  }
});
