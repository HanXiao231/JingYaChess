import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { Study, INITIAL_FEN } from "../src/game.mjs";
import {
  endNode,
  material,
  captured,
  position,
  lineFor,
  indexOpenings,
  terminal,
  format,
} from "../src/analysis-core.mjs";
import uci from "../engine.cjs";
const last = (pgn) => endNode(Study.load(pgn));
test("analysis POV, mate and legality", () => {
  const n = last("1. e4 *");
  const info = uci.parse(
    "info depth 22 multipv 2 score cp -38 pv c7c5 g1f3 c7c6",
  );
  const line = lineFor(n, info);
  assert.equal(format(line), "+0.38");
  assert.deepEqual(line.sans, ["c5", "Nf3"]);
  assert.equal(format(lineFor(n, { ...info, kind: "mate", value: 3 })), "−#3");
  assert.equal(format(terminal(last("1. f3 e5 2. g4 Qh4# 0-1"))), "−#0");
  assert.equal(
    uci.parse("info depth 12 score cp 1 lowerbound pv e2e4"),
    undefined,
  );
});
test("history and material including en passant, castling, ECO", () => {
  const n = last("1. e4 a6 2. e5 d5 3. exd6 *");
  assert.deepEqual(captured(n, "white"), ["pawn"]);
  assert.equal(material(n.pos), 1);
  const castle = last("1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O *");
  assert.match(position(castle), /e1g1$/);
  assert.match(
    indexOpenings(fs.readFileSync("openings/all.tsv", "utf8"))(castle).name,
    /Ruy Lopez/,
  );
});
test("missing UCI or malformed request handled", () => {
  let error;
  const e = new uci.Engine("missing-engine.exe", (x) => (error = x.error));
  assert.throws(() => e.request({ id: 1, position: INITIAL_FEN + "\nquit" }));
  e.request({ id: 2, position: INITIAL_FEN });
  assert.match(error, /未找到/);
  assert.equal(e.state, "off");
});
const file = path.resolve(
  ".build/sf19/stockfish/stockfish-windows-x86-64-universal.exe",
);
test(
  "live Stockfish supersession, memory and release",
  { skip: !fs.existsSync(file), timeout: 22000 },
  async () => {
    let engine,
      pid,
      replaced = false;
    try {
      await new Promise((resolve, reject) => {
        engine = new uci.Engine(file, (e) => {
          if (e.error) return reject(new Error(e.error));
          if (e.id === 1 && e.info && !replaced) {
            replaced = true;
            engine.request({ id: 2, position: INITIAL_FEN, depth: 18 });
            engine.request({
              id: 3,
              position: position(last("1. e4 *")),
              depth: 10,
              threads: 2,
              hash: 128,
              multi: 3,
              ms: 5000,
            });
          }
          if (e.done)
            e.id === 3 ? resolve() : reject(new Error("stale result"));
        });
        engine.request({
          id: 1,
          position: INITIAL_FEN,
          threads: 2,
          hash: 128,
          multi: 3,
          depth: 30,
          ms: 5000,
        });
        pid = engine.proc.pid;
      });
      assert.equal(engine.proc.pid, pid);
      console.log(
        "Stockfish WS MiB",
        execFileSync(
          "powershell.exe",
          [
            "-NoProfile",
            "-Command",
            "[Math]::Round((Get-Process -Id " + pid + ").WorkingSet64/1MB)",
          ],
          { windowsHide: true },
        )
          .toString()
          .trim(),
      );
    } finally {
      engine?.stop();
    }
    await new Promise((r) => setTimeout(r, 400));
    assert.throws(() => process.kill(pid, 0));
  },
);
