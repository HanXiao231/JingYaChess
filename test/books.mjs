import { _electron as electron } from "playwright-core";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
const executablePath = path.resolve(
  process.env.CHESS_EXE || "release/静雅棋境-1.10.0/静雅棋境.exe",
);
const dir = (process.env.JY_TEST_DIR = fs.mkdtempSync(
  path.resolve(".build/book-"),
));
const errors = [];
let app, p;
async function start() {
  app = await electron.launch({ executablePath });
  p = await app.firstWindow();
  p.on("pageerror", (e) => {
    console.log(e);
    errors.push(e);
  });
  p.setDefaultTimeout(3300);
  await p
    .waitForSelector("#files .activeFile", { timeout: 1200 })
    .catch(() => {});
}
const stop = () => app.evaluate(({ app }) => app.exit(0)).catch(() => {});
const click = (id) => p.click("#" + id),
  button = (t) => p.getByRole("button", { name: t, exact: true }).click(),
  key = (k) => p.keyboard.press(k);
async function mock(name) {
  await app.evaluate(
    ({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ filePath: file });
      dialog.showOpenDialog = async () => ({ filePaths: [file] });
    },
    path.join(dir, name),
  );
}
try {
  await start();
  await p.click("[data-sq=e2]");
  await p.click("[data-sq=e4]");
  await click("notes");
  await p.fill("#rich", "开局原则");
  await button("局面图");
  await p.waitForSelector("#rich img");
  await p.fill("#private", "秘密内容");
  await p.fill("#public", "中心");
  await p.selectOption("#nag", { index: 1 });
  await button("应用到本章");
  await click("chapters");
  await button("添加章节");
  await p.waitForSelector('#chapters:has-text("章节 2 / 2")');
  await key("Control+ArrowLeft");
  assert.match(await p.inputValue("#fen"), / b KQkq/);
  await click("store");
  await p.fill("#bookTitle", "开局教案");
  await p.click("#actions .primary");
  await click("store");
  await p.click("#actions .primary");
  await mock("test.jyq");
  await click("bookSave");
  await p.waitForTimeout(200);
  const b = JSON.parse(
    fs.readFileSync(path.join(dir, "test.jyq"), "utf8"),
  ).book;
  assert.equal(b.chapters.length, 2);
  assert.match(b.chapters[0].html, /data:image\/png/);
  assert.match(b.chapters[0].pgn, /\$1/);
  await click("open");
  await p.waitForFunction(
    () => document.querySelectorAll("#files>div").length === 2,
  );
  await key("F11");
  await p.waitForSelector("#classBar:visible");
  await key("3");
  assert.match(await p.innerText("#handout"), /开局原则/);
  assert.ok(!(await p.innerText("body")).includes("秘密内容"));
  await key("Control+ArrowRight");
  await p.waitForSelector('#classCh:text-is("2 / 2")');
  await p.waitForTimeout(200);
  await key("F11");
  await p.waitForTimeout(450);
  console.log("标签、章节、注释、讲义、教师备注隔离与课堂切换通过");
  await click("library");
  await button("管理");
  await p.waitForSelector("#versions button");
  await button("返回");
  await mock("backup.jyb");
  await button("备份与设置");
  await button("全库备份");
  await p.waitForSelector("#vault");
  assert.ok(fs.existsSync(path.join(dir, "backup.jyb")));
  fs.writeFileSync(
    path.join(dir, "many.pgn"),
    Array.from(
      { length: 155 },
      (_, i) =>
        '[Event "test ' + i + '"]\n[White "W"]\n[Black "B"]\n\n1. e4 e5 *\n\n',
    ).join(""),
  );
  await mock("many.pgn");
  await button("批量导入 PGN");
  await button("下一批");
  await p.waitForFunction(
    () => document.querySelectorAll(".batchRow").length === 5,
  );
  await button("全选匹配");
  await button("导入已选");
  await p.waitForTimeout(250);
  await click("library");
  await p.waitForFunction(
    () => document.querySelectorAll(".catalogRow").length === 6,
  );
  await mock("backup.jyb");
  await click("tools button:last-child");
  await button("恢复备份");
  await button("恢复");
  await p.waitForFunction(
    () => document.querySelectorAll(".catalogRow").length === 1,
  );
  await button("管理");
  await button("移入回收站");
  await button("回收站");
  await button("恢复");
  await button("全部");
  await button("＋ 新建目录");
  await p.fill("#field", "开局教学/初级班");
  await p.click("#actions .primary");
  await p.click('#filters [title="收起"]');
  assert.equal(
    await p.locator('#filters button:has-text("初级班")').count(),
    0,
  );
  await p.click('#filters [title="展开"]');
  await button("开局教学");
  await button("目录移入回收站");
  await p.click("#actions .primary");
  await button("恢复目录 · 开局教学");
  await button("初级班");
  await button("全部");
  await p.waitForSelector(".catalogRow");
  await p.screenshot({ path: ".build/library.png", scale: "css" });
  await click("close");
  await click("chapters");
  await button("从其他标签添加");
  await click("other button:first-child");
  await p.waitForSelector('#chapters:has-text("3 / 3")');
  await key("Control+ArrowLeft");
  console.log("局面图、恢复备份、回收站、目录和跨标签添加章节通过");
  console.log("历史、备份、155 盘分批读取和选择入库通过");
  await p.waitForTimeout(1000);
  await app
    .evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer(),
    )
    .catch(() => {});
  await stop();
  await app.close().catch(() => {});
  await start();
  await button("恢复");
  await p.waitForSelector('#chapters:has-text("章节 2 / 3")');
  assert.equal(await p.locator("#files>div").count(), 2);
  console.log("异常退出重开恢复通过");
  assert.deepEqual(errors, []);
} catch (e) {
  await p.screenshot({ path: ".build/berr.png", scale: "css" }).catch(() => {});
  throw e;
} finally {
  await stop();
  await app.close().catch(() => {});
}
