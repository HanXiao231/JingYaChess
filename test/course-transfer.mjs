import { _electron } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import bank from "../bank.cjs";
import { fromPGN } from "../src/puzzle-core.mjs";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const exe = path.resolve("release/静雅棋境-" + version + "/静雅棋境.exe");
const root = fs.mkdtempSync(path.resolve(".build/transfer-app-"));
const fen = fromPGN("1. e4 *").fen;
const file = path.join(root, "teacher.txt");
for (const answer of ["e4", "d4"])
  fs.writeFileSync(
    path.join(root, answer + ".jybank"),
    bank.pack({ version: 1, name: answer, id: "coursebank" + answer }, [
      { fen, answer, tags: "opening" },
    ]),
  );
async function run(n, order) {
  const app = await _electron.launch({
    executablePath: exe,
    env: { ...process.env, JY_TEST_DIR: path.join(root, String(n)) },
  });
  try {
    const p = await app.firstWindow(),
      errors = [];
    p.on("pageerror", (e) => {
      errors.push(e);
      console.log(e.message);
    });
    p.setDefaultTimeout(7000);
    await p.context().setOffline(true);
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ filePath: file });
    }, file);
    await p.click("#tacticsTab");
    await p.waitForSelector("[data-act=banks]");
    for (const a of order)
      await p.evaluate(
        async (path) => {
          const { token } = await desk.bank("preview", { path });
          await desk.bank("install", { token });
        },
        path.join(root, a + ".jybank"),
      );
    if (!n) {
      await p.reload();
      await p.click("#tacticsTab");
      await p.click("[data-act=banks]");
      await p.check('[data-bank="coursebanke4"]');
      await p.click("#banks10 [data-do=apply]");
      await p.waitForSelector('[data-pid="1000000001"]');
      await p.click("[data-act=put]");
      await p.waitForFunction(() =>
        document.querySelector("[data-act=sets]").textContent.endsWith("1"),
      );
    }
    const act = (k) => p.click('#forge [data-do="' + k + '"]');
    await p.click("[data-act=forge]");
    await act("tab:courses");
    if (!n) {
      await p.fill("#new9", "Class");
      await act("newCourse");
      await p.fill("#new9", "Demo");
      await act("newUnit");
      await act("assign:0");
      await act("export");
      for (let j = 0; j < 30 && !fs.existsSync(file); j++)
        await p.waitForTimeout(50);
      const data = JSON.parse(
        fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""),
      );
      assert.equal(data.version, 2);
      assert.equal(data.puzzles[1000000001].item.answer, "e4");
    } else {
      let prompts = 0,
        accept = false;
      p.on("dialog", async (dlg) => {
        prompts++;
        if (accept) await dlg.accept();
        else await dlg.dismiss();
      });
      const load = async () => p.setInputFiles("#courseFile9", file);
      if (n === 2) {
        await load();
        await p.waitForTimeout(300);
        assert.equal(prompts, 1);
        assert.equal(await p.locator("#course9 option").count(), 2);
        accept = true;
      }
      await load();
      await p.waitForFunction(
        () => document.querySelector("#course9").options.length === 3,
      );
      assert.equal(prompts, n === 2 ? 2 : 0);
      await act("teach:0");
      await p.waitForSelector("#lecture .cap7");
      assert.match(await p.textContent("#lecture .cap7"), /#1000000002/);
      const result = await p.evaluate(() =>
        desk.tactics({ number: 1000000002 }),
      );
      assert.equal(result.rows[0].answer, "e4");
    }
    assert.deepEqual(errors, []);
    console.log("Course profile passed", n);
  } finally {
    await app.close();
  }
}
await run(0, ["e4", "d4"]);
await run(1, ["d4", "e4"]);
await run(2, ["d4"]);
