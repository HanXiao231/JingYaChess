import { _electron } from "playwright-core";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
const dir = fs.mkdtempSync(path.resolve(".build/restore--"));
const app = await _electron.launch({
  executablePath: path.resolve("release/静雅棋境-1.10.0/静雅棋境.exe"),
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow();
  p.setDefaultTimeout(6000);
  let cancel = false;
  p.on("dialog", (d) => (cancel ? d.dismiss() : d.accept()));
  await p.click("#tacticsTab");
  await p.waitForSelector("[data-pick]");
  const id = await p.evaluate(async () => {
    const r = {
      title: "first",
      number: "1",
      tags: "opening",
      fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      answer: "e4",
    };
    await desk.tactics({ op: "scanBatch", rows: [r] });
    const name = await desk.care("backup", { extras: { prefs: {} } });
    await desk.tactics({ op: "undoScan" });
    const [id] = await desk.tactics({
      op: "scanBatch",
      rows: [{ ...r, title: "second", answer: "d4" }],
    });
    return { id, name };
  });
  await p.click("[data-folder=mine]");
  await p.check('[data-pick="' + id.id + '"]');
  await p.click("[data-act=care]");
  cancel = true;
  await p.click('[data-do="' + id.name + '"]');
  assert.ok(await p.isEnabled("[data-act=addPicked]"));
  cancel = false;
  await p.click('[data-do="' + id.name + '"]');
  await p.waitForFunction(() =>
    document.querySelector("#care10 output")?.textContent.includes("完成"),
  );
  await p.click("#care10 [data-do=exit]");
  await p.waitForSelector("[data-act=addPicked]:disabled");
  assert.equal(await p.locator("[data-pick]:checked").count(), 0);
  console.log("Restore cleared selection");
} finally {
  await app.close();
}
