import { _electron as electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const dir = fs.mkdtempSync(path.resolve(".build/gestures-")),
  exe =
    process.env.CHESS_EXE ||
    path.resolve("release/静雅棋境-1.10.0/静雅棋境.exe");
const ids = [
  1,
  2,
  3,
  4,
  72,
  75,
  95,
  ...Array.from({ length: 24 }, (_, i) => i + 6),
];
const errors = [];
for (const restart of [false, true]) {
  const app = await electron.launch({
    executablePath: exe,
    env: { ...process.env, JY_TEST_DIR: dir },
  });
  try {
    const p = await app.firstWindow();
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    p.setDefaultTimeout(4500);
    const click = (s) => p.click(s),
      card = (i) => '[data-pid="' + i + '"]',
      act = (a) => click('[data-act="' + a + '"]'),
      op = (a) => click('#solver [data-do="' + a + '"]');
    const ws = () => p.evaluate(() => desk.tactics({ op: "workspace" }));
    if (restart) {
      assert.deepEqual((await ws()).sets[0].ids, ids);
      console.log("Restart passed");
      continue;
    }
    await p.evaluate(
      (ids) =>
        desk.tactics({
          op: "workspace",
          body: {
            active: 0,
            sets: [
              { name: "A", ids, locks: [2] },
              { name: "B", ids: [1, 2], locks: [] },
            ],
            presets: [],
          },
        }),
      ids,
    );
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setSize(900, 610),
    );
    await p.evaluate(() =>
      localStorage.setItem(
        "tactics-filter",
        JSON.stringify({ filter: { min: 99999, max: 1, dev: 1, pop: 100 } }),
      ),
    );
    await p.reload();
    await click("#tacticsTab");
    await p.waitForSelector(card(1));
    await act("filters");
    assert.doesNotMatch(
      await p.textContent("#curate"),
      /题分|评分|最低好评|Rating/,
    );
    await click("#curate [data-do=exit]");

    for (const fraction of [1, 0.5]) {
      const y = await p.$eval(
        ".folders",
        (el, f) => {
          el.scrollTop = (el.scrollHeight - el.clientHeight) * f;
          return el.scrollTop;
        },
        fraction,
      );
      assert(y > 0);
      await p.evaluate(() =>
        document.querySelector("[data-folder=basket]").click(),
      );
      await p.waitForSelector(card(72));
      await click("#gamesTab");
      await click("#tacticsTab");
      assert.equal(await p.$eval(".folders", (x) => x.scrollTop), y);
    }
    console.log("Scroll restored");
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].setSize(1280, 850),
    );
    async function drag(a, b, hold = false, cancel = false) {
      const r = await p.locator(a).boundingBox(),
        t = b
          ? await p.locator(b).boundingBox()
          : { x: 3, y: 70, width: 1, height: 1 };
      await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
      await p.mouse.down();
      if (hold) await p.waitForTimeout(460);
      await p.mouse.move(
        t.x + t.width * (hold && r.x < t.x ? 0.85 : hold ? 0.15 : 0.5),
        t.y + t.height * (hold ? 0.3 : 0.5),
        { steps: 8 },
      );
      if (cancel) await p.keyboard.press("Escape");
      await p.mouse.up();
      await p.waitForTimeout(150);
    }
    const move = (a, b) =>
      drag("[data-square=" + a + "]", b && "[data-square=" + b + "]");
    await p.dblclick(card(1));
    await p.waitForSelector("#solver");
    await move("d3", null);
    await move("d3", "e5");
    await move("d3", "e2");
    assert.match(await p.textContent("#result082"), /^完成(?!.*分)/);
    await op("reset");
    await op("flip");
    await move("d3", "e2");
    assert.match(await p.textContent("#result082"), /完成/);
    await op("close");
    console.log("Drag and flip passed");
    for (const id of [75, 95]) {
      await p.locator(card(id)).scrollIntoViewIfNeeded();
      await click(card(id));
      await act("solve");
      await p.selectOption("#mode082", "show");
      if (id === 75) await move("e2", "e6");
      else {
        await move("c2", "h7");
        await move("g8", "h7");
        await move("g7", "g8");
      }
      assert.equal(
        await p
          .locator(id === 75 ? "[data-square=e2] svg" : "[data-square=g7] svg")
          .count(),
        0,
        await p.textContent("#result082"),
      );
      assert.equal(
        await p
          .locator("[data-square=" + (id === 75 ? "e6" : "g8") + "] svg")
          .count(),
        1,
        await p.textContent("#result082"),
      );
      await op("close");
    }
    await p.$eval("#puzzles", (e) => (e.scrollTop = 0));
    await drag(card(1), card(2), true, true);
    assert.deepEqual((await ws()).sets[0].ids, ids);
    await drag(card(1), card(2), true);
    assert.deepEqual((await ws()).sets[0].ids.slice(0, 2), [2, 1]);
    await drag(card(1), card(2), true);
    assert.deepEqual((await ws()).sets[0].ids, ids);
    await drag(card(1), card(2), true);
    ids.splice(0, 2, 2, 1);
    await act("list");
    await act("next");
    await p.waitForSelector(card(ids[24]));
    await p.locator(card(ids[24])).scrollIntoViewIfNeeded();
    await drag(card(ids[24]), card(ids[25]), true);
    assert.deepEqual((await ws()).sets[0].ids, ids);
    await drag(card(ids[25]), card(ids[24]), true);
    ids.splice(24, 2, ids[25], ids[24]);
    assert.deepEqual((await ws()).sets[0].ids, ids);
    await act("prev");
    await p.waitForSelector(card(1));
    await p.selectOption("#side080", "w");
    await p.waitForFunction(() => !document.querySelector('[data-pid="72"]'));
    await drag(card(1), card(2), true);
    ids.splice(0, 2, 1, 2);
    await p.selectOption("#side080", "");
    await p.waitForSelector(card(72));
    await drag(card(2), card(1), true);
    ids.splice(0, 2, 2, 1);
    const saved = await ws();
    assert.deepEqual(saved.sets[0].ids, ids);
    assert.deepEqual(saved.sets[0].locks, [2]);
    assert.deepEqual(saved.sets[1].ids, [1, 2]);
    await act("sets");
    assert.match(await p.textContent("#order083"), /#2.*#1/);
    await click("#curate [data-do=exit]");
    await act("sheet");
    assert.match(await p.textContent("#sheet090 .order:first-of-type"), /#2/);
    await click("[data-sheet=exit]");
    assert.deepEqual(errors, []);
  } finally {
    await app.close();
  }
}
