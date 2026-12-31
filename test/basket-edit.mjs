import { _electron } from "playwright-core";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
const dir = fs.mkdtempSync(path.resolve(".build/basket171-"));
const app = await _electron.launch({
  executablePath: path.resolve("release/静雅棋境-2.0.0/静雅棋境.exe"),
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow();
  p.setDefaultTimeout(8500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  let cancel = false;
  p.on("dialog", (d) => (cancel ? d.dismiss() : d.accept()));
  await p.click("#tacticsTab");
  await p.waitForSelector(".puzzle");
  await p.evaluate(() =>
    desk.tactics({
      op: "workspace",
      body: {
        active: 0,
        sets: [
          { name: "A", ids: [1, 2, 3], locks: [2] },
          { name: "B", ids: [1, 2], locks: [] },
        ],
        presets: [],
      },
    }),
  );
  await p.reload();
  await p.click("#tacticsTab");
  await p.click("[data-folder=basket]");
  await p.check('[data-pick="2"]');
  await p.check('[data-pick="3"]');
  cancel = true;
  await p.click("[data-act=removePicked]");
  assert.equal(await p.locator("[data-pick]:checked").count(), 2);
  cancel = false;
  await p.click("[data-act=removePicked]");
  await p.waitForSelector('[data-pick="2"]', { state: "detached" });
  const sets = () =>
    p.evaluate(async () => (await desk.tactics({ op: "workspace" })).sets);
  assert.deepEqual(await sets(), [
    { name: "A", ids: [1], locks: [] },
    { name: "B", ids: [1, 2], locks: [] },
  ]);
  await p.dblclick('[data-pid="1"]');
  await p.click("#solver [data-do=editAnswer]");
  await p.fill("#line081", "Qd2");
  await p.click("#author [data-do=line]");
  await p.click("#author [data-do=promote]");
  await p.click("#savePuzzle");
  await p.waitForSelector('[data-pid="1000001"]');
  assert.deepEqual(
    (await sets()).map((s) => s.ids),
    [[1000001], [1, 2]],
  );
  await p.dblclick('[data-pid="1000001"]');
  await p.click("#solver [data-do=editAnswer]");
  await p
    .locator("#author [data-do=compare200]")
    .evaluate((b) => (b.closest("details").open = true));
  await p.click("#author [data-do=compare200]");
  await p.check("#source200 [data-adopt=source]");
  await p.click("#source200 [data-do=adopt200]");
  await p.fill("#author [data-key=title]", "Updated");
  await p.click("#savePuzzle");
  await p.waitForSelector("#solver", { state: "detached" });
  const rows = await p.evaluate(
    async () =>
      (await desk.tactics({ category: "basket", ids: [1, 1000001] })).rows,
  );
  assert.equal(rows.find((r) => r.id === 1).answer, "Qe2#");
  const edited = JSON.parse(rows.find((r) => r.id === 1000001).body);
  assert.equal(edited.answer, "Qd2+");
  assert.equal(edited.rev, 2);
  assert.equal(edited.title, "Updated");
  assert.deepEqual(errors, []);
  console.log("Basket, copy, answer change and personal revision passed");
} finally {
  await app.close();
}
