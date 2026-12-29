import { nodes, grades } from "./lesson.mjs";
import { cp, format } from "./analysis-core.mjs";
export { grades };
export const method =
  "分数以白方为正。将杀按 ±1500 厘兵折算。损失 L 为行棋方走前减走后，最低为零。每步准确率 100 × exp(−L/180)，双方分别取算术平均。优先标记漏杀为错失机会。其余首选走法记最佳，多线同深度下若比次选好至少 180 厘兵且 L ≤ 25 记精彩，好至少 80 且 L ≤ 25 记好棋。非首选若丢掉强制杀，或从领先至少 200 跌到 50 以下，记错失机会。其余按 L 的 15、45、100、200 分界依次为优秀、正常、可疑、失误、严重失误。关键点包括精彩、好棋、漏杀、错失机会或损失至少 100。人工评级仅更改分类。有限深度可能误判，非官方等级。";
export function scope(
  study,
  { branches = false, side = "both", from = 1, to = Infinity } = {},
) {
  const list = [];
  for (const n of nodes(study)) {
    if (!n.parent) continue;
    const p = n.parent.pos;
    if (
      (side === "both" || side === p.turn) &&
      p.fullmoves >= from &&
      p.fullmoves <= to
    )
      list.push(n);
  }
  if (branches) return list;
  const main = new Set();
  for (let n = study.root; n; n = n.children[0]) main.add(n);
  return list.filter((n) => main.has(n));
}
export function describe(n) {
  const { before: b, after: a, manual } = n.review;
  const white = n.parent.pos.turn === "white",
    sign = white ? 1 : -1;
  const pre = sign * cp(b),
    post = sign * cp(a),
    loss = Math.max(0, pre - post);
  const best = b.pv[0] === n.data.san;
  const missed =
    b.kind === "mate" && pre > 0 && !(a.kind === "mate" && post > 0);
  const gap = b.gap || 0;
  let auto;
  if (missed) auto = "错失机会";
  else if (best)
    auto =
      loss <= 25 && gap >= 180
        ? "精彩"
        : loss <= 25 && gap >= 80
          ? "好棋"
          : "最佳";
  else if (pre >= 200 && post < 50) auto = "错失机会";
  else
    auto =
      loss < 15
        ? "优秀"
        : loss < 45
          ? "正常"
          : loss < 100
            ? "可疑"
            : loss < 200
              ? "失误"
              : "严重失误";
  const grade = manual || auto;
  const key =
    missed ||
    loss >= 100 ||
    ["精彩", "好棋", "错失机会", "失误", "严重失误"].includes(grade);
  const move = n.parent.pos.fullmoves + (white ? ". " : "... ") + n.data.san;
  const reason =
    (best ? "命中首选" : "未选首选") +
    (missed ? " · 漏杀" : "") +
    (b.gap != null ? " · 首选与次选差 " + gap + " cp" : "") +
    " · 自动 " +
    auto;
  return {
    n,
    white,
    auto,
    grade,
    loss,
    missed,
    move,
    reason,
    key,
    accuracy: 100 * Math.exp(-loss / 180),
  };
}
export function summary(rows, white) {
  const moves = rows.filter((r) => r.white === white);
  const avg = (k) =>
    moves.length
      ? (moves.reduce((sum, r) => sum + r[k], 0) / moves.length).toFixed(1)
      : "—";
  const counts = grades
    .map((g) => [g, moves.filter((r) => r.grade === g).length])
    .filter((x) => x[1])
    .map((x) => x.join(" "))
    .join("　");
  return [
    (white ? "白方" : "黑方") + " · " + moves.length + " 手",
    moves.length
      ? avg("accuracy") + "% 准确率　" + avg("loss") + " 平均厘兵损失"
      : "暂无评分",
    counts,
  ];
}
export function branch(n) {
  let labels = [];
  while (n.parent) {
    const i = n.parent.children.indexOf(n);
    if (i)
      labels.unshift(
        n.parent.pos.fullmoves +
          (n.parent.pos.turn === "white" ? "." : "...") +
          n.data.san,
      );
    n = n.parent;
  }
  return labels.length ? "支线 " + labels.join(" / ") : "主线";
}
export function report(name, rows) {
  const lines = [
    "静雅棋境 · " + name,
    ...summary(rows, true),
    ...summary(rows, false),
    "关键点 " +
      rows.filter((r) => r.key).length +
      "　漏杀 " +
      rows.filter((r) => r.missed).length,
    method,
    "",
  ];
  for (const r of rows) {
    const { before: b, after: a, manual, engine } = r.n.review;
    lines.push(
      branch(r.n) +
        "　" +
        r.move +
        "　" +
        r.grade +
        (manual ? "（人工）" : "") +
        (r.key ? " ★" : ""),
      format(b) + " → " + format(a) + "　损失 " + r.loss + " cp　" + r.reason,
      "推荐 " +
        b.pv.join(" ") +
        "　实战 " +
        r.n.data.san +
        (a.pv.length ? " · 引擎续着 " + a.pv.join(" ") : " · 终局"),
      engine + "　深度 " + b.depth + " / " + (a.terminal ? "终局" : a.depth),
      "",
    );
  }
  return lines.join("\r\n");
}
