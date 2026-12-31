import {bindControls,languageOptions,setupLanguage,tr} from "./language.mjs";
import {
  createElement,
  CircleHelp,
  Settings2,
  Plus,
  FolderOpen,
  Save,
  List,
  ChessRook,
  Pencil,
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Move,
  Eraser,
  Copy,
  ClipboardPaste,
  Download,
  X,
  Volume2,
  VolumeX,
  FlipVertical2,
  ChessKing,
} from "lucide";
const icons = {
  CircleHelp,
  Settings2,
  Plus,
  FolderOpen,
  Save,
  List,
  ChessRook,
  Pencil,
  ChevronsLeft,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Move,
  Eraser,
  Copy,
  ClipboardPaste,
  Download,
  X,
  Volume2,
  VolumeX,
  FlipVertical2,
  ChessKing,
};
export const $ = (id) => document.getElementById(id);
export function icon(name) {
  return createElement(icons[name]).outerHTML;
}
export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}
export function btn(label, fn, cls) {
  const b = el("button", cls, label);
  b.onclick = fn;
  return b;
}
export function init() {
  for (const b of document.querySelectorAll("[data-i]"))
    b.innerHTML = icon(b.dataset.i);
  $("close").onclick = () => $("modal").close();
}
let timer;
export function toast(text) {
  clearTimeout(timer);
  $("toast").textContent = tr(text);
  $("toast").hidden = false;
  timer = setTimeout(() => ($("toast").hidden = true), 3000);
}
export function dialog(title, html, options = [], setup = null) {
  return new Promise((resolve) => {
    const d = $("modal");
    $("title").textContent = tr(title);
    $("content").innerHTML = tr(html);
    $("actions").replaceChildren();
    let value;
    for (const [label, result, cls, svg] of options) {
      const b = btn(
        tr(label),
        () => {
          value = typeof result === "function" ? result() : result;
          d.close();
          resolve(value);
        },
        cls,
      );
      if (svg) {
        b.innerHTML = svg;
        b.title = label;
      }
      $("actions").append(b);
    }
    d.onclose = () => {
      if (!d.open) resolve(value);
    };
    bindControls($("content"));
    if (setup) setup();
    d.showModal();
    const input = d.querySelector("textarea,input[type=text]");
    if (input) {
      input.focus();
      input.select();
    }
  });
}
export const ask = (title, body, yes) =>
  dialog(title, body, [
    ["取消", false],
    [yes, true, "primary"],
  ]);
export const themes = [
  ["原木", "#f0d6af", "#b6825e"],
  ["森林", "#e1ecd2", "#7ba083"],
  ["海蓝", "#d8e7ee", "#7396b2"],
  ["灰岩", "#e2e3e4", "#94999f"],
  ["丁香", "#ebe1f5", "#a697c1"],
  ["自选", "#f3dfbc", "#947154"],
];
export const prefs = {
  appearance: "dark",
  theme: 0,
  style: 0,
  speed: 200,
  hints: true,
  coords: true,
  sound: true,
  custom: themes[5].slice(1),
};
try {
  Object.assign(prefs, JSON.parse(localStorage.getItem("board") || "{}"));
} catch {}
const systemLight = window.matchMedia("(prefers-color-scheme: light)");
function appearance() {
  const mode =
    prefs.appearance === "auto"
      ? systemLight.matches
        ? "light"
        : "dark"
      : prefs.appearance;
  if (document.documentElement.dataset.appearance === mode) return;
  document.documentElement.dataset.appearance = mode;
  desk.appearance(mode).catch(() => {});
}
systemLight.addEventListener("change", appearance);
export function colors() {
  appearance();
  const [a, b] =
    prefs.theme === 5 ? prefs.custom : themes[prefs.theme].slice(1);
  document.documentElement.style.setProperty("--light", a);
  document.documentElement.style.setProperty("--dark", b);
  try {
    localStorage.setItem("board", JSON.stringify(prefs));
  } catch {}
}
import {fileSettings} from "./file-options.mjs";
export function settings(redraw) {
  const html = languageOptions()+
    '<label class="row">界面主题<select id="appearance"><option value="dark">经典深色</option><option value="light">浅色</option><option value="navy">深蓝</option><option value="warm">暖色</option><option value="auto">跟随系统</option></select></label>' +
    '<strong>棋盘配色</strong><div id="themes"></div><div id="custom" hidden>浅格 <input type="color" id="light"> 深格 <input type="color" id="dark"></div>' +
    '<div class="row">棋子样式<select id="style"><option>经典</option><option>扁平</option><option>粗轮廓</option><option>卡通</option></select></div>' +
    '<div class="row">移动动画 <span id="speedLabel"></span><input id="speed" type="range" min="0" max="800" step="50"></div>' +
    [
      ["hints", "合法走法提示"],
      ["coords", "显示坐标"],
      ["sound", "走棋音效"],
    ]
      .map(
        ([id, name]) =>
          '<label class="row">' +
          name +
          '<input id="' +
          id +
          '" type="checkbox"></label>',
      )
      .join("");
  dialog("棋盘设置", html, [["完成", true, "primary"]], () => {
    setupLanguage(redraw);
    fileSettings();
    $("appearance").value = prefs.appearance;
    $("appearance").onchange = () => {
      prefs.appearance = $("appearance").value;
      update();
    };
    function update() {
      colors();
      $("custom").hidden = prefs.theme !== 5;
      $("speedLabel").textContent = prefs.speed ? prefs.speed + " ms" : "关闭";
      [...$("themes").children].forEach((b, i) =>
        b.classList.toggle("on", i === prefs.theme),
      );
      redraw();
    }
    themes.forEach(([name, a, b], i) => {
      const item = btn(tr(name), () => {
        prefs.theme = i;
        update();
      });
      item.style.background =
        "linear-gradient(125deg," + a + " 34%," + b + " 34%)";
      $("themes").append(item);
    });
    ["light", "dark"].forEach((k, i) => {
      $(k).value = prefs.custom[i];
      $(k).oninput = () => {
        prefs.custom[i] = $(k).value;
        update();
      };
    });
    for (const k of ["hints", "coords", "sound"]) {
      $(k).checked = prefs[k];
      $(k).onchange = () => {
        prefs[k] = $(k).checked;
        update();
      };
    }
    $("speed").value = prefs.speed;
    $("speed").oninput = () => {
      prefs.speed = +$("speed").value;
      update();
    };
    $("style").selectedIndex = prefs.style;
    $("style").onchange = () => {
      prefs.style = $("style").selectedIndex;
      update();
    };
    update();
  });
}
let audio;
export function clickSound(capture) {
  if (!prefs.sound) return;
  try {
    audio ??= new AudioContext();
    const gain = audio.createGain(),
      osc = audio.createOscillator(),
      t = audio.currentTime;
    osc.type = "triangle";
    osc.frequency.setValueAtTime(capture ? 510 : 780, t);
    osc.frequency.exponentialRampToValueAtTime(95, t + 0.066);
    gain.gain.setValueAtTime(0.17, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.083);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 0.085);
  } catch {}
}
