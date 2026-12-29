// Exercise the packaged application at different display scales using an isolated test copy.
import { _electron as electron } from "playwright-core";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const exe = path.resolve(
  process.env.CHESS_EXE || "release/静雅棋境-" + version + "/静雅棋境.exe",
);
const base = fs.mkdtempSync(path.resolve(".build/qa-"));
const mode = process.env.JY_QA || "full";
console.log("QA", base, mode);
async function run(scale, width, height) {
  const dir = path.join(base, "data" + scale);
  const app = await electron.launch({
    executablePath: exe,
    args: ["--force-device-scale-factor=" + scale],
    env: { ...process.env, JY_TEST_DIR: dir },
    timeout: 25000,
  });
  const p = await app.firstWindow();
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  const metrics = async () =>
    await app.evaluate(({ app }) =>
      Math.round(
        app.getAppMetrics().reduce((n, p) => n + p.memory.privateBytes, 0) /
          1024,
      ),
    );
  const parentPid = await app.evaluate(() => process.pid);
  const engine = () =>
    JSON.parse(
      execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-Command",
          "$p=@(Get-CimInstance Win32_Process -Filter 'ParentProcessId=" +
            parentPid +
            "'|Where-Object {$_.Name -like 'stockfish*'});@{count=$p.Count;MiB=[math]::Round(($p|Measure-Object PrivatePageCount -Sum).Sum/1MB)}|ConvertTo-Json -Compress",
        ],
        { windowsHide: true, encoding: "utf8" },
      ),
    );
  p.setDefaultTimeout(7000);
  const click = (s) => p.click(s);
  const snap = async (name) =>
    p.screenshot({
      path: base + "/" + name + "-" + scale + ".png",
      scale: "css",
    });
  const inspect = async (selectors) =>
    p.evaluate(
      (selectors) =>
        selectors
          .map((s) => {
            const el = document.querySelector(s);
            if (!el) return "missing " + s;
            const r = el.getBoundingClientRect();
            const hit = document.elementFromPoint(
              r.left + r.width / 2,
              r.top + r.height / 2,
            );
            return r.x < -1 ||
              r.y < -1 ||
              r.right > innerWidth + 1 ||
              r.bottom > innerHeight + 1 ||
              !r.width ||
              !r.height ||
              !el.contains(hit)
              ? s +
                  " hidden " +
                  JSON.stringify([r.x, r.y, r.width, r.height, hit?.id])
              : null;
          })
          .filter(Boolean),
      selectors,
    );
  try {
    await p.context().setOffline(true);
    await app.evaluate(
      ({ BrowserWindow }, size) =>
        BrowserWindow.getAllWindows()[0].setSize(...size),
      [width, height],
    );
    await p.waitForSelector("[data-sq=e2]");
    await p.waitForTimeout(700);
    const res = await p.evaluate(() => [
      innerWidth,
      innerHeight,
      devicePixelRatio,
      navigator.onLine,
    ]);
    assert.equal(res[3], false);
    assert.ok(Math.abs(res[2] - scale) < 0.02);
    console.log("display", res, "idle private MiB", await metrics());
    if (scale === 1) assert.equal(engine().count, 0);
    const checks = await inspect([
      "#new",
      "#open",
      "#save",
      "#teach",
      "#settings",
      "#bookSave",
      "#reviewTab",
      "#engineTab",
      "#scan",
      "#copy",
      "#export",
      "#paste",
      "#flip",
      "[data-sq=a1]",
      "[data-sq=h8]",
    ]);
    if (checks.length) console.log("layout", checks);
    await snap("main");
    await click("[data-sq=e2]");
    await click("[data-sq=e4]");
    await p.waitForTimeout(350);
    const normal = await metrics();
    console.log("move private MiB", normal);
    if (mode === "bare") {
      await click("#engineTab");
      await p.waitForFunction(() =>
        document.querySelector("#toast").textContent.includes("未找到"),
      );
      assert.ok(!(await p.isVisible("#enginePanel")));
      assert.equal(await p.evaluate(() => desk.scanModel()), null);
      await click("[data-sq=e7]");
      await click("[data-sq=e5]");
      assert.match(await p.inputValue("#fen"), / w KQkq e6/);
      assert.deepEqual(checks, []);
      console.log("offline without both optional folders OK");
      return;
    }
    assert.ok(
      await p.evaluate(
        async () => !!(await desk.scanModel())?.templates?.length,
      ),
    );
    await click("#settings");
    const theme = async (name) => {
      await p.selectOption("#appearance", name);
      await p.waitForTimeout(110);
    };
    const color = () =>
      p.evaluate(() =>
        getComputedStyle(document.documentElement).getPropertyValue("--light"),
      );
    const before = await color();
    for (const [scheme, expected] of [
      ["dark", "dark"],
      ["light", "light"],
      ["navy", "navy"],
      ["warm", "warm"],
    ]) {
      await theme(scheme);
      assert.equal(await p.getAttribute("html", "data-appearance"), expected);
      assert.equal(await color(), before);
    }
    await theme("auto");
    for (const colorScheme of ["dark", "light"]) {
      await p.emulateMedia({ colorScheme });
      await p.waitForFunction(
        (s) => document.documentElement.dataset.appearance === s,
        colorScheme,
      );
    }
    await theme(scale === 1 ? "light" : scale === 1.25 ? "warm" : "navy");
    await click("#actions .primary");
    await snap("appearance");
    await click("#engineTab");
    await p.waitForSelector("#pvLines .pv:nth-child(3)");
    await p.waitForTimeout(750);
    const appMB = await metrics();
    if (scale === 1) {
      const engineMB = engine();
      assert.equal(engineMB.count, 1);
      console.log(
        "balanced private MiB",
        appMB,
        engineMB,
        appMB + engineMB.MiB,
      );
    }
    await snap("engine");
    const engineChecks = await inspect([
      "#engineGear",
      "#stopEngine",
      "#pauseEngine",
      "#back",
      "#first",
      "#reviewTab",
    ]);
    if (engineChecks.length) console.log("engine layout", engineChecks);
    await click("#stopEngine");
    if (scale === 1) {
      await p.waitForTimeout(900);
      assert.equal(engine().count, 0);
      console.log("after stop private MiB", await metrics());
    }
    await click("#edit");
    await snap("edit");
    const editChecks = await inspect([
      "#apply",
      "#cancelEdit",
      "#moveTool",
      "#turn",
      "#ep",
    ]);
    if (editChecks.length) console.log("edit layout", editChecks);
    await click("#cancelEdit");
    await p.keyboard.press("F11");
    await p.waitForSelector("body.teaching");
    await p.keyboard.press("2");
    await p.waitForTimeout(300);
    await snap("class");
    await p.keyboard.press("F11");
    await p.waitForSelector("body:not(.teaching)");
    assert.deepEqual(errors, []);
    assert.deepEqual([...checks, ...engineChecks, ...editChecks], []);
    console.log("offline QA OK", scale);
  } catch (e) {
    await snap("error").catch(() => {});
    throw e;
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
    await app.close().catch(() => {});
  }
}
for (const args of mode === "full"
  ? [
      [1, 1320, 900],
      [1.25, 1024, 700],
      [1.5, 850, 560],
    ]
  : [[1, 1100, 720]])
  await run(...args);
