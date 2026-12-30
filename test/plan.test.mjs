import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import lib from "../tactics.cjs";
import { band, plan } from "../src/plan.cjs";
import { topics } from "../src/topics.cjs";
import rows from "../src/lichess-base.json" with { type: "json" };
import starters from "../src/starter.json" with { type: "json" };
test("Folder persistence, class exclusion and balanced motif allocation", () => {
  const dir = fs.mkdtempSync(path.resolve(".build/catalog-")),
    file = path.join(dir, "base.sqlite");
  lib.buildCatalog(file, [...starters, ...rows]);
  let c = lib.openCatalog(dir, file);
  try {
    const quotas = { mateIn1: 4, mateIn2: 6, fork: 4, pin: 4, hangingPiece: 2 };
    const config = { total: 20, white: 10, quotas };
    const result = c.query({ draw: true, plan: config });
    assert.ok(result.ids, JSON.stringify(result));
    const ids = result.ids;
    assert.equal(new Set(ids).size, 20);
    const puzzles = c.query({ category: "basket", ids }).rows;
    assert.equal(puzzles.filter((x) => x.side === "w").length, 10);
    for (const [k, n] of Object.entries(quotas))
      assert.ok(
        puzzles.filter((r) => topics(JSON.parse(r.meta).tags, r.answer).has(k))
          .length >= n,
        k,
      );
    c.workspace({
      directories: [{ path: "A/B/C", ids }],
      presets: [{ plan: config }],
    });
    c.mark(ids, "Class A", "Review");
    c.close();
    c = lib.openCatalog(dir, file);
    assert.deepEqual(c.workspace().presets[0].plan, config);
    assert.equal(
      c.query({ filter: { directory: "A", days: "30", group: "Class A" } })
        .total,
      0,
    );
    assert.equal(
      c.query({ filter: { directory: "A/B", days: "30", group: "B" } }).total,
      20,
    );
    const next = c.query({
      draw: true,
      plan: { ...config, locks: [ids[0]] },
      exclude: ids,
      filter: { group: "Class A", days: "30" },
    });
    assert.ok(next.ids, JSON.stringify(next));
    assert.deepEqual(
      next.ids.filter((id) => ids.includes(id)),
      [ids[0]],
    );
    const shortage = c.query({
      draw: true,
      plan: config,
      filter: { directory: "A" },
      exclude: ids,
    });
    assert.ok(shortage.missing);
    const levels = c.query({
      draw: true,
      plan: {
        total: 12,
        white: 6,
        levels: { easy: 4, medium: 4, hard: 4 },
        sort: true,
      },
    });
    assert.ok(levels.ids, JSON.stringify(levels));
    assert.deepEqual(
      c
        .query({ category: "basket", ids: levels.ids })
        .rows.map((x) => band(JSON.parse(x.meta), x.answer)),
      ["easy", "medium", "hard"].flatMap((k) => Array(4).fill(k)),
    );
    assert.ok(
      c.query({ filter: { themes: ["tactical", "middlegame", "mateIn2"] } })
        .total,
    );
    assert.ok(c.query({ filter: { child: "knight" } }).total);
  } finally {
    c.close();
  }
});
test("Duplicate positions and invalid quotas never pad a draw", () => {
  const row = {
    id: 1,
    fen: "8/8/8/8/8/3k4/8/K6R w - - 0 1",
    meta: "{}",
    answer: "Rh3+",
    side: "w",
  };
  assert.ok(plan([row, { ...row, id: 2 }], [], { total: 2 }).missing);
  assert.equal(plan([row], [], { total: 1, levels: { easy: 2 } }).key, "total");
});
