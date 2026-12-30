import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
const dir = fs.mkdtempSync(path.resolve(".build/lecture-"));
const version = JSON.parse(fs.readFileSync("package.json")).version;
const app = await electron.launch({
  executablePath: path.resolve(
    process.env.CHESS_EXE || "release/静雅棋境-" + version + "/静雅棋境.exe",
  ),
  args: ["--force-device-scale-factor=" + (process.env.JY_SCALE || 1)],
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow(),
    errors = [];
  p.setDefaultTimeout(4500);
  p.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  p.on("dialog", (d) => {
    console.log(d.message());
    d.accept();
  });
  const act = (a) => p.click('#lecture [data-do="' + a + '"]'),
    opt = (k, v) => p.selectOption("#lecture [data-opt=" + k + "]", v);
  const sq = (n, k) =>
    p.locator('[data-panel="' + n + '"] [data-square=' + k + "]");
  const screen = async (name) =>
    p.screenshot({ path: ".build/lecture-" + name + ".png" });
  await p.context().setOffline(true);
  await app.evaluate(({ dialog }, dir) => {
    dialog.showSaveDialog = async () => ({ filePath: dir + "/marks.svg" });
  }, dir);
  await p.click("#tacticsTab");
  await p.click("[data-act=lecture]");
  await p.waitForSelector("#lecture .diagram");
  await screen("single");
  assert.ok(
    await p.evaluate(() => {
      const box = document.querySelector(".surface7").getBoundingClientRect();
      return (
        box.width > 180 &&
        box.bottom <= innerHeight &&
        Math.abs(box.width - box.height) < 1
      );
    }),
  );
  assert.equal(await p.inputValue("[data-opt=mode]"), "quiz");
  assert.equal(await p.locator(".key7").count(), 0);
  await sq(0, "d3").click();
  assert.ok(await p.locator(".legal7").count());
  await sq(0, "e2").click();
  assert.equal(await p.textContent(".state7"), "正确");
  await act("teacher");
  await act("line");
  assert.match(await p.textContent("#author"), /Qe2/);
  await p.click("#author [data-do=exit]");
  await act("answer");
  assert.match(await p.textContent(".key7"), /Qe2/);
  await act("next");
  assert.equal(await p.locator(".key7").count(), 0);
  await act("prev");
  await act("restore");
  const rail = await p.locator(".resize7").boundingBox();
  await p.mouse.move(rail.x + 2, rail.y + 20);
  await p.mouse.down();
  await p.mouse.move(rail.x - 40, rail.y + 20);
  await p.mouse.up();
  const width = (await p.locator(".rail7").boundingBox()).width;
  assert.ok(width > 0);
  await act("compare");
  await act("diff");
  assert.equal(await p.locator(".diff7").count(), 4);
  await screen("compare");
  await act("sync");
  await act("home");
  await act("right");
  assert.equal(await p.locator(".last7").count(), 4);
  await act("swap");
  await act("back");
  assert.equal((await p.locator(".rail7").boundingBox()).width, width);
  await act("reset");
  await opt("overlay", "links");
  await sq(0, "d3").click();
  await opt("overlay", "count");
  assert.ok(await p.locator("[data-heat]").count());
  await opt("overlay", "off");
  await opt("mode", "setup");
  await sq(0, "d3").click();
  assert.equal(await sq(0, "d3").locator("svg").count(), 0);
  await opt("mode", "quiz");
  assert.equal(await sq(0, "d3").locator("svg").count(), 1);
  await sq(0, "d3").dragTo(sq(0, "e2"));
  assert.equal(await p.textContent(".state7"), "正确");
  await act("reset");
  await act("grid");
  assert.equal(await p.locator(".frame7").count(), 4);
  await act("tool:pen");
  await sq(1, "a1").dragTo(sq(1, "c3"));
  assert.equal(await p.locator(".ink polyline").count(), 1);
  await act("flip");
  await act("undo");
  assert.equal(await p.locator(".ink polyline").count(), 0);
  await act("redo");
  await screen("grid");
  await act("save");
  await p.waitForTimeout(300);
  assert.match(fs.readFileSync(dir + "/marks.svg", "utf8"), /<polyline/);
  await act("zoom:1");
  await p.keyboard.press("Escape");
  assert.equal(await p.locator(".ink polyline").count(), 1);
  await opt("count", "9");
  assert.equal(await p.locator(".frame7").count(), 9);
  await act("all");
  assert.equal(await p.locator(".last7").count(), 18);
  await act("safe");
  assert.equal(await p.locator(".last7").count(), 0);
  await act("back");
  await act("paper");
  await p.selectOption("[data-opt=source]", "mirror");
  await p.waitForSelector(".preview7 .diagram");
  await p.selectOption("[data-opt=source]", "similar");
  await p.waitForSelector('#home7 [data-do="swap:0"]');
  const ids = await p.locator(".preview7>div").allTextContents();
  assert.ok(ids.every((s) => Number(s.match(/#(\d+)/)[1]) > 24));
  await p.click('#home7 [data-do="swap:0"]');
  await p.waitForFunction(
    (old) => document.querySelector(".preview7>div").textContent !== old,
    ids[0],
  );
  await p.click("#home7 [data-do=open]");
  await p.waitForSelector("#sheet090 .jyPaper");
  await p.click("[data-sheet=exit]");
  await act("close");
  await act("stay");
  assert.ok(await p.isVisible("#lecture"));
  await act("close");
  await act("leave");
  await p.waitForSelector("#lecture", { state: "detached" });
  await p.click("[data-act=sheet]");
  await p.click("[data-sheet=lecture]");
  await p.waitForSelector("#lecture .frame7");
  await act("close");
  await p.click("[data-sheet=exit]");
  await p.click("#gamesTab");
  await p.click("#settings");
  await p.selectOption("#language", "en");
  await p.click("#tacticsTab");
  await p.click("[data-act=lecture]");
  assert.equal(await p.textContent(".top7 strong"), "Classroom");
  await p.click(".rail7 details:last-of-type summary");
  await opt("default", "talk");
  await act("close");
  await p.click("[data-act=lecture]");
  assert.equal(await p.inputValue("[data-opt=mode]"), "talk");
  await act("white");
  await p.waitForSelector(".blank7");
  await act("white");
  await act("close");
  assert.deepEqual(errors, []);
  console.log("Lecture passed");
} finally {
  await app.close();
}
