// Portable banks contain only allow-listed teaching fields, never user databases or executable data.
const fs = require("node:fs"),
  z = require("node:zlib"),
  crypto = require("node:crypto");
const { workerData, parentPort } = require("node:worker_threads");
const hash = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const magic = "JYBANK1\n",
  max = 128 * 1024 * 1024;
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
    hint: text(n.hint),
    note: text(n.note),
    children: n.children.map((c) => node(c, depth + 1)),
  };
}
function clean(r, core) {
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
    if (item.questions.some((q) => !core.mainLine(q.root)))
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
function key(r) {
  return hash(
    JSON.stringify([
      r.fen.split(" ").slice(0, 4),
      r.answer,
      r.questions || null,
      r.title || "",
    ]),
  );
}
function pack(meta, rows) {
  if (!rows.length || rows.length > 100000)
    throw Error("每包 1–100000 题 / 1–100000 puzzles per file");
  const data = Buffer.from(JSON.stringify({ ...meta, rows }));
  if (data.length > max) throw Error("请拆分题库 / Split the bank");
  const body = z.gzipSync(data);
  if (body.length > 64 * 1024 * 1024 - 73) throw Error("Bank too large");
  return Buffer.concat([Buffer.from(magic + hash(body) + "\n"), body]);
}
function unpack(buf, core) {
  if (
    buf.length > 64 * 1024 * 1024 ||
    buf.subarray(0, 73).toString() !== magic + hash(buf.subarray(73)) + "\n"
  )
    throw Error("题库文件损坏 / Invalid bank checksum");
  const data = JSON.parse(
    z.gunzipSync(buf.subarray(73), { maxOutputLength: max }),
  );
  const { id, version, rows } = data;
  const name = text(data.name, 96).trim(),
    author = text(data.author, 96);
  if (
    !name ||
    !Number.isSafeInteger(version) ||
    version < 1 ||
    typeof id !== "string" ||
    !/^[a-zA-Z0-9_-]{8,80}$/.test(id) ||
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > 100000
  )
    throw Error("Invalid bank");
  let white = 0;
  const tags = new Map(),
    seen = new Set(),
    items = [];
  for (const [i, r] of rows.entries()) {
    try {
      const item = clean(r, core),
        digest = key(item);
      if (seen.has(digest)) continue;
      seen.add(digest);
      items.push({ digest, item });
      if (item.side === "w") white++;
      for (const t of new Set(item.tags.split(/\s+/).filter(Boolean)))
        tags.set(t, (tags.get(t) || 0) + 1);
    } catch (e) {
      throw Error("#" + (i + 1) + " · " + e.message);
    }
  }
  return {
    info: {
      id,
      version,
      name,
      author,
      bytes: buf.length,
      total: items.length,
      white,
      tags: [...tags].sort((a, b) => b[1] - a[1]).slice(0, 10),
      digest: hash(buf),
      license: text(data.license, 128),
    },
    items,
  };
}
function rowsFrom(query, core) {
  const seen = new Set(),
    items = [];
  for (const row of query) {
    try {
      const raw = JSON.parse(row.body || row.meta || "{}");
      if (items.length >= 100000)
        throw Error("请分批导出 / Split at 100000 puzzles");
      const item = clean({ ...raw, fen: row.fen, answer: row.answer }, core);
      const digest = key(item);
      if (!seen.has(digest)) {
        items.push(item);
        seen.add(digest);
      }
    } catch (e) {
      throw Error("#" + row.id + " · " + e.message);
    }
  }
  return items;
}
module.exports = { pack, unpack, key, clean, rowsFrom };
if (parentPort && workerData?.bank) {
  const core = require("./puzzle-core.cjs");
  const { file, query, dir, base, meta } = workerData;
  if (!query) {
    if (fs.statSync(file).size > 64 * 1024 * 1024) throw Error("64 MiB");
    parentPort.postMessage(unpack(fs.readFileSync(file), core));
  } else {
    const db = require("./tactics.cjs").openCatalog(dir, base, true);
    try {
      const rows = rowsFrom(db.query({ ...query, exportBank: true }), core);
      const bytes = pack(meta, rows);
      fs.writeFileSync(file, bytes, { flag: "wx", flush: true });
      parentPort.postMessage({ total: rows.length, bytes: bytes.length });
    } finally {
      db.close();
    }
  }
}
