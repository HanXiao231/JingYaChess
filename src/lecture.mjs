import {
  syncInk,
  bindings,
  keymap,
  recoverClass,
  saveClass,
} from "./class-session.mjs";
import { diagram, printable } from "./worksheet.mjs";
import {
  start,
  mirror,
  here,
  fenOf,
  best,
  advance,
  step,
  finish,
  duplicate,
  control,
  moveText,
} from "./lecture-core.mjs";
import { mark, edit, undo, capture, saveDiagram } from "./lecture-ink.mjs";
import {
  openEditor,
  t,
  esc,
  playBoard,
  button as btn,
} from "./puzzle-editor.mjs";
import { isEnglish } from "./language.mjs";
import { mainLine } from "./puzzle-core.mjs";
import { parseSquare } from "chessops/util";
import { parsePiece } from "chessops/fen";
import { destinations } from "./game.mjs";
import { boardDrag } from "./gestures.mjs";
import { topic } from "./curate.mjs";
import { topics, groups } from "./topics.cjs";
import { openSheet } from "./sheet-ui.mjs";

const menu = (id, value, items) =>
  `<select data-opt="${id}">${items.map(([k, z, en]) => `<option value="${k}" ${String(k) === String(value) ? "selected" : ""}>${esc(t(z, en ?? z))}</option>`).join("")}</select>`;
