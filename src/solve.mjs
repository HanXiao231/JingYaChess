import { compare, settings, normalizeRows } from "./smart.mjs";
import {
  question,
  insertLine,
  position,
  mainLine,
  decode,
} from "./puzzle-core.mjs";
import { t, esc, playBoard, button } from "./puzzle-editor.mjs";
import { isEnglish } from "./language.mjs";
import { destinations } from "./game.mjs";
import { prefs } from "./ui.mjs";
import { makeSquare, parseSquare } from "chessops/util";
import { makeFen } from "chessops/fen";
import { grade, gradingMode, setGrading } from "./judging.mjs";
const cache = new Map();
async function analyze(pos, depth) {
  const position = makeFen(pos.toSetup()),
    cfg = settings(),
    key = [position, depth, cfg.multi, cfg.ms].join("|");
  if (!cache.has(key)) {
    const result = await desk.puzzleAnalysis({
      position,
      depth,
      multi: cfg.multi,
      ms: cfg.ms,
    });
    if (cache.size >= 100) cache.delete(cache.keys().next().value);
    cache.set(key, result);
  }
  return cache.get(key);
}
const menu = (id, items, v) =>
  '<select id="' +
  id +
  '">' +
  items
    .map(
      ([key, label, en]) =>
        '<option value="' +
        key +
        '" ' +
        (key === v ? "selected" : "") +
        ">" +
        t(label, en || key) +
        "</option>",
    )
    .join("") +
  "</select>";
