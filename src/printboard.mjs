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
