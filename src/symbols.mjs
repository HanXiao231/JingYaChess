// Derive temporary glyph features from the installed Windows font. The font
// and glyph images are not stored or redistributed with the application.
export function symbols() {
  const cv = document.createElement("canvas");
  const n = 144;
  cv.width = cv.height = n;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  const models = [];
  for (const ratio of [0.83, 0.96, 1.08, 1.2]) {
    ctx.font = ratio * n + 'px "Segoe UI Symbol"';
    for (const [i, code] of [..."KQRBNPkqrbnp"].entries()) {
      const glyph = String.fromCharCode(9812 + i),
        m = ctx.measureText(glyph);
      ctx.clearRect(0, 0, n, n);
      ctx.fillText(
        glyph,
        Math.round(
          (n + m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2,
        ),
        Math.round(
          (n + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2,
        ),
      );
      const pixels = ctx.getImageData(0, 0, n, n).data;
      const exterior = new Uint8Array(n * n),
        stack = [0];
      while (stack.length) {
        const j = stack.pop();
        if (j < 0 || j >= n * n || exterior[j] || pixels[j * 4 + 3] > 36)
          continue;
        exterior[j] = 1;
        if (j % n) stack.push(j - 1);
        if (j % n < n - 1) stack.push(j + 1);
        stack.push(j - n, j + n);
      }
      for (const fill of i < 6 ? [true, false] : [true]) {
        const bytes = new Uint8Array(1152);
        for (let j = 0; j < 576; j++) {
          let alpha = 0,
            y = 0;
          for (let t = 0; t < 36; t++) {
            const k =
              (((j / 24) | 0) * 6 + ((t / 6) | 0)) * n + (j % 24) * 6 + (t % 6);
            const a = pixels[k * 4 + 3],
              opacity = fill && !exterior[k] ? 255 : a;
            alpha += opacity;
            y += opacity - a + (a * 10) / 255;
          }
          bytes[j * 2] = Math.round(alpha / 36);
          bytes[j * 2 + 1] = Math.round(y / 36);
        }
        models.push({ code, bytes });
      }
    }
  }
  return models;
}
