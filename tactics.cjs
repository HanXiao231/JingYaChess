// Personal versions and favorites never modify the packaged catalog.
const { DatabaseSync } = require("node:sqlite");
const path = require("node:path");
const fs = require("node:fs");
const prep = require("./src/prep.cjs");
const { matches } = require("./src/topics.cjs");
const { pathToFileURL } = require("node:url");
function buildCatalog(file, rows) {
  const db = new DatabaseSync(file);
  try {
    db.exec(
      "BEGIN; DROP TABLE IF EXISTS puzzles; CREATE TABLE puzzles(id INTEGER PRIMARY KEY, category TEXT NOT NULL, fen TEXT UNIQUE NOT NULL,answer TEXT NOT NULL,side TEXT NOT NULL,meta TEXT); CREATE INDEX byTheme ON puzzles(category,side,id)",
    );
    const add = db.prepare("INSERT INTO puzzles VALUES(?,?,?,?,?,?)");
    for (const row of rows)
      add.run(
        row.id,
        row.category,
        row.fen,
        row.answer,
        row.fen.split(" ")[1],
        JSON.stringify({
          section: "starter",
          tags: "mateIn1 " + row.category,
          pieces: row.fen.split(" ")[0].replace(/[^a-z]/gi, "").length,
          ...row,
        }),
      );
    db.exec("COMMIT");
  } finally {
    db.close();
  }
}
function openCatalog(dir, file, readOnly = false, core) {
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(file)) throw Error("Missing catalog");
  const db = new DatabaseSync(path.join(dir, "personal.sqlite"), { readOnly });
  // Keep the filter on the statement so a later query cannot change a lazy export.
  let lastSquares, placements, lastDetails, detailFilter;
  db.function("board_matches", (fen, value) => {
    if (lastSquares !== value) {
      placements = prep.squares(value);
      lastSquares = value;
    }
    return Number(prep.matchBoard(fen, placements));
  });
  db.function("detail_matches", (raw, fen, answer, value) => {
    if (lastDetails !== value) {
      detailFilter = JSON.parse(value);
      lastDetails = value;
    }
    return Number(prep.matchDetails(raw, fen, answer, detailFilter));
  });
  try {
    db.function(
      "child_filter",
      { deterministic: true },
      (fen, answer, meta, key) =>
        Number(require("./src/plan.cjs").child(fen, answer, meta, key)),
    );
    let activeKey, activeSet;
    const topicCache = new Map();
    db.function(
      "matches_topics",
      { deterministic: true },
      (raw, answer, encoded) => {
        if (encoded !== activeKey) {
          activeSet = new Set(JSON.parse(encoded));
          activeKey = encoded;
          topicCache.clear();
        }
        // Only a one-ply mate can contribute a topic not present in the tags.
        const key = (/^\s*\S*#\s*$/.test(answer) ? "1" : "0") + (raw || "");
        if (topicCache.has(key)) return topicCache.get(key);
        const hit = Number(matches(raw, answer, activeSet));
        if (topicCache.size >= 16384) topicCache.clear();
        topicCache.set(key, hit);
        return hit;
      },
    );
    db.exec(
      "PRAGMA busy_timeout=2000; CREATE TABLE IF NOT EXISTS stars(id INTEGER PRIMARY KEY)",
    );
    db.prepare("ATTACH DATABASE ? AS base").run(
      pathToFileURL(file).href + "?mode=ro",
    );
    db.prepare("SELECT id FROM base.puzzles LIMIT 1").get();
    db.exec(require("./bank-db.cjs").schema);
    db.exec(`CREATE TABLE IF NOT EXISTS personal (id INTEGER PRIMARY KEY,rev INTEGER,body TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS revisions (id INTEGER,rev INTEGER,body TEXT,PRIMARY KEY(id,rev));
    CREATE TABLE IF NOT EXISTS workspace (name TEXT PRIMARY KEY,body TEXT);
CREATE TABLE IF NOT EXISTS extras (id INTEGER PRIMARY KEY,category TEXT,fen TEXT UNIQUE,answer TEXT,side TEXT,meta TEXT);
CREATE TABLE IF NOT EXISTS usage (id INTEGER,groupName TEXT,purpose TEXT,used TEXT);
CREATE INDEX IF NOT EXISTS classes ON usage(groupName,id);
${readOnly ? "" : "CREATE INDEX IF NOT EXISTS usageDate ON usage(used,id);"}
CREATE TABLE IF NOT EXISTS flags (id INTEGER PRIMARY KEY,status TEXT);
CREATE TEMP VIEW catalog AS SELECT id,category,fen,answer,side,meta,NULL body FROM base.puzzles UNION ALL
SELECT id,category,fen,answer,side,meta,NULL FROM extras UNION ALL
SELECT id,CASE WHEN body IS NOT NULL THEN 'shared' WHEN json_extract(meta,'$.sourceId') IS NOT NULL THEN 'lichess' ELSE 'shared' END,fen,answer,side,meta,body FROM bank_items i
WHERE EXISTS (SELECT 1 FROM bank_members m JOIN banks b ON b.id=m.bank WHERE m.puzzle=i.id AND b.enabled=1) UNION ALL
SELECT id,'mine',json_extract(body,'$.fen'),json_extract(body,'$.answer'),json_extract(body,'$.side'),body,body FROM personal`);
  } catch (e) {
    db.close();
    throw e;
  }
  // The personal ID range ends where supplemental puzzles start. Old
  // workspaces can still contain IDs from a previous version's undo.
  function lastPersonalId() {
    const last = db.prepare("SELECT body FROM workspace WHERE name='personalHighWater'").get();
    const initial = last ? Number(last.body) : db.prepare(
      "SELECT coalesce(max(j.atom),1000000) n FROM workspace w,json_tree(w.body) j WHERE w.name='teacher' AND j.type='integer' AND j.atom BETWEEN 1000001 AND 9999999"
    ).get().n;
    return Math.max(initial, db.prepare("SELECT coalesce(max(id),1000000) n FROM personal").get().n);
  }
  function allocateId() {
    const id = lastPersonalId() + 1;
    if (!Number.isSafeInteger(id) || id >= 10000000) throw Error("Personal puzzle ID limit");
    db.prepare("INSERT OR REPLACE INTO workspace VALUES ('personalHighWater',?)").run(String(id));
    return id;
  }
  // One position key for both review and transaction-time validation.
  function scanPlan(rows, core) {
    const seen = new Map();
    function group(item) {
      const key = JSON.stringify([item.fen.split(" ").slice(0,4), item.questions?.[0]?.zh || ""]);
      if (!seen.has(key)) seen.set(key, new Map());
      return seen.get(key);
    }
    for (const {body} of db.prepare("SELECT body FROM personal ORDER BY id").iterate()) {
      const item = JSON.parse(body);
      const matches = group(item);
      if (!matches.has(item.answer)) matches.set(item.answer, item);
    }
    return rows.map((r, batch) => {
      const q = core.question();
      if (!r.answer?.trim()) throw Error("Missing answer");
      core.insertLine(r.fen, q.root, [], r.answer);
      const item = core.makeRecord({
        fen:r.fen, title:r.title || "#" + r.number, number:r.number,
        tags:r.tags || "", source:r.source, page:String(r.page), questions:[q]
      });
      item.questions[0].zh = r.title || "";
      const matches = group(item);
      const prev = matches.get(item.answer) || matches.values().next().value;
      const prior = prev ? {
        id:prev.id, rev:prev.rev, batch:prev.batch, same:prev.answer === item.answer,
        answer:prev.answer, tags:prev.tags
      } : null;
      if (!matches.has(item.answer)) matches.set(item.answer, {...item, batch});
      return {item, prior};
    });
  }
  return {
    banks: require("./bank-db.cjs").manager(db),
    copy: (dest) => db.prepare("VACUUM main INTO ?").run(dest),
    close: () => db.close(),
    save(item) {
      db.exec("SAVEPOINT puzzleEdit");
      try {
        const id = item.id ?? allocateId();
        const prev = db.prepare("SELECT * FROM personal WHERE id=?").get(id);
        if (item.id != null && (!prev || prev.rev !== item.rev))
          throw Error("Version conflict");
        if (
          prev &&
          db.prepare("SELECT 1 FROM bank_members WHERE puzzle=?").get(id)
        )
          require("./bank-db.cjs").detach(
            db,
            JSON.parse(prev.body),
            item,
            core || require("./puzzle-core.cjs"),
          );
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
        if(prep.status(row,row.fen,row.answer)==="none") delete row.lineAudit;
        db.prepare("INSERT OR REPLACE INTO personal VALUES(?,?,?)").run(
          id,
          row.rev,
          JSON.stringify(row),
        );
        db.exec("RELEASE puzzleEdit");
        return id;
      } catch (e) {
        db.exec("ROLLBACK TO puzzleEdit; RELEASE puzzleEdit");
        throw e;
      }
    },
    related(keys, partial, material) {
      const exact = db.prepare(
        "SELECT id,fen,answer FROM catalog WHERE substr(fen,1,length(?)+1)=?||' ' ORDER BY id DESC LIMIT 12",
      );
      const found = keys.map((k) => exact.all(k, k));
      const ids = new Set(found.flat().map((x) => x.id));
      const similar = [];
      if (partial.length || material) {
        for (const r of db
          .prepare("SELECT id,fen,answer FROM catalog ORDER BY id DESC")
          .iterate()) {
          if (ids.has(r.id)) continue;
          const layout = r.fen.split(" ")[0];
          if (
            material &&
            layout
              .replace(/[^a-z]/gi, "")
              .split("")
              .sort()
              .join("") !== material
          )
            continue;
          if (partial.length) {
            const cells = layout
              .replaceAll("/", "")
              .replace(/\d/g, (n) => ".".repeat(+n));
            if (partial.some(([i, c]) => cells[i] !== c)) continue;
          }
          similar.push(r);
          if (similar.length === 12) break;
        }
      }
      return { found, similar };
    },
    approve(input, core) {
      const item = core.makeRecord(input);
      if (item.id != null || !item.answer)
        throw Error("需要新题和答案 / New puzzle and answer required");
      const k = item.fen.split(" ").slice(0, 4).join(" ");
      db.exec("BEGIN IMMEDIATE");
      try {
        const prior = db
          .prepare(
            "SELECT id FROM personal WHERE substr(json_extract(body,'$.fen'),1,length(?)+1)=?||' ' AND json_extract(body,'$.answer')=?",
          )
          .get(k, k, item.answer);
        const id =
          prior?.id ??
          this.save({ ...item, reviewedAt: new Date().toISOString() });
        db.exec("COMMIT");
        return { id, duplicate: !!prior };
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
    bulk(ids, changes) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const before = [];
        for (const r of db
          .prepare(
            "SELECT body FROM personal WHERE id IN(SELECT value FROM json_each(?))",
          )
          .all(JSON.stringify(ids))) {
          const item = JSON.parse(r.body);
          for (const key of ["tags", "folder"])
            if (changes[key]) item[key] = changes[key];
          if (changes.zh) for (const q of item.questions) q.zh = changes.zh;
          before.push([item.id, item.rev]);
          this.save(item);
        }
        db.prepare("INSERT OR REPLACE INTO workspace VALUES ('undo',?)").run(
          JSON.stringify(before),
        );
        db.exec("COMMIT");
        return before.length;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    undo() {
      db.exec("BEGIN IMMEDIATE");
      try {
        const ids = JSON.parse(
          db.prepare("SELECT body FROM workspace WHERE name='undo'").get()
            ?.body || "[]",
        );
        for (const [id, rev] of ids) {
          const item = JSON.parse(
            db
              .prepare("SELECT body FROM revisions WHERE id=? AND rev=?")
              .get(id, rev).body,
          );
          this.save({ ...item, rev: rev + 1 });
        }
        db.exec("DELETE FROM workspace WHERE name='undo';COMMIT");
        return ids.length;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    importOld(path, core) {
      const old = new DatabaseSync(path, { readOnly: true });
      try {
        old.exec("PRAGMA trusted_schema=OFF");
        const tables = old
          .prepare("SELECT name FROM sqlite_schema WHERE type='table'")
          .all()
          .map((x) => x.name);
        const docs = tables.includes("personal")
          ? old
              .prepare("SELECT body FROM personal")
              .all()
              .map((x) => {
                const item = JSON.parse(x.body);
                delete item.id;
                delete item.rev;
                return core.makeRecord(item);
              })
          : [];
        const result = this.importDocs(docs);
        const add = db.prepare(
          "INSERT OR IGNORE INTO stars SELECT id FROM base.puzzles WHERE id=?",
        );
        let count = 0;
        if (tables.includes("stars"))
          for (const row of old
            .prepare("SELECT id FROM stars WHERE id BETWEEN 1 AND 64")
            .all())
            count += add.run(row.id).changes;
        return { ...result, stars: count };
      } finally {
        old.close();
      }
    },
    importDocs(docs) {
      db.exec("BEGIN IMMEDIATE");
      try {
        let added = 0;
        const seen = db.prepare(
          "SELECT 1 FROM personal WHERE json_extract(body,'$.fen')=? AND json_extract(body,'$.title')=? AND json_extract(body,'$.answer')=? AND json_extract(body,'$.questions')=json(?)",
        );
        for (const item of docs) {
          if (
            !seen.get(
              item.fen,
              item.title || "",
              item.answer,
              JSON.stringify(item.questions),
            )
          ) {
            this.save({ ...item, title: item.title || "" });
            added++;
          }
        }
        db.exec("COMMIT");
        return { scanned: docs.length, added, rejected: 0 };
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    scanCheck(rows, core) {
      return scanPlan(rows, core).map(x => x.prior);
    },
    scanBatch(rows, core, details=false) {
      const states=[];
      db.exec("BEGIN IMMEDIATE");
      try {
        const added = [];
        const plan = scanPlan(rows, core);
        for (const [i,{item,prior}] of plan.entries()) {
          const r = rows[i];
          if (r.choice === "skip" || r.choice === "defer") {
            states.push(false);
            continue;
          }
          const explicit = ["keep","merge"].includes(r.choice);
          if (explicit && (!prior || !r.prior ||
              ["id","rev","batch","answer","tags","same"].some(k => prior[k] !== r.prior[k])))
            throw Error("匹配结果已变化，请重新核对 / Review matches again");
          if (prior && !explicit) {
            if (!prior.same || (prior.tags || "") !== (item.tags || ""))
              throw Error("请先核对同局同问 / Review matching questions");
            states.push(false);
            continue;
          }
          if (r.choice === "merge") {
            if (!prior.same) throw Error("Different answers");
            item.tags = [...new Set([prior.tags,item.tags].filter(Boolean).join(" ").split(/\s+/))].join(" ");
          }
          states.push(true);
          added.push(this.save(item));
        }
        if (added.length)
          db.prepare(
            "INSERT OR REPLACE INTO workspace VALUES ('lastScan',?)",
          ).run(JSON.stringify(added));
        db.exec("COMMIT");
        return details?{added,states}:added;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    undoScan(courseIds = [], details = false) {
      db.exec("BEGIN IMMEDIATE");
      try {
        const ids = JSON.parse(
          db.prepare("SELECT body FROM workspace WHERE name='lastScan'").get()
            ?.body || "[]",
        );
        const ws = this.workspace() || {};
        const linked = new Set([...courseIds, ...[...(ws.sets || []), ...(ws.directories || [])]
          .flatMap(s => [...(s.ids || []), ...(s.locks || [])])].map(Number));
        // Preserve the tail even when undoing a batch saved before 1.7.1.
        if (ids.length) db.prepare(
          "INSERT OR REPLACE INTO workspace VALUES ('personalHighWater',?)"
        ).run(String(lastPersonalId()));
        const remove = db.prepare(
          "DELETE FROM personal WHERE id=?1 AND rev=1 AND NOT EXISTS(SELECT 1 FROM bank_members WHERE puzzle=?1) AND NOT EXISTS(SELECT 1 FROM stars WHERE id=?1) AND NOT EXISTS(SELECT 1 FROM usage WHERE id=?1) AND NOT EXISTS(SELECT 1 FROM flags WHERE id=?1) AND NOT EXISTS(SELECT 1 FROM revisions WHERE id=?1)",
        );
        const removedIds = [];
        for (const id of ids)
          if (!linked.has(id) && remove.run({ 1: id }).changes) removedIds.push(id);
        const count = removedIds.length;
        db.exec("DELETE FROM workspace WHERE name='lastScan';COMMIT");
        return { removed: count, kept: ids.length - count, ...(details ? {removedIds} : {}) };
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    workspace(body) {
      if (body !== undefined) {
        const json = JSON.stringify(body);
        if (json.length > 16000000) throw Error("Workspace too large");
        db.prepare("INSERT OR REPLACE INTO workspace VALUES ('teacher',?)").run(
          json,
        );
      }
      return JSON.parse(
        db.prepare("SELECT body FROM workspace WHERE name='teacher'").get()
          ?.body || "null",
      );
    },
    mark(ids, group, purpose) {
      const insert = db.prepare("INSERT INTO usage VALUES(?,?,?,?)");
      const date = new Date().toISOString();
      db.exec("BEGIN");
      try {
        for (const id of ids) insert.run(id, group, purpose, date);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    status(ids, name) {
      const stmt = db.prepare("INSERT OR REPLACE INTO flags VALUES(?,?)");
      db.exec("BEGIN");
      try {
        for (const id of ids) stmt.run(id, name);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    expand(rows) {
      const add = db.prepare(
        "INSERT OR IGNORE INTO extras(id,category,fen,answer,side,meta) SELECT ?, 'lichess',?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM base.puzzles WHERE fen=?) AND NOT EXISTS (SELECT 1 FROM bank_items WHERE fen=? AND answer=? AND body IS NULL)",
      );
      let n = 0,
        id = db
          .prepare("SELECT coalesce(max(id),9999999) id FROM extras")
          .get().id;
      db.exec("BEGIN");
      try {
        for (const r of rows)
          n += add.run(
            ++id,
            r.fen,
            r.answer,
            r.side,
            JSON.stringify({ ...r, section: "extra" }),
            r.fen,
            r.fen,
            r.answer,
          ).changes;
        db.exec("COMMIT");
        return n;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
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
      const filter = q.filter || {};
      const add = (clause, value) => {
        clauses.push(clause);
        if (value !== undefined) args.push(value);
      };
      if (Array.isArray(q.banks) && q.banks.length && q.category !== "basket") {
        const parts = [];
        if (q.banks.includes("@base")) parts.push("p.id<1000000");
        if (q.banks.includes("@mine")) parts.push("p.category='mine'");
        if (q.banks.includes("@csv"))
          parts.push("p.id>=10000000 AND p.id<1000000000");
        parts.push(
          "p.id IN(SELECT m.puzzle FROM bank_members m JOIN banks b ON m.bank=b.id WHERE b.enabled=1 AND m.bank IN(SELECT value FROM json_each(?)))",
        );
        add("(" + parts.join(" OR ") + ")", JSON.stringify(q.banks));
      }
      if (q.category === "basket") {
        add(
          "p.id IN (SELECT value FROM json_each(?))",
          JSON.stringify(q.ids || []),
        );
      } else if (
        ["starter", "mates", "themes", "mixed", "endgames", "extra"].includes(
          q.category,
        )
      )
        add("json_extract(p.meta,'$.section')=?", q.category);
      else if (q.category === "stars") add("s.id IS NOT NULL");
      else if (q.category && q.category !== "all")
        add("p.category=?", q.category);
      if (filter.text)
        add(
          "instr(lower(coalesce(json_extract(p.meta,'$.tags'),'')||' '||coalesce(json_extract(p.meta,'$.title'),'')||' '||coalesce(json_extract(p.meta,'$.sourceId'),'')||' '||coalesce(json_extract(p.meta,'$.folder'),'')),lower(?))>0",
          String(filter.text),
        );
      for (const [key, col, sign] of [
        ["min", "rating", ">="],
        ["max", "rating", "<="],
        ["pieces", "pieces", "<="],
        ["plays", "plays", ">="],
        ["pop", "likes", ">="],
        ["dev", "deviation", "<="],
      ]) {
        if (filter[key])
          add(
            "CAST(json_extract(p.meta,'$." +
              col +
              "') AS INTEGER)" +
              sign +
              "?",
            Number(filter[key]),
          );
      }
      if (Array.isArray(filter.themes) && filter.themes.length) {
        // Resolve frequent tag strings in SQLite when the answer cannot affect the result.
        const selected=new Set(filter.themes)
        const sample=db.prepare("SELECT tag FROM (SELECT json_extract(meta,'$.tags') tag FROM extras LIMIT 512) GROUP BY tag HAVING count(*)>=8 ORDER BY count(*) DESC LIMIT 16").all()
        const common=sample.filter(({tag})=>typeof tag==="string"&&matches(tag,"",selected)===matches(tag,"Qe2#",selected))
        const raw="json_extract(p.meta,'$.tags')"
        const fallback="matches_topics("+raw+",p.answer,?)"
        if(common.length){
          clauses.push("CASE "+raw+common.map(({tag})=>" WHEN ? THEN "+Number(matches(tag,"",selected))).join("")+" ELSE "+fallback+" END")
          args.push(...common.map(x=>x.tag),JSON.stringify(filter.themes))
        }else add(fallback,JSON.stringify(filter.themes))
      }
      else if (filter.theme)
        add(
          "instr(' '||json_extract(p.meta,'$.tags')||' ',' '||?||' ')>0",
          filter.theme,
        );
      if (filter.kids)
        add(
          "json_extract(p.meta,'$.pieces')<=8 AND p.answer NOT LIKE '% %' AND p.answer NOT LIKE '%=%' AND p.answer NOT LIKE '%O-O%'",
        );
      if (filter.steps)
        add(
          "p.answer<>'' AND 1+length(p.answer)-length(replace(p.answer,' ',''))<=?",
          +filter.steps,
        );
      if (filter.star) add("s.id IS NOT NULL");
      if (filter.status) add("coalesce(f.status,'active')=?", filter.status);
      if (filter.child)
        add("child_filter(p.fen,p.answer,p.meta,?)", filter.child);
      if (filter.directory) {
        const folders =
          JSON.parse(
            db.prepare("SELECT body FROM workspace WHERE name='teacher'").get()
              ?.body || "null",
          )?.directories || [];
        const ids = folders
          .filter(
            (x) =>
              x.path === filter.directory ||
              x.path.startsWith(filter.directory + "/"),
          )
          .flatMap((x) => x.ids);
        add("p.id IN(SELECT value FROM json_each(?))", JSON.stringify(ids));
      }
      const advanced = prep.criteria(filter);
      if (advanced.placements.size) add("board_matches(p.fen,?)",filter.squares);
      if (filter.explanation || filter.auditState || filter.firstChoices) {
        const {explanation, auditState, firstChoices} = filter;
        add("detail_matches(coalesce(p.body,p.meta),p.fen,p.answer,?)",
          JSON.stringify({explanation, auditState, firstChoices}));
      }
      if(filter.usedMode || advanced.start || advanced.end){
        add("p.id " + (filter.usedMode==="unused" ? "NOT " : "") +
          "IN (SELECT id FROM usage WHERE id IS NOT NULL" +
          (advanced.start?" AND used>=?":"") + (advanced.end?" AND used<?":"") + ")");
        if(advanced.start)args.push(advanced.start);
        if(advanced.end)args.push(advanced.end);
      }
      if (filter.group || filter.days) {
        const days = Math.max(0, Math.min(36500, Number(filter.days) || 0));
        add(
          "NOT EXISTS(SELECT 1 FROM usage u WHERE u.id=p.id" +
            (filter.group ? " AND u.groupName=?" : "") +
            (days ? " AND u.used>=?" : "") +
            ")",
        );
        if (filter.group) args.push(filter.group);
        if (days)
          args.push(new Date(Date.now() - days * 86400000).toISOString());
      }
      if (q.draw)
        add(
          "coalesce(f.status,'active') NOT IN ('disabled','disputed') AND p.id NOT IN (SELECT value FROM json_each(?))",
          JSON.stringify(q.exclude || []),
        );
      if (["w", "b"].includes(q.side)) {
        clauses.unshift("p.side=?");
        args.unshift(q.side);
      }
      if (q.number) {
        clauses.unshift("p.id=?");
        args.unshift(Number(q.number) || -1);
      }
      const source = require("./bank-db.cjs").scoped(db, q, args);
      const from =
        " FROM " +
        source +
        " p LEFT JOIN stars s ON s.id=p.id LEFT JOIN flags f ON f.id=p.id" +
        (clauses.length ? " WHERE " + clauses.join(" AND ") : "");
      if (q.draw && q.plan) {
        const columns = "SELECT p.id,p.fen,p.side,p.answer,p.meta";
        const locks = q.plan.locks || [];
        const fixed = db
          .prepare(
            columns +
              " FROM catalog p LEFT JOIN flags f ON f.id=p.id WHERE coalesce(f.status,'active') NOT IN ('disabled','disputed') AND p.id IN(SELECT value FROM json_each(?))",
          )
          .all(JSON.stringify(locks));
        if (fixed.length !== locks.length)
          return { key: "locks", missing: locks.length - fixed.length };
        fixed.sort((a, b) => locks.indexOf(a.id) - locks.indexOf(b.id));
        const pool = db
          .prepare(columns + from + " ORDER BY random()")
          .iterate(...args);
        const blocked = db
          .prepare(
            "SELECT fen FROM catalog WHERE id IN(SELECT value FROM json_each(?))",
          )
          .all(
            JSON.stringify(
              (q.exclude || []).filter((id) => !locks.includes(id)),
            ),
          )
          .map((r) => r.fen.split(" ").slice(0, 4).join(" "));
        return require("./src/plan.cjs").plan(pool, fixed, {
          ...q.plan,
          blocked,
        });
      }
      if (q.draw)
        return db
          .prepare("SELECT p.id" + from + " ORDER BY random() LIMIT ?")
          .all(...args, Math.min(500, Math.max(0, q.draw | 0)))
          .map((r) => r.id);
      const order =
        q.category === "basket"
          ? "(SELECT key FROM json_each(?) WHERE value=p.id)"
          : "p.id";
      if (q.exportBank)
        return db
          .prepare("SELECT p.*" + from + " ORDER BY " + order)
          .iterate(
            ...args,
            ...(q.category === "basket" ? [JSON.stringify(q.ids || [])] : []),
          );
      const counts =
        " FROM " +
        source +
        " p" +
        (filter.star || q.category === "stars"
          ? " LEFT JOIN stars s ON s.id=p.id"
          : "") +
        (filter.status ? " LEFT JOIN flags f ON f.id=p.id" : "") +
        (clauses.length ? " WHERE " + clauses.join(" AND ") : "");
      const total = db.prepare("SELECT count(*) n" + counts).get(...args).n;
      if (q.countOnly) return { total };
      const page = Math.min(
        Math.max(0, q.page | 0),
        Math.max(0, Math.ceil(total / 24) - 1),
      );
      return {
        total,
        page,
        rows: source==="catalog" && q.category!=="basket" && !filter.star && !filter.status && q.category!=="stars" && !q.draw ?
          db.prepare("SELECT visible.*,f.status,(SELECT count(*) FROM usage u WHERE u.id=visible.id) AS used,s.id IS NOT NULL AS star FROM (SELECT p.*"+counts+" ORDER BY p.id LIMIT 24 OFFSET ?) visible LEFT JOIN stars s ON s.id=visible.id LEFT JOIN flags f ON f.id=visible.id ORDER BY visible.id").all(...args,page*24)
          : db
          .prepare(
            "SELECT p.*,f.status,(SELECT count(*) FROM usage u WHERE u.id=p.id) AS used,s.id IS NOT NULL AS star" +
              from +
              " ORDER BY " +
              order +
              " LIMIT 24 OFFSET ?",
          )
          .all(
            ...args,
            ...(q.category === "basket" ? [JSON.stringify(q.ids || [])] : []),
            page * 24,
          ),
        stars: db.prepare("SELECT count(*) n FROM stars").get().n,
      };
    },
  };
}
function register(ipc, app, data, interrupted,home=path.dirname(data)) {
  const portable=require("./portable.cjs")
  let plan,release,controller,downloaded
  const offlineFile=path.join(data,"offline-only.flag")
  const offline=()=>fs.existsSync(offlineFile)&&fs.readFileSync(offlineFile,"utf8")==="offline"
  const handoff=path.join(data,"desk.json")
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
    if (importing) throw Error("Import in progress");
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
  let importing = false;
  const { dialog } = require("electron");
  const service = require("./care.cjs"),
    care = service.create(data, app),
    engine = require("./engine.cjs");
  engine.limits = care.limits;
  require("./bank-ipc.cjs")(
    ipc,
    app,
    () => ({ dir, file, catalog, importing, care }),
    searchesBridge,
  );
  function searchesBridge() {
    for (const stop of searches.values()) stop();
  }
  let task = {},
    classroom = false,
    cancelAnalysis;
  const searches = new Map();
  function search(q) {
    const { Worker } = require("node:worker_threads");
    const key = q.countOnly ? "count" : "browse";
    searches.get(key)?.();
    return new Promise((resolve, reject) => {
      const worker = new Worker(__filename, { workerData: { dir, file, q } });
      const cancel = () => {
        resolve({ cancelled: true });
        worker.terminate();
      };
      searches.set(key, cancel);
      worker.once("message", resolve);
      worker.once("error", reject);
      worker.once("exit", () => {
        if (searches.get(key) === cancel) searches.delete(key);
        resolve({ cancelled: true });
      });
    });
  }
  const log = path.join(data, "imports.json");
  const history = () => service.read(log, []);
  const progress = () => ({
    ...task,
    paused: !!(task.manual || classroom),
    classroom,engine:analysis.info(),downloading:!!controller,
  });
  const checkpoint = () => path.join(dir, "import.json");
  ipc.handle("care", async (event, op, q) => {
    const choose = async (kind = "openDirectory", filters = []) => {
      const r = await dialog.showOpenDialog({ properties: [kind], filters });
      return r.canceled ? null : r.filePaths[0];
    };
    if(op==="toggleOffline"){
      if(offline())fs.unlinkSync(offlineFile);
      else{fs.writeFileSync(offlineFile,"offline",{flag:"wx"});controller?.abort();release=null}
      return offline()
    }
    if(offline()&&["website","download","checkVersion"].includes(op))throw Error("已锁定离线模式 / Offline lock enabled");
    if(op==="pauseQueue"){analysis.pause(!analysis.info().manual);return}
    if(op==="profileInfo")return portable.info(home,data)
    if(op==="handoff")return fs.existsSync(path.join(path.dirname(data),"profile.json"))?service.read(handoff,null):null
    if(op==="loaded"){
      if(q.imported&&fs.existsSync(handoff))fs.renameSync(handoff,handoff+".applied-"+Date.now())
      if(q.imported){setImmediate(()=>event.sender.reload());return}
      portable.loaded(home);return
    }
    if(op==="rollback")return portable.rollback(home)
    if(op==="pauseDownload"){controller?.abort();return}
    if(op==="checkVersion"){
      downloaded=null;release=null
      release=await require("./upgrade.cjs").check(q.preview,app.getVersion())
      return release
    }
    if(op==="download"&&release){
      const dest=await choose()
      if(!dest)return
      if(portable.free(dest)<release.size)throw Error("空间不足 / Low disk space")
      controller=new AbortController()
      try{downloaded=await require("./upgrade.cjs").download(release,dest,controller.signal)
      return downloaded}finally{controller=null}
    }
    if (op === "cancelSearch") {
      searches.get(q.countOnly ? "count" : "browse")?.();
      return;
    }
    if (op === "cache") {
      analysis.clear();await event.sender.session.clearCache();
      return;
    }
    if (op === "progress") return progress();
    if (op === "class") {
      classroom = !!q.active;analysis.classroom(classroom);if(classroom)controller?.abort();
      return;
    }
    if (op === "priority") {
      task.slow = !!q.slow;
      return;
    }
    if (op === "pause") {
      task.manual = !task.manual;
      return progress();
    }
    if (op === "stop") {
      for (const cancel of searches.values()) cancel();
      if (task.running) task.cancel = true;
      analysis.stop();cancelAnalysis?.();controller?.abort();
      engine.halt?.();
      return;
    }
    if (op === "settings")
      care.configure({
        mode: q.mode,
        threads: q.threads,
        hash: q.hash,
        keep: q.keep,cap:q.cap,
      });
    if (op === "location") {
      const base = await choose();
      if (base) care.configure({ location: path.join(base, "JingYaBackups") });
    }
    if (op === "resources" || op === "repair")
      return service.resources(op === "repair" ? await choose() : null);
    if(op==="installDownload"&&downloaded&&release){
      const dest=await choose()
      if(!dest)return
      if(importing||!catalog)throw Error("Busy")
      care.backup(catalog,"upgrade",q.extras)
      return require("./upgrade.cjs").install({file:downloaded,dir:dest,sha:release.sha,current:app.getVersion()})
    }
    if (op === "release"||op==="install") {
      const zip = await choose("openFile", [
        { name: "Windows ZIP", extensions: ["zip"] },
      ]);
      if (!zip) return null;
      const list = await choose("openFile", [
        { name: "SHA256", extensions: ["txt"] },
      ]);
      if (!list) return null;
      if (fs.statSync(list).size > 1e6) throw Error("Invalid SHA256 file");
      const line = fs
        .readFileSync(list, "utf8")
        .trim()
        .split(/\r?\n/)
        .find((x) => x.slice(64).trim() === path.basename(zip));
      if (!line || service.hash(zip) !== line.slice(0, 64).toLowerCase())
        throw Error("SHA256 不匹配 / Checksum mismatch");
      if(op==="install"){
        const dest=await choose()
        if(!dest)return
        if(importing||!catalog)throw Error("Busy")
        care.backup(catalog,"upgrade",q.extras)
        return require("./upgrade.cjs").install({file:zip,dir:dest,sha:line.slice(0,64).toLowerCase(),current:app.getVersion()})
      }
      return path.basename(zip);
    }
    if (op === "website")
      return require("electron").shell.openExternal(
        "https://github.com/HanXiao231/JingYaChess/releases" +
          (q.stable ? "/latest" : ""),
      );
    if (op === "info" || op === "settings" || op === "location")
      return {
        ...care.info(),offline:offline(),profile:portable.info(home,data),
        dir,
        interrupted,
        cache: await event.sender.session.getCacheSize(),
        task: progress(),
        history: history(),
        size: fs.existsSync(path.join(dir, "personal.sqlite"))
          ? fs.statSync(path.join(dir, "personal.sqlite")).size
          : 0,
        checkpoint: service.read(checkpoint(), null)?.scanned,
      };
    if (importing) throw Error("请先结束导入 / Import in progress");
    if (!catalog) throw Error("Open tactics first");
    if(op==="snapshot"||op==="incremental"){
      const dest=await choose()
      if(!dest)return
      const base=op==="incremental"?await choose():null
      if(op==="incremental"&&!base)return
      if(base){if(!fs.existsSync(path.join(base,"snapshot.json")))throw Error("Select snapshot");portable.inspect(base)}
      if(importing)throw Error("Busy")
      if(portable.free(dest)<fs.statSync(path.join(dir,"personal.sqlite")).size+33554432)throw Error("Low disk space")
      return portable.snapshot(dest,portable.library(data),q.extras,catalog,app.getVersion(),base)
    }
    if(op==="previewProfile"){
      plan=null
      const src=await choose()
      if(!src)return
      const entries=portable.inspect(src);
      if(!fs.existsSync(path.join(src,"snapshot.json"))&&q.custom){const custom=await choose();if(!custom)return;const extra=portable.libraryEntries(custom);entries.splice(0,entries.length,...entries.filter(e=>!["library.json","session.json","safety.json"].includes(e.name)),...extra)}
      const dest=await choose()
      if(!dest)return
      plan={entries,dest}
      return {src,dest,entries:entries.map(({name,size})=>({name,size})),free:portable.free(dest)}
    }
    if(op==="activateProfile"&&plan){
      const {entries,dest}=plan;plan=null
      const chosen=entries.filter(x=>q.names.includes(x.name))
      if(!chosen.length)throw Error("请选择资料 / Select data")
      const backup=portable.snapshot(dest,portable.library(data),q.extras,catalog,app.getVersion())
      return portable.prepare(home,dest,chosen,backup,target=>{const c=openCatalog(target,file);try{c.query({category:"all"})}finally{c.close()}})
    }
    if (op === "backup") return care.backup(catalog, "manual", q.extras);
    if (op === "restore" || op === "migrate") {
      const base = q.name ? care.resolve(q.name) : await choose();
      if (!base) return null;
      if (importing) throw Error("Import in progress");
      const src =
        op === "restore"
          ? care.restore(base)
          : { file: path.join(base, "personal.sqlite") };
      if (op === "migrate") service.check(src.file);
      care.backup(catalog, "restore", q.extras);
      for (const cancel of searches.values()) cancel();
      const target = fs.mkdtempSync(path.join(path.dirname(dir), "Recovered-")),
        file2 = path.join(target, "personal.sqlite");
      const source = new DatabaseSync(src.file, { readOnly: true });
      try {
        source.prepare("VACUUM INTO ?").run(file2);
      } finally {
        source.close();
      }
      service.check(file2);
      const next = openCatalog(target, file);
      try {
        next.query({ category: "all" });
        fs.writeFileSync(pointer + ".tmp", target, { flush: true });
        fs.renameSync(pointer + ".tmp", pointer);
      } catch (e) {
        next.close();
        throw e;
      }
      catalog.close();
      catalog = next;
      dir = target;
      return { target, extras: src.extras };
    }
    throw Error("Unknown operation");
  });

  async function share(q) {
    if (q.op === "exportSet") {
      const { filePath, canceled } = await dialog.showSaveDialog({
        defaultPath: "JingYaChess.json",
        filters: [{ name: "Puzzle set", extensions: ["json"] }],
      });
      if (canceled) return null;
      const rows = [];
      for (let page = 0; page < Math.ceil(q.ids.length / 24); page++) {
        for (const r of catalog.query({ category: "basket", ids: q.ids, page })
          .rows) {
          const item = r.body ? JSON.parse(r.body) : JSON.parse(r.meta);
          const record = {
            fen: r.fen,
            title: item.title || "",
            tags: item.tags || "",
            source: item.source || item.url || "",
            rating: item.rating,
          };
          record.questions = (item.questions || []).map(
            ({ zh, en, points, difficulty, root, notes }) => ({
              zh,
              en,
              points,
              difficulty,
              ...(q.solutions ? { notes, root } : { root: { children: [] } }),
            }),
          );
          if (!record.questions.length)
            record.answer = q.solutions ? r.answer : "";
          rows.push(record);
        }
      }
      fs.writeFileSync(
        filePath,
        JSON.stringify({ format: "JingYaChess/1", rows }, null, 2),
        { flag: "wx" },
      );
      return rows.length;
    }
    if (importing) throw Error("Import in progress");
    importing = true;
    try {
      const { filePaths, canceled } = await dialog.showOpenDialog({
        properties: ["openFile"],
        filters: [
          {
            name: "JingYaChess / Lichess",
            extensions: ["json", "csv", "zst", "sqlite"],
          },
        ],
      });
      if (canceled) return null;
      const fileName = filePaths[0],
        core = require("./puzzle-core.cjs");
      care.backup(catalog, "import");
      if (/\.sqlite$/i.test(fileName)) return catalog.importOld(fileName, core);
      if (/\.json$/i.test(fileName)) {
        if (fs.statSync(fileName).size > 16 * 1024 * 1024)
          throw Error("Limit: 16 MiB");
        const data = JSON.parse(fs.readFileSync(fileName, "utf8"));
        if (
          data.format !== "JingYaChess/1" ||
          !Array.isArray(data.rows) ||
          data.rows.length > 2000
        )
          throw Error("Invalid puzzle set");
        const docs = data.rows.map((r) => {
          const { fen, title, tags, source, rating } = r;
          const questions = r.questions?.length
            ? r.questions
            : [core.question()];
          if (!r.questions?.length && r.answer)
            core.insertLine(fen, questions[0].root, [], r.answer);
          return core.makeRecord({
            fen,
            title,
            tags,
            source,
            rating,
            questions,
          });
        });
        return catalog.importDocs(docs);
      }
      const stat = fs.statSync(fileName),
        key = JSON.stringify([fileName, stat.size, stat.mtimeMs]);
      const last = service.read(checkpoint(), null);
      const skip = last?.key === key && q.resume !== false ? last.scanned : 0;
      task = {
        running: true,
        started: Date.now(),
        scanned: 0,
        added: 0,
        skip,
        manual: false,
        cancel: false,
      };
      const count = Math.max(1, Math.min(1000000, q.limit | 0)),
        stream = fs.createReadStream(fileName);
      const input = /\.zst$/i.test(fileName)
        ? stream.pipe(require("node:zlib").createZstdDecompress())
        : stream;
      if (input !== stream) stream.on("error", (e) => input.destroy(e));
      const lines = require("node:readline").createInterface({
        input,
        crlfDelay: Infinity,
      });
      let scanned = 0,
        added = 0,
        rejected = 0,
        batch = [];
      try {
        for await (const line of lines) {
          if (line.startsWith("PuzzleId,")) continue;
          if (scanned % 250 === 0) {
            while ((task.manual || classroom) && !task.cancel)
              await new Promise((r) => setTimeout(r, 150));
            if (task.cancel) break;
            Object.assign(task, {
              scanned,
              added,
              rejected,
              percent: Math.min(
                99,
                Math.floor((stream.bytesRead * 100) / stat.size),
              ),
            });
            await new Promise((r) =>
              setTimeout(r, task.slow || care.limits().threads === 1 ? 60 : 2),
            );
          }
          scanned++;
          if (scanned <= skip) continue;
          try {
            batch.push(core.convert(line));
          } catch {
            rejected++;
          }
          if (batch.length >= 250 || batch.length + added >= count) {
            added += catalog.expand(batch);
            batch = [];
            service.write(checkpoint(), { key, scanned });
            if (added >= count) break;
            await new Promise((resolve) => setImmediate(resolve));
          }
        }
        added += catalog.expand(batch);
        if (task.cancel || added >= count)
          service.write(checkpoint(), {
            key,
            scanned: Math.max(skip, scanned),
          });
        else fs.rmSync(checkpoint(), { force: true });
        Object.assign(task, {
          scanned,
          added,
          rejected,
          percent: task.cancel ? task.percent : 100,
        });
        return { scanned, added, rejected, cancelled: task.cancel };
      } finally {
        lines.close();
        input.destroy();
        stream.destroy();
      }
    } finally {
      importing = false;
      if (task.running) {
        task.running = false;
        const { started, scanned, added, rejected, cancel, percent } = task;
        try {
          service.write(
            log,
            [
              { started, scanned, added, rejected, cancel, percent },
              ...history(),
            ].slice(0, 20),
          );
        } catch {}
      }
    }
  }
  const { Engine } = require("./engine.cjs");
  const analysis=require("./analysis-queue.cjs").analysisQueue(async job=>{
    let worker;
    try {
      const core=require("./puzzle-core.cjs"), start=core.position(job.position);
      const restrict=job.restrict?.map(u=>core.decode(start,u).uci);
      if(restrict&&(restrict.length!==2||restrict[0]===restrict[1]))throw Error("Invalid candidate pair");
      return await new Promise((resolve, reject) => {
        cancelAnalysis = () => {
          worker?.stop();
          reject(Error("Stopped"));
        };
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
          ...care.limits(),
          multi: restrict?2:job.multi||5,restrict,
          depth: job.depth || 14,
          ms: Math.max(250,Math.min(5000,Number(job.ms)||1500)),
        });
      });
    } finally {
      cancelAnalysis = null;
      worker?.stop();
    }
  });
  ipc.handle("puzzle-analysis",(_,job)=>analysis.request({...job,resources:care.limits()}));
  ipc.handle("tactics", async (_, q) => {
    if (
      fs.existsSync(pointer) &&
      !fs.existsSync(path.join(dir, "personal.sqlite"))
    )
      throw Error("Missing user catalog");
    catalog ??= openCatalog(dir, file);
    if (["bulk", "scanBatch", "undoScan", "undo"].includes(q.op))
      care.backup(catalog, "batch");
    if (
      !q.op &&
      !q.draw &&
      q.toggle === undefined &&
      (q.browse || q.countOnly) &&
      fs.statSync(path.join(dir, "personal.sqlite")).size > 8388608
    )
      return search(q).then((result) => ({ ...result, dir }));
    const active = catalog;
    const write =
      q.toggle !== undefined ||
      [
        "save",
        "approve",
        "scanBatch",
        "undoScan",
        "bulk",
        "undo",
        "mark",
        "status",
      ].includes(q.op) ||
      (q.op === "workspace" && q.body !== undefined);
    try {
      if (q.op === "savePlan") {
        const { filePath, canceled } = await dialog.showSaveDialog({
          defaultPath: "JingYaChess-filter.json",
          filters: [{ name: "Filter", extensions: ["json"] }],
        });
        if (!canceled && filePath) {
          fs.writeFileSync(filePath, JSON.stringify(q.data, null, 2));
          return true;
        }
        return false;
      }
      if (q.op === "importSet" || q.op === "exportSet") return share(q);
      if (q.op === "related")
        return catalog.related(q.keys, q.partial || [], q.material);
      if (q.op === "approve")
        return catalog.approve(q.item, require("./puzzle-core.cjs"));
      if(q.op==="scanCheck")return catalog.scanCheck(q.rows,require("./puzzle-core.cjs"))
      if (q.op === "scanBatch")
        return catalog.scanBatch(q.rows, require("./puzzle-core.cjs"), q.details);
      if (q.op === "undoScan") return catalog.undoScan(q.courseIds,q.details);
      if (q.op === "bulk") return catalog.bulk(q.ids, q.changes);
      if (q.op === "undo") return catalog.undo();
      if (q.op === "workspace") return catalog.workspace(q.body);
      if (q.op === "mark") return catalog.mark(q.ids, q.group, q.purpose);
      if (q.op === "status") return catalog.status(q.ids, q.name);
      if (q.draw) return catalog.query(q);
      if (q.op === "save")
        return catalog.save(require("./puzzle-core.cjs").makeRecord(q.item));
      if (q.op === "history") return catalog.history(q.id);
      return { ...catalog.query(q), dir };
    } finally {
      if (write && active === catalog) care.daily(active);
    }
  });
  app.once("will-quit", () => catalog?.close());
}
module.exports = { buildCatalog, openCatalog, register };

const { workerData, parentPort } = require("node:worker_threads");
if (parentPort && workerData?.q) {
  const db = openCatalog(workerData.dir, workerData.file, true);
  try {
    parentPort.postMessage(db.query(workerData.q));
  } finally {
    db.close();
  }
}
