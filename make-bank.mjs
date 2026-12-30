// Build a standalone expansion from the first complete records in a Lichess CC0 Zstandard stream.
import fs from "node:fs";
import z from "node:zlib";
import * as core from "./src/lichess.mjs";
import bank from "./bank.cjs";
const [input, output] = process.argv.slice(2);
const lines = z
  .zstdDecompressSync(fs.readFileSync(input), {
    finishFlush: z.constants.ZSTD_e_flush,
  })
  .toString()
  .split(/\r?\n/);
lines.pop();
const seen = new Set(),
  ids = new Set(),
  rows = [];
const fen = (f) => f.split(" ").slice(0, 4).join(" ");
for (const file of ["starter", "lichess-base"])
  for (const r of JSON.parse(fs.readFileSync("src/" + file + ".json"))) {
    seen.add(fen(r.fen));
    ids.add(r.sourceId);
  }
let rejected = 0;
for (const line of lines.slice(1)) {
  const id = line.split(",", 1)[0];
  if (ids.has(id)) continue;
  try {
    const r = core.convert(line);
    if (seen.has(fen(r.fen))) continue;
    const item = bank.clean(r, core);
    rows.push(item);
    ids.add(id);
    seen.add(fen(r.fen));
    if (rows.length === 30000) break;
  } catch (e) {
    if (rejected++ < 2) console.log(id, e.message);
  }
}
if (rows.length !== 30000) throw Error("Need more input: " + rows.length);
const file = bank.pack(
  {
    name: "Lichess · 综合战术 30,000",
    id: "lichess-mixed-30000-01",
    author: "Lichess · JingYaChess",
    version: 1,
    license: "CC0 · https://database.lichess.org/#puzzles",
  },
  rows,
);
fs.writeFileSync(output, file, { flag: "wx" });
console.log({
  rejected,
  first: rows[0].sourceId,
  last: rows.at(-1).sourceId,
  white: rows.filter((r) => r.side === "w").length,
  count: rows.length,
  bytes: file.length,
});
