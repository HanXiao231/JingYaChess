import { _electron } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import * as core from "../src/lichess.mjs";
import bank from "../bank.cjs";
const root = fs.mkdtempSync(path.resolve(".build/private-bank-"));
const item = core.fromPGN("1. e4 (1. d4 d5) e5 *");
const puzzle = core.makeRecord({
  title: "课堂样题",
  source: "D:\\private\\student",
  private: "DO_NOT_EXPORT",
  tags: "opening",
  fen: item.fen,
  questions: [
    {
      root: item.root,
      zh: "试着开局",
      difficulty: 3,
      notes: "解析",
      hint: "占领中心",
      private: "DO_NOT_EXPORT",
    },
  ],
});
const clean = bank.rowsFrom(
  [{ body: JSON.stringify(puzzle), fen: item.fen, answer: puzzle.answer }],
  core,
);
const file = root + "/teacher.jybank";
fs.writeFileSync(
  file,
  bank.pack(
    { name: "Test", id: "teacher-123", version: 1, author: "Teacher" },
    clean,
  ),
);
const doc = bank.unpack(fs.readFileSync(file), core);
assert.doesNotMatch(JSON.stringify(doc), /private|DO_NOT_EXPORT|student/);
assert.equal(doc.items[0].item.questions[0].root.children.length, 2);
assert.equal(doc.items[0].item.questions[0].notes, "解析");
const app = await _electron.launch({
  executablePath: path.resolve("release/静雅棋境-1.10.0/静雅棋境.exe"),
  env: { ...process.env, JY_TEST_DIR: root },
});
try {
  const p = await app.firstWindow();
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  p.setDefaultTimeout(6500);
  await p.context().setOffline(true);
  await p.waitForSelector("#board .piece", { state: "attached" });
  await p.evaluate(() => {
    const input = document.createElement("input");
    input.type = "file";
    input.id = "dropTest";
    document.body.append(input);
  });
  await p.setInputFiles("#dropTest", file);
  await p.evaluate(() => {
    const d = new DataTransfer();
    d.items.add(document.querySelector("#dropTest").files[0]);
    window.dispatchEvent(
      new DragEvent("drop", {
        dataTransfer: d,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await p.click("[data-do=install]");
  await p.waitForSelector("#banks10 [data-bank=teacher-123]");
  await p.check("#banks10 [data-bank=teacher-123]");
  await p.click("#banks10 [data-do=apply]");
  await p.waitForSelector('[data-pid="1000000001"]');
  await p.click("[data-act=solve]");
  await p.waitForSelector("#solver");
  assert.deepEqual(errors, []);
  console.log(
    "Teacher prompts, notes, variations, privacy, drop, selection and solve passed",
  );
} finally {
  await app.close();
}
