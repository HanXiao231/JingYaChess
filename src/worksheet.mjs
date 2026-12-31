// Physical units are millimetres throughout, independent of screen scaling.
import { piece } from "./pieces.mjs";
import { parseBoardFen } from "chessops/fen";

export const papers = {
  A4: [210, 297],
  A5: [148, 210],
  A3: [297, 420],
  B5: [176, 250],
  B4: [250, 353],
  "16K": [185, 260],
  "8K": [260, 370],
  Letter: [215.9, 279.4],
};
export const presets = {
  classic: { paper: "A4", cols: 2, rows: 3, margin: 10, gap: 4, lines: 1 },
  large: { paper: "A4", cols: 1, rows: 2, margin: 10, gap: 5, lines: 2 },
  compact: { paper: "A4", cols: 3, rows: 4, margin: 8, gap: 3, lines: 1 },
  mate2: {
    paper: "A4",
    landscape: true,
    copies: 2,
    cols: 2,
    rows: 2,
    margin: 5,
    gap: 3,
    lines: 1,
    size: 63,
    header: 21,
    footer: 0,
    stack: true,
    title: "国际象棋 / 两步杀",
    dark: "#b2c3c0",
  },
};
function bounded(x, min, max, integer = false) {
  if (
    !Number.isFinite(x) ||
    x < min ||
    x > max ||
    (integer && !Number.isInteger(x))
  )
    throw RangeError("尺寸或数量超出范围 / Invalid dimensions or count");
  return x;
}
// Keep only printable fields. Never pass the source record to an exporter.
function numbered(san, ply, resume = false) {
  const number = Math.floor(ply / 2) + 1;
  return (ply % 2 === 0 ? number + ". " : resume ? number + "... " : "") + san;
}
function branches(n, ply, resume = true) {
  const [main, ...alts] = (n?.children || []).filter(
    (x) => x.correct !== false,
  );
  if (!main) return "";
  return [
    numbered(main.san, ply, resume),
    ...alts.map(
      (x) => "(" + [numbered(x.san, ply, true), branches(x, ply + 1, false)].filter(Boolean).join(" ") + ")",
    ),
    branches(main, ply + 1, !!alts.length),
  ]
    .filter(Boolean)
    .join(" ");
}
export function printable(row, { teacher = false, english = false } = {}) {
  const qs = row.body ? JSON.parse(row.body).questions : [];
  const fen = row.fen.trim().split(/\s+/);
  const item = {
    board: fen[0],
    ...(row.body&&JSON.parse(row.body).flipped===true?{flipped:true}:{}),
    black: fen[1] === "b",
    prompts: qs.map((q) => (english ? q.en || q.zh : q.zh || q.en) || ""),
  };
  if (teacher)
    item.answers = qs.length
      ? qs.map((q) => branches(q.root, Number(item.black)))
      : [(row.answer || "").trim().split(/\s+/).filter(Boolean)
          .map((san,i)=>numbered(san,i+Number(item.black),i===0)).join(" ")];
  return item;
}
export function layout(total, opts = {}) {
  const o = {
    ...presets.classic,
    copies: 1,
    coords: true,
    header: 16,
    footer: 5,
    ...opts,
  };
  bounded(total, 1, 10000, true);
  const [a, b] =
    o.paper === "custom" ? [o.width, o.height] : papers[o.paper] || [];
  bounded(a, 60, 1000);
  bounded(b, 60, 1000);
  const [width, height] = o.landscape ? [b, a] : [a, b];
  if (![1, 2, 4].includes(o.copies)) throw RangeError("Invalid copies");
  const nx = o.copies === 4 || (o.copies === 2 && width >= height) ? 2 : 1,
    ny = o.copies / nx;
  bounded(o.cols, 1, 12, true);
  bounded(o.rows, 1, 16, true);
  const margin = bounded(o.margin, 0, 80),
    gap = bounded(o.gap, 0, 50),
    header = bounded(o.header, 0, 100),
    footer = bounded(o.footer, 0, 100);
  const w = width / nx,
    h = height / ny;
  const axis = o.coords ? 4 : 0;
  const made = [],
    settings = [];
  const breaks = new Set(o.breaks || []);
  let minSize = Infinity,
    minMax = Infinity;
  for (let i = 0; i < total;) {
    const page = o.grids?.[made.length] || {};
    const cols = bounded(page.cols ?? o.cols, 1, 12, true),
      rows = bounded(page.rows ?? o.rows, 1, 16, true);
    const cw = (w - margin * 2 - gap * (cols - 1)) / cols,
      ch = (h - margin * 2 - header - footer - gap * (rows - 1)) / rows;

    const maxSize =
      Math.floor(
        Math.min(cw - axis, ch - axis - 6 - 5 * bounded(o.lines, 0, 12, true)) *
          100,
      ) / 100;
    if (
      maxSize < 15 ||
      (!page.cols && o.size && bounded(o.size, 15, 1000) > maxSize)
    )
      throw RangeError("棋盘超出可用空间 / Board does not fit");
    const size = page.cols ? maxSize : o.size || maxSize;
    const capacity = rows * cols;
    minSize = Math.min(minSize, size);
    minMax = Math.min(minMax, maxSize);
    settings.push({ rows, cols, size });
    let count = 1;
    while (count < capacity && i + count < total && !breaks.has(i + count))
      count++;
    const copies = Array.from({ length: o.copies }, (_, k) => {
      const x = (k % nx) * w,
        y = Math.floor(k / nx) * h;
      const cells = Array.from({ length: count }, (_, j) => {
        const col = j % cols,
          r = Math.floor(j / cols);
        const shift = o.center
          ? ((cols - Math.min(cols, count - r * cols)) * (cw + gap)) / 2
          : 0;
        return {
          index: i + j,
          x: x + margin + col * (cw + gap) + shift,
          y: y + margin + header + r * (ch + gap),
          w: cw,
          h: ch,
        };
      });
      return { x, y, w, h, cells };
    });
    made.push(copies);
    i += count;
  }
  return {
    width,
    height,
    size: minSize,
    maxSize: minMax,
    settings,
    axis,
    margin,
    header,
    footer,
    small: minSize < 35,
    cutX: nx === 2,
    cutY: ny === 2,
    pages: made,
  };
}
export function diagram(
  item,
  {
    orientation = "white",
    coords = true,
    dark = "#a8b8a2",
    light = "#ffffff",
    style = 0,
  } = {},
) {
  if (![dark, light].every((c) => /^#[0-9a-f]{6}$/i.test(c)))
    throw Error("Invalid color");
  const flip =
    orientation === "black" || (orientation==="original"&&item.flipped) || (orientation === "solver" && item.black);
  const board = parseBoardFen(item.board).unwrap();
  const pad = coords ? 34 : 0;
  let svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
    (512 + pad) +
    " " +
    (512 + pad) +
    '">';
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const x = pad + c * 64,
        y = r * 64,
        index = 56 - r * 8 + c;
      const p = board.get(flip ? 63 - index : index);
      svg +=
        '<rect x="' +
        x +
        '" y="' +
        y +
        '" width="64" height="64" fill="' +
        ((r + c) % 2 ? dark : light) +
        '"/>';
      if (p)
        svg += piece(p, style)
          .replace('class="piece"', "")
          .replace(
            "<svg ",
            '<svg x="' + x + '" y="' + y + '" width="64" height="64" ',
          );
    }
  svg +=
    '<rect x="' +
    (pad + 1) +
    '" y="1" width="510" height="510" fill="none" stroke="#282e28" stroke-width="2"/>';
  if (coords) {
    svg +=
      '<g fill="#252a26" text-anchor="middle" font-family="Arial" font-size="24">';
    for (let i = 0; i < 8; i++) {
      svg +=
        '<text x="16" y="' +
        (40 + 64 * i) +
        '">' +
        (flip ? i + 1 : 8 - i) +
        '</text><text x="' +
        (pad + 32 + 64 * i) +
        '" y="538">' +
        "abcdefgh"[flip ? 7 - i : i] +
        "</text>";
    }
    svg += "</g>";
  }
  return svg + "</svg>";
}
