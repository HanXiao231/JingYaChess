import { position, decode, mainLine } from "./puzzle-core.mjs";
import { legal, engineGrade } from "./judging.mjs";
import { fen } from "./game.mjs";
import { objective, recordFor } from "./forge-core.mjs";
export const factors = [
  ["子数", "Material", 1],
  ["计算长度", "Line length", 3],
  ["候选着", "Candidates", 1],
  ["防守选择", "Defenses", 1],
  ["非连续将军", "Non-forcing play", 1],
  ["安静着", "Quiet moves", 1],
  ["可能弃子", "Possible sacrifice", 1],
  ["特殊规则", "Special rules", 1],
  ["战术主题", "Motif", 1],
  ["来源难度", "Source difficulty", 1],
];
export const weights = factors.map((f) => f[2]);
const clamp = (n) => Math.max(0, Math.min(1, n));
export function estimate(item, w = weights) {
  const p = position(item.fen),
    q = item.questions?.[0],
    line = (q ? mainLine(q.root) : item.answer || "")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
  const pieces = p.board.occupied.size(),
    candidates = [...legal(p)].length;
  let defenses = 0,
    quiet = 0,
    checks = 0,
    sac = false,
    special = false;
  for (const [i, u] of line.entries()) {
    const { move, san } = decode(p, u);
    if (i % 2 === 1) defenses = Math.max(defenses, [...legal(p)].length);
    else {
      if (/[+#]/.test(san)) checks++;
      if (!/[x+#]/.test(san)) quiet++;
      if (
        move.promotion ||
        san.startsWith("O-O") ||
        (p.epSquare === move.to && p.board.get(move.from).role === "pawn")
      )
        special = true;
    }
    p.play(move);
    if (
      i % 2 === 0 &&
      line[i + 1] &&
      p.board.get(move.to)?.role !== "pawn" &&
      !san.includes("x")
    ) {
      const reply = decode(p, line[i + 1]);
      if (reply.san.includes("x") && reply.move.to === move.to) sac = true;
    }
  }
  const n = Math.max(1, Math.ceil(line.length / 2));
  const raw = [
    (pieces - 4) / 28,
    (n - 1) / 5,
    (candidates - 5) / 40,
    defenses / 35,
    1 - checks / n,
    quiet / n,
    +sac,
    +special,
    /deflection|intermezzo|discovered|sacrifice|attraction|doubleCheck/.test(
      item.tags,
    )
      ? 1
      : /fork|pin|skewer|mateIn2/.test(item.tags)
        ? 0.45
        : 0,
    item.rating ? (item.rating - 700) / 1800 : 0,
  ];
  const contributions = raw.map(
    (v, i) =>
      clamp(v) * Math.max(0, Math.min(4, Number(w[i] ?? weights[i]) || 0)),
  );
  return {
    level: Math.max(
      1,
      Math.min(10, Math.round(1 + contributions.reduce((a, b) => a + b, 0))),
    ),
    contributions,
    pieces,
    candidates,
    defenses,
    plies: line.length,
  };
}
export function levelLabel(level, en = false, mode = "both") {
  const name = (
    en
      ? ["Beginner", "Elementary", "Intermediate", "Advanced", "Expert"]
      : ["启蒙", "基础", "进阶", "提高", "挑战"]
  )[Math.ceil(level / 2) - 1];
  const stars =
    "★".repeat(Math.ceil(level / 2)) + "☆".repeat(5 - Math.ceil(level / 2));
  return mode === "stars"
    ? stars
    : mode === "ten"
      ? (en ? "Level " : "教学难度 ") + level + "/10"
      : mode === "name"
        ? name
        : name + " · " + stars;
}
export function settings() {
  try {
    return JSON.parse(localStorage.getItem("jySmart140") || "null") || {};
  } catch {
    return {};
  }
}
export function levelForRow(row, en) {
  try {
    const data = JSON.parse(row.body || row.meta || "{}"),
      cfg = settings();
    const manual = data.questions?.[0]?.difficulty || data.difficulty;
    const n =
      manual ||
      estimate({ ...data, fen: row.fen, answer: row.answer }, cfg.weights)
        .level;
    return (
      (manual ? "" : en ? "Estimated · " : "估算 · ") +
      levelLabel(n, en, cfg.display)
    );
  } catch {
    return "";
  }
}
export function normalizeRows(pos, rows) {
  return rows
    .filter((r) => r.pv?.length)
    .map((r) => ({ ...r, pv: [decode(pos, r.pv[0]).uci, ...r.pv.slice(1)] }));
}
export async function compare(pos, input, rows, tolerance, request) {
  const uci = decode(pos, input).uci,
    ranked = normalizeRows(pos, rows);
  if (!ranked.length || ranked[0].rank !== 1 || !ranked[0].depth)
    return { ok: null };
  const best = ranked[0].pv[0];
  let pair = ranked;
  if (
    best !== uci &&
    !ranked.some((r) => r.pv[0] === uci && r.depth === ranked[0].depth)
  ) {
    pair = normalizeRows(pos, await request([best, uci]));
    if (
      pair.length !== 2 ||
      pair[0].rank !== 1 ||
      pair[1].rank !== 2 ||
      pair[0].depth !== pair[1].depth ||
      ![best, uci].every((u) => pair.some((r) => r.pv[0] === u))
    )
      return { ok: null };
  }
  return {
    ok: engineGrade(pair, uci, tolerance),
    depth: pair[0].depth,
    evidence: pair
      .filter((r) => [uci, pair[0].pv[0]].includes(r.pv[0]))
      .map((r) => [r.pv[0], r.kind, r.value].join(" "))
      .join(" / "),
    best: decode(pos, pair[0].pv[0]).san,
  };
}
export function fromEngine(
  f,
  rows,
  plies,
  unique = false,
  customWeights = weights,
) {
  const p = position(f),
    top = rows[0];
  if (!top?.pv?.length || top.rank !== 1)
    throw Error("未取得主线 / Missing principal variation");
  if (unique) {
    const alt = rows[1];
    if (
      !alt ||
      alt.depth !== top.depth ||
      !(
        (top.kind === "cp" &&
          alt.kind === "cp" &&
          top.value - alt.value >= 100) ||
        (top.kind === "mate" &&
          top.value > 0 &&
          (alt.kind === "cp" || alt.value < 0))
      )
    )
      throw Error("未确认首着明显领先 / No clear first move");
  }
  const line = [];
  for (const u of top.pv.slice(0, plies)) {
    const step = decode(p, u);
    line.push(step.san);
    p.play(step.move);
    if (p.isEnd()) break;
  }
  const kind =
    p.isCheckmate() && line.length % 2 === 1
      ? "mateIn" + Math.ceil(line.length / 2)
      : [
          "doubleCheck",
          "discoveredCheck",
          "promotion",
          "enPassant",
          "castling",
          "fork",
          "pin",
          "skewer",
          "hangingPiece",
        ].find((k) => objective(f, line[0], k)) || "tactical";
  const item = recordFor(f, [line], kind, {
    title: "Stockfish · " + line[0],
    source: "Stockfish 19 · d" + top.depth,
  });
  item.questions[0].difficulty = estimate(item, customWeights).level;
  return item;
}
export async function audit(item, opt, request, stop, progress) {
  const p = position(item.fen),
    steps = mainLine(item.questions[0].root).split(" ").filter(Boolean);
  const results = [];
  for (const [i, u] of steps.entries()) {
    if (stop()) break;
    progress(i + 1, steps.length);
    const step = decode(p, u),
      job = { ...opt, position: fen(p) };
    const rows = await request(job);
    if (stop()) break;
    const result = await compare(p, u, rows, opt.tolerance, (restrict) =>
      request({ ...job, restrict }),
    );
    results.push({ ...result, san: step.san, side: p.turn });
    p.play(step.move);
  }
  return results;
}

export async function auditTree(item, opt, request, stop, progress) {
  const positions = [];
  for (const [qi, q] of item.questions.entries()) {
    const visit = (p, parent, path) => {
      if (!parent.children.length) return;
      if (positions.length >= 500)
        throw Error(
          "请拆分超过500个分支局面的题目 / Split trees above 500 positions",
        );
      positions.push({ p, parent, path });
      for (const [j, child] of parent.children.entries()) {
        const next = p.clone();
        next.play(decode(p, child.uci).move);
        visit(next, child, path + "." + (j + 1));
      }
    };
    visit(position(item.fen), q.root, "Q" + (qi + 1));
  }
  const results = [];
  for (const [index, { p, parent, path }] of positions.entries()) {
    if (stop()) break;
    progress(index + 1, positions.length);
    const job = { ...opt, position: fen(p), background: true };
    const rows = await request(job);
    for (const [j, child] of parent.children.entries()) {
      if (stop()) return results;
      const comparison = await compare(
        p,
        child.uci,
        rows,
        opt.tolerance,
        (restrict) => request({ ...job, restrict }),
      );
      results.push({
        ...comparison,
        path: path + "." + (j + 1),
        san: decode(p, child.uci).san,
        expected: child.correct !== false,
      });
    }
  }
  return results;
}
