import test from "node:test";
import assert from "node:assert/strict";
import { pageRange, pairAnswers, scaled, report } from "../src/scan-review.mjs";
test("Page spans, exclusions and geometry", () => {
  assert.deepEqual(pageRange("1,3-5,4", 5), [0, 2, 3, 4]);
  for (const s of ["0", "-1", "3-1", "4-8"])
    assert.throws(() => pageRange(s, 5));
  assert.deepEqual(scaled({ x: 5, y: 10, size: 50 }, 100, 200, 200, 400), {
    x: 10,
    y: 20,
    size: 100,
  });
  assert.throws(() => scaled({}, 10, 10, 10, 20));
});
test("Reject duplicate numbers, preserve edits and isolate report data", () => {
  const rows = [1, 1, 2, 3, 4].map((number) => ({ number, uncertain: [1] }));
  rows[2].edited = true;
  rows[3].checked = true;
  const pages = [{ source: "private", image: "original", rows }];
  pairAnswers(pages, new Map([1, 2, 3, 4].map((n) => ["n" + n, "e4"])));
  assert.deepEqual(
    rows.map((r) => r.answer),
    [undefined, undefined, undefined, undefined, "e4"],
  );
  assert.doesNotMatch(
    report(pages, () => "", true),
    /private|original/,
  );
});
import {
  invalidateReview,
  needsReview,
  sourceSquare,
  undoReview,
} from "../src/scan-review.mjs";
test("A batch tick cannot hide a weak or deferred result", () => {
  const good = { answer: "e4", checked: true, uncertain: [], score: "95%" };
  assert.equal(needsReview(good), false);
  for (const x of [{ uncertain: [1] }, { hatch: true }, { score: "62%" }]) {
    const r = { ...good, ...x };
    assert.ok(needsReview(r));
    r.reviewed = true;
    assert.ok(!needsReview(r));
    r.deferred = true;
    assert.ok(needsReview(r));
  }
  assert.ok(needsReview({ ...good, answer: "" }));
});
test("Flipping or editing invalidates import state without losing work", () => {
  const r = {
    answer: "e4",
    checked: true,
    reviewed: true,
    importId: 42,
    outcome: "Added",
    uncertain: [3],
  };
  invalidateReview(r);
  assert.equal(r.answer, "e4");
  assert.ok(!r.checked && !r.reviewed && !r.outcome && !r.importId);
  assert.deepEqual(r.uncertain, [3]);
  assert.equal(sourceSquare(3, false), "d8");
  assert.equal(sourceSquare(3, true), "e1");
});
test("Undo invalidates only removed IDs when mapping is available", () => {
  const rows = [42, 57, 96].map((importId) => ({
    importId,
    checked: true,
    reviewed: true,
    outcome: "Added",
  }));
  undoReview([{ skip: true, rows }], [57]);
  assert.deepEqual(
    rows.map((r) => r.checked),
    [true, false, true],
  );
  assert.equal(rows[1].outcome, undefined);
});
test("A review export keeps source and queue page numbers separate and omits paths", () => {
  const s = report(
    [
      {
        source: "PRIVATE",
        page: 25,
        rows: [{ number: "=A1", answer: "e4", uncertain: [0, 63], flip: true }],
      },
      { page: 3, rows: [] },
    ],
    () => "",
    true,
  );
  assert.match(s, /25\t1\t'=A1\tPending/);
  assert.match(s, /h1 a8/);
  assert.match(s, /3\t2\t'-\tNo board/);
  assert.doesNotMatch(s, /PRIVATE/);
});
