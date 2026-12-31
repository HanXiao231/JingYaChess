// Helpers shared by the filter dialog, catalog worker and editor.
const keys = [
  "squares",
  "explanation",
  "auditState",
  "firstChoices",
  "usedMode",
  "usedFrom",
  "usedTo",
];
function squares(value = "") {
  const map = new Map();
  for (const token of value
    .trim()
    .split(/[\s,，;；]+/)
    .filter(Boolean)) {
    const m = /^([KQRBNPkqrbnp.])([a-h])([1-8])$/.exec(token);
    if (!m) throw Error("请按 Ke1、ke8、.d4 填写 / Use Ke1, ke8, .d4");
    const at = (8 - Number(m[3])) * 8 + "abcdefgh".indexOf(m[2]);
    if (map.has(at) && map.get(at) !== m[1])
      throw Error("同一格条件冲突 / Conflicting square");
    map.set(at, m[1]);
  }
  return map;
}
function criteria(f) {
  const fields = {
    explanation: ["yes", "no"],
    auditState: ["pass", "differs", "pending", "none"],
    firstChoices: ["one", "many", "none"],
    usedMode: ["used", "unused"],
  };
  for (const [key, list] of Object.entries(fields))
    if (f[key] && !list.includes(f[key]))
      throw Error("筛选选项无效 / Invalid filter");
  const placements = squares(f.squares);
  function boundary(value, after = false) {
    if (!value) return null;
    const d = new Date(value + "T00:00:00");
    if (
      !/^\d{4}-\d\d-\d\d$/.test(value) ||
      !Number.isFinite(+d) ||
      d.getDate() !== +value.slice(-2)
    )
      throw Error("日期无效 / Invalid date");
    if (after) d.setDate(d.getDate() + 1);
    return d.toISOString();
  }
  const start = boundary(f.usedFrom),
    end = boundary(f.usedTo, true);
  if (start && end && start >= end)
    throw Error("起始日期不能晚于结束日期 / Check date range");
  return { placements, start, end };
}
function matchBoard(fen, map) {
  const board = fen
    .split(" ")[0]
    .replaceAll("/", "")
    .replace(/[1-8]/g, (n) => ".".repeat(+n));
  for (const [at, c] of map) if (board[at] !== c) return false;
  return true;
}
function status(item, fen, answer) {
  const r = item.lineAudit;
  return r &&
    r.fen === fen &&
    r.answer === answer &&
    ["pass", "differs", "pending"].includes(r.state)
    ? r.state
    : "none";
}
function matchDetails(raw, fen, answer, f) {
  const item = JSON.parse(raw || "{}");
  if (f.auditState && status(item, fen, answer) !== f.auditState) return false;
  const qs = item.questions || [];
  if (f.firstChoices) {
    const count = qs.length
      ? new Set(
          (qs[0].root?.children || [])
            .filter((c) => c.correct !== false)
            .map((c) => c.uci || c.san),
        ).size
      : answer?.trim()
        ? 1
        : 0;
    if (f.firstChoices !== (count > 1 ? "many" : count ? "one" : "none"))
      return false;
  }
  if (f.explanation) {
    const hasNote = (n) => !!n?.note?.trim() || n?.children?.some(hasNote);
    if (
      qs.some((q) => q.notes?.trim() || hasNote(q.root)) !==
      (f.explanation === "yes")
    )
      return false;
  }
  return true;
}
function nextNumber(value) {
  const text = String(value || "").trim();
  return text
    ? text.replace(/\d+$/, (n) =>
        String(BigInt(n) + 1n).padStart(n.length, "0"),
      )
    : "";
}
const inheritable = [
  "number",
  "source",
  "page",
  "author",
  "tags",
  "folder",
  "title",
];
function inherit(previous, fields) {
  const result = {};
  for (const k of inheritable)
    if (fields.includes(k) && previous[k])
      result[k] = k === "number" ? nextNumber(previous[k]) : previous[k];
  return result;
}
module.exports = {
  criteria,
  matchBoard,
  matchDetails,
  keys,
  status,
  squares,
  inherit,
  nextNumber,
  inheritable,
};
