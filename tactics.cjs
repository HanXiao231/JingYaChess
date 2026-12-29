// Personal versions and favorites never modify the packaged catalog.
const { DatabaseSync } = require("node:sqlite");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
function buildCatalog(file, rows) {
  const db = new DatabaseSync(file);
  try {
    db.exec(
      "BEGIN; DROP TABLE IF EXISTS puzzles; CREATE TABLE puzzles(id INTEGER PRIMARY KEY, category TEXT NOT NULL, fen TEXT UNIQUE NOT NULL,answer TEXT NOT NULL,side TEXT NOT NULL); CREATE INDEX byTheme ON puzzles(category,side,id)",
    );
    const add = db.prepare("INSERT INTO puzzles VALUES(?,?,?,?,?)");
    for (const row of rows)
      add.run(row.id, row.category, row.fen, row.answer, row.fen.split(" ")[1]);
    db.exec("COMMIT");
  } finally {
    db.close();
  }
}
function openCatalog(dir, file) {
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(file)) throw Error("Missing catalog");
  const db = new DatabaseSync(path.join(dir, "personal.sqlite"));
  try {
    db.exec(
      "PRAGMA busy_timeout=2000; CREATE TABLE IF NOT EXISTS stars(id INTEGER PRIMARY KEY)",
    );
    db.prepare("ATTACH DATABASE ? AS base").run(
      pathToFileURL(file).href + "?mode=ro",
    );
    db.prepare("SELECT id FROM base.puzzles LIMIT 1").get();
    db.exec(`CREATE TABLE IF NOT EXISTS personal (id INTEGER PRIMARY KEY,rev INTEGER,body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS revisions (id INTEGER,rev INTEGER,body TEXT,PRIMARY KEY(id,rev));
    CREATE TEMP VIEW catalog AS SELECT id,category,fen,answer,side,NULL body FROM base.puzzles UNION ALL
      SELECT id,'mine',json_extract(body,'$.fen'),json_extract(body,'$.answer'),json_extract(body,'$.side'),body FROM personal`);
  } catch (e) {
    db.close();
    throw e;
  }
  return {
    copy: (dest) => db.prepare("VACUUM main INTO ?").run(dest),
    close: () => db.close(),
    save(item) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const id =
          item.id ??
          db
            .prepare("SELECT coalesce(max(id),1000000)+1 id FROM personal")
            .get().id;
        const prev = db.prepare("SELECT * FROM personal WHERE id=?").get(id);
        if (item.id != null && (!prev || prev.rev !== item.rev))
          throw Error("Version conflict");
        if (prev)
          db.prepare("INSERT INTO revisions VALUES(?,?,?)").run(
            id,
            prev.rev,
            prev.body,
          );
        const row = {
          ...item,
          id,
          rev: (prev?.rev || 0) + 1,
          updated: new Date().toISOString(),
        };
        db.prepare("INSERT OR REPLACE INTO personal VALUES(?,?,?)").run(
          id,
          row.rev,
          JSON.stringify(row),
        );
        db.exec("COMMIT");
        return id;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    history(id) {
      return db
        .prepare(
          "SELECT body FROM revisions WHERE id=? ORDER BY rev DESC LIMIT 20",
        )
        .all(id)
        .map((r) => JSON.parse(r.body));
    },
    query(q = {}) {
      let clauses = [],
        args = [];
      if (q.toggle !== undefined) {
        if (
          !Number.isSafeInteger(q.toggle) ||
          !db.prepare("SELECT 1 FROM catalog WHERE id=?").get(q.toggle)
        )
          throw Error("Invalid puzzle");
        const removed = db
          .prepare("DELETE FROM stars WHERE id=?")
          .run(q.toggle);
        if (!removed.changes)
          db.prepare("INSERT INTO stars VALUES(?)").run(q.toggle);
      }
      if (q.category === "stars") clauses.push("s.id IS NOT NULL");
      else if (q.category && q.category !== "all") {
        clauses.push("p.category=?");
        args.push(q.category);
      }
      if (["w", "b"].includes(q.side)) {
        clauses.push("p.side=?");
        args.push(q.side);
      }
      if (q.number) {
        clauses.push("p.id=?");
        args.push(Number(q.number) || -1);
      }
      const from =
        " FROM catalog p LEFT JOIN stars s ON s.id=p.id" +
        (clauses.length ? " WHERE " + clauses.join(" AND ") : "");
      const total = db.prepare("SELECT count(*) n" + from).get(...args).n;
      const page = Math.min(
        Math.max(0, q.page | 0),
        Math.max(0, Math.ceil(total / 24) - 1),
      );
      return {
        total,
        page,
        rows: db
          .prepare(
            "SELECT p.*,s.id IS NOT NULL AS star" +
              from +
              " ORDER BY p.id LIMIT 24 OFFSET ?",
          )
          .all(...args, page * 24),
        stars: db.prepare("SELECT count(*) n FROM stars").get().n,
      };
    },
  };
}
function register(ipc, app, data) {
  const pointer = path.join(data, "tactics-path.txt");
  const file = path.join(__dirname, "starter.sqlite");
  let dir = fs.existsSync(pointer)
    ? fs.readFileSync(pointer, "utf8").trim()
    : path.join(data, "Tactics");
  ipc.handle("tactics-folder", async () => {
    const { dialog } = require("electron");
    const choice = await dialog.showOpenDialog({
      properties: ["openDirectory", "createDirectory"],
    });
    if (choice.canceled) return null;
    const target = path.join(choice.filePaths[0], "JingYaTactics");
    if (fs.existsSync(target)) return { error: "exists" };
    if (!catalog) throw Error("Open the catalog before copying");
    fs.mkdirSync(target);
    catalog.copy(path.join(target, "personal.sqlite"));
    const next = openCatalog(target, file);
    try {
      if (
        next.query({ category: "stars" }).total !==
        catalog.query({ category: "stars" }).total
      )
        throw Error("Migration failed");
      fs.writeFileSync(pointer + ".tmp", target, {
        encoding: "utf8",
        flush: true,
      });
      fs.renameSync(pointer + ".tmp", pointer);
    } catch (e) {
      next.close();
      throw e;
    }
    catalog.close();
    dir = target;
    catalog = next;
    return { dir };
  });
  let catalog;
  const { Engine } = require("./engine.cjs");
  let busy = false;
  ipc.handle("puzzle-analysis", async (_, job) => {
    if (busy) throw Error("Engine busy");
    busy = true;
    let worker;
    try {
      require("./puzzle-core.cjs").position(job.position);
      return await new Promise((resolve, reject) => {
        const rows = new Map();
        worker = new Engine(
          path.join(
            path.dirname(process.execPath),
            "engine",
            "stockfish-windows-x86-64-universal.exe",
          ),
          (event) => {
            if (event.error) reject(Error(event.error));
            if (event.info) rows.set(event.info.rank, event.info);
            if (event.done)
              resolve([...rows.values()].sort((a, b) => a.rank - b.rank));
          },
        );
        worker.request({
          id: 1,
          position: job.position,
          threads: 2,
          hash: 64,
          multi: 5,
          depth: job.depth || 14,
          ms: 1500,
        });
      });
    } finally {
      worker?.stop();
      busy = false;
    }
  });
  ipc.handle("tactics", (_, q) => {
    if (
      fs.existsSync(pointer) &&
      !fs.existsSync(path.join(dir, "personal.sqlite"))
    )
      throw Error("Missing user catalog");
    catalog ??= openCatalog(dir, file);
    if (q.op === "save")
      return catalog.save(require("./puzzle-core.cjs").makeRecord(q.item));
    if (q.op === "history") return catalog.history(q.id);
    return { ...catalog.query(q), dir };
  });
  app.once("will-quit", () => catalog?.close());
}
module.exports = { buildCatalog, openCatalog, register };
