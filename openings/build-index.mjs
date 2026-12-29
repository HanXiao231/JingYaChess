// Replay opening lines to index positions reached by different move orders.
import fs from "node:fs";
import { Chess } from "chessops/chess";
import { parseSan } from "chessops/san";
import { makeFen } from "chessops/fen";
const out = {};
for (const row of fs.readFileSync("openings/all.tsv", "utf8").split(/\r?\n/)) {
  const [eco, name, pgn] = row.split("\t");
  if (!pgn || eco === "eco") continue;
  const pos = Chess.default(),
    key = pgn.replace(/\d+\.\s*/g, "").trim();
  for (const san of key.split(/\s+/)) {
    const move = parseSan(pos, san);
    if (!move) throw Error(row);
    pos.play(move);
  }
  const fen = makeFen(pos.toSetup()).split(" ").slice(0, 4).join(" ");
  if (!out[fen]) out[fen] = key;
}
fs.writeFileSync("openings/positions.json", JSON.stringify(out));
