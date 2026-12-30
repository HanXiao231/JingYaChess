// Optional external fixtures, not distributed in the release.
import { _electron as electron } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const dir = fs.mkdtempSync(path.resolve(".build/styles-"));
const app = await electron.launch({
  executablePath: path.resolve(
    process.env.CHESS_EXE || "release/静雅棋境-1.7.0/静雅棋境.exe",
  ),
  env: { ...process.env, JY_TEST_DIR: dir },
});
const p = await app.firstWindow();
p.setDefaultTimeout(9500);
const expand = (s) =>
  s.replaceAll("/", "").replace(/[1-8]/g, (n) => ".".repeat(+n));
const extra = Object.fromEntries(
  ["easy.png", "medium.PNG", "medium2.png", "hard1.PNG"].map((n) => [
    "../" + n,
    { fen: "r1b1qrk1/pppp1pp1/2n2n1p/2b1p3/4P3/P1NP1N2/1PPBQPPP/2KR1B1R" },
  ]),
);
try {
  await p.click("#scan");
  const failed = [];
  for (const [file, { fen, orientation }] of Object.entries({
    ...extra,
    ...JSON.parse(fs.readFileSync(".build/manifest.json")),
  })) {
    await p.setInputFiles("#scanFile", ".build/refs/" + file);
    await p.waitForFunction(
      () =>
        !document.querySelector("#scanWork").hidden &&
        !document.querySelector("#scanState").textContent.includes("正在读取"),
    );
    const crop = await p.textContent("#scanOriginal");
    if (crop === "拖框选棋盘") await p.click("#scanCrop");
    await p.selectOption("#scanFlip", orientation === "black" ? "b" : "w");
    const got = expand((await p.textContent("#scanFen")).split(" ")[0]);
    const errors = [...expand(fen)].filter((v, i) => got[i] !== v).length;
    console.log(
      file,
      await p.textContent("#matched"),
      errors,
      await p.textContent("#scanCount"),
      crop,
    );
    if (errors && !/book-|hard1|fen2image|reddit/.test(file)) failed.push(file);
  }
  assert.deepEqual(failed, []);
} finally {
  await app.close();
}
