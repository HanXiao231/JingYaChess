import { _electron } from "playwright-core";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { zipSync } from "fflate";
import { hash } from "../care.cjs";
const dir = fs.mkdtempSync(path.resolve(".build/restart-"));
const executablePath = path.resolve("release/静雅棋境-1.10.0/静雅棋境.exe"),
  env = { ...process.env, JY_TEST_DIR: dir };
const start = async () => {
  const app = await _electron.launch({ executablePath, env });
  const p = await app.firstWindow();
  await p.context().setOffline(true);
  await p.waitForSelector("#board .piece", { state: "attached" });
  if (await p.isVisible("#modal[open]"))
    await p.locator("#modal button").last().click();
  await p.click("#tacticsTab", { timeout: 4000 });
  await p.waitForSelector("[data-act=care]");
  await app.evaluate(({ dialog }, dir) => {
    dialog.showOpenDialog = async (opt) => ({
      filePaths: [
        dir +
          "/" +
          (opt.filters[0].extensions[0] === "zip"
            ? "sample.zip"
            : opt.filters[0].extensions[0] === "txt"
              ? "SHA256.txt"
              : "sample.csv"),
      ],
    });
  }, dir);
  return { app, p };
};
fs.writeFileSync(
  dir + "/sample.zip",
  zipSync({ "check.txt": new Uint8Array([42]) }),
);
fs.writeFileSync(
  dir + "/SHA256.txt",
  hash(dir + "/sample.zip") + "  sample.zip",
);
fs.writeFileSync(
  dir + "/sample.csv",
  "abcde,rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1,e2e4 e7e5,1000,20,22,50,opening,https://lichess.org/abcde\n".repeat(
    3000,
  ),
);
const { app, p } = await start();
try {
  await promisify(execFile)(executablePath, [], {
    env,
    timeout: 7000,
    windowsHide: true,
  });
  assert.equal(await p.evaluate(() => desk.care("release")), "sample.zip");
  fs.appendFileSync(dir + "/sample.zip", "bad");
  await assert.rejects(
    p.evaluate(() => desk.care("release")),
    /mismatch/,
  );
  await p.evaluate(() => {
    window.run = desk.tactics({ op: "importSet", limit: 5000 });
  });
  for (let i = 0; i < 100; i++) {
    if ((await p.evaluate(() => desk.care("progress"))).scanned >= 250) break;
    await p.waitForTimeout(30);
  }
  await p.evaluate(() => desk.care("pause"));
  const j = await p.evaluate(() => desk.care("progress"));
  assert(j.paused && j.scanned >= 250 && j.running);
  const pid = await app.evaluate(() => process.pid);
  assert.equal(
    await app.evaluate(({ app }) => app.getPath("userData")),
    path.join(dir, "本地数据"),
  );
  process.kill(pid, "SIGKILL");
  await new Promise((r) =>
    app.process().exitCode !== null || app.process().signalCode
      ? r()
      : app.process().once("exit", r),
  );
} finally {
  await app.close().catch(() => {});
}
const again = await start();
try {
  const info = await again.p.evaluate(() => desk.care("info"));
  console.log(info.interrupted, info.checkpoint);
  assert(info.interrupted && info.checkpoint >= 250);
  const end = await again.p.evaluate(() =>
    desk.tactics({ op: "importSet", limit: 5000 }),
  );
  assert.equal(end.added, 0);
  assert.equal(end.scanned, 3000);
  assert.equal(
    (await again.p.evaluate(() => desk.care("progress"))).skip,
    info.checkpoint,
  );
  console.log(
    "Second instance, ZIP validation and interrupted import passed",
    info.checkpoint,
    end,
  );
} finally {
  await again.app.close();
}
