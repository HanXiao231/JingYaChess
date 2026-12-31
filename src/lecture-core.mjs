import { attacks } from "chessops/attacks";
import { makeFen } from "chessops/fen";
import { makeSquare } from "chessops/util";
import { position, question, insertLine } from "./puzzle-core.mjs";
import { grade, gradingMode } from "./judging.mjs";
import { destinations } from "./game.mjs";

export function start(row, mode = "quiz", orientation = "white", index = 0) {
  const doc = JSON.parse(row.body || "{}");
  const q = doc.questions?.[index] || question();
  if (!doc.questions && row.answer) {
    insertLine(row.fen, q.root, [], row.answer);
    if (["queen", "rook", "bishop", "knight"].includes(row.category)) {
      q.mode = "goal";
      q.goal = "mate";
    }
  }
  q.mode = gradingMode(row, q);
  const pos = position(row.fen);
  return {
    row,
    q,
    index,
    count: doc.questions?.length || 1,
    mode,
    flip:
      orientation === "black" ||
      (orientation === "side" && pos.turn === "black") ||
      (orientation === "original" && !!doc.flipped),
    steps: [{ pos, node: q.root }],
    at: 0,
    ink: [],
    redo: [],
    show: false,
  };
}
export const here = (b) => b.steps[b.at];
export const fenOf = (b) => makeFen(here(b).pos.toSetup());
export const best = (b) =>
  here(b).node?.children.find((x) => x.correct !== false);
export function advance(b, input, manual = false) {
  const { pos, node } = here(b);
  const autoGrade =
    manual && b.mode === "quiz" && pos.turn === b.steps[0].pos.turn;
  const r = grade(
    pos,
    node,
    input,
    autoGrade ? { ...b.q, initial: b.steps[0].pos } : { mode: "show" },
    1 + Math.floor(b.at / 2),
  );
  b.steps.splice(++b.at, Infinity, {
    pos: r.next,
    node: r.entry,
    san: r.san,
    uci: r.uci,
    ok: r.ok,
    manual,
  });
  b.hint = false;
}
export function step(b, n) {
  b.hint = false;
  if (n < 0) b.at = Math.max(0, b.at - 1);
  else if (b.at < b.steps.length - 1) b.at++;
  else if (best(b)) advance(b, best(b).uci);
}
export function finish(b) {
  b.steps.length = b.at + 1;
  while (best(b)) advance(b, best(b).uci);
}
export function duplicate(b) {
  return {
    ...b,
    steps: b.steps.map((s) => ({ ...s, pos: s.pos.clone() })),
    ink: structuredClone(b.ink),
    layers: structuredClone(b.layers),
    undo: [],
    redo: [],
  };
}
// Geometric control includes pinned pieces. Legal targets are computed separately.
export function control(pos, kind, selected) {
  const board = pos.board,
    out = new Map(),
    counts = Array.from({ length: 64 }, () => [0, 0]);
  if (kind === "off") return out;
  for (const [from, p] of board) {
    const side = +(p.color === "black");
    for (const to of attacks(p, from, board.occupied)) {
      counts[to][side]++;
      if (["links", "in", "out"].includes(kind)) {
        const other = board.get(to);
        if (kind !== "in" && from === selected && other)
          out.set(to, p.color === other.color ? "guard" : "danger");
        if (kind !== "out" && to === selected && other)
          out.set(from, p.color === other.color ? "guard" : "danger");
      }
    }
  }
  for (let i = 0; i < 64; i++) {
    const p = board.get(i),
      c = counts[i];
    if (kind === "count" && c[0] + c[1]) out.set(i, c.join("·"));
    if (!p) continue;
    const side = +(p.color === "black");
    if (kind === "loose" && !c[side] && p.role !== "king") out.set(i, "danger");
    if (kind === "attack" && c[1 - side]) out.set(i, "danger");
    if (kind === "king" && p.role === "king" && p.color === pos.turn) {
      if (pos.isCheck()) out.set(i, "danger");
      for (const sq of destinations(pos, i)) out.set(sq, "guard");
    }
    if (kind === "fork" && p.color === pos.turn) {
      for (const to of pos.dests(i)) {
        const copy = pos.clone();
        if (
          (p.role === "pawn" && (to < 8 || to >= 56)) ||
          board.get(to)?.color === p.color
        )
          continue;
        copy.play({ from: i, to });
        if (
          attacks(p, to, copy.board.occupied)
            .intersect(copy.board[copy.turn])
            .size() >= 2
        )
          out.set(to, "guard");
      }
    }
    if (
      ["lines", "pin", "skewer"].includes(kind) &&
      ["bishop", "rook", "queen"].includes(p.role)
    ) {
      for (const block of attacks(p, i, board.occupied).intersect(
        board.occupied,
      )) {
        const behind = attacks(p, i, board.occupied.without(block))
          .diff(attacks(p, i, board.occupied))
          .intersect(board.occupied);
        for (const sq of behind)
          if (board.get(sq).color !== p.color) {
            const value = {
              king: 99,
              queen: 9,
              rook: 5,
              bishop: 3,
              knight: 3,
              pawn: 1,
            };
            const front = board.get(block),
              rear = board.get(sq);
            if (
              kind !== "lines" &&
              (front.color === p.color ||
                (kind === "pin"
                  ? value[front.role] >= value[rear.role]
                  : value[front.role] <= value[rear.role]))
            )
              continue;
            out.set(block, "danger");
            if (!out.has(sq)) out.set(sq, "guard");
          }
      }
    }
  }
  return out;
}
export function moveText(pos, from, to, promotion = "q") {
  return (
    makeSquare(from) +
    makeSquare(to) +
    (pos.board.get(from)?.role === "pawn" && (to < 8 || to >= 56)
      ? promotion
      : "")
  );
}
import { decode, mainLine } from "./puzzle-core.mjs";
// Rank reflection plus color inversion preserves pawn direction and castling files.
export function mirror(row) {
  const swap = (s) =>
    s.replace(/[A-Za-z]/g, (c) =>
      c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase(),
    );
  const [board, side, rights, ep, half, full] = row.fen.split(" ");
  const fen = [
    swap(board.split("/").reverse().join("/")),
    side === "w" ? "b" : "w",
    swap(rights).split("").sort().join(""),
    ep.replace(/[36]/g, (n) => 9 - n),
    half,
    full,
  ].join(" ");
  const transform = (pos, n) => ({
    children: n.children.map((c) => {
      const r = decode(
        pos,
        c.uci.replace(/[1-8]/g, (n) => 9 - n),
      );
      const next = pos.clone();
      next.play(r.move);
      return {
        uci: r.uci,
        san: r.san,
        correct: c.correct,
        ...transform(next, c),
      };
    }),
  });
  const b = start(row);
  const questions = Array.from({ length: b.count }, (_, i) => ({
    ...question(),
    root: transform(position(fen), start(row, "quiz", "white", i).q.root),
  }));
  const answer = mainLine(questions[0].root);
  if (!answer) throw Error("缺少主线 / Missing solution");
  return {
    fen,
    id: row.id,
    answer,
    body: JSON.stringify({
      questions,
      tags: JSON.parse(row.body || row.meta || "{}").tags,
    }),
  };
}
