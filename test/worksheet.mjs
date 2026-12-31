import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const dir = fs.mkdtempSync(path.resolve(".build/sheet-"));
console.log(dir);
const app = await electron.launch({
  executablePath:
    process.env.CHESS_EXE ||
    path.resolve("release/静雅棋境-1.10.0/静雅棋境.exe"),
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
  assert.equal(await p.textContent('[data-sheet="mate2"]'), "2版4题");
  await btn("mate2");
  assert.equal(await p.locator(".slot").count(), 8);
  await p.screenshot({ path: ".build/sheet090.png", scale: "css" });
  if (!process.env.JY_SAMPLE) {
    await btn("next");
    assert.equal(await p.locator(".slot").count(), 2);
    await btn("prev");
  }
  await p.locator("[data-caption]").first().fill("消除防御");
  await p.locator("[data-caption]").first().blur();
  await p.uncheck("#showLabels190");
  await btn("mate2");
  assert.equal(await p.isChecked("#showLabels190"), false);
  assert.match(await p.locator(".cap").first().innerText(), /(黑先|白先)$/);
  for (const teacher of [false, true]) {
    if (teacher) await btn("teacher");
    for (const format of ["html", "pdf", "docx", "svg", "png", "jpg"]) {
      if (["png", "jpg", "svg"].includes(format)) {
        await p.selectOption("#image090", format.toUpperCase());
        await btn("image");
        await p.waitForSelector("[data-sheet=image]:enabled");
      } else {
        await btn(format);
        await p.waitForSelector("[data-sheet=" + format + "]:enabled");
      }
      const file = path.join(
        dir,
        (teacher ? "Teacher-Key" : "Student-Worksheet") + "." + format,
      );
      console.log(await p.textContent("#sheet090 .note"));
      assert.ok(fs.existsSync(file));
      if (format === "html" || format === "svg")
        assert.ok(!fs.readFileSync(file, "utf8").includes("消除防御"));
      if (format === "html" || format === "svg")
        assert.equal(
          fs
            .readFileSync(file, "utf8")
            .includes(process.env.JY_SAMPLE ? "Rf1#" : "Qe2#"),
          teacher,
        );
    }
  }
  await p.click("#library090 summary");
  await p.fill("#name090", "Frozen");
  await btn("snapshot");
  await btn("del:0");
  await p.click("#library090 summary");
  await btn("loadLayout");
  assert.equal(
    await p.locator(".order").count(),
    process.env.JY_SAMPLE ? 4 : 5,
  );
  await btn("classic");
  await btn("break:1");
  assert.equal(await p.locator(".slot").count(), 1);
  for (const ext of ["docx", "pdf"]) {
    const file = process.env.JY_REFERENCE
      ? path.resolve("mate2." + ext)
      : path.join(dir, "Student-Worksheet." + ext);
    await p.click("#library090 summary");
    await p.setInputFiles("#detect090", file);
    await p.waitForFunction(
      () =>
        !document
          .querySelector("#sheet090 .note")
          .textContent.includes("正在识别"),
    );
    console.log(
      ext,
      await p.textContent("#sheet090 .note"),
      await p.inputValue("[data-key=title]"),
      await p.locator(".slot").count(),
    );
    assert.match(await p.textContent("#sheet090 .note"), /已估算/);
    assert.equal(await p.locator(".slot").count(), 8);
  }
  await btn("exit");
  assert.deepEqual(errors, []);
} finally {
  await app.close();
}
