import { _electron } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const dir = fs.mkdtempSync(path.resolve(".build/scan-flow-"));
const app = await _electron.launch({
  executablePath: path.resolve("release/静雅棋境-" + version + "/静雅棋境.exe"),
  env: { ...process.env, JY_TEST_DIR: dir },
});
try {
  const p = await app.firstWindow(),
    errors = [];
  p.setDefaultTimeout(12500);
  p.on("dialog", (d) => d.accept());
  p.on("pageerror", (e) => errors.push(e.message));
  await p.context().setOffline(true);
  await p.waitForSelector("#board .piece");
  const file = path.join(dir, "board.png");
  await p.locator("#board").screenshot({ path: file });
  await p.click("#tacticsTab");
  await p.click("[data-act=materials]");
  const act = (k) => p.click('#materials [data-do="' + k + '"]');
  await p.waitForSelector("#pages091 [data-do=report]");
  await p.setInputFiles("#files091", file);
  await p.waitForSelector("#board091 svg");
  const fen = await p.inputValue("[data-k=fen]");
  console.log("Read", fen);
  assert.equal(
    fen.split(" ")[0],
    "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR",
  );
  await p.fill("[data-k=answer]", "e4 e5");
  await p.check("#confirm091");
  await act("flip");
  assert.ok(!(await p.isChecked("#confirm091")));
  await act("flip");
  assert.equal(await p.inputValue("[data-k=fen]"), fen);
  await p.selectOption("#piece091", ".");
  await p.click('#board091 [data-square="a2"]');
  await p.selectOption("#piece091", "P");
  await p.click('#board091 [data-square="a2"]');
  assert.equal(await p.inputValue("[data-k=fen]"), fen);
  await p.check("#confirm091");
  await act("commit");
  await p.waitForFunction(() =>
    document.querySelector("#report091").textContent.endsWith("1 / 0"),
  );
  const mine = () =>
    p.evaluate(async () => (await desk.tactics({ category: "mine" })).rows);
  assert.equal((await mine())[0].answer, "e4 e5");
  await act("risk");
  assert.equal(await p.locator('[data-do^="jump:"]').count(), 0);
  await act("undo");
  await p.waitForFunction(() =>
    document.querySelector("#report091").textContent.includes("撤销 / 保留"),
  );
  assert.equal((await mine()).length, 0);
  assert.equal(await p.locator('[data-do^="jump:"]').count(), 1);
  assert.ok(!(await p.isChecked("#confirm091")));
  await act("close");
  await p.click("[data-act=materials]");
  await p.waitForSelector("#board091 svg");
  assert.equal(await p.inputValue("[data-k=answer]"), "e4 e5");
  assert.ok(!(await p.isChecked("#confirm091")));
  await p.evaluate(async () => {
    const image = new File(
      [
        Uint8Array.from(
          atob(document.querySelector("#paper091 img").src.split(",")[1]),
          (c) => c.charCodeAt(0),
        ),
      ],
      "next.jpg",
      { type: "image/jpeg" },
    );
    for (let i = 0; i < 2; i++) {
      const data = new DataTransfer();
      data.items.add(image);
      document
        .querySelector("#materials")
        .dispatchEvent(new ClipboardEvent("paste", { clipboardData: data }));
    }
  });
  await p.waitForFunction(
    () => document.querySelectorAll(".page091").length === 3,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Screenshot, editing, flip, review, import, undo and reopen passed",
  );
} finally {
  await app.close();
}
