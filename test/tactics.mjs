import { _electron as electron } from "playwright-core";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
const exe = path.resolve(
  process.env.CHESS_EXE || "release/静雅棋境-1.10.0/静雅棋境.exe",
);
const dir = fs.mkdtempSync(path.resolve(".build/tactics-"));
async function run(scale, again = false) {
  const app = await electron.launch({
    executablePath: exe,
    args: ["--force-device-scale-factor=" + scale],
    env: { ...process.env, JY_TEST_DIR: dir + "-" + scale },
  });
  try {
    const p = await app.firstWindow();
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.setDefaultTimeout(4500);
    await p.context().setOffline(true);
    await p.waitForSelector("#board .piece", { state: "attached" });
    const click = (s) => p.click(s);
    const snap = (name) =>
      p.screenshot({
        path: ".build/080-" + name + "-" + scale + ".png",
        scale: "css",
      });
    if (again) {
      await p.waitForSelector("#modal[open]");
      await click("#actions button:last-child");
      await p.waitForSelector(".puzzle");
      assert.equal(await p.getAttribute("html", "lang"), "en");
      assert.equal(await p.getAttribute("#tactics", "class"), "list");
      assert.equal(await p.textContent("[data-folder=stars] small"), "1");
      await click("#settings");
      await p.selectOption("#language", "zh-CN");
      assert.equal(await p.textContent("#tacticsTab"), "战术习题");
      return;
    }
    await app.evaluate(
      ({ BrowserWindow }, size) =>
        BrowserWindow.getAllWindows()[0].setSize(...size),
      scale === 1 ? [1280, 820] : [850, 560],
    );
    assert.equal(await p.getAttribute("html", "lang"), "zh-CN");
    await click("[data-sq=e2]");
    await click("[data-sq=e4]");
    const fen = await p.inputValue("#fen");
    await click("#tacticsTab");
    await p.waitForSelector(".puzzle");
    await snap("cards");
    assert.ok(
      await p.evaluate(() =>
        [...document.querySelectorAll(".puzzle")].every(
          (b) => b.clientHeight >= b.scrollHeight - 1,
        ),
      ),
    );
    assert.equal(await p.locator(".puzzle").count(), 24);
    await click('[data-pid="2"]');
    await click("[data-act=favorite]");
    await p.waitForFunction(
      () =>
        document.querySelector("[data-folder=stars] small").textContent === "1",
    );
    if (scale === 1) {
      await app.evaluate(({ dialog }, p) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [p],
        });
      }, dir);
      await click("[data-act=config]");
      await click("#moveDb080");
      await p.waitForFunction(() =>
        document
          .querySelector("#dbDir080")
          .textContent.endsWith("JingYaTactics"),
      );
      await click("#moveDb080");
      await p.waitForFunction(() =>
        document.querySelector("#moveDb080").textContent.includes("已存在"),
      );
      await p.selectOption("#skin080", "green");
      await click("#actions button:last-child");
      await p.waitForSelector("[data-skin=green]");
      await click("[data-act=next]");
      await p.waitForSelector('[data-pid="25"]');
      await click("[data-act=prev]");
      await p.waitForSelector('[data-pid="1"]');
    }
    await click("[data-folder=rook]");
    await p.waitForFunction(
      () => document.querySelectorAll(".puzzle").length === 16,
    );
    await p.dblclick('[data-pid="2"]');
    await p.waitForSelector("#solver");
    await click("#solver [data-do=close]");
    await click("[data-act=focus]");
    await p.waitForSelector(".present");
    await click("[data-act=answer]");
    assert.ok((await p.textContent(".solution b")).includes("#"));
    await p.keyboard.press("Escape");
    await click("[data-act=large]");
    await click("[data-act=list]");
    await click("#gamesTab");
    assert.equal(await p.inputValue("#fen"), fen);
    await click("#settings");
    await p.selectOption("#startup", "last");
    await p.selectOption("#language", "en");
    await snap("game");
    assert.ok(
      await p.evaluate(
        () =>
          document.querySelector("#settings svg").getBoundingClientRect()
            .width > 0,
      ),
    );
    if (scale === 1) {
      for (const [selector, expect] of [
        ["#library", "Local library"],
        ["#scan", "Check screenshot offline"],
        ["#settings", "Settings"],
      ]) {
        await click(selector);
        await p.waitForSelector("#modal[open]");
        assert.equal(await p.textContent("#title"), expect);
        await click("#close");
      }
    }

    await click("#tacticsTab");
    await snap("list");
    assert.equal(await p.textContent("#tacticsTab"), "Tactics");
    assert.equal(await p.textContent(".selected b"), "#002");
    assert.ok(
      await p.evaluate(() =>
        [".top080", "#preview080", "#shelf", "header"].every((s) => {
          let x = document.querySelector(s);
          return x.scrollWidth <= x.clientWidth + 1;
        }),
      ),
    );
    assert.deepEqual(errors, []);
    console.log("ok", scale);
  } catch (e) {
    let p = app.windows()[0];
    console.log(
      await p
        .locator("body")
        .innerText()
        .then((s) => s.slice(0, 420))
        .catch(() => ""),
    );
    throw e;
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    await app.close().catch(() => {});
  }
}
for (const s of process.env.QUICK ? [1] : [1, 1.25, 1.5, 1.75, 2]) {
  await run(s);
  if (s === 1) await run(s, true);
}
