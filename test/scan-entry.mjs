import { _electron } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const dir = fs.mkdtempSync(path.resolve(".build/entry-"));
const app = await _electron.launch({
  executablePath: path.resolve("release/静雅棋境-" + version + "/静雅棋境.exe"),
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow();
  p.setDefaultTimeout(7500);
  p.on("dialog", (d) => d.accept());
  p.on("pageerror", (e) => console.log(e.message));
  await p.waitForSelector("#board .piece");
  await p.locator("#board").screenshot({ path: dir + "/board.png" });
  await p.click("#tacticsTab");
  const act = (k) => p.click('[data-do="' + k + '"]');
  async function scan(id) {
    await act(id);
    await p.setInputFiles("#scanFile", dir + "/board.png");
    await p.waitForSelector("#scanGrid .piece, #scanGrid > *");
    await p.selectOption("#scanTurn", "b");
    await p.check("#scanChecked");
    await p.click("#scanApply");
  }
  await p.waitForSelector("[data-pick]");
  const pick = (i) => p.locator("[data-pick]").nth(i).check();
  const cmd = (k) => p.click("[data-act=" + k + "]");
  await p.waitForSelector("[data-act=create]+hr");
  assert.ok(await p.isVisible("[data-act=sets]+[data-folder=basket]"));
  assert.ok(await p.isVisible("[data-act=share]+[data-act=linkLesson]"));
  await pick(1);
  await pick(0);
  const first = await p
    .locator("[data-pick]")
    .first()
    .getAttribute("data-pick");
  await cmd("next");
  await p.waitForFunction(
    (id) => document.querySelector("[data-pick]")?.dataset.pick !== id,
    first,
  );
  await p.check("#pickPage");
  assert.match(await p.innerText("[data-act=addPicked]"), /26$/);
  await cmd("addPicked");
  await p.waitForSelector('[data-act=sets]:has-text("26")');
  await pick(0);
  await cmd("addPicked");
  await p.waitForSelector("[data-act=addPicked]:disabled");
  assert.match(await p.innerText("[data-act=sets]"), /26$/);
  await p.click("[data-act=create]");
  await scan("scanPosition");
  await p.waitForFunction(() =>
    document.querySelector("#startFen").value.includes(" b "),
  );
  await act("exit");
  await p.click("[data-act=forge]");
  await act("tab:similar");
  await scan("scanLookup");
  await p.waitForFunction(() =>
    document.querySelector("#fen9").value.includes(" b "),
  );
  assert.ok(await p.isVisible("#searchBoard9 svg"));
  console.log("Author and lookup passed");
} finally {
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  await app.close().catch(() => {});
}
