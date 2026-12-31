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
const link = (a) => p.click("[data-link=" + a + "]"),
  act = (a) => p.click("#lecture [data-do=" + a + "]");
const saved = async () => {
  await click("bookSave");
  await p.waitForTimeout(420);
  return JSON.parse(fs.readFileSync(path.join(dir, "lesson.jyq"), "utf8")).book
    .chapters[0];
};
try {
  await start();
  await mock("lesson.jyq");
  let accept = true;
  p.on("dialog", (d) => {
    console.log(d.message());
    return accept ? d.accept() : d.dismiss();
  });
  for (const k of ["e2", "e4", "e7", "e5"])
    await p.click("[data-sq=" + k + "]");
  await key("ArrowLeft");
  const original = await p.inputValue("#fen");
  await click("lessonLink");
  await link("create");
  await link("draft");
  await click("savePuzzle");
  await link("confirm");
  await click("lessonLink");
  await link("start");
  await p.selectOption("#lecture [data-opt=mode]", "free");
  for (const k of ["c7", "c5"])
    await p.click("#lecture [data-square=" + k + "]");
  accept = false;
  await act("write");
  accept = true;
  await act("write");
  await p.click('[data-do="tool:pen"]');
  const rect = await p.locator(".surface7").boundingBox();
  await p.mouse.move(rect.x + 40, rect.y + 40);
  await p.mouse.down();
  await p.mouse.move(rect.x + 120, rect.y + 140, { steps: 6 });
  await p.mouse.up();
  await act("attach");
  await act("compare");
  await act("attach");
  await act("back");
  await act("analysis");
  await p.waitForSelector("#lecture", { state: "detached" });
  assert.equal(await p.inputValue("#fen"), original);
  const c = await saved();
  assert.match(c.pgn, /c5/);
  assert.equal(c.html.match(/data:image\/png/g).length, 2);
  assert.equal(c.exercises.length, 1);
  await click("tacticsTab");
  for (const i of [0, 1]) {
    await p.locator("[data-pid]").nth(i).click();
    await p.click("[data-act=put]");
    await p.waitForFunction(
      (n) => document.querySelector("[data-act=sets]").textContent.endsWith(n),
      String(i + 1),
    );
  }
  await p.click("[data-act=linkLesson]");
  await p.selectOption("#selection", "basket");
  await link("confirm");
  await p.click("[data-act=linkLesson]");
  await p.selectOption("#selection", "basket");
  await p.waitForSelector("#summary:has-text('跳过 2')");
  await link("cancel");
  await p.click("[data-act=linkLesson]");
  await p.selectOption("#targetChapter", "-1");
  await p.fill("#chapterName", "Second");
  await link("confirm");
  await click("gamesTab");
  await p.waitForSelector("#chapters:has-text('1 / 2')");
  await click("lessonLink");
  await link("start");
  await act("next");
  await key("Escape");
  await p.waitForSelector("#lecture", { state: "detached" });
  const b = await saved();
  assert.equal(b.exercises.length, 3);
  assert.equal(b.exerciseIndex, 1);
  await stop();
  await app.close().catch(() => {});
  await start();
  await button("恢复");
  await click("lessonLink");
  assert.equal(
    await p
      .locator("#chapterExercises select")
      .evaluate((x) => x.selectedIndex),
    1,
  );
  await link("start");
  assert.equal(await p.locator(".key7").count(), 0);
  await act("close");
  assert.equal(await p.inputValue("#fen"), original);
  await stop();
  await app.close().catch(() => {});
  process.env.JY_TEST_DIR = fs.mkdtempSync(
    path.resolve(".build/lesson-other-"),
  );
  await start();
  await p.context().setOffline(true);
  await mock("lesson.jyq");
  await click("open");
  await p.waitForSelector("#chapters:has-text('1 / 2')");
  await click("notes");
  await p.waitForFunction(
    () =>
      document.querySelectorAll("#rich img").length === 2 &&
      [...document.querySelectorAll("#rich img")].every(
        (x) => x.naturalWidth > 0,
      ),
  );
  assert.deepEqual(
    await p
      .locator("#rich img")
      .evaluateAll((images) => images.map((x) => x.naturalWidth)),
    [512, 1024],
  );
  await key("Escape");
  await click("lessonLink");
  await p.selectOption("#chapterExercises select", { index: 0 });
  await link("start");
  await act("answer");
  assert.match(await p.textContent(".key7"), /e5/);
  await act("close");
  assert.deepEqual(errors, []);
  console.log("Lesson round trip passed");
} finally {
  await stop();
  await app.close().catch(() => {});
}
