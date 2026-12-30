import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { INITIAL_FEN } from "../src/game.mjs";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const dir = fs.mkdtempSync(path.resolve(".build/forge-"));
const app = await electron.launch({
  executablePath: path.resolve("release/静雅棋境-" + version + "/静雅棋境.exe"),
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow(),
    errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.setDefaultTimeout(16000);
  await p.context().setOffline(true);
  const pair = await p.evaluate(
    (position) =>
      desk.puzzleAnalysis({
        position,
        restrict: ["e2e4", "a2a3"],
        depth: 8,
        ms: 1500,
      }),
    INITIAL_FEN,
  );
  console.log(pair.map((r) => [r.depth, r.pv[0]]));
  assert.deepEqual(pair.map((x) => x.pv[0]).sort(), ["a2a3", "e2e4"]);
  const act = (k) => p.click('#forge [data-do="' + k + '"]');
  await p.evaluate(() =>
    desk.tactics({
      op: "workspace",
      body: {
        active: 0,
        sets: [{ name: "Class", ids: [1, 65, 70], locks: [] }],
        presets: [],
      },
    }),
  );
  await p.click("#tacticsTab");
  await p.click('[data-pid="1"]');
  await p.click('[data-act="forge"]');
  await p.click("#smart140 summary");
  await p.selectOption("#depth140", "8");
  await p.selectOption("#multi140", "2");
  await p.fill("#tol140", "0.17");
  await act("smartDraft");
  await p.waitForSelector("#estimate140");
  assert.match(await p.textContent(".answer9"), /Qe2#/);
  await p.fill("#difficulty9", "9");
  await act("audit140");
  await p.waitForFunction(() =>
    document.querySelector("#engine9").textContent.includes("符合"),
  );
  assert.equal(await p.inputValue("#difficulty9"), "9");
  await act("apply140");
  assert.notEqual(await p.inputValue("#difficulty9"), "9");
  await act("exit");
  await p.click('[data-act="forge"]');
  assert.equal(await p.inputValue("#tol140"), "0.17");
  assert.equal(
    await p.evaluate(
      async () => (await desk.tactics({ category: "mine" })).total,
    ),
    0,
  );
  await p.click("#smart140 summary");
  await p.selectOption("#from140", "basket");
  await p.fill("#amount9", "3");
  await act("smartDraft");
  await p.waitForFunction(
    () => document.querySelectorAll(".queue9 button").length === 3,
  );
  await p.waitForSelector('#forge [data-do="stop"]', { state: "hidden" });
  assert.equal(
    await p.evaluate(
      async () => (await desk.tactics({ category: "mine" })).total,
    ),
    0,
  );
  await act("exit");
  await p.click("[data-folder=lichess]");
  await p.click('[data-pid="65"]');
  await p.click('[data-act="solve"]');
  await p.selectOption("#reply082", "strong");
  await p.fill("#san082", "Rxe7");
  await p.click('#solver [data-do="play"]');
  await p.waitForFunction(() =>
    /请继续|手动选择防守/.test(
      document.querySelector("#result082").textContent,
    ),
  );
  console.log(await p.textContent("#result082"));
  assert.deepEqual(errors, []);
  console.log(
    "Offline Stockfish pair, engine draft, review, manual override and draft isolation passed",
  );
} finally {
  await app.close();
}
