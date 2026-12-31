import { _electron as electron } from "playwright-core";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
const exe = path.resolve(
  process.env.CHESS_EXE || "release/静雅棋境-1.10.0/静雅棋境.exe",
);
process.env.JY_TEST_DIR = fs.mkdtempSync(path.resolve(".build/test-"));
const app = await electron.launch({ executablePath: exe, timeout: 20000 });
let p;
try {
  p = await app.firstWindow({ timeout: 10000 });
  p.setDefaultTimeout(3500);
  const errors = [];
  p.on("pageerror", (e) => {
    console.log(e);
    errors.push(e.message);
  });
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  const snap = async (name) => {
    await p.waitForTimeout(280);
    await p.screenshot({ path: ".build/" + name + ".png", scale: "css" });
  };
  const click = (sel) => p.click(sel);
  const sq = (name) => '[data-sq="' + name + '"]';
  const move = async (a, b) => {
    await click(sq(a));
    await click(sq(b));
  };
  const key = (k) => p.keyboard.press(k);
  const fen = () => p.inputValue("#fen");
  const io = async (ext) =>
    app.evaluate(
      ({ dialog }, file) => {
        dialog.showSaveDialog = async () => ({
          canceled: false,
          filePath: file,
        });
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [file],
        });
      },
      path.resolve(".build/校验." + ext),
    );
  const resize = async (w, h) =>
    app.evaluate(
      ({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setSize(...s),
      [w, h],
    );
  await p.waitForSelector("#board .piece");
  await snap("main");
  assert.equal(await p.locator("#board .piece").count(), 32);
  const initial = await fen();
  await move("e2", "e5");
  assert.equal(await fen(), initial);
  await move("e2", "e4");
  assert.match(await fen(), / b KQkq e3 /);
  await p.waitForTimeout(250);
  await p.dragAndDrop(sq("e7"), sq("e5"), { steps: 12 });
  assert.match(await fen(), / w KQkq e6 /);
  await key("ArrowLeft");
  await move("c7", "c5");
  assert.equal(await p.locator(".branch button").count(), 1);
  await key("ArrowLeft");
  await key("ArrowRight");
  assert.equal(await p.isVisible("#modal"), false);
  assert.match(await fen(), / w KQkq e6 /);
  await click("#back");
  await click("#next");
  assert.match(await fen(), / w KQkq e6 /);
  await click("#back");
  await key("PageDown");
  assert.match(await fen(), / w KQkq e6 /);
  await io("pgn");
  await key("Control+s");
  await p.waitForFunction(
    () => !document.querySelector("#name").textContent.includes("*"),
  );
  assert.match(fs.readFileSync(".build/校验.pgn", "utf8"), /c5/);
  await click("#new");
  assert.equal(await fen(), initial);
  await click("#open");
  await p.waitForSelector(".variation summary");
  assert.equal(
    await p
      .locator(".variation")
      .first()
      .evaluate((e) => e.open),
    false,
  );
  await click(".variation summary");
  await click(".branch button");
  assert.match(await fen(), / c6 /);
  await move("g1", "f3");
  const continuation = await fen();
  await click("#back");
  await click("#next");
  assert.equal(await fen(), continuation);
  await click("#back");
  await click("#back");
  await click("#teach");
  await p.waitForSelector("body.teaching");
  await click("#classNext");
  assert.equal(await p.isVisible("#modal"), false);
  assert.match(await fen(), / w KQkq e6 /);
  await key("F11");
  await p.waitForSelector("body:not(.teaching)");
  console.log("分叉默认主线、手动变例续走、课堂下一步和翻页键通过");
  console.log("点击、拖动、非法走法、变例选择和磁盘 PGN 往返通过");
  await click("#new");
  await click(".empty button");
  await p.waitForSelector(".variation summary");
  await key("End");
  await p.waitForFunction(() => document.querySelector("#toast").hidden);
  await snap("example");
  assert.match(await fen(), /R2Q1RK1/);
  await key("f");
  assert.equal(await p.locator(".sq").first().getAttribute("data-sq"), "h1");
  await key("f");
  await click("#edit");
  await click("#clear");
  await p.dragAndDrop('[data-tool="Q"]', sq("d4"), { steps: 12 });
  assert.equal(await fen(), "8/8/8/8/3Q4/8/8/8 w - - 0 1");
  assert.equal(await p.isDisabled("#apply"), true);
  await snap("edit");
  await io("fen");
  await click("#export");
  await p.waitForFunction(() =>
    document.querySelector("#toast").textContent.includes("FEN"),
  );
  assert.match(fs.readFileSync(".build/校验.fen", "utf8"), /3Q4/);
  await click("#cancelEdit");
  await click("#open");
  await p.waitForSelector("#editor:visible");
  assert.equal(await fen(), "8/8/8/8/3Q4/8/8/8 w - - 0 1");
  await click("#cancelEdit");
  await click("#new");
  await click("#paste");
  await p.fill("#text", "7k/P7/8/8/8/8/8/4K3 w - - 0 1");
  await click("#actions .primary");
  await move("a7", "a8");
  await click('#actions button[title="马"]');
  await p.waitForFunction(() =>
    document.querySelector("#fen").value.startsWith("N6k"),
  );
  console.log("示例多层变例、翻转、摆棋保护、磁盘 FEN 往返、升变通过");
  await click("#new");
  await click("#settings");
  await click("#themes button:nth-child(2)");
  await p.selectOption("#style", { index: 2 });
  await snap("settings");
  await click("#themes button:nth-child(1)");
  await p.selectOption("#style", { index: 0 });
  await click("#actions .primary");
  await resize(900, 600);
  await click("#edit");
  await snap("small");
  await click("#cancelEdit");
  await click(".empty button");
  await snap("smallscore");
  await click("#new");
  await click("#edit");
  await click("#clear");
  for (const [c, q] of [
    ["K", "e1"],
    ["k", "e8"],
    ["R", "h1"],
  ]) {
    await click('[data-tool="' + c + '"]');
    await click(sq(q));
  }
  await click("#castle0");
  await click("#apply");
  await move("e1", "g1");
  assert.match(await fen(), /5RK1 b -/);
  await click("#files .activeFile button:last-child");
  await click("#actions button:first-child");
  await p.waitForTimeout(90);
  assert.match(await fen(), /5RK1 b -/);
  console.log("自定义起点、易位权和取消放弃修改通过");
  await resize(1230, 805);
  const dims = await p.evaluate(() => {
    const r = document.getElementById("board").getBoundingClientRect();
    return [r.width, r.height];
  });
  assert.ok(Math.abs(dims[0] - dims[1]) < 1);
  assert.deepEqual(errors, []);
  console.log("设置、窗口大小变化与渲染通过", dims);
  console.log(
    "processes",
    await app.evaluate(({ app }) =>
      app
        .getAppMetrics()
        .map((a) => [a.type, Math.round(a.memory.workingSetSize / 1024)]),
    ),
  );
} catch (e) {
  if (p) await p.screenshot({ path: ".build/err.png", scale: "css" });
  throw e;
} finally {
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  await app.close().catch(() => {});
}
