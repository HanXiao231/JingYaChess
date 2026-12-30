import {scanPosition} from "./scan.mjs";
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
  const from = row?.body ? JSON.parse(row.body) : null;
  if (from && row.category !== "mine") {
    delete from.id;
    delete from.rev;
  }
  let doc = from || {
    fen: row?.fen || getGame(),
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
  function paint() {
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
            t(labels[j], v) +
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
      button("scanPosition",t("截图录题","Scan board")) + button("applyFen", t("应用 FEN", "Apply FEN")) +
      button("paste", t("粘贴 FEN", "Paste FEN")) +
      button("copy", t("复制", "Copy")) +
      "</div><small>" +
      t(
        "截图出题：在棋谱页识别并确认图片，再选「当前棋谱」。",
        "For a screenshot, confirm it in Game analysis, then choose Current game.",
      ) +
      "</small></section>" +
      "<section>" +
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
      "</div>" +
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
        ["mate", "check", "capture", "reach", "material", "legal"],
        ["限步将死", "将军", "吃子", "到达指定格", "本步得到子力", "合法走法"],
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
      '<div id="versions"></div></details></section></div>';
    paint();
  }
  d.onpaste=d.ondrop=e=>{
 const file=[...(e.clipboardData||e.dataTransfer).files].find(f=>f.type.startsWith("image/"))
 if(file){e.preventDefault();e.stopPropagation();scanPosition(f=>reset(f),file)}
 }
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
  }
  function add(line) {
    path = insertLine(doc.fen, ask().root, path, line);
    selected = undefined;
    cache();
    paint();
  }
  d.oninput = (e) => {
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
  d.onclose = () => d.remove();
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
        case "exit":
          d.close();
          return;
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
          locked = true;
          try {
            const id = await desk.tactics({ op: "save", item });
            localStorage.removeItem(draftKey);
            d.close();
            saved(id);
          } finally {
            locked = false;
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
          reset("8/8/8/8/8/8/8/8 w - - 0 1");
          return;
        case "initial":
          reset(INITIAL_FEN);
          return;
        case "game":
          reset(getGame());
          return;
        case "scanPosition": return scanPosition(f=>reset(f));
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
