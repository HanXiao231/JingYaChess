import { _electron } from "playwright-core";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
const dir = fs.mkdtempSync(path.resolve(".build/prep190-"));
const version = JSON.parse(fs.readFileSync("package.json")).version;
const app = await _electron.launch({
  executablePath: path.resolve("release/静雅棋境-" + version + "/静雅棋境.exe"),
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow(),
    errors = [];
  p.setDefaultTimeout(6500);
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  p.on("dialog", (d) => d.accept());
  await p.context().setOffline(true);
  const click = (s) => p.click(s),
    act = (k) => click('#author [data-do="' + k + '"]'),
    cmd = (k) => click('[data-act="' + k + '"]'),
    tool = (k) => click('#curate [data-do="' + k + '"]');
  const field = (k) => '#author [data-key="' + k + '"]';
  const enter = async (line) => {
    await p.fill("#line081", line);
    await act("line");
  };
  await click("#tacticsTab");
  await p.waitForSelector(".puzzle");
  await p.check("#pickMode190");
  await click('[data-pid="1"]');
  assert.ok(await p.isChecked('[data-pick="1"]'));
  await p.dblclick('[data-pid="2"]');
  await p.click("#solver [data-do=close]");
  assert.ok(!(await p.isChecked('[data-pick="2"]')));
  await p.uncheck("#pickMode190");
  await cmd("create");
  await act("initial");
  await click("#entry190 summary");
  await p.fill("#name190", "Class A");
  await act("keepPosition");
  await act("usePosition");
  await p.uncheck('[data-carry="author"]');
  await click('#author details:has([data-key="number"]) summary');
  for (const [k, v] of Object.entries({
    title: "Sample",
    number: "L009",
    tags: "fork",
    source: "manual",
    author: "A",
    private: "hidden",
    notes: "explain",
  }))
    await p.fill(field(k), v);
  await p.fill("#line081", "e4 e4");
  await p.waitForSelector("#lineCheck190.bad091");
  await p.fill("#line081", "e4 e5");
  await p.waitForSelector("#lineCheck190.ok091");
  await act("line");
  await act("saveNext");
  await p.waitForFunction(
    () => document.querySelector('[data-key="number"]')?.value === "L010",
  );
  for (const k of ["author", "private", "title", "notes"])
    assert.equal(await p.inputValue(field(k)), "");
  assert.equal(await p.inputValue(field("source")), "manual");
  assert.equal(await p.inputValue(field("tags")), "fork");
  assert.doesNotMatch(await p.textContent("#tree081"), /e4/);
  await enter("d4 d5");
  await act("save");
  await p.waitForSelector('[data-pid="1000002"]');
  await p.reload();
  await click("#tacticsTab");
  await p.waitForSelector(".puzzle");
  await cmd("create");
  assert.equal(
    await p.locator("#saved190 option").first().textContent(),
    "Class A",
  );
  assert.ok(!(await p.isChecked('[data-carry="author"]')));
  await act("exit");
  await click("[data-folder=mine]");
  await cmd("filters");
  await click("#curate .advanced190 summary");
  await tool("addSquare");
  assert.equal(await p.inputValue("#squares"), "Ke1");
  await p.selectOption("#piece190", "k");
  await p.selectOption("#rank190", "8");
  await tool("addSquare");
  await p.selectOption("#explanation", "yes");
  await p.selectOption("#auditState", "none");
  await p.waitForFunction(
    () => document.querySelector("#count091").textContent === "1 题",
  );
  await p.fill("#preset083", "Class");
  await tool("preset");
  await tool("load:0");
  assert.equal(await p.inputValue("#squares"), "Ke1 ke8");
  await tool("apply");
  await p.waitForSelector('[data-pid="1000001"]');
  await p.waitForSelector('[data-pid="1000002"]', { state: "detached" });
  assert.equal(await p.locator(".puzzle").count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "Continuous entry, saved positions, privacy, filters, presets and picks passed",
  );
} finally {
  await app.close();
}
