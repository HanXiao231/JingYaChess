import { makeSquare, parseSquare } from "chessops/util";

export const palette = {
  G: "#16b671",
  R: "#f04444",
  B: "#2887f6",
  Y: "#ffc627",
};
export const emptyLayer = () => ({ shapes: [], ink: [] });
export const dataFor = (n) => (n.lesson ??= emptyLayer());
const square = (n) => Number.isInteger(n) && n >= 0 && n < 64;
const validStyle = (s) =>
  s &&
  Object.hasOwn(palette, s.color) &&
  Number.isFinite(s.width) &&
  s.width > 0 &&
  s.width <= 90 &&
  Number.isFinite(s.alpha) &&
  s.alpha >= 0 &&
  s.alpha <= 1;
// Custom tags carry lossless pen strokes and annotations alongside portable PGN tags.
function encode(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let bin = "";
  for (let i = 0; i < bytes.length; i += 8192)
    bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(bin);
}
function fromTag(str) {
  return JSON.parse(
    new TextDecoder().decode(
      Uint8Array.from(atob(str), (c) => c.charCodeAt(0)),
    ),
  );
}
function decode(str) {
  const raw = fromTag(str);
  const out = emptyLayer();
  if (!Array.isArray(raw.shapes) || !Array.isArray(raw.ink))
    throw Error("invalid layer");
  for (const s of raw.shapes) {
    if (
      validStyle(s) &&
      ["arrow", "circle", "shade"].includes(s.type) &&
      square(s.from) &&
      square(s.to)
    )
      out.shapes.push(s);
  }
  for (const s of raw.ink) {
    if (
      validStyle(s) &&
      Array.isArray(s.points) &&
      s.points.length &&
      s.points.every(
        (pt) =>
          Array.isArray(pt) &&
          pt.length === 2 &&
          pt.every((x) => Number.isFinite(x) && x >= 0 && x <= 800),
      )
    )
      out.ink.push(s);
  }
  if (typeof raw.bookmark === "string")
    out.bookmark = raw.bookmark.slice(0, 80);
  if (typeof raw.note === "string") out.note = raw.note.slice(0, 12000);
  if (raw.start === true) out.start = true;
  return out;
}
export const grades = [
  "精彩",
  "好棋",
  "最佳",
  "优秀",
  "正常",
  "可疑",
  "失误",
  "严重失误",
  "错失机会",
];
function validReview(r) {
  const score = (x) =>
    x &&
    ["mate", "cp"].includes(x.kind) &&
    Number.isInteger(x.score) &&
    Math.abs(x.score) <= 100000 &&
    Number.isInteger(x.depth) &&
    x.depth >= 0 &&
    x.depth <= 512 &&
    (x.gap === undefined || Number.isSafeInteger(x.gap)) &&
    Array.isArray(x.pv) &&
    x.pv.length <= 8 &&
    x.pv.every((s) => typeof s === "string" && s.length <= 18) &&
    [undefined, true].includes(x.terminal);
  return (
    r &&
    score(r.before) &&
    score(r.after) &&
    r.before.pv.length &&
    Number.isSafeInteger(r.run) &&
    typeof r.engine === "string" &&
    r.engine.length <= 100 &&
    (r.manual === undefined || grades.includes(r.manual))
  );
}
export function pack(comments, data, review) {
  if (review) comments = [...(comments || []), "[%jy4 " + encode(review) + "]"];
  if (
    !data ||
    (!data.shapes.length &&
      !data.ink.length &&
      !data.bookmark &&
      !data.note &&
      !data.start)
  )
    return comments;
  const tags = [];
  for (const [type, code] of [
    ["arrow", "cal"],
    ["shade", "csl"],
  ]) {
    const entries = data.shapes
      .filter((s) => s.type === type)
      .map(
        (s) =>
          s.color +
          makeSquare(s.from) +
          (type === "arrow" ? makeSquare(s.to) : ""),
      );
    if (entries.length) tags.push("[%" + code + " " + entries.join(",") + "]");
  }
  tags.push(
    "[%cr2 " +
      encode({
        shapes: data.shapes,
        ink: data.ink,
        bookmark: data.bookmark,
        note: data.note,
        start: data.start,
      }) +
      "]",
  );
  return [...(comments || []), tags.join(" ")];
}
export function unpack(node, comments) {
  if (!comments?.length) return comments;
  const shapes = [],
    rest = [];
  let own;
  for (let comment of comments) {
    comment = comment
      .replace(/\[%jy4 ([A-Za-z0-9+/=]+)\]/g, (all, value) => {
        if (node.parent && value.length <= 4096)
          try {
            const review = fromTag(value);
            if (validReview(review)) {
              node.review = review;
              return "";
            }
          } catch {}
        return all;
      })
      .replace(/\[%cr2 ([A-Za-z0-9+/=]+)\]/g, (all, value) => {
        try {
          own = decode(value);
          return "";
        } catch {
          return all;
        }
      })
      .replace(/\[%(cal|csl) ([^\]]+)\]/g, (all, code, raw) => {
        const list = raw.split(",").map((s) => s.trim());
        if (
          !list.every((s) =>
            (code === "cal"
              ? /^[GRBY][a-h][1-8][a-h][1-8]$/
              : /^[GRBY][a-h][1-8]$/
            ).test(s),
          )
        )
          return all;
        for (const s of list) {
          const from = parseSquare(s.slice(1, 3));
          shapes.push({
            type: code === "cal" ? "arrow" : "shade",
            color: s[0],
            from,
            to: code === "cal" ? parseSquare(s.slice(3)) : from,
            width: 11,
            alpha: 0.84,
          });
        }
        return "";
      })
      .trim();
    if (comment) rest.push(comment);
  }
  if (own || shapes.length) node.lesson = own || { shapes, ink: [] };
  return rest.length ? rest : undefined;
}
export function* nodes(study) {
  const stack = [study.root];
  while (stack.length) {
    const n = stack.pop();
    yield n;
    for (let i = n.children.length - 1; i >= 0; i--) stack.push(n.children[i]);
  }
}
export function pathOf(n) {
  const path = [];
  while (n.parent) {
    path.push(n.parent.children.indexOf(n));
    n = n.parent;
  }
  return path.reverse();
}
export function atPath(study, path) {
  return path.reduce((n, i) => n.children[i], study.root);
}
export function branchCopy(study) {
  const copy = study.constructor.load(study.pgn());
  const original = [...nodes(study)],
    cloned = [...nodes(copy)];
  if (original.length !== cloned.length)
    throw Error("无法完整复制棋谱，请检查变例");
  for (let i = 0; i < original.length; i++) {
    const a = original[i],
      b = cloned[i];
    if (a.choice) b.choice = b.children[a.children.indexOf(a.choice)];
    if (a.claimed) b.claimed = true;
  }
  copy.go(atPath(copy, pathOf(study.at)));
  return copy;
}
export function toggleShape(shapes, s) {
  const match = (item) =>
    item.from === s.from && item.to === s.to && item.type === s.type;
  const old = shapes.find(match),
    filtered = shapes.filter((item) => !match(item));
  if (!old || old.color !== s.color) filtered.push(s);
  return filtered;
}
export class History {
  undoStack = [];
  redoStack = [];
  change(layer, patch) {
    const before = {};
    for (const key in patch) before[key] = layer[key];
    Object.assign(layer, patch);
    this.undoStack.push({ before, after: patch });
    if (this.undoStack.length > 80) this.undoStack.shift();
    this.redoStack = [];
  }
  step(layer, redo = false, scope) {
    const src = redo ? this.redoStack : this.undoStack,
      dest = redo ? this.undoStack : this.redoStack;
    const idx = src.findLastIndex((x) => !scope || scope in x.before);
    if (idx < 0) return false;
    const item = src[idx];
    const keys = scope ? [scope] : Object.keys(item.before);
    const moved = { before: {}, after: {} };
    for (const key of keys) {
      layer[key] = redo ? item.after[key] : item.before[key];
      for (const name of ["before", "after"]) {
        moved[name][key] = item[name][key];
        delete item[name][key];
      }
    }
    if (!Object.keys(item.before).length) src.splice(idx, 1);
    dest.push(moved);
    return true;
  }
}
export function packPosition(fen, layer) {
  return JSON.stringify({
    format: "ChessRealm position 1",
    fen,
    layer: encode(layer),
  });
}
export function unpackPosition(text) {
  try {
    const { format, fen, layer } = JSON.parse(text);
    if (format !== "ChessRealm position 1" || typeof fen !== "string")
      throw Error();
    return { fen, layer: decode(layer) };
  } catch {
    throw Error("无法读取静雅棋境标注局面，请检查 .crpos 文件");
  }
}