async function loadRows(ids) {
  let rows = [];
  for (let page = 0; page * 24 < ids.length; page++)
    rows.push(...(await desk.tactics({ category: "basket", ids, page })).rows);
  return rows;
}
const samePiece = (x, y) => x?.color === y?.color && x?.role === y?.role;
const store = "jyLecture092";
const info = (r) => JSON.parse(r.body || r.meta || "{}");
const rank = (r) => +JSON.parse(r.meta || "{}").rating || 0;
export function lecture(
  initial,
  selected,
  basket = [],
  query = null,
  initialMode,
  link,
) {
  if (!initial?.length) return alert(t("请先选题", "Choose puzzles first"));
  const d = document.createElement("dialog");
  d.id = "lecture";
  d.className = "studio";
  document.body.append(d);
  d.showModal();
  desk.care("class", { active: true });
  d.addEventListener("close", () => desk.care("class", { active: false }), {
    once: true,
  });
  const cfg = {
    mode: "quiz",
    orientation: "white",
    width: 318,
    ...JSON.parse(localStorage.getItem(store) || "{}"),
  };
  const persist = () => localStorage.setItem(store, JSON.stringify(cfg));
  const find = (s) => d.querySelector(s);
  let rows = initial.slice(),
    i = Math.max(
      0,
      rows.findIndex((r) => r.id === selected),
    ),
    layout = "single",
    count = 4,
    boards = [],
    active = 0,
    returnTo,
    solo,
    fold = false,
    sync = false,
    diff = false,
    tool = "move",
    overlay = "off",
    chosen,
    full = false,
    promotion = "q",
    setup = "-",
    teacher = false;
  let lessonMode = initialMode || cfg.mode;
  const settings = { color: "#cc263e", opacity: 0.9, text: "1" };
  const saved = new Map(),
    later = new Set(),
    seen = new Set();
  const board = () => boards[active];
  if (link)
    d.addEventListener("close", () => link.exit(board()?.row), { once: true });
  const newBoard = (r, j) => start(r, lessonMode, cfg.orientation, j);
  const modes = () => [
    ["quiz", "课堂答题", "Solve"],
    ["talk", "答案讲解", "Explain"],
    ["free", "自由推演", "Explore"],
    ["show", "仅展示", "Display"],
    ["setup", "临时摆棋", "Set up"],
  ];
  const sessionKey = "jySession200";
  let autosave,
    engineBusy = false,
    armed = !localStorage.getItem(sessionKey);
  const eligible = () =>
    !link &&
    rows.length <= 200 &&
    rows.every((r) => Number.isSafeInteger(r.id) && r.id > 0);
  function saveSession(auto = false) {
    if (!eligible() || layout === "compare") {
      if (!auto)
        throw Error(
          t(
            "单盘或多盘题库课堂可保存，最多200题",
            "Use a library lesson of up to 200 puzzles outside comparison mode",
          ),
        );
      return;
    }
    const states = new Map(saved);
    for (const b of boards) states.set(b.row, b);
    const value = JSON.stringify(
      saveClass(rows, board().row, states, seen, later),
    );
    if (value.length > 1500000)
      throw Error(t("本课笔迹较多，请拆分课堂", "Session too large"));
    localStorage.setItem(sessionKey, value);
  }
  function schedule() {
    if (!armed || !cfg.recovery || !d.open || !eligible()) return;
    clearTimeout(autosave);
    autosave = setTimeout(() => {
      try {
        saveSession(true);
      } catch (err) {
        cfg.recovery = false;
        alert(err.message);
      }
    }, 600);
  }
  d.addEventListener("pointerup", () => schedule());
  d.addEventListener("close", () => clearTimeout(autosave));
  function panel(title, html, click) {
    const pop = document.createElement("dialog");
    pop.className = "studio";
    pop.style.cssText =
      "max-height:80vh;width:min(720px,85vw);padding:18px;overflow:auto";
    pop.innerHTML =
      '<div class="row7"><h3>' +
      title +
      "</h3><button data-exit>×</button></div>" +
      html;
    pop.onkeydown = (e) => e.stopPropagation();
    pop.oncancel = (e) => e.stopPropagation();
    pop.onclick = (e) => {
      e.stopPropagation();
      if (e.target.closest("[data-exit]")) return pop.close();
      click(e, pop);
    };
    pop.onclose = (e) => {
      e.stopPropagation();
      pop.remove();
    };
    d.append(pop);
    pop.showModal();
    return pop;
  }
  function shortcutPanel() {
    const entries = [
      ["prev", "上一题", "Previous"],
      ["next", "下一题", "Next"],
      ["left", "上一步", "Previous move"],
      ["right", "下一步", "Next move"],
      ["hint", "提示", "Hint"],
      ["flip", "翻转", "Flip"],
      ["reset", "重置", "Reset"],
      ["full", "全屏", "Fullscreen"],
    ];
    const pop = panel(
      t("课堂快捷键", "Class shortcuts"),
      "<p>" +
        t(
          "按键名例如 F5、PageUp、Mouse4 或 Mouse5。空格保留，Esc 退出。下方可复制或粘贴设置。",
          "Use key names such as F5, PageUp, Mouse4 or Mouse5. Space and Esc are reserved. Copy or paste settings below.",
        ) +
        "</p>" +
        entries
          .map(
            ([a, z, en]) =>
              "<label>" +
              t(z, en) +
              ' <input maxlength="12" data-binding="' +
              a +
              '" value="' +
              esc(
                cfg.keys?.[a] ||
                  Object.keys(keymap).find((k) => keymap[k] === a),
              ) +
              '"></label>',
          )
          .join("") +
        '<p><textarea style="width:100%" rows="3">' +
        esc(JSON.stringify(cfg.keys || {})) +
        "</textarea></p><button data-import>" +
        t("粘贴应用", "Apply JSON") +
        "</button><button data-save>" +
        t("保存按键", "Save keys") +
        "</button><button data-reset>" +
        t("还原", "Reset") +
        '</button><p role="alert"></p>',
      (e, p) => {
        const el = e.target;
        if (!el.matches("button")) return;
        try {
          const obj = el.hasAttribute("data-import")
            ? JSON.parse(p.querySelector("textarea").value)
            : el.hasAttribute("data-save")
              ? Object.fromEntries(
                  [...p.querySelectorAll("input")].map((x) => [
                    x.dataset.binding,
                    x.value.trim().toLowerCase(),
                  ]),
                )
              : {};
          if (!obj || Array.isArray(obj) || typeof obj !== "object")
            throw Error("Invalid keys");
          bindings(obj);
          cfg.keys = obj;
          persist();
          p.close();
        } catch (err) {
          p.querySelector("[role=alert]").textContent = err.message;
        }
      },
    );
  }
  const redraw = () => {
    chosen = undefined;
    render();
  };
  function remember() {
    if (layout === "compare") return;
    for (const b of boards)
      if (b.at || b.ink.length || b.byMove || b.mode === "setup")
        saved.set(b.row, b);
  }
  function go(index) {
    if (layout === "compare") back();
    remember();
    i = Math.max(0, Math.min(rows.length - 1, index));
    teacher = false;
    chosen = undefined;
    active = 0;
    tool = "move";
    overlay = "off";
    boards = rows
      .slice(i, i + (layout === "grid" ? count : 1))
      .map((r) => newBoard(r));
    boards.forEach((b) => seen.add(b.row));
    render();
  }
  function back() {
    if (solo) {
      solo.boards[solo.active] = board();
      ({ boards, active, layout, i } = solo);
      solo = null;
    } else if (returnTo) {
      ({ boards, active, layout, i } = returnTo);
      returnTo = null;
    } else if (layout === "grid") {
      layout = "single";
      return go(i + active);
    } else return close();
    teacher = false;
    overlay = "off";
    tool = "move";
    redraw();
  }
  function leave() {
    if (armed && cfg.recovery && eligible()) {
      try {
        saveSession(true);
      } catch (err) {
        alert(err.message);
      }
    }
    if (full) desk.fullscreen(false);
    d.close();
  }
  function close() {
    if (
      !saved.size &&
      ![...boards, ...(returnTo?.boards || []), ...(solo?.boards || [])].some(
        (b) => b.ink.length || b.at || b.byMove || b.mode === "setup",
      )
    )
      return leave();
    if (find("#exitLesson")) return;
    const prompt = document.createElement("dialog");
    prompt.id = "exitLesson";
    prompt.className = "studio";
    prompt.innerHTML =
      "<h2>" +
      t("退出课堂？", "Leave classroom?") +
      "</h2><p>" +
      (armed && cfg.recovery && eligible() && layout !== "compare"
        ? t(
            "已开启自动续课，保留当前进度。",
            "Auto-resume is on. Progress will be kept.",
          )
        : t(
            "本课的临时走法和笔迹将清除。题库和已保存的讲解图不受影响。",
            "Temporary moves and ink will be cleared. Saved diagrams and puzzles are unchanged.",
          )) +
      '</p><div class="row7">' +
      btn("stay", t("继续上课", "Stay")) +
      btn("leave", t("确认退出", "Leave classroom"), "primary") +
      "</div>";
    prompt.onclick = (e) => {
      e.stopPropagation();
      const a = e.target.closest("button")?.dataset.do;
      if (!a) return;
      prompt.close();
      if (a === "leave") leave();
    };
    prompt.onkeydown = (e) => e.stopPropagation();
    prompt.oncancel = (e) => e.stopPropagation();
    prompt.onclose = (e) => {
      e.stopPropagation();
      prompt.remove();
    };
    d.append(prompt);
    prompt.showModal();
  }
  d.onclose = () => d.remove();
  d.oncancel = (e) => {
    e.preventDefault();
    back();
  };
  function select(n) {
    if (active !== n) {
      active = n;
      teacher = false;
      chosen = undefined;
      d.querySelectorAll(".frame7").forEach((el, j) =>
        el.classList.toggle("live7", j === n),
      );
      side();
      paint();
    }
  }
  function paint() {
    boards.forEach((b, j) => {
      const el = find('[data-panel="' + j + '"]');
      const pos = here(b).pos,
        sel = j === active ? chosen : undefined;
      const moves =
        sel != null &&
        pos.board.get(sel)?.color === pos.turn &&
        b.mode !== "setup" &&
        !pos.isEnd()
          ? destinations(pos, sel)
          : [];
      const effects = control(pos, b.mode === "setup" ? "off" : overlay, sel);
      const last = here(b).uci;
      for (const sq of el.querySelectorAll("[data-index]")) {
        const k = +sq.dataset.index,
          c = effects.get(k);
        sq.classList.toggle("picked7", sel === k);
        if (cfg.coords && !sq.querySelector("small")) {
          const [file, rank] = sq.dataset.square.split("");
          for (const [c, str] of [
            ["rank7", file === (b.flip ? "h" : "a") ? rank : ""],
            ["file7", rank === (b.flip ? "8" : "1") ? file : ""],
          ]) {
            if (str) {
              const label = document.createElement("small");
              label.className = c;
              label.textContent = str;
              sq.append(label);
            }
          }
        }
        sq.classList.toggle("legal7", moves.includes(k));
        sq.classList.toggle(
          "last7",
          !!last &&
            [last.slice(0, 2), last.slice(2, 4)].includes(sq.dataset.square),
        );
        sq.classList.toggle(
          "diff7",
          layout === "compare" &&
            diff &&
            !samePiece(pos.board.get(k), here(boards[1 - j]).pos.board.get(k)),
        );
        sq.classList.toggle("danger7", c === "danger");
        sq.classList.toggle("guard7", c === "guard");
        if (c?.includes("·")) sq.dataset.heat = c;
        else delete sq.dataset.heat;
      }
    });
  }
  function render() {
    boards.forEach(syncInk);
    schedule();
    const grid = layout === "grid",
      compare = layout === "compare";
    d.style.setProperty("--rail", fold ? "0px" : cfg.width + "px");
    d.innerHTML = `<div class="header7">${btn("close", t("← 退出课堂", "← Exit class"), "exit7")}<div class="top7"><strong>${t("战术课堂", "Classroom")}</strong>${link ? btn("attach", t("图入讲义", "Attach diagram")) + btn("write", t("回写变化", "Append line")) + btn("analysis", t("回分析", "Analyze")) : ""}${btn("prev", "‹")}<b>${i + 1}${grid ? "–" + (i + boards.length) : ""} / ${rows.length}</b>${btn("next", "›")}
 ${layout !== "single" || solo ? btn("back", solo ? t("返回多盘", "Back to grid") : returnTo?.layout === "grid" ? t("返回多盘", "Back to grid") : t("返回单盘", "Back to board")) : ""}
 ${!solo && !compare ? btn("compare", t("对照", "Compare")) : ""}
 ${
   !solo && !compare
     ? btn("grid", t("多盘", "Grid"), grid ? "chosen" : "") +
       menu(
         "count",
         count,
         Array.from({ length: 8 }, (_, j) => [
           j + 2,
           j + 2 + t(" 盘", " boards"),
         ]),
       )
     : ""
 }
 ${compare ? btn("dualEval", t("双盘复核", "Compare scores")) + btn("swap", t("交换", "Swap")) + btn("sync", t("同步步进", "Link steps"), sync ? "chosen" : "") + btn("diff", t("差异", "Differences"), diff ? "chosen" : "") : ""}
 ${grid ? btn("all", t("全揭", "Reveal all")) : ""}
 ${btn("safe", t("防泄题", "Conceal"))}<span></span>${btn("paper", t("课堂组卷", "Worksheet"), "primary")}${btn("fold", fold ? "◀" : "▶")}</div></div>
 <div class="workspace7"><div class="stage7" style="--cols:${grid ? Math.ceil(Math.sqrt(count)) : boards.length};--rows:${grid ? Math.ceil(count / Math.ceil(Math.sqrt(count))) : 1}"></div><div class="resize7"></div><div class="rail7" ${fold ? "hidden" : ""}></div></div>
 <div class="dock7">${[
   ["move", "走棋", "Move"],
   ["arrow", "箭头", "Arrow"],
   ["circle", "圆圈", "Circle"],
   ["pen", "手写", "Pen"],
   ["erase", "橡皮", "Eraser"],
   ["laser", "激光", "Laser"],
 ]
   .map(([k, z, en]) => btn("tool:" + k, t(z, en), tool === k ? "chosen" : ""))
   .join("")}
 ${menu("more", tool, [
   ["move", "更多工具", "More tools"],
   ["rect", "矩形", "Box"],
   ["dash", "虚线箭头", "Dashed"],
   ["both", "双向箭头", "Two-way"],
   ["curve", "弯箭头", "Curved"],
   ["text", "写字", "Text"],
   ["tick", "打勾", "Tick"],
   ["cross", "打叉", "Cross"],
   ["shift", "移动标记", "Move mark"],
   ["copy", "复制标记", "Copy mark"],
 ])}
 ${tool === "text" ? `<input data-opt="text" maxlength="14" value="${esc(settings.text)}" size="6">` : ""}
 ${["#cc263e", "#147953", "#175cc7", "#efa509"].map((c) => `<button data-do="color:${c}" style="background:${c};outline:${settings.color === c ? "2px solid var(--text)" : "none"}" aria-label="${c}"></button>`).join("")}
 <input type="color" data-opt="color" value="${settings.color}"><input type="range" data-opt="opacity" min=".2" max="1" step=".1" value="${settings.opacity}">
 ${btn("undo", "↶") + btn("redo", "↷") + btn("clear", t("清标", "Clear")) + btn("white", t("白板", "Whiteboard"), board().white ? "chosen" : "") + btn("save", t("存讲解图", "Save SVG"))}</div>`;
    d.tabIndex = -1;
    d.focus({ preventScroll: true });
    const stage = find(".stage7");
    boards.forEach((b, j) => {
      const el = document.createElement("div");
      el.className = "frame7" + (j === active ? " live7" : "");
      el.dataset.panel = j;
      const white = here(b).pos.turn === "white";
      const h = best(b)?.uci;
      const hint =
        !b.white && b.hint && h
          ? mark(
              {
                kind: "arrow",
                color: "#287850",
                points: [h.slice(0, 2), h.slice(2)].map((x) => {
                  const k = parseSquare(x.slice(0, 2));
                  return [(k % 8) * 100 + 50, 750 - (k >> 3) * 100];
                }),
              },
              b.flip,
            )
          : "";
      el.innerHTML = `<div class="cap7">${compare ? (j ? "B" : "A") + " · " : ""}#${link ? Math.abs(b.row.id) : b.row.id}　${white ? t("白走", "White") : t("黑走", "Black")}${b.mode === "setup" ? t(" · 临时", " · Setup") : ""} ${grid ? btn("zoom:" + j, "⤢") : ""}</div>
 <div class="surface7${b.white ? " blank7" : ""}">${playBoard(fenOf(b), b.flip)}<svg class="ink" viewBox="0 0 800 800">${b.ink.map((m) => mark(m, b.flip)).join("")}</svg><svg class="ink" viewBox="0 0 800 800">${hint}</svg></div>`;
      stage.append(el);
      const surface = el.querySelector(".surface7");
      surface.addEventListener("pointerdown", () => select(j));
      capture(surface, b, tool, settings, () => select(j));
      boardDrag(
        surface,
        (k) =>
          tool === "move" &&
          !b.white &&
          !["show", "setup"].includes(b.mode) &&
          here(b).pos.board.get(k)?.color === here(b).pos.turn,
        (k) => {
          chosen = k;
          paint();
        },
        (from, sq) => {
          if (sq) move(from, +sq.dataset.index);
        },
        "[data-index]",
      );
    });
    side();
    paint();
    const handle = find(".resize7");
    handle.onpointerdown = (e) => handle.setPointerCapture(e.pointerId);
    handle.onpointermove = (e) => {
      if (handle.hasPointerCapture(e.pointerId)) {
        cfg.width = Math.max(248, Math.min(520, d.clientWidth - e.clientX));
        d.style.setProperty("--rail", cfg.width + "px");
      }
    };
    handle.onpointerup = persist;
    requestAnimationFrame(() => {
      if (d.open && find(".surface7")?.clientWidth < 216 && grid)
        find(".top7 strong").textContent = t("盘面较小", "Small boards");
    });
  }
  function side() {
    const b = board(),
      s = here(b),
      q = b.q,
      rail = find(".rail7");
    const flags = cfg.fields?.[b.mode] || {};
    const prompt =
      (isEnglish() ? q.en : q.zh) ||
      q.zh ||
      q.en ||
      t("找出最佳着法", "Find the best move");
    const result =
      b.mode !== "quiz"
        ? ""
        : s.ok === true
          ? t("正确", "Correct")
          : s.ok === false
            ? t("再想一想", "Try again")
            : s.manual && b.mode === "quiz"
              ? t("教师判断", "Teacher review")
              : "";
    const setupMode = b.mode === "setup";
    const choices =
      b.show && flags.variations !== false
        ? (s.node?.children || [])
            .map((m, n) =>
              btn(
                "branch:" + n,
                (m.correct === false ? "× " : "") + esc(m.san),
              ),
            )
            .join("")
        : "";
    rail.innerHTML = `<div class="row7">${menu("mode", b.mode, modes())}${btn("flip", t("翻转", "Flip"))}${btn("reset", t("重置", "Reset"))}</div>
 ${
   b.count > 1
     ? menu(
         "question",
         b.index,
         Array.from({ length: b.count }, (_, j) => [
           j,
           t("第 " + (j + 1) + " 问", "Question " + (j + 1)),
         ]),
       )
     : ""
 }
 <h2>${flags.prompt === false ? "" : esc(prompt)}</h2>
 <div class="state7">${esc(b.error || result || (b.at ? s.san : t("等待走棋", "Ready")))}</div>
 ${
   setupMode
     ? `<p>${t("临时摆棋 · 不判题，退出还原", "Temporary setup · no grading, resets on exit")}</p>${menu("piece", setup, [["-", t("移除", "Remove")], ...Array.from("KQRBNPkqrbnp", (x, j) => [x, Array.from("♔♕♖♗♘♙♚♛♜♝♞♟")[j]])])}`
     : `<div class="row7">${btn("home", "|‹") + btn("left", "‹") + btn("right", t("下一步", "Next move"), "primary") + btn("end", "›|")}</div>
 <div class="row7">${btn("hint", t("提示箭头", "Hint"), b.hint ? "chosen" : "") + btn("answer", b.show ? t("收起答案", "Hide") : t("揭晓答案", "Reveal")) + btn("resume", t("回主线", "Main line"))}</div>
 ${b.show ? `<div class="key7">${esc(mainLine(q.root) || t("教师讲解", "Teacher explanation"))}<div>${choices}</div>${flags.notes === false ? "" : esc(s.node?.note || q.notes)}</div>` : ""}`
 }
 ${saved.has(b.row) && saved.get(b.row) !== b ? btn("restore", t("恢复上次推演", "Restore analysis")) : ""}
 <hr>${menu("overlay", overlay, [
   ["off", "攻防辅助 · 关闭", "Board aids · Off"],
   ["links", "选子看攻防", "Piece relations"],
   ["out", "此子攻击和保护谁", "Outgoing attacks"],
   ["in", "谁攻击和保护此子", "Incoming attacks"],
   ["attack", "全部受攻棋子", "Attacked pieces"],
   ["loose", "无保护棋子", "Undefended"],
   ["count", "格子控制次数", "Control counts"],
   ["king", "王的合法去处", "King moves"],
   ["lines", "线路阻挡与透视", "Blocked lines"],
   ["pin", "牵制候选", "Possible pins"],
   ["skewer", "串击候选", "Possible skewers"],
   ["fork", "潜在双击落点", "Possible forks"],
 ])}
 ${overlay === "off" ? "" : `<p>${{ out: t("红色攻击目标，绿色保护目标", "Red attacked, green defended"), in: t("红色攻击者，绿色保护者", "Red attackers, green defenders"), links: t("点棋子 · 红色敌方，绿色己方，双向关系", "Select a piece · red enemy, green friendly, both directions"), count: t("白方次数 · 黑方次数", "White · Black"), pin: t("红色前子，绿色后方高价值棋子", "Red front piece, green higher-value target"), skewer: t("红色前方高价值棋子，绿色后子", "Red higher-value piece, green target behind"), lines: t("红色阻挡，绿色后方目标", "Red blocker, green target behind") }[overlay] || ""} ${t("控制不等于合法着。", "Control differs from legal moves.")}</p>`}
 <hr><div class="row7">${menu(
   "jump",
   rows.indexOf(b.row),
   rows.map((r, j) => [
     j,
     (later.has(r) ? "★ " : "") +
       (j + 1) +
       " · #" +
       (link ? Math.abs(r.id) : r.id),
   ]),
 )}${btn("later", t("稍讲", "Later"), later.has(b.row) ? "chosen" : "") + btn("unseen", t("未讲", "Unseen"))}</div>
 <div class="row7">${btn("overview", t("缩略图", "Overview")) + btn("shortcuts", t("课堂快捷键", "Shortcuts"))}</div>
 ${eligible() ? '<div class="row7">' + btn("saveClass", t("保存本课", "Save session")) + (localStorage.getItem(sessionKey) ? btn("resumeClass", t("续课", "Resume")) : "") + btn("autoClass", t("自动续课", "Auto-save"), armed && cfg.recovery ? "chosen" : "") + "</div>" : ""}
 <details><summary>${t("课程序列与来源", "Lesson queue")}</summary>
 <div class="row7">${btn("page", t("本页", "Page")) + btn("one", t("仅此题", "Just this")) + (basket.length ? btn("basket", t("当前题篮", "Basket")) : "") + (query ? btn("filter", t("筛选前 200 题", "First 200 matches")) + btn("random", t("筛选随机 12 题", "Draw 12")) : "")}</div>
 <div class="row7">${btn("shuffle", t("打乱", "Shuffle")) + btn("rank", t("难度", "Level")) + btn("topic", t("主题", "Theme")) + btn("earlier", "↑") + btn("laterMove", "↓")}</div>
 <div class="row7"><input type="number" min="1" placeholder="ID" id="insert7">${btn("insert", t("插题", "Insert")) + btn("clearAll", t("全课清标", "Clear all marks"))}</div></details>
 <details><summary>${t("课堂设置", "Preferences")}</summary>
 <div class="row7">${btn("sound200", t("走棋音效", "Move sounds"), cfg.sound ? "chosen" : "") + btn("layers200", t("逐步笔迹", "Ink per move"), b.byMove ? "chosen" : "")}</div>
 <p>${t("本模式显示", "Show in this mode")}</p><div class="row7">${[
   ["prompt", "题干", "Prompt"],
   ["variations", "揭晓后显示分支", "Revealed lines"],
   ["notes", "揭晓后显示注释", "Revealed notes"],
 ]
   .map(([v, z, en]) =>
     btn("field200:" + v, t(z, en), flags[v] === false ? "" : "chosen"),
   )
   .join("")}</div>
 <label>${t("默认模式", "Default mode")}${menu("default", cfg.mode, modes().slice(0, 4))}</label>
 <label>${t("朝向", "Orientation")}${menu("orientation", cfg.orientation, [
   ["white", "白下", "White below"],
   ["black", "黑下", "Black below"],
   ["side", "答题方下", "Solver below"],
   ["original", "原向", "Original"],
 ])}</label>
 <label>${t("升变", "Promotion")}${menu("promotion", promotion, [
   ["q", "后", "Queen"],
   ["r", "车", "Rook"],
   ["b", "象", "Bishop"],
   ["n", "马", "Knight"],
 ])}</label>
 ${btn("coords", t("坐标", "Coordinates"), cfg.coords ? "chosen" : "") + btn("full", t("全屏 F11", "Full screen F11")) + btn("lock", t("禁用揭答键", "Lock reveal keys"), cfg.lock ? "chosen" : "")}</details>
 ${btn("teacher", t("教师信息", "Teacher details"), teacher ? "chosen" : "")}
 ${teacher ? `<p>${esc(topic(b.row))} · ${esc(info(b.row).source || info(b.row).sourceId)}<br>${esc(q.notes)}</p><div class="row7">${setupMode ? "" : btn("author", t("当前盘出题", "New puzzle here")) + (b.at ? btn("line", t("推演另存为题", "Use played line")) : "")}</div>` : ""}`;
  }
  let audio;
  d.addEventListener("close", () => audio?.close());
  function clickSound(correct) {
    if (!cfg.sound) return;
    try {
      audio ??= new AudioContext();
      const osc = audio.createOscillator(),
        gain = audio.createGain(),
        now = audio.currentTime;
      osc.type = "triangle";
      osc.frequency.setValueAtTime(correct === false ? 180 : 620, now);
      osc.frequency.exponentialRampToValueAtTime(85, now + 0.07);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain).connect(audio.destination);
      osc.start();
      osc.stop(now + 0.09);
    } catch {}
  }
  function move(from, to) {
    const b = board(),
      p = here(b).pos;
    if (!destinations(p, from).includes(to)) return;
    try {
      advance(b, moveText(p, from, to, promotion), true);
      clickSound(here(b).ok);
      b.error = "";
    } catch (e) {
      b.error = e.message;
    }
    redraw();
  }
  function square(n) {
    const b = board(),
      p = here(b).pos;
    if (tool !== "move" || board().white) return;
    if (b.mode === "setup") {
      if (setup === "-") p.board.take(n);
      else p.board.set(n, parsePiece(setup));
      return redraw();
    }
    if (
      b.mode !== "show" &&
      chosen != null &&
      p.board.get(chosen)?.color === p.turn &&
      destinations(p, chosen).includes(n)
    )
      return move(chosen, n);
    chosen = chosen === n ? undefined : n;
    paint();
  }
  function changeMode(mode) {
    const b = board();
    if (b.mode === "setup") boards[active] = b.before;
    if (mode === "talk" && b.mode !== "talk") board().show = false;
    if (mode === "setup") {
      const next = duplicate(b);
      next.before = b;
      next.mode = "setup";
      next.hint = next.show = false;
      boards[active] = next;
      overlay = "off";
    } else board().mode = mode;
    redraw();
  }
  d.onchange = (e) => {
    const key = e.target.dataset.opt,
      v = e.target.value;
    if (!key) return;
    const b = board();
    switch (key) {
      case "mode":
        return changeMode(v);
      case "count":
        count = +v;
        return action("grid");
      case "question":
        boards[active] = newBoard(b.row, +v);
        teacher = false;
        break;
      case "jump":
        return jump(+v);
      case "overlay":
        overlay = v;
        break;
      case "more":
        tool = v;
        break;
      case "promotion":
        promotion = v;
        return;
      case "piece":
        setup = v;
        return;
      case "orientation":
        cfg.orientation = v;
        persist();
        for (const x of boards) x.flip = newBoard(x.row).flip;
        break;
      case "default":
        cfg.mode = v;
        lessonMode = v;
        persist();
        return;
      case "opacity":
        settings.opacity = +v;
        return;
      case "text":
        settings.text = v;
        return;
      case "color":
        settings.color = v;
        break;
    }
    redraw();
  };
  function jump(n) {
    if (solo) back();
    go(n);
  }
  function conceal() {
    if (solo) back();
    if (layout === "compare") back();
    go(i);
  }
  async function action(cmd) {
    const [a, k] = cmd.split(":"),
      b = board(),
      n = rows.indexOf(b.row);

    const pair = layout === "compare" && sync ? boards : [b];
    switch (a) {
      case "field200": {
        cfg.fields ??= {};
        const fields = (cfg.fields[b.mode] ??= {});
        fields[k] = fields[k] === false;
        persist();
        break;
      }
      case "sound200":
        cfg.sound = !cfg.sound;
        persist();
        clickSound();
        break;
      case "layers200": {
        if (b.byMove) {
          if (
            !confirm(
              t(
                "仅保留当前步笔迹，关闭逐步笔迹？",
                "Keep only this move’s ink and turn off layers?",
              ),
            )
          )
            return;
          b.byMove = false;
          b.layers = {};
          b.layerKey = null;
        } else {
          const current = b.ink;
          b.byMove = true;
          syncInk(b);
          b.ink = current;
        }
        break;
      }
      case "shortcuts":
        return shortcutPanel();
      case "overview": {
        const html = rows
          .map(
            (r, j) =>
              '<button style="width:124px;height:auto;padding:6px" data-go="' +
              j +
              '">' +
              diagram(printable(r), {
                coords: false,
                orientation:
                  cfg.orientation === "side" ? "solver" : cfg.orientation,
              }).replace("<svg ", '<svg style="width:108px;display:block" ') +
              (seen.has(r) ? "✓ " : "") +
              (later.has(r) ? "★ " : "") +
              (j + 1) +
              "</button>",
          )
          .join("");
        return panel(
          t("已展示", "Shown") + " " + seen.size + " / " + rows.length,
          '<div style="display:flex;flex-wrap:wrap;gap:6px">' + html + "</div>",
          (e, p) => {
            const el = e.target.closest("[data-go]");
            if (el) {
              p.close();
              jump(+el.dataset.go);
            }
          },
        );
      }
      case "saveClass":
        if (
          !armed &&
          !confirm(t("替换上次保存的课堂？", "Replace previous session?"))
        )
          return;
        saveSession();
        armed = true;
        side();
        find(".state7").textContent = t(
          "本课已保存到本机",
          "Session saved locally",
        );
        return;
      case "autoClass":
        if (
          !armed &&
          !confirm(t("替换上次保存的课堂？", "Replace previous session?"))
        )
          return;
        cfg.recovery = !armed || !cfg.recovery;
        armed = true;
        persist();
        if (cfg.recovery) saveSession();
        else clearTimeout(autosave);
        side();
        return;
      case "resumeClass": {
        const data = JSON.parse(localStorage.getItem(sessionKey));
        if (
          !data ||
          !confirm(
            t(
              "恢复本机课堂，替换当前进度？",
              "Replace current progress with saved session?",
            ) +
              " " +
              new Date(data.time).toLocaleString(),
          )
        )
          return;
        clearTimeout(autosave);
        const session = recoverClass(
          data,
          await loadRows(data.list.map((x) => x.id)),
        );
        if (!d.open) return;
        armed = true;
        rows = session.rows;
        layout = "single";
        solo = returnTo = null;
        boards = [];
        active = 0;
        seen.clear();
        later.clear();
        saved.clear();
        session.seen.forEach((r) => seen.add(r));
        session.later.forEach((r) => later.add(r));
        session.saved.forEach((x, r) => saved.set(r, x));
        go(session.current);
        if (saved.has(board().row))
          boards[0] = duplicate(saved.get(board().row));
        return redraw();
      }
      case "dualEval": {
        if (engineBusy || layout !== "compare") return;
        engineBusy = true;
        const target = boards.slice(),
          fens = target.map(fenOf),
          scores = [];
        find(".state7").textContent = t("依次复核 A、B…", "Analyzing A and B…");
        try {
          for (const position of fens) {
            const [top] = await desk.puzzleAnalysis({
              position,
              depth: 12,
              multi: 1,
              ms: 1800,
            });
            if (
              !d.open ||
              layout !== "compare" ||
              target.some((x, j) => x !== boards[j] || fenOf(x) !== fens[j])
            )
              return;
            const v = top?.value * (position.split(" ")[1] === "w" ? 1 : -1);
            scores.push(
              top
                ? (top.kind === "mate" ? "#" + v : (v / 100).toFixed(2)) +
                    " d" +
                    top.depth
                : "—",
            );
          }
          find(".state7").textContent =
            t("白方视角", "White") + " · A " + scores[0] + " / B " + scores[1];
        } finally {
          engineBusy = false;
        }
        return;
      }
      case "attach":
        return link.attach(layout === "compare" ? boards : [b]);
      case "write":
        return link.write(b);
      case "analysis":
        if (await link.analyze(b)) leave();
        return;
      case "back":
        return back();
      case "close":
        return close();
      case "fold":
        fold = !fold;
        break;
      case "coords":
        cfg.coords = !cfg.coords;
        persist();
        break;
      case "lock":
        cfg.lock = !cfg.lock;
        persist();
        find("[data-do=lock]").classList.toggle("chosen", cfg.lock);
        return;
      case "full":
        full = !full;
        return desk.fullscreen(full);
      case "prev":
      case "next":
        if (
          (a === "next" &&
            i + (layout === "grid" ? count : 1) >= rows.length) ||
          (a === "prev" && !i)
        )
          return;
        return jump(
          i + (a === "prev" ? -1 : 1) * (layout === "grid" ? count : 1),
        );
      case "safe":
        return conceal();
      case "grid":
        layout = "grid";
        return go(Math.floor(i / count) * count);
      case "zoom":
        solo = { layout, boards, i, active: +k };
        i += +k;
        boards = [boards[+k]];
        active = 0;
        layout = "single";
        teacher = false;
        break;
      case "compare":
        returnTo = { layout, boards, i, active };
        boards = [newBoard(b.row, b.index), duplicate(b)];
        layout = "compare";
        active = 1;
        teacher = false;
        sync = diff = false;
        break;
      case "swap":
        boards.reverse();
        active = 1 - active;
        break;
      case "sync":
        sync = !sync;
        break;
      case "diff":
        diff = !diff;
        break;
      case "restore":
        boards[active] = duplicate(saved.get(b.row));
        break;
      case "reset":
        boards[active] = newBoard(b.row, b.index);
        saved.delete(b.row);
        teacher = false;
        break;
      case "flip":
        b.flip = !b.flip;
        break;
      case "author":
      case "line": {
        const played = a === "line";
        const fen = played ? b.row.fen : fenOf(b);
        const answer = played
          ? b.steps
              .slice(1, b.at + 1)
              .map((x) => x.san)
              .join(" ")
          : mainLine(here(b).node);
        return openEditor(
          { fen, answer },
          () => fen,
          (id) => alert(t("已另存习题 #", "Saved puzzle #") + id),
          "class-" + b.row.id + "-" + (played ? "line" : b.at),
        );
      }
      case "teacher":
        teacher = !teacher;
        break;
      case "hint":
        if (b.mode !== "setup") b.hint = !b.hint;
        break;
      case "answer":
        if (b.mode !== "setup") b.show = !b.show;
        break;
      case "up":
      case "down": {
        if (!b.show || !b.at) return;
        const siblings = b.steps[b.at - 1].node?.children;
        if (!siblings?.length) return;
        const at = siblings.indexOf(here(b).node);
        b.at--;
        advance(
          b,
          siblings[
            (at + (a === "up" ? -1 : 1) + siblings.length) % siblings.length
          ].uci,
        );
        break;
      }
      case "branch":
        if (b.show) advance(b, here(b).node.children[+k].uci);
        break;
      case "all":
        for (const x of boards)
          if (x.mode !== "setup") {
            x.at = 0;
            x.hint = false;
            finish(x);
            x.show = true;
          }
        break;
      case "home":
      case "left":
      case "right":
      case "end":
      case "resume":
        for (const x of pair) {
          if (x.mode === "setup") continue;
          if (a === "home") {
            x.at = 0;
            x.hint = false;
            x.steps.length = 1;
          }
          if (a === "resume") {
            const depth = x.at;
            x.at = 0;
            x.steps.length = 1;
            for (let z = 0; z < depth && best(x); z++) step(x, 1);
          }
          if (a === "end") {
            x.hint = false;
            finish(x);
          }
          if (a === "left" || a === "right") step(x, a === "left" ? -1 : 1);
        }
        break;
      case "tool":
        tool = k;
        break;
      case "color":
        settings.color = k;
        break;
      case "undo":
      case "redo":
        undo(b, a === "redo");
        break;
      case "white":
        b.white = !b.white;
        tool = b.white ? "pen" : "move";
        break;
      case "clear":
        edit(b, []);
        break;
      case "clearAll":
        for (const x of new Set([
          ...saved.values(),
          ...boards,
          ...(solo?.boards || []),
          ...(returnTo?.boards || []),
        ])) {
          edit(x, []);
          x.layers = {};
        }
        break;
      case "save":
        return saveDiagram(b);
      case "later":
        if (later.has(b.row)) later.delete(b.row);
        else {
          later.add(b.row);
          if (n + 1 < rows.length) return jump(n + 1);
        }
        break;
      case "unseen": {
        const j = rows.findIndex((r) => !seen.has(r));
        if (j >= 0) return jump(j);
        return alert(t("已全部展示", "All shown"));
      }
      case "paper":
        return worksheet(rows, b.row);
      default: {
        let next = rows.slice(),
          where = 0;
        if (a === "page") next = initial.slice();
        if (a === "one") next = [b.row];
        if (a === "basket") next = await loadRows(basket);
        if (a === "filter") {
          next = [];
          for (let page = 0; page < 9; page++) {
            const data = await desk.tactics({ ...query, page });
            next.push(...data.rows);
            if (next.length >= data.total || next.length >= 200) break;
          }
          next = next.slice(0, 200);
        }
        if (a === "random")
          next = await loadRows(await desk.tactics({ ...query, draw: 12 }));
        if (a === "shuffle")
          for (let j = next.length - 1; j > 0; j--) {
            let at = Math.floor(Math.random() * (j + 1));
            [next[j], next[at]] = [next[at], next[j]];
          }
        if (a === "rank") next.sort((x, y) => rank(x) - rank(y));
        if (a === "topic")
          next.sort((x, y) => topic(x).localeCompare(topic(y)));
        if (a === "earlier" || a === "laterMove") {
          where = Math.max(
            0,
            Math.min(rows.length - 1, n + (a === "earlier" ? -1 : 1)),
          );
          next.splice(where, 0, ...next.splice(n, 1));
        }
        if (a === "insert") {
          const id = +find("#insert7").value;
          const [row] = await loadRows([id]);
          if (!row || next.some((r) => r.id === id))
            return alert(
              t("编号不存在或已在本课", "Missing or already in class"),
            );
          where = n + 1;
          next.splice(where, 0, row);
        }
        if (!next.length)
          return alert(t("没有符合条件的题目", "No matching puzzles"));
        if (solo) back();
        if (layout === "compare") back();
        remember();
        rows = next;
        return go(where);
      }
    }
    redraw();
  }
  const invoke = (a) => action(a).catch((e) => alert(e.message));
  d.onclick = (e) => {
    const act = e.target.closest("[data-do]")?.dataset.do;
    if (act) return invoke(act);
    const sq = e.target.closest("[data-index]");
    if (sq) return square(+sq.dataset.index);
    const el = e.target.closest("[data-panel]");
    if (el) select(+el.dataset.panel);
  };
  d.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === "Escape" && !e.target.matches("select")) {
      e.preventDefault();
      if (!e.repeat) back();
      return;
    }
    if (e.target.matches("input,select,textarea") || e.altKey) return;
    const key = e.key.toLowerCase();
    if (d.querySelector("dialog[open]")) return;
    const cmd = e.ctrlKey
      ? { z: "undo", y: "redo", arrowleft: "prev", arrowright: "next" }[key]
      : bindings(cfg.keys || {})[key];
    if (typeof cmd === "string" || key === " ") e.preventDefault();
    if (
      typeof cmd === "string" &&
      !(cfg.lock && ["right", "end", "hint", "up", "down"].includes(cmd))
    )
      invoke(cmd);
  };
  d.addEventListener("mousedown", (e) => {
    if (![3, 4].includes(e.button) || d.querySelector("dialog[open]")) return;
    e.preventDefault();
    const command = bindings(cfg.keys || {})["mouse" + (e.button + 1)];
    if (
      command &&
      !(cfg.lock && ["right", "end", "hint", "up", "down"].includes(command))
    )
      invoke(command);
  });
  go(i);
}

