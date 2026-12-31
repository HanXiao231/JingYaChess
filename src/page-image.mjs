// Reuse the measured print layout. Only visible text and board shapes reach the image.
const ns = "http://www.w3.org/2000/svg";
function element(parent, name, attributes) {
  const node = document.createElementNS(ns, name);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  parent?.append(node);
  return node;
}
export async function pageImage(page, type) {
  const bounds = page.getBoundingClientRect(),
    ratio = Math.min(2.5, 4400 / Math.max(bounds.width, bounds.height));
  const width = Math.round(bounds.width * ratio),
    height = Math.round(bounds.height * ratio);
  const svg = element(null, "svg", {
    width,
    height,
    viewBox: "0 0 " + bounds.width + " " + bounds.height,
  });
  element(svg, "rect", { width: "100%", height: "100%", fill: "white" });
  for (const el of page.querySelectorAll(
    ":scope>svg,.slot>svg,.head>div,.cap,.answer,.line,.cut,:scope>div:not([class])",
  )) {
    const r = el.getBoundingClientRect(),
      style = getComputedStyle(el);
    const x = r.left - bounds.left,
      y = r.top - bounds.top;
    if (el.localName === "svg") {
      const board = el.cloneNode(true);
      board.removeAttribute("style");
      for (const [k, v] of Object.entries({
        x,
        y,
        width: r.width,
        height: r.height,
      }))
        board.setAttribute(k, v);
      svg.append(board);
    } else if (el.matches(".line,.cut")) {
      const cut = el.matches(".cut"),
        vertical = cut && r.height > r.width;
      element(svg, "line", {
        x1: x,
        y1: cut ? y : r.bottom - bounds.top,
        x2: vertical ? x : x + r.width,
        y2: vertical || !cut ? y + r.height : y,
        stroke: "#777",
        "stroke-width": 0.8,
        "stroke-dasharray": cut ? "4 3" : "none",
      });
    } else {
      const node = el.firstChild;
      if (!node || node.nodeType !== 3) continue;
      const range = document.createRange(),
        lines = new Map();
      let k = 0;
      for (const ch of node.data) {
        range.setStart(node, k);
        k += ch.length;
        range.setEnd(node, k);
        const rect = range.getBoundingClientRect();
        const key = Math.round(rect.top);
        if (!lines.has(key))
          lines.set(key, {
            x: rect.left - bounds.left,
            y: rect.top - bounds.top + rect.height * 0.78,
            text: "",
          });
        lines.get(key).text += ch;
      }
      for (const line of lines.values())
        element(svg, "text", {
          x: line.x,
          y: line.y,
          "font-family": style.fontFamily,
          "font-size": style.fontSize,
          "font-weight": style.fontWeight,
          fill: style.color,
          "xml:space": "preserve",
        }).textContent = line.text;
    }
  }
  const xml = new XMLSerializer().serializeToString(svg);
  if (type === "svg") return new TextEncoder().encode(xml);
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d").drawImage(img, 0, 0);
  return new Uint8Array(
    await (
      await new Promise((resolve) =>
        canvas.toBlob(
          resolve,
          type === "png" ? "image/png" : "image/jpeg",
          0.95,
        ),
      )
    ).arrayBuffer(),
  );
}
