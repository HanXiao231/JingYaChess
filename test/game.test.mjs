import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import { parseUci, parseSquare } from "chessops/util";
import {
  Study,
  validate,
  readFen,
  fen,
  status,
  makeFen,
  destinations,
  INITIAL_FEN,
} from "../src/game.mjs";
const play = (s, line) =>
  line.split(" ").forEach((u) => assert.ok(s.play(parseUci(u)), u));
const at = (f) => new Study(validate(readFen(f)).pos);
const example = fs.readFileSync("examples/意大利开局.pgn", "utf8");
test("初始局面和非法棋步不改变棋谱", () => {
  const s = new Study();
  assert.equal(fen(s.at.pos), INITIAL_FEN);
  for (const u of ["e2e5", "e7e5", "e1g1", "e1e2", "g1g3"])
    assert.equal(s.play(parseUci(u)), false);
  assert.equal(s.dirty, false);
});
test("初始局面前三层合法叶节点数量", () => {
  function perft(p, depth) {
    if (!depth) return 1;
    let count = 0;
    for (const from of p.board[p.turn])
      for (const to of destinations(p, from)) {
        const q = p.clone();
        q.play({ from, to });
        count += perft(q, depth - 1);
      }
    return count;
  }
  const p = new Study().at.pos;
  assert.deepEqual(
    [1, 2, 3].map((d) => perft(p, d)),
    [20, 400, 8902],
  );
});
test("重复走法、主线、变例和变例内分支", () => {
  const s = new Study();
  play(s, "e2e4 e7e5 g1f3");
  const main = s.at;
  s.go(s.root);
  play(s, "e2e4 e7e5 g1f3");
  assert.equal(s.at, main);
  s.go(s.root.children[0]);
  play(s, "c7c5 g1f3");
  s.go(s.at.parent);
  play(s, "b1c3");
  const t = Study.load(s.pgn()),
    e4 = t.root.children[0];
  assert.equal(e4.children.length, 2);
  assert.equal(e4.children[1].children[1].data.san, "Nc3");
  t.promote(e4.children[1]);
  assert.equal(e4.children[0].data.san, "c5");
  t.remove(e4.children[0]);
  assert.equal(e4.children[0].data.san, "e5");
});
test("中文、注释、评价和嵌套分支 PGN 往返", () => {
  const s = Study.load(example.replace("Bc4", "Bc4 $1")),
    t = Study.load(s.pgn());
  assert.equal(t.name, s.name);
  assert.equal(t.mainEnd.data.san, "O-O");
  assert.deepEqual(t.mainEnd.move.rook, [7, 5]);
  assert.match(t.pgn(), /瞄准 f7/);
  assert.match(t.pgn(), /\$1/);
  assert.match(t.pgn(), /Bxc6/);
  assert.equal(fen(t.mainEnd.pos), fen(s.mainEnd.pos));
});
test("两翼易位与穿越将军格", () => {
  const s = at("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  assert.ok(destinations(s.at.pos, 4).includes(6));
  play(s, "e1g1 e8c8");
  assert.equal(fen(s.at.pos), "2kr3r/8/8/8/8/8/8/R4RK1 w - - 2 2");
  const t = at("4kr2/8/8/8/8/8/8/4K2R w K - 0 1");
  assert.equal(t.play(parseUci("e1g1")), false);
});
test("吃过路兵及有效期限", () => {
  const s = new Study();
  play(s, "e2e4 a7a6 e4e5 d7d5");
  assert.match(fen(s.at.pos), / d6 /);
  play(s, "e5d6");
  assert.equal(s.at.pos.board.get(parseSquare("d5")), undefined);
  s.go(s.at.parent);
  play(s, "b2b3 a6a5");
  assert.equal(s.play(parseUci("e5d6")), false);
});
test("四种升变", () => {
  for (const c of "qrbn") {
    const s = at("7k/P7/8/8/8/8/8/4K3 w - - 0 1");
    play(s, "a7a8" + c);
    assert.equal(fen(s.at.pos)[0], c.toUpperCase());
  }
});
test("将死和 PGN 结果", () => {
  const s = new Study();
  play(s, "f2f3 e7e5 g2g4 d8h4");
  assert.equal(status(s.at).result, "0-1");
  assert.match(s.pgn(), /Qh4# 0-1/);
  assert.equal(s.play(parseUci("h2h3")), false);
});
test("逼和、子力不足、50 和 75 回合", () => {
  assert.equal(status(at("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1").at).end, "逼和");
  assert.match(status(at("7k/8/6K1/8/8/8/8/8 w - - 0 1").at).end, /子力/);
  for (const [n, k] of [
    [100, "claim"],
    [150, "end"],
  ])
    assert.ok(status(at("7k/8/6K1/8/8/8/8/R7 w - - " + n + " 77").at)[k]);
});
test("三次重复提示、五次重复终局，分支历史独立", () => {
  const s = new Study(),
    cycle = "g1f3 g8f6 f3g1 f6g8";
  for (let i = 0; i < 2; i++) play(s, cycle);
  assert.equal(status(s.at).claim, "三次重复");
  for (let i = 0; i < 2; i++) play(s, cycle);
  assert.match(status(s.at).end, /五次/);
  s.go(s.root);
  play(s, "b1c3");
  assert.equal(s.at.repeat, 1);
});
test("FEN 黑先自定义起点、回合及标准 PGN 回读", () => {
  const s = at("7k/8/6K1/8/8/8/8/R7 b - - 1 16");
  play(s, "h8g8");
  assert.match(s.pgn(), /16\.\.\. Kg8/);
  assert.equal(fen(Study.load(s.pgn()).mainEnd.pos), fen(s.at.pos));
});
test("非标准可序列化、拒绝非法输入及多盘合并", () => {
  const f = "8/8/8/3Q4/8/8/8/8 w - - 0 1";
  assert.equal(makeFen(readFen(f)), f);
  assert.ok(validate(readFen(f)).reason);
  assert.throws(() => readFen("broken"));
  assert.throws(() => Study.load("1. e4 e5 2. Qh8 *"));
  assert.throws(() => Study.load(example + "\n\n" + example));
});
test("可申请和棋，保存后主线结果不丢失", () => {
  const s = new Study();
  for (let i = 0; i < 2; i++) play(s, "g1f3 g8f6 f3g1 f6g8");
  assert.ok(s.claim());
  const t = Study.load(s.pgn());
  assert.equal(status(t.mainEnd).end, "已申请和棋");
  assert.equal(t.headers.get("Result"), "1/2-1/2");
});
test("王车错位、过路格错误与双王相邻", () => {
  for (const f of [
    "4k3/8/8/8/8/8/8/3K3R w K - 0 1",
    "4k3/8/8/8/8/8/8/4K3 b - a3 0 1",
    "8/8/8/8/8/8/4k3/4K3 w - - 0 1",
  ])
    assert.ok(validate(readFen(f)).reason);
});