import { boardDrag } from "./gestures.mjs";
export function solve(row, updated, editAnswer, basketIds = []) {
  const doc = row.body
    ? JSON.parse(row.body)
    : { fen: row.fen, questions: [question()] };
  if (!row.body) {
    insertLine(row.fen, doc.questions[0].root, [], row.answer);
    if (row.category !== "lichess") {
      doc.questions[0].mode = "goal";
      doc.questions[0].goal = "mate";
    }
  }
  const d = document.createElement("dialog");
  d.id = "solver";
  d.className = "studio";
  document.body.append(d);
  d.showModal();
  let index = 0,
    q,
    pos,
    node,
    selected,
    flipped = !!doc.flipped,
    history,
    trial,
    step,
    mode,
    hint,
    done,
    wrong,
    feedback = "",
    pending = false,
    engine = "",
    revealed = false,
    timer;
  const find = (s) => d.querySelector(s);
  const modes = [
    ["multi", "多答案"],
    ["strict", "严格主线"],
    ["goal", "目标"],
    ["hybrid", "混合"],
    ["engine", "引擎"],
    ["teacher", "教师判断"],
    ["show", "自由展示"],
  ];
  const profileKey = () =>
    "jyEngine110:" + (q.goal || row.category || "general");
  function start(resetMode = true) {
    clearTimeout(timer);
    q = doc.questions[index];
    pos = position(row.fen);
    node = q.root;
    history = [];
    step = hint = 0;
    trial = selected = undefined;
    done = wrong = revealed = false;
    feedback = engine = "";
    const profile =
      JSON.parse(localStorage.getItem(profileKey()) || "null") || settings();
    if (resetMode) mode = row.drill?"strict":gradingMode(row, q);
    d.innerHTML =
      '<div class="bar081 heading"><strong>' +
      t("棋盘答题", "Solve") +
      " · #" +
      row.id +
      "</strong>" +
      doc.questions
        .map((_, i) =>
          button("q:" + i, "Q" + (i + 1), i === index ? "chosen" : ""),
        )
        .join("") +
      '<div class="grow"></div>' +
      button("flip", t("翻转", "Flip")) +
      button("reset", t("重做", "Reset")) +
      button("close", "✕") +
      '</div><div class="columns081"><section><div id="solveBoard"></div><div class="bar081"><strong id="who"></strong><div class="grow"></div>' +
      menu("promote082", [
        ["q", "♕", "♕"],
        ["r", "♖", "♖"],
        ["b", "♗", "♗"],
        ["n", "♘", "♘"],
      ]) +
      '</div></section><section><h3 id="prompt082"></h3><div class="bar081">' +
      menu("mode082", modes, mode) +
      menu("scope082", [
        ["line", "完整路线", "Full line"],
        ["first", "仅首着", "First move"],
      ]) +
      menu("submit082", [
        ["now", "立即判定", "Instant"],
        ["try", "试走后提交", "Confirm"],
      ]) +
      menu("reply082", [
        ["manual", "手动应招", "Manual"],
        ["auto", "立即应招", "Auto"],
        ["delay", "延迟 0.5 秒", "Delay"],
        ["both", "自行走双方", "Both sides"],
        ["random", "随机防守", "Random"],
        ["strong", "引擎首选防守", "Engine defense"],
        ["key", "重点路线", "Key line"],
      ]) +
      "</div>" +
      '<div class="bar081"><input id="san082" placeholder="SAN / UCI">' +
      button("play", t("走棋", "Play"), "primary") +
      '</div><div id="result082" class="notice"></div><div class="bar081" id="ops082"></div><div id="route082"></div><div class="bar081">' +
      button("hint", t("逐级提示", "Hint")) +
      button("reveal", t("答案与解析", "Solution")) +
      (editAnswer&&!row.part&&!row.drill ? button("editAnswer", t("编辑答案", "Edit answer")) : "") +
      button("undo", t("退一步", "Undo")) +
      '</div><div id="hints082"></div><details><summary>' +
      t("教师复核 · Stockfish 19", "Teacher review · Stockfish 19") +
      '</summary><div class="bar081">' +
      menu(
        "depth082",
        [8, 12, 16, 20].map((n) => [n, "深度 " + n, "Depth " + n]),
        profile.depth || 12,
      ) +
      menu(
        "tol082",
        [...new Set([0, 0.1, 0.3, 0.5, 1, profile.tolerance ?? 0])]
          .sort((a, b) => a - b)
          .map((n) => [n, "容差 " + n, "Tolerance " + n]),
        profile.tolerance ?? 0,
      ) +
      button("profile", t("记住此类精度", "Remember for type")) +
      button("verify", t("分析", "Analyze")) +
      button("compare", t("复核试走", "Review attempt")) +
      '</div><div class="bar081">' +
      button("typeMode", t("设为此类默认", "Default for type")) +
      (basketIds.length
        ? button("basketMode", t("套用题篮", "Apply to basket"))
        : "") +
      button("clearMode", t("清除此类与本题设置", "Reset type and puzzle")) +
      '</div><input id="reason110" maxlength="160" placeholder="' +
      t("复核理由（仅本机）", "Reason (local only)") +
      '">' +
      '<div class="bar081">' +
      button("history110", t("复核记录", "Review log")) +
      '<pre id="review110" style="white-space:pre-wrap"></pre>' +
      '</div><div id="engine082"></div><div id="accept082"></div></details></section></div>';
    find("#prompt082").textContent =
      (isEnglish() ? q.en : q.zh) ||
      q.zh ||
      q.en ||
      (row.body || row.category === "lichess"
        ? t("找出最佳着法", "Find the best move")
        : t("一步杀", "Mate in one"));
    find("#mode082").onchange = (e) => {
      mode = e.target.value;
      start(false);
    };
    find("#san082").onkeydown = (e) => {
      if (e.key === "Enter") find("[data-do=play]").click();
    };
    paint();
  }
  function alternates() {
    return node?.children.filter((c) => c.correct !== false) || [];
  }
  // Use the live position, never the solution tree, for move indicators.
  function highlight(from = selected) {
    const targets = new Set(
      from != null && !trial && !done && prefs.hints
        ? destinations(pos, from)
        : [],
    );
    for (const square of d.querySelectorAll("#solveBoard [data-index]")) {
      const i = +square.dataset.index;
      square.classList.toggle("sel", i === from);
      square.classList.toggle("target", targets.has(i));
      square.classList.toggle(
        "ep",
        targets.has(i) &&
          i === pos.epSquare &&
          pos.board.get(from)?.role === "pawn",
      );
    }
  }
  function drawPosition(p, last) {
    const board = find("#solveBoard");
    board.innerHTML = playBoard(makeFen(p.toSetup()), flipped);
    const check = p.isCheck() ? p.board.kingOf(p.turn) : null;
    const from = last && parseSquare(last.uci.slice(0, 2));
    const to =
      last &&
      (last.san?.startsWith("O-O")
        ? from + (last.san.startsWith("O-O-O") ? -2 : 2)
        : parseSquare(last.uci.slice(2, 4)));
    board.querySelectorAll("[data-index]").forEach((sq, j) => {
      const i = +sq.dataset.index;
      sq.classList.add("sq");
      sq.classList.toggle("dark", sq.classList.contains("dk"));
      if (
        wrong &&
        trial?.entry?.mark &&
        String(trial.entry.mark)
          .toLowerCase()
          .split(/[ ,，]+/)
          .includes(sq.dataset.square)
      )
        sq.style.boxShadow = "inset 0 0 0 4px #fa973a";
      if (i === check) sq.classList.add("check");
      if (i === from || i === to) sq.classList.add("last");
      if (!trial && !done && p.board.get(i)?.color === p.turn)
        sq.classList.add("can");
      if (prefs.coords) {
        for (const [kind, value] of [
          ["rank", j % 8 === 0 && sq.dataset.square[1]],
          ["file", j >= 56 && sq.dataset.square[0]],
        ]) {
          if (!value) continue;
          const span = document.createElement("span");
          span.className = kind;
          span.textContent = value;
          sq.append(span);
        }
      }
    });
    highlight();
  }
  function paint() {
    const p = trial?.next || pos;
    drawPosition(p, trial || history.at(-1));
    find("#who").textContent =
      p.turn === "white"
        ? t("白方走", "White to move")
        : t("黑方走", "Black to move");
    const ops = find("#ops082");
    ops.innerHTML = "";
    if (trial) {
      if (!trial.graded)
        ops.innerHTML = button("submit", t("提交", "Submit"), "primary");
      else if (
        trial.ok === null ||
        (trial.ok === false && !trial.entry?.children.length)
      )
        ops.innerHTML =
          button("yes", t("教师判对", "Accept")) +
          button("no", t("判错", "Reject"));
      else if (trial.entry?.children.length)
        ops.innerHTML = button("refute", t("演示反驳", "Refutation"));
      if (trial.graded && trial.ok === false && trial.entry?.children.length)
        ops.innerHTML +=
          button("yes", t("教师判对", "Accept")) +
          button("no", t("判错", "Reject"));
      ops.innerHTML += button("retry", t("重试", "Retry"));
    } else if (history.length % 2 && !done && mode !== "show") {
      ops.innerHTML =
        find("#reply082").value === "both"
          ? t("自行走双方", "Play both sides")
          : alternates()
              .map((c, i) => button("reply:" + i, esc(c.san)))
              .join("") ||
            t("请在棋盘上走防守着", "Play a defense on the board");
    }
    find("#result082").textContent = feedback;
    find("#result082").classList.toggle("bad", wrong);
    find("#route082").textContent = [...history.map((h) => h.san), trial?.san]
      .filter(Boolean)
      .join("   ");
    find("#engine082").textContent = engine;
    find("#accept082").innerHTML =
      trial && doc.id && !row.drill && !row.part
        ? button("add", t("收录为正确变化", "Add as solution")) +
          button("error", t("收录为错解", "Add as error"))
        : "";
    const c = alternates()[0];
    const hints = [
      (wrong && trial?.entry?.hint) ||
        node?.hint ||
        q.hint ||
        t("寻找强制着法", "Look for forcing moves"),
      doc.tags || t("留意对方的防守", "Consider defenses"),
      q.goal || t("比较候选着", "Compare candidates"),
      c?.uci.slice(0, 2),
      c?.uci.slice(2, 4),
      c?.uci,
      c?.san,
      mainLine(node || { children: [] }),
    ];
    find("#hints082").textContent = revealed
      ? [
          mainLine(q.root),
          q.notes,
          ...q.root.children.map((m) =>
            [m.san, m.correct === false ? "✗" : "✓", m.note, mainLine(m)]
              .filter(Boolean)
              .join(" "),
          ),
        ].join("\n")
      : hint
        ? hint + "/8 · " + (hints[hint - 1] || "—")
        : "";
  }
  function advance(move, defense = false) {
    history.push({ pos, node, san: move.san, uci: move.uci });
    pos = move.next;
    node = move.entry;
    trial = selected = undefined;
    engine = "";
    wrong = false;
    hint = 0;
    if (!defense) step++;
    const mateMode =
      (mode === "goal" || (mode === "hybrid" && !node)) &&
      (q.goal || "mate") === "mate";
    done =
      mode !== "show" &&
      (pos.isEnd() ||
        (!defense && find("#scope082")?.value === "first") ||
        (!alternates().length && (!mateMode || pos.isCheckmate())));
    feedback =
      mode === "show"
        ? ""
        : done
          ? t("完成", "Complete") +
            (pos.isCheckmate() && step < (q.limit || 1)
              ? t(" · 更短解", " · Shorter mate")
              : "")
          : defense
            ? t("请继续", "Continue")
            : t("正确", "Correct");
    if (node?.note) feedback += " · " + node.note;
    paint();
    const kind = find("#reply082").value;
    if (
      !defense &&
      !done &&
      mode !== "show" &&
      kind === "strong" &&
      alternates().length
    ) {
      const initial = pos,
        at = history.length;
      const valid = () =>
        d.open &&
        pos === initial &&
        history.length === at &&
        !trial &&
        find("#reply082").value === "strong";
      feedback = t("引擎正在选择防守…", "Choosing a defense…");
      paint();
      analyze(initial, +find("#depth082").value)
        .then((rows) => {
          if (!valid()) return;
          const top = normalizeRows(initial, rows)[0];
          const i =
            top?.rank === 1
              ? alternates().findIndex(
                  (m) => decode(initial, m.uci).uci === top.pv[0],
                )
              : -1;
          if (i >= 0) return reply(i);
          feedback = t(
            "引擎首选不在预设路线内，请手动选择防守。",
            "Top defense unavailable in this tree. Choose manually.",
          );
          paint();
        })
        .catch(() => {
          if (valid()) {
            feedback = t(
              "引擎不可用，请手动选择防守。",
              "Engine unavailable. Choose manually.",
            );
            paint();
          }
        });
      return;
    }
    if (
      !defense &&
      !done &&
      mode !== "show" &&
      alternates().length &&
      ["auto", "delay", "random", "key"].includes(kind)
    ) {
      clearTimeout(timer);
      timer = setTimeout(
        () => {
          if (!trial && history.length % 2)
            reply(
              kind === "random"
                ? Math.floor(Math.random() * alternates().length)
                : kind === "key"
                  ? Math.max(
                      0,
                      alternates().findIndex((m) => m.key),
                    )
                  : 0,
            );
        },
        kind === "auto" ? 0 : 500,
      );
    }
  }
  function reply(n) {
    const c = alternates()[n];
    if (c) advance(grade(pos, node, c.uci, { mode: "multi" }), true);
  }
  function summary(result, tolerance) {
    return result.depth
      ? [
          "Stockfish 19",
          "d" + result.depth,
          result.best,
          result.evidence,
          "±" + tolerance,
          result.ok === null ? "?" : result.ok ? "✓" : "✗",
        ].join(" · ")
      : t("深度不足，待复核", "Inconclusive");
  }
  const logKey = "jyDecisions110";
  function decisions() {
    return JSON.parse(localStorage.getItem(logKey) || "[]");
  }
  function log(verdict) {
    const record = {
      id: row.id,
      source: row.fen,
      question: index + 1,
      fen: makeFen(pos.toSetup()),
      move: trial.uci,
      reason: find("#reason110").value.trim(),
      evidence: trial.evidence || "",
      verdict,
      time: new Date().toLocaleString(),
    };
    localStorage.setItem(
      logKey,
      JSON.stringify([record, ...decisions()].slice(0, 300)),
    );
    find("#reason110").value = "";
  }
  async function submit() {
    const m = trial;
    if (mode === "engine") {
      feedback = t("分析中…", "Analyzing…");
      paint();
      const depth = +find("#depth082").value,
        tolerance = +find("#tol082").value;
      const rows = await analyze(pos, depth);
      if (!d.open || m !== trial) return;
      const result = await compare(pos, m.uci, rows, tolerance, (restrict) =>
        desk.puzzleAnalysis({
          position: makeFen(pos.toSetup()),
          depth,
          ms: settings().ms,
          restrict,
        }),
      );
      if (!d.open || m !== trial) return;
      m.ok = result.ok;
      m.evidence = summary(result, tolerance);
      engine = m.evidence;
    }
    m.graded = true;
    if (m.ok === true) return advance(m);
    wrong = m.ok === false;
    feedback = wrong
      ? t("未通过，可重试", "Not accepted. Try again.")
      : t("待教师判断", "Teacher decision required");
    if (wrong && m.entry?.hint) feedback += " · " + m.entry.hint;
    if (m.entry?.note) feedback += " · " + m.entry.note;
    paint();
  }
  async function play(input) {
    if (!input || done || trial) return;
    clearTimeout(timer);
    const defense = history.length % 2 === 1;
    const m = grade(
      pos,
      node,
      input,
      { ...q, initial: history[0]?.pos || pos, mode: defense ? "multi" : mode },
      step + 1,
    );
    if (mode === "show") return advance(m, defense);
    if (defense) {
      if (mode !== "goal" && alternates().length && !m.ok)
        throw Error(t("请选择已录入的防守", "Choose a recorded defense"));
      return advance(m, true);
    }
    find("#reason110").value = "";
    trial = m;
    if (find("#submit082").value === "try") {
      feedback = t("试走 · 请提交", "Trial · Submit when ready");
      paint();
    } else await submit();
  }
  boardDrag(
    d,
    (i) => !pending && !trial && !done && pos.board.get(i)?.color === pos.turn,
    highlight,
    (from, sq) => {
      selected = undefined;
      if (!sq || !destinations(pos, from).includes(+sq.dataset.index)) {
        highlight();
        return;
      }
      selected = from;
      sq.click();
    },
  );
  d.onclick = async (e) => {
    if (pending) return;
    pending = true;
    try {
      const sq = e.target.closest("[data-index]");
      if (sq && !trial && !done) {
        const from = selected,
          to = +sq.dataset.index;
        if (pos.board.get(to)?.color === pos.turn) {
          selected = from === to ? undefined : to;
          highlight();
          return;
        }
        selected = undefined;
        highlight();
        if (from == null || !destinations(pos, from).includes(to)) return;
        await play(
          makeSquare(from) +
            makeSquare(to) +
            (pos.board.get(from)?.role === "pawn" && (to < 8 || to >= 56)
              ? find("#promote082").value
              : ""),
        );
        return;
      }
      const [act, arg] = (
        e.target.closest("[data-do]")?.dataset.do || ""
      ).split(":");
      switch (act) {
        case "editAnswer":
          clearTimeout(timer);
          return editAnswer(row, () => d.close());
        case "close":
          return d.close();
        case "reset":
          return start(false);
        case "q":
          index = +arg;
          return start();
        case "flip":
          flipped = !flipped;
          break;
        case "hint":
          hint = Math.min(8, hint + 1);
          revealed = false;
          break;
        case "reveal":
          revealed = !revealed;
          hint = 0;
          break;
        case "play":
          await play(find("#san082").value);
          find("#san082").value = "";
          return;
        case "reply":
          return reply(+arg);
        case "submit":
          return await submit();
        case "profile":
          localStorage.setItem(
            profileKey(),
            JSON.stringify({
              depth: +find("#depth082").value,
              tolerance: +find("#tol082").value,
            }),
          );
          feedback = t(
            "已保存此类题的深度和容差",
            "Depth and tolerance saved for this type",
          );
          break;
        case "history110":
          find("#review110").textContent =
            decisions()
              .filter((x) => x.id === row.id && x.source === row.fen)
              .map((x) =>
                [
                  x.time,
                  "Q" + x.question,
                  x.move,
                  x.verdict,
                  x.reason,
                  x.evidence,
                  x.fen,
                ]
                  .filter(Boolean)
                  .join(" · "),
              )
              .join("\n") || "—";
          return;
        case "compare": {
          if (!trial) {
            feedback = t("请先试走一步", "Try a move first");
            break;
          }
          const m = trial,
            depth = +find("#depth082").value,
            tol = +find("#tol082").value;
          const rows = await analyze(pos, depth);
          const result = await compare(pos, m.uci, rows, tol, (restrict) =>
            desk.puzzleAnalysis({
              position: makeFen(pos.toSetup()),
              depth,
              ms: settings().ms,
              restrict,
            }),
          );
          if (!d.open || trial !== m) return;
          engine = m.evidence = summary(result, tol);
          m.graded = true;
          m.ok = null;
          feedback = t(
            "复核完成，请教师裁定",
            "Review complete. Teacher decision required.",
          );
          break;
        }
        case "typeMode":
        case "clearMode":
        case "basketMode": {
          const key = "type:" + (q.goal || row.category || "general");
          if (
            act === "basketMode" &&
            !confirm(
              t(
                "将当前判题模式应用到题篮全部习题？",
                "Apply this mode to the entire basket?",
              ),
            )
          )
            return;
          setGrading(
            act === "basketMode"
              ? basketIds.map((id) => "id:" + id)
              : act === "clearMode"
                ? [key, "id:" + row.id]
                : [key],
            act === "clearMode" ? null : mode,
          );
          feedback = t("已保存，下次打开生效", "Saved for next session");
          break;
        }
        case "yes":
          log("✓");
          return advance(trial);
        case "no":
          log("✗");
          trial.ok = false;
          trial.graded = true;
          wrong = true;
          feedback = t("未通过", "Incorrect");
          break;
        case "refute": {
          const p = trial.next.clone(),
            m = trial.entry.children[0];
          p.play(decode(p, m.uci).move);
          drawPosition(p, m);
          find("#result082").textContent = "↳ " + m.san + " " + (m.note || "");
          return;
        }
        case "undo":
        case "retry": {
          if (act === "retry" && wrong && trial?.entry?.retry === "start")
            return start(false);
          const tip =
            act === "retry" && wrong && trial?.entry?.retry === "hint"
              ? trial.entry.hint || q.hint
              : "";
          clearTimeout(timer);
          if (!trial && history.length) {
            const h = history.pop();
            pos = h.pos;
            node = h.node;
            step = Math.ceil(history.length / 2);
          }
          trial = selected = undefined;
          engine = "";
          feedback = tip || "";
          wrong = done = revealed = false;
          hint = 0;
          break;
        }
        case "verify": {
          const rows = await analyze(pos, +find("#depth082").value);
          engine = rows
            .map((r) => {
              const p = pos.clone();
              return r.pv
                .slice(0, 6)
                .map((u) => {
                  const m = decode(p, u);
                  p.play(m.move);
                  return m.san;
                })
                .join(" ");
            })
            .join("\n");
          break;
        }
        case "add":
        case "error": {
          const copy = structuredClone(doc),
            root = copy.questions[index].root;
          const route = insertLine(
            doc.fen,
            root,
            [],
            [...history.map((h) => h.uci), trial.uci].join(" "),
          );
          const target = route.reduce((n, i) => n.children[i], root);
          target.correct = act === "add";
          await desk.tactics({ op: "save", item: copy });
          log(act === "add" ? "✓ +" : "✗ +");
          updated();
          d.close();
          return;
        }
        default:
          return;
      }
      paint();
    } catch (err) {
      if (trial && !trial.graded && mode === "engine") {
        trial.ok = null;
        trial.graded = true;
      }
      feedback = err.message;
      wrong = true;
      paint();
    } finally {
      pending = false;
    }
  };
  d.onclose = () => {
    clearTimeout(timer);
    d.remove();
  };
  start();
}
