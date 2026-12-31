import {defenseDrills,expandQuestions} from "./practice-core.mjs";
import {
  forms,
  formFor,
  validateLine,
  arrowSquares,
} from "./practice-forms.mjs";
import { capture, mark } from "./lecture-ink.mjs";
import { t, esc, playBoard, button as btn } from "./puzzle-editor.mjs";
import { isEnglish } from "./language.mjs";
import { lecture } from "./lecture.mjs";
import { solve } from "./solve.mjs";
import { boardDrag } from "./gestures.mjs";
import { destinations } from "./game.mjs";
import { mainLine } from "./puzzle-core.mjs";

import {
  start,
  here,
  fenOf,
  moveText,
  best,
  advance,
} from "./lecture-core.mjs";
import {
  modes,
  rules,
  levels,
  record,
  remaining,
  makeRound,
} from "./practice-core.mjs";
import { tags, groups } from "./topics.cjs";
import { basket } from "./curate.mjs";

const channels = {
  move: ["走棋", "Move"],
  take: ["吃子", "Capture"],
  check: ["将军", "Check"],
  yes: ["正确", "Correct"],
  no: ["失误", "Miss"],
  tick: ["倒计时", "Countdown"],
  end: ["结束", "End"],
  streak: ["连对", "Streak"],
};
const storage = "jyPractice093";
const name = (k) => t(modes[k][0], modes[k][1]);
const select = (key, items, value) =>
  `<select id="${key}">${items.map(([k, label]) => `<option value="${k}" ${k == value ? "selected" : ""}>${esc(label)}</option>`).join("")}</select>`;
const check = (key, label, on) =>
  `<label><input type="checkbox" id="${key}" ${on ? "checked" : ""}> ${label}</label>`;
const clock = (n) => Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");

