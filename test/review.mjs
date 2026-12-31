import { _electron as electron } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { Study } from "../src/game.mjs";
import { scope } from "../src/review-core.mjs";
const exe = path.resolve(
  process.env.CHESS_EXE || "release/静雅棋境-1.10.0/静雅棋境.exe",
);
const dir = (process.env.JY_TEST_DIR = fs.mkdtempSync(
  path.resolve(".build/review-"),
));
const app = await electron.launch({ executablePath: exe, timeout: 20000 });
const p = await app.firstWindow();
const errors = [];
p.on("pageerror", (e) => {
  console.log(e);
  errors.push(e);
});
p.setDefaultTimeout(8500);
const click = (s) => p.click(s),
  wait = (s) => p.waitForSelector(s);
const start = async () => {
  await p.selectOption("#rvPreset", "0");
  await p.fill("#rvDepth", "9");
  await click("#actions .primary");
};
try {
  await app.evaluate(({ dialog }, dir) => {
    dialog.showSaveDialog = async (_, o) => ({
      canceled: false,
      filePath: dir + "/out." + o.filters[0].extensions[0],
    });
    dialog.showOpenDialog = async () => ({
      canceled: false,
      filePaths: [dir + "/in.pgn"],
    });
  }, dir);
  fs.writeFileSync(
    dir + "/in.pgn",
    "1. e4 {教师原注} e5 (1... c5 2. Nf3) 2. Nf3 Nc6 3. Bc4 Nf6 *",
  );
  await click("#open");
  await click("#reviewTab");
  await wait("#rvPreset");
  assert.equal(await p.inputValue("#rvPreset"), "16");
  await click("#actions .primary");
  await click("#holdReview");
  assert.equal(await p.innerText("#holdReview"), "继续");
  assert.ok(await p.isDisabled("#engineTab"));
  await click("#holdReview");
  await click("#cancelReview");
  assert.ok(!(await p.isVisible("#reviewProgress")));
  await click("#reviewTab");
  if (await p.isVisible("#reviewReport")) await click("#actions .primary");
  await p.selectOption("#rvLine", { index: 1 });
  await app.evaluate(({ dialog }) => {
    const normal = dialog.showSaveDialog;
    dialog.showSaveDialog = (...args) =>
      new Promise((resolve) => {
        dialog.showSaveDialog = normal;
        globalThis.releaseSave = () => resolve(normal(...args));
      });
  });
  await start();
  await click("#save");
  for (
    let i = 0;
    i < 30 && !(await app.evaluate(() => !!globalThis.releaseSave));
    i++
  )
    await p.waitForTimeout(25);
  assert.ok(await app.evaluate(() => !!globalThis.releaseSave));
  await p.waitForSelector("#reviewProgress", {
    state: "hidden",
    timeout: 26000,
  });
  await app.evaluate(() => globalThis.releaseSave());
  await p.waitForFunction(() =>
    document.querySelector("#toast").textContent.includes("快照"),
  );
  assert.ok(
    await p.evaluate(
      () =>
        document.querySelector("#name").textContent.includes("*") ||
        document.querySelector(".activeFile").textContent.includes("•"),
    ),
  );
  console.log("整盘分析期间保存快照后新增结果仍为待保存状态");
  await click("#reviewTab");
  await wait("#reviewReport");
  assert.equal(await p.locator(".rvRow").count(), 8);
  await p.locator(".rvRow select").first().selectOption("精彩");
  await click("#rvExport");
  await p.waitForFunction(
    () => document.querySelector("#rvExport").textContent === "已导出",
  );
  const txt = fs.readFileSync(dir + "/out.txt", "utf8");
  assert.match(txt, /精彩（人工）/);
  assert.match(txt, /支线/);
  await p.screenshot({ path: ".build/review.png", scale: "css" });
  await p.selectOption("#rvFilter", { index: 1 });
  assert.equal(await p.locator(".rvRow").count(), 6);
  await p.click("#rvChart", { position: { x: 15, y: 30 } });
  assert.match(await p.inputValue("#fen"), / b KQkq e3 0 1$/);
  await click("#save");
  await p.waitForTimeout(400);
  const out = Study.load(fs.readFileSync(dir + "/out.pgn", "utf8"));
  assert.equal(
    scope(out, { branches: true }).filter((n) => n.review).length,
    8,
  );
  assert.equal(scope(out)[0].review.manual, "精彩");
  assert.deepEqual(scope(out)[0].data.comments, ["教师原注"]);
  await click("#reviewTab");
  await click("#actions .primary");
  await p.selectOption("#rvSide", "black");
  await p.fill("#rvFrom", "2");
  await p.fill("#rvTo", "2");
  await start();
  await p.waitForSelector("#reviewProgress", { state: "hidden" });
  await click("#reviewTab");
  await p.selectOption("#rvFilter", { index: 2 });
  assert.equal(await p.locator(".rvRow").count(), 1);
  assert.match(await p.innerText("#rvRows"), /Nc6/);
  await click("#actions .primary");
  await click("#actions .primary");
  await click("#edit");
  assert.ok(!(await p.isVisible("#reviewProgress")));
  assert.ok(await p.isDisabled("#reviewTab"));
  assert.deepEqual(errors, []);
  console.log(
    "整盘引擎、暂停继续取消、范围与支线、评级修改、报告导出、曲线跳转、PGN 保存与摆棋停算通过",
  );
} catch (e) {
  console.log((await p.innerText("body")).slice(-500));
  await p.screenshot({ path: ".build/review-err.png", scale: "css" });
  throw e;
} finally {
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  await app.close().catch(() => {});
}
