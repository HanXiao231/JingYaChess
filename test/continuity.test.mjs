import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bindings,
  saveClass,
  recoverClass,
  syncInk,
} from "../src/class-session.mjs";
import { start, step, advance, here } from "../src/lecture-core.mjs";
import { courseSamples } from "../src/curriculum.mjs";
import { expandQuestions } from "../src/practice-core.mjs";
import { parseGames } from "../src/forge-core.mjs";
import { auditTree } from "../src/smart.mjs";
import { position, decode } from "../src/puzzle-core.mjs";
import starter from "../src/starter.json" with { type: "json" };
import { analysisQueue } from "../analysis-queue.cjs";
import { libraryEntries } from "../portable.cjs";
import path from "node:path";
import fs from "node:fs";

test("Resume a legal route with hidden solution, ink per move and queue flags", () => {
  const row = starter[0],
    b = start(row);
  b.byMove = true;
  syncInk(b);
  b.ink.push({ kind: "circle", points: [[120, 450]], color: "#4499aa" });
  step(b, 1);
  syncInk(b);
  assert.equal(b.ink.length, 0);
  b.show = true;
  const data = JSON.parse(
    JSON.stringify(
      saveClass(
        [row],
        row,
        new Map([[row, b]]),
        new Set([row]),
        new Set([row]),
      ),
    ),
  );
  const session = recoverClass(data, [row]),
    r = session.saved.get(row);
  assert.equal(r.at, 1);
  assert.equal(r.show, false);
  assert.ok(session.seen.has(row) && session.later.has(row));
  step(r, -1);
  syncInk(r);
  assert.equal(r.ink.length, 1);
  assert.throws(() => recoverClass(data, [{ ...row, answer: "different" }]));
  assert.throws(() => recoverClass(data, [{ ...row, body: "{}" }]));
  data.list[0].state.ink = [
    { kind: "text", color: "unsafe", points: [[1, 2]] },
  ];
  assert.throws(() => recoverClass(data, [row]));
});
test("Temporary setup is separate from the underlying position", () => {
  const row = starter[0],
    b = start(row, "setup");
  const initial = here(b).pos.board.occupied.size();
  here(b).pos.board.take(19);
  const snap = saveClass([row], row, new Map([[row, b]]), new Set(), new Set());
  const next = recoverClass(snap, [row]).saved.get(row);
  assert.equal(here(next.before).pos.board.occupied.size(), initial);
  assert.equal(here(next).pos.board.occupied.size(), initial - 1);
});
test("Class keys permit swaps but not conflicts or reserved keys", () => {
  assert.equal(bindings({ next: "pageup", prev: "pagedown" }).pageup, "next");
  for (const next of ["home", "escape", "space", "<a>"])
    assert.throws(() => bindings({ next }));
  assert.equal(bindings({}).mouse5, "next");
});
test("Both course sets replay every move in each orientation", () => {
  for (const english of [true, false])
    for (const g of [0, 1]) {
      const list = courseSamples(g, english);
      assert.equal(list.length, g ? 15 : 13);
      for (const variants of list) {
        assert.equal(new Set(variants.map((x) => x.fen)).size, 3);
        for (const item of variants) {
          const pos = position(item.fen);
          for (const token of item.answer.split(" "))
            pos.play(decode(pos, token).move);
          if (g || /mateIn/.test(item.tags))
            assert.ok(pos.isCheckmate(), item.title);
          assert.ok(item.questions[0].notes);
        }
      }
    }
});
test("PGN branches use parent position and are opt-in", () => {
  const pgn = "1.e4 (1.d4 d5 (1...Nf6)) e5 *";
  assert.equal(parseGames(pgn)[0].moves.length, 2);
  const all = parseGames(pgn, "Sample", true)[0].moves;
  assert.equal(all.length, 5);
  assert.equal(
    all.find((x) => x.played === "Nf6").fen,
    all.find((x) => x.played === "d4").after,
  );
});
test("Exercise parts keep the source ID and review alternate moves", async () => {
  const item = courseSamples(0)[8][0];
  item.questions.push(structuredClone(item.questions[0]));
  const rows = expandQuestions([{ id: 123, body: JSON.stringify(item) }]);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].part, 2);
  assert.equal(rows[1].id, 123);
  const checked = await auditTree(
    item,
    { tolerance: 0 },
    async () => [],
    () => false,
    () => {},
  );
  assert.equal(checked.length, 8);
  assert.ok(checked.every((x) => x.ok === null));
  assert.equal(checked.at(-1).path, "Q2.1.1.2");
});
test("Class pauses background work without blocking a foreground request", async () => {
  const order = [],
    q = analysisQueue(async (job) => {
      order.push(job.position);
      return [job.position];
    });
  q.classroom(true);
  const pending = q.request({ position: "background", background: true });
  assert.equal(q.info().waiting, 1);
  await q.request({ position: "live" });
  await q.request({ position: "live" });
  assert.deepEqual(order, ["live"]);
  assert.equal(q.info().hits, 1);
  q.classroom(false);
  await pending;
  assert.deepEqual(order, ["live", "background"]);
  q.pause(true);
  const last = q.request({ position: "end", background: true });
  q.stop();
  await assert.rejects(last);
  q.clear();
  assert.equal(q.info().cache, 0);
});
test("Custom library import is allow-listed and rejects damaged JSON", () => {
  const dir = fs.mkdtempSync(path.resolve(".build/legacy200-"));
  const file = path.join(dir, "library.json");
  fs.writeFileSync(file, "[]");
  fs.writeFileSync(path.join(dir, "other.txt"), "ignore");
  assert.deepEqual(
    libraryEntries(dir).map((x) => x.name),
    ["library.json"],
  );
  fs.writeFileSync(file, "[");
  assert.throws(() => libraryEntries(dir));
});

import { defenseDrills } from "../src/practice-core.mjs";

test("Recorded defenses split without modifying the teacher tree", () => {
  const node = (san, children = [], correct = true) => ({
    san,
    children,
    correct,
  });
  const root = node("", [
    node("e4", [
      node("e5", [node("Nf3")]),
      node("c5", [node("Nc3")]),
      node("f6", [], false),
    ]),
  ]);
  const row = { id: 7, body: JSON.stringify({ questions: [{ root }] }) };
  const list = defenseDrills([row]);
  assert.deepEqual(
    list.map((x) => x.answer),
    ["e4 e5 Nf3", "e4 c5 Nc3"],
  );
  assert.equal(
    JSON.parse(row.body).questions[0].root.children[0].children.length,
    3,
  );
});

import { rowsFrom } from "../bank.cjs";
import * as core from "../src/puzzle-core.mjs";
test("Bank quotas use the selected side and reject shortages", () => {
  const samples = courseSamples(1)[0].map((x, i) => ({
    id: i,
    fen: x.fen,
    answer: x.answer,
    meta: JSON.stringify({ likes: 25, plays: 100, deviation: 50 }),
  }));
  const options = { rules: { likes: 20, total: 2, white: 50 } };
  assert.deepEqual(
    rowsFrom(samples, core, options)
      .map((x) => x.side)
      .sort(),
    ["b", "w"],
  );
  assert.throws(
    () => rowsFrom(samples, core, { rules: { total: 3, white: 0 } }),
    /Not enough/,
  );
  assert.throws(
    () => rowsFrom(samples, core, { rules: { total: 1, likes: 26 } }),
    /Not enough/,
  );
});
