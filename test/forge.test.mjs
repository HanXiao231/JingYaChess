import test from "node:test";
import assert from "node:assert/strict";
import {
  checkedVariation,
  themes,
  generateOne,
  mateTree,
  transform,
  parseGames,
  extract,
  courseData,
  keyOf,
  similar,
  explain,
} from "../src/forge-core.mjs";
import { makeRecord, position, decode } from "../src/puzzle-core.mjs";
import { legal } from "../src/judging.mjs";
import { makeUci } from "chessops/util";
import db from "../tactics.cjs";
import fs from "node:fs";
import path from "node:path";
test("Generated motifs replay legally for both sides", () => {
  for (const k of Object.keys(themes))
    for (const side of ["w", "b"]) {
      const item = generateOne(k, 0, { side });
      assert.ok(item, k);
      assert.equal(makeRecord(item).answer, item.answer);
      assert.equal(item.side, side);
      assert.ok(explain(item).length);
    }
});
test("Two move mates exclude immediate wins and contain every reply", () => {
  const one = generateOne("mateIn1", 0);
  assert.deepEqual(mateTree(one.fen, 2), []);
  const item = generateOne("mateIn2", 0, { unique: true });
  const root = item.questions[0].root;
  assert.equal(root.children.length, 1);
  const first = root.children[0],
    p = position(item.fen);
  p.play(decode(p, first.uci).move);
  assert.deepEqual(
    first.children.map((x) => x.uci).sort(),
    [...legal(p)].map((m) => makeUci(m)).sort(),
  );
  for (const child of first.children)
    for (const finish of child.children) assert.ok(finish.san.endsWith("#"));
  assert.ok(!generateOne("mateIn1", 0, { ban: "Q" }));
  assert.ok(!generateOne("fork", 0, { role: "pawn" }));
});
test("Keep reflected, exact and material relations distinct and preserve special rights", () => {
  const item = generateOne("castling", 0);
  assert.throws(() => transform(item.fen, item.answer, "file"));
  const black = transform(item.fen, item.answer);
  assert.equal(black.fen.split(" ")[2], "k");
  assert.equal(similar(item.fen, black.fen), "color");
  assert.equal(similar(item.fen, item.fen), "exact");
  const ep = generateOne("enPassant", 0);
  assert.equal(transform(ep.fen, ep.answer).fen.split(" ")[3], "d3");
  assert.equal(
    similar(ep.fen, transform(ep.fen, ep.answer, "file").fen),
    "file",
  );
  assert.equal(
    similar(ep.fen, "4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1"),
    "material",
  );
});
test("PGN uses main line and correct score direction, stores actual move as a wrong branch", () => {
  const games = parseGames(
    '[Event "A"]\n\n1. e4 (1. c4) e5 *\n\n[Event "B"]\n\n1. d4 *',
  );
  assert.equal(games.length, 2);
  const s = games[0].moves[0];
  assert.equal(s.played, "e4");
  const rows = [
    { pv: ["d2d4", "d7d5"], kind: "cp", value: 50, rank: 1, depth: 10 },
  ];
  const res = extract(s, rows, [{ rank: 1, kind: "cp", value: 180 }], {
    threshold: 150,
    plies: 2,
  });
  assert.equal(res.origin.loss, 230);
  assert.equal(res.answer, "d4 d5");
  assert.equal(res.questions[0].root.children[1].correct, false);
  assert.equal(
    extract(s, rows, [{ rank: 1, kind: "cp", value: -180 }], {
      threshold: 150,
      plies: 2,
    }),
    undefined,
  );
});
test("Approval deduplicates across counters and preserves teacher text", () => {
  const dir = fs.mkdtempSync(path.resolve(".build/forge-db-")),
    file = path.join(dir, "base.sqlite");
  db.buildCatalog(file, []);
  const catalog = db.openCatalog(dir, file);
  const x = generateOne("fork", 0);
  try {
    assert.equal(catalog.query({ category: "mine" }).total, 0);
    const first = catalog.approve(x, { makeRecord });
    const copy = catalog.approve(
      { ...x, fen: x.fen.replace(/ 2$/, " 17") },
      { makeRecord },
    );
    assert.equal(first.id, copy.id);
    assert.equal(copy.duplicate, true);
    assert.equal(catalog.related([keyOf(x.fen)], []).found[0][0].id, first.id);
    assert.equal(catalog.query({ category: "mine" }).total, 1);
  } finally {
    catalog.close();
  }
});
test("Curricula round trip only local references", () => {
  const x = {
    version: 1,
    courses: [{ name: "A", units: [{ name: "Fork", sets: [[1], [2], [3]] }] }],
  };
  assert.deepEqual(courseData(JSON.parse(JSON.stringify(x))), x);
  assert.throws(() =>
    courseData({
      version: 1,
      courses: [{ name: "bad", units: [{ name: "x", sets: [[-1]] }] }],
    }),
  );
});

test("New variations keep only validated goals, not nearby motifs", () => {
  const seed = generateOne("mateIn2", 0);
  const copy = transform(seed.fen, seed.answer, "file");
  const item = checkedVariation(copy.fen, copy.line, "mateIn2");
  assert.equal(item.tags, "mateIn2");
  assert.throws(() => checkedVariation(copy.fen, copy.line, "mateIn1"));
  const rook = generateOne("rookEnd", 0);
  assert.throws(() => checkedVariation(rook.fen, rook.answer, "queenEnd"));
});
test("Generate ten distinct positions per objective, including transformed moves", () => {
  for (const k of Object.keys(themes)) {
    const found = new Set();
    for (let i = 0; i < 100 && found.size < 10; i++) {
      let item;
      try {
        item = generateOne(k, i, { unique: k.startsWith("mate") });
      } catch {
        continue;
      }
      if (!item) continue;
      assert.ok(explain(item, true));
      assert.equal(makeRecord(item).answer, item.answer);
      found.add(keyOf(item.fen));
    }
    assert.equal(found.size, 10, k);
  }
});
