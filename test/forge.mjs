import { _electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const dir = fs.mkdtempSync(path.resolve(".build/forge-"));
const app = await _electron.launch({
  executablePath: path.resolve(
    process.env.CHESS_EXE || "release/静雅棋境-" + version + "/静雅棋境.exe",
  ),
  args: ["--force-device-scale-factor=" + (process.env.JY_SCALE || 1)],
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow(),
    errors = [];
  p.setDefaultTimeout(6500);
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await p.context().setOffline(true);
  const cmd = (k) => p.click('[data-act="' + k + '"]'),
    act = (k) => p.click('#forge [data-do="' + k + '"]'),
    snap = (k) =>
      p.screenshot({ path: ".build/lecture-" + k + ".png", scale: "css" });
  const count = () =>
    p.evaluate(async () => (await desk.tactics({ category: "mine" })).total);
  const idle = async () => {
    await p.waitForSelector("#forge [data-do=stop]", {
      state: "hidden",
      timeout: 25000,
    });
    console.log(await p.textContent("#report9"));
  };
  await p.click("#tacticsTab");
  await cmd("put");
  await p.waitForFunction(() =>
    document.querySelector("[data-act=sets]").textContent.endsWith("1"),
  );
  await cmd("forge");
  await p.selectOption("#kind9", "mateIn2");
  await p.fill("#amount9", "2");
  await act("generate");
  await idle();
  assert.equal(await p.locator(".queue9 button").count(), 2);
  await snap("workshop");
  await act("forward");
  await act("end");
  assert.match(await p.innerText("#trace9"), /#/);
  await act("home");
  await p.fill("#notes9", "Draft ABC");
  await act("exit");
  assert.equal(await count(), 0);
  await cmd("forge");
  assert.equal(await p.inputValue("#notes9"), "Draft ABC");
  assert.ok(await p.isDisabled("[data-do=approve]"));
  await p.check("#confirm9");
  await act("approve");
  await idle();
  assert.equal(await count(), 1);
  await act("tab:similar");
  await act("draft");
  await act("search");
  await idle();
  assert.match(await p.innerText("#hits9"), /#1000001/);
  await act("file");
  await act("tab:pgn");
  await p.fill(
    "#pgn9",
    '[SetUp "1"]\n[FEN "8/8/8/8/8/3Q1K2/8/4k3 w - - 0 1"]\n\n1. Qd2+ *',
  );
  await p.selectOption("#type9", "mate");
  await act("mine");
  await idle();
  await snap("mine");
  assert.match(await p.innerText("#review9"), /Qd2/);
  assert.match(await p.innerText(".answer9"), /Qe2#/);
  await act("wrong");
  assert.match(await p.innerText("#trace9"), /Qd2/);
  await act("engine");
  await idle();
  assert.match(await p.textContent("#engine9"), /Qe2#/);
  assert.equal(await count(), 1);
  await act("tab:courses");
  await p.fill("#new9", "Test");
  await act("newCourse");
  for (const name of ["One", "Two"]) {
    await p.fill("#new9", name);
    await act("newUnit");
  }
  await act("up");
  await act("assign:0");
  await act("assign:1");
  await act("assign:2");
  await snap("curriculum");
  const file = path.join(dir, "test.txt");
  await app.evaluate(({ dialog }, file) => {
    dialog.showSaveDialog = async () => ({ filePath: file });
  }, file);
  await act("export");
  await p.waitForTimeout(400);
  const data = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  assert.equal(data.courses[0].units[0].name, "Two");
  assert.deepEqual(data.courses[0].units[0].sets, [[1], [1], [1]]);
  await p.setInputFiles("#courseFile9", file);
  await p.waitForFunction(
    () => document.querySelector("#course9").options.length === 4,
  );
  await act("teach:0");
  await p.waitForSelector("#lecture .diagram");
  await p.click("#lecture [data-do=close]");
  await act("paper:2");
  await p.waitForSelector("#sheet090 .jyPaper");
  await p.click("[data-sheet=exit]");
  await act("exit");
  await p.click("#gamesTab");
  await p.click("#settings");
  await p.selectOption("#language", "en");
  await p.click("#tacticsTab");
  await cmd("forge");
  assert.equal(await p.textContent("#forge .head8 strong"), "Puzzle workshop");
  await act("exit");
  assert.deepEqual(errors, []);
  console.log("Workshop passed");
} finally {
  await app.close();
}
