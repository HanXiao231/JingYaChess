export const identity = (r) =>
  r.sourceId ? "id" + r.sourceId : "n" + r.number;
export function pairAnswers(pages, keys) {
  const rows = pages.filter((p) => !p.skip).flatMap((p) => p.rows);
  const counts = new Map();
  for (const r of rows)
    for (const k of new Set([identity(r), "n" + r.number]))
      counts.set(k, (counts.get(k) || 0) + 1);
  for (const r of rows) {
    if (r.checked || r.edited || r.answer) continue;
    const k = keys.has(identity(r)) ? identity(r) : "n" + r.number;
    if (!keys.has(k)) continue;
    r.ambiguous = counts.get(k) !== 1 || !keys.get(k);
    if (!r.ambiguous) r.answer = keys.get(k);
  }
}
export function pageRange(input, total) {
  const pages = new Set();
  for (const part of input.split(/[,，]/)) {
    const m = part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!m || +m[1] < 1 || +(m[2] ?? m[1]) > total || +m[2] < +m[1])
      throw Error("页码无效 / Invalid page range");
    for (let i = +m[1]; i <= +(m[2] ?? m[1]); i++) pages.add(i - 1);
  }
  return [...pages].sort((a, b) => a - b);
}
export function scaled(box, w, h, width, height) {
  if (!w || !h || Math.abs(w / h - width / height) > 0.035)
    throw Error("页面比例不同 / Page ratio mismatch");
  const x = Math.round((box.x * width) / w),
    y = Math.round((box.y * height) / h);
  return {
    x,
    y,
    size: Math.min(width - x, height - y, Math.round((box.size * width) / w)),
  };
}
export function invalidateReview(row) {
  row.checked = false;
  row.reviewed = false;
  delete row.outcome;
  delete row.importId;
  delete row.deferred;
}
export function needsReview(row) {
  if (row.deferred || (row.ambiguous && !row.answer) || !row.answer?.trim())
    return true;
  if (row.reviewed) return false;
  return (
    !row.checked ||
    !!row.uncertain?.length ||
    !!row.hatch ||
    parseFloat(row.score) < 75
  );
}
export function undoReview(pages, removed) {
  const ids = new Set(removed);
  for (const page of pages)
    for (const row of page.rows)
      if (
        ids.has(row.importId) ||
        (ids.size &&
          row.importId == null &&
          ["Added", "新增"].includes(row.outcome))
      )
        invalidateReview(row);
}
export function sourceSquare(i, flip) {
  const n = flip ? 63 - i : i;
  return "abcdefgh"[n % 8] + (8 - (n >> 3));
}
export function report(pages, problem, en) {
  const t = (a, b) => (en ? b : a);
  const lines = [
    t(
      "原页码\t队列序号\t题号\t状态\t疑格数\t样式匹配度\t已修改\t原因",
      "Source page\tQueue\tNo.\tStatus\tUncertain squares\tStyle match\tEdited\tReason",
    ),
  ];
  pages.forEach((p, i) => {
    for (const r of p.rows.length ? p.rows : [null]) {
      const state = p.skip
        ? t("跳过", "Skipped")
        : !r
          ? t("无棋盘", "No board")
          : r.outcome ||
            (needsReview(r) ? t("待核", "Pending") : t("已核", "Reviewed"));
      lines.push(
        [
          p.page ?? i + 1,
          i + 1,
          r?.number || "-",
          state,
          r?.uncertain?.length ?? "-",
          r?.score ?? "-",
          r?.edited ? "✓" : "-",
          r
            ? r.ambiguous && !r.answer
              ? t("重号或多解待核", "Ambiguous key")
              : problem(r) ||
                (needsReview(r)
                  ? (r.uncertain || [])
                      .map((i) => sourceSquare(i, r.flip))
                      .join(" ")
                  : "")
            : "",
        ]
          .map((x) =>
            String(x)
              .replace(/[\t\r\n]/g, " ")
              .replace(/^[=+@-]/, "'$&"),
          )
          .join("\t"),
      );
    }
  });
  return lines.join("\n");
}
