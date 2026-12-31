import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const executablePath = path.resolve(
  "release/静雅棋境-" + version + "/静雅棋境.exe",
);
const dir = fs.mkdtempSync(path.resolve(".build/curate-"));
const file = path.join(dir, "plan.json");
for (const restart of [false, true]) {
  const app = await electron.launch({
    executablePath,
    env: { ...process.env, JY_TEST_DIR: dir },
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(6000);
    p.on("dialog", (d) => d.accept());
    p.on("pageerror", (e) => console.error(e));
    await p.context().setOffline(true);
    await p.click("#tacticsTab");
    await p.waitForSelector(".puzzle");
    await p.click("[data-folder=all]");
    await p.click("[data-act=filters]");
    const act = (k) => p.click('#curate [data-do="' + k + '"]');
    const count = (n) =>
      p.waitForFunction(
        (n) => document.querySelectorAll("#order083 .bar081").length === n,
        n,
      );
    if (restart) {
      await act("load:0");
      assert.equal(await p.inputValue("#n_pin"), "4");
      await p.selectOption("#directory", "A");
      await p.waitForFunction(() =>
        document.querySelector("#count091").textContent.startsWith("20 "),
      );
      await count(20);
      continue;
    }
    await p.fill("#drawCount", "20");
    await p.fill("#white", "10");
    await p.fill("#group", "ClassPrivate");
    await p.fill("#days", "30");
    await p.click("#tools083 details:has(#n_mateIn1) summary");
    for (const [k, v] of Object.entries({
      mateIn1: 4,
      mateIn2: 6,
      fork: 4,
      pin: 4,
      hangingPiece: 2,
    }))
      await p.fill("#n_" + k, String(v));
    await p.fill("#preset083", "Test");
    await act("preset");
    await act("draw");
    await count(20);
    const read = () =>
      p.locator('#order083 [data-do^="jump:"]').allTextContents();
    const before = await read();
    await act("lock:0");
    await act("draw");
    await p.waitForFunction(
      (id) =>
        document.querySelectorAll('#order083 [data-do^="jump:"]')[1]
          .textContent !== id,
      before[1],
    );
    assert.deepEqual(
      (await read()).filter((x) => before.includes(x)),
      [before[0]],
    );
    await act("replace:1");
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ filePath: file, canceled: false });
    }, file);
    await act("sharePlan:0");
    await p.waitForFunction(() =>
      document.querySelector("#curate .notice").textContent.includes("已导出"),
    );
    assert.ok(!fs.readFileSync(file, "utf8").includes("ClassPrivate"));
    await p.setInputFiles("#import110", file);
    await p.waitForSelector('[data-do="load:1"]');
    await act("sets");
    await p.click("#tools083 details:has(#path110) summary");
    await p.fill("#path110", "A/B/C");
    await act("fileCopy");
    await p.waitForFunction(
      () => document.querySelector("#from110").options.length === 4,
    );
  } finally {
    await app.close();
  }
}
console.log(
  "Offline plan, replacement, sharing, directories and restart passed",
);
