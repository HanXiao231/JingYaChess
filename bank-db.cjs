const { project } = require("./src/share.cjs");
const { key, clean, mergeTags } = require("./bank.cjs");
const schema = `
CREATE TABLE IF NOT EXISTS banks(id TEXT PRIMARY KEY,name TEXT,author TEXT,version INTEGER,digest TEXT,enabled INTEGER,bytes INTEGER,license TEXT);
CREATE TABLE IF NOT EXISTS bank_keys(n INTEGER PRIMARY KEY AUTOINCREMENT,digest TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS bank_items(id INTEGER PRIMARY KEY,fen TEXT,answer TEXT,side TEXT,meta TEXT,body TEXT);
CREATE INDEX IF NOT EXISTS bank_by_position ON bank_items(fen,answer);
CREATE TABLE IF NOT EXISTS bank_members(bank TEXT,puzzle INTEGER,PRIMARY KEY(bank,puzzle));
CREATE TABLE IF NOT EXISTS bank_profiles(bank TEXT,puzzle INTEGER,payload TEXT NOT NULL,PRIMARY KEY(bank,puzzle));
CREATE INDEX IF NOT EXISTS profile_by_puzzle ON bank_profiles(puzzle);
CREATE INDEX IF NOT EXISTS bank_reverse ON bank_members(puzzle,bank);
`;
// Track metadata only for shared identities, keeping the single-bank query path light.
const profile = (r) =>
  JSON.stringify({
    tags: r.tags || "",
    source: r.source ?? null,
    url: r.url ?? null,
    sourceId: r.sourceId ?? null,
  });
function scoped(db, q, args) {
  if (!db.prepare("SELECT 1 FROM bank_profiles LIMIT 1").get())
    return "catalog";
  const scope = q.category === "basket" ? [] : q.banks || [];
  const selection = scope.length
    ? " AND f.bank IN (SELECT value FROM json_each(?))"
    : "";
  if (scope.length) args.unshift(JSON.stringify(scope));
  const local = scope.length
    ? Number(scope.some((x) => ["@base", "@mine", "@csv"].includes(x)))
    : 1;
  return `(SELECT c.id,c.category,c.fen,c.answer,c.side,
 CASE WHEN m.profiles IS NULL THEN c.meta ELSE bank_metadata(c.meta,m.profiles,c.id,${local}) END meta,
 CASE WHEN m.profiles IS NULL OR c.body IS NULL THEN c.body ELSE bank_metadata(c.body,m.profiles,c.id,${local}) END body
 FROM catalog c LEFT JOIN (SELECT f.puzzle,json_group_array(f.payload ORDER BY f.bank) profiles FROM bank_profiles f JOIN banks b ON f.bank=b.id WHERE b.enabled=1 ${selection} GROUP BY f.puzzle) m ON c.id=m.puzzle)`;
}
function combined(raw, profiles, id, local) {
  const r = JSON.parse(raw),
    data = JSON.parse(profiles).map((p) => JSON.parse(p));
  if (local && id < 1000000000) data.unshift(JSON.parse(profile(r)));
  const unique = [...new Set(data.map((x) => x.tags))];
  const tags = unique.length === 1 ? unique[0] : unique.reduce(mergeTags, "");
  const result = { ...r, ...data[0], tags };
  for (const k of ["source", "url", "sourceId"])
    if (result[k] === null) delete result[k];
  return JSON.stringify(result);
}
function personalIndex(db, core) {
  const out = new Map();
  if (core)
    for (const r of db
      .prepare("SELECT id,body FROM personal ORDER BY id")
      .iterate()) {
      try {
        const digest = key(clean(JSON.parse(r.body), core));
        if (!out.has(digest)) out.set(digest, r.id);
      } catch {}
    }
  return out;
}
function detach(db, old, next, core) {
  if (!db.prepare("SELECT 1 FROM bank_members WHERE puzzle=?").get(old.id))
    return;
  const item = clean(old, core);
  try {
    if (JSON.stringify(item) === JSON.stringify(clean(next, core))) return;
  } catch {}
  const digest = key(item);
  db.prepare("INSERT OR IGNORE INTO bank_keys(digest) VALUES(?)").run(digest);
  const pid = db
    .prepare("SELECT n+1000000000 id FROM bank_keys WHERE digest=?")
    .get(digest).id;
  const meta = JSON.stringify({ ...item, section: "extra" });
  db.prepare("INSERT OR IGNORE INTO bank_items VALUES(?,?,?,?,?,?)").run(
    pid,
    item.fen,
    item.answer,
    item.side,
    meta,
    meta,
  );
  for (const table of ["bank_members", "bank_profiles"])
    db.prepare(
      "UPDATE OR REPLACE " + table + " SET puzzle=? WHERE puzzle=?",
    ).run(pid, old.id);
}

