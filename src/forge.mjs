import {scanPosition} from "./scan.mjs";
import { estimate, fromEngine, settings, audit,auditTree } from "./smart.mjs";
import { controls140, save140, suggestion } from "./smart-ui.mjs";
import {
  t,
  esc,
  button as btn,
  playBoard,
  openEditor,
} from "./puzzle-editor.mjs";
import { isEnglish } from "./language.mjs";
import { start, here, fenOf, advance, step, best } from "./lecture-core.mjs";
import { position, makeRecord, decode } from "./puzzle-core.mjs";
import {
  keyOf,
  themes,
  generateOne,
  parseGames,
  extract,
  explain,
  transform,
  checkedVariation,
} from "./forge-core.mjs";
import { coursePanel } from "./forge-course.mjs";

import { fen } from "./game.mjs";

const draftKey = "jyWorkshop094";
const option = (id, rows, value) =>
  `<select id="${id}">${rows.map(([k, z, e]) => `<option value="${esc(k)}" ${String(k) === String(value) ? "selected" : ""}>${esc(t(z, e ?? z))}</option>`).join("")}</select>`;
const field = (id, label, value = "", kind = "text", attrs = "") =>
  `<label>${label}<input id="${id}" type="${kind}" value="${esc(value)}" ${attrs}></label>`;
const num = (id, label, value, min, max) =>
  field(id, label, value, "number", `min="${min}" max="${max}" required`);
const check = (id, label, on = false) =>
  `<label class="check9"><input id="${id}" type="checkbox" ${on ? "checked" : ""}> ${label}</label>`;
const area = (id, label, value = "", rows = 2) =>
  `<label>${label}<textarea rows="${rows}" id="${id}">${esc(value)}</textarea></label>`;
const choices = (entries) =>
  Object.entries(entries).map(([id, [z, e]]) => [id, z, e]);
