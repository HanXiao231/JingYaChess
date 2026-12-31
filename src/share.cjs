// Public teaching records are rebuilt from allowed fields for every portable format.
const text = (v, n = 4096) => {
  if (v == null) return "";
  if (typeof v !== "string" || v.length > n) throw Error("Invalid text");
  return v;
};
function node(n, depth = 0) {
  if (depth > 256 || !Array.isArray(n?.children))
    throw Error("Invalid variation");
  return {
    uci: text(n.uci, 8),
    correct: n.correct !== false,
    ...(n.key === true ? { key: true } : {}),
    ...(Number.isInteger(+n.grade) && +n.grade > 0 && +n.grade <= 9
      ? { grade: +n.grade }
      : {}),
    ...(n.mark ? { mark: text(n.mark, 4096) } : {}),
    ...(["start", "hint"].includes(n.retry) ? { retry: n.retry } : {}),
    hint: text(n.hint),
    note: text(n.note),
    children: n.children.map((c) => node(c, depth + 1)),
  };
}
function clean(r, core, allowDraft = false) {
  const f = text(r.fen, 128),
    p = core.position(f);
  const out = {
    fen: f,
    side: f.split(" ")[1],
    tags: text(r.tags),
    pieces: [...p.board].length,
  };
  if (!/^[a-zA-Z1-8/]+ [wb] [KQkq-]+ [a-h36-]+ \d+ \d+$/.test(f))
    throw Error("Invalid FEN");
  for (const k of ["rating", "deviation", "likes", "plays", "difficulty"])
    if (Number.isSafeInteger(r[k])) out[k] = r[k];
  if (r.questions) {
    if (
      !Array.isArray(r.questions) ||
      !r.questions.length ||
      r.questions.length > 100
    )
      throw Error("Invalid questions");
    const item = core.makeRecord({
      ...out,
      ...(r.flipped === true ? { flipped: true } : {}),
      title: text(r.title),
      source: /^(?:[A-Za-z]:|\\|\/|file:)/i.test(r.source || "")
        ? ""
        : text(r.source),
      questions: r.questions.map((q) => ({
        zh: text(q.zh),
        en: text(q.en),
        difficulty: Number.isFinite(q.difficulty) ? q.difficulty : 1,
        hint: text(q.hint),
        notes: text(q.notes),
        target: text(q.target, 4),
        limit: Number(q.limit) || 1,
        gain: Number(q.gain) || 1,
        mode: text(q.mode, 48) || "multi",
        goal: text(q.goal, 48),
        root: node(q.root),
      })),
    });
    if (!allowDraft && item.questions.some((q) => !core.mainLine(q.root)))
      throw Error("缺少答案 / Missing answer");
    return item;
  }
  if (r.sourceId) out.sourceId = text(r.sourceId, 32);
  if (r.url && /^https:\/\/lichess\.org\//.test(r.url))
    out.url = text(r.url, 512);
  const tokens = text(r.answer).trim().split(/\s+/);
  if (tokens.length > 256) throw Error("Answer too long");
  out.answer = tokens
    .map((s) => {
      const { move, san } = core.decode(p, s);
      p.play(move);
      return san;
    })
    .join(" ");
  return out;
}

function project(row, core, allowDraft = false) {
  const raw = JSON.parse(row.body || row.meta || "{}");
  return clean({ ...raw, fen: row.fen, answer: row.answer }, core, allowDraft);
}
module.exports = { clean, project };
