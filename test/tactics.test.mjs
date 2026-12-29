import { test } from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chessops/chess";
import { parseFen } from "chessops/fen";
import { makeSan } from "chessops/san";
import fs from "node:fs";
import path from "node:path";
import db from "../tactics.cjs";
import seed from "../src/starter.json" with { type: "json" };
import { validate } from "../src/game.mjs";
test("Starter positions have exactly one mating move and the correct SAN and piece", () => {
  assert.equal(seed.length, 64);
  assert.equal(new Set(seed.map((r) => r.fen)).size, 64);
  for (const row of seed) {
    const setup = parseFen(row.fen).unwrap();
    assert.ok(validate(setup).pos, row.fen);
    const p = Chess.fromSetup(setup).unwrap();
    const solutions = [];
    for (const [from, destinations] of p.allDests())
      for (const to of destinations) {
        const move = { from, to };
        const san = makeSan(p, move);
        if (san.endsWith("#")) solutions.push([san, p.board.get(from).role]);
      }
    assert.deepEqual(solutions, [[row.answer, row.category]], row.fen);
  }
});
test("SQLite catalog is paged and preferences survive replacement and relocation", () => {
  fs.mkdirSync(".build", { recursive: true });
  const folder = fs.mkdtempSync(path.resolve(".build/库080-")),
    file = path.join(folder, "catalog.sqlite"),
    data = path.join(folder, "个人数据");
  db.buildCatalog(file, seed);
  let c = db.openCatalog(data, file);
  try {
    assert.equal(c.query().rows.length, 24);
    assert.equal(c.query({ page: 2 }).rows.length, 16);
    assert.equal(c.query({ category: "knight", side: "b" }).total, 8);
    assert.equal(c.query({ number: "002" }).rows[0].id, 2);
    assert.equal(c.query({ toggle: 2 }).stars, 1);
    assert.throws(() => c.query({ toggle: 9999 }));
  } finally {
    c.close();
  }
  db.buildCatalog(file, seed.slice().reverse());
  const moved = path.join(folder, "portable");
  fs.mkdirSync(moved);
  c = db.openCatalog(data, file);
  try {
    c.copy(path.join(moved, "personal.sqlite"));
  } finally {
    c.close();
  }
  c = db.openCatalog(moved, file);
  try {
    assert.deepEqual(
      c.query({ category: "stars" }).rows.map((r) => r.id),
      [2],
    );
    assert.equal(c.query({ toggle: 2, category: "stars" }).total, 0);
  } finally {
    c.close();
  }
});
