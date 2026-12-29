import { Study, readFen, validate, fen } from "./game.mjs";
import { parseSan, makeSan } from "chessops/san";
import { parseUci, makeUci } from "chessops/util";
import { normalizeMove } from "chessops/chess";
export function position(f) {
  const { pos, reason } = validate(readFen(f));
  if (!pos) throw Error(reason);
  return pos;
}
export function decode(pos, input) {
  const s = input.trim(),
    u = parseUci(s);
  const m = u ? normalizeMove(pos, u) : parseSan(pos, s);
  if (!m || !pos.isLegal(m) || pos.isEnd())
    throw Error("非法走法 / Illegal move: " + s);
  return { move: m, uci: makeUci(m), san: makeSan(pos, m) };
}
export function question() {
  return {
    zh: "",
    en: "",
    points: 10,
    difficulty: 1,
    notes: "",
    root: { children: [] },
  };
}
export function follow(f, root, path) {
  const pos = position(f);
  let node = root;
  for (const i of path) {
    node = node.children[i];
    if (!node) throw Error("Invalid branch");
    pos.play(decode(pos, node.uci).move);
  }
  return { node, pos };
}
export function insertLine(f, root, path, line) {
  const tokens = line
    .replace(/\d+\.(?:\.\.)?/g, " ")
    .split(/\s+/)
    .filter((x) => x && x !== "*");
  if (!tokens.length) throw Error("请输入走法 / Enter moves");
  const { node, pos } = follow(f, root, path);
  const plan = tokens.map((s, i) => {
    try {
      const { move, uci, san } = decode(pos, s);
      pos.play(move);
      return { uci, san };
    } catch (e) {
      throw Error("#" + (i + 1) + " · " + e.message);
    }
  });
  let parent = node;
  const result = [...path];
  for (const step of plan) {
    let index = parent.children.findIndex((m) => m.uci === step.uci);
    if (index < 0)
      index =
        parent.children.push({ ...step, correct: true, children: [] }) - 1;
    parent = parent.children[index];
    result.push(index);
  }
  return result;
}
export function mainLine(root) {
  const moves = [];
  for (let n = root; n;) {
    n = n.children.find((m) => m.correct !== false);
    if (n) moves.push(n.san);
  }
  return moves.join(" ");
}
export function checkTree(f, root) {
  const start = position(f);
  let count = 0;
  function visit(pos, n, depth) {
    if (++count > 3000 || depth > 256 || !Array.isArray(n.children))
      throw Error("Invalid tree size");
    const seen = new Set();
    for (const c of n.children) {
      const { move, uci, san } = decode(pos, c.uci);
      if (seen.has(uci)) throw Error("Duplicate move");
      seen.add(uci);
      c.san = san;
      c.uci = uci;
      const p = pos.clone();
      p.play(move);
      visit(p, c, depth + 1);
    }
  }
  visit(start, root, 0);
  return fen(start);
}
export function fromPGN(text, ply = 0) {
  let n = Study.load(text).root;
  while (ply-- > 0) {
    n = n.children[0];
    if (!n) throw Error("超出主线 / Outside main line");
  }
  function build(node) {
    return {
      children: node.children.map((c) => ({
        ...build(c),
        uci: decode(node.pos, c.data.san).uci,
        san: c.data.san,
        correct: true,
        note: c.data.comments?.join(" ") || "",
      })),
    };
  }
  return { fen: fen(n.pos), root: build(n) };
}
export function makeRecord(raw) {
  const item = structuredClone(raw);
  if (!item.questions?.length) throw Error("Missing question");
  for (const q of item.questions) item.fen = checkTree(item.fen, q.root);
  item.side = item.fen.split(" ")[1];
  item.answer = mainLine(item.questions[0].root);
  return item;
}
