// Synthetic rows exercise the real SQLite query path without personal data.
import { DatabaseSync } from "node:sqlite";
import { openCatalog } from "../tactics.cjs";
import fs from "node:fs";
import path from "node:path";
const dir = fs.mkdtempSync(path.resolve(".build/scale-")),
  file = path.join(dir, "personal.sqlite");
const cat = openCatalog(
  dir,
  path.resolve("release/静雅棋境-1.10.0/resources/app/starter.sqlite"),
);
const db = new DatabaseSync(file);
try {
  for (const n of [100000, 1000000]) {
    db.exec(
      "WITH RECURSIVE a(i) AS (VALUES(" +
        (n === 100000 ? 1 : 100001) +
        ") UNION ALL SELECT i+1 FROM a WHERE i<=" +
        (n - 1) +
        ") INSERT INTO extras SELECT i+10000000,'lichess','position-'||i,'Qe2#',iif(i%2=0,'w','b'),json_object('tags',iif(i%4=0,'middlegame mateIn1','endgame winning'),'pieces',i%20+3,'section','extra') FROM a",
    );
    for (const filter of [
      {},
      { pieces: 10 },
      { themes: ["mateIn1", "middlegame"] },
    ]) {
      for (let i = 0; i < 2; i++) {
        const start = performance.now();
        const q = cat.query({ category: "all", side: "w", filter });
        console.log(
          n,
          JSON.stringify(filter),
          i,
          q.total,
          Math.round(performance.now() - start),
        );
      }
    }
  }
} finally {
  db.close();
  cat.close();
  fs.unlinkSync(file);
  fs.rmdirSync(dir);
}
