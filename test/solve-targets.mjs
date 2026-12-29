import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { makeRecord, question, insertLine } from "../src/puzzle-core.mjs";
const dir = fs.mkdtempSync(path.resolve(".build/targets-"));
const app = await electron.launch({
  executablePath:
    process.env.CHESS_EXE ||
    path.resolve("release/静雅棋境-0.9.0-教师预览/静雅棋境.exe"),
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow(),
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(4500);
  const sq = (k) => p.locator('#solveBoard [data-square="' + k + '"]');
  const targets = () =>
    p
      .locator("#solveBoard .target")
      .evaluateAll((els) => els.map((el) => el.dataset.square).sort());
  const close = () => p.click("#solver [data-do=close]");
  const card = (i) => p.dblclick('[data-pid="' + i + '"]');
  const data = [
    ["r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", "O-O"],
    ["4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2", "exd6"],
    ["4r1k1/8/8/8/8/8/4R3/4K3 w - - 0 1", "Rxe8+"],
  ];
  for (const [fen, line] of data) {
    const q = question();
    insertLine(fen, q.root, [], line);
    await p.evaluate(
      (item) => desk.tactics({ op: "save", item }),
      makeRecord({ fen, title: line, questions: [q] }),
    );
  }
  await p.click("#tacticsTab");
  await card(1);
  await sq("e1").click();
  assert.deepEqual(await targets(), []);
  const r = await sq("d3").boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await p.mouse.down();
  const hints = await targets();
  assert(hints.includes("d4") && hints.includes("e2") && !hints.includes("f3"));
  await p.mouse.move(r.x + 12, r.y + 2);
  assert.deepEqual(await targets(), hints);
  await p.mouse.move(5, 60);
  await p.mouse.up();
  assert.deepEqual(await targets(), []);
  await sq("d3").click();
  await sq("f3").click();
  assert.equal(
    await sq("f3").evaluate((el) => el.classList.contains("sel")),
    true,
  );
  await sq("f3").click();
  assert.deepEqual(await targets(), []);
  await sq("d3").click();
  await p.click("#solver [data-do=flip]");
  assert.deepEqual(await targets(), hints);
  await sq("e2").click();
  assert.deepEqual(await targets(), []);
  assert.equal(await p.locator("#solveBoard .last").count(), 2);
  assert.equal(await p.locator("#solveBoard .check").count(), 1);
  await close();
  await p.click("[data-folder=mine]");
  await card(1000001);
  await sq("e1").click();
  const ks = await targets();
  assert(ks.includes("c1") && ks.includes("g1") && !ks.includes("h1"));
  await sq("g1").click();
  assert.equal(await sq("g1").locator("svg").count(), 1);
  assert.equal(
    await sq("g1").evaluate((el) => el.classList.contains("last")),
    true,
  );
  await close();
  await card(1000002);
  await sq("e5").click();
  assert.deepEqual(await targets(), ["d6", "e6"]);
  assert.equal(
    await sq("d6").evaluate((el) => el.classList.contains("ep")),
    true,
  );
  await sq("d6").click();
  assert.equal(await sq("d5").locator("svg").count(), 0);
  await close();
  await card(1000003);
  await sq("e2").click();
  assert.deepEqual(await targets(), ["e3", "e4", "e5", "e6", "e7", "e8"]);
  assert.equal(
    await sq("e8").evaluate(
      (el) => getComputedStyle(el, "::after").borderStyle,
    ),
    "solid",
  );
  await close();
  await p.click("[data-folder=lichess]");
  await card(75);
  await sq("e2").click();
  await p.locator("#solveBoard").screenshot({ path: ".build/targets090.png" });
  await close();
  await p.evaluate(() =>
    localStorage.setItem("board", JSON.stringify({ hints: false })),
  );
  await p.reload();
  await p.click("#tacticsTab");
  await p.click("[data-folder=all]");
  await card(1);
  await sq("d3").click();
  assert.deepEqual(await targets(), []);
  await sq("e2").click();
  assert.match(await p.textContent("#result082"), /完成/);
  assert.deepEqual(errors, []);
  console.log(
    "Selection, drag, switching, flip, check, castling, en passant, pins, captures and disabled hints passed",
  );
} finally {
  await app.close();
}
