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
