import { settings, weights, factors, estimate, levelLabel } from "./smart.mjs";
import { isEnglish } from "./language.mjs";
import { t, button, esc } from "./puzzle-editor.mjs";
const select = (id, items, value) =>
  '<select id="' +
  id +
  '">' +
  items
    .map(
      ([k, a, b]) =>
        '<option value="' +
        k +
        '" ' +
        (String(value) === String(k) ? "selected" : "") +
        ">" +
        esc(t(a, b)) +
        "</option>",
    )
    .join("") +
  "</select>";
export function controls140() {
  const cfg = settings();
  return (
    '<details id="smart140"><summary>' +
    t("智能出题与难度设置", "Smart generation & levels") +
    "</summary>" +
    "<label>" +
    t("估算范围（按自动难度筛选）", "Estimated level filter") +
    select(
      "range140",
      [
        ["", "不限", "Any"],
        ["easy", "基础 1–3", "Easy 1–3"],
        ["mid", "进阶 4–7", "Intermediate 4–7"],
        ["hard", "挑战 8–10", "Hard 8–10"],
      ],
      "",
    ) +
    "</label>" +
    "<label>" +
    t("难度显示", "Level display") +
    select(
      "display140",
      [
        ["both", "层级与五星", "Band and stars"],
        ["name", "教学层级", "Band"],
        ["stars", "五星", "Stars"],
        ["ten", "十级", "Ten levels"],
      ],
      cfg.display || "both",
    ) +
    "</label>" +
    "<details><summary>" +
    t("估算权重 · 0 至 4", "Weights · 0 to 4") +
    '</summary><div class="form8">' +
    factors
      .map(
        ([z, e], i) =>
          "<label>" +
          t(z, e) +
          '<input type="number" min="0" max="4" step="0.25" id="weight140_' +
          i +
          '" value="' +
          esc(cfg.weights?.[i] ?? weights[i]) +
          '"></label>',
      )
      .join("") +
    "</div>" +
    button("default140", t("恢复权重", "Reset weights")) +
    "</details>" +
    '<div class="form8"><label>' +
    t("深度上限", "Depth") +
    select(
      "depth140",
      [8, 12, 16, 20].map((n) => [n, n, n]),
      cfg.depth || 12,
    ) +
    "</label><label>" +
    t("每局面时间", "Time per position") +
    select(
      "ms140",
      [500, 1500, 3000, 5000].map((n) => [n, n + " ms", n + " ms"]),
      cfg.ms || 1500,
    ) +
    "</label><label>" +
    t("候选线数", "Lines") +
    select(
      "multi140",
      [2, 3, 5, 8].map((n) => [n, n, n]),
      cfg.multi || 3,
    ) +
    "</label><label>" +
    t("复核容差（兵）", "Tolerance in pawns") +
    '<input id="tol140" type="number" min="0" max="5" step="0.01" value="' +
    esc(cfg.tolerance ?? 0.3) +
    '"></label></div>' +
    button("save140", t("保存设置", "Save settings")) +
    "<hr><label>" +
    t("从局面生成引擎题", "Engine exercise from") +
    select(
      "from140",
      [
        ["selected", "当前习题", "Selected puzzle"],
        ["basket", "当前题篮（按最多题数）", "Basket (max puzzles)"],
        ["game", "主棋盘", "Study board"],
        ["fen", "输入 FEN", "Paste FEN"],
      ],
      "selected",
    ) +
    "</label>" +
    '<textarea id="position140" rows="2" placeholder="FEN"></textarea><label>' +
    t("主线最多半步", "Maximum plies") +
    select(
      "plies140",
      [1, 3, 5, 7, 9, 11].map((n) => [n, n, n]),
      5,
    ) +
    '</label><label class="check9"><input type="checkbox" id="gap140">' +
    t(
      "要求首着明显领先（至少一兵或仅首选显示杀棋）",
      "Require a clear first move (one pawn or mate signal)",
    ) +
    "</label>" +
    button("smartDraft", t("生成引擎草稿", "Create engine draft")) +
    "<p>" +
    t(
      "仅取引擎搜索到的主线，不证明唯一解。权重和复核参数保存后生效。",
      "Uses the searched line only. Uniqueness is not proven. Save weights and review settings to apply.",
    ) +
    "</p></details>"
  );
}
export function save140(el, reset = false) {
  const cfg = settings();
  if (reset) {
    weights.forEach((v, i) => (el("weight140_" + i).value = v));
  }
  for (const x of el("smart140").querySelectorAll('input[type="number"]'))
    if (x.value === "" || !x.reportValidity())
      throw Error(t("请检查权重和容差", "Check weights and tolerance"));
  const newCfg = {
    ...cfg,
    weights: weights.map((_, i) => +el("weight140_" + i).value),
    display: el("display140").value,
    depth: +el("depth140").value,
    ms: +el("ms140").value,
    multi: +el("multi140").value,
    tolerance: +el("tol140").value,
  };
  localStorage.setItem("jySmart140", JSON.stringify(newCfg));
  return newCfg;
}
export function suggestion(item) {
  const cfg = settings(),
    info = estimate(item, cfg.weights),
    en = isEnglish();
  const reasons = info.contributions
    .map((v, i) => [v, factors[i][+en]])
    .filter(([v]) => v > 0)
    .sort((a, b) => b[0] - a[0])
    .slice(0, 3)
    .map((x) => x[1]);
  return (
    '<div id="estimate140"><strong>' +
    t("建议 ", "Suggested ") +
    info.level +
    "/10 · " +
    levelLabel(info.level, en, cfg.display) +
    "</strong><p>" +
    info.pieces +
    t(" 子 · ", " pieces · ") +
    info.plies +
    t(" 半步 · ", " plies · ") +
    info.candidates +
    t(" 种合法首着", " legal first moves") +
    "</p>" +
    reasons.join(" · ") +
    "</div>" +
    button("apply140", t("采用建议难度", "Apply estimate")) +
    button("audit140", t("逐着复核主线", "Review main line"))+button("tree200",t("复核全部小问和变化","Review all questions and lines"))
  );
}
