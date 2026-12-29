import { test } from "node:test";
import assert from "node:assert/strict";
import { Study } from "../src/game.mjs";
import {
  scope,
  describe,
  summary,
  report,
  grades,
} from "../src/review-core.mjs";
import { branchCopy } from "../src/lesson.mjs";
const sample = () =>
  Study.load("1. e4 {保留} e5 (1... c5 2. Nf3) 2. Bc4 Nc6 *");
function fixture(n, pre, post, best = false, gap = 0) {
  n.review = {
    run: 1,
    engine: "test",
    before: {
      kind: "cp",
      depth: 14,
      score: pre,
      pv: [best ? n.data.san : "d4"],
      gap,
    },
    after: { kind: "cp", depth: 14, score: post, pv: ["e5"] },
  };
  return describe(n);
}
test("scope for sides, ranges and branches", () => {
  const s = sample();
  assert.equal(scope(s).length, 4);
  assert.deepEqual(
    scope(s, { from: 1, to: 1, branches: true, side: "black" }).map(
      (n) => n.data.san,
    ),
    ["e5", "c5"],
  );
  assert.deepEqual(
    scope(s, { from: 2, to: 2, side: "white" }).map((n) => n.data.san),
    ["Bc4"],
  );
});
test("all nine grades, perspective, mate and averages", () => {
  const [w, b] = scope(sample());
  assert.deepEqual(
    [
      fixture(w, 20, 15, true, 181),
      fixture(w, 20, 19, true, 90),
      fixture(w, 0, 0, true),
      ...[2, 20, 70, 150, 250].map((loss) => fixture(w, 0, -loss)),
      fixture(w, 200, 25),
    ].map((r) => r.grade),
    grades,
  );
  const rb = fixture(b, -30, 70);
  assert.equal(rb.loss, 100);
  assert.match(summary([rb], false)[1], /57.4%/);
  assert.equal(fixture(w, 15, 20).loss, 0);
  w.review.before.kind = "mate";
  assert.equal(describe(w).missed, true);
  assert.match(report("测试", [describe(w)]), /漏杀 1/);
});
test("review PGN and classroom copy preserve comments and manual grade", () => {
  const s = sample(),
    n = scope(s)[0];
  fixture(n, 10, -5);
  n.review.manual = "精彩";
  n.lesson = { shapes: [], ink: [], note: "课堂" };
  for (const copy of [Study.load(s.pgn()), branchCopy(s)]) {
    const node = scope(copy)[0];
    assert.deepEqual(node.review, n.review);
    assert.equal(node.lesson.note, "课堂");
    assert.deepEqual(node.data.comments, ["保留"]);
    assert.equal(describe(node).grade, "精彩");
  }
  assert.ok(!scope(Study.load("1. e4 {[%jy4 e30=]} *"))[0].review);
});
