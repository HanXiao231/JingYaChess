import { _electron } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const dir = fs.mkdtempSync(path.resolve(".build/portable-"));
const exe = path.resolve("release/静雅棋境-" + version + "/静雅棋境.exe");
let root;
for (const step of [0, 1, 2]) {
  const app = await _electron.launch({
    executablePath: step===0&&process.env.JY_LEGACY_EXE?process.env.JY_LEGACY_EXE:exe,
    env: { ...process.env, JY_TEST_DIR: dir },
  });
  try {
    const p = await app.firstWindow();
    p.setDefaultTimeout(7500);
    p.on("pageerror", (e) => console.error(e.message));
    let handled = Promise.resolve();
    p.on("dialog", (d) => {
      handled = d.accept();
    });
    await p.waitForSelector(
      "#files .activeFile, #modal[open] #actions .primary",
    );
    if (await p.isVisible("#modal[open]")) await p.click("#actions .primary");
    await p.waitForSelector("#files .activeFile");
    await p.click("#tacticsTab");
    await p.waitForSelector("[data-pick]");
    const care = (k, q) => p.evaluate(([k, q]) => desk.care(k, q), [k, q]);
    const info = await care("info");
    const action = (k) => p.click('#care10 [data-do="' + k + '"]');
    if (step === 0) {
      await p.evaluate(() => (localStorage.boardStyles1 = "[]"));
      await p.locator("[data-pick]").first().check();
      await p.click("[data-act=addPicked]");
      await p.waitForSelector('[data-act=sets]:has-text(" · 1")');
      await app.evaluate(({ dialog }, dir) => {
        dialog.showOpenDialog = async () => ({ filePaths: [dir] });
      }, dir);
      await p.click("[data-act=care]");
      await action("snapshot");
      await p.waitForSelector('#care10 output:has-text("JY-backup-")');
      const snap = path.join(
        dir,
        fs.readdirSync(dir).find((n) => n.startsWith("JY-backup-")),
      );
      await app.evaluate(
        ({ dialog }, [snap, dir]) => {
          let inputs = [snap, dir];
          dialog.showOpenDialog = async () => ({ filePaths: [inputs.shift()] });
        },
        [snap, dir],
      );
      await action("previewProfile");
      await p.click("dialog[open] button[value=yes]");
      await p.waitForFunction(
        async () => (await desk.care("info")).profile.pending,
      );
      root = info.profile.root;
    } else if (step === 1) {
      assert.notEqual(info.profile.root, root);
      assert.equal(await p.evaluate(() => localStorage.boardStyles1), "[]");
      assert.match(await p.innerText("[data-act=sets]"), /1$/);
      await care("rollback");
    } else assert.equal(info.profile.root, root);
    await p.waitForTimeout(350);
    await handled;
    console.log("Verified profile", step);
  } finally {
    await app.close();
  }
}
