import { makeUci, parseUci } from "chessops/util";
import { makeSan } from "chessops/san";
import { makeFen, fen, INITIAL_FEN, status } from "./game.mjs";
export const value = {
  pawn: 1,
  knight: 3,
  bishop: 3,
  rook: 5,
  queen: 9,
  king: 0,
};
export function material(pos) {
  let total = 0;
  for (const [, p] of pos.board)
    total += value[p.role] * (p.color === "white" ? 1 : -1);
  return total;
}
export function history(n) {
  const steps = [];
  while (n.parent) {
    steps.unshift(n);
    n = n.parent;
  }
  return { root: n, steps };
}
export function position(n) {
  const { root, steps } = history(n);
  return (
    fen(root.pos) +
    (steps.length
      ? " moves " + steps.map((node) => makeUci(node.move)).join(" ")
      : "")
  );
}
export function captured(n, color) {
  const pieces = [];
  for (const step of history(n).steps) {
    const p = step.parent.pos;
    if (p.turn !== color || !step.data.san.includes("x")) continue;
    pieces.push(p.board.get(step.move.to)?.role || "pawn");
  }
  return pieces.sort((a, b) => value[a] - value[b]);
}
export function lineFor(n, info) {
  const p = n.pos.clone(),
    sans = [],
    moves = [],
    positions = [];
  for (const token of info.pv) {
    const m = parseUci(token);
    if (!m || !p.isLegal(m)) break;
    sans.push(makeSan(p, m));
    moves.push(m);
    p.play(m);
    positions.push(p.clone());
  }
  if (!moves.length) return null;
  const sign = n.pos.turn === "white" ? 1 : -1;
  return {
    depth: info.depth,
    rank: info.rank,
    kind: info.kind,
    score: info.value * sign,
    sans,
    moves,
    positions,
  };
}
export function terminal(n) {
  const s = status(n);
  if (!s.end) return null;
  return {
    kind: s.result === "1/2-1/2" ? "cp" : "mate",
    score: s.result === "1-0" ? 1 : s.result === "0-1" ? -1 : 0,
    terminal: true,
  };
}
export function format(x) {
  if (!x) return "—";
  if (x.kind === "mate")
    return (
      (x.score < 0 ? "−" : "") + "#" + (x.terminal ? 0 : Math.abs(x.score))
    );
  return (x.score > 0 ? "+" : "") + (x.score / 100).toFixed(2);
}
export function cp(x) {
  return x.kind === "mate" ? Math.sign(x.score) * 1500 : x.score;
}
export function percent(x) {
  return 100 / (1 + Math.exp(-cp(x) / 240));
}
export function endNode(s) {
  let n = s.root;
  while (n.children.length) n = n.children[0];
  return n;
}
export function indexOpenings(text, positions = {}) {
  const lines = new Map();
  for (const row of text.split(/\r?\n/)) {
    const [eco, name, pgn] = row.split("\t");
    if (!pgn || eco === "eco") continue;
    lines.set(pgn.replace(/\d+\.\s*/g, "").trim(), { eco, name, pgn });
  }
  return (n) => {
    const { root, steps } = history(n);
    if (fen(root.pos) !== INITIAL_FEN) return;
    let entry,
      key = "";
    for (const step of steps.slice(0, 60)) {
      key += (key ? " " : "") + step.data.san;
      const exact = lines.get(key),
        other =
          !exact &&
          positions[
            makeFen(step.pos.toSetup()).split(" ").slice(0, 4).join(" ")
          ];
      if (exact) entry = exact;
      else if (lines.has(other))
        entry = { ...lines.get(other), transposed: true };
    }
    return entry;
  };
}
