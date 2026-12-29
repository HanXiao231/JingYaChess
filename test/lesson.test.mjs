import { test } from "node:test";
import assert from "node:assert/strict";
import { Study } from "../src/game.mjs";
import {
  dataFor,
  branchCopy,
  History,
  toggleShape,
  nodes,
  emptyLayer,
} from "../src/lesson.mjs";
import { parseUci } from "chessops/util";
const shape = {
  type: "arrow",
  color: "R",
  from: 12,
  to: 28,
  width: 12,
  alpha: 0.86,
};
test("标准箭头和格子标记往返，起点手写、书签、讲义及支线保持独立", () => {
  const s = Study.load(
    "{开头} 1. e4 {白兵 [%cal Ge2e4] [%csl Rd5]} (1. d4 {后兵}) 1... e5 *",
  );
  const [a, b] = s.root.children;
  assert.equal(a.lesson.shapes.length, 2);
  assert.equal(a.data.comments[0], "白兵");
  dataFor(s.root).ink.push({
    color: "Y",
    width: 9,
    alpha: 1,
    points: [
      [1, 2],
      [100, 80],
    ],
  });
  Object.assign(dataFor(b), {
    start: true,
    bookmark: "后兵",
    note: "文字[]{}\n引导思考。",
    shapes: [shape],
  });
  const pgn = s.pgn();
  assert.match(pgn, /\[%cal Ge2e4\]/);
  const t = Study.load(pgn);
  assert.deepEqual(t.root.lesson, s.root.lesson);
  assert.deepEqual(t.root.children[1].lesson, b.lesson);
  assert.equal(t.root.children[0].lesson.shapes.length, 2);
  assert.equal(t.pgn(), pgn);
});
test("教案副本保留进度和变例选择，演示不污染备课", () => {
  const s = Study.load("1. e4 (1. d4 d5) e5 *");
  s.go(s.root.children[1].children[0]);
  const old = s.pgn();
  const t = branchCopy(s);
  assert.equal(t.at.data.san, "d5");
  assert.equal(t.root.choice.data.san, "d4");
  t.play(parseUci("c2c4"));
  dataFor(t.root).note = "临时";
  assert.equal(s.pgn(), old);
  assert.equal([...nodes(t)].length, [...nodes(s)].length + 1);
});
test("单层撤销、重做和重复标记取消", () => {
  const l = emptyLayer(),
    h = new History();
  h.change(l, { shapes: [shape] });
  h.change(l, { ink: [1] });
  h.change(l, { ink: [], shapes: [] });
  h.step(l, false, "shapes");
  assert.deepEqual(l.shapes, [shape]);
  assert.deepEqual(l.ink, []);
  h.step(l, true, "shapes");
  assert.deepEqual(l.shapes, []);
  h.step(l, false, "ink");
  assert.deepEqual(l.ink, [1]);
  assert.equal(toggleShape([shape], shape).length, 0);
  assert.equal(toggleShape([shape], { ...shape, color: "B" }).length, 1);
});
test("标注局面与普通文本隔离，异常载荷拒绝", async () => {
  const { packPosition, unpackPosition } = await import("../src/lesson.mjs");
  const fen = "8/8/8/8/3Q4/8/8/8 w - - 0 1";
  const layer = { shapes: [shape], ink: [] };
  assert.deepEqual(unpackPosition(packPosition(fen, layer)), { fen, layer });
  assert.throws(() => unpackPosition('{"format":"unknown"}'));
});