const pause = () => new Promise((r) => setTimeout(r, 0));
const itemRow = (item) => ({ fen: item.fen, body: JSON.stringify(item) });
export function forge(current, gameFen, basket, saved) {
  const d = document.createElement("dialog");
  d.id = "forge";
  d.className = "studio";
  document.body.append(d);
  d.showModal();
  const find = (s) => d.querySelector(s),
    el = (id) => find("#" + id),
    val = (id) => el(id)?.value.trim() || "",
    on = (id) => el(id)?.checked;
  let drafts = JSON.parse(localStorage.getItem(draftKey) || "[]"),
    index = 0,
    b,
    tab = "generate",
    busy = false,
    cancel = false,
    flip = false,
    selection = new Set(),
    course,
    kind = "mateIn1";
  const active = () => drafts[index];
  const msg = (text) => {
    el("report9").textContent = text;
  };
  const store = () => {
    try {
      localStorage.setItem(draftKey, JSON.stringify(drafts));
    } catch {
      msg(
        t(
          "本机草稿空间不足，请先整理候选。",
          "Draft storage full. Review existing items first.",
        ),
      );
    }
  };
  const tabs = [
    ["generate", "启蒙与专项", "Generate"],
    ["pgn", "实战提取", "Mine PGN"],
    ["similar", "找题与变式", "Find & change"],
    ["courses", "课程编排", "Courses"],
  ];
  d.innerHTML = `<div class="head8">${btn("exit", t("← 返回题库", "← Library"))}<strong>${t("生成与审核", "Puzzle workshop")}</strong>${tabs.map(([k, z, e]) => btn("tab:" + k, t(z, e))).join("")}</div>
 <div class="desk9"><section id="inputs9"></section><section id="preview9"></section><section id="review9"></section></div>
 <div class="foot9"><div id="report9" role="status"></div>${btn("stop", t("停止任务", "Stop task"))}</div>`;

  d.onclose = () => {
    cancel = true;
    d.remove();
  };
  d.oncancel = (e) => {
    e.preventDefault();
    exit();
  };
  d.onkeydown = (e) => e.stopPropagation();
  function exit() {
    cancel = true;
    d.close();
  }
  function controls() {
    for (const x of d.querySelectorAll('[data-do^="tab:"]'))
      x.classList.toggle("chosen", x.dataset.do === "tab:" + tab);
    find(".desk9").classList.toggle("courses9", tab === "courses");
    if (tab === "courses") {
      course = coursePanel(el("inputs9"), basket, msg);
      return;
    }
    const side = option("side9", [
      ["", "双方", "Either side"],
      ["w", "白方", "White"],
      ["b", "黑方", "Black"],
    ]);
    const count = num("amount9", t("最多题数", "Max puzzles"), 6, 1, 40);
    const depth = num("depth9", t("搜索深度上限", "Depth limit"), 10, 5, 20);
    const template = JSON.parse(
      localStorage.getItem("jyGenOptions094") || "{}",
    );
    const common = `<div class="form8"><label>${t("行棋方", "Side")}${side}</label>${count}</div>`;
    if (tab === "generate") {
      el("inputs9").innerHTML =
        `<h3>${t("生成练习", "Create exercises")}</h3><label>${t("教学目标", "Objective")}${option("kind9", choices(themes), kind)}</label>${common}
 ${controls140()}<div id="mate9">${check("unique9", t("仅保留唯一首着", "Unique first move only"), true)}</div>
 <details><summary>${t("子力与走法约束", "Piece and move filters")}</summary>
 <div class="form8">${num("min9", t("最少子数", "Min pieces"), 3, 2, 32) + num("max9", t("最多子数", "Max pieces"), 12, 2, 32)}
 ${field("must9", t("必有子", "Required")) + field("ban9", t("禁用子", "Forbidden"))}</div><small>${t("示例 Qr 表示白后与黑车", "Qr means white queen and black rook")}</small>
 ${field("place9", t("放置或移除 · Ne4 -a2", "Place or remove · Ne4 -a2"))}
 <label>${t("第一步出手子", "Moving piece")}${option("role9", [
   ["", "不限", "Any"],
   ["king", "王", "King"],
   ["queen", "后", "Queen"],
   ["rook", "车", "Rook"],
   ["bishop", "象", "Bishop"],
   ["knight", "马", "Knight"],
   ["pawn", "兵", "Pawn"],
 ])}</label>
 <label>${t("对方王的位置", "Enemy king")}${option("zone9", [
   ["", "不限", "Anywhere"],
   ["edge", "边线", "Edge"],
   ["center", "非边线", "Interior"],
 ])}</label>
 <div class="form8">${field("target9", t("目标格", "Destination"))}<label>${t("教学难度", "Level")}${option("level9", [["", "自动", "Auto"], ...Array.from({ length: 10 }, (_, j) => [j + 1, j + 1])])}</label></div>
 ${num("noise9", t("干扰兵数量", "Extra pawns"), 0, 0, 6)}
 ${check("check9", t("首着将军", "Check first")) + check("capture9", t("首着吃子", "Capture first"))}</details>
 <div class="row7">${btn("template", t("存为模板", "Save preset")) + btn("load", t("套用模板", "Load preset"))}</div>
 ${btn("generate", t("生成候选", "Generate drafts"), "primary")}
 <p>${t("限步杀逐一验证防守。其余题型按局面特征生成，请教师判断着法质量。", "Mate searches cover every defense. Check the quality of other pattern-based exercises yourself.")}</p>`;
      el("kind9").onchange = () => {
        kind = val("kind9");
        el("mate9").hidden = !["mateIn1", "mateIn2"].includes(kind);
      };
      el("kind9").onchange();
      find("[data-do=load]").disabled = !template.kind9;
    }
    if (tab === "pgn") {
      el("inputs9").innerHTML = `<h3>${t("从实战找题", "Mine games")}</h3>
 <input id="files9" type="file" accept=".pgn,.txt" multiple>
 ${area("pgn9", t("或粘贴 PGN", "Or paste PGN"), "", 4)}
 <label>${t("提取类型", "Find")}${option("type9", [["error", "全部失误", "All mistakes"], ["mate", "漏杀", "Missed mate"], ["capture", "吃子", "Capture"], ["sacrificeCandidate", "弃子候选", "Possible sacrifice"], ["onlyDefenseCandidate", "唯一防守候选", "Possible only defense"], ["defensiveMove", "救局", "Saving move"], ["equality", "可守和候选", "Possible draw"], ["combination", "多步组合", "Combination"], ...choices(themes).filter(([k]) => !["mateIn1", "mateIn2", "defensiveMove", "backRankMate", "queenEnd", "rookEnd"].includes(k))])}</label>${common}
 <div class="form8">${num("start9", t("起始回合", "From move"), 1, 1, 999) + num("end9", t("结束回合", "To move"), 60, 1, 999) + num("loss9", t("损失阈值 cp", "Loss in cp"), 150, 1, 3000) + num("plies9", t("解答半回合", "Line plies"), 5, 1, 16) + depth}</div>
 <label><input type="checkbox" id="variations200">${t("包含 PGN 分支","Include PGN variations")}</label>
 ${btn("mine", t("本地分析", "Analyze locally"), "primary")}
 <p>${t("Stockfish 逐着分析，结果只是候选。仅标准棋，每次最多 500 个位置。", "Local Stockfish suggestions only. Standard chess, up to 500 positions.")}</p>`;
    }
    if (tab === "similar") {
      el("inputs9").innerHTML =
        `<h3>${t("棋盘找题", "Position lookup")}</h3>${area("fen9", "FEN", current?.fen || gameFen(), 3)}
 <div class="row7">${btn("scanLookup",t("截图找题","Scan board")) + btn("game", t("棋谱当前盘", "Current game")) + btn("selected", t("题库选中题", "Selected puzzle")) + btn("draft", t("候选局面", "Draft position"))}</div>
 <div id="searchBoard9"></div><p>${t("点击格子限定局部棋形，也可选择空格。未选时查相同子力。", "Select squares including empty ones for a partial match. Otherwise compare material.")}</p>
 ${btn("search", t("精确、镜像与相似", "Search positions"), "primary")}<div id="hits9"></div>
 <hr>${field("moves9", t("待变换答案 SAN / UCI", "Line to transform"), current?.answer || "")}
 <label>${t("变式验证", "Verify objective")}${option("verify9", [["", "走法合法性", "Legal moves"], ...choices(themes)])}</label>
 <div class="row7">${btn("file", t("左右镜像", "Reflect files")) + btn("color", t("翻转换色", "Swap colors"))}</div>
 <p>${t("镜像仅为候选，所有走法重新验证。含易位权时禁左右镜像。", "Transformed moves are replayed. File reflection requires no castling rights.")}</p>`;
      searchBoard();
    }
  }
  function searchBoard() {
    selection.clear();
    try {
      el("searchBoard9").innerHTML = playBoard(
        fen(position(val("fen9"))),
        false,
      );
    } catch {
      el("searchBoard9").innerHTML = "";
    }
    el("hits9").innerHTML = "";
  }
  async function search() {
    const f = fen(position(val("fen9")));
    const keys = [keyOf(f), keyOf(transform(f, "", "color").fen)];
    if (f.split(" ")[2] === "-") keys.push(keyOf(transform(f, "", "file").fen));
    const layout = f.split(" ")[0],
      cells = layout.replaceAll("/", "").replace(/\d/g, (n) => ".".repeat(+n));
    const partial = [...selection].map((i) => [i ^ 56, cells[i ^ 56]]);
    const { found, similar } = await desk.tactics({
      op: "related",
      keys,
      partial,
      material: partial.length
        ? ""
        : layout
            .replace(/[^a-z]/gi, "")
            .split("")
            .sort()
            .join(""),
    });
    const titles = [
      t("精确", "Exact"),
      t("换色", "Colors"),
      t("镜像", "Reflected"),
    ];
    const group = (name, rows) =>
      `<h4>${name}</h4>${rows.map((r) => btn("hit:" + r.id, "#" + r.id)).join("") || "—"}`;
    el("hits9").innerHTML =
      found.map((r, j) => group(titles[j], r)).join("") +
      group(
        partial.length ? t("局部", "Partial") : t("同子力", "Material"),
        similar,
      );
  }
  function add(item) {
    if (drafts.length >= 80)
      throw Error(
        t("草稿已达 80 题，请先审核或移除。", "Review drafts first. Limit 80."),
      );
    if (
      drafts.some(
        (x) => keyOf(x.fen) === keyOf(item.fen) && x.answer === item.answer,
      )
    )
      return false;
    const q = item.questions[0];
    q.notes = explain(item, isEnglish());
    if (isEnglish() && themes[item.tags.split(" ").at(-1)])
      item.title = themes[item.tags.split(" ").at(-1)][1];
    drafts.push(item);
    store();
    return true;
  }
  function show() {
    const x = active();
    el("review9").scrollTop = el("preview9").scrollTop = 0;
    if (!x) {
      el("preview9").innerHTML =
        `<div class="empty9"><h2>${t("待审核 · 0", "No drafts")}</h2><p>${t("先生成练习或提取实战。确认前，候选只保存在本机草稿中。", "Generate positions or mine a game. Drafts stay local until approved.")}</p></div>`;
      el("review9").innerHTML = "";
      return;
    }
    b = start(itemRow(x));
    const q = x.questions[0];
    el("preview9").innerHTML =
      `<div class="row7">${btn("prev", "‹")}<strong>${t("待审核", "Draft")} ${index + 1} / ${drafts.length}</strong>${btn("next", "›") + btn("flip", t("翻转", "Flip"))}</div>
 <div id="board9"></div><div class="row7">${btn("home", t("起点", "Start")) + btn("back", t("上一步", "Back")) + btn("forward", t("下一步", "Next move"), "primary") + btn("end", t("终局", "End"))}</div><div id="branches9"></div><p id="trace9"></p>
 <div class="queue9">${drafts.map((r, i) => btn("jump:" + i, String(i + 1), i === index ? "chosen" : "")).join("")}</div>`;
    el("review9").innerHTML = `<h3>${t("教师审核", "Teacher review")}</h3>
 ${x.origin ? `<p>${esc(x.source)} · ${t("主线第", "Ply ")}${x.origin.ply}${t(" 半回合", "")} · d${x.origin.depth} ${x.origin.loss == null ? "" : " · Δ" + x.origin.loss + " cp"}</p>${btn("wrong", t("回放原着", "Game move"))}` : ""}
 ${field("title9", t("标题", "Title"), x.title) + field("tags9", t("标签", "Tags"), x.tags)}
 ${area("prompt9", t("题干", "Prompt"), isEnglish() ? q.en : q.zh)}
 <label>${t("答案 · 在完整编辑器中改动", "Answer · edit in full editor")}<div class="answer9">${esc(x.answer)}</div></label>
 ${area("notes9", t("解析草稿", "Draft explanation"), q.notes, 3)}
 ${field("hint9", t("提示", "Hint"), q.hint) + num("difficulty9", t("教学难度", "Level"), q.difficulty, 1, 10)}
 ${suggestion(x)}<div class="row7">${btn("engine", t("引擎复核", "Stockfish")) + btn("edit", t("完整编辑器", "Full editor"))}</div><div id="engine9"></div>
 <div class="approve9">${check("confirm9", t("已核对棋盘、解答和解析", "I checked the board, solution and notes"))}
 <div class="row7">${btn("remove", t("丢弃", "Discard")) + btn("approve", t("确认入库", "Approve & save"), "primary")}</div></div>`;
    find("[data-do=approve]").disabled = true;
    paint();
  }
  function paint() {
    const x = here(b);
    el("board9").innerHTML = playBoard(fenOf(b), flip);
    el("branches9").innerHTML = (x.node?.children || [])
      .map((m, i) =>
        btn("branch:" + i, (m.correct === false ? "× " : "") + esc(m.san)),
      )
      .join("");
    el("trace9").textContent = [
      x.pos.turn === "white" ? t("白走", "White") : t("黑走", "Black"),
      ...b.steps.slice(1, b.at + 1).map((s) => s.san),
    ].join(" · ");
  }

  async function generate() {
    const wanted = +val("amount9");
    const opts = {
      side: val("side9"),
      min: +val("min9"),
      max: +val("max9"),
      ban: val("ban9"),
      require: val("must9"),
      place: val("place9"),
      role: val("role9"),
      level: +val("level9"),
      zone: val("zone9"),
      target: val("target9"),
      check: on("check9"),
      capture: on("capture9"),
      noise: +val("noise9"),
      unique: !el("mate9").hidden && on("unique9"),
    };
    if (
      (opts.target && !/^[a-h][1-8]$/.test(opts.target)) ||
      opts.min > opts.max ||
      [...opts.require].some((x) => opts.ban.includes(x)) ||
      /[^KQRBNPkqrbnp]/.test(opts.require + opts.ban) ||
      /[Kk]/.test(opts.ban)
    )
      throw Error(
        t(
          "子力限制冲突或符号错误",
          "Conflicting piece constraints or invalid symbols",
        ),
      );
    const band = val("range140"),
      cfg = settings();
    const before = drafts.length,
      until = performance.now() + 6000;
    let last = "";
    for (
      let i = 0;
      i < 500 &&
      drafts.length - before < wanted &&
      performance.now() < until &&
      !cancel;
      i++
    ) {
      if (i % 5 === 0 || kind === "mateIn2") {
        msg(
          t("核对候选 ", "Validating ") +
            (drafts.length - before) +
            " / " +
            wanted,
        );
        await pause();
      }
      if (cancel) break;
      let x;
      try {
        x = generateOne(kind, i, opts);
      } catch (e) {
        last = e.message;
        continue;
      }
      if (x) {
        const { level } = estimate(x, cfg.weights);
        if (
          band &&
          band !== (level <= 3 ? "easy" : level <= 7 ? "mid" : "hard")
        )
          continue;
        if (!opts.level) x.questions[0].difficulty = level;
        add(x);
      }
    }
    const n = drafts.length - before;
    msg(
      (cancel ? t("已停止", "Stopped") : t("已生成", "Generated")) +
        " " +
        n +
        " / " +
        wanted +
        (n < wanted
          ? t(
              " · 条件、重复或搜索上限导致不足。",
              " · Shortfall due to constraints, duplicates or search limit.",
            ) + (n ? "" : last)
          : ""),
    );
  }
  async function mine() {
    const files = Array.from(el("files9").files),
      text = val("pgn9");
    const from = +val("start9"),
      to = +val("end9"),
      side = val("side9"),
      wanted = +val("amount9");
    const opts = {
        threshold: +val("loss9"),
        plies: +val("plies9"),
        type: val("type9"),
      },
      depth = +val("depth9");
    if (from > to)
      throw Error(t("起始回合不能晚于结束回合", "Invalid move range"));
    const games = [];
    if (files.reduce((n, f) => n + f.size, 0) + text.length > 8e6)
      throw Error("PGN ≤ 8 MB");
    const include=el("variations200").checked;
    if (text) games.push(...parseGames(text,"PGN",include));
    for (const f of files) games.push(...parseGames(await f.text(), f.name,include));
    const errors = games.filter((g) => g.error);
    const steps = games.flatMap((g) =>
      g.moves.filter(
        (m) => m.number >= from && m.number <= to && (!side || m.side === side),
      ),
    );
    if (!steps.length)
      throw Error(
        errors[0]?.error ||
          t(
            "没有符合条件的主线，请提供 PGN。",
            "No matching main line. Check PGN and filters.",
          ),
      );
    let prev,
      results,
      done = 0;
    const before = drafts.length;
    for (const s of steps.slice(0, 500)) {
      if (cancel || drafts.length - before >= wanted) break;
      msg(
        s.source +
          " · " +
          s.number +
          (s.side === "w" ? "." : "...") +
          s.played +
          "　" +
          done +
          " / " +
          Math.min(500, steps.length),
      );
      const rows =
        s.fen === prev
          ? results
          : await desk.puzzleAnalysis({ position: s.fen, depth,background:true });
      if (cancel) break;
      if (!rows?.length)
        throw Error(t("引擎没有返回主线", "Engine returned no line"));
      prev = s.after;
      results = position(s.after).isEnd()
        ? []
        : await desk.puzzleAnalysis({ position: s.after, depth,background:true });
      if (cancel) break;
      const x = extract(s, rows, results, opts);
      if (x) add(x);
      done++;
    }
    msg(
      (cancel ? t("已停止", "Stopped") : t("已分析", "Analyzed")) +
        " " +
        done +
        " / " +
        steps.length +
        " · " +
        t("候选 ", "Drafts ") +
        (drafts.length - before) +
        (errors.length
          ? " · " +
            t("跳过棋局 ", "Games skipped ") +
            errors.length +
            " " +
            errors[0].error
          : ""),
    );
  }
  function toggle(value) {
    busy = value;
    for (const e of d.querySelectorAll("button,input,textarea,select")) {
      if (["stop", "exit"].includes(e.dataset.do)) continue;
      if (value) {
        e.dataset.disabled = String(e.disabled);
        e.disabled = true;
      } else if (e.dataset.disabled) {
        e.disabled = e.dataset.disabled === "true";
        delete e.dataset.disabled;
      }
    }
    find("[data-do=stop]").hidden = !value;
  }
  async function work(fn, refresh = false) {
    const before = drafts.length;
    cancel = false;
    toggle(true);
    try {
      await fn();
    } finally {
      toggle(false);
      if (refresh && drafts.length > before && d.open) {
        index = before;
        show();
      }
    }
  }
  function discard() {
    drafts.splice(index, 1);
    index = Math.max(0, Math.min(index, drafts.length - 1));
    store();
    show();
  }
  async function act(cmd) {
    const [a, k, id] = cmd.split(":");
    if (a === "exit") return exit();
    if (a === "stop") {
      cancel = true;
      return msg(t("当前步骤结束后停止", "Stopping after this step"));
    }
    if (busy) return;
    if (a === "tab") {
      tab = k;
      controls();
      msg("");
      return;
    }
    if (tab === "courses") return course.act(a, k, id);
    const x = active();
    if (["generate", "mine"].includes(a)) {
      for (const field of el("inputs9").querySelectorAll("input[type=number]"))
        if (!field.reportValidity()) {
          field.closest("details")?.setAttribute("open", "");
          return;
        }
      return work(a === "generate" ? generate : mine, true);
    }
    switch (a) {
      case "save140":
      case "default140":
        save140(el, a === "default140");
        show();
        return msg(
          t(
            "设置已保存，已有草稿保留原难度",
            "Saved. Existing draft levels preserved.",
          ),
        );
      case "apply140":
        x.questions[0].difficulty = estimate(x, settings().weights).level;
        store();
        show();
        return;
      case "smartDraft": {
        const cfg = save140(el);
        const source = val("from140"),
          limit = +val("plies140"),
          gap = on("gap140"),
          range = val("range140");
        if (!el("amount9").reportValidity()) return;
        const ids = basket.slice(0, +val("amount9"));
        if (source === "basket" && !ids.length)
          return msg(t("题篮为空", "Basket is empty"));
        return work(async () => {
          const list = [];
          if (source === "basket") {
            for (let page = 0; page < Math.ceil(ids.length / 24); page++) {
              list.push(
                ...(
                  await desk.tactics({ category: "basket", ids, page })
                ).rows.map((r) => r.fen),
              );
            }
          } else
            list.push(
              source === "game"
                ? gameFen()
                : source === "fen"
                  ? val("position140")
                  : current?.fen,
            );
          let added = 0,
            last = "";
          for (const [i, f] of list.entries()) {
            if (cancel || drafts.length >= 80) break;
            msg(t("正在分析局面 ", "Analyzing ") + (i + 1) + "/" + list.length);
            try {
              if (!f || position(f).isEnd())
                throw Error(
                  t("请选择可继续行棋的局面", "Choose a playable position"),
                );
              const rows = await desk.puzzleAnalysis({ ...cfg, position: f });
              if (cancel) break;
              const item = fromEngine(f, rows, limit, gap, cfg.weights);
              const n = item.questions[0].difficulty;
              if (
                range &&
                range !== (n <= 3 ? "easy" : n <= 7 ? "mid" : "hard")
              )
                throw Error(t("不在估算难度范围", "Outside level range"));
              item.title =
                t("引擎题 · ", "Engine draft · ") +
                (themes[item.tags]?.[+isEnglish()] ||
                  t("实战计算", "Calculation"));
              if (add(item)) added++;
              else last = t("候选中已存在", "Already in drafts");
            } catch (err) {
              last = err.message;
            }
          }
          msg(
            (cancel ? t("已停止 · ", "Stopped · ") : "") +
              t("新增待审草稿 ", "New drafts ") +
              added +
              "/" +
              list.length +
              " · " +
              (drafts.length >= 80
                ? t("草稿已满", "Draft limit reached")
                : last || t("请核对主线和题型", "Check the line and motif")),
          );
        }, true);
      }
      case "tree200":
        return work(async()=>{
          const report=await auditTree(x,{depth:12,ms:1500,multi:3,tolerance:.3,...settings()},job=>desk.puzzleAnalysis(job),()=>cancel,(i,n)=>msg(i+" / "+n));
          if(cancel)return msg(t("已停止","Stopped"));
          el("engine9").textContent=report.map(r=>[r.path,r.san,r.expected?t("正解","Solution"):t("错解","Error"),r.ok===null?t("待定","Unknown"):r.ok===r.expected?t("一致","Agrees"):t("复查","Review"),r.best||"—","d"+(r.depth||"—"),r.evidence||""].join(" · ")).join("\n");
          msg(t("复核着数 ","Moves reviewed ")+report.length+t(" · 不证明唯一解"," · Does not prove uniqueness"));
        });
      case "audit140":
        return work(async () => {
          const cfg = {
            depth: 12,
            ms: 1500,
            multi: 3,
            tolerance: 0.3,
            ...settings(),
          };
          const report = await audit(
            x,
            cfg,
            (j) => desk.puzzleAnalysis({...j,background:true}),
            () => cancel,
            (n, total) => msg(t("逐着复核 ", "Reviewing ") + n + "/" + total),
          );
          if (cancel) return msg(t("已停止", "Stopped"));
          const reviewed=makeRecord(x);
          if(report.length && report.length===reviewed.answer.split(" ").length){
            x.lineAudit={fen:reviewed.fen,answer:reviewed.answer,
              state:report.some(r=>r.ok===false)?"differs":report.every(r=>r.ok===true)?"pass":"pending",
              at:new Date().toISOString(),depth:cfg.depth,tolerance:cfg.tolerance};
            store();
          }
          el("engine9").textContent = report
            .map(
              (r, i) =>
                i +
                1 +
                ". " +
                r.san +
                " · " +
                (r.ok === true
                  ? t("符合", "Accepted")
                  : r.ok === false
                    ? t("有差异", "Differs")
                    : t("待教师判断", "Review")) +
                " · " +
                (r.best || "—") +
                " d" +
                (r.depth || "—"),
            )
            .join("\n");
          msg(
            t("复核完成，差异或待定 ", "Differences or uncertain moves: ") +
              report.filter((r) => r.ok !== true).length +
              t("，原答案未改动", ". Solution unchanged."),
          );
        });
      case "template": {
        const data = {};
        for (const e of el("inputs9").querySelectorAll("input,select"))
          if (e.id !== "position140")
            data[e.id] = e.type === "checkbox" ? e.checked : e.value;
        localStorage.setItem("jyGenOptions094", JSON.stringify(data));
        find("[data-do=load]").disabled = false;
        return msg(t("已保存生成模板", "Preset saved"));
      }
      case "load":
        for (const [id, v] of Object.entries(
          JSON.parse(localStorage.jyGenOptions094),
        ))
          if (el(id)) {
            if (typeof v === "boolean") el(id).checked = v;
            else el(id).value = v;
          }
        el("kind9").onchange();
        return;
      case "scanLookup": return scanPosition(f=>{el("fen9").value=f;selection.clear();searchBoard();return search().catch(e=>alert(e.message))});
      case "game":
      case "selected":
      case "draft": {
        const r =
          a === "game" ? { fen: gameFen() } : a === "draft" ? x : current;
        if (!r) return msg(t("没有可用局面", "No position available"));
        el("fen9").value = r.fen;
        el("moves9").value = r.answer || "";
        return searchBoard();
      }
      case "search":
        return work(search);
      case "hit": {
        const r = (await desk.tactics({ category: "all", number: k })).rows[0];
        if (r && el("fen9")) {
          el("fen9").value = r.fen;
          el("moves9").value = r.answer;
          searchBoard();
        }
        return;
      }
      case "file":
      case "color": {
        const { fen: f, line } = transform(val("fen9"), val("moves9"), a);
        if (!line)
          throw Error(
            t("请输入待变换的解答", "Enter a solution before transforming"),
          );
        const result = checkedVariation(f, line, val("verify9"));
        if (!result.title)
          result.title = t("待审核变式", "Transformed position");
        if (add(result)) {
          index = drafts.length - 1;
          show();
          msg(
            t(
              "已检查走法合法性，教学目标待复核。",
              "Legal replay passed. Review the teaching objective.",
            ),
          );
        } else msg(t("候选中已存在", "Already in drafts"));
        return;
      }
      case "jump":
        index = +k;
        return show();
      case "prev":
      case "next":
        index =
          (index + drafts.length + (a === "next" ? 1 : -1)) % drafts.length;
        return show();
      case "flip":
        flip = !flip;
        return paint();
      case "home":
        b.at = 0;
        b.steps.length = 1;
        return paint();
      case "forward":
      case "back":
        step(b, a === "forward" ? 1 : -1);
        return paint();
      case "end":
        while (best(b)) step(b, 1);
        return paint();
      case "wrong":
        b.at = 0;
        advance(b, x.origin.played);
        return paint();
      case "branch":
        advance(b, here(b).node.children[+k].uci);
        return paint();
      case "engine":
        return work(async () => {
          msg(t("正在复核起始局面…", "Checking initial position…"));
          const rows = await desk.puzzleAnalysis({
            position: x.fen,
            depth: 14,
            ...settings(),
          });
          if (cancel) return msg(t("已停止", "Stopped"));
          el("engine9").textContent = rows
            .slice(0, 3)
            .map((r) => {
              const p = position(x.fen);
              return (
                "d" +
                r.depth +
                " · " +
                r.pv
                  .slice(0, 6)
                  .map((u) => {
                    const move = decode(p, u);
                    p.play(move.move);
                    return move.san;
                  })
                  .join(" ")
              );
            })
            .join("\n");
          msg(
            t(
              "引擎仅提供建议，未修改答案。",
              "Engine suggestions only. Solution unchanged.",
            ),
          );
        });
      case "remove":
        if (
          confirm(
            t(
              "丢弃当前候选和未入库的修改？",
              "Discard this draft and its unsaved changes?",
            ),
          )
        )
          discard();
        return;
      case "edit":
        return openEditor(
          itemRow(x),
          gameFen,
          (id) => {
            discard();
            saved(id);
            msg(t("已另存 #", "Saved #") + id);
          },
          "forge-" + keyOf(x.fen),
        );
      case "approve": {
        if (!on("confirm9") || !el("difficulty9").reportValidity()) return;
        return work(async () => {
          const result = await desk.tactics({
            op: "approve",
            item: makeRecord(x),
          });
          if (!result.duplicate) discard();
          saved(result.id);
          msg(
            (result.duplicate
              ? t("重复题，保留草稿，未覆盖 #", "Duplicate skipped #")
              : t("已审核入库 #", "Approved #")) + result.id,
          );
        });
      }
    }
  }
  d.onclick = (e) => {
    const sq = e.target.closest("#searchBoard9 [data-index]");
    if (sq) {
      const n = +sq.dataset.index;
      if (selection.has(n)) selection.delete(n);
      else selection.add(n);
      sq.classList.toggle("marked", selection.has(n));
      return;
    }
    const cmd = e.target.closest("[data-do]")?.dataset.do;
    if (cmd) act(cmd).catch((e) => msg(e.message));
  };
  d.oninput = (e) => {
    const id = e.target.id;
    if (id === "fen9") return searchBoard();
    if (id === "confirm9") {
      find("[data-do=approve]").disabled = !on("confirm9");
      return;
    }
    if (tab === "courses" || !e.target.closest("#review9")) return;
    const x = active(),
      q = x.questions[0];
    switch (id) {
      case "title9":
        x.title = val(id);
        break;
      case "tags9":
        x.tags = val(id);
        break;
      case "prompt9":
        q[isEnglish() ? "en" : "zh"] = val(id);
        break;
      case "notes9":
        q.notes = val(id);
        break;
      case "hint9":
        q.hint = val(id);
        break;
      case "difficulty9":
        if (el(id).validity.valid) q.difficulty = +val(id);
        break;
    }
    el("confirm9").checked = false;
    find("[data-do=approve]").disabled = true;
    store();
  };
  d.onchange = (e) => {
    if (tab === "courses") course.change(e.target).catch((e) => msg(e.message));
  };
  controls();
  show();
  toggle(false);
  msg(t("离线工作 · 候选不会自动入库", "Offline · Approval required"));
}
