import { _electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const dir = fs.mkdtempSync(path.resolve(".build/practice-"));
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
  p.on("pageerror", (err) => {
    errors.push(err.message);
    console.log(err.message);
  });
  p.setDefaultTimeout(4800);
  await p.context().setOffline(true);
  const act = (k) => p.click('#practice [data-do="' + k + '"]'),
    open = () => p.click("[data-act=practice]"),
    mode = (k) => act("mode:" + k),
    lec = (k) => p.click('#lecture [data-do="' + k + '"]');
  const snap = (name) =>
    p.screenshot({ path: ".build/lecture-" + name + ".png", scale: "css" });
  await p.click("#tacticsTab");
  await p.click("[data-act=lecture]");
  await p.waitForSelector("#lecture .exit7");
  await snap("exit");
  const box = await p.locator("#lecture .exit7").boundingBox();
  assert.ok(box.x < 60 && box.width > 60);
  await lec("right");
  await p.keyboard.press("Escape");
  await p.waitForSelector("#exitLesson");
  await p.keyboard.press("Escape");
  await p.waitForSelector("#exitLesson", { state: "detached" });
  assert.ok(await p.isVisible("#lecture"));
  await lec("grid");
  await lec("compare");
  await p.keyboard.press("F11");
  await p.waitForTimeout(430);
  assert.ok(
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].isFullScreen(),
    ),
  );
  await lec("close");
  await lec("leave");
  await p.waitForSelector("#lecture", { state: "detached" });
  await p.waitForTimeout(440);
  assert.equal(
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].isFullScreen(),
    ),
    false,
  );
  await open();
  assert.equal(await p.locator(".modes8 button").count(), 9);
  await p.click(".menu8 summary");
  await p.uncheck("#show8rush");
  assert.equal(await p.locator(".modes8 button").count(), 8);
  await act("restore");
  await mode("custom");
  await p.check("#sound8");
  await p.uncheck("#motion8");
  await p.selectOption("#source8", "page");
  await p.fill("#limit8", "2");
  await act("start");
  await act("skip");
  assert.equal(await p.locator(".pop8").count(), 0);
  await act("stop");
  await act("menu");
  await mode("custom");
  await p.uncheck("#sound8");
  await p.check("#motion8");
  await act("start");
  await act("stop");
  await act("menu");
  await mode("rush");
  await snap("rush");
  assert.equal(await p.inputValue("#seconds8"), "180");
  assert.equal(await p.inputValue("#errors8"), "3");
  await p.selectOption("#source8", "page");
  await p.uncheck("#inc8");
  await act("start");
  await snap("play");
  const square = (k) => p.locator("#practice [data-square=" + k + "]");
  await square("d3").dragTo(square("e2"));
  await p.waitForSelector(".yes8");
  for (let i = 0; i < 3; i++) await act("skip");
  await p.waitForSelector(".summary8");
  assert.deepEqual(await p.locator(".stats8 strong").allTextContents(), [
    "1",
    "3",
    "1",
  ]);
  await act("add");
  await p.waitForFunction(() =>
    document.querySelector(".warning8").textContent.includes("3"),
  );
  await act("add");
  await p.waitForFunction(() =>
    document.querySelector(".warning8").textContent.includes("0"),
  );
  await act("retry");
  await act("stop");
  await act("menu");
  await mode("timed");
  await p.fill("#seconds8", "1");
  await act("start");
  await p.waitForSelector(".summary8");
  assert.match(await p.innerText(".summary8"), /时间到/);
  await act("menu");
  for (const k of ["theme", "level", "streak", "custom", "free"]) {
    await mode(k);
    await act("start");
    await p.waitForSelector("#practice .diagram");
    if (k === "free") {
      await p.fill("#san8", "Qe2#");
      await act("submit");
      await p.waitForSelector(".yes8");
    }
    await act("stop");
    await act("menu");
  }
  for (const k of [
    "single",
    "multiple",
    "judge",
    "from",
    "to",
    "line",
    "arrow",
    "pen",
    "oral",
  ]) {
    await mode("custom");
    await p.selectOption("#form8", k);
    await act("start");
    await p.waitForSelector("#practice .diagram");
    if (["single", "multiple"].includes(k)) {
      await p.locator(".formAnswer8 label").filter({ hasText: "Qe2" }).click();
      await act("checkForm");
    }
    if (k === "judge")
      await act(
        (await p.innerText(".formAnswer8")).includes("Qe2")
          ? "judge:yes"
          : "judge:no",
      );
    if (k === "from" || k === "to")
      await square(k === "from" ? "d3" : "e2").click();
    if (k === "line") {
      await p.fill("#line8", "1. Qe2#");
      await act("checkForm");
    }
    if (k === "pen" || k === "arrow") {
      await square("d3").dragTo(square("e2"));
      if (k === "arrow") await act("checkForm");
    }
    if (k === "pen" || k === "oral") {
      await act("judgeKey");
      await act("accept");
    }
    await p.waitForSelector(".yes8");
    await act("stop");
    await act("menu");
  }
  await act("exit");
  for (const k of ["talk", "quiz"]) {
    await open();
    await mode(k);
    await act("start");
    await p.waitForSelector("#lecture");
    assert.equal(await p.inputValue("[data-opt=mode]"), k);
    await p.keyboard.press("Space");
    assert.equal(await p.locator("#lecture #progress8").count(), 0);
    await lec("close");
  }
  await open();
  await mode("free");
  await p.uncheck("#log8");
  await act("start");
  await act("skip");
  await act("stop");
  assert.equal(await p.locator(".summary8 details").count(), 0);
  await act("exit");
  assert.doesNotMatch(
    await p.evaluate(() => localStorage.jyPractice093),
    /history|longest|missed|correct|Qe2/,
  );
  await p.click("#gamesTab");
  await p.click("#settings");
  await p.selectOption("#language", "en");
  await p.click("#tacticsTab");
  await open();
  await mode("rush");
  assert.match(await p.innerText(".config8"), /Puzzle rush/);
  await act("exit");
  assert.deepEqual(errors, []);
  console.log(
    "Class exit, all modes, timing, wrong basket, no history, language passed",
  );
} finally {
  await app.close();
}
