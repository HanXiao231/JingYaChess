import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { unzipSync, strFromU8 } from "fflate";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const dir = fs.mkdtempSync(path.resolve(".build/combined-"));
console.log(dir);
const app = await electron.launch({
  executablePath:
    process.env.CHESS_EXE ||
    path.resolve("release/静雅棋境-" + version + "/静雅棋境.exe"),
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow(),
    errors = [];
  p.on("pageerror", (err) => {
    console.log(err);
    errors.push(err.message);
  });
  p.setDefaultTimeout(7500);
  await p.context().setOffline(true);
  await app.evaluate(({ dialog }, dir) => {
    let n = 0;
    dialog.showSaveDialog = async (_, opt) => ({
      filePath: dir + "/" + ++n + "." + opt.defaultPath.split(".").pop(),
    });
  }, dir);
  await p.evaluate(() =>
    desk.tactics({
      op: "workspace",
      body: {
        active: 0,
        sets: [{ name: "Class", ids: [1, 2, 3, 4, 5, 6, 7], locks: [] }],
        presets: [],
      },
    }),
  );
  await p.click("#tacticsTab");
  await p.click('[data-pid="1"]');
  await p.click('[data-act="solve"]');
  const action = (a) => p.click('#solver [data-do="' + a + '"]');
  await p.selectOption("#mode082", "teacher");
  await p.click("#solver summary");
  await p.fill("#san082", "Qe2");
  await action("play");
  await action("compare");
  await p.waitForFunction(() =>
    document.querySelector("#engine082").textContent.includes("Stockfish"),
  );
  await p.fill("#reason110", "review-only");
  await action("yes");
  await action("history110");
  assert.match(await p.textContent("#review110"), /review-only.*Stockfish/);
  await action("close");
  await p.click('[data-act="sheet"]');
  const btn = (k) => p.click('[data-sheet="' + k + '"]');
  const pick = (k, v) => p.selectOption('[data-key="' + k + '"]', v);
  const details = async (s) =>
    p.locator(s).evaluate((el) => (el.closest("details").open = true));
  let num = 0;
  async function out(a, ext) {
    await btn(a);
    await p.waitForSelector('[data-sheet="' + a + '"]:enabled');
    const file = path.join(dir, ++num + "." + ext);
    console.log(a, await p.textContent(".note"));
    assert.ok(fs.existsSync(file), file);
    return fs.readFileSync(file);
  }
  await pick("labelMode", "combined");
  await p.uncheck("#showLabels190");
  await p.check("#showLabels190");
  assert.equal(await p.inputValue('[data-key="labelMode"]'), "combined");
  await pick("response", "choice");
  await btn("card");
  assert.equal(await p.locator(".canvas svg").count(), 0);
  assert.match(await p.textContent(".canvas"), /○ A/);
  const html = (await out("html", "html")).toString();
  assert.doesNotMatch(html, /review-only|Qe2|<svg/);
  assert.match(html, /答题卡/);
  await btn("student");
  await details("#import110");
  const fmt = await out("template110", "jytemplate");
  assert.doesNotMatch(fmt.toString(), /review-only|Qe2|fen|questions/);
  await btn("compact");
  await p.setInputFiles("#import110", path.join(dir, "2.jytemplate"));
  await p.waitForFunction(
    () => document.querySelector("[data-key=response]").value === "choice",
  );
  await details("[data-key=wordStyle]");
  await pick("wordStyle", "symbols");
  const doc = unzipSync(await out("docx", "docx"));
  assert.match(strFromU8(doc["word/document.xml"]), /♔|♚/);
  await pick("wordStyle", "fixed");
  const fixed = unzipSync(await out("docx", "docx"));
  assert.ok(fixed["word/media/0.png"]);
  await p.selectOption("#image090", "SVG");
  const pics = unzipSync(await out("singles110", "zip"));
  assert.equal(Object.keys(pics).length, 7);
  assert.match(strFromU8(pics["001.svg"]), /<svg.*<svg/s);
  const pages = unzipSync(await out("pages110", "zip"));
  assert.equal(Object.keys(pages).length, 2);
  await details("#noteText110");
  await p.locator("#compose120").evaluate((el) => (el.open = true));
  await p.check("[data-key=free]");
  await p.fill("#noteText110", "Test text");
  await p.fill("#noteH110", "6");
  await btn("saveNote");
  assert.equal(await p.textContent(".canvas .note110"), "Test text");
  assert.match((await out("html", "html")).toString(), /Test text/);
  assert.deepEqual(errors, []);
} finally {
  await app.close();
}
