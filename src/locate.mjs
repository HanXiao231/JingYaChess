import { framed, printed } from "./printboard.mjs";
// Detect seven repeated internal boundaries in each axis, then check the
// checker pattern. Input is ImageData. Returned coordinates are source pixels.
export function locate({ data, width: w, height: h }, alternatives = true) {
  const min = Math.min(w, h);
  if (min < 80) throw Error("图片太小，请使用更清晰的棋盘截图");
  const edgesX = new Float64Array(w),
    edgesY = new Float64Array(h);
  const diff = (a, b) =>
    Math.max(
      Math.abs(data[a] - data[b]),
      Math.abs(data[a + 1] - data[b + 1]),
      Math.abs(data[a + 2] - data[b + 2]),
    );
  for (let y = 1; y < h; y++) {
    for (let x = 1, i = (y * w + 1) * 4; x < w; x++, i += 4) {
      edgesX[x] += Math.min(60, Math.max(0, diff(i, i - 4) - 8));
      edgesY[y] += Math.min(60, Math.max(0, diff(i, i - w * 4) - 8));
    }
  }
  function axis(edges) {
    const n = edges.length;
    const peaks = [];
    for (let i = 2; i < n - 2; i++)
      if (edges[i] > 0 && edges[i] > edges[i - 1] && edges[i] >= edges[i + 1])
        peaks.push(i);
    peaks.sort((a, b) => edges[b] - edges[a]);
    const selected = peaks
      .slice(0, alternatives ? 130 : 270)
      .sort((a, b) => a - b);
    const candidates = [{ start: (n - min) / 2, size: min, score: 0 }];
    for (const a of selected)
      for (const b of selected) {
        const size = ((b - a) * 4) / 3,
          start = a - size / 8;
        if (
          size < Math.max(72, min * 0.13) ||
          size > min + 6 ||
          start < -4 ||
          start + size > n + 4
        )
          continue;
        const ranks = [];
        for (let k = 1; k <= 7; k++) {
          const i = Math.round(start + (k * size) / 8);
          ranks.push(Math.max(edges[i - 1], edges[i], edges[i + 1]));
        }
        ranks.sort((a, b) => a - b);
        const score =
          (ranks[1] + ranks[2] + ranks[3] + ranks[4]) / Math.sqrt(size);
        if (score > 0) candidates.push({ size, start, score });
      }
    candidates.sort((a, b) => b.score - a.score);
    const out = [];
    for (const c of candidates) {
      if (
        !out.some(
          (o) =>
            Math.abs(c.size - o.size) < 3 && Math.abs(c.start - o.start) < 3,
        )
      )
        out.push(c);
      if (out.length === (alternatives ? 48 : 280)) break;
    }
    return out;
  }
  const xs = axis(edgesX),
    ys = axis(edgesY);
  let best = { x: (w - min) / 2, y: (h - min) / 2, size: min, score: 0 };
  function check(left, top, length, weight) {
    const size = Math.min(min, length),
      x = Math.max(0, Math.min(w - size, left)),
      y = Math.max(0, Math.min(h - size, top));
    const sample = (i, j) =>
      4 * (Math.floor(x + (i * size) / 8) + w * Math.floor(y + (j * size) / 8));
    let total = 0;
    for (const [u, v] of [
      [0.12, 0.22],
      [0.87, 0.18],
      [0.14, 0.8],
      [0.9, 0.75],
    ]) {
      for (let i = 0; i < 7; i++)
        for (let j = 0; j < 7; j++) {
          const a = sample(i + u, j + v),
            b = sample(i + u + 1, j + v),
            c = sample(i + u, j + v + 1),
            d = sample(i + u + 1, j + v + 1);
          const contrast = Math.min(
            diff(a, b),
            diff(a, c),
            diff(b, d),
            diff(c, d),
          );
          const noise = Math.max(diff(a, d), diff(b, c));
          total += Math.max(0, Math.min(1, (contrast - 9) / 25) - noise / 65);
        }
    }
    // Penalize missing outer ranks and empty demonstration boards beside a game.
    let occupied = 0,
      border = 0;
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        const a = sample(i + 0.13, j + 0.23);
        if (
          diff(a, sample(i + 0.5, j + 0.55)) > 32 ||
          diff(a, sample(i + 0.36, j + 0.66)) > 32
        )
          occupied++;
        if (
          (!i || !j || i === 7 || j === 7) &&
          diff(
            a,
            sample((i === 7 ? 6 : i + 1) + 0.13, (j === 7 ? 6 : j + 1) + 0.23),
          ) < 28
        )
          border++;
      }
    const score =
      (total / 196) *
      (0.5 + (0.5 * border) / 28) *
      (occupied < 2 ? 0.65 : 1) *
      (0.8 + (0.2 * size) / min) *
      (0.8 + 0.2 * weight);
    if (score > best.score) best = { x, y, size, score };
  }
  check(best.x, best.y, min, 0);
  for (const a of xs)
    for (const b of ys) {
      if (Math.abs(a.size - b.size) > Math.max(5, 0.02 * a.size)) continue;
      const size = (a.size + b.size) / 2;
      check(
        a.start + (a.size - size) / 2,
        b.start + (b.size - size) / 2,
        size,
        Math.sqrt(
          (a.score * b.score) / ((xs[0].score || 1) * (ys[0].score || 1)),
        ),
      );
    }
  const anchor = best;
  for (const dx of [-1, 0, 1])
    for (const dy of [-1, 0, 1]) {
      if (!dx && !dy) continue;
      const x = anchor.x + (dx * anchor.size) / 8,
        y = anchor.y + (dy * anchor.size) / 8;
      if (x >= 0 && y >= 0 && x + anchor.size <= w && y + anchor.size <= h)
        check(x, y, anchor.size, 0.8);
    }
  if (alternatives && best.score > 0.25) {
    let active = 0;
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 8; j++) {
        const at = (u) =>
          4 *
          (Math.floor(best.x + ((i + u) * best.size) / 8) +
            w * Math.floor(best.y + ((j + 0.52) * best.size) / 8));
        if (diff(at(0.1), at(0.5)) > 35 || diff(at(0.3), at(0.7)) > 35)
          active++;
      }
    if (active < 2) {
      for (const [left, right] of [
        [0, Math.floor(best.x)],
        [Math.ceil(best.x + best.size), w],
      ]) {
        const width = right - left;
        if (width < 120) continue;
        const part = new Uint8ClampedArray(width * h * 4);
        for (let y = 0; y < h; y++)
          part.set(
            data.subarray(4 * (w * y + left), 4 * (w * y + right)),
            4 * width * y,
          );
        const other = locate({ width, height: h, data: part }, false);
        if (other.score > 0.24) return { ...other, x: left + other.x };
      }
    }
  }
  if (best.score < 0.36) {
    const image = { width: w, height: h, data };
    const frame = framed(image);
    if (frame && printed(image, frame)) return frame;
    if (w === h && printed(image, { x: 0, y: 0, size: w }))
      return { x: 0, y: 0, size: w, score: 0.45, uncertain: false };
  }
  return { ...best, uncertain: best.score < 0.36 };
}
