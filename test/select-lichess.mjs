// Rebuild the CC0 selection from an official Lichess puzzle CSV.zst download.
import fs from "node:fs";
import { createZstdDecompress } from "node:zlib";
import { createInterface } from "node:readline";
import { convert } from "../src/lichess.mjs";
const count = {
  starter: 936,
  mates: 2000,
  themes: 3000,
  mixed: 3000,
  endgames: 1000,
};
const taken = {},
  seen = new Set(),
  puzzles = [];
const source = fs.createReadStream(process.argv[2]),
  z = source.pipe(createZstdDecompress());
let checked = 0,
  quality = 0,
  invalid = 0;
for await (const line of createInterface({ input: z, crlfDelay: Infinity })) {
  if (line.startsWith("PuzzleId")) continue;
  checked++;
  const [, original, , rating, dev, pop, played, tags] = line.split(",");
  if (+dev > 100 || +pop < 80 || +played < 100 || !tags) continue;
  quality++;
  let section =
    tags.includes("mateIn1 ") || tags.endsWith("mateIn1")
      ? "starter"
      : /mateIn[2345]/.test(tags)
        ? "mates"
        : tags.includes("endgame")
          ? "endgames"
          : /fork|pin|skewer|deflection|sacrifice|discoveredAttack|doubleCheck|attraction/.test(
                tags,
              )
            ? "themes"
            : "mixed";
  const k = section + (original.split(" ")[1] === "b" ? "w" : "b");
  if ((taken[k] || 0) >= count[section] / 2) continue;
  try {
    let item = convert(line),
      key = item.fen.split(" ").slice(0, 4).join(" ");
    if (seen.has(key)) continue;
    seen.add(key);
    taken[k] = (taken[k] || 0) + 1;
    puzzles.push({
      ...item,
      section,
      category: "lichess",
      id: 65 + puzzles.length,
    });
  } catch {
    invalid++;
  }
  if (puzzles.length === 9936) break;
}
source.destroy();
z.destroy();
console.log({ checked, quality, invalid, taken, total: puzzles.length });
if (puzzles.length !== 9936) throw Error("Insufficient sample");
fs.writeFileSync(
  "src/lichess-base.json",
  puzzles
    .map((x) => JSON.stringify(x))
    .join(",\n")
    .replace(/^/, "[\n") + "\n]\n",
);
