import { pairAnswers } from "./scan-review.mjs";
// Document decoding is local. A detected page is only a proposal until reviewed.
import { unzipSync } from "fflate";
import { pdfTask } from "./template.mjs";
import { printed, smooth, printCells } from "./printboard.mjs";
import { locate } from "./locate.mjs";
import { loadTemplates, recognize, arrangement } from "./recognize.mjs";
import { match, valid } from "./profiles.mjs";
import { symbols } from "./symbols.mjs";
import { question, insertLine, makeRecord } from "./puzzle-core.mjs";
import { shapes } from "./print-shapes.mjs";
import { tags } from "./topics.cjs";
let models;
export async function templates() {
  if (!models || models.saved !== localStorage.boardStyles1) {
    const m = (await desk.scanModel().catch(() => null)) || {};
    models = {
      saved: localStorage.boardStyles1,
      base: [...(m.templates ? loadTemplates(m) : []), ...symbols()],
      styles: [
        ...(m.styles || []),
        ...JSON.parse(localStorage.boardStyles1 || "[]"),
      ].filter(valid),
    };
  }
  return models;
}
function bands(values, min) {
  const result = [];
  let start = -1,
    end = -1;
  for (let i = 0; i <= values.length + 9; i++) {
    if (values[i] > min) {
      if (start < 0) start = i;
      end = i;
    }
    if (start >= 0 && i - end > 8) {
      if (end - start > 65) result.push([start, end]);
      start = -1;
    }
  }
  return result;
}
export function boxes(canvas) {
  const ctx = canvas.getContext("2d"),
    { width: w, height: h } = canvas,
    data = ctx.getImageData(0, 0, w, h).data;
  const ys = new Uint32Array(h),
    xs = new Uint32Array(w);
  for (let j = 0; j < w * h; j++)
    if (data[j * 4] + data[j * 4 + 1] + data[j * 4 + 2] < 663) {
      ys[Math.floor(j / w)]++;
      xs[j % w]++;
    }
  const out = [];
  function add(x, y, right, bottom) {
    const pad = Math.round(Math.min(right - x, bottom - y) * 0.08);
    x = Math.max(0, x - pad);
    y = Math.max(0, y - pad);
    const r = locate(
      ctx.getImageData(
        x,
        y,
        Math.min(w, right + pad) - x,
        Math.min(h, bottom + pad) - y,
      ),
    );
    if (r.score >= 0.32)
      out.push({
        x: r.x + x,
        y: r.y + y,
        size: Math.round(r.size),
        score: r.score,
      });
  }
  for (const [y, b] of bands(ys, w * 0.13))
    for (const [x, r] of bands(xs, h * 0.076)) {
      if ((r - x) / (b - y) > 0.68 && (r - x) / (b - y) < 1.4) add(x, y, r, b);
    }
  if (!out.length) add(0, 0, w, h);
  return out;
}
function tagText(s) {
  return Object.values(tags)
    .flat()
    .filter((k) => s.includes(k))
    .join(" ");
}
export function readHeader(lines, box) {
  const header = lines
    .filter(
      (v) =>
        v.y >= box.y - box.size * 0.28 &&
        v.y < box.y &&
        v.x >= box.x - box.size * 0.22 &&
        v.x < box.x + box.size * 1.02,
    )
    .map((v) => v.text)
    .join(" ");
  return {
    title: header.match(/(?:题干|Prompt)\s*[:：]\s*(.+)/i)?.[1] || "",
    number:
      header
        .match(
          /第\s*(\d+)\s*题|^(?:(?:Puzzle|Exercise|Problem)\s*#?)?\s*(\d+)\b/i,
        )
        ?.slice(1)
        .find(Boolean) || "",
    sourceId: header.match(/ID[:：]\s*([\w-]+)/i)?.[1] || "",
    tags: tagText(header),
    side: /黑\s*(?:方\s*)?先|black to move/i.test(header)
      ? "b"
      : /白\s*(?:方\s*)?先|white to move/i.test(header)
        ? "w"
        : "",
  };
}
export function readKey(lines, keys) {
  for (const el of lines) {
    // PDF fonts can split a label into separate glyphs. Keep matches on the same baseline.
    const label = /^第\s*\d*$/.test(el.text.trim())
      ? lines
          .filter(
            (x) => x.x >= el.x && x.x < el.x + 180 && Math.abs(x.y - el.y) < 7,
          )
          .sort((a, b) => a.x - b.x)
          .map((x) => x.text)
          .join("")
      : el.text;
    const nr = label.match(
      /(?:第\s*|(?:Puzzle|Exercise|Problem)\s*#?)(\d+)(?:\s*题|\b)/i,
    );
    if (!nr) continue;
    const game = lines
      .filter(
        (x) =>
          x.x > el.x &&
          Math.abs(x.y - el.y) < 19 &&
          /^\d+\s*\./.test(x.text.trim()),
      )
      .map((x) => x.text.trim())
      .join(" ");
    if (!game) continue;
    const id = label.match(/ID[:：]\s*([\w-]+)/i)?.[1];
    const key = id ? "id" + id : "n" + nr[1];
    const normalized = game.replace(
      /[♔♕♖♗♘♙♚♛♜♝♞♟]/g,
      (c) => ["K", "Q", "R", "B", "N", ""]["♔♕♖♗♘♙♚♛♜♝♞♟".indexOf(c) % 6],
    );
    keys.set(key, keys.has(key) ? null : normalized);
  }
}
export function readBoard(canvas, box, header = {}, answer = "") {
  const ctx = canvas.getContext("2d");
  const { x, y, size } = box;
  let image = ctx.getImageData(Math.round(x), Math.round(y), size, size);
  const local = { x: 0, y: 0, size };
  const hatch = printed(image, local);
  if (hatch) {
    // Preserve subpixel frame offsets and enough context to smooth the edges.
    const pad = Math.ceil(size / 160) + 1;
    const l = Math.max(0, Math.floor(x) - pad),
      t = Math.max(0, Math.floor(y) - pad);
    image = ctx.getImageData(
      l,
      t,
      Math.min(canvas.width - l, size + 2 * pad + 1),
      Math.min(canvas.height - t, size + 2 * pad + 1),
    );
    local.x = x - l;
    local.y = y - t;
  }
  const source = hatch ? smooth(image, local) : image;
  const base = recognize(source, local, models.base);
  const best = match(source, local, base, models.styles);
  if (hatch) best.cells = printCells(image, source, local, best.cells);
  function row(cells, flip) {
    const fen =
      arrangement(cells, flip) + " " + (header.side || "w") + " - - 0 1";
    return {
      ...header,
      hatch,
      score: best.score >= 0 ? Math.round(100 * best.score) + "%" : null,
      box,
      fen,
      answer,
      flip,
      uncertain: cells.flatMap((c, i) => (c.uncertain ? [i] : [])),
    };
  }
  const geometry = !hatch && shapes(image);
  const cells =
    geometry &&
    geometry.filter((c) => c.code === "K").length === 1 &&
    geometry.filter((c) => c.code === "k").length === 1
      ? geometry
      : best.cells;
  const white = cells.findIndex((c) => c.code === "K"),
    black = cells.findIndex((c) => c.code === "k");
  const flip = white >= 0 && black >= 0 && white < black;
  const initial = row(cells, flip);
  if (answer) {
    for (const candidate of [
      initial,
      row(cells, !flip),
      row(base, flip),
      row(base, !flip),
    ]) {
      try {
        record(candidate);
        return candidate;
      } catch {}
    }
  }
  return initial;
}
export function record(r) {
  const q = question();
  if (!r.answer?.trim()) throw Error("缺少答案 / Missing answer");
  insertLine(r.fen, q.root, [], r.answer);
  return makeRecord({
    fen: r.fen,
    title: r.title || "#" + r.number,
    number: r.number,
    tags: r.tags || "",
    source: r.source,
    page: String(r.page),
    questions: [q],
  });
}
function render(bitmap) {
  const c = document.createElement("canvas"),
    k = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
  c.width = Math.round(bitmap.width * k);
  c.height = Math.round(bitmap.height * k);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  return c;
}
async function* pages(file) {
  if (file.size > 125 * 1024 * 1024) throw Error("125 MB maximum");
  if (/\.pdf$/i.test(file.name)) {
    const task = await pdfTask(new Uint8Array(await file.arrayBuffer()));
    try {
      const doc = await task.promise;
      for (let i = 1; i <= doc.numPages; i++) {
        const page = await doc.getPage(i),
          v = page.getViewport({ scale: 1 }),
          scale = Math.min(3, 2250 / Math.max(v.width, v.height));
        const viewport = page.getViewport({ scale }),
          c = document.createElement("canvas");
        c.width = Math.ceil(viewport.width);
        c.height = Math.ceil(viewport.height);
        const text = (await page.getTextContent()).items
          .filter((i) => i.str?.trim())
          .map((i) => {
            const [x, y] = viewport.convertToViewportPoint(
              i.transform[4],
              i.transform[5],
            );
            return { x, y, text: i.str.normalize("NFKC").trim() };
          });
        await page.render({
          canvasContext: c.getContext("2d", { willReadFrequently: true }),
          viewport,
        }).promise;
        yield { canvas: c, text, page: i };
        page.cleanup();
      }
    } finally {
      await task.destroy();
    }
  } else if (/\.(zip|docx|pptx)$/i.test(file.name)) {
    let total = 0;
    const zip = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (f) => {
        if (
          !/\.(png|jpe?g|webp|bmp)$/i.test(f.name) ||
          (!/\.zip$/i.test(file.name) && !/(word|ppt)\/media\//.test(f.name))
        )
          return false;
        if ((total += f.originalSize) > 160e6)
          throw Error("Archive exceeds 160 MB");
        return true;
      },
    });
    let page = 0;
    for (const key of Object.keys(zip).sort((a, b) =>
      a.localeCompare(b, undefined, { numeric: true }),
    )) {
      yield {
        canvas: render(await createImageBitmap(new Blob([zip[key]]))),
        text: [],
        page: ++page,
        name: key,
      };
    }
  } else
    yield { canvas: render(await createImageBitmap(file)), text: [], page: 1 };
}
export async function scanFiles(files, receive, stop) {
  await templates();
  for (const file of [...files].sort((a, b) =>
    (a.webkitRelativePath || a.name).localeCompare(
      b.webkitRelativePath || b.name,
      undefined,
      { numeric: true },
    ),
  )) {
    if (stop()) return;
    const keys = new Map(),
      batch = [];
    for await (const { canvas, page, text, name } of pages(file)) {
      if (stop()) break;
      const source =
        (file.webkitRelativePath || file.name) + (name ? "/" + name : "");
      const found = boxes(canvas);
      if (!found.length) readKey(text, keys);
      const rows = found.map((box) =>
        readBoard(canvas, box, readHeader(text, box)),
      );
      const data = {
        page,
        source,
        text,
        image: canvas.toDataURL("image/jpeg", 0.96),
        rows,
      };
      batch.push(data);
      await receive(data);
      await new Promise((r) => setTimeout(r, 0));
    }
    pairAnswers(batch, keys);
    for (const page of batch)
      for (const row of page.rows) {
        if (!row.answer) continue;
        try {
          record(row);
        } catch {
          const old = row.fen;
          const fields = old.split(" ");
          fields[0] = fields[0].split("").reverse().join("");
          row.fen = fields.join(" ");
          try {
            record(row);
            row.flip = !row.flip;
          } catch {
            row.fen = old;
          }
        }
      }
  }
}
