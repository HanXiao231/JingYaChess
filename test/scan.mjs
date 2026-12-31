import { _electron as electron } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const exe = path.resolve(
  process.env.CHESS_EXE || "release/静雅棋境-1.10.0/静雅棋境.exe",
);
const dir = (process.env.JY_TEST_DIR = fs.mkdtempSync(
  path.resolve(".build/scan-"),
));
const app = await electron.launch({ executablePath: exe, timeout: 20000 });
const p = await app.firstWindow();
const errors = [];
p.on("pageerror", (e) => {
  console.log(e);
  errors.push(e);
});
p.setDefaultTimeout(7500);
const click = (s) => p.click(s),
  wait = (s) => p.waitForSelector(s);
const initial = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR";
const first = dir + "/test.png";
const verify = async (expected = initial) => {
  await p.waitForFunction(
    () =>
      document.querySelector("#scanGrid")?.children.length === 64 &&
      !document.querySelector("#scanWork").hidden,
  );
  await p.waitForFunction(
    () =>
      !document.querySelector("#scanState").textContent.includes("正在读取"),
  );
  assert.equal((await p.innerText("#scanFen")).split(" ")[0], expected);
};
const replace = async (type, how) => {
  await p.evaluate(
    async ({ type, how, base64 }) => {
      const img = new Image();
      img.src = "data:image/png;base64," + base64;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext("2d");
      ctx.drawImage(img, 0, 0);
      let blob = await new Promise((r) => c.toBlob(r, type, 0.86));
      if (type === "image/bmp") {
        const { width: w, height: h } = c;
        const pixels = ctx.getImageData(0, 0, w, h).data;
        const raw = new Uint8Array(54 + pixels.length);
        const v = new DataView(raw.buffer);
        raw[0] = 66;
        raw[1] = 77;
        for (const [i, n] of [
          [2, raw.length],
          [10, 54],
          [14, 40],
          [18, w],
          [22, -h],
          [34, pixels.length],
        ])
          v.setInt32(i, n, true);
        v.setUint16(26, 1, true);
        v.setUint16(28, 32, true);
        for (let i = 0; i < pixels.length; i += 4) {
          raw[i + 54] = pixels[i + 2];
          raw[i + 55] = pixels[i + 1];
          raw[i + 56] = pixels[i];
          raw[i + 57] = 255;
        }
        blob = new Blob([raw], { type });
      }
      if (blob.type !== type) throw Error("test image encoding failed");
      const dt = new DataTransfer();
      dt.items.add(new File([blob], "sample." + type.split("/")[1], { type }));
      document.body.dispatchEvent(
        how === "paste"
          ? new ClipboardEvent("paste", {
              clipboardData: dt,
              bubbles: true,
              cancelable: true,
            })
          : new DragEvent("drop", {
              dataTransfer: dt,
              bubbles: true,
              cancelable: true,
            }),
      );
    },
    { type, how, base64: fs.readFileSync(first).toString("base64") },
  );
};
try {
  await wait("#board .piece");
  await p.waitForTimeout(400);
  await p.screenshot({ path: first, scale: "css" });
  const board = await p.locator("#board").screenshot({ scale: "css" });
  const square = dir + "/board.png";
  fs.writeFileSync(square, board);
  await click("#scan");
  await p.setInputFiles("#scanFile", first);
  await verify();
  await p.screenshot({ path: ".build/scan-ui.png", scale: "css" });
  assert.ok(await p.isDisabled("#scanApply"));
  await click("#scanOptions summary");
  await click("#scanLearn");
  assert.match(await p.innerText("#scanState"), /已采样/);
  await click("#scanForget");
  await click("#scanLearn");
  await p.fill("#styleName", "课堂样式");
  await click("#saveStyle");
  await p.reload();
  await wait("#board .piece");
  await click("#scan");
  await p.setInputFiles("#scanFile", first);
  await verify();
  await p.selectOption("#scanProfile", { label: "我的 · 课堂样式" });
  await verify();
  await click("#scanErase");
  await click("#scanGrid [data-square=e1]");
  await p.selectOption("#scanProfile", "auto");
  assert.equal(
    await p.getAttribute("#scanGrid [data-square=e1]", "data-code"),
    "",
  );
  await p.selectOption("#scanProfile", { label: "我的 · 课堂样式" });
  await click("#scanDelete");
  await click("#scanDelete");
  assert.doesNotMatch(await p.textContent("#scanProfile"), /课堂样式/);
  await click("#scanAuto");
  await verify();
  await click("#scanOptions summary");
  await click("#scanOptions summary");
  await click("#scanPieces [data-code=q]");
  await click("#scanGrid [data-square=e4]");
  assert.match(await p.innerText("#scanFen"), /4q3/);
  await click("#scanUndo");
  await verify();
  await p.selectOption("#scanFlip", "b");
  assert.match(await p.innerText("#scanFen"), /^RNBKQBNR/);
  await p.selectOption("#scanFlip", "w");
  await p.selectOption("#scanTurn", "b");
  await click("#scanRights [value=K]");
  await click("#scanRights [value=q]");
  await p.fill("#scanHalf", "7");
  await p.fill("#scanFull", "12");
  await click("#scanChecked");
  await click("#scanApply");
  assert.equal(await p.inputValue("#fen"), initial + " b Kq - 7 12");
  assert.equal(await p.locator("#files .activeFile").count(), 1);
  await replace("image/jpeg", "paste");
  await verify();
  await click("#scanErase");
  await click("#scanGrid [data-square=e1]");
  assert.match(await p.innerText("#scanStatus"), /非标准/);
  await click("#scanChecked");
  await click("#scanApply");
  assert.ok(await p.isDisabled("#engineTab"));
  assert.ok(await p.isVisible("#editor"));
  await replace("image/webp", "drop");
  await verify();
  await click("#close");
  await replace("image/bmp", "drop");
  await verify();
  await click("#close");
  await app.evaluate(({ desktopCapturer, nativeImage, clipboard }, file) => {
    const pic = nativeImage.createFromPath(file);
    desktopCapturer.getSources = async () => [
      { display_id: "stub", thumbnail: pic },
    ];
    clipboard.readImage = () => pic;
  }, square);
  await click("#scan");
  await click("#scanPaste");
  await verify();
  await click("#scanScreen");
  await p.waitForFunction(
    () => document.querySelector("#scanOriginal")?.textContent === "拖框选棋盘",
  );
  const area = await p.locator("#scanCanvas").boundingBox();
  await p.mouse.move(area.x + 1, area.y + 1);
  await p.mouse.down();
  await p.mouse.move(area.x + area.width - 1, area.y + area.height - 1, {
    steps: 8,
  });
  await p.mouse.up();
  await verify();
  assert.equal(await p.innerText("#scanOriginal"), "原图对照");
  await click("#close");
  assert.ok(await p.isVisible("#editor"));
  await app.evaluate(({ BrowserWindow, ipcMain, dialog }) => {
    dialog.showMessageBoxSync = () => 1;
    BrowserWindow.getAllWindows()[0].setSize(900, 620);
    ipcMain.removeHandler("scan-model");
    ipcMain.handle("scan-model", () => null);
  });
  await p.reload();
  if (await p.locator("#modal[open]").count()) await click("#close");
  await wait("#scan");
  await click("#scan");
  await p.setInputFiles("#scanFile", first);
  await p.waitForFunction(() =>
    document
      .querySelector("#scanState")
      ?.textContent.includes("未找到识别资源"),
  );
  assert.equal(await p.locator("#scanGrid .unsure").count(), 64);
  assert.ok(await p.isDisabled("#scanApply"));
  await click("#scanOptions summary");
  await click("#scanLearn");
  await verify();
  await click("#scanOptions summary");
  await p.screenshot({ path: ".build/scan-small.png", scale: "css" });
  await click("#close");
  assert.deepEqual(errors, []);
  console.log(
    "截图识别 PNG/JPEG/WebP/BMP、选文件、模拟粘贴与拖放、模拟屏幕框选、手动修正、方向、易位、计数及非标准新标签通过",
  );
} catch (e) {
  console.log((await p.innerText("body")).slice(-510));
  await p.screenshot({ path: ".build/scan-err.png", scale: "css" });
  throw e;
} finally {
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  await app.close().catch(() => {});
}
