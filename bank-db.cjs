const { key } = require("./bank.cjs");
const schema = `
CREATE TABLE IF NOT EXISTS banks(id TEXT PRIMARY KEY,name TEXT,author TEXT,version INTEGER,digest TEXT,enabled INTEGER,bytes INTEGER,license TEXT);
CREATE TABLE IF NOT EXISTS bank_keys(n INTEGER PRIMARY KEY AUTOINCREMENT,digest TEXT UNIQUE);
CREATE TABLE IF NOT EXISTS bank_items(id INTEGER PRIMARY KEY,fen TEXT,answer TEXT,side TEXT,meta TEXT,body TEXT);
CREATE INDEX IF NOT EXISTS bank_by_position ON bank_items(fen,answer);
CREATE TABLE IF NOT EXISTS bank_members(bank TEXT,puzzle INTEGER,PRIMARY KEY(bank,puzzle));
CREATE INDEX IF NOT EXISTS bank_reverse ON bank_members(puzzle,bank);
`;
function manager(db) {
  const list = () =>
    db
      .prepare(
        "SELECT b.*, (SELECT count(*) FROM bank_members m WHERE m.bank=b.id) total FROM banks b ORDER BY name",
      )
      .all();
  function change(op, id, pack) {
    const prev = db.prepare("SELECT * FROM banks WHERE id=?").get(id);
    if (op === "toggle" || op === "remove") {
      if (!prev) throw Error("Missing bank");
      if (op === "toggle") {
        db.prepare("UPDATE banks SET enabled=1-enabled WHERE id=?").run(id);
        return;
      }
      db.exec("BEGIN IMMEDIATE");
      try {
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
          (r.questions ? null : extra.get(r.fen, r.answer)?.id);
        if (!pid) {
          assign.run(digest);
          pid = lookup.get(digest).id;
          const meta = JSON.stringify({ ...r, section: "extra" });
          added += save.run(
            pid,
            r.fen,
            r.answer,
            r.side,
            meta,
            r.questions ? meta : null,
          ).changes;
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
  return { list, change };
}
module.exports = { schema, manager };
