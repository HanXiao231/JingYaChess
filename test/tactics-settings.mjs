// Check startup preferences and layout controls with an isolated, offline profile.
import { _electron as electron } from "playwright-core";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
const dir = fs.mkdtempSync(path.resolve(".build/preferences-"));
const executablePath = path.resolve(
  process.env.CHESS_EXE || "release/静雅棋境-1.10.0/静雅棋境.exe",
);
for (const pass of [0, 1]) {
  const app = await electron.launch({
    executablePath,
    env: { ...process.env, JY_TEST_DIR: dir },
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(4000);
    await p.context().setOffline(true);
    const click = (s) => p.click(s);
    await p.waitForSelector("#board .piece", { state: "attached" });
    if (pass === 1) {
      await p.waitForSelector(".puzzle");
      assert.equal(await p.locator(".puzzle").count(), 1);
      assert.equal(await p.getAttribute("#tactics", "data-skin"), "navy");
      assert.equal(await p.isVisible(".folders"), false);
      assert.equal(await p.isVisible("#preview080"), false);
      await click("[data-act=config]");
      await click("#actions button:first-child");
      await p.waitForSelector(".folders");
      await p.waitForSelector("#preview080");
      console.log("startup, favorite scope, theme, collapse and reset OK");
    } else {
      await click("#settings");
      await p.uncheck("#showTactics");
      assert.equal(await p.isVisible("#tacticsTab"), false);
      await p.check("#showTactics");
      await p.selectOption("#startup", "tactics");
      await p.selectOption("#tacticsStart", "stars");
      await click("#close");
      await click("#tacticsTab");
      await p.waitForSelector(".puzzle");
      await click("[data-act=favorite]");
      await p.waitForFunction(
        () =>
          document.querySelector("[data-folder=stars] small").textContent ===
          "1",
      );
      await p.selectOption("#side080", "b");
      await p.waitForSelector('[data-pid="5"]');
      await click("[data-folder=rook]");
      await p.waitForFunction(
        () => document.querySelectorAll(".puzzle").length === 8,
      );
      await p.fill("#find080", "006");
      await p.waitForFunction(
        () => document.querySelectorAll(".puzzle").length === 1,
      );
      assert.equal(await p.isVisible(".solution b"), false);
      await p.fill("#find080", "");
      await p.waitForFunction(
        () => document.querySelectorAll(".puzzle").length === 8,
      );
      for (const count of [1, 2, 3, 4, 5, 6, 7, 8]) {
        await p.locator("#cols080").evaluate((x, n) => {
          x.value = n;
          x.dispatchEvent(new Event("change"));
        }, count);
        assert.equal(
          await p
            .locator("#puzzles")
            .evaluate(
              (el) =>
                getComputedStyle(el).gridTemplateColumns.split(" ").length,
            ),
          count,
        );
      }
      await click("[data-act=left]");
      await click("[data-act=right]");
      await click("[data-act=config]");
      await p.selectOption("#skin080", "navy");
      await p.uncheck("#opt-topic");
      await click("#actions button:last-child");
      await p.waitForSelector("[data-skin=navy]");
      assert.equal(await p.textContent(".puzzle .meta"), "");
      console.log("navigation, filters, field visibility and 1–8 columns OK");
    }
  } finally {
    await app.close();
  }
}
