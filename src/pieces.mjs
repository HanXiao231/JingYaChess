// Six original silhouettes. Coordinates use a 64-unit square.
const bodies = {
  pawn: "M17 49Q17 40 26 34C19 33 17 30 23 28C16 18 23 11 32 11S48 18 41 28C47 30 45 33 38 34Q47 40 47 49Z",
  knight:
    "M14 49Q13 40 29 31L32 24Q30 30 21 31L16 36L9 34L8 28L21 12L20 5L28 10L34 5L35 11Q53 13 51 49Z",
  bishop:
    "M14 49Q27 46 23 39L18 36L21 33Q11 25 29 12A4 4 0 1 1 35 12Q40 15 42 19L32 28L44 22Q49 28 43 33L46 36L41 39Q37 46 50 49Z",
  rook: "M15 49L20 43V26L13 20V9H21V15H28V9H36V15H43V9H51V20L44 26V43L49 49Z",
  queen:
    "M16 49Q21 43 15 34L7 18L21 30L18 12L28 28L32 9L36 28L46 12L43 30L57 18L49 34Q43 43 48 49Z",
  king: "M16 49L18 39C3 24 16 13 28 24Q24 18 30 16V12H25V8H30V4H34V8H39V12H34V16Q40 18 36 24C48 13 61 24 46 39L48 49Z",
};
const details = {
  pawn: "M25 33H39",
  rook: "M15 20H49M21 26H43M21 42H43",
  knight: "M37 16Q48 22 46 42M23 20L26 18M13 30L14 29",
  bishop: "M22 33H42M24 39H40",
  queen: "M16 34Q32 30 48 34M19 40Q32 36 45 40M20 45Q32 42 44 45",
  king: "M28 24L32 33L36 24M18 39Q32 33 46 39M19 44Q32 39 45 44",
};
const balls = [
  [7, 18],
  [18, 12],
  [32, 9],
  [46, 12],
  [57, 18],
]
  .map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="3"/>')
  .join("");
export function piece(p, style = 0) {
  const w = p.color === "white",
    flat = style === 1,
    cute = style === 3;
  const fill = w
    ? cute
      ? "#fff3cc"
      : "#fffdf6"
    : cute
      ? "#414060"
      : "#202127";
  const stroke = w ? "#202127" : "#101216",
    accent = w ? stroke : "#f9f6e9";
  const face = cute
    ? '<g fill="' +
      accent +
      '" stroke="none"><circle cx="28" cy="40" r="1.7"/><circle cx="36" cy="40" r="1.7"/><path d="M30 42Q32 45 34 42" fill="none" stroke="' +
      accent +
      '" stroke-width="1.3"/></g>'
    : "";
  const foot =
    p.role === "pawn" ? "M17 49H47L50 56H14Z" : "M14 49H50L54 56H10Z";
  return (
    '<svg viewBox="0 0 64 64" class="piece" aria-hidden="true"><g fill="' +
    fill +
    '" stroke="' +
    stroke +
    '" stroke-width="' +
    [2, 1.3, 3.6, 2.4][style] +
    '" stroke-linejoin="round" stroke-linecap="round"><path d="' +
    bodies[p.role] +
    '"/><path d="' +
    foot +
    '"/>' +
    (p.role === "queen" ? balls : "") +
    '<path d="' +
    (flat || cute
      ? p.role === "knight"
        ? "M23 20L26 18"
        : ""
      : details[p.role]) +
    '" stroke="' +
    accent +
    '" stroke-width="' +
    (style === 2 ? 2.8 : 1.8) +
    '" fill="none"/>' +
    (flat
      ? ""
      : '<path d="M16 53H48" stroke="' +
        (w ? "#b9b5ab" : "#696971") +
        '" stroke-width="1.6"/>') +
    face +
    "</g></svg>"
  );
}
export const mark =
  '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" rx="15" fill="#8fe0b0"/><path fill="#142821" d="' +
  bodies.knight +
  ' M14 52H51L54 58H11Z"/><path d="M23 20L26 18M37 16Q48 22 46 42" stroke="#8fe0b0" stroke-width="3" fill="none" stroke-linecap="round"/></svg>';
