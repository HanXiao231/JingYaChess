import { Study, readFen, validate, makeFen } from "./game.mjs";
import { packPosition } from "./lesson.mjs";
export const limit = 100 * 1024 * 1024;
export function decodeFile(bytes) {
  const b = new Uint8Array(bytes);
  if (b[0] === 255 && b[1] === 254)
    return new TextDecoder("utf-16le").decode(b);
  if (b[0] === 254 && b[1] === 255)
    return new TextDecoder("utf-16be").decode(b);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return new TextDecoder("gb18030", { fatal: true }).decode(b);
  }
}
// Split at game boundaries only outside comments and variation trees.
export function* sections(text) {
  let buf = [],
    comment = false,
    depth = 0,
    moved = false,
    ended = false;
  for (const line of text.replace(/^\uFEFF/, "").split(/\r\n?|\n/)) {
    const header = !comment && /^\s*\[[\w+#:=-]+\s+"/.test(line);
    if (
      moved &&
      (header ||
        (!comment &&
          !depth &&
          (!line.trim() || ended) &&
          !line.trimStart().startsWith(";")))
    ) {
      yield buf.join("\n").trim();
      buf = [];
      moved = ended = false;
      depth = 0;
    }
    if (!buf.length && !line.trim()) continue;
    if (!comment && /^\s*[%;]/.test(line)) continue;
    buf.push(line);
    if (header && !/\]\s*\S/.test(line)) continue;
    let visible = "";
    const raw = header ? line.slice(line.lastIndexOf("]") + 1) : line;
    for (const c of raw) {
      if (comment) {
        if (c === "}") comment = false;
        continue;
      }
      if (c === ";") break;
      if (c === "{") {
        comment = true;
        continue;
      }
      if (c === "(") depth++;
      if (c === ")") depth = Math.max(0, depth - 1);
      if (!depth) visible += c;
    }
    if (visible.trim()) {
      moved = true;
      ended = /(?:^|\s)(?:1-0|0-1|1\/2-1\/2|\*)\s*$/.test(visible);
    }
  }
  if (buf.join("").trim()) yield buf.join("\n").trim();
}
export function parseFile(text, name, progress = () => {}, en = false) {
  const title = name.replace(/\.[^.]+$/, "") || name,
    ext = name.split(".").pop().toLowerCase();
  if (!text.trim() || text.includes("\0"))
    throw Error(en ? "Empty or binary file" : "文件为空或包含二进制数据");
  if (ext === "jyq") {
    const v = JSON.parse(text);
    if (v.version !== 1 || !v.book?.chapters?.length)
      throw Error(en ? "Invalid lesson" : "教案格式无效");
    delete v.book.id;
    return { book: v.book, errors: [], lesson: true };
  }
  const book = { title, index: 0, chapters: [] },
    errors = [];
  if (
    ext === "fen" ||
    (ext === "txt" && text.trim().split(/\s/)[0].split("/").length === 8)
  ) {
    const setup = readFen(text.trim()),
      { pos } = validate(setup);
    book.chapters.push({
      name: title,
      pgn: (pos ? new Study(pos) : new Study()).pgn(),
      ...(!pos
        ? {
            draft: packPosition(makeFen(setup), { shapes: [], ink: [] }),
            edited: true,
          }
        : {}),
    });
    return { book, errors };
  }
  let n = 0,
    chars = 0;
  for (const raw of sections(text)) {
    n++;
    chars += raw.length;
    if (n % 25 === 0 || raw.length > 100000)
      progress(Math.min(99, Math.floor((chars / text.length) * 100)), n);
    try {
      if (raw.length > 12 * 1024 * 1024)
        throw Error(en ? "Single game exceeds 12 MiB" : "单盘棋谱过长");
      const study = Study.load(raw);
      const h = study.headers,
        players = ["White", "Black"]
          .map((k) => h.get(k))
          .filter((x) => x && x !== "?")
          .join(" vs ");
      if (
        !study.root.children.length &&
        raw !== "*" &&
        !h.has("FEN") &&
        raw
          .replace(/^\s*\[[^\n]*\]\s*$/gm, "")
          .replace(/\{[^}]*\}/g, "")
          .trim()
          .replace(/^(?:1-0|0-1|1\/2-1\/2|\*)$/, "")
          .trim()
      )
        throw Error(en ? "No valid move" : "没有识别到有效走法");
      const label =
        players || (h.get("Event") !== "?" && h.get("Event")) || title;
      book.chapters.push({ name: label, pgn: study.pgn() });
    } catch (e) {
      errors.push("#" + n + " · " + e.message);
    }
  }
  if (!n) throw Error(en ? "No games found" : "没有找到棋谱");
  return { book, errors };
}
