import { esc } from "./puzzle-editor.mjs";
import { diagram } from "./worksheet.mjs";
import { fenOf } from "./lecture-core.mjs";
import { prefs } from "./ui.mjs";

// Store marks in board coordinates so that layout and orientation are independent.
export function mark({ points, color, kind, text, opacity = 0.9 }, flip) {
  const path = points.map((p) => (flip ? p.map((x) => 800 - x) : p));
  const [x, y] = path[0],
    [u, v] = path.at(-1);
  let shape;
  const dist = Math.hypot(u - x, v - y);
  if (kind === "tick" || kind === "cross")
    return mark(
      {
        points,
        color,
        kind: "text",
        text: kind === "tick" ? "✓" : "✗",
        opacity,
      },
      flip,
    );
  if (kind === "text")
    shape = `<text x="${x}" y="${y + 14}" text-anchor="middle" font-size="44" font-weight="bold" stroke="white" stroke-width="3" paint-order="stroke" fill="${color}">${esc(text)}</text>`;
  else if (kind === "laser")
    shape = `<circle cx="${u}" cy="${v}" r="14" fill="${color}"/>`;
  else if (kind === "pen") shape = `<polyline points="${path.join(" ")}"/>`;
  else if (kind === "rect")
    shape = `<rect x="${Math.min(x, u)}" y="${Math.min(y, v)}" width="${Math.abs(x - u)}" height="${Math.abs(y - v)}"/>`;
  else if (kind === "circle" || dist < 14)
    shape = `<circle cx="${x}" cy="${y}" r="${Math.max(43, dist)}"/>`;
  else {
    const head = (a, b, c, d) =>
      `<path transform="translate(${a} ${b}) rotate(${(Math.atan2(b - d, a - c) * 180) / Math.PI})" d="M-23 -15L0 0L-23 15"/>`;
    const mx = (x + u) / 2 + (v - y) * 0.23,
      my = (y + v) / 2 - (u - x) * 0.23;
    const curve = kind === "curve";
    shape =
      `<path stroke-dasharray="${kind === "dash" ? "17 16" : "none"}" d="M${x} ${y} ${curve ? "Q" + mx + " " + my : "L"} ${u} ${v}"/>` +
      head(u, v, curve ? mx : x, curve ? my : y) +
      (kind === "both" ? head(x, y, u, v) : "");
  }
  return `<g stroke="${color}" stroke-linecap="round" stroke-linejoin="round" stroke-width="${kind === "pen" ? 6 : 9}" fill="none" opacity="${opacity}">${shape}</g>`;
}
export function edit(b, ink) {
  b.redo = [];
  (b.undo ??= []).push(b.ink);
  if (b.undo.length > 80) b.undo.shift();
  b.ink = ink;
}
export function undo(b, forward) {
  const src = forward ? b.redo : b.undo,
    dest = forward ? b.undo : b.redo;
  if (src?.length) {
    dest.push(b.ink);
    b.ink = src.pop();
  }
}
export function capture(el, b, tool, settings, activate) {
  const svg = el.querySelector(".ink");
  let item, id, base, offset, original;
  const point = (e) => {
    const r = el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top].map((n) =>
      Math.round(800 * (b.flip ? 1 - n / r.width : n / r.width)),
    );
  };
  const draw = () =>
    (svg.innerHTML = [...base, item]
      .filter(Boolean)
      .map((i) => mark(i, b.flip))
      .join(""));
  el.oncontextmenu = (e) => e.preventDefault();
  el.addEventListener("pointerdown", (e) => {
    if (id != null || !e.isPrimary) return;
    const kind = e.button === 2 ? "arrow" : tool;
    if (kind === "move") return;
    e.preventDefault();
    activate();
    const pt = point(e);
    base = b.ink;
    item = null;
    if (["erase", "copy", "shift"].includes(kind)) {
      let best = 55,
        index = -1;
      b.ink.forEach((m, i) => {
        const dist = Math.min(
          ...m.points.map(([x, y]) => Math.hypot(pt[0] - x, pt[1] - y)),
        );
        if (dist <= best) {
          best = dist;
          index = i;
        }
      });
      if (index < 0) return;
      if (kind !== "copy") base = base.filter((_, i) => i !== index);
      if (kind !== "erase") {
        original = b.ink[index];
        item = { ...original };
        offset = pt;
      }
    } else {
      item = { kind, ...settings, points: [pt, pt] };
    }
    id = e.pointerId;
    el.setPointerCapture(id);
    draw();
  });
  el.onpointermove = (e) => {
    if (id !== e.pointerId || !item) return;
    const pt = point(e);
    if (original)
      item.points = original.points.map((p) =>
        p.map((n, i) => n + pt[i] - offset[i]),
      );
    else if (item.kind === "pen") item.points.push(pt);
    else item.points[1] = pt;
    draw();
  };
  el.onpointercancel =
    el.onlostpointercapture =
    el.onpointerup =
      (e) => {
        if (id !== e.pointerId) return;
        if (e.type === "pointerup" && item?.kind !== "laser")
          edit(b, item ? [...base, item] : base);
        id = item = original = null;
        base = b.ink;
        draw();
      };
}
export function diagramSvg(b) {
  const raw = b.white
    ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="white"/></svg>'
    : diagram(
        { board: fenOf(b).split(" ")[0] },
        {
          orientation: b.flip ? "black" : "white",
          coords: false,
          style: prefs.style,
        },
      );
  const image = raw.replace(
    /<\/svg>$/,
    `<g transform="scale(.64)">${b.ink.map((m) => mark(m, b.flip)).join("")}</g></svg>`,
  );
  return image;
}
export async function saveDiagram(b) {
  const image = diagramSvg(b);
  return desk.saveSheet({
    format: "svg",
    teacher: true,
    html: "",
    bytes: new TextEncoder().encode(image),
  });
}
