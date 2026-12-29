import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const executablePath = path.resolve(
  process.env.CHESS_EXE || "release/静雅棋境-" + version + "/静雅棋境.exe",
);
const dir = fs.mkdtempSync(path.resolve(".build/curate-"));
const app = await electron.launch({
  executablePath,
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow(),
    err = [];
  p.on("pageerror", (e) => err.push(e.message));
  p.setDefaultTimeout(5000);
  const click = (s) => p.click(s),
    act = (s) => click('#curate [data-do="' + s + '"]'),
    cmd = (s) => click('[data-act="' + s + '"]');
  await p.context().setOffline(true);
  await click("#tacticsTab");
  await p.waitForSelector('[data-pid="1"]');
  await p.screenshot({ path: ".build/browser083.png", scale: "css" });
  await click("[data-folder=lichess]");
  await p.waitForSelector('[data-pid="65"]');
  await cmd("put");
  await cmd("filters");
  await p.selectOption("#theme", "fork");
  await p.fill("#drawCount", "6");
  await p.fill("#white", "3");
  await p.fill("#preset083", "Test");
  await act("preset");
  await act("lock:0");
  await p.fill("#drawCount", "6");
  await p.fill("#white", "3");
  p.on("dialog", (d) => d.accept());
  await act("draw");
  await p.waitForFunction(
    () => document.querySelectorAll("#order083 .bar081").length === 6,
  );
  await act("view");
  await p.waitForFunction(
    () => document.querySelectorAll(".puzzle").length === 6,
  );
  assert.equal(await p.getAttribute(".puzzle", "data-pid"), "65");
  assert.equal(
    await p.locator(".puzzle").filter({ hasText: "白方先走" }).count(),
    3,
  );
  await cmd("share");
  const file = path.join(dir, "set.json");
  await app.evaluate(({ dialog }, file) => {
    dialog.showSaveDialog = async () => ({ filePath: file });
    dialog.showOpenDialog = async () => ({ filePaths: [file] });
  }, file);
  await act("export");
  await p.waitForFunction(() =>
    document.querySelector("#curate .notice").textContent.includes("6"),
  );
  const payload = JSON.parse(fs.readFileSync(file, "utf8"));
  assert.ok(payload.rows.every((r) => !r.answer && !r.private && !r.original));
  await act("import");
  await p.waitForFunction(() =>
    document.querySelector("#curate .notice").textContent.includes("6 / 6 / 0"),
  );
  await act("exit");
  assert.deepEqual(err, []);
  console.log("Offline draw, locked balance, share and import passed");
} finally {
  await app.close();
}
