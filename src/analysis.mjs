import {isEnglish,tr} from "./language.mjs";
import { review } from "./review.mjs";
import { $, el, btn, dialog, toast, prefs } from "./ui.mjs";
import {
  captured,
  material,
  position,
  lineFor,
  format,
  percent,
  terminal,
  indexOpenings,
  endNode,
} from "./analysis-core.mjs";
import { piece } from "./pieces.mjs";
import { renderShapes } from "./drawing.mjs";
import openings from "../openings/all.tsv";
import zh from "../openings/zh.json";
import positions from "../openings/positions.json";
const findOpening = indexOpenings(openings, positions);
export const titleOf = (o) =>
  o.eco +
  " · " +
  (isEnglish()?o.name:zh[o.name.split(":")[0]] || o.name) +
  (o.transposed ? " · 转置" : "");
export function analysis(api) {
  let running = false,
    paused = false,
    node,
    serial = 0,
    lines = [],
    name = "本地引擎",
    finished = false,
    defer,
    hardware,
    request = null;
  const cfg = {
    depth: 18,
    ms: 8000,
    multi: 3,
    threads: 2,
    hash: 128,
    level: 1,
    arrow: true,
    bar: true,
    score: true,
    mate: true,
    showDepth: true,
    showLines: true,
    captured: true,
    material: true,
    opening: true,
  };
  try {
    Object.assign(cfg, JSON.parse(localStorage.getItem("analysis4") || "{}"));
  } catch {}
  const panel = el("section", "panel");
  panel.id = "enginePanel";
  panel.hidden = true;
  panel.innerHTML =
    '<div class="row"><strong id="engineValue"></strong><span id="engineLabel"></span><div class="grow"></div><button id="engineGear" title="分析选项">选项</button></div><div id="pvLines"></div><div class="row"><button id="pauseEngine">暂停</button><button id="stopEngine">关闭引擎</button></div>';
  const fenPanel = document.querySelector("aside .fen");
  fenPanel.before(panel);
  const tab = btn(tr("分析"), () => (running ? stop() : start()));
  tab.id = "engineTab";
  tab.title = tr("启动或关闭本地引擎");
  document.querySelector(".tabs").append(tab);
  const arrows = el("canvas");
  arrows.id = "engineArrows";
  const bar = el("div");
  bar.id = "evaluation";
  bar.append(el("div"));
  $("boardFrame").append(arrows, bar);
  let frame;
  function overlay() {
    arrows.hidden = !running || !cfg.arrow || !lines[0]?.moves?.length;
    if (!running) {
      if (arrows.width) arrows.width = arrows.height = 0;
      bar.hidden = true;
      return;
    }
    const r = $("boardFrame").getBoundingClientRect(),
      w = Math.round(r.width * devicePixelRatio);
    if (arrows.width !== w || arrows.height !== w) {
      arrows.width = arrows.height = w;
    }
    const ctx = arrows.getContext("2d");
    ctx.setTransform(w / 800, 0, 0, w / 800, 0, 0);
    ctx.clearRect(0, 0, 800, 800);
    const line = lines[0],
      flip = api.flip();
    bar.hidden = !running || !line || !cfg.bar;
    if (!line || !running) return;
    bar.firstChild.style.height = percent(line) + "%";
    bar.classList.toggle("reverse", flip);
    if (cfg.arrow && line.moves?.length)
      renderShapes(
        ctx,
        [
          {
            type: "arrow",
            from: line.moves[0].from,
            to: line.moves[0].to,
            width: 13,
            alpha: 0.72,
            color: "B",
          },
        ],
        flip,
      );
  }
  new ResizeObserver(overlay).observe($("boardFrame"));
  function opening(n) {
    const o = findOpening(n);
    if (!o) return;
    const b = btn(titleOf(o), () =>
      dialog(
        "开局 · " + o.eco,
        '<p id="opEnglish"></p><p id="opLine"></p>',
        [["关闭"]],
        () => {
          $("opEnglish").textContent = o.name;
          $("opLine").textContent = o.pgn;
        },
      ),
    );
    b.title = o.name;
    b.id = "openingName";
    return b;
  }
  function players() {
    if (api.draft()) return;
    const n = api.study().at,
      delta = material(n.pos);
    for (const side of ["north", "south"]) {
      const white = (side === "south") !== api.flip();
      const tag = el("span", "taken");
      if (cfg.captured)
        for (const role of captured(n, white ? "white" : "black"))
          tag.insertAdjacentHTML(
            "beforeend",
            piece({ color: white ? "black" : "white", role }, prefs.style),
          );
      if (cfg.material && delta * (white ? 1 : -1) > 0)
        tag.append(el("span", "", " +" + Math.abs(delta)));
      $(side).querySelector(".grow").before(tag);
    }
    if (!api.teaching() && cfg.opening) {
      const b = opening(n);
      if (b) $("flip").before(b);
    }
  }
  function text(line) {
    return !line
      ? "—"
      : line.kind === "mate"
        ? !cfg.mate
          ? ""
          : format(line)
        : cfg.score
          ? format(line)
          : "";
  }
  function draw() {
    const first = lines[0];
    $("engineValue").textContent = text(first);
    $("engineLabel").textContent =
      (paused
        ? "已暂停"
        : first?.terminal
          ? "终局"
          : first
            ? name
            : "正在分析…") +
      (first?.depth && cfg.showDepth ? " · 深度 " + first.depth : "") +
      (finished ? " ✓" : "");
    $("pauseEngine").textContent = paused ? "继续" : "暂停";
    $("pvLines").replaceChildren();
    if (cfg.showLines)
      for (const l of lines) {
        if (!l?.sans) continue;
        const row = el("div", "pv"),
          show = btn(l.sans.join(" "), () => preview(l));
        show.title = "点击演示 · " + l.sans.join(" ");
        show.prepend(el("b", "", text(l)));
        const insert = btn(tr("插入"), () => apply(l, l.moves.length));
        insert.title = tr("加入当前棋谱变例");
        row.append(show, insert);
        $("pvLines").append(row);
      }
    overlay();
  }
  function apply(l, k) {
    const s = api.study();
    if (!running || node !== s.at || api.draft() || api.teaching()) return;
    for (const m of l.moves.slice(0, k)) if (!s.play(m)) break;
    api.render();
  }
  async function preview(l) {
    let step = 1;
    const ok = await dialog(
      "推荐路线 · " + text(l),
      '<div id="pvBoard"></div><div id="pvSteps"></div><div class="row"><button id="pvBack">上一步</button><button id="pvNext">下一步</button></div>',
      [["关闭"], ["插入至此步", true, "primary"]],
      () => {
        function paint() {
          const pos = step ? l.positions[step - 1] : node.pos;
          $("pvBoard").replaceChildren();
          for (let i = 0; i < 64; i++) {
            const cell = el("div", ((i % 8) + (i >> 3)) % 2 ? "dark" : "");
            const p = pos.board.get((api.flip() ? 63 - i : i) ^ 56);
            if (p) cell.innerHTML = piece(p, prefs.style);
            $("pvBoard").append(cell);
          }
          $("pvSteps").replaceChildren(
            ...l.sans.map((s, i) =>
              btn(
                s,
                () => {
                  step = i + 1;
                  paint();
                },
                step === i + 1 ? "on" : "",
              ),
            ),
          );
          $("pvBack").disabled = !step;
          $("pvNext").disabled = step === l.moves.length;
        }
        $("pvBack").onclick = () => {
          step--;
          paint();
        };
        $("pvNext").onclick = () => {
          step++;
          paint();
        };
        paint();
      },
    );
    if (ok) apply(l, step);
  }
  function stop() {
    serial++;
    clearTimeout(defer);
    running = false;
    node = null;
    lines = [];
    panel.hidden = true;
    fenPanel.hidden = false;
    tab.classList.remove("enabled");
    tab.textContent = tr("分析");
    overlay();
    desk.engine("stop");
  }
  function start() {
    if (api.draft() || api.teaching())
      return toast("请在备课区的合法棋局中分析");
    running = true;
    paused = false;
    panel.hidden = false;
    fenPanel.hidden = true;
    tab.classList.add("enabled");
    tab.textContent = tr("分析中");
    analyze();
  }
  function analyze() {
    clearTimeout(defer);
    const id = ++serial;
    node = api.study().at;
    finished = false;
    const ended = terminal(node);
    lines = ended ? [ended] : [];
    draw();
    if (ended || paused) {
      desk.engine("stop");
      return;
    }
    defer = setTimeout(
      () =>
        desk
          .engine("start", { ...cfg, id, position: position(node) })
          .catch((e) => {
            if (id === serial) {
              stop();
              toast(e.message);
            }
          }),
      100,
    );
  }
  desk.onEngine((e) => {
    if (request && request.id === e.id) return request.handle(e);
    if (!running || e.id !== serial || node !== api.study().at) return;
    if (e.error) {
      stop();
      toast(e.error);
      return;
    }
    if (e.done) {
      finished = true;
      if (!lines[0]) {
        stop();
        toast("引擎未返回有效路线");
        return;
      }
    }
    if (e.info) {
      const l = lineFor(node, e.info);
      if (!l || l.rank < 1 || l.rank > cfg.multi) return;
      if (e.name) name = e.name;
      lines[l.rank - 1] = l;
    }
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        draw();
      });
  });
  const reviews = review(api, {
    claim() {
      if (running) stop();
      tab.disabled = true;
    },
    release() {
      request = null;
      serial++;
      tab.disabled = reviews.active() || !!api.draft() || api.teaching();
      desk.engine("stop");
    },
    search(job, handle) {
      const id = ++serial;
      request = { id, handle };
      desk.engine("start", { ...cfg, ...job, id }).catch((error) => {
        if (request?.id === id) handle({ error: error.message });
      });
    },
  });
  function sync() {
    reviews.sync();
    if (reviews.active()) {
      tab.disabled = true;
      return;
    }
    if (api.draft() || api.teaching()) {
      if (running) stop();
      tab.disabled = true;
      return;
    }
    tab.disabled = false;
    if (running && node !== api.study().at) analyze();
    else overlay();
  }
  $("pauseEngine").onclick = () => {
    if (paused) {
      paused = false;
      analyze();
    } else {
      paused = true;
      serial++;
      clearTimeout(defer);
      desk.engine("stop");
      draw();
    }
  };
  $("stopEngine").onclick = stop;
  async function options() {
    hardware = await desk.engine("hardware");
    const profiles = [
      [1, 32],
      [2, 128],
      [4, 512],
    ];
    const fields = [
      ["threads", "线程", 1, hardware.threads],
      ["hash", "缓存 MiB", 16, hardware.hash],
      ["depth", "深度上限", 1, 40],
      ["ms", "每局面限时 ms", 100, 120000],
      ["multi", "推荐路线数", 1, 8],
    ];
    const checks = {
      arrow: "推荐箭头",
      bar: "白方评分条",
      score: "分数",
      mate: "将杀提示",
      showDepth: "分析深度",
      showLines: "推荐路线",
      captured: "已吃棋子",
      material: "子力差",
      opening: "开局名称",
    };
    const result = await dialog(
      "分析选项",
      '<div id="engineOptions"><small id="enginePath"></small><div class="row"><button id="uciChoose">选择 UCI 程序</button><button id="uciDefault">恢复内置</button></div><div class="row">性能<select id="preset"><option>节能</option><option>均衡</option><option>高性能</option><option>自定义</option></select></div><section id="parameters"></section><section class="checks"></section><small>评分以白方为正。评分条为局面优势示意，不代表胜率。自选 UCI 程序仅本次启动有效。</small></div>',
      [["取消"], ["应用", true, "primary"]],
      () => {
        const describe = () => {
          $("enginePath").textContent =
            hardware.filename +
            " · 内存 " +
            hardware.ram +
            " GB · 最多 " +
            hardware.threads +
            " 线程";
        };
        describe();
        for (const [key, command] of [
          ["uciChoose", "choose"],
          ["uciDefault", "default"],
        ])
          $(key).onclick = async () => {
            hardware = await desk.engine(command);
            describe();
            if (running) analyze();
          };
        for (const [k, title, min, max] of fields) {
          const label = el("label", "row", tr(title)),
            input = el("input");
          Object.assign(input, {
            id: "cfg-" + k,
            type: "number",
            min,
            max,
            value: Math.min(max, cfg[k]),
          });
          if (k === "threads" || k === "hash")
            input.oninput = () => ($("preset").selectedIndex = 3);
          label.append(input);
          $("parameters").append(label);
        }
        $("preset").selectedIndex = cfg.level;
        $("preset").onchange = () => {
          const pair = profiles[$("preset").selectedIndex];
          if (pair) {
            $("cfg-threads").value = Math.min(pair[0], hardware.threads);
            $("cfg-hash").value = Math.min(pair[1], hardware.hash);
          }
        };
        for (const [k, title] of Object.entries(checks)) {
          const label = el("label", "", tr(title)),
            input = el("input");
          Object.assign(input, {
            id: "cfg-" + k,
            type: "checkbox",
            checked: cfg[k],
          });
          label.prepend(input);
          $("engineOptions").querySelector(".checks").append(label);
        }
      },
    );
    if (!result) return;
    for (const [k, _, min, max] of fields)
      cfg[k] = Math.min(max, Math.max(min, Math.floor(+$("cfg-" + k).value)));
    for (const k of Object.keys(checks)) cfg[k] = $("cfg-" + k).checked;
    cfg.level = $("preset").selectedIndex;
    localStorage.setItem("analysis4", JSON.stringify(cfg));
    if (running) analyze();
    api.render();
  }
  $("engineGear").onclick = options;
  tab.oncontextmenu = (e) => {
    e.preventDefault();
    if (!api.teaching() && !reviews.active()) options();
  };
  return {
    start,
    pauseForTactics(){if(running)stop()},
    arrowLayer(toggle = false) {
      if (toggle) {
        cfg.arrow = !cfg.arrow;
        localStorage.setItem("analysis4", JSON.stringify(cfg));
        overlay();
      }
      return cfg.arrow;
    },
    players,
    sync,
    headers(s) {
      const o = findOpening(endNode(s)),
        h = new Map(s.headers);
      if (o && !h.has("Opening")) {
        h.set("Opening", o.name);
        if (!h.has("ECO")) h.set("ECO", o.eco);
      }
      return h;
    },
  };
}
