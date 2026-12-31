import { _electron } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const dir = fs.mkdtempSync(path.resolve(".build/import201-"));
const file = (name, text) => {
  const f = path.join(dir, name);
  fs.writeFileSync(f, text);
  return f;
};
const a =
  '[Event "A"]\n[White "白方"]\n[Black "B"]\n\n1. e4! {中文} (1. d4 d5) e5 *';
const b = '[Event "B"]\n\n1. c4 e5 *';
const first = file("第一盘.PGN", a),
  multi = file("多盘.pgn", a + "\n\n" + b),
  single = file("另一盘.pgn", b);
const app = await _electron.launch({
  executablePath: path.resolve("release/静雅棋境-2.0.1/静雅棋境.exe"),
  args: [first],
  env: { ...process.env, JY_TEST_DIR: dir },
});
const p = await app.firstWindow(),
  cdp = await p.context().newCDPSession(p);
p.setDefaultTimeout(5500);
const errs = [];
p.on("pageerror", (e) => {
  errs.push(e.message);
  console.log(e.message);
});
p.on("console", (m) => {
  if (m.type() === "error") console.log(m.text());
});
async function drop(...files) {
  const data = { items: [], files, dragOperationsMask: 1 };
  for (const type of ["dragEnter", "dragOver", "drop"]) {
    await cdp.send("Input.dispatchDragEvent", { type, x: 332, y: 356, data });
    if (type === "dragOver" && files.length > 1)
      await p.waitForSelector("#fileDrop201:visible");
  }
}
const active = (name) =>
  p.waitForSelector('#files .activeFile:has-text("' + name + '")');
const button = (name) => p.getByRole("button", { name, exact: true }).click();
try {
  await active("第一盘");
  console.log("startup");
  const picture = await p.locator("#boardFrame").screenshot();
  await drop(file("棋盘.png", picture));
  await p.waitForSelector("#scanner");
  await p.click("#close");
  await drop(path.resolve("release/JingYaChess-Lichess-30000-v1.jybank"));
  await p.waitForFunction(() =>
    document.querySelector("#bankStep")?.textContent.includes("30000"),
  );
  await p.click("#banks10 [data-do=exit]");
  await p.click("#gamesTab");
  console.log("Image and bank routing");
  await p.click("[data-sq=c2]");
  await p.click("[data-sq=c4]");
  const before = await p.inputValue("#fen");
  await drop(multi, single);
  await active("另一盘");
  console.log("drop");
  await p.click('#files button:has-text("多盘")');
  await p.waitForSelector('#chapters:has-text("1 / 2")');
  await p.click("#chapters");
  await p.waitForSelector('#chapterList:has-text("白方 vs B")');
  await p.click("#close");
  await drop(first);
  await button("切换至原标签");
  await active("第一盘");
  assert.equal(await p.inputValue("#fen"), before);
  assert.equal(fs.readFileSync(first, "utf8"), a);
  console.log("preserved");
  const bad = file("部分.pgn", '[Event "bad"]\n\n1. e5 *\n\n' + a);
  await drop(bad);
  await button("导入有效棋局");
  await p.waitForSelector("#importReport");
  assert.match(await p.inputValue("#importReport"), /#1/);
  await button("关闭");
  await active("部分");
  await drop(file("训练.fen", "8/8/8/8/2k5/8/3K4/R7 w - - 0 1"));
  await active("训练");
  await drop(
    file(
      "测试教案.jyq",
      JSON.stringify({
        version: 1,
        book: {
          title: "独立教案",
          index: 0,
          chapters: [{ name: "一", pgn: b }],
        },
      }),
    ),
  );
  await active("独立教案");
  await drop(file("大文件.pgn", (b + "\n\n").repeat(40000)));
  await p.click("#importProgress button");
  await active("独立教案");
  console.log("cancelled");
  await p.click("#settings");
  await p.click("#fileOptions201 summary");
  await p.uncheck("#import-focus");
  await p.check("#import-archive");
  await p.uncheck("#import-split");
  await button("完成");
  await drop(file("自选.pgn", a + "\n\n" + b));
  await p.selectOption("#pick201", { index: 1 });
  await button("导入");
  await p.waitForSelector('#files button:has-text("自选")');
  await active("独立教案");
  await p.waitForFunction(async () =>
    JSON.parse((await desk.vault("library")) || "null")?.items.some(
      (i) =>
        i.title === "自选" &&
        i.book.chapters.length === 1 &&
        i.book.chapters[0].pgn.includes("c4"),
    ),
  );
  const entries = await p.evaluate(() => desk.associatePGN());
  assert(entries.some((x) => x[2].endsWith('" "%1"')));
  console.log("library and association");
  await p.evaluate(() => localStorage.removeItem("fileOptions201"));
  const another = file("再次启动.pgn", b);
  await app.evaluate(
    ({ app }, arg) => app.emit("second-instance", {}, [process.execPath, arg]),
    another,
  );
  await active("再次启动");
  await app.evaluate(
    ({ dialog }, arg) => {
      dialog.showOpenDialog = async () => ({ filePaths: [arg] });
    },
    file("正常打开.pgn", a + "\n\n" + b),
  );
  await p.click("#open");
  await active("正常打开");
  await p.waitForSelector('#chapters:has-text("1 / 2")');
  await drop(file("长棋谱.pgn", (a + "\n\n").repeat(62)));
  await active("长棋谱");
  await p.click("#chapters");
  assert.equal(await p.locator("#chapterList .chapterRow").count(), 30);
  await p.fill("#chapterNumber", "61");
  await button("跳转");
  await p.waitForSelector('#chapters:has-text("61 / 62")');
  await drop(file("不支持.pdf", "x"));
  await p.waitForSelector("#importReport");
  assert.match(await p.inputValue("#importReport"), /不支持/);
  await button("关闭");
  await p.click("#settings");
  await p.click("#fileOptions201 summary");
  await p.uncheck("#import-drop");
  await button("完成");
  await drop(single);
  await p.waitForFunction(() =>
    document.querySelector("#toast").textContent.includes("拖拽导入已关闭"),
  );
  await active("长棋谱");
  await p.click("#settings");
  await p.click("#fileOptions201 summary");
  await p.check("#import-drop");
  await p.check("#import-engine");
  await button("完成");
  await drop(single);
  await button("重新导入");
  await active("另一盘");
  await p.waitForSelector("#engineTab.enabled");
  await p.click("#engineTab");
  await p.click("#settings");
  await p.selectOption("#language", "en");
  await p.click("#settings");
  await p.waitForSelector(
    '#fileOptions201 summary:has-text("Games and files")',
  );
  assert.deepEqual(errs, []);
  console.log("Passed");
} catch (e) {
  console.log(
    await p.evaluate(() => [
      document.querySelector("#toast").textContent,
      document.querySelector("#files").textContent,
      document.querySelector("dialog[open]")?.innerText.slice(0, 200),
      document.querySelector("#importReport")?.value,
    ]),
  );
  throw e;
} finally {
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
}
