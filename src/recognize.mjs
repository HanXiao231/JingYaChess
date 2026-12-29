// Local template matcher. Every cell includes a tentative FEN symbol (empty = '')
// and a heuristic uncertainty flag. Source coordinates run from upper left.
export function loadTemplates(json) {
  if (
    json?.version !== 1 ||
    !Array.isArray(json.templates) ||
    !json.templates.length ||
    json.templates.length > 600
  )
    throw Error("识别资源版本不符");
  return json.templates.map(([code, encoded]) => {
    if (
      !/^[prnbqkPRNBQK]$/.test(code) ||
      typeof encoded !== "string" ||
      encoded.length !== 1536
    )
      throw Error("识别资源损坏");
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    return { code, bytes };
  });
}
export function tile({ width, height, data }, box, square) {
  const result = new Float32Array(576),
    outer = [];
  const step = box.size / 8,
    left = box.x + step * (square % 8),
    top = box.y + step * (square >> 3);
  const count = Math.max(1, Math.min(6, Math.round(step / 24)));
  for (let i = 0; i < 576; i++) {
    const x = i % 24,
      y = Math.floor(i / 24);
    let sum = 0;
    for (let u = 0; u < count; u++)
      for (let v = 0; v < count; v++) {
        const xx = Math.floor(left + (step * (x + (u + 0.5) / count)) / 24),
          yy = Math.floor(top + (step * (y + (v + 0.5) / count)) / 24);
        const k =
          (Math.max(0, Math.min(width - 1, xx)) +
            Math.max(0, Math.min(height - 1, yy)) * width) *
          4;
        sum += data[k] * 0.299 + data[k + 1] * 0.587 + data[k + 2] * 0.114;
      }
    result[i] = sum / count / count;
    if (x === 1 || y === 1 || x === 22 || y === 22) outer.push(result[i]);
  }
  outer.sort((a, b) => a - b);
  const bg = outer[outer.length >> 1];
  return { bg, result };
}
export const index = [];
for (let i = 0; i < 576; i++) {
  const u = Math.min(i % 24, 23 - (i % 24)),
    v = Math.min(Math.floor(i / 24), 23 - Math.floor(i / 24));
  if (u >= 1 && v >= 1 && u + v >= 6) index.push(i);
}
export function recognize(image, box, templates) {
  if (
    !box ||
    ![box.x, box.y, box.size].every(Number.isFinite) ||
    box.size < 64 ||
    box.x < 0 ||
    box.y < 0 ||
    box.x + box.size > image.width + 1 ||
    box.y + box.size > image.height + 1
  )
    throw Error("请框选完整的正方形棋盘");
  return Array.from({ length: 64 }, (_, square) => {
    const { bg, result } = tile(image, box, square);
    let ink = 0;
    for (const i of index) ink += Math.abs(result[i] - bg);
    const amount = ink / index.length;
    if (amount < 6) return { code: "", uncertain: amount > 3, error: amount };
    const costs = new Map([["", amount]]);
    for (const { code, bytes, sample } of templates) {
      if (sample) {
        let loss = 0;
        for (const i of index) {
          const diff = sample.result[i] - sample.bg;
          const predicted = Math.abs(diff) < 16 ? bg : sample.result[i];
          loss += Math.abs(result[i] - predicted);
        }
        loss /= index.length;
        if (!costs.has(code) || loss < costs.get(code)) costs.set(code, loss);
        continue;
      }
      let loss = 0;
      for (const i of index)
        loss += Math.abs(
          result[i] - (bytes[i * 2 + 1] + (1 - bytes[i * 2] / 255) * bg),
        );
      loss /= index.length;
      if (!costs.has(code) || loss < costs.get(code)) costs.set(code, loss);
    }
    const [[code, error], runner] = [...costs].sort((a, b) => a[1] - b[1]);
    return {
      code,
      error,
      uncertain:
        !code ||
        !runner ||
        error > 16 ||
        runner[1] - error < 4 ||
        error > amount * 0.55,
    };
  });
}
export function arrangement(cells, flipped = false) {
  if (cells.length !== 64) throw Error("棋盘需要 64 格");
  const ranks = [];
  for (let r = 0; r < 8; r++) {
    let rank = "";
    for (let c = 0; c < 8; c++) {
      const i = r * 8 + c,
        code = cells[flipped ? 63 - i : i].code;
      if (!/^[prnbqkPRNBQK]?$/.test(code)) throw Error("无效棋子");
      rank += code || ".";
    }
    ranks.push(rank.replace(/\.+/g, (s) => s.length));
  }
  return ranks.join("/");
}
export function calibrate(image, box, flipped) {
  const initial = "rnbqkbnrpppppppp" + " ".repeat(32) + "PPPPPPPPRNBQKBNR";
  const samples = [];
  for (let i = 0; i < 64; i++) {
    const code = initial[flipped ? 63 - i : i].trim();
    const sample = tile(image, box, i);
    if (!code) {
      if (
        index.reduce(
          (sum, j) => sum + Math.abs(sample.result[j] - sample.bg),
          0,
        ) /
          index.length >
        14
      )
        throw Error("校准要求中间四行为空，请检查框选范围");
      continue;
    }
    if (
      index.reduce(
        (sum, j) => sum + Math.abs(sample.result[j] - sample.bg),
        0,
      ) /
        index.length <
      6
    )
      throw Error("请使用双方棋子齐全的标准起始局面进行校准");
    samples.push({ code, sample });
  }
  return samples;
}
