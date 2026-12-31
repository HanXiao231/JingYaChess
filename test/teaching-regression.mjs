import assert from "node:assert/strict";
import { _electron as electron } from "playwright-core";
import path from "node:path";
import fs from "node:fs";
const dir = fs.mkdtempSync(path.resolve(".build/audit66-"));
const app = await electron.launch({
  executablePath: path.resolve(
    process.env.CHESS_EXE || "release/静雅棋境-1.10.0/静雅棋境.exe",
  ),
  env: { ...process.env, JY_TEST_DIR: dir },
  timeout: 20000,
});
const p = await app.firstWindow();
p.setDefaultTimeout(4200);
p.on("pageerror", (e) => console.log("page error", e.message));
const click = (s) => p.click(s);
const fen = () => p.inputValue("#fen");
const move = async (a, b) => {
  await click("[data-sq=" + a + "]");
  await click("[data-sq=" + b + "]");
};
const close = async () => {
  await click("#files .activeFile button:last-child");
  await p.waitForTimeout(130);
  assert.ok(await p.isVisible("dialog"));
  if (await p.isVisible("dialog")) await click("#actions button:first-child");
};
try {
  await p.waitForSelector("#board .piece");
  await p.waitForTimeout(400);
  const old = await p.locator("aside").boundingBox();
  const grip = await p.locator("#widthGrip").boundingBox();
  await p.mouse.move(grip.x + 6, grip.y + 50);
  await p.mouse.down();
  await p.mouse.move(grip.x - 32, grip.y + 50, { steps: 5 });
  await p.mouse.up();
  assert.ok((await p.locator("aside").boundingBox()).width > old.width);
  await click("#layers");
  await click('#popup button:has-text("橡皮只擦手写")');
  assert.ok(await p.isVisible('#popup button:has-text("橡皮也擦标记")'));
  await click('#popup button:has-text("隐藏引擎推荐箭头")');
  assert.ok(await p.isVisible('#popup button:has-text("显示引擎推荐箭头")'));
  await p.keyboard.press("Escape");
  await move("e2", "e4");
  await move("e7", "e5");
  await click("#back");
  await move("c7", "c5");
  await click("#back");
  await click("#end");
  const expected = await fen();
  assert.match(expected, / c6 /);
  await click("#back");
  await click("#new");
  await click("#files > div:first-child button:first-child");
  await click("#end");
  assert.equal(await fen(), expected);
  await click("#lessonTools");
  await click('#popup button:has-text("自定义快捷键")');
  await click('#keys .row:has-text("翻转") button');
  await p.keyboard.press("Control+ArrowRight");
  assert.match(await p.innerText("#keyTip"), /下一章/);
  await click("#actions .primary");
  await p.keyboard.press("Control+ArrowRight");
  console.log(
    "first board sq",
    await p.locator(".sq").first().getAttribute("data-sq"),
    await p.innerText("#toast"),
  );
  await click("#new");
  await click("#edit");
  await click("#clear");
  for (const [code, sq] of [
    ["K", "e1"],
    ["k", "e8"],
    ["R", "a1"],
  ]) {
    await click('[data-tool="' + code + '"]');
    await click("[data-sq=" + sq + "]");
  }
  await click("#apply");
  await p.waitForTimeout(800);
  console.log("K+R vs K", await fen(), await p.innerText("#name"));
  await close();
  console.log("备课调宽、图层切换、变例路线、章节键冲突、手摆起点关闭提醒通过");
} finally {
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  await app.close().catch(() => {});
}
