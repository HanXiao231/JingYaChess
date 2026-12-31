import { _electron as electron } from "playwright-core";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
const exe = path.resolve(
  process.env.CHESS_EXE || "release/静雅棋境-1.10.0/静雅棋境.exe",
);
process.env.JY_TEST_DIR = fs.mkdtempSync(path.resolve(".build/sf-"));
const app = await electron.launch({ executablePath: exe, timeout: 20000 });
const p = await app.firstWindow();
try {
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e);
  });
  const click = (s) => p.click(s);
  assert.equal(await p.isVisible("#enginePanel"), false);
  const metrics = async () =>
    await app.evaluate(({ app }) =>
      Math.round(
        app.getAppMetrics().reduce((s, p) => s + p.memory.privateBytes, 0) /
          1024,
      ),
    );
  console.log("app private MiB before:", await metrics());
  await click("[data-sq=e2]");
  await click("[data-sq=e4]");
  await p.waitForSelector("#openingName");
  await click("#engineTab");
  await p.waitForSelector("#pvLines .pv:nth-child(3)");
  await p.waitForTimeout(500);
  console.log("app private MiB live (excluding engine):", await metrics());
  await p.screenshot({ path: ".build/live.png", scale: "css" });
  assert.match(await p.innerText("#engineLabel"), /Stockfish/);
  assert.ok(await p.isVisible("#evaluation"));
  assert.ok(
    await p.evaluate(() =>
      document
        .querySelector("#engineArrows")
        .getContext("2d")
        .getImageData(0, 0, engineArrows.width, engineArrows.height)
        .data.some((x) => x),
    ),
  );
  await click("#pauseEngine");
  await click("#pvLines .pv button");
  await p.waitForSelector("#pvBoard svg");
  await click("#pvNext");
  await click("#actions .primary");
  assert.match(await p.inputValue("#fen"), / b .* 2$/);
  await click("#engineGear");
  await p.selectOption("#preset", { index: 0 });
  await p.fill("#cfg-multi", "2");
  await click("#actions .primary");
  await click("#pauseEngine");
  await click("#first");
  await click("#end");
  await click("#first");
  await p.waitForSelector("#pvLines .pv:nth-child(2)");
  assert.equal(await p.locator("#pvLines .pv").count(), 2);
  await click("#edit");
  assert.ok(await p.isDisabled("#engineTab"));
  assert.ok(!(await p.isVisible("#enginePanel")));
  await click("#cancelEdit");
  await click("#engineTab");
  await p.waitForSelector("#pvLines .pv");
  await p.keyboard.press("F11");
  await p.waitForSelector("#enginePanel", { state: "hidden" });
  assert.deepEqual(errors, []);
  console.log("engine UI OK");
} catch (e) {
  console.log((await p.innerText("body")).slice(-600));
  throw e;
} finally {
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  await app.close().catch(() => {});
}
