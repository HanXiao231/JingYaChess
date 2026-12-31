import { sample } from "./lecture-material.mjs";
import { _electron as electron } from "playwright-core";
import fs from "node:fs";
import assert from "node:assert/strict";
import path from "node:path";
const dir = fs.mkdtempSync(path.resolve(".build/scan091-"));
const app = await electron.launch({
  executablePath:
    process.env.CHESS_EXE ||
    path.resolve("release/静雅棋境-1.10.0/静雅棋境.exe"),
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow(),
    errors = [];
  p.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  p.on("dialog", (d) => d.accept());
  p.setDefaultTimeout(8000);
  await p.context().setOffline(true);
  const cmd = (k) => p.click('[data-act="' + k + '"]'),
    act = (k) => p.click('#materials [data-do="' + k + '"]');
  await p.click("#tacticsTab");
  await p.waitForSelector(".puzzle");
  await cmd("filters");
  for (const k of ["tactical", "middlegame", "mateIn2"])
    await p.check("[data-topic=" + k + "]");
  await p.screenshot({ path: ".build/topics091.png", scale: "css" });
  await p.click("#curate [data-do=apply]");
  await p.waitForFunction(
    () => document.querySelector(".top080 span").textContent === "699",
  );
  console.log("Combined filter passed");
  await cmd("materials");
  const input =
    process.env.JY_REF ||
    (process.env.JY_FIXTURE && (await sample(app, p, dir)));
  if (input) {
    await p.waitForSelector("#pages091 [data-do=report]");
    await p.setInputFiles("#files091", input);
    await p.waitForTimeout(5100);
    console.log(await p.textContent("#report091"));
    await p.waitForFunction(
      () =>
        document.querySelectorAll("#pages091 [data-do^='jump:']").length === 20,
      null,
      { timeout: 16000 },
    );
    await p.screenshot({ path: ".build/material091.png", scale: "css" });
    await act("close");
    await cmd("materials");
    await p.waitForSelector("#board091 svg");
    await act("all");
    console.log(await p.textContent("#report091"));
    assert.match(await p.textContent("#report091"), /6 \/ 20 \/ 20/);
    await act("commit");
    await p.waitForFunction(() =>
      document.querySelector("#report091").textContent.endsWith("20 / 0"),
    );
    await act("commit");
    await p.waitForFunction(() =>
      document.querySelector("#report091").textContent.endsWith("0 / 20"),
    );
    await act("undo");
    await p.waitForTimeout(300);
    console.log(await p.textContent("#report091"));
    assert.match(await p.textContent("#report091"), /20 \/ 0/);
    await act("ocr");
    await p.waitForFunction(
      () =>
        !document.querySelector("#report091").textContent.includes("正在读取"),
      null,
      { timeout: 50000 },
    );
    console.log("OCR", await p.textContent("#report091"));
    await act("clear");
  }
  await act("close");
  await p.evaluate(() =>
    desk.tactics({
      op: "workspace",
      body: {
        active: 0,
        sets: [{ name: "A", ids: [1, 72, 75, 95], locks: [] }],
        presets: [],
      },
    }),
  );
  await p.reload();
  await p.click("#tacticsTab");
  await p.click("[data-folder=all]");
  await p.waitForSelector(".puzzle");
  await cmd("sheet");
  console.log(await p.locator(".cap").allTextContents());
  assert.match(await p.textContent(".canvas"), /白先一步杀/);
  assert.match(await p.textContent(".canvas"), /黑先二步杀/);
  await p.locator("[data-caption]").first().fill("双击");
  await p.locator("[data-caption]").first().blur();
  assert.match(await p.textContent(".canvas"), /白先双击/);
  await p.selectOption("[data-key=labelMode]", "motif");
  await p.locator("[data-caption]").nth(1).fill("消除防御");
  await p.locator("[data-caption]").nth(1).blur();
  assert.match(await p.locator(".cap").nth(1).innerText(), /黑先消除防御/);
  await p.uncheck("#showLabels190");
  assert.match(await p.locator(".cap").nth(1).innerText(), /黑先$/);
  assert.match(await p.locator(".cap").first().innerText(), /白先$/);
  await p.check("#showLabels190");
  assert.equal(await p.inputValue("[data-key=labelMode]"), "motif");
  assert.match(await p.locator(".cap").nth(1).innerText(), /黑先消除防御/);
  await p.selectOption("[data-key=labelMode]", "off");
  assert.doesNotMatch(await p.textContent(".canvas"), /双击|二步杀/);
  assert.deepEqual(errors, []);
  console.log("Labels passed");
} finally {
  await app.close();
}
