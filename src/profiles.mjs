import { tile, index } from "./recognize.mjs";
// Signed feature hashing of local contrast and edges. No source image in a profile.
const dim = 128;
let seed = 76347;
const hash = Uint32Array.from(
  { length: 576 * 16 },
  () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0),
);
function signature({ bg, result: r }) {
  const v = new Float64Array(dim);
  let ink = 0;
  for (const i of index) {
    const center = r[i] - bg;
    ink += Math.abs(center);
    const near = r[i - 1] + r[i + 1] + r[i - 24] + r[i + 24] - 4 * bg;
    const low = (4 * center + near) / 8,
      edge = center - near / 4;
    for (let j = 0; j < 16; j++) {
      const h = hash[i * 16 + j];
      v[h >>> 25] += (h & 65536 ? 1 : -1) * (j < 8 ? low : edge * 0.85);
    }
  }
  const len = Math.hypot(...v) || 1;
  return {
    v: Array.from(v, (x) => Math.round((1024 * x) / len)),
    ink: ink / index.length,
  };
}
export function augment(samples) {
  return samples.flatMap(({ code, sample }) => {
    const { bg, result } = sample;
    return [
      { code, sample },
      ...[145, 232].map((b) => ({
        code,
        sample: {
          bg: b,
          result: result.map(
            (v) => v + (b - bg) * Math.max(0, 1 - Math.abs(v - bg) / 24),
          ),
        },
      })),
    ];
  });
}
export const profile = (name, samples) => ({
  name,
  features: samples.map(({ code, sample }) => [code, signature(sample).v]),
});
export function valid(p) {
  return (
    typeof p?.name === "string" &&
    p.name.length > 0 &&
    p.name.length <= 48 &&
    Array.isArray(p.features) &&
    p.features.length <= 96 &&
    p.features.every(
      (a) =>
        Array.isArray(a) &&
        typeof a[0] === "string" &&
        /^[prnbqkPRNBQK]$/.test(a[0]) &&
        Array.isArray(a[1]) &&
        a[1].length === dim &&
        a[1].every((x) => Number.isInteger(x) && Math.abs(x) <= 1024),
    ) &&
    new Set(p.features.map((a) => a[0])).size === 12
  );
}
export function match(image, box, base, profiles, forced = false) {
  const tiles = base.map((_, i) => signature(tile(image, box, i)));
  let best = { score: -1, cells: base, name: "通用" };
  for (const { name, features } of profiles) {
    let total = 0,
      count = 0;
    const cells = tiles.map(({ v, ink }, i) => {
      if (ink < 6) return base[i];
      const scores = new Map();
      for (const [code, q] of features) {
        let dot = 0;
        for (let j = 0; j < dim; j++) dot += v[j] * q[j];
        scores.set(code, Math.max(scores.get(code) ?? -1, dot / 1048576));
      }
      const [[code, similarity], [, second]] = [...scores].sort(
        (a, b) => b[1] - a[1],
      );
      if (ink > 10) {
        total += Math.max(0, similarity);
        count++;
      }
      if (ink < 11 && similarity < 0.68)
        return { code: "", uncertain: true, error: 1 - similarity };
      if (similarity < 0.48) return { ...base[i], uncertain: true };
      return {
        code,
        uncertain: similarity < 0.84 || similarity - second < 0.043,
        error: 1 - similarity,
      };
    });
    const score = total / Math.max(count, 1);
    if (score > best.score) best = { cells, name, score };
  }
  if (
    !forced &&
    (best.score < 0.72 ||
      base.filter((c) => c.code && !c.uncertain).length >
        tiles.filter((t) => t.ink >= 6).length * 0.75)
  )
    return { cells: base, name: "通用", score: best.score };
  return best;
}
