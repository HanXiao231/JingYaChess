import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
const dir = fs.mkdtempSync(path.resolve(".build/styles-restart-"));
const exe = path.resolve(
  process.env.CHESS_EXE || "release/静雅棋境-1.10.0/静雅棋境.exe",
);
for (const run of [0, 1]) {
  const app = await electron.launch({
    executablePath: exe,
    env: { ...process.env, JY_TEST_DIR: dir },
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(5000);
    await p.waitForSelector("#board .piece");
    await p.waitForTimeout(500);
    if (await p.isVisible("#modal")) await p.click("#close");
    const file = dir + "/start.png";
    if (!run) {
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].setSize(1250, 850),
      );
      await p.waitForTimeout(300);
      await p.click("#quickFlip");
      assert.match(await p.innerText("#prepStatus"), /黑方在下/);
      await p.click("#quickFlip");
      await p.locator("#board").screenshot({ path: file });
      await p.click("#quickScan");
    } else await p.click("#scan");
    await p.setInputFiles("#scanFile", file);
    await p.waitForSelector("#scanGrid button");
    if (!run) {
      await p.click("#scanOptions summary");
      await p.click("#scanLearn");
      await p.fill("#styleName", "备课样式");
      await p.click("#saveStyle");
      assert.match(await p.innerText("#scanState"), /已存入本机/);
      await p.waitForTimeout(600);
    } else {
      await p.selectOption("#scanProfile", { label: "我的 · 备课样式" });
      assert.match(
        await p.innerText("#scanFen"),
        /^rnbqkbnr\/pppppppp\/8\/8\/8\/8\/PPPPPPPP\/RNBQKBNR /,
      );
      console.log("底栏翻转、截图识别、自存样式退出程序后重新载入通过");
    }
    await p.click("#close");
  } finally {
    await app.close();
  }
}
