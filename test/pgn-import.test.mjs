import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFile, decodeFile } from "../src/pgn-import.mjs";
import { Study } from "../src/game.mjs";
import { paths } from "../pgn-ipc.cjs";
import path from "node:path";
test("PGN keeps headers, Unicode comments, variations, NAG and non-standard starts", () => {
  const a =
    '[Event "教案"]\n[Site "Tianjin"]\n[Date "2026.12.31"]\n[White "John"]\n[Black "王"]\n[Result "1-0"]\n\n1.e4!! {main\n\n[Event "inside"]} (1.d4?! d5) c5 1-0';
  const b = '[SetUp "1"]\n[FEN "8/8/8/8/2k5/8/3K4/R7 w - - 0 1"]\n\n1. Ra4+ *';
  const data = parseFile((a + "\n" + b).replaceAll("\n", "\r\n"), "教学.PGN");
  assert.deepEqual(data.errors, []);
  assert.equal(data.book.chapters.length, 2);
  const [x, y] = data.book.chapters;
  assert.equal(x.name, "John vs 王");
  assert.match(x.pgn, /inside/);
  assert.match(x.pgn, /\$3/);
  assert.match(x.pgn, /\$6/);
  const study = Study.load(x.pgn);
  assert.equal(study.headers.get("Result"), "1-0");
  assert.equal(study.headers.get("Date"), "2026.12.31");
  assert.equal(study.headers.get("Site"), "Tianjin");
  assert.equal(study.root.children.length, 2);
  assert.match(y.pgn, /FEN/);
  assert.equal(Study.load(y.pgn).root.children.length, 1);
});
test("Keep valid games on both sides of illegal moves and report game number", () => {
  const data = parseFile(
    '1. c4 *\n\n[Event "Bad"]\n\n1. e5 *\n\n1. d4 *',
    "a.pgn",
  );
  assert.equal(data.book.chapters.length, 2);
  assert.match(data.errors[0], /^#2/);
  assert.throws(() => parseFile("", "b.pgn"));
  assert.equal(parseFile("nonsense", "b.pgn").book.chapters.length, 0);
});
test("Decode GBK, UTF-8 with BOM and UTF-16LE", () => {
  assert.equal(decodeFile([0xd6, 0xd0, 0xce, 0xc4]), "中文");
  for (const enc of ["utf8", "utf16le"])
    assert.equal(decodeFile(Buffer.from("\uFEFF棋谱", enc)), "棋谱");
});
test("Free setup is kept as a new draft, external books get a fresh identity", () => {
  const draft = parseFile("8/8/8/8/3Q4/8/8/8 w - - 0 1", "a.fen").book
    .chapters[0];
  assert.ok(draft.draft);
  assert(draft.edited);
  const book = {
    id: "foo",
    title: "A",
    index: 0,
    chapters: [{ pgn: "1. c4 *" }],
  };
  assert.equal(
    parseFile(JSON.stringify({ version: 1, book }), "a.jyq").book.id,
    undefined,
  );
});
test("Handle local PGN arguments only", () => {
  const p = path.resolve("a b.PGN");
  assert.deepEqual(
    paths([
      "app",
      "--option",
      "relative.pgn",
      "https://test/a.pgn",
      p,
      p + ".txt",
      "//remote/test.pgn",
    ]),
    [p],
  );
});
