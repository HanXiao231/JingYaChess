import { palette, toggleShape, History, emptyLayer } from "./lesson.mjs";
import { $, toast } from "./ui.mjs";

export const center = (i, flip) => {
  const s = flip ? 63 - i : i;
  return [(s % 8) * 100 + 50, 750 - (s >> 3) * 100];
};
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function segmentDistance(p, a, b) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const t = Math.max(
    0,
    Math.min(
      1,
      ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1),
    ),
  );
  return distance(p, [a[0] + t * dx, a[1] + t * dy]);
}
// Separate competing arrows along the same ray without shifting their target squares.
export function renderShapes(ctx, shapes, flip, mono = false) {
  const groups = new Map();
  for (const s of shapes) {
    if (s.type !== "arrow") {
      renderShape(ctx, s, flip, mono);
      continue;
    }
    const [x, y] = center(s.from, flip),
      [u, v] = center(s.to, flip);
    const ray = s.from + ":" + Math.atan2(v - y, u - x).toFixed(5);
    if (!groups.has(ray)) groups.set(ray, []);
    groups.get(ray).push(s);
  }
  for (const group of groups.values()) {
    const gap = Math.min(24, 56 / Math.max(1, group.length - 1));
    group.forEach((s, i) =>
      renderShape(ctx, s, flip, mono, gap * (i - (group.length - 1) / 2)),
    );
  }
}
function renderShape(ctx, s, flip, mono = false, offset = 0) {
  const [x, y] = center(s.from, flip),
    [u, v] = center(s.to, flip);
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = mono ? "#121212" : palette[s.color];
  ctx.globalAlpha = s.alpha;
  ctx.lineWidth = s.width;
  ctx.translate(x, y);
  if (s.type === "shade") {
    ctx.globalAlpha *= 0.47;
    ctx.fillRect(-50, -50, 100, 100);
  } else if (s.type === "circle" || s.from === s.to) {
    ctx.beginPath();
    ctx.arc(0, 0, 46 - s.width / 2, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    const len = Math.hypot(u - x, v - y),
      head = Math.min(46, 22 + s.width),
      end = len - 9;
    ctx.rotate(Math.atan2(v - y, u - x));
    ctx.translate(0, offset);
    ctx.beginPath();
    ctx.moveTo(0, -s.width / 2);
    ctx.lineTo(end - head, -s.width / 2);
    ctx.lineTo(end - head, -head * 0.62);
    ctx.lineTo(end, 0);
    ctx.lineTo(end - head, head * 0.62);
    ctx.lineTo(end - head, s.width / 2);
    ctx.lineTo(0, s.width / 2);
    ctx.arc(0, 0, s.width / 2, Math.PI / 2, -Math.PI / 2);
    ctx.fill();
  }
  ctx.restore();
}
export function renderStroke(ctx, s, flip = false, mono = false) {
  ctx.save();
  if (flip) {
    ctx.translate(800, 800);
    ctx.rotate(Math.PI);
  }
  ctx.globalCompositeOperation = s.erase ? "destination-out" : "source-over";
  ctx.globalAlpha = s.erase ? 1 : s.alpha;
  ctx.strokeStyle = mono ? "#111" : palette[s.color];
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.lineWidth = s.width;
  ctx.beginPath();
  ctx.moveTo(...s.points[0]);
  if (s.points.length === 1) ctx.lineTo(s.points[0][0] + 0.01, s.points[0][1]);
  else for (const pt of s.points) ctx.lineTo(...pt);
  ctx.stroke();
  ctx.restore();
}
function fresh(canvas) {
  const r = canvas.getBoundingClientRect();
  const w = Math.round(r.width * devicePixelRatio),
    h = Math.round(r.height * devicePixelRatio);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(w / 800, 0, 0, h / 800, 0, 0);
  ctx.clearRect(0, 0, 800, 800);
  return ctx;
}
const locate = (target, e, flip) => {
  const r = target.getBoundingClientRect();
  const clamp = (v) =>
    Math.round(Math.max(0, Math.min(800, flip ? 800 - v : v)) * 10) / 10;
  return [
    clamp(((e.clientX - r.left) * 800) / r.width),
    clamp(((e.clientY - r.top) * 800) / r.height),
  ];
};
function squareAt([x, y]) {
  return Math.min(7, (x / 100) | 0) + 8 * (7 - Math.min(7, (y / 100) | 0));
}
export function drawing(api) {
  let pending = null,
    scope = "board",
    mode = "move",
    color = "G";
  const history = new WeakMap(),
    shown = { ink: true, shapes: true, paper: true };
  let paper = emptyLayer();
  const active = () => (scope === "paper" ? paper : api.data());
  const hist = (l) => {
    if (!history.has(l)) history.set(l, new History());
    return history.get(l);
  };
  function draw() {
    const layer = api.data(),
      flip = api.flip();
    const shapes = fresh($("shapes")),
      pen = fresh($("ink")),
      screen =
        paper.ink.length || pending?.layer === paper || $("paper").dataset.used
          ? fresh($("paper"))
          : null;
    if (screen)
      $("paper").dataset.used =
        paper.ink.length || pending?.layer === paper ? "1" : "";
    if (shown.shapes) renderShapes(shapes, layer.shapes, flip);
    if (shown.ink) for (const s of layer.ink) renderStroke(pen, s, flip);
    if (shown.paper && screen)
      for (const s of paper.ink) renderStroke(screen, s);
    if (pending?.shape) renderShape(shapes, pending.shape, flip);
    if (pending?.stroke)
      renderStroke(
        pending.layer === paper ? screen : pen,
        pending.stroke,
        pending.layer !== paper && flip,
      );
    api.update?.();
  }
  function commit(l, patch) {
    hist(l).change(l, patch);
    if (l !== paper) api.dirty();
    draw();
  }
  function step(redo = false, key) {
    const l = key === "paper" ? paper : key ? api.data() : active();
    if (hist(l).step(l, redo, key === "paper" ? "ink" : key)) {
      if (l !== paper) api.dirty();
      draw();
    } else toast(redo ? "没有可重做的内容" : "没有可撤销的内容");
  }
  function clear(key) {
    if (key === "all" || key === "paper")
      if (paper.ink.length) commit(paper, { ink: [] });
    if (key === "paper") return;
    const l = api.data();
    const patch = {};
    for (const k of ["shapes", "ink"])
      if ((key === k || key === "all") && l[k].length) patch[k] = [];
    if (Object.keys(patch).length) commit(l, patch);
  }
  function select(m, target = "board") {
    pending = null;
    mode = m;
    scope = target;
    if (target === "paper") shown.paper = true;
    if (m === "pen") shown.ink = true;
    if (["arrow", "circle", "shade"].includes(m)) shown.shapes = true;
    document.body.dataset.tool = m;
    document.body.dataset.surface = target;
    api.deselect();
    draw();
  }
  let trail = [],
    raf;
  function laser(e) {
    trail.push({ x: e.clientX, y: e.clientY, t: performance.now() });
    if (!raf) animate();
  }
  function animate() {
    const now = performance.now(),
      cfg = api.cfg(),
      c = $("laser"),
      ctx = fresh(c);
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    if (pending?.act === "laser" && trail.length) trail.at(-1).t = now;
    trail = trail.filter((p) => now - p.t < cfg.duration);
    ctx.fillStyle = ctx.shadowColor = ctx.strokeStyle = palette[cfg.laser];
    ctx.shadowBlur = 12;
    ctx.lineCap = "round";
    for (let i = 0; i < trail.length; i++) {
      const a = trail[i],
        b = trail[i + 1] || a;
      ctx.globalAlpha = 1 - (now - a.t) / cfg.duration;
      ctx.lineWidth = 6 * ctx.globalAlpha;
      if (b !== a) {
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(a.x, a.y, 7, 0, 7);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    raf = trail.length ? requestAnimationFrame(animate) : null;
  }
  function start(e) {
    const right = e.button === 2,
      screen = e.currentTarget === $("paper");
    if (!e.isPrimary || pending || (!right && e.button !== 0)) return;
    if (
      !screen &&
      ((!right && mode === "move") ||
        (right && api.editing() && mode === "move"))
    )
      return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const target = e.currentTarget;
    target.setPointerCapture(e.pointerId);
    const cfg = api.cfg(),
      p = locate(target, e, !screen && api.flip()),
      from = squareAt(p);
    const act = right && !screen ? "auto" : mode,
      layer = screen ? paper : api.data();
    const chosen = right
      ? e.shiftKey
        ? "R"
        : e.altKey
          ? "B"
          : e.ctrlKey
            ? "Y"
            : "G"
      : color;
    pending = { target, id: e.pointerId, act, layer, from, screen };
    if (act === "laser") {
      trail = [];
      laser(e);
      return;
    }
    if (act === "pen" || act === "eraser") {
      if (!screen) shown.ink = true;
      pending.stroke = {
        color: chosen,
        width: act === "eraser" ? cfg.rubber : cfg.pen,
        alpha: cfg.alpha,
        erase: act === "eraser",
        points: [p],
      };
    } else {
      shown.shapes = true;
      pending.shape = {
        type: act === "auto" ? "circle" : act,
        color: chosen,
        width: act === "circle" || act === "auto" ? cfg.ring : cfg.arrow,
        alpha: cfg.alpha,
        from,
        to: from,
      };
    }
    draw();
  }
  let frame = 0;
  function schedule() {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        draw();
      });
  }
  function progress(e) {
    const a = pending;
    if (!a || a.id !== e.pointerId || a.target !== e.currentTarget) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (a.act === "laser") {
      laser(e);
      return;
    }
    const p = locate(a.target, e, !a.screen && api.flip());
    if (a.stroke) {
      const pts = a.stroke.points;
      if (distance(pts.at(-1), p) > 0.6) pts.push(p);
    } else {
      const to = squareAt(p);
      if (a.act === "auto") {
        a.shape.type = to === a.from ? "circle" : "arrow";
        a.shape.width = to === a.from ? api.cfg().ring : api.cfg().arrow;
      }
      a.shape.to = to;
      if (a.shape.type !== "arrow") a.shape.from = to;
    }
    schedule();
  }
  function finish(e) {
    const a = pending;
    if (!a || a.id !== e.pointerId || a.target !== e.currentTarget) return;
    progress(e);
    pending = null;
    const l = a.layer;
    if (a.shape) {
      if (a.act === "arrow" && a.shape.from === a.shape.to) {
        draw();
        return;
      }
      commit(l, { shapes: toggleShape(l.shapes, a.shape) });
    } else if (a.stroke) {
      const patch = {};
      if (!a.stroke.erase || l.ink.length) patch.ink = [...l.ink, a.stroke];
      if (
        a.stroke.erase &&
        !a.screen &&
        shown.shapes &&
        !api.cfg().lockShapes
      ) {
        const kept = l.shapes.filter((s) => {
          const from = center(s.from, false),
            to = center(s.to, false);
          return !a.stroke.points.some((p) =>
            s.type === "shade"
              ? squareAt(p) === s.from
              : s.type === "circle"
                ? Math.abs(distance(p, from) - 42) <
                  a.stroke.width / 2 + s.width / 2
                : segmentDistance(p, from, to) <
                  a.stroke.width / 2 + s.width / 2,
          );
        });
        if (kept.length !== l.shapes.length) patch.shapes = kept;
      }
      if (Object.keys(patch).length) commit(l, patch);
      else draw();
    }
  }
  function cancel() {
    if (pending) {
      pending = null;
      draw();
    }
  }
  for (const target of [$("board"), $("paper")]) {
    for (const [name, fn] of Object.entries({
      pointerdown: start,
      pointermove: progress,
      pointerup: finish,
      pointercancel: cancel,
      lostpointercapture: cancel,
    }))
      target.addEventListener(name, fn, true);
    target.addEventListener(
      "contextmenu",
      (e) => {
        if (target !== $("board") || !api.editing() || mode !== "move") {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true,
    );
  }
  window.addEventListener("blur", cancel);
  new ResizeObserver(draw).observe($("board"));
  window.addEventListener("resize", draw);
  return {
    select,
    step,
    draw,
    clear,
    shown,
    cancel,
    get mode() {
      return mode;
    },
    get scope() {
      return scope;
    },
    get color() {
      return color;
    },
    get busy() {
      return !!pending;
    },
    setColor(c) {
      color = c;
      api.update();
    },
    resetPaper() {
      paper = emptyLayer();
      trail = [];
      select("move");
    },
    can(redo) {
      return hist(active())[redo ? "redoStack" : "undoStack"].length > 0;
    },
  };
}
