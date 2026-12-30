import { legal } from "./judging.mjs";
import { decode } from "./puzzle-core.mjs";
import { makeUci, makeSquare } from "chessops/util";
import { t, esc, button } from "./puzzle-editor.mjs";
import { here, advance, duplicate, best } from "./lecture-core.mjs";

export const forms = [
  ["move", "棋盘走棋", "Play moves"],
  ["line", "完整记谱", "Full line"],
  ["single", "单选 · 预设首着", "One recorded move"],
  ["multiple", "多选 · 预设首着", "All recorded moves"],
  ["judge", "判断 · 预设首着", "Recorded move?"],
  ["from", "点出起始棋子", "Pick starting piece"],
  ["to", "点出目标格", "Pick destination"],
  ["arrow", "画首着箭头", "Draw first move"],
  ["pen", "手写 · 教师判断", "Write · teacher review"],
  ["oral", "口答 · 教师判断", "Oral · teacher review"],
];
const shuffle = (items) => {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
};
export function formFor(b, kind) {
  const pos = here(b).pos;
  const moves = b.q.root.children.filter((m) => m.correct !== false);
  const pairs = moves.map((m) => {
    const { move, san } = decode(pos, m.uci);
    return [
      makeSquare(move.from),
      makeSquare(
        san.startsWith("O-O")
          ? move.from + (san.startsWith("O-O-O") ? -2 : 2)
          : move.to,
      ),
    ];
  });
  const manual = !moves.length || kind === "oral" || kind === "pen";
  const check = button("checkForm", t("提交答案", "Submit answer"), "primary");
  if (manual)
    return {
      kind: kind === "pen" ? kind : "oral",
      html: button(
        "judgeKey",
        t("教师揭答并判断", "Reveal for review"),
        "primary",
      ),
    };
  if (kind === "line")
    return {
      kind,
      html: '<textarea id="line8" placeholder="SAN / UCI"></textarea>' + check,
    };
  if (kind === "arrow" || kind === "from" || kind === "to")
    return {
      kind,
      html:
        kind === "arrow" ? check + button("clearInk", t("重画", "Clear")) : "",
      matches: (a, z) =>
        pairs.some(([from, to]) =>
          kind === "from"
            ? a === from
            : kind === "to"
              ? a === to
              : a === from && z === to,
        ),
    };
  const answers = new Set(moves.map((m) => m.uci));
  const others = shuffle(
    [...legal(pos)]
      .map((m) => decode(pos, makeUci(m)))
      .filter((m) => !answers.has(m.uci)),
  );
  if (kind === "judge") {
    const item = others.length && Math.random() < 0.5 ? others[0] : moves[0];
    return {
      kind,
      html:
        "<p>" +
        esc(item.san) +
        t(" 是预设正确首着吗？", " is a recorded solution move?") +
        "</p>" +
        button("judge:yes", t("是", "Yes")) +
        button("judge:no", t("否", "No")),
      yes: answers.has(item.uci),
    };
  }
  const multi = kind === "multiple";
  const choices = shuffle([
    ...(multi ? moves : [shuffle(moves)[0]]),
    ...others.slice(0, 3),
  ]);
  return {
    kind,
    html:
      "<p>" +
      t("选择题库记录的正确首着", "Select recorded solution moves") +
      "</p>" +
      choices
        .map(
          (item, i) =>
            `<label><input name="candidate8" type="${multi ? "checkbox" : "radio"}" value="${i}"> ${esc(item.san)}</label>`,
        )
        .join("") +
      check,
    matches: (indices) =>
      indices.length === (multi ? moves.length : 1) &&
      indices.every((n) => answers.has(choices[n].uci)),
  };
}
export function validateLine(b, input) {
  const copy = duplicate(b);
  const tokens = input
    .replace(/\d+\.(?:\.\.)?/g, " ")
    .trim()
    .split(/\s+/);
  for (const token of tokens) {
    const { uci } = decode(here(copy).pos, token);
    if (
      !here(copy).node?.children.some(
        (m) => m.uci === uci && m.correct !== false,
      )
    )
      return false;
    advance(copy, token);
  }
  return !best(copy);
}
export function arrowSquares(b) {
  const pts = b.ink.at(-1)?.points || [];
  return pts.map(([x, y]) =>
    x < 0 || x >= 800 || y < 0 || y >= 800
      ? ""
      : makeSquare(
          (Math.floor(x / 100) + 8 * (7 - Math.floor(y / 100))) ^
            (b.flip ? 63 : 0),
        ),
  );
}
