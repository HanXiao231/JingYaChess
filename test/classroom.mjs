import { _electron as electron } from "playwright-core";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
const exe = path.resolve(
  process.env.CHESS_EXE || "release/静雅棋境-1.10.0/静雅棋境.exe",
);
const dir = fs.mkdtempSync(path.resolve(".build/lesson-"));
process.env.JY_TEST_DIR = fs.mkdtempSync(path.resolve(".build/test-"));
const app = await electron.launch({ executablePath: exe, timeout: 18000 });
let p;
try {
  p = await app.firstWindow();
  p.setDefaultTimeout(3600);
  const errors = [];
  p.on("pageerror", (e) => {
    console.log(e);
    errors.push(e.message);
  });
  const key = (k) => p.keyboard.press(k),
    click = (sel) => p.click(sel),
    sq = (n) => '[data-sq="' + n + '"]';
  const snap = async (name) => {
    await p.waitForTimeout(270);
    await p.screenshot({ path: ".build/" + name + ".png", scale: "css" });
  };
  const fen = () => p.inputValue("#fen");
  const center = async (s) => {
    const box = await p.locator(s).boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  const stroke = async (a, b, button = "left") => {
    await p.mouse.move(...(await center(sq(a))));
    await p.mouse.down({ button });
    await p.mouse.move(...(await center(sq(b))), { steps: 8 });
    await p.mouse.up({ button });
  };
  const inked = async (id) =>
    p.evaluate((id) => {
      const c = document.getElementById(id);
      return c
        .getContext("2d")
        .getImageData(0, 0, c.width, c.height)
        .data.some((v, i) => i % 4 === 3 && v);
    }, id);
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
  await p.waitForSelector("#board .piece");
  await click(".empty button");
  await p.waitForSelector(".variation summary");
  await key("ArrowRight");
  await key("ArrowRight");
  await key("ArrowRight");
  await key("ArrowRight");
  const original = await fen();
  await stroke("f1", "c4", "right");
  assert.ok(await inked("shapes"));
  await p.keyboard.down("Shift");
  await p.click(sq("f7"), { button: "right" });
  await p.keyboard.up("Shift");
  await click("#t-shade");
  await click(sq("d5"));
  await click("#t-pen");
  await stroke("a4", "c6");
  assert.ok(await inked("ink"));
  await key("Control+z");
  assert.ok(!(await inked("ink")));
  await key("Control+y");
  assert.ok(await inked("ink"));
  await click("#t-move");
  await key("ArrowLeft");
  assert.ok(!(await inked("ink")));
  assert.ok(!(await inked("shapes")));
  await key("ArrowRight");
  assert.ok(await inked("ink"));
  assert.ok(await inked("shapes"));
  await key("Control+Shift+b");
  await key("Control+b");
  await p.fill("#bookmarkText", "展开双翼");
  await click("#actions .primary");
  await click("#lessonTools");
  await p.getByText("编辑本步讲义", { exact: true }).click();
  await p.fill(
    "#note",
    "意大利开局\n\n① 控制中心\n② 快速出子\n③ 注意 f7 的弱点",
  );
  await click("#actions .primary");
  await io("teaching.pgn");
  await key("Control+s");
  await p.waitForFunction(
    () => !document.querySelector("#name").textContent.includes("*"),
  );
  const saved = fs.readFileSync(path.join(dir, "teaching.pgn"), "utf8");
  assert.match(saved, /\[%cal Gf1c4\]/);
  assert.match(saved, /\[%csl Gd5\]/);
  await click("#new");
  await click("#open");
  await p.waitForSelector(".variation summary");
  await key("Control+r");
  assert.equal(await fen(), original);
  assert.ok(await inked("ink"));
  console.log("标记、分层撤销重做、节点切换、书签讲义、PGN 复原通过");
  await click("#t-paper");
  await stroke("d7", "d4");
  assert.ok(await inked("paper"));
  await click("#t-move");
  await click("#layers");
  await click('[id="layer-paper-清空"]');
  assert.ok(!(await inked("paper")));
  await key("Escape");
  await click("#t-laser");
  await stroke("e4", "e6");
  assert.ok(await inked("laser"));
  await p.waitForTimeout(860);
  assert.equal(await inked("laser"), false);
  await click("#t-move");
  await io("diagram.png");
  await click("#picture");
  await p.fill("#caption", "白先 · 选择发展方向");
  await p.check("#mono");
  await p.selectOption("#direction", "black");
  await p.waitForFunction(
    () => document.querySelector("#preview").naturalWidth > 0,
  );
  await snap("pngDialog");
  await click("#actions .primary");
  await p.waitForFunction(() =>
    document.querySelector("#toast").textContent.includes("PNG"),
  );
  const png = fs.readFileSync(path.join(dir, "diagram.png"));
  assert.equal(png.readUInt32BE(16), 1600);
  assert.ok(png.readUInt32BE(20) > 1600);
  console.log("白板、激光笔消退、带题目的翻转黑白 PNG 通过");
  await key("F11");
  await p.waitForSelector("#classBar:visible");
  await p.waitForTimeout(520);
  assert.ok(
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].isFullScreen(),
    ),
  );
  await key("3");
  await p.waitForSelector("#handout:visible");
  assert.match(await p.innerText("#lessonText"), /控制中心/);
  await snap("teachText");
  await key("1");
  assert.equal(await p.isVisible("aside"), false);
  await key("2");
  await snap("teachScore");
  await stroke("d2", "d4");
  assert.notEqual(await fen(), original);
  await click("#classReturn");
  assert.equal(await fen(), original);
  await click("#clearAll");
  assert.equal(await inked("shapes"), false);
  await click("#exitClass");
  await p.getByText("还原原谱", { exact: true }).click();
  await p.waitForSelector("#teach:visible");
  await p.waitForTimeout(380);
  assert.equal(await fen(), original);
  assert.ok(await inked("shapes"));
  assert.equal(
    await p.locator(".branch button").getByText("d4", { exact: true }).count(),
    0,
  );
  console.log("真实全屏、三布局、教学起点和还原保护通过");
  await key("F11");
  await p.waitForSelector("#classBar:visible");
  await p.waitForTimeout(430);
  await stroke("d2", "d4");
  await click("#exitClass");
  await p.getByText("保留演示", { exact: true }).click();
  await p.waitForSelector("#teach:visible");
  await p.waitForTimeout(330);
  assert.notEqual(await fen(), original);
  assert.ok((await p.textContent("#name")).includes("*"));
  assert.equal(fs.readFileSync(path.join(dir, "teaching.pgn"), "utf8"), saved);
  assert.deepEqual(errors, []);
  console.log("课堂保留与原文件隔离通过");
} catch (e) {
  if (p) await p.screenshot({ path: ".build/classErr.png", scale: "css" });
  throw e;
} finally {
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
  await app.close().catch(() => {});
}