// Resolve by public content. Numeric IDs in a transfer are file-local references only.
function courseRows(db, ids, core) {
  if (
    !Array.isArray(ids) ||
    ids.length > 10000 ||
    ids.some((id) => !Number.isSafeInteger(id) || id < 1)
  )
    throw Error("每次最多 10000 题 / Maximum 10000 puzzles");
  const result = {};
  for (const r of db
    .prepare(
      "SELECT * FROM catalog WHERE id IN (SELECT value FROM json_each(?))",
    )
    .iterate(JSON.stringify(ids))) {
    const item = project(r, core);
    result[r.id] = { item, digest: key(item) };
  }
  const missing = ids.filter((id) => !result[id]);
  if (missing.length)
    throw Error(
      "缺题，请启用对应题库或重新配题 / Missing puzzles: " +
        missing.slice(0, 8).join(", "),
    );
  return result;
}
function matchCourse(db, entries, core) {
  if (!Array.isArray(entries) || entries.length > 10000)
    throw Error("Invalid course");
  const base = db.prepare(
    "SELECT id FROM base.puzzles WHERE fen=? AND answer=?",
  );
  const extra = db.prepare("SELECT id FROM extras WHERE fen=? AND answer=?");
  const shared = db.prepare(
    "SELECT i.id FROM bank_keys k JOIN bank_items i ON i.id=k.n+1000000000 WHERE k.digest=? AND EXISTS(SELECT 1 FROM bank_members m JOIN banks b ON m.bank=b.id WHERE m.puzzle=i.id AND b.enabled=1)",
  );
  const mine = entries.some((x) => x.item?.questions)
    ? personalIndex(db, core)
    : new Map();
  const mapped = {},
    missing = new Map();
  for (const x of entries) {
    if (!Number.isSafeInteger(x.id) || x.id < 1) throw Error("Invalid ID");
    const item = clean(x.item, core),
      digest = key(item);
    if (digest !== x.digest)
      throw Error("课程题目校验失败 / Invalid course puzzle #" + x.id);
    const pid =
      mine.get(digest) ??
      shared.get(digest)?.id ??
      (!item.questions &&
        (base.get(item.fen, item.answer)?.id ??
          extra.get(item.fen, item.answer)?.id));
    if (pid) mapped[x.id] = pid;
    else missing.set(digest, { item, digest });
  }
  return { mapped, missing: [...missing.values()] };
}
function manager(db) {
  db.function("bank_metadata", combined);
  const list = () =>
    db
      .prepare(
        "SELECT b.*, (SELECT count(*) FROM bank_members m WHERE m.bank=b.id) total FROM banks b ORDER BY name",
      )
      .all();
  function change(op, id, pack, core, keepSeparate = false) {
    const prev = db.prepare("SELECT * FROM banks WHERE id=?").get(id);
    if (op === "toggle" || op === "remove") {
      if (!prev) throw Error("Missing bank");
      if (op === "toggle") {
        db.prepare("UPDATE banks SET enabled=1-enabled WHERE id=?").run(id);
        return;
      }
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare("DELETE FROM bank_profiles WHERE bank=?").run(id);
        db.prepare("DELETE FROM bank_members WHERE bank=?").run(id);
        db.prepare("DELETE FROM banks WHERE id=?").run(id);
        db.exec(
          "DELETE FROM bank_items WHERE NOT EXISTS(SELECT 1 FROM bank_members WHERE puzzle=bank_items.id);COMMIT",
        );
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
      return;
    }
    const { info, items } = pack;
    if (prev && prev.digest === info.digest)
      return { added: 0, linked: 0, duplicate: true };
    if (!prev && info.version !== 1)
      throw Error("请先安装原包 / Install base first");
    if (
      prev &&
      (prev.version + 1 !== info.version ||
        prev.author !== info.author ||
        prev.name !== info.name)
    )
      throw Error("版本或作者冲突 / Version or author conflict");
    const known = new Map();
    for (const r of db
      .prepare("SELECT id,fen,answer FROM base.puzzles")
      .iterate())
      known.set(key(r), r.id);
    const personal =
      keepSeparate || !items.some((r) => r.item.questions)
        ? new Map()
        : personalIndex(db, core);
    const lookupMeta = db.prepare("SELECT meta FROM bank_items WHERE id=?");
    const baseline = db.prepare(
      "INSERT OR IGNORE INTO bank_profiles SELECT bank,puzzle,? FROM bank_members WHERE puzzle=?",
    );
    const setProfile = db.prepare(
      "INSERT OR REPLACE INTO bank_profiles VALUES(?,?,?)",
    );
    const hasProfile = db.prepare(
      "SELECT 1 FROM bank_profiles WHERE puzzle=? LIMIT 1",
    );
    const prior = db.prepare(
      "SELECT payload FROM bank_profiles WHERE bank=? AND puzzle=?",
    );
    const extra = db.prepare("SELECT id FROM extras WHERE fen=? AND answer=?");
    const assign = db.prepare(
      "INSERT OR IGNORE INTO bank_keys(digest) VALUES(?)",
    );
    const lookup = db.prepare(
      "SELECT n+1000000000 id FROM bank_keys WHERE digest=?",
    );
    const save = db.prepare(
      "INSERT OR IGNORE INTO bank_items VALUES(?,?,?,?,?,?)",
    );
    const link = db.prepare("INSERT OR IGNORE INTO bank_members VALUES(?,?)");
    let added = 0,
      linked = 0;
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("INSERT OR REPLACE INTO banks VALUES(?,?,?,?,?,?,?,?)").run(
        id,
        info.name,
        info.author,
        info.version,
        info.digest,
        1,
        info.bytes,
        info.license,
      );
      for (const { digest, item: r } of items) {
        let pid =
          known.get(digest) ??
          personal.get(digest) ??
          (r.questions ? null : extra.get(r.fen, r.answer)?.id);
        let fresh = 0;
        if (!pid) {
          assign.run(digest);
          pid = lookup.get(digest).id;
          const meta = JSON.stringify({ ...r, section: "extra" });
          fresh = save.run(
            pid,
            r.fen,
            r.answer,
            r.side,
            meta,
            r.questions ? meta : null,
          ).changes;
        }
        added += fresh;
        if (!fresh) {
          const raw = lookupMeta.get(pid);
          if (
            raw &&
            profile(JSON.parse(raw.meta)) === profile(r) &&
            !hasProfile.get(pid)
          ) {
            linked += link.run(id, pid).changes;
            continue;
          }
          if (raw) baseline.run(profile(JSON.parse(raw.meta)), pid);
          const old = prior.get(id, pid);
          setProfile.run(
            id,
            pid,
            old
              ? profile({
                  ...r,
                  tags: mergeTags(JSON.parse(old.payload).tags, r.tags),
                })
              : profile(r),
          );
        }
        linked += link.run(id, pid).changes;
      }
      db.exec("COMMIT");
      return { added, linked };
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  // For an unchanged legacy file, recover only metadata tied to a verified member.
  function repair(pack, apply = false) {
    const id = pack.info.id;
    if (
      !db
        .prepare("SELECT 1 FROM banks WHERE id=? AND digest=?")
        .get(id, pack.info.digest)
    )
      return 0;
    const members = new Map();
    for (const r of db
      .prepare(
        "SELECT i.id,i.meta FROM bank_members m JOIN bank_items i ON i.id=m.puzzle WHERE m.bank=?",
      )
      .iterate(id)) {
      const item = JSON.parse(r.meta);
      members.set(key(item), { id: r.id, raw: profile(item) });
    }
    const baseline = db.prepare(
      "INSERT OR IGNORE INTO bank_profiles SELECT bank,puzzle,? FROM bank_members WHERE puzzle=?",
    );
    const set = db.prepare(
      "INSERT OR REPLACE INTO bank_profiles VALUES(?,?,?)",
    );
    const get = db.prepare(
      "SELECT payload FROM bank_profiles WHERE bank=? AND puzzle=?",
    );
    let count = 0;
    if (apply) db.exec("BEGIN IMMEDIATE");
    try {
      for (const { digest, item } of pack.items) {
        const r = members.get(digest);
        if (
          !r ||
          r.raw === profile(item) ||
          (get.get(id, r.id)?.payload ?? r.raw) !== r.raw
        )
          continue;
        count++;
        if (apply) {
          baseline.run(r.raw, r.id);
          set.run(id, r.id, profile(item));
        }
      }
      if (apply) db.exec("COMMIT");
      return count;
    } catch (e) {
      if (apply) db.exec("ROLLBACK");
      throw e;
    }
  }
  function impact(id, courseIds, baskets) {
    const selected = [...new Set([...courseIds, ...baskets])];
    if (!selected.length) return [];
    return db
      .prepare(
        "SELECT m.puzzle FROM bank_members m WHERE m.bank=? AND m.puzzle>=1000000000 AND m.puzzle IN(SELECT value FROM json_each(?)) AND NOT EXISTS(SELECT 1 FROM bank_members other JOIN banks b ON b.id=other.bank WHERE other.puzzle=m.puzzle AND other.bank<>m.bank AND b.enabled=1)",
      )
      .all(id, JSON.stringify(selected))
      .map((x) => x.puzzle);
  }
  return {
    list,
    change,
    repair,
    impact,
    courseRows: (ids, core) => courseRows(db, ids, core),
    matchCourse: (entries, core) => matchCourse(db, entries, core),
    personalMatches: (items, core) => {
      if (!items.some((x) => x.item.questions)) return 0;
      const index = personalIndex(db, core);
      return items.filter((x) => index.has(x.digest)).length;
    },
  };
}
module.exports = { schema, manager, scoped, detach, personalIndex };
