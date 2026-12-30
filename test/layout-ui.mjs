import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const dir = fs.mkdtempSync(path.resolve(".build/sheet-"));
const app = await electron.launch({
  executablePath: path.resolve("release/静雅棋境-" + version + "/静雅棋境.exe"),
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow(),
    errors = [];
  p.setDefaultTimeout(5000);
  p.on("pageerror", (e) => {
    console.log(e);
    errors.push(e.message);
  });
  await p.context().setOffline(true);
  await app.evaluate(({ dialog }, dir) => {
    dialog.showSaveDialog = async (_, opt) => ({
      filePath: dir + "/" + opt.defaultPath,
    });
  }, dir);
  await p.evaluate(() =>
    desk.tactics({
      op: "workspace",
      body: {
        active: 0,
        sets: [{ name: "Class", ids: [1, 2, 3, 4, 5, 6, 7, 8], locks: [] }],
        presets: [],
      },
    }),
  );
  await p.click("#tacticsTab");
  await p.waitForSelector(".puzzle");
  assert.deepEqual(
    await p
      .locator('[data-folder="all"]')
      .evaluate((el) => [
        el.nextElementSibling.dataset.act,
        el.nextElementSibling.nextElementSibling.dataset.act,
      ]),
    ["lecture", "practice"],
  );
  await p.click('[data-act="sheet"]');
  const btn = (a) => p.click('[data-sheet="' + a + '"]');
  const slot = '.canvas [data-block="0"]';
  await p.click("#compose120 summary");
  await p.fill("#pr120", "2");
  await p.fill("#heading120", "Chapter 1");
  await btn("pageGrid");
  assert.equal(await p.locator(".slot").count(), 4);
  await p.check('[data-key="free"]');
  await p.click(slot);
  await p.fill("#lines120", "2");
  await p.fill("#instruction120", "Try a check");
  await btn("editBlock");
  assert.equal(await p.locator(slot + " .line").count(), 2);
  const drag = async () => {
    const b = await p.locator(slot).boundingBox();
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await p.mouse.down();
    await p.mouse.move(b.x + b.width / 2 + 9, b.y + b.height / 2, { steps: 5 });
    await p.mouse.up();
  };
  const x = () => p.locator(slot).evaluate((e) => e.style.left);
  const start = await x();
  await drag();
  assert.notEqual(await x(), start);
  await btn("lockBlock");
  const locked = await x();
  await drag();
  assert.equal(await x(), locked);
  await p.click('.canvas [data-block="1"]', { modifiers: ["Control"] });
  assert.equal(await p.locator(".selected120").count(), 2);
  await btn("next");
  assert.equal(await p.inputValue("#pr120"), "3");
  await btn("prev");
  assert.equal(await x(), locked);
  await p.click("#library090 summary");
  await p.fill("#name090", "Layout");
  await btn("snapshot");
  await btn("classic");
  await p.click("#library090 summary");
  await btn("loadLayout");
  assert.equal(await x(), locked);
  for (const fmt of ["html", "pdf", "docx"]) {
    await btn(fmt);
    await p.waitForSelector('[data-sheet="' + fmt + '"]:enabled');
    console.log(fmt, await p.textContent(".note"));
    assert.ok(
      fs.statSync(path.join(dir, "Student-Worksheet." + fmt)).size > 500,
    );
  }
  const html = fs.readFileSync(
    path.join(dir, "Student-Worksheet.html"),
    "utf8",
  );
  assert.ok(
    html.includes("Chapter 1") &&
      html.includes("Try a check") &&
      html.includes(locked) &&
      !html.includes("Qe2#"),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Sidebar, per-page layout, drag, lock, selection, snapshots and student exports passed",
  );
} finally {
  await app.close();
}
