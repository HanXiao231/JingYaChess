import { _electron } from "playwright-core";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
const dir = fs.mkdtempSync(path.resolve(".build/care-"));
const exe = path.resolve("release/静雅棋境-1.10.0/静雅棋境.exe");
const errors = [];
const start = performance.now();
const app = await _electron.launch({
  executablePath: exe,
  args: ["--force-device-scale-factor=" + (process.env.JY_SCALE || 1)],
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow();
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.setDefaultTimeout(8500);
  await p.context().setOffline(true);
  await p.waitForSelector("#board .piece", { state: "attached" });
  console.log(dir, "launch", Math.round(performance.now() - start));
  await app.evaluate(({ dialog }, dir) => {
    dialog.showSaveDialog = async (_, opt) => ({
      filePath: dir + "/" + opt.defaultPath,
    });
    dialog.showOpenDialog = async () => ({ filePaths: [dir + "/input.csv"] });
  }, dir);
  p.on("dialog", (d) => d.accept());
  const poll = async (fn) => {
    for (let i = 0; i < 100; i++) {
      if (await fn()) return;
      await p.waitForTimeout(35);
    }
    throw Error("Timed out");
  };
  const cmd = (k) => p.click('[data-act="' + k + '"]'),
    act = (k) => p.click('#care10 [data-do="' + k + '"]'),
    btn = (k) => p.click('[data-sheet="' + k + '"]');
  const clock = async (k, fn) => {
    const now = performance.now();
    await fn();
    console.log(k, Math.round(performance.now() - now));
  };
  await clock("module", async () => {
    await p.click("#tacticsTab");
    await p.waitForSelector('[data-pid="1"]');
  });
  console.log("library MB", (await p.evaluate(() => desk.care("info"))).memory);
  await clock("item", () => p.click('[data-pid="2"]'));
  await clock("folder", async () => {
    await p.click("[data-folder=rook]");
    await p.waitForSelector("[data-folder=rook].picked");
  });
  await p.click("[data-folder=all]");
  await p.waitForSelector('[data-pid="1"]');
  await p.evaluate(() =>
    desk.tactics({
      op: "workspace",
      body: {
        active: 0,
        sets: [
          {
            name: "QA",
            ids: Array.from({ length: 24 }, (_, i) => i + 1),
            locks: [],
          },
        ],
        presets: [],
      },
    }),
  );
  await p.reload();
  await p.click("#tacticsTab");
  await p.waitForSelector("[data-act=care]");
  await clock("preview24", async () => {
    await cmd("sheet");
    await p.waitForSelector(".jyPaper");
  });
  const save = async (k) => {
    if (k === "pdf") await btn("pdf");
    else {
      await p.selectOption("#exchange10", k);
      await btn("exchange");
    }
    await p.waitForSelector(
      "[data-sheet=" + (k === "pdf" ? k : "exchange") + "]:enabled",
    );
    assert.match(await p.textContent("#sheet090 .note"), /已导出|Saved/);
  };
  await clock("pdf24", () => save("pdf"));
  for (const key of ["Student-Worksheet", "Teacher-Key"]) {
    if (key === "Teacher-Key") await btn("teacher");
    else
      assert.equal(
        await p.locator("#exchange10 option[value=jyws]").count(),
        0,
      );
    for (const k of ["zip", "pgn", "txt", "fen", "csv", "xlsx"]) await save(k);
    const pack = unzipSync(fs.readFileSync(dir + "/" + key + ".zip"));
    for (const k of ["pgn", "txt", "fen", "csv", "xlsx"]) {
      const raw = fs.readFileSync(dir + "/" + key + "." + k);
      if (k !== "xlsx")
        assert.equal(Buffer.compare(raw, pack["sheet." + k]), 0);
      const str =
        k === "xlsx"
          ? strFromU8(unzipSync(raw)["xl/worksheets/sheet1.xml"])
          : raw.toString();
      assert.equal(str.includes("Qe2#"), key === "Teacher-Key" && k !== "fen");
    }
    assert.equal(
      strFromU8(pack["sheet.html"]).includes("Qe2#"),
      key === "Teacher-Key",
    );
  }
  await save("jyws");
  await btn("exit");
  await cmd("care");
  await p.setInputFiles("#load10", dir + "/Teacher-Key.jyws");
  await p.waitForSelector(".jyPaper");
  assert.equal(await p.locator(".order").count(), 24);
  await btn("exit");
  await cmd("care");
  await p.evaluate(() => (localStorage.jyCourses094 = "test-course"));
  await act("backup");
  await p.waitForFunction(
    () => document.querySelector("#care10 output").textContent.length > 0,
  );
  console.log(await p.textContent("#care10 output"));
  const info = () => p.evaluate(() => desk.care("info"));
  const data = await info(),
    name = data.backups.find((x) => x.full).name;
  console.log("post-export MB", data.memory);
  const file = path.join(data.folder, name, "personal.sqlite");
  await p.evaluate(() =>
    desk.tactics({
      op: "workspace",
      body: {
        active: 0,
        sets: [{ name: "After", ids: [], locks: [] }],
        presets: [],
      },
    }),
  );
  await p.evaluate(() => (localStorage.jyCourses094 = "other"));
  const original = fs.readFileSync(file);
  fs.appendFileSync(file, "broken");
  await act(name);
  await p.waitForFunction(() =>
    document.querySelector("#care10 output").textContent.includes("校验失败"),
  );
  const ws = () => p.evaluate(() => desk.tactics({ op: "workspace" }));
  assert.equal((await ws()).sets[0].name, "After");
  fs.writeFileSync(file, original);
  await act(name);
  await p.waitForFunction(() =>
    document.querySelector("#care10 output").textContent.includes("操作完成"),
  );
  assert.equal((await ws()).sets[0].ids.length, 24);
  assert.notEqual((await info()).dir, data.dir);
  assert.equal(
    await p.evaluate(() => localStorage.jyCourses094),
    "test-course",
  );
  await act("tasks");
  for (const mode of ["eco", "auto", "fast", "custom", "balanced"]) {
    await p.selectOption("#mode10", mode);
    await act("settings");
    await poll(async () => (await info()).mode === mode);
    const { limits: l } = await info();
    if (mode === "eco") assert.equal(l.hash, 32);
    if (mode === "balanced") assert.equal(l.hash, 128);
  }
  await act("update");
  await act("resources");
  await p.waitForSelector("#results10 p");
  assert.equal(await p.locator("#results10 p").count(), 4);
  assert(!(await p.textContent("#results10")).includes("✗"));
  await act("exit");
  const csv =
    "abcd1,rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1,e2e4 e7e5,1000,20,22,50,mateIn1,https://lichess.org/abcd";
  fs.writeFileSync(dir + "/input.csv", (csv + "\n").repeat(1800));
  await p.evaluate(async () => {
    await desk.care("class", { active: true });
    window.job = desk.tactics({ op: "importSet", limit: 1000 });
  });
  await poll(async () => {
    const j = (await info()).task;
    return j.running && j.paused;
  });
  await p.evaluate(() => desk.care("class", { active: false }));
  await poll(async () => (await info()).task.scanned >= 250);
  await p.evaluate(() => desk.care("stop"));
  const first = await p.evaluate(() => window.job);
  assert(first.cancelled && first.scanned >= 250);
  const end = await p.evaluate(() =>
    desk.tactics({ op: "importSet", limit: 1000 }),
  );
  assert.equal(end.scanned, 1800);
  assert.equal(first.added, 1);
  assert.equal(end.added, 0);
  assert.equal((await info()).task.skip, first.scanned);
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = async () => ({ filePaths: [folder] });
  }, data.dir);
  const migrated = await p.evaluate(() =>
    desk.care("migrate", { extras: { prefs: {} } }),
  );
  assert.notEqual(migrated.target, data.dir);
  assert.equal((await ws()).sets[0].name, "After");
  await p.click("#gamesTab");
  await p.click("#settings");
  await p.selectOption("#language", "en");
  await p.click("#tacticsTab");
  await cmd("care");
  assert.equal(await p.textContent("#care10 strong"), "Data & maintenance");
  await act("help");
  await act("dismiss");
  await act("exit");
  const large = new DatabaseSync(
    path.join((await info()).dir, "personal.sqlite"),
  );
  large.exec(
    "WITH RECURSIVE a(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM a WHERE i<110000) INSERT INTO extras SELECT i+11000000,'lichess','position-'||i,'Qe2#','w',json_object('tags','middlegame mateIn1','pieces',i%20+3,'section','extra') FROM a",
  );
  large.close();
  const read = await p.evaluate(() =>
    desk.tactics({
      browse: true,
      category: "all",
      filter: { themes: ["mateIn1", "middlegame"] },
    }),
  );
  assert(read.total >= 110000);
  const cancelled = await p.evaluate(async () => {
    const f = desk.tactics({
      countOnly: true,
      category: "all",
      filter: { pieces: 8 },
    });
    await desk.care("cancelSearch", { countOnly: true });
    return await f;
  });
  assert(cancelled.cancelled);
  assert.deepEqual(errors, []);
  console.log("QA passed", first, end);
} finally {
  await app.close();
}
