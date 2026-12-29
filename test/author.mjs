import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const executablePath = path.resolve(
  process.env.CHESS_EXE || "release/静雅棋境-" + version + "/静雅棋境.exe",
);
const dir = fs.mkdtempSync(path.resolve(".build/author-"));
for (const again of [false, true]) {
  const app = await electron.launch({
    executablePath,
    env: { ...process.env, JY_TEST_DIR: dir },
  });
  try {
    const p = await app.firstWindow();
    p.on("pageerror", (e) => console.log(e.message));
    p.setDefaultTimeout(4000);
    const click = (s) => p.click(s),
      act = (s) => click('[data-do="' + s + '"]'),
      cmd = (s) => click('[data-act="' + s + '"]');
    await click("#tacticsTab");
    await p.waitForSelector(".puzzle");
    if (!again) {
      await cmd("create");
      await act("empty");
      assert.ok(await p.isDisabled("#savePuzzle"));
      await act("initial");
      await p.fill("[data-key=title]", "Test <b>title</b>");
      await p.fill("[data-key=zh]", "开局选择");
      await p.click("[data-square=e2]");
      await p.click("[data-square=e4]");
      await p.fill("#line081", "e5 Nf3");
      await act("line");
      await act("go:0");
      await p.fill("#line081", "c7c5 Nc3");
      await act("line");
      await act("more");
      await p.fill("[data-key=en]", "Question 2");
      await p.fill("#line081", "d4");
      await act("line");
      await p.screenshot({ path: ".build/author" + version + ".png" });
      await click("#savePuzzle");
      await p.waitForSelector('[data-pid="1000001"]');
    } else await click("[data-folder=mine]");
    await p.waitForSelector('[data-pid="1000001"]');
    assert.equal(await p.textContent(".stem"), "开局选择");
    await cmd("edit");
    assert.equal(await p.inputValue("[data-key=title]"), "Test <b>title</b>");
    await act("go:0,1,0");
    assert.ok(await p.isVisible("[data-key=note]"));
    assert.equal(await p.locator("[data-key=score],[data-key=points],[data-key=rating]").count(),0);
    await act("ask:1");
    assert.equal(await p.inputValue("[data-key=en]"), "Question 2");
    assert.match(await p.textContent("#tree081"), /d4/);
    await act("exit");
    console.log("Author OK", again);
  } finally {
    await app.close();
  }
}