function worksheet(rows, current) {
  const d = document.createElement("dialog");
  d.className = "studio";
  d.id = "home7";
  document.body.append(d);
  d.showModal();
  d.onclose = () => d.remove();
  let list = [],
    serial = 0;
  d.innerHTML = `<div class="row7"><strong>${t("课堂组卷", "Class worksheet")}</strong>${btn("close", "×")}</div>
 <p>${t("使用原始局面，课堂笔迹与临时走法不进入学生卷。", "Original positions only. Temporary moves and ink stay in class.")}</p>
 <div class="row7">${menu("source", "all", [
   ["all", "本课原题", "Lesson"],
   ["one", "当前一题", "Current"],
   ["mirror", "翻转换色 · 重放验线", "Reflected · replay checked"],
   ["similar", "当前题相似主题", "Similar motif"],
   ["same", "同级", "Same level"],
   ["easy", "更易", "Easier"],
   ["hard", "更难", "Harder"],
 ])}
 <input type="number" min="1" max="200" value="${Math.min(200, rows.length)}">${btn("draw", t("更新预览", "Refresh"))}</div>
 <label><input type="checkbox" checked> ${t("抽取新题时排除本课题", "Exclude class when drawing new puzzles")}</label>
 <p class="status7"></p><div class="preview7"></div>${btn("open", t("沿用上次模板，进入组卷", "Use last layout · Open builder"), "primary")}`;
  const find = (s) => d.querySelector(s);
  async function draw(index) {
    const token = ++serial,
      mode = find("select").value,
      limit = Math.min(
        200,
        Math.max(1, Math.floor(+find("[type=number]").value) || 1),
      );
    const open = find("[data-do=open]");
    open.disabled = true;
    const status = find(".status7");
    try {
      const random = !["one", "mirror", "all"].includes(mode);
      let res;
      if (!random) {
        res = (mode === "one" ? [current] : rows).slice(0, limit);
        if (mode === "mirror") res = res.map(mirror);
      } else {
        const filter = {};
        if (mode === "similar") {
          const tags = topics(info(current).tags, current.answer);
          const tag = [
            ...groups[2],
            ...groups[3],
            ...groups[0],
            ...groups[1],
          ].find((x) => tags.has(x) && x !== "tactical");
          if (!tag) throw Error(t("缺少可匹配的主题", "No matching motif"));
          filter.themes = [tag];
        } else {
          const r = rank(current);
          if (!r)
            throw Error(
              t(
                "本题缺少难度数据，请改用相似主题。",
                "Level unavailable. Try similar motif.",
              ),
            );
          if (mode !== "easy") filter.min = mode === "hard" ? r + 101 : r - 100;
          if (mode !== "hard") filter.max = mode === "easy" ? r - 101 : r + 100;
        }
        const exclude = find("[type=checkbox]").checked
          ? rows.map((x) => x.id)
          : [];
        if (index != null) exclude.push(...list.map((x) => x.id));
        res = await loadRows(
          await desk.tactics({
            category: "all",
            draw: index == null ? limit : 1,
            exclude,
            filter,
          }),
        );
      }
      if (serial !== token) return;
      if (index != null) {
        if (!res.length) throw Error(t("没有可替换题", "No replacement"));
        list[index] = res[0];
      } else list = res;
      status.textContent =
        list.length +
        " / " +
        (mode === "one" ? 1 : limit) +
        (mode === "mirror"
          ? t(" · 请复核，题干已移除", " · Review required, prompts removed")
          : "");
      find(".preview7").innerHTML = list
        .map(
          (r, j) =>
            `<div>${playBoard(r.fen, false)}#${r.id} ${random ? btn("swap:" + j, t("换题", "Swap")) : ""}</div>`,
        )
        .join("");
      open.disabled = !list.length;
    } catch (e) {
      status.textContent = e.message;
      if (index == null) {
        list = [];
        find(".preview7").innerHTML = "";
      }
      open.disabled = !list.length;
    }
  }
  d.onchange = () => draw();
  d.onclick = (e) => {
    const [a, n] = (e.target.dataset.do || "").split(":");
    if (a === "draw") draw();
    if (a === "swap") draw(+n);
    if (a === "close") d.close();
    if (a === "open" && list.length) {
      d.close();
      openSheet([], null, list);
    }
  };
  draw();
}
