import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
const version = JSON.parse(fs.readFileSync("package.json")).version;
const dir = fs.mkdtempSync(path.resolve(".build/continuity-"));
for (const round of [0, 1]) {
  const app = await electron.launch({
    executablePath: path.resolve(
      "release/静雅棋境-" + version + "/静雅棋境.exe",
    ),
    env: { ...process.env, JY_TEST_DIR: dir },
  });
  try {
    const p = await app.firstWindow(),
      errors = [];
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.on("dialog", async (d) => {
      console.log(d.message().slice(0, 100));
      await d.accept();
    });
    await p.context().setOffline(true);
    await p.click("#tacticsTab");
    await p.waitForSelector(".puzzle");
    const lecture = (a) => p.click('#lecture [data-do="' + a + '"]');
    const cmd = (a) => p.click('[data-act="' + a + '"]');
    await cmd("lecture");
    if (!round) {
      await lecture("overview");
      await p.click('#lecture [data-go="0"]');
      await lecture("shortcuts");
      await p.fill('#lecture [data-binding="next"]', "F5");
      await p.click("#lecture [data-save]");
      await p.keyboard.press("F5");
      assert.match(await p.textContent("#lecture .top7 b"), /^2 /);
      await lecture("prev");
      await p.click("#lecture [data-square=d3]");
      await p.click("#lecture [data-square=e2]");
      await lecture("answer");
      await lecture("saveClass");
      assert.ok(
        await p.evaluate(
          () => JSON.parse(localStorage.jySession200).list[0].state.at === 1,
        ),
      );
      await lecture("close");
      await lecture("leave");
    } else {
      await lecture("resumeClass");
      await p.waitForFunction(() =>
        document.querySelector("#lecture .state7").textContent.includes("正确"),
      );
      assert.equal(await p.locator("#lecture .key7").count(), 0);
      await lecture("reset");
      await lecture("compare");
      await lecture("dualEval");
      await p.waitForFunction(
        () =>
          document
            .querySelector("#lecture .state7")
            .textContent.includes(" / B "),
        null,
        { timeout: 15000 },
      );
      await lecture("back");
      await lecture("close");
      if (await p.locator("#exitLesson").count()) await lecture("leave");
      await cmd("care");
      const care = (k) => p.click('#care10 [data-do="' + k + '"]');
      await care("update");
      await care("toggleOffline");
      await p.waitForFunction(() =>
        document
          .querySelector("[data-do=toggleOffline]")
          .textContent.includes("解除"),
      );
      assert.equal(
        await p.evaluate(async () => {
          try {
            await desk.care("checkVersion");
            return false;
          } catch (e) {
            return e.message.includes("Offline lock");
          }
        }),
        true,
      );
      await care("toggleOffline");
      await care("tasks");
      await p.waitForSelector("#queue200");
      await care("exit");
      await cmd("forge");
      const act = (a) => p.click('#forge [data-do="' + a + '"]');
      await act("tab:courses");
      for (const group of [0, 1]) {
        await p
          .locator('#forge [data-do="samples:' + group + '"]')
          .evaluate((el) => (el.closest("details").open = true));
        await act("samples:" + group);
        await p.waitForFunction(
          (n) => document.querySelector("#course9").options.length === 3 + n,
          group,
        );
      }
      const doc = await p.evaluate(() => JSON.parse(localStorage.jyCourses094));
      assert.equal(
        doc.courses
          .slice(-2)
          .flatMap((c) => c.units.flatMap((u) => u.sets.flat())).length,
        84,
      );
      await act("teach:0");
      await p.waitForSelector("#lecture");
      await lecture("close");
      await act("paper:2");
      await p.waitForSelector("#sheet090 .slot");
      await p.click("#sheet090 [data-sheet=exit]");
      await act("exit");
      const ids = doc.courses.at(-1).units[0].sets[0];
      const data = await p.evaluate(
        (ids) =>
          desk.bank("previewExport", {
            query: { category: "basket", ids },
            include: { notes: false, hints: false, tags: false },
            name: "Demo",
          }),
        ids,
      );
      assert.equal(data.total, 1);
      assert.equal(data.sample[0].questions[0].notes, "");
      assert.equal(data.sample[0].tags, "");
    }
    assert.deepEqual(errors, []);
    console.log("Offline classroom and course checks passed", round);
  } finally {
    await app.close();
  }
}
