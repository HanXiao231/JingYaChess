// Only recognized public motifs are printed automatically. Free-form metadata stays private.
const tags = {
  tactical: ["战术", "Tactics"],
  mate: ["杀棋", "Checkmate"],
  defensiveMove: ["防守", "Defense"],
  advantage: ["取得优势", "Advantage"],
  crushing: ["胜势", "Winning"],
  equality: ["均势", "Equality"],
  opening: ["开局", "Opening"],
  middlegame: ["中局", "Middlegame"],
  endgame: ["残局", "Endgame"],
  mateIn1: ["一步杀", "Mate in 1"],
  mateIn2: ["二步杀", "Mate in 2"],
  mateIn3: ["三步杀", "Mate in 3"],
  mateIn4: ["四步杀", "Mate in 4"],
  mateIn5: ["五步杀", "Mate in 5"],
  fork: ["双击", "Fork"],
  pin: ["牵制", "Pin"],
  skewer: ["串击", "Skewer"],
  deflection: ["引离", "Deflection"],
  attraction: ["引入", "Attraction"],
  sacrifice: ["弃子", "Sacrifice"],
  discoveredAttack: ["闪击", "Discovered attack"],
  discoveredCheck: ["闪将", "Discovered check"],
  doubleCheck: ["双将", "Double check"],
  hangingPiece: ["无根子", "Hanging piece"],
  capturingDefender: ["消除防御", "Remove defender"],
  clearance: ["腾挪", "Clearance"],
  interference: ["干扰", "Interference"],
  intermezzo: ["中间着", "Intermezzo"],
  xRayAttack: ["透视攻击", "X-ray"],
  promotion: ["升变", "Promotion"],
  castling: ["易位", "Castling"],
  enPassant: ["吃过路兵", "En passant"],
  backRankMate: ["底线杀", "Back rank mate"],
  smotheredMate: ["闷杀", "Smothered mate"],
  trappedPiece: ["困子", "Trapped piece"],
  zugzwang: ["等着", "Zugzwang"],
  error: ["实战失误", "Game mistake"],
  escape: ["应将逃离", "King escape"],
  queenEnd: ["后王残局", "Queen ending"],
  rookEnd: ["车王残局", "Rook ending"],
  capture: ["吃子", "Capture"],
  combination: ["组合", "Combination"],
  sacrificeCandidate: ["弃子候选", "Possible sacrifice"],
  onlyDefenseCandidate: ["唯一防守候选", "Possible only defense"],
  quietMove: ["安静着", "Quiet move"],
};
const keys = Object.keys(tags);
const groups = [
  keys.slice(0, 6),
  keys.slice(6, 9),
  keys.slice(9, 14),
  keys.slice(14),
];
const aliases = new Map([
  ["两步杀", "mateIn2"],
  ["1步杀", "mateIn1"],
  ["2步杀", "mateIn2"],
]);
for (const k of keys)
  for (const v of [k, ...tags[k]]) aliases.set(v.toLowerCase(), k);
function topics(raw, answer = "") {
  const set = new Set(
    String(raw || "")
      .split(/[\s,，、;；/|]+/)
      .map((s) => aliases.get(s.toLowerCase()))
      .filter(Boolean),
  );
  if (!groups[2].some((k) => set.has(k)) && answer?.trim().endsWith("#")) {
    const moves = answer.trim().split(/\s+/);
    if (moves.length === 1) set.add("mateIn1");
  }
  if (groups[2].some((k) => set.has(k))) set.add("mate");
  if (
    set.has("mate") ||
    groups[3].some((k) => set.has(k)) ||
    ["advantage", "crushing", "equality", "defensiveMove"].some((k) =>
      set.has(k),
    )
  )
    set.add("tactical");
  return set;
}
function matches(raw, answer, selected) {
  const set = topics(raw, answer);
  return groups.every(
    (group) =>
      !group.some((k) => selected.has(k)) ||
      group.some((k) => selected.has(k) && set.has(k)),
  );
}
function caption(row, en, mode = "auto") {
  if (mode === "off") return "";
  if (row.printLabel != null) return row.printLabel;
  const data = JSON.parse(row.body || row.meta || "{}");
  const raw = topics(data.tags);
  const set = topics(
    data.tags,
    groups[3].some((k) => raw.has(k)) ? "" : row.answer,
  );
  if (mode === "combined") {
    const motif = groups[3].find((k) => raw.has(k));
    const mate =
      groups[2].find((k) => raw.has(k)) || (raw.has("mate") ? "mate" : null);
    return [motif, mate]
      .filter(Boolean)
      .map((k) => tags[k][+en])
      .join(en ? " · " : "·");
  }
  const which = mode === "motif" ? [3, 2, 0, 1] : [2, 3, 0, 1];
  for (const i of which) {
    const hit = groups[i].find((k) => k !== "tactical" && set.has(k));
    if (hit) return tags[hit][+en];
  }
  return "";
}
module.exports = { topics, tags, groups, matches, caption };
