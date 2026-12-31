import { _electron } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import bank from "../bank.cjs";
import * as core from "../src/lichess.mjs";
import z from "node:zlib";
const exe = path.resolve("release/静雅棋境-1.10.0/静雅棋境.exe");
const root = fs.mkdtempSync(path.resolve(".build/bank-"));
const input = path.resolve("release/JingYaChess-Lichess-30000-v1.jybank"),
  copy = root + "/copy.jybank",
  update = root + "/append.jybank";
const read = (f) => JSON.parse(z.gunzipSync(fs.readFileSync(f).subarray(73)));
const initial = read(input);
assert.equal(initial.rows.length, 30000);
assert.equal(new Set(initial.rows.map((r) => r.sourceId)).size, 30000);
const baseFens = new Set(
  [
    ...JSON.parse(fs.readFileSync("src/lichess-base.json")),
    ...JSON.parse(fs.readFileSync("src/starter.json")),
  ].map((r) => r.fen.split(" ").slice(0, 4).join(" ")),
);
for (const r of initial.rows)
  assert(!baseFens.has(r.fen.split(" ").slice(0, 4).join(" ")));
const allErrors = [];
console.log(root);
async function run(i, src) {
  const app = await _electron.launch({
    executablePath: exe,
    args: i === 1 ? [src] : [],
    env: { ...process.env, JY_TEST_DIR: path.join(root, "profile" + i) },
  });
  try {
    const p = await app.firstWindow();
    await p.context().setOffline(true);
    p.on("pageerror", (e) => {
      console.log(e.message);
      allErrors.push(e.message);
    });
    p.on("dialog", (d) => d.accept());
    p.setDefaultTimeout(35000);
    const act = (k) => p.click('#banks10 [data-do="' + k + '"]');
    const cmd = () => p.click("[data-act=banks]");
    const setup = async (file, out) =>
      app.evaluate(
        ({ dialog }, { file, out }) => {
          dialog.showOpenDialog = async () => ({ filePaths: [file] });
          dialog.showSaveDialog = async () => ({ filePath: out });
        },
        { file, out },
      );
    const query = async (q = {}) =>
      p.evaluate(
        (q) =>
          desk
            .tactics({ category: "all", countOnly: true, ...q })
            .then((x) => x.total),
        q,
      );
    const list = () => p.evaluate(() => desk.bank("list"));
    const wait = async (selector) => {
      await p.waitForFunction(
        (s) =>
          document.querySelector(s) ||
          /Error|失败/.test(
            document.querySelector("#banks10 output")?.textContent,
          ),
        selector,
      );
      if (!(await p.locator(selector).count()))
        throw Error(await p.textContent("#banks10 output"));
    };
    const install = async () => {
      await wait("[data-do=install]");
      await act("install");
      await p.waitForFunction(() =>
        /安装完成|Error/.test(
          document.querySelector("#banks10 output").textContent,
        ),
      );
      console.log("installed", i, await p.textContent("#banks10 output"));
    };
    await setup(src, copy);
    if (i !== 1) {
      await p.click("#tacticsTab");
      await cmd();
      await act("import");
    }
    await wait("[data-do=install]");
    assert.match(await p.textContent("#bankStep"), /30000/);
    assert.equal(await query(), 10000);
    await install();
    const id = (await list())[0].id;
    assert.equal(await query(), 40000);
    assert.equal(await query({ banks: [id] }), 30000);
    assert.equal(await query({ banks: [id], side: "w" }), 15639);
    assert.equal(await query({ banks: [id, "@base"] }), 40000);
    await act("toggle:0");
    await wait('[data-do="toggle:0"]');
    assert.equal(await query(), 10000);
    await act("toggle:0");
    await p.waitForSelector('#banks10 input[data-bank="' + id + '"]');
    assert.equal(await query(), 40000);
    if (i === 1) {
      await act("export");
      await p.selectOption("#scopeBank", id);
      await p.fill("#bankName", "Roundtrip 30000");
      await act("save");
      await p.waitForFunction(() =>
        /已导出|Error/.test(
          document.querySelector("#banks10 output").textContent,
        ),
      );
      console.log(await p.textContent("#banks10 output"));
      const out = read(copy);
      assert.deepEqual(out.rows, initial.rows);
      console.log("All 30,000 records identical");
      await act("import");
      await p.waitForFunction(() =>
        document.querySelector("#bankStep").textContent.includes("已安装"),
      );
      assert.equal(await query(), 40000);
      await setup(input, update);
      await act("export");
      await p.selectOption("#scopeBank", "category");
      await p.selectOption("#bankVersion", id);
      await p.selectOption("#scopeBank", "basket");
      await act("exit");
      await p.click("[data-act=put]");
      await p.waitForFunction(() =>
        document.querySelector("[data-act=sets]").textContent.endsWith("1"),
      );
      await cmd();
      await act("export");
      await p.selectOption("#bankVersion", id);
      await p.selectOption("#scopeBank", "basket");
      await act("save");
      await p.waitForFunction(() =>
        /已导出|Error/.test(
          document.querySelector("#banks10 output").textContent,
        ),
      );
      await setup(update, copy);
      await act("import");
      await install();
      assert.equal((await list())[0].total, 30001);
      assert.equal(await query(), 40000);
    } else {
      await setup(input, copy);
      await act("import");
      await install();
      assert.equal(await query(), 40000);
      assert.equal((await list()).length, 2);
      await act("remove:0");
      await p.waitForFunction(
        () => document.querySelectorAll("#banks10 section").length === 1,
      );
      assert.equal(await query(), 40000);
      await act("remove:0");
      await p.waitForFunction(
        () => !document.querySelector("#banks10 section"),
      );
      assert.equal(await query(), 10000);
    }
    assert.deepEqual(allErrors, []);
  } finally {
    await app.close();
  }
}
await run(1, input);
await run(2, copy);
const bad = fs.readFileSync(input);
bad[100] ^= 1;
assert.throws(() => bank.unpack(bad, core), /checksum/);
assert.throws(
  () =>
    bank.unpack(
      bank.pack({ ...initial, rows: [] }, [
        { ...initial.rows[0], answer: "a1a1" },
      ]),
      core,
    ),
  /#1/,
);
console.log(
  "Offline bank round trip, update, deduplication, uninstall and invalid files passed",
);
