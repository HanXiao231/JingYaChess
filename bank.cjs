// Portable banks contain only allow-listed teaching fields, never user databases or executable data.
const fs = require("node:fs"),
  z = require("node:zlib"),
  crypto = require("node:crypto");
const { workerData, parentPort } = require("node:worker_threads");
const hash = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const magic = "JYBANK1\n",
  max = 128 * 1024 * 1024;
const { clean, project } = require("./src/share.cjs");
const text = (v, n) => {
  if (v == null) return "";
  if (typeof v !== "string" || v.length > n) throw Error("Invalid text");
  return v;
};
function key(r) {
  return hash(
    JSON.stringify([
      r.fen.split(" ").slice(0, 4),
      r.answer,
      r.questions || null,
      r.title || "",
      ...(r.flipped === true ? ["flipped"] : []),
    ]),
  );
}
function mergeTags(a, b) {
  return [
    ...new Set(
      [a, b]
        .join(" ")
        .split(/[\s,，、;；/|]+/)
        .filter(Boolean),
    ),
  ].join(" ");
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
    seen = new Map(),
    items = [];
  for (const [i, r] of rows.entries()) {
    try {
      const item = clean(r, core),
        digest = key(item);
      if (seen.has(digest)) {
        const first = seen.get(digest);
        first.tags = mergeTags(first.tags, item.tags);
        continue;
      }
      seen.set(digest, item);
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
function projection(item, include = {}) {
  function visit(n) {
    if (include.hints === false) {
      n.hint = "";
      delete n.mark;
    }
    if (include.notes === false) n.note = "";
    n.children.forEach(visit);
  }
  if (include.tags === false) item.tags = "";
  for (const q of item.questions || []) {
    if (include.notes === false) q.notes = "";
    if (include.hints === false) q.hint = "";
    visit(q.root);
  }
  return item;
}
function rowsFrom(query, core, include) {
  const seen = new Map(),
    items = [];
  const rules = include?.rules || {};
  const limits = {
    likes: 1e7,
    plays: 1e9,
    deviation: 1000,
    plies: 256,
    total: 100000,
    white: 100,
  };
  for (const [k, v] of Object.entries(rules)) {
    if (
      !Object.hasOwn(limits, k) ||
      !Number.isInteger(v) ||
      v < 0 ||
      v > limits[k]
    )
      throw Error("Invalid bank filter");
  }
  const quota = rules.total && rules.white != null;
  const white = Math.round(((rules.total || 0) * (rules.white || 0)) / 100);
  const remaining = quota ? { w: white, b: rules.total - white } : null;
  for (const row of query) {
    try {
      if (items.length >= 100000)
        throw Error("请分批导出 / Split at 100000 puzzles");
      const item = projection(project(row, core), include);
      if (
        (rules.likes && !(item.likes >= rules.likes)) ||
        (rules.plays && !(item.plays >= rules.plays)) ||
        (rules.deviation && !(item.deviation <= rules.deviation)) ||
        (rules.plies && item.answer.trim().split(/\s+/).length > rules.plies)
      )
        continue;
      const digest = key(item);
      if (!seen.has(digest)) {
        if (remaining && !remaining[item.side]) continue;
        if (remaining) remaining[item.side]--;
        items.push(item);
        seen.set(digest, item);
        if (rules.total && items.length === rules.total) break;
      } else {
        const first = seen.get(digest);
        first.tags = mergeTags(first.tags, item.tags);
      }
    } catch (e) {
      throw Error("#" + row.id + " · " + e.message);
    }
  }
  if (rules.total && items.length !== rules.total)
    throw Error(
      "题量或先手配额不足 / Not enough matching puzzles: " +
        items.length +
        " / " +
        rules.total,
    );
  return items;
}
module.exports = { mergeTags, pack, unpack, key, clean, rowsFrom };
if (parentPort && workerData?.bank) {
  const core = require("./puzzle-core.cjs");
  const { file, query, dir, base, meta } = workerData;
  if (!query) {
    if (fs.statSync(file).size > 64 * 1024 * 1024) throw Error("64 MiB");
    parentPort.postMessage(unpack(fs.readFileSync(file), core));
  } else {
    const db = require("./tactics.cjs").openCatalog(dir, base, true);
    try {
      const rows = rowsFrom(
        db.query({ ...query, exportBank: true }),
        core,
        workerData.include,
      );
      const bytes = pack(meta, rows);
      if (!workerData.previewOnly)
        fs.writeFileSync(file, bytes, { flag: "wx", flush: true });
      parentPort.postMessage({
        total: rows.length,
        bytes: bytes.length,
        sample: workerData.previewOnly ? rows.slice(0, 3) : undefined,
      });
    } finally {
      db.close();
    }
  }
}
