import { legal } from "./judging.mjs";
import {
  position,
  question,
  decode,
  insertLine,
  makeRecord,
  mainLine,
} from "./puzzle-core.mjs";
import { fen, readFen, INITIAL_FEN, makeFen } from "./game.mjs";
import { makeUci, makeSquare, parseSquare } from "chessops/util";
import { parsePiece, makePiece } from "chessops/fen";
import { attacks } from "chessops/attacks";
import { parsePgn } from "chessops/pgn";

export const themes = {
  mateIn1: ["一步杀", "Mate in one"],
  mateIn2: ["二步杀", "Mate in two"],
  hangingPiece: ["吃无根子", "Hanging piece"],
  fork: ["双击", "Fork"],
  pin: ["牵制", "Pin"],
  skewer: ["串击", "Skewer"],
  discoveredAttack: ["闪击", "Discovered attack"],
  discoveredCheck: ["闪将", "Discovered check"],
  doubleCheck: ["双将", "Double check"],
  defensiveMove: ["应将 · 遮挡", "Block check"],
  escape: ["应将 · 逃离", "King escape"],
  castling: ["王车易位", "Castling"],
  enPassant: ["吃过路兵", "En passant"],
  promotion: ["升变", "Promotion"],
  backRankMate: ["底线杀", "Back rank mate"],
  queenEnd: ["后王残局 · 缩小王区", "Queen ending · restrict"],
  rookEnd: ["车王残局 · 缩小王区", "Rook ending · restrict"],
};
export const keyOf = (f) => f.split(" ").slice(0, 4).join(" ");
const after = (p, m) => {
  const n = p.clone();
  n.play(m);
  return n;
};
function mates(p) {
  const result = [];
  for (const m of legal(p))
    if (after(p, m).isCheckmate()) result.push(makeUci(m));
  return result;
}
// Return every winning first move and every legal defense, never a partial proof.
export function mateTree(f, depth) {
  const p = position(f);
  if (p.isEnd() || ![1, 2].includes(depth)) return [];
  const one = mates(p);
  if (depth === 1) return one.map((x) => [x]);
  if (one.length) return [];
  let budget = 1600;
  const solutions = [];
  for (const m of legal(p)) {
    const n = after(p, m);
    if (n.isEnd()) continue;
    const lines = [];
    let wins = true;
    for (const reply of legal(n)) {
      if (--budget < 0) throw Error("局面过于复杂 / Search budget exceeded");
      const last = mates(after(n, reply));
      if (!last.length) {
        wins = false;
        break;
      }
      for (const end of last) lines.push([makeUci(m), makeUci(reply), end]);
    }
    if (wins && lines.length) solutions.push(...lines);
  }
  return solutions;
}
export function transform(f, line = "", kind = "color", dx = 0, dy = 0) {
  const setup = readFen(f),
    swap = kind === "color",
    horizontal = kind === "file";
  if ((horizontal || dx || dy) && setup.castlingRights.nonEmpty())
    throw Error("易位权不允许此变换 / Castling rights prevent this transform");
  if ((dx || dy) && setup.epSquare !== undefined)
    throw Error("过路兵权不允许平移 / Cannot shift en passant");
  const map = (i) => {
    const x = (horizontal ? 7 - (i % 8) : i % 8) + dx,
      y = (swap ? 7 - (i >> 3) : i >> 3) + dy;
    if (x < 0 || x > 7 || y < 0 || y > 7)
      throw Error("超出棋盘 / Outside board");
    return x + 8 * y;
  };
  const pieces = [...setup.board];
  for (const [i] of pieces) setup.board.take(i);
  for (const [i, p] of pieces)
    setup.board.set(map(i), {
      role: p.role,
      color: swap ? (p.color === "white" ? "black" : "white") : p.color,
    });
  if (swap) {
    setup.turn = setup.turn === "white" ? "black" : "white";
    setup.castlingRights = setup.castlingRights.bswap64();
  }
  if (setup.epSquare != null) setup.epSquare = map(setup.epSquare);
  const out = fen(position(makeFen(setup)));
  const pos = position(f);
  const uci = line.trim()
    ? line
        .trim()
        .split(/\s+/)
        .map((s) => {
          const { move, uci } = decode(pos, s);
          pos.play(move);
          return uci.replace(/[a-h][1-8]/g, (sq) =>
            makeSquare(map(parseSquare(sq))),
          );
        })
        .join(" ")
    : "";
  if (uci) insertLine(out, question().root, [], uci);
  return { fen: out, line: uci };
}

