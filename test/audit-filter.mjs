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
  await p.check("#confirm9");
  await act("approve");
  await p.waitForFunction(
    async () => (await desk.tactics({ category: "mine" })).total === 1,
  );
  const data = await p.evaluate(
    async () =>
      await desk.tactics({ category: "mine", filter: { auditState: "pass" } }),
  );
  assert.equal(data.total, 1);
  console.log("Engine review confirmed in personal library");
} finally {
  await app.close();
}
