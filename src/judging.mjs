import { decode } from "./puzzle-core.mjs";
import { makeSquare } from "chessops/util";
export function* legal(pos) {
  for (const [from, squares] of pos.allDests())
    for (const to of squares) {
      if (pos.board.get(from).role === "pawn" && (to < 8 || to >= 56)) {
        for (const promotion of ["queen", "rook", "bishop", "knight"])
          yield { from, to, promotion };
      } else yield { from, to };
    }
}
// Return null when the search budget is exhausted, never a guessed verdict.
export function forced(pos, attacker, remaining, budget = { nodes: 12000 }) {
  if (--budget.nodes < 0) return null;
  if (pos.isCheckmate()) return pos.turn !== attacker;
  if (remaining <= 0 || pos.isEnd()) return false;
  const attack = pos.turn === attacker;
  for (const m of legal(pos)) {
    const p = pos.clone();
    p.play(m);
    const score = forced(p, attacker, remaining - Number(attack), budget);
    if (score === null) return null;
    if (score === attack) return attack;
  }
  return !attack;
}
const values = { pawn: 1, knight: 3, bishop: 3, rook: 5, queen: 9, king: 0 };
function balance(p, side) {
  let v = 0;
  for (const [, pc] of p.board)
    v += values[pc.role] * (pc.color === side ? 1 : -1);
  return v;
}
export function grade(pos, parent, input, rule, index = 1) {
  const { move, san, uci } = decode(pos, input);
  const next = pos.clone();
  next.play(move);
  const entry = parent?.children.find((c) => c.uci === uci);
  const choices = parent?.children.filter((c) => c.correct !== false) || [];
  const mode = rule.mode || "multi";
  let ok = null;
  if (mode === "goal" || (mode === "hybrid" && !entry)) {
    switch (rule.goal || "mate") {
      case "mate":
        ok = forced(next, pos.turn, (rule.limit || 1) - index);
        break;
      case "check":
        ok = next.isCheck();
        break;
      case "capture":
        ok =
          san.includes("x") &&
          (!rule.target || makeSquare(move.to) === rule.target);
        break;
      case "reach":
        ok = makeSquare(move.to) === rule.target;
        break;
      case "material":
        ok =
          balance(next, pos.turn) - balance(pos, pos.turn) >= (rule.gain || 1);
        break;
      case "legal":
        ok = true;
        break;
    }
  } else if (mode === "multi" || mode === "strict" || mode === "hybrid") {
    if (choices.length || entry)
      ok =
        !!entry &&
        entry.correct !== false &&
        (mode !== "strict" || choices[0] === entry);
  }
  return { next, entry, ok, san, uci };
}
export function engineGrade(rows, uci, tolerance) {
  if (!rows?.length) return null;
  const best = rows[0],
    candidate = rows.find((r) => r.pv[0] === uci);
  if (!candidate || candidate.depth !== best.depth) return null;
  if (best.pv[0] === uci) return true;
  if (!tolerance) return false;
  if (best.kind !== "cp" || candidate.kind !== "cp") return null;
  return best.value - candidate.value <= Math.round(tolerance * 100);
}
