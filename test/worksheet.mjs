import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const dir = fs.mkdtempSync(path.resolve(".build/sheet-"));
console.log(dir);
const app = await electron.launch({
  executablePath:
    process.env.CHESS_EXE ||
    path.resolve("release/静雅棋境-0.9.0/静雅棋境.exe"),
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow(),
    errors = [];
  p.setDefaultTimeout(4500);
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
  const act = (a) => p.click('[data-act="' + a + '"]'),
    btn = (a) => p.click('[data-sheet="' + a + '"]');
  if (process.env.JY_SAMPLE)
    await p.evaluate(() =>
      desk.tactics({
        op: "workspace",
        body: {
          active: 0,
          sets: [{ name: "Sample", ids: [72, 75, 95, 105], locks: [] }],
          presets: [],
        },
      }),
    );
  await p.click("#tacticsTab");
  if (!process.env.JY_SAMPLE)
    for (let i = 1; i <= 5; i++) {
      await p.click('[data-pid="' + i + '"]');
      await act("put");
      await p.waitForFunction(
        (i) =>
          document
            .querySelector("[data-act=sets]")
            .textContent.endsWith(" " + i),
        i,
      );
    }
  await act("sheet");
  await btn("mate2");
  assert.equal(await p.locator(".slot").count(), 8);
  await p.screenshot({ path: ".build/sheet090.png", scale: "css" });
  if (!process.env.JY_SAMPLE) {
    await btn("next");
    assert.equal(await p.locator(".slot").count(), 2);
    await btn("prev");
  }
  for (const teacher of [false, true]) {
    if (teacher) await btn("teacher");
    for (const format of ["html", "pdf"]) {
      await btn(format);
      await p.waitForSelector("[data-sheet=" + format + "]:enabled");
      const file = path.join(
        dir,
        (teacher ? "Teacher-Key" : "Student-Worksheet") + "." + format,
      );
      console.log(await p.textContent("#sheet090 .note"));
      assert.ok(fs.existsSync(file));
      if (format === "html")
        assert.equal(
          fs
            .readFileSync(file, "utf8")
            .includes(process.env.JY_SAMPLE ? "Rf1#" : "Qe2#"),
          teacher,
        );
    }
  }
  await btn("exit");
  assert.deepEqual(errors, []);
} finally {
  await app.close();
}