export function practice(page, selected, ws, query, refresh) {
  const d = document.createElement("dialog");
  d.id = "practice";
  d.className = "studio";
  document.body.append(d);
  d.showModal();
  const find = (s) => d.querySelector(s),
    get = (k) => find("#" + k)?.value,
    on = (k) => find("#" + k)?.checked;
  const prefs = {
    hidden: [],
    log: true,
    sound: false,
    animate: true,
    volume: 40,
    presets: {},
    ...JSON.parse(localStorage.getItem(storage) || "{}"),
  };
  let form;
  let mode = "free",
    round,
    b,
    chosen,
    waiting,
    answered,
    status = "",
    task,
    ticker,
    generation = 0,
    audio,
    lastSecond,
    manualMove,
    assisted = false;
  const persist = () => localStorage.setItem(storage, JSON.stringify(prefs));
  const header = (title) =>
    `<div class="head8">${btn("exit", t("← 退出训练", "← Exit training"))}<strong>${title}</strong><span id="progress8"></span></div>`;
  function reset() {
    clearTimeout(task);
    clearInterval(ticker);
    generation++;
    form = null;
    round = b = chosen = manualMove = null;
    waiting = answered = assisted = false;
    status = "";
    lastSecond = null;
  }
  function leave() {
    reset();
    d.close();
  }
  d.onclose = () => {
    reset();
    audio?.close();
    d.remove();
  };
  d.onkeydown = (e) => e.stopPropagation();
  d.oncancel = (e) => {
    e.preventDefault();
    if (round && !find(".summary8")) summary();
    else leave();
  };
  function menu() {
    reset();
    const ids = Object.keys(modes);
    if (prefs.hidden.includes(mode))
      mode = ids.find((k) => !prefs.hidden.includes(k)) || "free";
    d.innerHTML =
      header(t("战术训练", "Tactics training")) +
      `<div class="menu8"><section><h2>${t("选择模式", "Choose a mode")}</h2><div class="modes8">${ids
        .filter((k) => !prefs.hidden.includes(k))
        .map(
          (k) =>
            `<button data-do="mode:${k}" class="${mode === k ? "chosen" : ""}"><b>${name(k)}</b><small>${t(modes[k][2], modes[k][3])}</small></button>`,
        )
        .join("")}</div>
 <details><summary>${t("显示哪些模式", "Visible modes")}</summary><div class="checks8">${ids.map((k) => check("show8" + k, name(k), !prefs.hidden.includes(k))).join("")}</div>${btn("restore", t("全部显示", "Show all"))}</details></section>
 <section class="config8"></section></div>`;
    setup();
  }
  function setup() {
    const teaching = ["talk", "quiz"].includes(mode),
      rush = mode === "rush",
      custom = mode === "custom",
      timed = rush || custom || mode === "timed";
    const o = {
      source: ["theme", "level", "rush"].includes(mode) ? "all" : "page",
      limit: rush ? 100 : 12,
      seconds: 180,
      errors: rush ? 3 : 0,
      increasing: rush,
      auto: false,
      ...prefs.presets[mode],
    };
    const items = [
      ["page", t("当前页 · 原序", "Current page")],
      ["basket", t("当前题篮", "Basket") + " · " + basket(ws).ids.length],
      ["filter", t("当前筛选 · 随机", "Filtered · Random")],
      ["all", t("全部题库 · 随机", "All · Random")],
      ["stars", t("我的收藏", "Favorites")],
    ];
    find(".config8").innerHTML =
      `<h2>${name(mode)}</h2><div class="form8"><label>${t("题目来源", "Source")}${select("source8", items, o.source)}</label>
 ${
   custom
     ? `<label>${t("答题方式", "Answer format")}${select(
         "form8",
         forms.map(([k, z, en]) => [k, t(z, en)]),
         o.form,
       )}</label>`
     : ""
 }
 <label>${t("最多题数", "Puzzle limit")}<input type="number" id="limit8" min="1" max="200" value="${o.limit}"></label>
 ${mode === "theme" || custom ? `<label>${t("主题", "Theme")}${select("theme8", [...(custom ? [["", t("不限", "Any")]] : []), ...Object.entries(tags).map(([k, v]) => [k, t(...v)])], o.theme ?? (custom ? "" : "mateIn1"))}</label>` : ""}
 ${["level", "rush", "custom"].includes(mode) ? `<label>${t("难度", "Difficulty")}${select("level8", [...(mode === "level" ? [] : [["any", t("不限", "Any")]]), ["easy", t("基础", "Basic")], ["medium", t("进阶", "Intermediate")], ["hard", t("挑战", "Advanced")]], o.level)}</label>` : ""}
 ${timed ? `<label>${t("时长（秒）", "Duration (sec)")}<input type="number" id="seconds8" value="${o.seconds}" min="1" max="7200"></label>` : ""}
 ${rush || custom ? `<label>${t("限错题数 · 0 不限", "Mistakes · 0 unlimited")}<input type="number" id="errors8" min="0" max="200" value="${o.errors}"></label>` : ""}</div>
 ${timed ? `<div class="row7">${[1, 3, 5, 10].map((n) => btn("time:" + n, n + t(" 分钟", " min"))).join("")}</div>` : ""}
 ${
   teaching
     ? `<p>${t("普通课堂不计时，由教师控制下一步与揭答。", "Untimed. The teacher controls moves and solutions.")}</p>`
     : `<div class="checks8">
 ${custom ? check("clock8", t("启用计时", "Timed"), o.clock) : ""}
 ${rush || custom ? check("inc8", t("由易到难", "Increasing difficulty"), o.increasing) : ""}
 ${!rush && !["timed", "streak"].includes(mode) ? check("auto8", t("自动切题", "Auto advance"), o.auto) : ""}
 ${check("allParts200",t("逐问训练（最多200问）","All questions (max 200)"),o.parts)}
 ${check("defense200",t("主攻路线逐个练防守（走棋题）","Drill recorded defenses (moves)"),o.defenses)}
 ${check("first8", t("仅判首着", "First move only"), o.first)}
 ${check("manual8", t("手动应招", "Manual replies"), o.manual)}
 ${check("log8", t("保留本轮回顾", "Round review"), prefs.log)}
 ${check("motion8", t("反馈动画", "Animation"), prefs.animate)}
 ${check("sound8", t("提示音", "Sounds"), prefs.sound)}<input type="range" min="0" max="100" id="volume8" value="${prefs.volume}" aria-label="${t("音量", "Volume")}"></div>
 <details><summary>${t("分项音量", "Sound levels")}</summary><div class="form8">${Object.entries(
   channels,
 )
   .map(
     ([k, v]) =>
       `<label>${t(...v)}<input type="range" min="0" max="100" id="audio8${k}" value="${prefs.mix?.[k] ?? 80}"></label>`,
   )
   .join("")}</div></details>
 <p>${t("匿名练习，退出后清空本轮结果。所选规则保留在本机。", "Anonymous session. Results clear on exit. Rules stay on this device.")}</p>`
 }
 <p class="warning8"></p>${btn("start", t("开始", "Start") + " · " + name(mode), "primary")}`;
  }
  function sound(kind) {
    if (!round?.config.sound || !round.config.volume) return;
    try {
      audio ??= new AudioContext();
      const osc = audio.createOscillator(),
        gain = audio.createGain(),
        at = audio.currentTime;
      osc.frequency.value = {
        yes: 760,
        no: 175,
        end: 420,
        tick: 950,
        move: 365,
        take: 265,
        check: 550,
        streak: 1050,
      }[kind];
      const level = prefs.mix?.[kind] ?? 80;
      if (!level) return;
      gain.gain.setValueAtTime(round.config.volume * level * 0.00001, at);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.14);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start();
      osc.stop(at + 0.15);
    } catch {}
  }
  async function begin() {
    const token = ++generation,
      entry = mode;
    const section = find(".config8");
    if (
      ![...section.querySelectorAll("input[type=number]")].every((x) => {
        x.required = true;
        return x.reportValidity();
      })
    )
      return;
    const o = {
      source: get("source8"),
      form: get("form8"),
      limit: +get("limit8"),
      theme: get("theme8"),
      level: get("level8"),
      seconds: +get("seconds8") || 180,
      errors: +get("errors8") || 0,
      increasing: on("inc8"),
      auto: on("auto8"),
      clock: on("clock8"),
      manual: on("manual8"),
      first: on("first8"),parts:on("allParts200"),defenses:on("defense200"),
    };
    if (find("#log8"))
      Object.assign(prefs, {
        log: on("log8"),
        sound: on("sound8"),
        animate: on("motion8"),
        volume: +get("volume8"),
        mix: Object.fromEntries(
          Object.keys(channels).map((k) => [k, +get("audio8" + k)]),
        ),
      });
    prefs.presets[mode] = o;
    persist();
    const cfg = rules(mode, { ...prefs, ...o });
    const q =
      o.source === "filter"
        ? { ...query, ids: basket(ws).ids }
        : { category: o.source === "stars" ? "stars" : "all" };
    const ids =
      o.source === "page"
        ? page.map((r) => r.id)
        : o.source === "basket"
          ? basket(ws).ids
          : null;
    if (ids) Object.assign(q, { category: "basket", ids });
    q.filter = { ...q.filter, ...levels[o.level] };
    if (o.theme) {
      const group = groups.find((g) => g.includes(o.theme));
      q.filter.themes = [
        ...(q.filter.themes || []).filter((k) => !group.includes(k)),
        o.theme,
      ];
    }
    find("[data-do=start]").disabled = true;
    const picked = [];
    if (ids) {
      for (let j = 0; j < ids.length && picked.length < cfg.limit; j += 500)
        picked.push(
          ...(await desk.tactics({
            ...q,
            ids: ids.slice(j, j + 500),
            draw: 500,
          })),
        );
    } else picked.push(...(await desk.tactics({ ...q, draw: cfg.limit })));
    if (token !== generation) return;
    const selectedIds = ids
      ? ids.filter((k) => picked.includes(k)).slice(0, cfg.limit)
      : picked;
    const rows = [];
    for (let j = 0; j * 24 < selectedIds.length; j++)
      rows.push(
        ...(
          await desk.tactics({ category: "basket", ids: selectedIds, page: j })
        ).rows,
      );
    if (token !== generation || !d.open || entry !== mode) return;
    if (!rows.length) {
      find("[data-do=start]").disabled = false;
      find(".warning8").textContent = t(
        "没有匹配的题目，请更换来源或条件。",
        "No matches. Change source or filters.",
      );
      return;
    }
    if (["talk", "quiz"].includes(mode)) {
      leave();
      lecture(rows, selected, basket(ws).ids, query, entry);
      return;
    }
    const exercises=o.parts?expandQuestions(rows):rows;
    if(exercises.length>200)throw Error(t("超过200问，请减少题量","Over 200 questions. Select fewer puzzles."));
    if(o.defenses&&cfg.form==="move"){
      cfg.first=false;return run(defenseDrills(exercises),cfg)
    }
    run(exercises,cfg);
  }
  function run(rows, cfg) {
    reset();
    round = makeRound(rows, cfg, performance.now());
    next();
    if (cfg.seconds) ticker = setInterval(tick, 150);
  }
  function tick() {
    if (!round) return;
    const left = remaining(round, performance.now());
    if (left === 0 && !round.end) {
      round.end = "timeout";
      summary();
      return;
    }
    if (!round.end && left !== null && left <= 5 && lastSecond !== left)
      sound("tick");
    lastSecond = left;
    const progress = find("#progress8");
    if (progress)
      progress.textContent = [
        Math.min(round.index + Number(!answered), round.queue.length) +
          " / " +
          round.queue.length,
        t("连对 ", "Streak ") + round.streak,
        t("失误 ", "Misses ") +
          round.missed +
          (round.config.errors ? "/" + round.config.errors : ""),
        left === null ? "" : clock(left),
      ].join("　");
  }
  function next() {
    clearTimeout(task);
    if (round.end) return summary();
    const r = round.queue[round.index];
    b = start(r, "quiz", "side");
    if(r.drill)b.q.mode="strict";
    form = round.config.form === "move" ? null : formFor(b, round.config.form);
    chosen = manualMove = null;
    waiting = answered = assisted = false;
    status = "";
    d.innerHTML =
      header(name(mode)) +
      `<div class="board8"><section><div class="surface7"><div class="position8"></div><svg class="ink" viewBox="0 0 800 800"></svg></div></section><section class="panel8"><div class="row7"><b>#${r.id}${r.part?" · Q"+r.part:""}</b>${btn("flip", t("翻转", "Flip"))}${btn("stop", t("结束本轮", "End round"))}</div>
 <h2>${esc((isEnglish() ? b.q.en : b.q.zh) || b.q.zh || b.q.en || t("找出最佳着法", "Find the best move"))}</h2><p id="turn8"></p><div id="feedback8" aria-live="polite"></div>
 <div class="formAnswer8">${form?.html || ""}</div><div class="row7" ${form ? "hidden" : ""}>${select(
   "promo8",
   [
     ["q", "♕"],
     ["r", "♖"],
     ["b", "♗"],
     ["n", "♘"],
   ],
 )}<input id="san8" placeholder="SAN / UCI" size="9">${btn("submit", t("提交", "Play"))}</div>
 <div class="row7">${btn("hint", t("提示", "Hint"))}${btn("skip", t("跳过", "Skip"))}</div><div id="ops8"></div></section></div>`;
    find("#san8").onkeydown = (e) => {
      if (e.key === "Enter") find("[data-do=submit]").click();
    };
    const surface = find(".surface7");
    if (form) {
      status = t(...forms.find((x) => x[0] === form.kind).slice(1));
      if (["pen", "arrow"].includes(form.kind))
        capture(
          surface,
          b,
          form.kind,
          { color: "#c92436", opacity: 0.9 },
          () => {},
        );
    }
    boardDrag(
      surface,
      (k) =>
        !form &&
        !locked() &&
        here(b).pos.board.get(k)?.color === here(b).pos.turn,
      highlight,
      (from, sq) => {
        chosen = null;
        if (sq) move(from, +sq.dataset.index);
        else highlight();
      },
      "[data-index]",
    );
    paint();
    tick();
  }
  const locked = () =>
    answered || waiting || !!manualMove || !round || !!round.end;
  function highlight(from = chosen) {
    const legal = from == null ? [] : destinations(here(b).pos, from);
    for (const sq of d.querySelectorAll("[data-index]")) {
      sq.classList.toggle("picked7", from === +sq.dataset.index);
      sq.classList.toggle("legal7", legal.includes(+sq.dataset.index));
    }
  }
  function paint() {
    const s = here(b);
    find(".position8").innerHTML = playBoard(fenOf(b), b.flip);
    find(".ink").innerHTML = b.ink.map((m) => mark(m, b.flip)).join("");
    find(".formAnswer8").hidden = !!manualMove || answered;
    find("#turn8").textContent =
      s.pos.turn === "white"
        ? t("白方先走", "White to move")
        : t("黑方先走", "Black to move");
    const feedback = find("#feedback8");
    feedback.textContent =
      status ||
      t("拖动棋子，或点击起点和终点", "Drag a piece or click two squares");

    feedback.className = answered
      ? (round.last ? "yes8" : "no8") + (round.config.animate ? " pop8" : "")
      : "";
    find("#ops8").innerHTML = answered
      ? btn(
          "next",
          round.end ? t("本轮回顾", "Review") : t("下一题", "Next"),
          "primary",
        ) + (round.config.auto ? "" : "<p>" + esc(mainLine(b.q.root)) + "</p>")
      : manualMove
        ? btn("accept", t("判对", "Accept")) +
          btn("reject", t("判错", "Reject"))
        : waiting && round.config.manual
          ? btn("reply", t("对手应招", "Play reply"), "primary")
          : "";
    for (const key of ["hint", "submit", "skip"])
      find("[data-do=" + key + "]").disabled = locked();
    for (const sq of d.querySelectorAll("[data-square]"))
      sq.classList.toggle(
        "last7",
        !!s.uci &&
          [s.uci.slice(0, 2), s.uci.slice(2, 4)].includes(sq.dataset.square),
      );
    highlight();
  }
  function finish(ok, message) {
    if (answered || !round || round.end) return;
    answered = true;
    chosen = manualMove = null;
    waiting = false;
    status = message ?? (ok ? t("正确", "Correct") : t("未通过", "Incorrect"));
    round.last = ok;
    record(
      round,
      ok,
      performance.now(),
      b.steps.slice(1).map((s) => s.san),
    );
    if (round.end === "timeout") return summary();
    sound(!ok ? "no" : round.streak % 3 === 0 ? "streak" : "yes");
    paint();
    tick();
    if (round.config.auto) task = setTimeout(next, 650);
  }
  function reply() {
    const c = best(b);
    if (!waiting || !c) return;
    advance(b, c.uci);
    waiting = false;
    status = t("请继续", "Continue");
    if (!best(b)) return finish(true);
    sound(
      here(b).san.includes("+")
        ? "check"
        : here(b).san.includes("x")
          ? "take"
          : "move",
    );
    paint();
  }
  function submit(input) {
    if (locked() || !input) return;
    tick();
    if (!b) return;
    let m;
    try {
      advance(b, input, true);
      m = here(b);
    } catch {
      status = t("走法不合法，请重试", "Illegal move. Try again.");
      paint();
      return;
    }
    chosen = null;
    if (m.ok === null) {
      manualMove = m;
      status = t("请老师判断", "Teacher decision required");
      return paint();
    }
    if (!m.ok) return finish(false);
    if (round.config.first || !best(b) || here(b).pos.isEnd())
      return finish(true);
    waiting = true;
    status = t("等待应招", "Waiting for reply");
    sound(
      m.san.includes("+") ? "check" : m.san.includes("x") ? "take" : "move",
    );
    paint();
    if (!round.config.manual) task = setTimeout(reply, 500);
  }
  function move(from, to) {
    if (locked()) return;
    if (!destinations(here(b).pos, from).includes(to)) {
      highlight();
      return;
    }
    submit(moveText(here(b).pos, from, to, get("promo8")));
  }

  function summary() {
    clearTimeout(task);
    clearInterval(ticker);
    if (!round) return;
    round.end ??= "stop";
    b = manualMove = chosen = null;
    sound("end");
    const missed = round.history.filter((h) => !h.ok);
    const title = {
      timeout: t("时间到", "Time up"),
      stop: t("本轮结束", "Round ended"),
      complete: t("本轮完成", "Round complete"),
      errors: t("已达限错次数", "Mistake limit reached"),
    }[round.end];
    d.innerHTML =
      header(name(mode)) +
      `<section class="summary8"><h2>${title}</h2><div class="stats8">${[
        [round.correct, t("答对", "Correct")],
        [round.missed, t("失误", "Misses")],
        [round.longest, t("最高连对", "Best streak")],
      ]
        .map(([n, k]) => `<div><strong>${n}</strong>${k}</div>`)
        .join("")}</div>
 <div class="row7">${btn("again", t("再练一轮", "Repeat"), "primary") + btn("menu", t("清除并返回", "Clear and return"))}
 ${missed.length ? btn("retry", t("重练错题", "Retry misses")) + btn("add", t("错题入篮", "Add misses to basket")) : ""}</div>
 <p class="warning8"></p>
 ${round.config.log ? round.history.map(({ row, ok, line }, j) => `<details><summary>${ok ? "✓" : "×"}　#${row.id}${row.part?" · Q"+row.part:""}　${esc(line.join(" ") || t("未记棋步", "No moves"))}</summary><p>${esc(row.answer || mainLine(start(row).q.root))}</p><p>${esc(start(row).q.notes)}</p>${btn("review:" + j, t("查看棋盘与解析", "Review position"))}</details>`).join("") : t("本轮未记录单题结果。", "Individual answers were not recorded.")}</section>`;
  }
  async function action(a, k) {
    switch (a) {
      case "judgeKey":
        manualMove = true;
        status = mainLine(b.q.root) || t("请老师判断", "Teacher review");
        return paint();
      case "clearInk":
        b.ink = [];
        return paint();
      case "judge":
        return finish((k === "yes") === form.yes);
      case "checkForm": {
        if (form.kind === "arrow") {
          if (!b.ink.length) return;
          return finish(form.matches(...arrowSquares(b)));
        }
        if (form.kind === "line") {
          if (!get("line8").trim()) return;
          return finish(validateLine(b, get("line8")));
        }
        const choices = [
          ...d.querySelectorAll("[name=candidate8]:checked"),
        ].map((i) => +i.value);
        if (choices.length) return finish(form.matches(choices));
        return;
      }
      case "exit":
        return leave();
      case "mode":
        mode = k;
        return menu();
      case "restore":
        prefs.hidden = [];
        persist();
        return menu();
      case "time":
        if (find("#clock8")) find("#clock8").checked = true;
        find("#seconds8").value = +k * 60;
        return;
      case "start":
        return begin();
      case "stop":
        return summary();
      case "next":
        if (answered) next();
        return;
      case "flip":
        b.flip = !b.flip;
        return paint();
      case "skip":
        return finish(false, t("已跳过", "Skipped"));
      case "accept":
        return finish(true);
      case "reject":
        return finish(false);
      case "reply":
        return reply();
      case "submit": {
        const text = get("san8").trim();
        find("#san8").value = "";
        return submit(text);
      }
      case "hint": {
        const c = best(b);
        status = assisted
          ? c?.san
          : here(b).node?.hint || b.q.hint || c?.uci.slice(0, 2);
        status =
          t("提示 · ", "Hint · ") +
          (status || t("留意将军和吃子", "Look for checks and captures"));
        assisted = true;
        return paint();
      }
      case "menu":
        return menu();
      case "again":
        return run(round.queue, round.config);
      case "retry":
        return run(
          round.history.filter((h) => !h.ok).map((x) => x.row),
          round.config,
        );
      case "review":
        return solve(round.history[+k].row, refresh);
      case "add": {
        const target = basket(ws),
          copy = structuredClone(ws),
          set = basket(copy);
        const old = target.ids.length;
        for (const h of round.history)
          if (!h.ok && !set.ids.includes(h.row.id)) set.ids.push(h.row.id);
        await desk.tactics({ op: "workspace", body: copy });
        target.ids = set.ids;
        refresh();
        if (find(".warning8"))
          find(".warning8").textContent =
            t("已加入题篮 · ", "Added to basket · ") + (set.ids.length - old);
        return;
      }
    }
  }
  d.onchange = (e) => {
    if (!e.target.id.startsWith("show8")) return;
    const visible = Object.keys(modes).filter((k) => on("show8" + k));
    if (!visible.length) {
      e.target.checked = true;
      return;
    }
    prefs.hidden = Object.keys(modes).filter((k) => !visible.includes(k));
    persist();
    menu();
    find(".menu8 details").open = true;
  };
  d.onclick = (e) => {
    const cmd = e.target.closest("[data-do]")?.dataset.do;
    if (cmd)
      return action(...cmd.split(":")).catch((err) => {
        const msg = find(".warning8") || find("#feedback8");
        if (msg) msg.textContent = err.message;
        const button = find("[data-do=start]");
        if (button) button.disabled = false;
      });
    const sq = e.target.closest("[data-index]");
    if (!sq || locked()) return;
    if (form) {
      if (["from", "to"].includes(form.kind))
        finish(form.matches(sq.dataset.square));
      return;
    }
    const n = +sq.dataset.index,
      p = here(b).pos;
    if (p.board.get(n)?.color === p.turn) {
      chosen = chosen === n ? null : n;
      return highlight();
    }
    const from = chosen;
    chosen = null;
    if (from != null) move(from, n);
  };
  menu();
}
