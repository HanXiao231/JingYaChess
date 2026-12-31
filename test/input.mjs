import { _electron as electron } from "playwright-core";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
const exe = path.resolve(
  process.env.CHESS_EXE || "release/静雅棋境-1.10.0/静雅棋境.exe",
);
const dir = fs.mkdtempSync(path.resolve(".build/input-"));
process.env.JY_TEST_DIR = fs.mkdtempSync(path.resolve(".build/test-"));
const app = await electron.launch({ executablePath: exe, timeout: 18000 });
let p;
try {
  p = await app.firstWindow();
  p.setDefaultTimeout(4000);
  const errors = [];
  p.on("pageerror", (e) => {
    console.log(e);
    errors.push(e.message);
  });
  const key = (k) => p.keyboard.press(k),
    click = (sel) => p.click(sel),
    text = (t) => p.getByRole("button", { name: t, exact: true }).click();
  const sq = (n) => '[data-sq="' + n + '"]';
  const snap = async (name) => {
    await p.waitForTimeout(320);
    await p.screenshot({ path: ".build/" + name + ".png", scale: "css" });
  };
  const center = async (s) => {
    const box = await p.locator(s).boundingBox();
    return {
      x: Math.round(box.x + box.width / 2),
      y: Math.round(box.y + box.height / 2),
    };
  };
  const io = async (name) =>
    app.evaluate(
      ({ dialog }, file) => {
        dialog.showSaveDialog = async () => ({
          canceled: false,
          filePath: file,
        });
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [file],
        });
      },
      path.join(dir, name),
    );
  const pixels = async (id) =>
    p.evaluate((id) => {
      const c = document.getElementById(id);
      return c
        .getContext("2d")
        .getImageData(0, 0, c.width, c.height)
        .data.reduce((s, v, i) => s + (i % 4 === 3 && v > 0 ? 1 : 0), 0);
    }, id);
  await p.waitForSelector("#board .piece");
  await click("#lessonTools");
  await text("载入课堂示例");
  await p.waitForSelector(".variation summary");
  await key("PageDown");
  await key("PageDown");
  await key("PageDown");
  await key("PageDown");
  await click("#teach");
  await p.waitForSelector("#classBar:visible");
  await p.waitForTimeout(450);
  await click("#layout-text");
  await snap("classSample");
  const old = await p.locator("aside").boundingBox();
  const grip = await center("#widthGrip");
  await p.mouse.move(grip.x, grip.y);
  await p.mouse.down();
  await p.mouse.move(grip.x - 65, grip.y, { steps: 8 });
  await p.mouse.up();
  assert.ok((await p.locator("aside").boundingBox()).width > old.width);
  await key("F11");
  await p.waitForSelector("#teach:visible");
  await p.waitForTimeout(400);
  await click("#new");
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true });
  async function touch(a, b) {
    for (const [type, touchPoints] of [
      ["touchStart", [a]],
      ["touchMove", [b]],
      ["touchEnd", []],
    ])
      await cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    await p.waitForTimeout(100);
  }
  await click("#t-arrow");
  await touch(await center(sq("d2")), await center(sq("d4")));
  assert.ok((await pixels("shapes")) > 1000);
  await click("#t-pen");
  async function stylus(a, b) {
    for (let i = 0; i <= 21; i++) {
      const type =
        i === 0 ? "mousePressed" : i === 21 ? "mouseReleased" : "mouseMoved";
      const t = Math.min(1, i / 20);
      await cdp.send("Input.dispatchMouseEvent", {
        type,
        pointerType: "pen",
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        button: "left",
        buttons: i === 21 ? 0 : 1,
        clickCount: 1,
      });
    }
  }
  await stylus(await center(sq("a5")), await center(sq("g5")));
  const total = await pixels("ink");
  assert.ok(total > 1000);
  await click("#t-eraser");
  await stylus(await center(sq("d4")), await center(sq("d6")));
  const left = await pixels("ink");
  assert.ok(left > 0 && left < total);
  await click("#t-move");
  await touch(await center(sq("e2")), await center(sq("e4")));
  assert.match(await p.inputValue("#fen"), / b KQkq e3 /);
  await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: false });
  console.log("讲义栏调宽、模拟触屏画箭头和拖棋、模拟触控笔手写和局部擦除通过");
  const handle = await center("#handle");
  await p.mouse.move(handle.x, handle.y);
  await p.mouse.down();
  await p.mouse.move(600, 886, { steps: 8 });
  await p.mouse.up();
  assert.equal(await p.getAttribute("body", "data-dock"), "bottom");
  await click("#moreTools");
  await text("锁定位置");
  await click("#moreTools");
  await text("折叠工具栏");
  assert.ok(await p.isHidden("#t-move"));
  await click("#moreTools");
  await click("#moreTools");
  await text("解锁位置");
  await click("#moreTools");
  await text("横向 / 纵向");
  await click("#lessonTools");
  await text("自定义快捷键");
  await click('#keys .row:has-text("手写") button');
  await key("J");
  await click("#actions .primary");
  await key("J");
  assert.equal(await p.getAttribute("body", "data-tool"), "pen");
  await click("#lessonTools");
  await text("自定义快捷键");
  await text("恢复默认");
  await key("Escape");
  await click("#edit");
  await click("#clear");
  await click('[data-tool="Q"]');
  await click(sq("d4"));
  await click("#t-circle");
  await click(sq("d4"));
  await io("presentation.crpos");
  await key("Control+s");
  await p.waitForFunction(() =>
    document.querySelector("#toast").textContent.includes(".crpos"),
  );
  await click("#cancelEdit");
  await click("#open");
  await p.waitForSelector("#editor:visible");
  assert.equal(await p.inputValue("#fen"), "8/8/8/8/3Q4/8/8/8 w - - 0 1");
  assert.ok((await pixels("shapes")) > 1000);
  await click("#cancelEdit");
  console.log("工具栏吸附锁定折叠、按键重绑、非标准摆棋标记保存和重开通过");
  await io("source.pgn");
  await key("Control+s");
  await p.waitForFunction(
    () => !document.querySelector("#name").textContent.includes("*"),
  );
  const orig = fs.readFileSync(path.join(dir, "source.pgn"), "utf8");
  await key("F11");
  await p.waitForSelector("#classBar:visible");
  await p.waitForTimeout(440);
  await click(sq("c7"));
  await click(sq("c5"));
  await key("Control+s");
  await p.waitForFunction(() =>
    document.querySelector("#toast").textContent.includes("新文件名"),
  );
  await io("separate.pgn");
  await click("#exitClass");
  await text("另存副本");
  await p.waitForSelector("#teach:visible");
  assert.equal(fs.readFileSync(path.join(dir, "source.pgn"), "utf8"), orig);
  assert.match(fs.readFileSync(path.join(dir, "separate.pgn"), "utf8"), /c5/);
  assert.ok(!(await p.inputValue("#fen")).includes(" c6 "));
  assert.deepEqual(errors, []);
  console.log("覆盖保护、课堂另存独立文件、还原上课前进度通过");
} catch (e) {
  if (p) await p.screenshot({ path: ".build/inputErr.png", scale: "css" });
  throw e;
} finally {
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  await app.close().catch(() => {});
}
