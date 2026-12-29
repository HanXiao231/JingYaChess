import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const executablePath = path.resolve(
  process.env.CHESS_EXE || "release/静雅棋境-" + version + "/静雅棋境.exe",
);
const dir = fs.mkdtempSync(path.resolve(".build/solve-"));
const app = await electron.launch({
  executablePath,
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow();
  p.on("pageerror", (e) => console.log(e.message));
  p.setDefaultTimeout(6000);
  const click = (s) => p.click(s),
    act = (s) => click('[data-do="' + s + '"]'),
    cmd = (s) => click('[data-act="' + s + '"]');
  await click("#tacticsTab");
  await p.waitForSelector('[data-pid="1"]');
  await click('[data-pid="1"]');
  await cmd("solve");
  assert.equal(await p.textContent("#hints082"), "");
  await click("[data-square=d3]");
  await click("[data-square=d4]");
  assert.match(await p.textContent("#result082"), /未通过/);
  await act("retry");
  await p.selectOption("#submit082", "try");
  await click("[data-square=d3]");
  await click("[data-square=e2]");
  assert.match(await p.textContent("#result082"), /试走/);
  await act("submit");
  assert.match(await p.textContent("#result082"), /完成/);
  await act("reset");
  await p.selectOption("#mode082", "engine");
  await click("#solver summary");
  await act("verify");
  await p.waitForFunction(() =>
    document.querySelector("#engine082").textContent.includes("Qe2"),
  );
  await p.fill("#san082", "Qe2");
  await act("play");
  await p.waitForFunction(() =>
    document.querySelector("#result082").textContent.includes("完成"),
  );
  await act("close");
  console.log(
    "Manual submission, retry, legal board moves and Stockfish review passed",
  );
} finally {
  await app.close();
}
