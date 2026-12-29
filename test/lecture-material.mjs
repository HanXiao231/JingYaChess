// Build a repeatable six-page scan fixture with original bundled exercises.
import { diagram } from "../src/worksheet.mjs";
import fs from "node:fs";
import path from "node:path";
export async function sample(app, p, dir) {
  const file = path.join(dir, "lesson.pdf");
  const rows = JSON.parse(fs.readFileSync("src/starter.json")).slice(0, 20);
  let html =
    "<style>@page{size:A4;margin:0}body{margin:0;font:16px Arial}section{height:290mm;box-sizing:border-box;break-after:page;padding:9mm 12mm}article{display:inline-block;width:93mm;height:91mm;text-align:center}svg{width:78mm;height:78mm;display:block;margin:auto}svg svg{width:64px;height:64px}p{line-height:11mm;margin:0}b{display:inline-block;width:55mm}</style><section>JingYaChess</section>";
  for (let i = 0; i < 20; i += 6)
    html +=
      "<section>" +
      rows
        .slice(i, i + 6)
        .map(
          (r) =>
            `<article>第${r.id}题 · ${r.fen.includes(" w ") ? "白" : "黑"}先${diagram({ board: r.fen.split(" ")[0] }, { coords: false })}</article>`,
        )
        .join("") +
      "</section>";
  html += rows.map((r) => `<p><b>第${r.id}题</b>1. ${r.answer}</p>`).join("");
  await app.evaluate(({ dialog }, file) => {
    dialog.showSaveDialog = async () => ({ filePath: file });
  }, file);
  await p.evaluate(
    (html) => desk.saveSheet({ html, format: "pdf", teacher: true }),
    html,
  );
  return file;
}