// Each pattern is a teaching objective, not a claim that a move is engine-best.
const patterns = {
  mateIn1: [
    ["Kf3 Qd3 ke1", "d3e2"],
    ["Kf1 Rf4 kh1", "f4h4"],
    ["Kc7 Bc5 Bh1 ke8 pf7", "c5d6"],
  ],
  mateIn2: [["Kg3 Qd3 ke1", "d3c2"]],
  hangingPiece: [
    ["Kg1 Bc2 nh7 ph6 ke8", "c2h7"],
    ["Kh1 Re1 ne6 ka8", "e1e6"],
    ["Ka1 Nf3 qe5 ka8", "f3e5"],
  ],
  fork: [
    ["Ke1 Ne5 rb8 kf8", "e5d7"],
    ["Kh1 Pc4 rb6 nd6 kg8", "c4c5"],
  ],
  pin: [["Ka1 Bc1 nf6 ke7", "c1g5"]],
  skewer: [["Kb1 Ra1 kc5 qg5", "a1a5"]],
  discoveredAttack: [["Kg1 Ra1 Na3 qa8 kh8", "a3b5"]],
  discoveredCheck: [["Kg1 Re1 Be2 ke8", "e2f3"]],
  doubleCheck: [["Kg1 Re1 Be2 ke8", "e2b5"]],
  defensiveMove: [["Ke1 Bd2 re8 kh8", "d2e3"]],
  escape: [["Ke1 re8 kh8", "e1d1"]],
  castling: [
    ["Ke1 Rh1 ke8", "e1g1", "K"],
    ["Ke1 Ra1 ke8", "e1c1", "Q"],
  ],
  enPassant: [["Ke1 Pe5 pd5 ke8", "e5d6", "-", "d6"]],
  promotion: [["Ke1 Pa7 kh6", "a7a8q"]],
  backRankMate: [["Kg1 Re2 kg8 pf7 pg7 ph7", "e2e8"]],
  queenEnd: [["Ke2 Qc4 kh7", "c4e6"]],
  rookEnd: [["Ke2 Rc4 kh7", "c4c6"]],
};
export function pattern([pieces, line, rights = "-", ep = "-"]) {
  const setup = readFen("8/8/8/8/8/8/8/8 w - - 0 1");
  for (const token of pieces.split(" "))
    setup.board.set(parseSquare(token.slice(1)), parsePiece(token[0]));
  const f = makeFen(setup).split(" ")[0] + " w " + rights + " " + ep + " 0 2";
  return { fen: fen(position(f)), line };
}
export function seeds(kind) {
  return patterns[kind].map(pattern);
}
const same = (a, b) => a.color === b.color;
const value = { queen: 9, king: 99, rook: 5, knight: 3, bishop: 3, pawn: 1 };
const hits = (board, i) => attacks(board.get(i), i, board.occupied);
export function objective(f, line, kind) {
  const p = position(f),
    { move: m, san } = decode(p, line.split(" ")[0]),
    n = after(p, m);
  const before = p.board,
    next = n.board,
    enemy = next[n.turn];
  if (kind === "castling") return san.startsWith("O-O");
  if (san.startsWith("O-O")) return false;
  const targets = hits(next, m.to).intersect(enemy);
  switch (kind) {
    case "fork":
      return targets.size() >= 2;
    case "pin":
    case "skewer":
      for (const front of targets) {
        const piece = next.get(m.to);
        for (const behind of attacks(piece, m.to, next.occupied.without(front))
          .diff(hits(next, m.to))
          .intersect(enemy)) {
          if (
            kind === "pin"
              ? value[next.get(front).role] < value[next.get(behind).role]
              : value[next.get(front).role] > value[next.get(behind).role]
          )
            return true;
        }
      }
      return false;
    case "hangingPiece":
      return (
        !!before.get(m.to) &&
        !same(before.get(m.to), before.get(m.from)) &&
        ![...enemy].some((i) => hits(next, i).has(m.to))
      );
    case "discoveredAttack":
    case "discoveredCheck":
    case "doubleCheck": {
      const king = next.kingOf(n.turn);
      const exposed = [...next[p.turn]].some(
        (i) =>
          i !== m.to &&
          [...hits(next, i).diff(hits(before, i)).intersect(enemy)].some((k) =>
            kind === "discoveredAttack" ? k !== king : k === king,
          ),
      );
      return (
        exposed &&
        (kind === "discoveredAttack" ||
          targets.has(king) === (kind === "doubleCheck"))
      );
    }
    case "escape":
      return before.get(m.from).role === "king" && p.isCheck();
    case "defensiveMove":
      return (
        before.get(m.from).role !== "king" && p.isCheck() && !before.get(m.to)
      );

    case "enPassant":
      return (
        before.get(m.from).role === "pawn" &&
        m.to === p.epSquare &&
        san.includes("x")
      );
    case "promotion":
      return !!m.promotion;
    case "backRankMate":
      return (
        n.isCheckmate() &&
        ["queen", "rook"].includes(next.get(m.to).role) &&
        m.to >> 3 === next.kingOf(n.turn) >> 3 &&
        [0, 7].includes(next.kingOf(n.turn) >> 3)
      );
    case "queenEnd":
    case "rookEnd":
      return (
        before.get(m.from).role === (kind === "queenEnd" ? "queen" : "rook") &&
        before.occupied.size() === 3 &&
        !n.isEnd() &&
        next.occupied.size() === 3 &&
        !n.isCheck() &&
        n.dests(next.kingOf(n.turn)).size() <
          hits(before, before.kingOf(n.turn))
            .diff(hits(before, m.from))
            .diff(hits(before, before.kingOf(p.turn)))
            .size()
      );
    default:
      return false;
  }
}
export function recordFor(f, lines, kind, extra = {}) {
  const q = question();
  for (const line of lines)
    insertLine(f, q.root, [], Array.isArray(line) ? line.join(" ") : line);
  const mate = kind === "mateIn1" || kind === "mateIn2";
  const ending = ["queenEnd", "rookEnd"].includes(kind);
  q.mode = "multi";
  q.zh = mate
    ? kind === "mateIn1"
      ? "一步将死"
      : "二步将死"
    : ending
      ? "怎样缩小对方王的活动范围？"
      : themes[kind]
        ? "请演示" + themes[kind][0] + "。"
        : "请找出最佳着法。";
  q.en = mate
    ? kind === "mateIn1"
      ? "Mate in one"
      : "Mate in two"
    : ending
      ? "How can you restrict the opposing king?"
      : themes[kind]
        ? "Demonstrate " + themes[kind][1] + "."
        : "Find the best move.";
  q.difficulty = kind === "mateIn2" ? 4 : mate ? 1 : 2;
  return makeRecord({
    fen: f,
    questions: [q],
    tags: (ending ? "endgame " : "") + kind,
    title: themes[kind]?.[0] || "",
    ...extra,
  });
}
export function generateOne(kind, attempt, opts = {}) {
  const rows = seeds(kind),
    base = rows[attempt % rows.length];
  let j = Math.floor(attempt / rows.length);
  const black = opts.side === "b" || (!opts.side && j % 2 === 1);
  if (!opts.side) j >>= 1;
  const horizontal = kind !== "castling" && j % 2 === 1;
  if (kind !== "castling") j >>= 1;
  let data = base;
  if (black) data = transform(data.fen, data.line);
  if (horizontal) data = transform(data.fen, data.line, "file");
  const relocate =
    j > 0 &&
    (j % 3 !== 0 || ["castling", "enPassant", "promotion"].includes(kind));
  if (j && !relocate) {
    const shifts = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6];
    const dx = shifts[Math.floor(j / 3) % 13],
      dy = shifts[Math.floor(j / 39) % 13];
    data = transform(data.fen, data.line, "shift", dx, dy);
  }
  const setup = readFen(data.fen);
  if (relocate) {
    // Move a king that is not part of the motif. Recheck the entire position below.
    const own = setup.turn,
      other = own === "white" ? "black" : "white";
    const color = [
      "castling",
      "defensiveMove",
      "escape",
      "enPassant",
      "promotion",
    ].includes(kind)
      ? other
      : own;
    const from = setup.board.kingOf(color);
    const to = (j * 29 + (attempt % rows.length) * 11) % 64;
    if (setup.board.get(to)) return;
    setup.board.set(to, setup.board.take(from));
  }
  for (let i = 0; i < (opts.noise || 0); i++) {
    const sq = (attempt * 19 + i * 13 + 17) % 64;
    if (setup.board.get(sq) || sq < 8 || sq >= 56) return;
    setup.board.set(sq, parsePiece(i % 2 ? "P" : "p"));
  }
  for (const spec of (opts.place || "")
    .trim()
    .split(/[,，\s]+/)
    .filter(Boolean)) {
    if (!/^[KQRBNPkqrbnp-][a-h][1-8]$/.test(spec))
      throw Error("配置示例 / Example: Ne4 -a2");
    const sq = parseSquare(spec.slice(1));
    if (spec[0] === "-") setup.board.take(sq);
    else setup.board.set(sq, parsePiece(spec[0]));
  }
  const f = fen(position(makeFen(setup))),
    p = position(f),
    board = p.board;
  const pcs = [...board].map(([, pc]) => makePiece(pc));
  const enemyKing = board.kingOf(p.turn === "white" ? "black" : "white");
  const edge =
    [0, 7].includes(enemyKing % 8) || [0, 7].includes(enemyKing >> 3);
  if ((opts.zone === "edge" && !edge) || (opts.zone === "center" && edge))
    return;
  if (p.isCheck() && !["escape", "defensiveMove"].includes(kind) && !opts.place)
    return;
  if (
    (opts.min && pcs.length < opts.min) ||
    (opts.max && pcs.length > opts.max) ||
    [...(opts.require || "")].some(
      (k) =>
        pcs.filter((x) => x === k).length <
        [...opts.require].filter((x) => x === k).length,
    ) ||
    [...(opts.ban || "")].some((k) => pcs.includes(k))
  )
    return;
  const mate = ["mateIn1", "mateIn2"].includes(kind);
  if (opts.unique && !mate)
    throw Error("唯一解仅用于限步杀 / Uniqueness requires a mate search");
  const lines = mate ? mateTree(f, kind === "mateIn2" ? 2 : 1) : [data.line];
  if (
    !lines.length ||
    (opts.unique && new Set(lines.map((l) => l[0])).size !== 1)
  )
    return;
  const { move, san } = decode(p, mate ? lines[0][0] : data.line);
  if (
    (opts.role && board.get(move.from).role !== opts.role) ||
    (opts.capture && !san.includes("x")) ||
    (opts.check && !/[+#]/.test(san))
  )
    return;
  if (!mate && !objective(f, data.line, kind)) return;
  if (
    !mate &&
    ["queenEnd", "rookEnd"].includes(kind) &&
    board.get(move.from)?.role !== (kind === "queenEnd" ? "queen" : "rook")
  )
    return;
  if (
    opts.target &&
    makeSquare(
      san.startsWith("O-O")
        ? move.from + (san.startsWith("O-O-O") ? -2 : 2)
        : move.to,
    ) !== opts.target
  )
    return;
  const item = recordFor(f, lines, kind);
  if (opts.level) item.questions[0].difficulty = opts.level;
  return item;
}

import { parseVariant } from "chessops/pgn";

export function parseGames(text, file = "PGN", variations = false) {
  const out = [];
  for (const [i, game] of parsePgn(text.replace(/^\uFEFF/, "")).entries()) {
    const source = file + " · #" + (i + 1);
    try {
      if (parseVariant(game.headers.get("Variant")) !== "chess")
        throw Error("仅标准棋 / Standard chess only");
      const moves = [],
        p = position(game.headers.get("FEN") || INITIAL_FEN);
      const stack = [{ pos: p, node: game.moves, ply: 1, branch: "" }];
      while (stack.length) {
        const { pos, node, ply, branch } = stack.pop();
        const children = variations ? node.children : node.children.slice(0, 1);
        const next = [];
        for (const [j, child] of children.entries()) {
          const step = decode(pos, child.data.san),
            out = pos.clone();
          out.play(step.move);
          const path = j ? branch + " / " + ply + "." + j : branch;
          moves.push({
            fen: fen(pos),
            side: pos.turn === "white" ? "w" : "b",
            number: pos.fullmoves,
            ply,
            source: source + path,
            played: step.san,
            uci: step.uci,
            after: fen(out),
          });
          if (moves.length > 20000 || path.length > 1024)
            throw Error("PGN too large");
          next.push({ pos: out, node: child, ply: ply + 1, branch: path });
        }
        for (let k = next.length - 1; k >= 0; k--) stack.push(next[k]);
      }
      if (!moves.length) throw Error("未读到走法 / No moves");
      out.push({ source, moves });
    } catch (e) {
      out.push({ source, error: e.message, moves: [] });
    }
  }
  return out;
}
const score = (row) =>
  row.kind === "cp"
    ? row.value
    : Math.sign(row.value) * (100000 - Math.abs(row.value) * 100);
export function extract(step, rows, replies, opts) {
  const best = rows.find((r) => r.rank === 1);
  if (!best?.pv?.length) return;
  const pos = position(step.fen),
    played = position(step.after);
  if (decode(pos, best.pv[0]).uci === step.uci) return;
  const alt = rows.find(
    (r) =>
      r.depth === best.depth &&
      r.pv.length &&
      decode(pos, r.pv[0]).uci === step.uci,
  );
  const reply = replies?.find((r) => r.rank === 1);
  let actual = alt
    ? score(alt)
    : played.isCheckmate()
      ? 100000
      : played.isEnd()
        ? 0
        : reply
          ? -score(reply)
          : null;
  if (actual == null) return;
  const loss = score(best) - actual;
  const missed = best.kind === "mate" && best.value > 0 && actual < 50000;
  if (!missed && loss < opts.threshold) return;
  const q = question();
  const line = best.pv.slice(0, opts.plies);
  insertLine(step.fen, q.root, [], line.join(" "));
  insertLine(step.fen, q.root, [], step.uci);
  const wrong = q.root.children.find((c) => c.uci === step.uci);
  wrong.correct = false;
  const loc = step.number + (step.side === "w" ? "." : "...") + step.played;
  const motifs = [];
  if (missed) motifs.push("mate");
  if (best.kind === "mate" && best.value >= 1 && best.value <= 5)
    motifs.push("mateIn" + best.value);
  for (const kind of [
    "fork",
    "pin",
    "skewer",
    "discoveredAttack",
    "discoveredCheck",
    "doubleCheck",
    "hangingPiece",
    "promotion",
    "enPassant",
    "castling",
    "defensiveMove",
    "escape",
  ]) {
    if (objective(step.fen, line[0], kind)) motifs.push(kind);
  }
  if (score(best) >= -60 && actual <= -150) motifs.push("defensiveMove");
  if (score(best) >= -50 && score(best) <= 50 && actual < -100)
    motifs.push("equality");
  if (
    line.length >= 3 &&
    (line.some((m) => /^[a-h][1-8][a-h][18][qrnb]$/.test(m)) ||
      q.root.children[0].san.match(/[x+#]/) ||
      motifs.length)
  )
    motifs.push("combination");
  if (q.root.children[0].san.includes("x")) motifs.push("capture");
  if (
    rows.some(
      (r) =>
        r.rank === 2 &&
        r.depth === best.depth &&
        score(best) - score(r) >= opts.threshold,
    ) &&
    score(best) >= -70 &&
    actual < -120
  )
    motifs.push("onlyDefenseCandidate");
  if (line.length > 1) {
    const a = decode(pos, line[0]).move,
      mid = after(pos, a),
      replyMove = decode(mid, line[1]).move;
    if (
      replyMove.to === a.to &&
      value[pos.board.get(a.from).role] >
        (value[pos.board.get(a.to)?.role] || 0)
    )
      motifs.push("sacrificeCandidate");
  }
  if (opts.type && opts.type !== "error" && !motifs.includes(opts.type)) return;
  q.zh = "请找出更好的着法。";
  q.en = "Find a better move.";

  return makeRecord({
    fen: step.fen,
    title: loc,
    tags: [...new Set(["error", ...motifs])].join(" "),
    source: step.source + " · " + loc,
    questions: [q],
    origin: {
      ply: step.ply,
      played: step.played,
      best: best.pv[0],
      depth: best.depth,
      after: step.after,
      loss: Math.abs(actual) > 50000 || best.kind === "mate" ? null : loss,
      missed,
    },
  });
}
export function explain(item, en = false) {
  const q = item.questions[0],
    p = position(item.fen),
    line = [];
  let node = q.root;
  while ((node = node.children.find((x) => x.correct !== false))) {
    const { move, san } = decode(p, node.uci);
    const hit = p.board.get(move.to);
    const info = [];
    if (san.includes("x"))
      info.push(
        (en ? "captures " : "吃掉") +
          (hit ? makePiece(hit) : en ? "pawn" : "兵"),
      );
    if (move.promotion) info.push(en ? "promotion" : "升变");
    if (san.startsWith("O-O")) info.push(en ? "castle" : "王车易位");
    p.play(move);
    if (p.isCheckmate()) info.push(en ? "checkmate" : "将死");
    else if (p.isCheck()) info.push(en ? "check" : "将军");
    else if (p.isStalemate()) info.push(en ? "stalemate" : "逼和");
    if (line.length === 0) {
      const kind = item.tags.split(" ").find((k) => themes[k]);
      if (kind) info.push(themes[kind][+en]);
      if (kind === "fork" && p.board.get(move.to)) {
        const names = [
          ...hits(p.board, move.to).intersect(p.board[p.turn]),
        ].map(makeSquare);
        if (names.length > 1)
          info.push((en ? "attacks " : "同时攻击 ") + names.join(", "));
      }
      if (kind === "pin" || kind === "skewer") {
        const piece = p.board.get(move.to);
        const enemy = p.board[p.turn],
          visible = hits(p.board, move.to);
        for (const target of visible.intersect(enemy)) {
          const ray = attacks(piece, move.to, p.board.occupied.without(target))
            .diff(visible)
            .intersect(enemy);
          for (const rear of ray)
            info.push([move.to, target, rear].map(makeSquare).join(" → "));
        }
      }
      if (["queenEnd", "rookEnd"].includes(kind)) {
        const king = p.board.kingOf(p.turn);
        info.push(
          (en ? "King moves: " : "对方王可走 ") +
            [...p.dests(king)].map(makeSquare).join(", "),
        );
      }
      if (kind === "enPassant")
        info.push(
          en
            ? "Only available immediately after the pawn advances two squares"
            : "只有对方兵刚走两格后才能立即吃过路兵",
        );
      if (kind === "castling")
        info.push(
          en
            ? "Check the king's path before castling"
            : "检查王的起点、经过格与落点是否受攻",
        );
      if (!item.origin && item.tags.includes("mateIn2") && node.children.length)
        info.push((en ? "defenses: " : "防守数 ") + node.children.length);
    }
    line.push(san + (info.length ? " (" + info.join(" · ") + ")" : ""));
  }
  const src = item.origin;
  return (
    (src
      ? (en ? "Game move " : "实战走了 ") +
        src.played +
        (en ? " · consider " : " · 建议 ")
      : "") + line.join(" → ")
  );
}
export function similar(f, g) {
  if (keyOf(f) === keyOf(g)) return "exact";
  if (keyOf(transform(f, "", "color").fen) === keyOf(g)) return "color";
  if (
    f.split(" ")[2] === "-" &&
    keyOf(transform(f, "", "file").fen) === keyOf(g)
  )
    return "file";
  const a = position(f),
    b = position(g);
  const material = (p) =>
    [...p.board]
      .map(([, pc]) => makePiece(pc))
      .sort()
      .join("");
  if (a.turn === b.turn && material(a) === material(b)) return "material";
  return "";
}
export function courseData(raw) {
  if (
    raw?.version !== 1 ||
    !Array.isArray(raw.courses) ||
    !raw.courses.length ||
    raw.courses.length > 50
  )
    throw Error("课程格式无效 / Invalid curriculum");
  const clean = (x) => {
    if (typeof x !== "string" || !x.trim() || x.length > 120)
      throw Error("名称无效 / Invalid name");
    return x.trim();
  };
  return {
    version: 1,
    courses: raw.courses.map((c) => {
      if (!Array.isArray(c.units) || c.units.length > 200)
        throw Error("章节数量无效 / Invalid unit count");
      return {
        name: clean(c.name),
        ...(c.checks
          ? {
              checks: Object.fromEntries(
                c.units
                  .flatMap((u) => (u.sets || []).flat())
                  .filter(
                    (id) =>
                      typeof c.checks[id] === "string" &&
                      /^[a-f0-9]{64}$/.test(c.checks[id]),
                  )
                  .map((id) => [id, c.checks[id]]),
              ),
            }
          : {}),
        units: c.units.map((u) => ({
          name: clean(u.name),
          sets: ["demo", "class", "home"].map((_, j) => {
            const ids = u.sets?.[j] || [];
            if (
              !Array.isArray(ids) ||
              ids.length > 200 ||
              ids.some((id) => !Number.isSafeInteger(id) || id < 1)
            )
              throw Error("编号无效 / Invalid puzzle IDs");
            return [...new Set(ids)];
          }),
        })),
      };
    }),
  };
}

export function checkedVariation(f, line, kind) {
  if (!kind) return recordFor(f, [line], "variation");
  let lines = [line];
  if (["mateIn1", "mateIn2"].includes(kind)) {
    const depth = kind === "mateIn1" ? 1 : 2;
    if (depth === 2 && position(f).board.occupied.size() > 12)
      throw Error(
        "二步杀变式验证最多 12 子 / Use up to 12 pieces for a mate-in-two check",
      );
    lines = mateTree(f, depth);
    if (!lines.some((l) => l.join(" ") === line))
      throw Error("解答未通过限步杀核对 / Line is not a verified mate");
  } else if (!objective(f, line, kind))
    throw Error("首着不符合教学目标 / Objective not met");
  return recordFor(f, lines, kind);
}
