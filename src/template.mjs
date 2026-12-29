import { unzipSync, strFromU8 } from "fflate";
import { papers, presets } from "./worksheet.mjs";
function infer(width, height, title, count, cols, fields, size) {
  const a = Math.min(width, height),
    b = Math.max(width, height);
  const paper =
    Object.keys(papers).find(
      (k) => Math.abs(papers[k][0] - a) < 2 && Math.abs(papers[k][1] - b) < 2,
    ) || "custom";
  const two = width > height && count === 8 && cols === 4;
  const layout = two
    ? { ...presets.mate2 }
    : {
        ...presets.classic,
        cols: cols || 2,
        rows: Math.max(1, Math.ceil(count / (cols || 2))) || 2,
      };
  return {
    ...layout,
    paper,
    width: Math.round(a),
    height: Math.round(b),
    landscape: width > height,
    fields,
    title: title?.trim().slice(0, 80) || "Chess",
    ...(size && size >= 15 ? { size: Math.round(size) } : {}),
  };
}
function docx(bytes) {
  const xml = unzipSync(bytes, {
    filter: (f) => f.name === "word/document.xml" && f.originalSize < 6e6,
  })["word/document.xml"];
  if (!xml) throw Error("Invalid DOCX");
  const doc = new DOMParser().parseFromString(
    strFromU8(xml),
    "application/xml",
  );
  const all = (n, d = doc) => Array.from(d.getElementsByTagNameNS("*", n));
  const page = all("pgSz")[0];
  if (!page) throw Error("No page dimensions");
  const scale = (k) =>
    (Number(page.getAttributeNS(page.namespaceURI, k)) * 25.4) / 1440;
  const title = all("p")
    .map((p) =>
      all("t", p)
        .map((t) => t.textContent)
        .join(""),
    )
    .find((x) => x.trim());
  const fields = /姓名|Name|日期|Date/i.test(doc.documentElement.textContent);
  const first = all("tbl")[0] || doc;
  const boards = all("extent", first).filter(
    (el) =>
      Math.abs(+el.getAttribute("cx") - el.getAttribute("cy")) < 100000 &&
      +el.getAttribute("cx") > 360000,
  );
  const cols = Math.max(
    1,
    ...all("tr").map(
      (r) => all("tc", r).filter((c) => all("extent", c).length).length,
    ),
  );
  const count = boards.length,
    w = scale("w"),
    h = scale("h");
  return infer(
    w,
    h,
    title,
    count,
    count === 8 && w > h ? 4 : cols,
    fields,
    boards[0]?.getAttribute("cx") / 36000,
  );
}
// Project dark pixels onto both axes. Chessboard bands occupy more area than text.
function bands(values, limit) {
  let start = -1,
    last = 0,
    groups = [];
  for (let i = 0; i < values.length; i++)
    if (values[i] > limit) {
      if (start < 0 || i - last > 7) {
        if (start >= 0 && last - start > 35) groups.push(last - start);
        start = i;
      }
      last = i;
    }
  if (start >= 0 && last - start > 35) groups.push(last - start);
  return groups;
}
export async function pdfTask(bytes) {
  const mod = (name) => import(new URL(name, location.href).href);
  globalThis.pdfjsWorker = await mod("pdf.worker.min.mjs");
  const lib = await mod("pdf.min.mjs");
  lib.GlobalWorkerOptions.workerSrc = new URL(
    "pdf.worker.min.mjs",
    location.href,
  ).href;
  const maps = (await mod("maps.mjs")).default;
  return lib.getDocument({
    CMapReaderFactory: class {
      async fetch({ name }) {
        if (!Object.hasOwn(maps, name)) throw Error("Unknown character map");
        return {
          isCompressed: true,
          cMapData: Uint8Array.from(atob(maps[name]), (c) => c.charCodeAt(0)),
        };
      }
    },
    useWorkerFetch: false,
    data: bytes,
    isEvalSupported: false,
    useSystemFonts: true,
    disableFontFace: true,
    stopAtErrors: true,
  });
}
async function pdf(bytes) {
  const task = await pdfTask(bytes);
  try {
    const file = await task.promise,
      page = await file.getPage(1);
    const v = page.getViewport({ scale: 1 }),
      viewport = page.getViewport({
        scale: 1200 / Math.max(v.width, v.height),
      });
    const canvas = document.createElement("canvas");
    const w = (canvas.width = Math.round(viewport.width)),
      h = (canvas.height = Math.round(viewport.height));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    await page.render({ canvasContext: ctx, viewport }).promise;
    const pixels = ctx.getImageData(0, 0, w, h).data,
      xs = new Uint16Array(w),
      ys = new Uint16Array(h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = 4 * (y * w + x);
        if (pixels[i] + pixels[i + 1] + pixels[i + 2] < 675) {
          xs[x]++;
          ys[y]++;
        }
      }
    const x = bands(xs, h * 0.15),
      y = bands(ys, w * 0.17);
    const text = (await page.getTextContent()).items.map((a) => a.str || "");
    const first = text.findIndex((s) => s.trim().length >= 2);
    const title = text
      .slice(first, first + 8)
      .join("")
      .split(/姓名|日期|Name|Date|01\s|教师答案|Teacher key/)[0]
      .trim();
    return infer(
      (v.width * 25.4) / 72,
      (v.height * 25.4) / 72,
      title,
      x.length * y.length,
      x.length,
      /姓名|日期|Name|Date/i.test(text.join("")),
      (((x[0] * v.width) / w) * 25.4) / 72,
    );
  } finally {
    await task.destroy();
  }
}
export async function recognize(file) {
  if (file.size > 32 * 1024 * 1024) throw Error("32 MB maximum");
  const bytes = new Uint8Array(await file.arrayBuffer());
  return /\.docx$/i.test(file.name) ? docx(bytes) : pdf(bytes);
}
