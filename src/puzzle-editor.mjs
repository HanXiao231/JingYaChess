import prep from "./prep.cjs";
import { scanPosition } from "./scan.mjs";
import { INITIAL_FEN, readFen, makeFen } from "./game.mjs";
import { parsePiece } from "chessops/fen";
import { makeSquare } from "chessops/util";
import { piece } from "./pieces.mjs";
import { isEnglish } from "./language.mjs";
import {
  question,
  follow,
  insertLine,
  fromPGN,
  mainLine,
  makeRecord,
} from "./puzzle-core.mjs";
import { diagram } from "./tactics.mjs";
export const t = (zh, en) => (isEnglish() ? en : zh);
export const esc = (x) =>
  String(x ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export const button = (a, label, cls = "") =>
  '<button type="button" class="' +
  cls +
  '" data-do="' +
  a +
  '">' +
  label +
  "</button>";
export function playBoard(f, flipped, selected) {
  let i = 0;
  return diagram({ fen: f }, flipped).replace(
    /<div class="(lt|dk)">/g,
    (_, c) => {
      let sq = i++ ^ 56 ^ (flipped ? 63 : 0);
      return (
        '<div class="' +
        c +
        (sq === selected ? " marked" : "") +
        '" data-square="' +
        makeSquare(sq) +
        '" data-index="' +
        sq +
        '">'
      );
    },
  );
}
export function openEditor(row, getGame, saved, draftId = "new") {
  const continuous = !row && draftId === "new";
  const readLocal = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  };
  let positions = readLocal("jyPositions190", []);
  if (!Array.isArray(positions)) positions = [];
  let prefs = readLocal("jyEntry190", {
    mode: "game",
    carry: ["number", "folder", "tags", "author", "source", "page"],
  });
  if (!Array.isArray(prefs?.carry)) prefs = { mode: "game", carry: ["number"] };
  const empty = "8/8/8/8/8/8/8/8 w - - 0 1";
  function startFen() {
    if (prefs.mode === "initial") return INITIAL_FEN;
    if (prefs.mode === "empty") return empty;
    if (prefs.mode === "saved")
      return positions.find((x) => x.name === prefs.name)?.fen || getGame();
    return getGame();
  }
  function remember(mode, name) {
    if (!continuous) return;
    prefs = { ...prefs, mode, name };
    localStorage.jyEntry190 = JSON.stringify(prefs);
  }
  function entryControls() {
    const list = positions
      .map(
        (entry, n) =>
          '<option value="' +
          n +
          '" ' +
          (entry.name === prefs.name ? "selected" : "") +
          ">" +
          esc(entry.name) +
          "</option>",
      )
      .join("");
    const labels = {
      number: t("编号递增", "Increment reference"),
      folder: t("目录", "Folder"),
      tags: t("标签", "Tags"),
      author: t("作者", "Author"),
      source: t("来源", "Source"),
      page: t("章节页码", "Chapter/page"),
      title: t("标题", "Title"),
    };
    return (
      '<details class="advanced190" id="entry190"><summary>' +
      t("常用局面", "Saved positions") +
      (continuous ? t("与连续录题", " and continuous entry") : "") +
      '</summary><div class="bar081"><select id="saved190">' +
      list +
      "</select>" +
      button("usePosition", t("使用", "Use")) +
      button("dropPosition", t("删除", "Delete")) +
      '</div><div class="bar081"><input id="name190" maxlength="60" placeholder="' +
      t("新局面名称", "Position name") +
      '">' +
      button("keepPosition", t("保存当前起点", "Save starting position")) +
      "</div>" +
      (continuous
        ? "<small>" +
          t(
            "下一题沿用下列字段。编号末尾数字自动加一，保留前导零。起点沿用上次选择的当前棋谱、初始、清空或常用局面。",
            "Carry these fields forward. Trailing digits increment with leading zeros preserved. The last game, start, empty or saved position mode is remembered.",
          ) +
          '</small><div class="bar081">' +
          prep.inheritable
            .map(
              (k) =>
                '<label><input type="checkbox" data-carry="' +
                k +
                '" ' +
                (prefs.carry.includes(k) ? "checked" : "") +
                ">" +
                labels[k] +
                "</label>",
            )
            .join("") +
          "</div>"
        : "") +
      "</details>"
    );
  }
  const from = row?.body ? JSON.parse(row.body) : null;
  if (from && row.category !== "mine") {
    delete from.id;
    delete from.rev;
  }
  let doc = from || {
    fen: row?.fen || (continuous ? startFen() : getGame()),
    title: "",
    ...(row?.category === "lichess"
      ? {
          source: JSON.parse(row.meta).url,
          tags: JSON.parse(row.meta).tags,
          rating: JSON.parse(row.meta).rating,
        }
      : {}),
    questions: [question()],
    created: new Date().toISOString(),
  };
  if (!from && row?.answer)
    insertLine(doc.fen, doc.questions[0].root, [], row.answer);
  if (Number.isSafeInteger(row?.id) && row.id > 0 && row.category !== "mine")
    doc.origin200 = { id: row.id, fen: row.fen, category: row.category };
  let compared;
  const draftKey = "editor081-" + (from?.id || draftId);
  const d = document.createElement("dialog");
  d.className = "studio";
  d.id = "author";
  document.body.append(d);
  d.showModal();
  let i = 0,
    path = [],
    tool = "",
    selected,
    flip = !!doc.flipped,
    activeNode,
    history = [],
    locked = false;
  const find = (s) => d.querySelector(s),
    ask = () => doc.questions[i];
  const notice = (s, bad = true) => {
    find(".notice").textContent = s;
    find(".notice").classList.toggle("bad", bad);
  };
  const cache = () => {
    try {
      localStorage.setItem(draftKey, JSON.stringify(doc));
    } catch {
      notice(t("草稿保存失败", "Draft unavailable"));
    }
  };
  const field = (target, k, label, type = "text") =>
    "<label>" +
    label +
    (type === "area"
      ? '<textarea rows="2" data-key="' +
        k +
        '" data-target="' +
        target +
        '">' +
        esc(values(target)[k]) +
        "</textarea>"
      : '<input data-key="' +
        k +
        '" data-target="' +
        target +
        '" type="' +
        type +
        '" value="' +
        esc(values(target)[k]) +
        '">') +
    "</label>";
  const values = (k) => (k === "doc" ? doc : k === "q" ? ask() : activeNode);
  const meta = (...a) => field("doc", ...a),
    detail = (...a) => field("q", ...a);
  let lineTimer;
  function previewLine() {
    clearTimeout(lineTimer);
    const output = find("#lineCheck190"),
      field = find("#line081");
    output.textContent = "";
    if (!field.value.trim()) return;
    lineTimer = setTimeout(() => {
      if (!d.open || !field.isConnected || !field.value.trim()) return;
      try {
        insertLine(doc.fen, structuredClone(ask().root), path, field.value);
        output.textContent = t(
          "走法合法，按回车追加",
          "Legal line. Press Enter to add.",
        );
        output.className = "ok091";
      } catch (e) {
        output.textContent = e.message;
        output.className = "bad091";
      }
    }, 240);
  }
  function paint() {
    previewLine();
    let f = doc.fen,
      valid = true;
    try {
      const result = follow(f, ask().root, path);
      activeNode = result.node;
      f = makeFen(result.pos.toSetup());
      notice(
        path.length
          ? t("正在录入变化", "Recording variation")
          : t("局面合法", "Legal position"),
        false,
      );
    } catch (e) {
      notice(e.message);
      valid = false;
      activeNode = ask().root;
    }
    find("#authorBoard").innerHTML = playBoard(f, flip, selected);
    find("#authorTurn").textContent =
      f.split(" ")[1] === "w"
        ? t("白方走", "White to move")
        : t("黑方走", "Black to move");
    find("#savePuzzle").disabled = !valid;
    if (continuous) find("[data-do=saveNext]").disabled = !valid;
    const branch = (node, route) =>
      node.children
        .map((m, j) => {
          const p = [...route, j];
          return (
            '<div class="branch081">' +
            button(
              "go:" + p.join(","),
              (j ? "↳ " : "") +
                (m.correct === false ? "✗ " : "") +
                esc(m.san) +
                (m.key ? " ★" : ""),
              String(p) === String(path) ? "chosen" : "",
            ) +
            (m.note ? "<small>" + esc(m.note) + "</small>" : "") +
            branch(m, p) +
            "</div>"
          );
        })
        .join("");
    find("#tree081").innerHTML =
      button("start", t("起点", "Start"), path.length ? "" : "chosen") +
      branch(ask().root, []);
    find("#node081").innerHTML = path.length
      ? '<div class="bar081">' +
        button(
          "correct",
          activeNode.correct === false
            ? t("错解 · 改为正解", "Error → correct")
            : t("正解 · 标为错解", "Correct → error"),
        ) +
        button("key", activeNode.key ? "★" : "☆") +
        button("promote", t("设主线", "Promote")) +
        button("remove", t("删除分支", "Delete branch")) +
        "</div>" +
        field("node", "note", t("本步讲解 / 错因", "Move note / error")) +
        field("node", "hint", t("本步提示", "Hint")) +
        (activeNode.correct === false
          ? field(
              "node",
              "mark",
              t("错后标记格（如 e4 f5）", "Highlight after error (e4 f5)"),
            ) +
            "<label>" +
            t("重试方式", "Retry") +
            '<select data-target="node" data-key="retry">' +
            [
              ["here", "当前步", "This move"],
              ["start", "从头开始", "Restart"],
              ["hint", "带提示重试", "Retry with hint"],
            ]
              .map(
                ([v, z, en]) =>
                  '<option value="' +
                  v +
                  '" ' +
                  (activeNode.retry === v ? "selected" : "") +
                  ">" +
                  t(z, en) +
                  "</option>",
              )
              .join("") +
            "</select></label>"
          : "") +
        "<label>" +
        t("教学评价", "Move rating") +
        '<select data-target="node" data-key="grade">' +
        [
          "—",
          "精彩",
          "好棋",
          "正确",
          "可接受",
          "一般",
          "不精确",
          "错误",
          "严重错误",
          "唯一着法",
        ]
          .map(
            (z, n) =>
              '<option value="' +
              n +
              '" ' +
              (+activeNode.grade === n ? "selected" : "") +
              ">" +
              t(
                z,
                [
                  "—",
                  "Brilliant",
                  "Good",
                  "Correct",
                  "Acceptable",
                  "Normal",
                  "Inaccuracy",
                  "Mistake",
                  "Blunder",
                  "Only move",
                ][n],
              ) +
              "</option>",
          )
          .join("") +
        "</select></label>"
      : "";
  }
  function ruleSelect(k, options, labels) {
    return (
      '<select data-target="q" data-key="' +
      k +
      '">' +
      options
        .map(
          (v, j) =>
            '<option value="' +
            v +
            '" ' +
            (ask()[k] === v ? "selected" : "") +
            ">" +
            t(
              labels[j],
              {
                attack: "Attack target",
                loose: "Attack undefended piece",
                guard: "Protect target",
                net: "Net material gain",
              }[v] || v,
            ) +
            "</option>",
        )
        .join("") +
      "</select>"
    );
  }
  function render() {
    const draft = localStorage.getItem(draftKey);
    d.innerHTML =
      '<div class="bar081 heading"><strong>' +
      t("习题编辑器", "Puzzle editor") +
      '</strong><span class="grow"></span>' +
      (draft ? button("recover", t("恢复草稿", "Recover draft")) : "") +
      button("draft", t("存草稿", "Save draft")) +
      (continuous ? button("saveNext", t("保存并下一题", "Save & next")) : "") +
      '<button id="savePuzzle" data-do="save" class="primary">' +
      t("保存入库", "Save puzzle") +
      "</button>" +
      button("exit", "✕") +
      "</div>" +
      '<div class="columns081"><section><div class="bar081">' +
      button("game", t("当前棋谱", "Current game")) +
      button("initial", t("初始", "Start")) +
      button("empty", t("清空", "Clear")) +
      button("flip", t("翻转", "Flip")) +
      button("turn", t("换先手", "Turn")) +
      "</div>" +
      '<div id="authorBoard"></div><div class="bar081"><b id="authorTurn"></b><select id="promote081" title="升变 / Promotion"><option value="q">♕</option><option value="r">♖</option><option value="b">♗</option><option value="n">♘</option></select>' +
      button("moves", t("录入着法", "Moves"), tool ? "" : "chosen") +
      button("erase", t("擦除", "Erase"), tool === "-" ? "chosen" : "") +
      '</div><div id="palette081">' +
      [..."KQRBNPkqrbnp"]
        .map((k) =>
          button(
            "piece:" + k,
            piece(parsePiece(k)),
            k === tool ? "chosen" : "",
          ),
        )
        .join("") +
      '</div><div class="notice"></div>' +
      '<textarea id="startFen" rows="2">' +
      esc(doc.fen) +
      '</textarea><div class="bar081">' +
      button("scanPosition", t("截图录题", "Scan board")) +
      button("applyFen", t("应用 FEN", "Apply FEN")) +
      button("paste", t("粘贴 FEN", "Paste FEN")) +
      button("copy", t("复制", "Copy")) +
      "</div><small>" +
      t(
        "截图出题：在棋谱页识别并确认图片，再选「当前棋谱」。",
        "For a screenshot, confirm it in Game analysis, then choose Current game.",
      ) +
      "</small></section>" +
      "<section>" +
      entryControls() +
      meta("title", t("标题", "Title")) +
      '<div class="bar081">' +
      doc.questions
        .map((_, j) =>
          button("ask:" + j, "Q" + (j + 1), j === i ? "chosen" : ""),
        )
        .join("") +
      button("more", t("＋ 小问", "+ Question")) +
      (doc.questions.length > 1
        ? button("less", t("移除此问", "Remove question"))
        : "") +
      "</div>" +
      detail("zh", "题干 · 中文") +
      detail("en", "Prompt · English") +
      '<div class="bar081">' +
      button("auto", t("生成题干", "Auto prompt")) +
      button("template", t("套用模板", "Use template")) +
      button("remember", t("存为模板", "Save template")) +
      "</div>" +
      '<div class="bar081"><b>' +
      t("答案树", "Solution tree") +
      "</b>" +
      button("back", "←") +
      button("start", t("回到起点", "Root")) +
      '</div><div id="tree081"></div><div id="node081"></div>' +
      '<div class="bar081"><input id="line081" placeholder="SAN / UCI · e4 e5 Nf3">' +
      button("line", t("追加", "Add")) +
      '</div><small id="lineCheck190" aria-live="polite"></small>' +
      "<small>" +
      t(
        "点击棋子和目标格录入。回到任一节点改走可添加变例。",
        "Click two squares to record. Return to any node to branch.",
      ) +
      "</small>" +
      detail("notes", t("本问解析", "Explanation"), "area") +
      "<details><summary>" +
      t("判题与目标", "Grading and goal") +
      "</summary>" +
      ruleSelect(
        "mode",
        ["multi", "strict", "goal", "hybrid", "engine", "teacher", "show"],
        ["多答案", "严格主线", "按目标", "混合", "引擎", "教师判断", "展示"],
      ) +
      ruleSelect(
        "goal",
        [
          "mate",
          "check",
          "capture",
          "reach",
          "material",
          "legal",
          "attack",
          "loose",
          "guard",
          "net",
        ],
        [
          "限步将死",
          "将军",
          "吃子",
          "到达指定格",
          "本步得到子力",
          "合法走法",
          "走子攻击目标格敌子",
          "走子攻击目标格无根子",
          "走子保护目标格己子",
          "相对起始局面净得子力",
        ],
      ) +
      detail(
        "limit",
        t("杀棋步数（默认 1）", "Mate in (default 1)"),
        "number",
      ) +
      detail("target", t("目标格，例如 e4", "Target square, e.g. e4")) +
      detail("gain", t("子力值", "Material gain"), "number") +
      detail("hint", t("思路提示", "Hint")) +
      "</details>" +
      '<div class="pair081">' +
      detail("difficulty", t("难度 1–10", "Level 1–10"), "number") +
      "</div>" +
      "<details><summary>" +
      t("导入 PGN · 选择主线起点", "Import PGN from main line") +
      '</summary><textarea id="pgn081"></textarea><label>' +
      t("跳过半回合", "Skip plies") +
      '<input type="number" min="0" value="0" id="ply081"></label>' +
      button("pgn", t("导入含变例", "Import variations")) +
      "</details>" +
      "<details><summary>" +
      t("题目资料与历史版本", "Metadata and history") +
      "</summary>" +
      [
        ["number", "自编号", "Reference"],
        ["folder", "目录", "Folder"],
        ["tags", "主题和标签", "Themes and tags"],
        ["author", "作者", "Author"],
        ["source", "来源 / 链接", "Source / URL"],
        ["page", "教材章节与页码", "Chapter and page"],
        ["private", "私人备注", "Private notes"],
      ]
        .map(([k, z, e]) => meta(k, t(z, e)))
        .join("") +
      (doc.id
        ? button("duplicate", t("另存副本", "Save copy")) +
          button("history", t("版本历史", "History"))
        : "") +
      (doc.origin200
        ? button("compare200", t("与原题比较", "Compare with source")) +
          '<div id="source200"></div>'
        : "") +
      '<div id="versions"></div></details></section></div>';
    paint();
  }
  d.onpaste = d.ondrop = (e) => {
    const file = [...(e.clipboardData || e.dataTransfer).files].find((f) =>
      f.type.startsWith("image/"),
    );
    if (file) {
      e.preventDefault();
      e.stopPropagation();
      scanPosition((f) => reset(f), file);
    }
  };
  function reset(f, root) {
    const setup = readFen(f.trim());
    const normalized = makeFen(setup);
    if (
      (normalized !== doc.fen || root) &&
      doc.questions.some((q) => q.root.children.length) &&
      !confirm(
        t(
          "更改起点会重置答案树，继续吗？",
          "Changing the start clears answers. Continue?",
        ),
      )
    )
      return;
    if (normalized !== doc.fen)
      for (const q of doc.questions) q.root = { children: [] };
    if (root) ask().root = root;
    doc.fen = normalized;
    path = [];
    selected = undefined;
    find("#startFen").value = doc.fen;
    cache();
    paint();
    return true;
  }
  function add(line) {
    path = insertLine(doc.fen, ask().root, path, line);
    selected = undefined;
    cache();
    paint();
  }
  d.oninput = (e) => {
    if (e.target.id === "line081") return previewLine();
    if (e.target.dataset.carry) {
      prefs.carry = Array.from(
        d.querySelectorAll("[data-carry]:checked"),
        (el) => el.dataset.carry,
      );
      localStorage.jyEntry190 = JSON.stringify(prefs);
      return;
    }
    const { key, target } = e.target.dataset;
    if (!key) return;
    values(target)[key] =
      e.target.type === "number" ? +e.target.value : e.target.value;
    cache();
  };
  d.onkeydown = (e) => {
    if (e.key === "Enter" && e.target.id === "line081") {
      e.preventDefault();
      find("[data-do=line]").click();
    }
  };
  d.onclose = () => {
    clearTimeout(lineTimer);
    d.remove();
  };
  d.onclick = async (e) => {
    if (locked) return;
    const sq = e.target.closest("[data-index]");
    try {
      if (sq) {
        const index = +sq.dataset.index;
        if (tool) {
          const board = readFen(doc.fen);
          board.board.take(index);
          if (tool !== "-") board.board.set(index, parsePiece(tool));
          board.castlingRights = board.castlingRights.without(index);
          board.epSquare = undefined;
          reset(makeFen(board));
          return;
        }
        if (selected == null || selected === index) {
          selected = selected === index ? undefined : index;
          paint();
          return;
        }
        const { pos } = follow(doc.fen, ask().root, path);
        let u = makeSquare(selected) + makeSquare(index);
        if (
          pos.board.get(selected)?.role === "pawn" &&
          (index < 8 || index >= 56)
        )
          u += find("#promote081").value;
        selected = undefined;
        paint();
        add(u);
        return;
      }
      const action = e.target.closest("[data-do]")?.dataset.do;
      if (!action) return;
      const [cmd, arg] = action.split(":");
      switch (cmd) {
        case "compare200": {
          const origin = doc.origin200;
          const r = (
            await desk.tactics({
              category: "basket",
              ids: [origin.id],
              page: 0,
            })
          ).rows.find((x) => x.id === origin.id);
          if (
            !r ||
            r.category !== origin.category ||
            r.fen !== origin.fen ||
            r.fen !== doc.fen ||
            origin !== doc.origin200
          )
            throw Error(
              t(
                "原题不存在或局面已改变",
                "Source unavailable or position changed",
              ),
            );
          const meta = JSON.parse(r.meta || "{}");
          compared = r.body
            ? JSON.parse(r.body)
            : {
                title: r.title || "",
                tags: meta.tags || r.tags || "",
                source: meta.url || "",
                questions: [question()],
              };
          if (!r.body && r.answer)
            insertLine(r.fen, compared.questions[0].root, [], r.answer);
          find("#source200").innerHTML =
            t("我的版本 → 原题", "My copy → source") +
            [
              ["title", t("标题", "Title")],
              ["tags", t("标签", "Tags")],
              ["source", t("来源", "Source")],
              [
                "questions",
                t(
                  "追加原题各问（保留我的答案）",
                  "Append original questions and keep mine",
                ),
              ],
            ]
              .map(([k, label]) => {
                const show = (x) =>
                  esc(
                    k === "questions"
                      ? x.questions.map((q) => mainLine(q.root)).join(" / ")
                      : x[k],
                  ) || "—";
                return (
                  '<label><input type="checkbox" data-adopt="' +
                  k +
                  '">' +
                  label +
                  " · " +
                  show(doc) +
                  " → " +
                  show(compared) +
                  "</label>"
                );
              })
              .join("") +
            button(
              "adopt200",
              t("将勾选项应用到草稿", "Apply selection to draft"),
            );
          return;
        }
        case "adopt200":
          if (
            doc.fen !== doc.origin200.fen ||
            find("#startFen").value.trim() !== doc.fen ||
            find("#line081").value.trim()
          )
            throw Error(
              t(
                "请先处理局面和待输入着法",
                "Finish the pending position and moves first",
              ),
            );
          for (const el of d.querySelectorAll("[data-adopt]:checked")) {
            const k = el.dataset.adopt;
            if (k === "questions") {
              i = doc.questions.length;
              doc.questions.push(...structuredClone(compared.questions));
              delete doc.lineAudit;
            } else doc[k] = compared[k] ?? "";
          }
          break;
        case "exit":
          d.close();
          return;
        case "keepPosition": {
          const name = find("#name190").value.trim();
          if (!name) throw Error(t("请输入局面名称", "Name the position"));
          if (find("#startFen").value.trim() !== doc.fen)
            throw Error(t("请先应用 FEN", "Apply FEN first"));
          if (
            positions.some((x) => x.name === name) &&
            !confirm(t("替换同名局面？", "Replace this position?"))
          )
            return;
          const next = [
            ...positions.filter((x) => x.name !== name),
            { name, fen: doc.fen },
          ];
          localStorage.jyPositions190 = JSON.stringify(next);
          positions = next;
          find("#entry190").outerHTML = entryControls();
          find("#entry190").open = true;
          find("#saved190").value = String(positions.length - 1);
          return;
        }
        case "usePosition":
        case "dropPosition": {
          const entry = positions[+find("#saved190").value];
          if (!entry)
            return notice(t("请先保存常用局面", "Save a position first"));
          if (cmd === "usePosition") {
            if (reset(entry.fen)) remember("saved", entry.name);
          } else if (
            confirm(
              t(
                "删除常用局面？不影响已存习题。",
                "Delete saved position? Existing puzzles stay.",
              ),
            )
          ) {
            const next = positions.filter((x) => x !== entry);
            localStorage.jyPositions190 = JSON.stringify(next);
            positions = next;
            find("#entry190").outerHTML = entryControls();
            find("#entry190").open = true;
          }
          return;
        }
        case "saveNext":
        case "save":
        case "duplicate": {
          if (find("#startFen").value.trim() !== doc.fen)
            throw Error(t("请先应用 FEN", "Apply the FEN first"));
          if (find("#line081").value.trim())
            throw Error(t("请先追加输入的着法", "Add the entered line first"));
          const item = makeRecord(doc);
          if (item.questions.some((q) => q.difficulty < 1 || q.difficulty > 10))
            throw Error(t("检查难度", "Check level"));
          if (cmd === "duplicate") {
            delete item.id;
            delete item.rev;
          }
          if (cmd === "saveNext" && !item.answer)
            throw Error(t("请录入首问答案", "Enter the first solution"));
          const next =
            cmd === "saveNext"
              ? {
                  fen: startFen(),
                  title: "",
                  ...prep.inherit(item, prefs.carry),
                  questions: [question()],
                  created: new Date().toISOString(),
                }
              : null;
          locked = d.inert = true;
          try {
            const id = await desk.tactics({ op: "save", item });
            localStorage.removeItem(draftKey);
            if (next) {
              const expanded = find("#entry190").open;
              const metadata = find('[data-key="number"]').closest(
                "details",
              ).open;
              doc = next;
              i = 0;
              path = [];
              tool = "";
              selected = undefined;
              flip = false;
              history = [];
              render();
              find("#entry190").open = expanded;
              find('[data-key="number"]').closest("details").open = metadata;
              cache();
              notice(
                t("已入库 #", "Saved #") +
                  id +
                  t(" · 下一题 ", " · Next ") +
                  (doc.number || ""),
                false,
              );
            } else d.close();
            saved(id);
          } finally {
            locked = d.inert = false;
          }
          return;
        }
        case "draft":
          cache();
          notice(t("草稿已保存在本机", "Draft saved locally"), false);
          return;
        case "recover":
          doc = JSON.parse(localStorage.getItem(draftKey));
          flip = !!doc.flipped;
          path = [];
          i = 0;
          break;
        case "empty":
          if (reset("8/8/8/8/8/8/8/8 w - - 0 1")) remember("empty");
          return;
        case "initial":
          if (reset(INITIAL_FEN)) remember("initial");
          return;
        case "game":
          if (reset(getGame())) remember("game");
          return;
        case "scanPosition":
          return scanPosition((f) => reset(f));
        case "applyFen":
          reset(find("#startFen").value);
          return;
        case "paste":
          reset(await navigator.clipboard.readText());
          return;
        case "copy":
          await navigator.clipboard.writeText(doc.fen);
          return;
        case "turn": {
          let a = doc.fen.split(" ");
          a[1] = a[1] === "w" ? "b" : "w";
          a[3] = "-";
          reset(a.join(" "));
          return;
        }
        case "pgn": {
          const r = fromPGN(
            find("#pgn081").value,
            Math.max(0, Math.floor(+find("#ply081").value)),
          );
          reset(r.fen, r.root);
          return;
        }
        case "flip":
          doc.flipped = flip = !flip;
          cache();
          paint();
          return;
        case "piece":
        case "erase":
        case "moves":
          tool = cmd === "piece" ? arg : cmd === "erase" ? "-" : "";
          path = [];
          selected = undefined;
          for (const b of d.querySelectorAll(
            '[data-do^="piece:"],[data-do=moves],[data-do=erase]',
          ))
            b.classList.toggle("chosen", b.dataset.do === action);
          paint();
          return;
        case "go":
        case "back":
        case "start":
          path =
            cmd === "go"
              ? arg.split(",").map(Number)
              : cmd === "back"
                ? path.slice(0, -1)
                : [];
          selected = undefined;
          tool = "";
          paint();
          return;
        case "line":
          add(find("#line081").value);
          find("#line081").value = "";
          return;
        case "correct":
          activeNode.correct = !activeNode.correct;
          cache();
          paint();
          return;
        case "key":
          activeNode.key = !activeNode.key;
          cache();
          paint();
          return;
        case "promote":
        case "remove": {
          if (
            cmd === "remove" &&
            !confirm(t("删除此分支和后续走法？", "Delete this branch?"))
          )
            return;
          const at = path.pop(),
            { node } = follow(doc.fen, ask().root, path);
          const [child] = node.children.splice(at, 1);
          if (cmd === "promote") {
            node.children.unshift(child);
            path.push(0);
          }
          cache();
          paint();
          return;
        }
        case "ask":
          i = +arg;
          break;
        case "more":
          i = doc.questions.push(question()) - 1;
          break;
        case "less":
          if (!confirm(t("移除此问？", "Remove question?"))) return;
          doc.questions.splice(i, 1);
          i = 0;
          break;
        case "auto":
          ask().zh =
            (doc.fen.split(" ")[1] === "w" ? "白" : "黑") +
            "方先走，找出最佳着法。";
          ask().en =
            (doc.fen.split(" ")[1] === "w" ? "White" : "Black") +
            " to move. Find the best move.";
          break;
        case "remember":
          localStorage.prompt081 = JSON.stringify({
            zh: ask().zh,
            en: ask().en,
          });
          notice(t("模板已保存", "Template saved"), false);
          return;
        case "template":
          Object.assign(
            ask(),
            JSON.parse(
              localStorage.prompt081 ||
                '{"zh":"找出将杀。","en":"Find checkmate."}',
            ),
          );
          break;
        case "history":
          history = await desk.tactics({ op: "history", id: doc.id });
          find("#versions").innerHTML =
            history
              .map((v, k) =>
                button(
                  "version:" + k,
                  "v" + v.rev + " " + esc(v.updated.slice(0, 10)),
                ),
              )
              .join("") || "—";
          return;
        case "version":
          doc = { ...history[+arg], rev: doc.rev };
          flip = !!doc.flipped;
          i = 0;
          break;
        default:
          return;
      }
      path = [];
      selected = undefined;
      cache();
      render();
    } catch (err) {
      notice(err.message);
    }
  };
  render();
}
