import { start, advance, here } from "./lecture-core.mjs";
import { parseBoardFen, makeBoardFen } from "chessops/fen";
export const keymap = {
  pageup: "prev",
  pagedown: "next",
  arrowup: "up",
  arrowdown: "down",
  arrowleft: "left",
  arrowright: "right",
  home: "home",
  end: "end",
  r: "reset",
  f: "flip",
  f11: "full",
  m: "tool:move",
  a: "tool:arrow",
  c: "tool:circle",
  p: "tool:pen",
  e: "tool:erase",
  l: "tool:laser",
  w: "white",
  h: "hint",
  mouse4: "prev",
  mouse5: "next",
};
export function bindings(mapping) {
  const out = { ...keymap };
  const entries = Object.entries(mapping);
  const used = new Set();
  for (const [action, key] of entries) {
    if (
      !Object.values(keymap).includes(action) ||
      typeof key !== "string" ||
      !/^(?:[a-z0-9]|f(?:[1-9]|1[0-2])|arrow(?:up|down|left|right)|home|end|pageup|pagedown|mouse[45])$/.test(
        key,
      ) ||
      used.has(key)
    )
      throw Error("快捷键无效或重复 / Invalid or duplicate shortcut");
    used.add(key);
    for (const original of Object.keys(out))
      if (out[original] === action) delete out[original];
  }
  for (const [action, key] of entries) {
    if (Object.hasOwn(out, key) && out[key] !== action)
      throw Error("快捷键冲突 / Shortcut conflict: " + key);
    out[key] = action;
  }
  return out;
}
export function syncInk(b) {
  if (!b.byMove) return;
  const key =
    "p:" +
    b.steps
      .slice(1, b.at + 1)
      .map((step) => step.uci)
      .join(" ");
  b.layers ??= {};
  if (b.layerKey === key) return;
  if (b.layerKey) b.layers[b.layerKey] = b.ink;
  b.layerKey = key;
  b.ink = b.layers[key] || [];
  b.undo = [];
  b.redo = [];
}
export function snapshotBoard(b) {
  const setup = b.mode === "setup";
  return {
    index: b.index,
    mode: b.mode,
    flip: b.flip,
    at: b.at,
    white: b.white,
    ink: b.ink,
    byMove: !!b.byMove,
    layers: b.layers,
    moves: b.steps.slice(1).map((x) => [x.uci, x.manual]),
    setup: setup ? makeBoardFen(here(b).pos.board) : null,
  };
}
export function recoverBoard(row, state) {
  const { mode, index, at, ink, moves } = state;
  if (
    !["quiz", "talk", "free", "show", "setup"].includes(mode) ||
    !Number.isInteger(index) ||
    index < 0 ||
    !Number.isInteger(at) ||
    at < 0 ||
    at > moves.length ||
    moves.length > 1000 ||
    !Array.isArray(ink)
  )
    throw Error("Invalid board");
  const b = start(row, mode === "setup" ? "free" : mode, "white", index);
  if (index >= b.count) throw Error("Missing question");
  for (const [uci, manual] of moves) advance(b, uci, !!manual);
  b.at = at;
  b.flip = !!state.flip;
  if (mode === "setup") {
    b.before = {
      ...b,
      steps: b.steps.map((s) => ({ ...s, pos: s.pos.clone() })),
    };
    here(b).pos.board = parseBoardFen(state.setup).unwrap();
    b.mode = mode;
  }
  const validate = (ink) =>
    ink.map(({ kind, points, color, opacity = 0.9, text }) => {
      if (
        !/^#[a-f0-9]{6}$/i.test(color) ||
        !Number.isFinite(+opacity) ||
        !Array.isArray(points) ||
        !points.length ||
        points.some(
          (p) =>
            !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite),
        )
      )
        throw Error("Invalid ink");
      return {
        kind,
        points,
        color,
        opacity: +opacity,
        text: String(text ?? ""),
      };
    });
  if (state.byMove) {
    b.byMove = true;
    b.layers = {};
    for (const [k, v] of Object.entries(state.layers || {})) {
      if (!/^p:[a-h1-8qrbn ]*$/.test(k)) throw Error("Invalid layer");
      b.layers[k] = validate(v);
    }
    syncInk(b);
  }
  b.ink = validate(ink);
  b.white = !!state.white;
  b.hint = b.show = false;
  return b;
}
export function saveClass(rows, current, saved, seen, later) {
  return {
    version: 1,
    time: Date.now(),
    current: rows.indexOf(current),
    list: rows.map((r) => ({
      id: r.id,
      fen: r.fen,
      answer: r.answer,
      body: r.body,
      seen: seen.has(r),
      later: later.has(r),
      state: saved.has(r) ? snapshotBoard(saved.get(r)) : null,
    })),
  };
}
export function recoverClass(data, available) {
  if (
    data.version !== 1 ||
    !data.list.length ||
    data.list.length > 200 ||
    !data.list[data.current]
  )
    throw Error("Invalid session");
  const byId = new Map(available.map((r) => [r.id, r])),
    saved = new Map(),
    seen = new Set(),
    later = new Set();
  const rows = data.list.map((x) => {
    const row = byId.get(x.id);
    if (
      !row ||
      row.fen !== x.fen ||
      row.answer !== x.answer ||
      row.body !== x.body
    )
      throw Error("题目缺失或已变动 / Missing or changed puzzle #" + x.id);
    if (x.state) saved.set(row, recoverBoard(row, x.state));
    if (x.seen) seen.add(row);
    if (x.later) later.add(row);
    return row;
  });
  return { rows, saved, seen, later, current: data.current };
}
