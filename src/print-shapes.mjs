// Geometric fallback for shaded textbook pieces with a dark outline.
// Require the whole board to match the silhouette family before using it.
export function shapes(image) {
  const n = image.width / 8;
  if (n < 24) return;
  const pieces = [];
  for (let i = 0; i < 64; i++) {
    const x = Math.round((i % 8) * n),
      y = Math.round(Math.floor(i / 8) * n);
    const points = [];
    for (let v = Math.ceil(0.055 * n); v < 0.95 * n; v++)
      for (let u = Math.ceil(0.055 * n); u < 0.95 * n; u++) {
        const j = 4 * ((y + v) * image.width + x + u);
        if (image.data[j] + image.data[j + 1] + image.data[j + 2] < 277)
          points.push([u, v]);
      }
    if (points.length < n * n * 0.018) {
      pieces.push({ code: "" });
      continue;
    }
    const xx = points.map((p) => p[0]),
      yy = points.map((p) => p[1]);
    const width = (Math.max(...xx) - Math.min(...xx) + 1) / n,
      top = Math.min(...yy);
    const upper = points.filter((p) => p[1] < top + 0.14 * n).map((p) => p[0]);
    const crown = (Math.max(...upper) - Math.min(...upper) + 1) / n;
    const ink = points.length / (n * n);
    const code =
      width < 0.49
        ? "p"
        : width < 0.59
          ? "r"
          : crown > 0.55
            ? "q"
            : crown > 0.22
              ? "n"
              : width < 0.662
                ? "b"
                : "k";
    const dark =
      ink > { p: 0.095, r: 0.127, n: 0.135, b: 0.11, q: 0.184, k: 0.14 }[code];
    pieces.push({
      code: dark ? code : code.toUpperCase(),
      uncertain:
        Math.abs(
          ink -
            { p: 0.095, r: 0.127, n: 0.135, b: 0.11, q: 0.184, k: 0.14 }[code],
        ) < 0.018 || Math.abs(width - 0.662) < 0.01,
      width,
      crown,
      ink,
    });
  }
  const roles = pieces.filter((p) => p.code);
  if (
    roles.length < 3 ||
    roles.some((p) => p.width < 0.4 || p.width > 0.8 || p.ink > 0.33)
  )
    return;
  return pieces;
}
