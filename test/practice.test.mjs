import test from "node:test";
import assert from "node:assert/strict";
import {
  rules,
  makeRound,
  record,
  remaining,
  modes,
} from "../src/practice-core.mjs";
const rows = Array.from({ length: 8 }, (_, i) => ({
  id: i,
  meta: JSON.stringify({ rating: 2000 - i * 100 }),
}));
test("Only three modes can have deadlines", () => {
  assert.equal(Object.keys(modes).length, 9);
  for (const mode of Object.keys(modes))
    assert.equal(
      rules(mode, { seconds: 60, clock: true }).seconds,
      ["timed", "rush", "custom"].includes(mode) ? 60 : 0,
    );
});
test("Anonymous rush keeps the original order intact and ends at the mistake limit", () => {
  const r = makeRound(
    rows,
    rules("rush", { seconds: 180, errors: 3, increasing: true, log: true }),
    10,
  );
  assert.equal(r.queue[0].id, 7);
  assert.equal(rows[0].id, 0);
  for (const pass of [true, true, false, true, false, false, true])
    record(r, pass, 50);
  assert.deepEqual(
    [r.correct, r.missed, r.longest, r.index, r.end],
    [3, 3, 2, 6, "errors"],
  );
  assert.equal(r.history.length, 6);
});
test("A move at the deadline cannot be scored. No logging means no history", () => {
  const r = makeRound(rows, rules("timed", { seconds: 1, log: false }), 100);
  record(r, true, 1099);
  assert.equal(remaining(r, 1099), 1);
  record(r, true, 1100);
  assert.deepEqual([r.correct, r.end, r.history.length], [1, "timeout", 0]);
});
test("Streak ends on first miss, unlimited rush can finish the queue", () => {
  for (const mode of ["streak", "rush"]) {
    const r = makeRound(rows, rules(mode, { seconds: 60, errors: 0 }), 0);
    for (const _ of rows) record(r, false, 1);
    assert.equal(r.index, mode === "streak" ? 1 : 8);
  }
});
