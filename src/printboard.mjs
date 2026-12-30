import { tile } from "./recognize.mjs";
export function printCells(image, sourceImage, box, cells) {
  cells = cells.map((c, i) => {
    if (!c.code || c.checked) return c;
    const sample = tile(sourceImage, box, i).result;
    const core = sample.filter(
      (_, j) => j % 24 >= 5 && j % 24 < 19 && j >= 120 && j < 456,
    );
    return Math.max(...core) - Math.min(...core) < 52
      ? { code: "", uncertain: true }
      : c;
  });
  return recoverOutlines(image, box, cells);
}
// High-contrast diagrams often use hatching instead of colored squares.
export function framed({ width: w, height: h, data: d }) {
  const min = Math.min(w, h) * 0.26;
  const black = (x, y) => d[(x + y * w) * 4] < 140;
  for (let y = 0; y < h - min + 1; y++) {
    for (let x = 0; x < w;) {
      if (!black(x, y)) {
        x++;
        continue;
      }
      const start = x;
      while (x < w && black(x, y)) x++;
      const size = x - start;
      if (size < min || y + size > h + 2) continue;
      let edges = 0;
      for (let i = 0; i < size; i++)
        if (
          black(start, y + i) &&
          black(x - 1, y + i) &&
          (black(start + i, y + size - 1) || black(start + i, y + size - 2))
        )
          edges++;
      if (edges > 0.94 * size)
        return {
          x: start + 1.5,
          y: y + 1.5,
          size: size - 3,
          uncertain: false,
          score: 0.65,
        };
    }
  }
}
export function printed(image, box) {
  const { width: w, height: h, data: d } = image;
  const at = (x, y) => (x + y * w) * 4;
  let stripes = 0,
    colors = 0;
  for (let i = 0; i < 64; i++) {
    const left = box.x + ((i % 8) * box.size) / 8,
      top = box.y + ((i >> 3) * box.size) / 8;
    let count = 0;
    for (let j = 0; j < 16; j++) {
      const x = Math.floor(left + ((0.07 + (j % 4) * 0.033) * box.size) / 8),
        y = Math.floor(top + ((0.12 + (j >> 2) * 0.055) * box.size) / 8);
      const k = at(x, y);
      if (Math.abs(d[k] - d[k + 2]) > 12) colors++;
      if (Math.abs(d[k] - d[k + 4]) > 75 || Math.abs(d[k] - d[k + 8]) > 75)
        count++;
    }
    if (count >= 4) stripes++;
  }
  return stripes >= 18 && colors < 36;
}
export function smooth({ data, width, height }, box) {
  const r = Math.max(1, Math.round(box.size / 160)),
    stride = width + 1;
  const sat = new Uint32Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += data[4 * (x + y * width)];
      sat[(y + 1) * stride + x + 1] = sat[y * stride + x + 1] + row;
    }
  }
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const l = Math.max(0, x - r),
        t = Math.max(0, y - r),
        b = Math.min(height, y + r + 1),
        a = Math.min(width, x + r + 1);
      const gray =
        (sat[b * stride + a] +
          sat[t * stride + l] -
          sat[b * stride + l] -
          sat[t * stride + a]) /
        ((a - l) * (b - t));
      const i = 4 * (x + y * width);
      out[i] = out[i + 1] = out[i + 2] = gray;
      out[i + 3] = 255;
    }
  return { width, height, data: out };
}

// Thin white outlines can disappear after smoothing a hatched page.
// Require repeated striped backgrounds and inspect the original pixels.
// Overrides stay flagged until the teacher has checked the diagram.
export function recoverOutlines(image, box, cells) {
  const step = box.size / 8;
  if (step < 32 || step > 180) return cells;
  const samples = cells.map((cell, i) => {
    const left = Math.round(box.x + (i % 8) * step),
      top = Math.round(box.y + (i >> 3) * step);
    let dark = 0,
      ink = 0,
      area = 0,
      cap = 0,
      body = 0,
      high = 0,
      low = 0,
      wide = 0,
      foot = 0;
    for (let y = Math.ceil(step * 0.09); y < step * 0.91; y++) {
      let run = 0,
        longest = 0,
        first = step,
        last = -1;
      for (let x = Math.ceil(step * 0.09); x < step * 0.91; x++) {
        const v = image.data[4 * ((top + y) * image.width + left + x)];
        area++;
        if (v < 80) dark++;
        if (v < 208) {
          ink++;
          first = Math.min(first, x);
          last = x;
        }
        run = v > 228 ? run + 1 : 0;
        longest = Math.max(run, longest);
      }
      const span = (last - first + 1) / step;
      if (y < step * 0.28) cap = Math.max(cap, span);
      body = Math.max(body, span);
      if (longest > step * 0.19) wide++;
      if (y < step * 0.34) high = Math.max(high, longest / step);
      if (y > step * 0.58) {
        low = Math.max(low, longest / step);
        if (longest > step * 0.42) foot++;
      }
    }
    return {
      dark: dark / area,
      ink: ink / area,
      cap,
      body,
      high,
      low,
      foot: foot / step,
      wide: wide / step,
      shaded: (i + (i >> 3)) % 2,
    };
  });
  if (
    samples.filter((s) => s.shaded && !s.wide && s.ink > 0.2 && s.dark < 0.02)
      .length < 6 ||
    samples.filter((s) => !s.shaded && !s.ink).length < 6
  )
    return cells;
  return cells.map((cell, i) => {
    const { dark, ink, cap, body, high, low, foot, wide, shaded } = samples[i];
    if (dark > 0.05) return cell;
    let code = cell.code;
    if (shaded) {
      if (wide > 0.22 && low > 0.42) {
        if (high > 0.39) code = "R";
        else if (foot > 0.1) code = "P";
      }
    } else if (ink > 0.04 && ink < 0.24) {
      if (body < 0.59 && cap < 0.3) code = "P";
      else if (cap > 0.43 && body < 0.68) code = "R";
      else if (body > 0.68 && cap < 0.29 && !cells.some((x) => x.code === "K"))
        code = "K";
    }
    return code === cell.code ? cell : { ...cell, code, uncertain: true };
  });
}
