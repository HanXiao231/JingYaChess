import { fen, Study } from "./game.mjs";
import { branchCopy, pathOf, atPath, nodes } from "./lesson.mjs";
import * as core from "./puzzle-core.mjs";
import { project, clean } from "./share.cjs";

export function origin(n) {
  const moves = [];
  let root = n;
  while (root.parent) {
    moves.unshift(root.data.san);
    root = root.parent;
  }
  return { path: pathOf(n), moves, start: fen(root.pos), fen: fen(n.pos) };
}
export function resolve(s, ref) {
  try {
    const n = atPath(s, ref.path),
      now = origin(n);
    if (
      now.start === ref.start &&
      now.fen === ref.fen &&
      JSON.stringify(now.moves) === JSON.stringify(ref.moves)
    )
      return n;
  } catch {}
  throw Error(
    "来源局面已改变，请重新关联 / Source changed. Relink the exercise.",
  );
}
export function extend(s, ref, line, apply = false) {
  const out = apply ? s : branchCopy(s),
    original = out.at,
    choices = new Map([...nodes(out)].map((n) => [n, n.choice]));
  out.go(resolve(out, ref));
  let added = 0;
  for (const move of line) {
    const { san, move: m } = core.decode(out.at.pos, move);
    if (!out.at.children.some((x) => x.data.san === san)) added++;
    if (!out.play(m)) throw Error("非法走法 / Illegal move");
  }
  out.go(original);
  for (const [n, c] of choices) n.choice = c;
  return added;
}
export function draft(n, lines) {
  const q = core.question(),
    f = fen(n.pos);
  for (const line of lines) core.insertLine(f, q.root, [], line);
  return core.makeRecord({ fen: f, title: "", tags: "", questions: [q] });
}
export function portable(row) {
  const v = project(row, core);
  delete v.source;
  return v;
}
export function restore(value, id) {
  const v = clean(value, core);
  return {
    id,
    category: "shared",
    fen: v.fen,
    answer: v.answer,
    body: v.questions ? JSON.stringify(v) : null,
    meta: JSON.stringify({ tags: v.tags }),
  };
}
export const key = (v) => JSON.stringify([v.fen, v.answer, v.questions]);
export function analysis(value, line) {
  const s = new Study(core.position(value.fen));
  extend(s, origin(s.root), line, true);
  return s.pgn();
}
