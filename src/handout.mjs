import { position, decode, insertLine } from "./puzzle-core.mjs";
import { fen, makeSquare } from "./game.mjs";
import { caption } from "./topics.cjs";
import { diagram } from "./worksheet.mjs";

const grades = [
  [
    "",
    "精彩",
    "好棋",
    "正确",
    "可接受",
    "一般",
    "不精确",
    "错误",
    "严重错误",
    "唯一着法",
  ],
  [
    "",
    "Brilliant",
    "Good",
    "Correct",
    "Acceptable",
    "Ordinary",
    "Inaccuracy",
    "Mistake",
    "Blunder",
    "Only move",
  ],
];
function notation(pos, step, to, mode) {
  const { san, move, uci } = step;
  const piece = pos.board.get(move.from);
  const roles = ["king", "queen", "rook", "bishop", "knight", "pawn"];
  const symbol = (role) => "KQRBNP"[roles.indexOf(role)];
  const zh = (role) => "王后车象马兵"[roles.indexOf(role)];
  const suffix = san.match(/[+#]$/)?.[0] || "";
  const taken = san.includes("x");
  const dest = makeSquare(to);
  if (mode === "uci")
    return makeSquare(move.from) + dest + (uci.slice(4) || "");
  if (mode === "long")
    return (
      (piece.role === "pawn" ? "" : symbol(piece.role)) +
      makeSquare(move.from) +
      (taken ? "x" : "-") +
      dest +
      (move.promotion ? "=" + symbol(move.promotion) : "") +
      suffix
    );
  if (mode === "zh")
    return (
      (san.startsWith("O-O")
        ? san.startsWith("O-O-O")
          ? "长易位"
          : "短易位"
        : zh(piece.role) +
          makeSquare(move.from) +
          (taken ? "吃" : "进") +
          dest +
          (move.promotion ? "升" + zh(move.promotion) : "")) +
      (suffix === "#" ? "将死" : suffix ? "将军" : "")
    );
  if (mode === "glyph")
    return san.replace(
      /[KQRBN]/g,
      (x) => (pos.turn === "white" ? "♔♕♖♗♘" : "♚♛♜♝♞")["KQRBN".indexOf(x)],
    );
  return san;
}
const board = (pos) => fen(pos).split(" ")[0];
export function lesson(row, index, opts = {}, custom = {}) {
  const {
    english = false,
    mode = "key",
    lines = "all",
    notation: style = "san",
    notes = true,
    arrows = true,
  } = opts;
  const t = (a, b) => (english ? b : a);
  const data = JSON.parse(row.body || row.meta || "{}");
  const start = position(row.fen);
  const black = start.turn === "black";
  const title = [
    custom.no ?? String(index + 1).padStart(2, "0"),
    black ? t(opts.showLabels===false?"黑先":"黑方先走", "Black to move") : t(opts.showLabels===false?"白先":"白方先走", "White to move"),
    opts.showLabels===false?"":caption(row, english,opts.labelMode),
  ]
    .filter(Boolean)
    .join(" · ");
  const result = { title, questions: [], lead: custom.lead || "" };
  const qs = data.questions?.length
    ? data.questions
    : [{ root: { children: [] } }];
  if (!data.questions?.length && row.answer?.trim())
    insertLine(row.fen, qs[0].root, [], row.answer);
  for (const [i, q] of qs.entries()) {
    const prompt = (english ? q.en || q.zh : q.zh || q.en) || "";
    const part = {
      prompt: (qs.length > 1 ? "(" + (i + 1) + ") " : "") + prompt,
      notes: notes ? q.notes || "" : "",
      groups: [],
    };
    result.questions.push(part);
    let count = 0;
    function walk(pos, node, label, wrong = false, depth = 0) {
      const group = { label, wrong, moves: [], cards: [] },
        pending = [];
      part.groups.push(group);
      for (;;) {
        if (++count > 6000 || depth > 256)
          throw Error(t("变化过长", "Variation too long"));
        const children = node?.children || [];
        const main =
          children.find((x) => x.correct !== false) ||
          (wrong ? children[0] : null);
        if (lines !== "main") {
          for (const child of children) {
            if (
              child === main ||
              (child.correct === false && lines !== "errors")
            )
              continue;
            pending.push({
              pos: pos.clone(),
              child,
              wrong: wrong || child.correct === false,
            });
          }
        }
        if (!main) break;
        const step = decode(pos, main.uci || main.san);
        const before = board(pos);
        const from = step.move.from,
          to = step.san.startsWith("O-O")
            ? from + (step.san.startsWith("O-O-O") ? -2 : 2)
            : step.move.to;
        const text =
          (pos.fullmoves - start.fullmoves + 1) +
          (pos.turn === "white" ? ". " : "... ") +
          notation(pos, step, to, style);
        const mover = pos.turn;
        pos.play(step.move);
        const state = pos.isCheckmate()
          ? t("将死", "Checkmate")
          : pos.isCheck()
            ? t("将军", "Check")
            : pos.isStalemate()
              ? t("逼和", "Stalemate")
              : "";
        const key = main.key === true;
        const detail = notes
          ? [grades[+english][main.grade], main.note]
              .filter(Boolean)
              .join(" · ")
          : "";
        const move = {
          text,
          key,
          detail,
          state,
          before,
          after: board(pos),
          from,
          to,
          king: pos.isCheck() ? pos.board.kingOf(pos.turn) : undefined,
        };
        if (opts.coverage) {
          move.attackers = [
            ...pos.kingAttackers(to, pos.turn, pos.board.occupied),
          ];
          move.defenders = [
            ...pos.kingAttackers(to, mover, pos.board.occupied),
          ];
        }
        group.moves.push(move);
        node = main;
        if (lines === "first") break;
      }
      for (const [j, m] of group.moves.entries()) {
        const last = j === group.moves.length - 1;
        if (
          mode === "quick" ||
          (mode === "key" &&
            j !== 0 &&
            !m.key &&
            !m.state &&
            !last &&
            !m.detail)
        )
          continue;
        const arrow = arrows ? [m.from, m.to] : null;
        if (mode === "pair" || (j === 0 && mode !== "after"))
          group.cards.push({
            board: m.before,
            black,
            arrow,
            wrong,
            title:
              mode === "pair"
                ? t("走前", "Before") + " · " + m.text
                : t("起始局面", "Start"),
          });
        group.cards.push({
          board: m.after,
          black,
          arrow,
          wrong,
          king: m.king,
          attackers: m.attackers,
          defenders: m.defenders,
          title: [
            mode === "pair" ? t("走后", "After") : "",
            m.key ? "★" : "",
            m.text,
            m.state,
          ]
            .filter(Boolean)
            .join(" · "),
          note: m.detail,
        });
      }
      if (lines === "first") return;
      for (const branch of pending.sort(
        (a, b) => Number(a.wrong) - Number(b.wrong),
      )) {
        const child = branch.child;
        walk(
          branch.pos,
          { children: [{ ...child, correct: true }] },
          (branch.wrong
            ? t("错解与反驳", "Error and refutation")
            : t("变化", "Variation")) +
            " " +
            part.groups.length,
          branch.wrong,
          depth + 1,
        );
      }
    }
    walk(start.clone(), q.root, t("主线", "Main line"));
    if (!part.groups[0].moves.length) {
      part.groups[0].label = t("待补答案", "No solution");
      if (mode !== "quick")
        part.groups[0].cards.push({
          board: board(start),
          black,
          title: t("起始局面", "Start"),
        });
    }
  }
  return result;
}
export function figure(card, opts) {
  const flip =
    opts.orientation === "black" ||
    (opts.orientation === "solver" && card.black);
  const point = (n) => {
    const sq = flip ? 63 - n : n;
    return [
      (opts.coords === false ? 0 : 34) + (sq % 8) * 64 + 32,
      480 - Math.floor(sq / 8) * 64,
    ];
  };
  let overlay = "";
  if (Number.isInteger(card.king)) {
    const [x, y] = point(card.king);
    overlay +=
      '<circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="29" fill="none" stroke="#c13b30" stroke-width="5"/>';
  }
  for (const [squares, color] of [
    [card.attackers, "#d35422"],
    [card.defenders, "#1864ac"],
  ]) {
    for (const sq of squares || []) {
      const [x, y] = point(sq);
      overlay +=
        '<rect x="' +
        (x - 28) +
        '" y="' +
        (y - 28) +
        '" width="56" height="56" rx="6" fill="none" stroke="' +
        color +
        '" stroke-width="5"/>';
    }
  }
  if (card.arrow) {
    const [a, b] = card.arrow.map(point);
    const angle = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
    const len = Math.hypot(b[1] - a[1], b[0] - a[0]) - 12;
    overlay +=
      '<path transform="translate(' +
      a.join(" ") +
      ") rotate(" +
      angle +
      ')" fill="' +
      (card.wrong ? "#ba3925" : "#087755") +
      '" opacity=".8" d="M 10 -5 H ' +
      (len - 22) +
      " v -10 L " +
      len +
      ' 0 l -22 15 v -10 H 10 Z"/>';
  }
  return diagram(card, opts).replace(/<\/svg>$/, overlay + "</svg>");
}
export function blocks(lessons, o) {
  const out = [];
  const t = (a, b) => (o.english ? b : a);
  function line(kind, text) {
    if (text) out.push({ kind, text });
  }
  line("title", o.title);
  line("intro", o.intro);
  if (o.coverage && o.mode !== "quick")
    line(
      "note",
      t(
        "落点控制 · 橙框为对方攻击子，蓝框为己方保护子。仅按几何攻击关系标示，含受牵制的棋子。",
        "Destination control · Orange marks attackers and blue marks defenders. Geometric attacks include pinned pieces.",
      ),
    );
  for (const [i, section] of lessons.entries()) {
    if (i && o.separate) out.push({ kind: "break" });
    line("heading", section.title);
    line("intro", section.lead);
    for (const q of section.questions) {
      line("prompt", q.prompt);
      for (const g of q.groups) {
        const moves = g.moves
          .map((m, i) => (m.key ? "★ " : "") +
            (i ? m.text.replace(/^\d+\.\.\. /, "") : m.text))
          .join("  ");
        line(
          g.wrong ? "error" : "moves",
          [g.label, moves].filter(Boolean).join(" · "),
        );
        if (o.mode === "quick") {
          for (const m of g.moves)
            if (m.detail) line("note", m.text + " · " + m.detail);
        }
        const columns = o.mode === "pair" ? 2 : o.columns;
        for (let k = 0; k < g.cards.length; k += columns)
          out.push({
            kind: "figures",
            columns,
            cards: g.cards.slice(k, k + columns),
          });
      }
      if (q.notes) line("note", t("解析", "Explanation") + " · " + q.notes);
    }
  }
  line("intro", o.summary);
  return out;
}
