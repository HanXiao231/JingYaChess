// Positions are expressed in millimetres relative to each printed copy.
export function arrange(l, o, labels) {
  const axis = o.coords ? 546 / 512 : 1;
  const placements = [];
  for (const [p, copies] of l.pages.entries()) {
    for (const copy of copies) {
      for (const [j, c] of copy.cells.entries()) {
        const b = o.blocks?.[c.index] || {},
          label = labels[c.index];
        const lines = answerRows(
          b.response || o.response,
          b.lines ?? (o.card ? o.cardLines : o.lines) ?? o.lines,
        ).length;
        const factor = o.free ? (b.scale ?? 80) / 100 : 1;
        const w = c.w * factor,
          h = c.h * factor;
        const extra =
          Math.max(
            0,
            Math.ceil(
              (label.title?.length || 0) / Math.max(5, Math.floor(w / 3.5)),
            ) - 1,
          ) *
            5.5 +
          (label.prompt
            ? 5 *
              Math.ceil(label.prompt.length / Math.max(5, Math.floor(w / 3.5)))
            : 0) +
          (o.teacher
            ? Math.ceil(label.answer.length / Math.max(7, Math.floor(w / 2))) *
              4.4
            : 5 * lines);
        const size =
          Math.floor(
            Math.min(l.settings[p].size, w / axis, (h - 6 - extra) / axis) * 10,
          ) / 10;
        if (o.card ? h < 6 + extra : size < 15)
          throw Error(
            "第 " +
              (c.index + 1) +
              " 题空间不足 / Enlarge block " +
              (c.index + 1),
          );
        const x = c.x + (c.w - w) / 2 + (o.free ? b.dx || 0 : 0);
        const y = c.y + (c.h - h) / 2 + (o.free ? b.dy || 0 : 0);
        Object.assign(c, {
          x,
          y,
          w,
          h,
          size: o.card ? 0 : size,
          lines,
          locked: !!b.locked,
          orientation: b.orientation || o.orientation,
        });
        if (copy === copies[0])
          placements[c.index] = { ...c, page: p, local: j };
      }
    }
  }
  l.notes = checkNotes(o.notes);
  l.placements = placements;
  l.size = Math.min(...placements.map((c) => c.size));
  l.small = !o.card && l.size < 35;
  return l;
}
export function conflict(l) {
  for (const [page, copies] of l.pages.entries()) {
    const a = copies[0];
    const boxes = a.cells.concat(
      (l.notes || []).filter((n) => n.page === page),
    );
    for (const [i, c] of boxes.entries()) {
      if (
        c.x < a.x + l.margin - 0.01 ||
        c.y < a.y + l.margin + l.header - 0.01 ||
        c.x + c.w > a.x + a.w - l.margin + 0.01 ||
        c.y + c.h > a.y + a.h - l.margin - l.footer + 0.01
      )
        return page + 1;
      if (
        boxes
          .slice(0, i)
          .some(
            (b) =>
              Math.min(b.x + b.w, c.x + c.w) - Math.max(b.x, c.x) > 0.01 &&
              Math.min(b.y + b.h, c.y + c.h) - Math.max(b.y, c.y) > 0.01,
          )
      )
        return page + 1;
    }
  }
  return 0;
}
export function numberLabel(o, index, local, id) {
  if (o.numbering === "none") return "";
  if (o.numbering === "source") return "#" + id;
  const n = (o.startNo ?? 1) + (o.numbering === "page" ? local : index);
  return o.numbering === "bracket" ? "(" + n + ")" : String(n).padStart(2, "0");
}
export function readOverrides(key, value) {
  if (!Array.isArray(value) || value.length > 200)
    throw Error("Invalid layout");
  return value.map((v) => {
    if (!v) return null;
    const result = {};
    const ranges =
      key === "grids"
        ? { cols: [1, 12], rows: [1, 16] }
        : {
            dx: [-1000, 1000],
            dy: [-1000, 1000],
            lines: [0, 12],
            scale: [40, 100],
          };
    for (const [name, [lo, hi]] of Object.entries(ranges)) {
      if (!(name in v)) continue;
      if (
        !Number.isFinite(v[name]) ||
        v[name] < lo ||
        v[name] > hi ||
        (!["dx", "dy"].includes(name) && !Number.isInteger(v[name]))
      )
        throw Error("Invalid layout");
      result[name] = v[name];
    }
    const textKey = key === "blocks" ? "instruction" : "heading";
    if (typeof v[textKey] === "string")
      result[textKey] = v[textKey].slice(0, 100);
    if (key === "blocks") {
      if (["lines", "moves", "choice", "judge", "boxes"].includes(v.response))
        result.response = v.response;
      if (v.locked === true) result.locked = true;
      if (["white", "black", "solver"].includes(v.orientation))
        result.orientation = v.orientation;
    }
    return result;
  });
}

export function distribute(placements, ids, axis) {
  const dim = axis === "x" ? "w" : "h";
  const list = ids
    .map((id) => placements[id])
    .sort((a, b) => a[axis] - b[axis]);
  if (list.length < 3 || list.some((c) => c.page !== list[0].page || c.locked))
    throw Error(
      "请选择同页至少三个未锁题块 / Select 3+ unlocked blocks on one page",
    );
  const span = list.at(-1)[axis] + list.at(-1)[dim] - list[0][axis];
  const spacing =
    (span - list.reduce((n, c) => n + c[dim], 0)) / (list.length - 1);
  if (spacing < -0.01) throw Error("空间不足 / Not enough space");
  let next = list[0][axis];
  return list.map((c) => {
    const delta = next - c[axis];
    next += c[dim] + spacing;
    return [c.index, delta];
  });
}
export function answerRows(style, count, black = false) {
  if (!count) return [];
  if (style === "choice") return ["○ A     ○ B     ○ C     ○ D"];
  if (style === "judge") return ["○ ✓          ○ ✗"];
  return Array.from({ length: count }, (_, i) =>
    style === "moves"
      ? i + 1 + (black && i === 0 ? "...   __________" : ".   ______   ______")
      : style === "boxes"
        ? "□ □ □ □ □ □ □ □"
        : "",
  );
}

export function checkNotes(notes = []) {
  if (!Array.isArray(notes) || notes.length > 200) throw Error("Invalid notes");
  return notes.map(({ page, x, y, w, h, text }) => {
    if (
      !Number.isInteger(page) ||
      page < 0 ||
      page >= 200 ||
      ![x, y, w, h].every((n) => Number.isFinite(n) && n >= 0 && n <= 1000) ||
      w < 10 ||
      h < 5 ||
      typeof text !== "string" ||
      text.length > 300
    )
      throw Error("Invalid note");
    return { page, x, y, w, h, text };
  });
}
