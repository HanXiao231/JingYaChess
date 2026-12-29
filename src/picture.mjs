import {tr} from "./language.mjs";
import { piece } from "./pieces.mjs";
import { $, dialog, prefs, toast } from "./ui.mjs";
import { renderShapes, renderStroke } from "./drawing.mjs";
const canvas = (w, h) =>
  Object.assign(document.createElement("canvas"), { width: w, height: h });
export async function render(p, layer, options) {
  const { size, title, mono, coords, flip, marks, ink } = options;
  const margin = title ? 104 : 0,
    scale = size / 800;
  const result = canvas(size, Math.ceil(scale * (800 + margin))),
    ctx = result.getContext("2d");
  ctx.scale(scale, scale);
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, 800, 800 + margin);
  if (title) {
    ctx.fillStyle = "#1a2026";
    ctx.font = "bold 34px Microsoft YaHei";
    ctx.textAlign = "center";
    ctx.fillText(title, 400, 64, 760);
    ctx.translate(0, margin);
  }
  const css = getComputedStyle(document.documentElement);
  const colors = mono
    ? ["#fff", "#b6b6b6"]
    : [css.getPropertyValue("--light"), css.getPropertyValue("--dark")];
  const pieces = new Map();
  for (let i = 0; i < 64; i++) {
    const x = i % 8,
      y = i >> 3,
      j = (flip ? 63 - i : i) ^ 56,
      pc = p.board.get(j);
    const dark = (x + y) % 2;
    ctx.fillStyle = colors[dark];
    ctx.fillRect(100 * x, 100 * y, 100, 100);
    if (coords) {
      ctx.fillStyle = mono ? "#222" : colors[1 - dark];
      ctx.font = "bold 15px Segoe UI";
      ctx.textAlign = "left";
      if (!x) ctx.fillText((j >> 3) + 1, 4, y * 100 + 16);
      if (y === 7) ctx.fillText("abcdefgh"[j % 8], 100 * x + 87, 794);
    }
    if (pc) {
      const key = pc.color + pc.role;
      if (!pieces.has(key)) {
        const img = new Image();
        const svg = piece(pc, mono ? 0 : prefs.style).replace(
          "<svg ",
          '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" ',
        );
        img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
        await img.decode();
        pieces.set(key, img);
      }
      ctx.drawImage(pieces.get(key), x * 100 + 1, y * 100 + 1, 98, 98);
    }
  }
  if (marks) renderShapes(ctx, layer.shapes, flip, mono);
  if (ink) {
    const strokes = canvas(size, size),
      pen = strokes.getContext("2d");
    pen.scale(scale, scale);
    for (const s of layer.ink) renderStroke(pen, s, flip, mono);
    ctx.drawImage(strokes, 0, 0, 800, 800);
  }
  if (mono) {
    ctx.strokeStyle = "#222";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 798, 798);
    const pixels = ctx.getImageData(0, 0, result.width, result.height),
      a = pixels.data;
    for (let i = 0; i < a.length; i += 4)
      a[i] =
        a[i + 1] =
        a[i + 2] =
          Math.round(a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11);
    ctx.putImageData(pixels, 0, 0);
  }
  return result.toDataURL("image/png");
}
export async function picture(position, layer, flipped, shown) {
  const read = (size) => ({
    size,
    flip: $("direction").value === "black",
    title: $("caption").value.trim(),
    mono: $("mono").checked,
    coords: $("coordinates").checked,
    marks: $("includeShapes").checked,
    ink: $("includeInk").checked,
  });
  let opts,
    previewId = 0;
  const action = await dialog(
    "导出棋盘图片",
    `
 <div id="picturePreview"><img id="preview" alt="图片预览"><div>
 <label><input type="checkbox" id="coordinates"> 坐标</label>
 <label><input type="checkbox" id="includeShapes"> 教学标记</label>
 <label><input type="checkbox" id="includeInk"> 棋盘手写</label>
 <label><input type="checkbox" id="mono"> 黑白打印</label></div></div>
 <input id="caption" type="text" maxlength="45" placeholder="题目文字（可选）">
 <div class="row"><select id="direction"><option value="white">白方在下</option><option value="black">黑方在下</option></select>
 <select id="resolution"><option>800</option><option selected>1600</option><option>3200</option></select>像素宽</div>`,
    [
      ["复制图片", "copy"],
      ["保存 PNG", "save", "primary"],
    ],
    () => {
      $("direction").value = flipped ? "black" : "white";
      $("coordinates").checked = prefs.coords;
      $("includeShapes").checked = shown.shapes;
      $("includeInk").checked = shown.ink;
      async function preview() {
        const id = ++previewId;
        opts = read(+$("resolution").value);
        const url = await render(position, layer, { ...opts, size: 400 });
        if (id === previewId && $("preview")) $("preview").src = url;
      }
      for (const e of $("content").querySelectorAll("input,select"))
        e.oninput = preview;
      preview();
    },
  );
  if (!action) return;
  try {
    if (
      await desk.picture(await render(position, layer, opts), action === "copy")
    )
      toast(action === "copy" ? "图片已复制，可直接粘贴" : "已保存高清 PNG");
  } catch (e) {
    toast(e.message);
  }
}
