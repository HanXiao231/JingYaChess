const { topics, tags } = require("./topics.cjs");
function band(meta, answer) {
  const n = Number(meta.questions?.[0]?.difficulty || meta.difficulty);
  if (n > 0) return n <= 3 ? "easy" : n <= 7 ? "medium" : "hard";
  const plies = answer.trim().split(/\s+/).length;
  return plies <= 1 ? "easy" : plies <= 3 ? "medium" : "hard";
}
function child(fen, answer, json, key) {
  const m = JSON.parse(json || "{}"),
    board = fen.split(" ")[0].replace(/[^a-z]/gi, "");
  switch (key) {
    case "few":
      return board.length <= 6;
    case "rook":
      return (
        /^([kK]{1,2}[rR][kK]?|[rR][kK]{2})$/.test(board) && board.length === 3
      );
    case "queen":
      return /^[kKqQ]{3}$/.test(board) && /q/i.test(board);
    case "knight":
      return /^N/.test(answer) && topics(m.tags, answer).has("fork");
    case "single":
      return !!answer && !answer.trim().includes(" ");
    case "simple":
      return (
        !/[=]|O-O/.test(answer) &&
        !/\b(enPassant|castling|promotion)\b/.test(m.tags)
      );
    case "clean":
      return board.replace(/[kK]/g, "").length === 1;
    default:
      return band(m, answer) === key;
  }
}
function plan(rows, locked, config) {
  const { total, white, quotas = {}, levels = {}, sort = false } = config;
  const valid = (n) => Number.isInteger(n) && n >= 0 && n <= 500;
  const fail = (key, missing = 1) => ({ key, missing });
  if (
    !valid(total) ||
    !total ||
    locked.length > total ||
    (white != null && (!valid(white) || white > total))
  )
    return fail("total");
  function axis(obj, allowed) {
    const map = new Map();
    let left = total;
    for (const [k, v] of Object.entries(obj)) {
      if (!allowed.includes(k) || !valid(v)) return null;
      if (v) map.set(k, v);
      left -= v;
    }
    if (left < 0) return null;
    if (left) map.set("*", left);
    return map;
  }
  const themes = axis(quotas, Object.keys(tags)),
    bands = axis(levels, ["easy", "medium", "hard"]);
  if (!themes || !bands) return fail("total");
  const sides =
    white == null
      ? new Map([["*", total]])
      : new Map([
          ["w", white],
          ["b", total - white],
        ]);
  const buckets = new Map(),
    seen = new Set(),
    rank = { easy: 1, medium: 2, hard: 3 };
  for (const pos of config.blocked || []) seen.add(pos);
  function add(r, fixed) {
    const pos = r.fen.split(" ").slice(0, 4).join(" ");
    if (seen.has(pos)) return !fixed;
    seen.add(pos);
    const m = JSON.parse(r.meta || "{}"),
      level = band(m, r.answer),
      set = topics(m.tags, r.answer);
    const keys = [...themes.keys()].filter((k) => k === "*" || set.has(k));
    const key = [fixed ? r.id : "", level, r.side, ...keys].join("/");
    if (!buckets.has(key))
      buckets.set(key, { keys, level, side: r.side, ids: [], fixed });
    buckets.get(key).ids.push(r.id);
    return true;
  }
  for (const r of locked) if (!add(r, true)) return fail("locks");
  for (const r of rows) add(r, false);
  const groups = [...buckets.values()],
    chosen = [];
  let steps = 0;
  // Allocate scarce motifs first, backtracking on overlapping constraints.
  function search(n) {
    if (!n) return true;
    if (++steps > 12000) return false;
    const fixed = groups.find((g) => g.fixed && g.ids.length);
    let options,
      scarcity = Infinity;
    for (const [key, count] of themes) {
      if (!count) continue;
      const pool = groups.filter(
        (g) =>
          g.ids.length &&
          (!fixed || fixed === g) &&
          g.keys.includes(key) &&
          (bands.get(g.level) || bands.get("*")) &&
          (sides.get(g.side) || sides.get("*")),
      );
      const size = pool.reduce((s, g) => s + g.ids.length, 0);
      if (fixed && !size) continue;
      if (!fixed && size < count) return false;
      if (fixed)
        options = [...(options || []), ...pool.map((g) => ({ g, key }))];
      else if (size / count < scarcity) {
        scarcity = size / count;
        options = pool.map((g) => ({ g, key }));
      }
    }
    if (!options?.length) return false;
    if (!fixed) {
      // Prefer groups with more eligible candidates while varying the draw.
      let ticket =
        Math.random() * options.reduce((n, o) => n + o.g.ids.length, 0);
      const i = options.findIndex((o) => (ticket -= o.g.ids.length) < 0);
      if (i > 0) [options[0], options[i]] = [options[i], options[0]];
    }
    for (const { g, key } of options) {
      const side = white == null ? "*" : g.side;
      for (const level of [g.level, "*"]) {
        if (!bands.get(level)) continue;
        const dimensions = [
          [themes, key],
          [bands, level],
          [sides, side],
        ];
        for (const [map, k] of dimensions) map.set(k, map.get(k) - 1);
        const id = g.ids.pop();
        chosen.push({ id, level: g.level });
        if (search(n - 1)) return true;
        chosen.pop();
        g.ids.push(id);
        for (const [map, k] of dimensions) map.set(k, map.get(k) + 1);
        if (steps > 12000) return false;
      }
    }
    return false;
  }
  for (const map of [themes, bands, sides])
    for (const [k, n] of map) {
      const count = groups.reduce(
        (s, g) =>
          s +
          (k === "*" || g.keys.includes(k) || g.level === k || g.side === k
            ? g.ids.length
            : 0),
        0,
      );
      if (n > count) return fail(k, n - count);
    }
  if (!search(total)) return fail(steps > 12000 ? "limit" : "conflict", 0);
  if (sort) chosen.sort((a, b) => rank[a.level] - rank[b.level]);
  return { ids: chosen.map((r) => r.id) };
}
module.exports = { plan, child, band };
