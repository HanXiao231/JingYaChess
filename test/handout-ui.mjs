import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { unzipSync, strFromU8 } from "fflate";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const dir = fs.mkdtempSync(path.resolve(".build/sheet-"));
console.log(dir);
const app = await electron.launch({
  executablePath: path.resolve("release/静雅棋境-" + version + "/静雅棋境.exe"),
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow(),
    errors = [];
  p.setDefaultTimeout(12000);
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
        sets: [{ name: "Class", ids: [1, 65, 70], locks: [] }],
        presets: [],
      },
    }),
  );
  await p.click("#tacticsTab");
  await p.waitForSelector(".puzzle");
  await p.click('[data-act="sheet"]');
  await p.uncheck("#showLabels190");
  await p.click('[data-sheet="handout"]');
  assert.equal(await p.isChecked("#h_showLabels"), false);
  assert.doesNotMatch(await p.textContent(".jyh"), /一步杀/);
  await p.check("#h_showLabels");
  assert.match(await p.textContent(".jyh"), /一步杀/);
  assert.equal(await p.locator(".jyh figure").count(), 2);
  await p.fill("#h_intro", "<script>Handout only</script>");
  await p.fill("#h_lead", "Find mate");
  await p.click("#h_next");
  assert.equal(await p.inputValue("#h_lead"), "");
  await p.selectOption("#h_mode", "pair");
  assert.equal(await p.locator(".jyh figure").count(), 10);
  await p.selectOption("#h_notation", "uci");
  assert.match(await p.textContent(".jyh"), /e6e7/);
  await p.selectOption("#h_notation", "san");
  await p.click("#h_prev");
  assert.equal(await p.inputValue("#h_lead"), "Find mate");
  await p.check("#h_separate");
  await p.check("#h_coverage");
  await p.click("#h_save");
  await p.fill("#h_lead", "changed");
  await p.click("#h_load");
  assert.equal(await p.inputValue("#h_lead"), "Find mate");
  if (process.env.JY_HANDOUT_SAMPLE) {
    await p.fill("#h_title", "战术课堂 · 从将军到得子");
    await p.fill(
      "#h_intro",
      "先看左图找出候选着，再看右图核对。每走一步，先问对方有没有将军或吃子的机会。",
    );
    await p.fill(
      "#h_lead",
      "白后从 d3 到 e2。黑王能吃掉这只后吗？请找出保护 e2 的白子，再逐格检查黑王的退路。",
    );
    await p.click("#h_next");
    await p.fill(
      "#h_lead",
      "白车吃掉 e7 的黑车后，黑方用后将军。注意白马回到 c1 的作用，算完双方在 c1 的交换。",
    );
    await p.click("#h_next");
    await p.fill(
      "#h_lead",
      "黑马跳到 e2 后，同时攻击白王和 c3 的白车。白方必须先应将，黑马随后吃车。",
    );
    await p.fill(
      "#h_summary",
      "复盘时，请指出每题中限制对方选择的那一步，并用一句话说明理由。",
    );
    await p.click("#h_prev");
    await p.click("#h_prev");
  }
  await p.screenshot({ path: ".build/handout130.png", scale: "css" });
  for (const format of ["html", "pdf", "docx"]) {
    const b = '[data-fmt="' + format + '"]';
    await p.click(b);
    await p.waitForSelector(b + ":enabled");
    console.log(format, await p.textContent("#h_status"));
    const out = fs.readFileSync(path.join(dir, "Teaching-Handout." + format));
    if (format === "pdf") assert.ok(out.toString("ascii", 0, 4) === "%PDF");
    if (format === "html") {
      assert.match(String(out), /Qe2#/);
      assert.match(String(out), /Rxe7/);
      assert.doesNotMatch(String(out), /<script>/);
    }
    if (format === "docx") {
      const files = unzipSync(out);
      const xml = strFromU8(files["word/document.xml"]);
      assert.match(xml, process.env.JY_HANDOUT_SAMPLE ? /白后从/ : /Find mate/);
      assert.match(xml, /Qe2#/);
      assert.match(xml, /Rxe7/);
      assert.equal(
        Object.keys(files).filter((k) => k.endsWith(".png")).length,
        18,
      );
    }
  }
  await p.click("#h_exit");
  await p.click('[data-sheet="html"]');
  await p.waitForSelector('[data-sheet="html"]:enabled');
  assert.doesNotMatch(
    fs.readFileSync(path.join(dir, "Student-Worksheet.html"), "utf8"),
    /Qe2#|Rxe7|Find mate|Handout only/,
  );
  assert.deepEqual(errors, []);
  console.log("Handout and student isolation passed");
} finally {
  await app.close();
}
