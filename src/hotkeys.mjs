import {tr} from "./language.mjs";
import { $, dialog, el, btn, toast } from "./ui.mjs";
const defaults = {
  teach: ["进出全屏教学", "F11"],
  first: ["起点", "Home"],
  back: ["上一步", "ArrowLeft"],
  next: ["下一步", "ArrowRight"],
  end: ["末尾", "End"],
  altBack: ["翻页笔后退", "PageUp"],
  altNext: ["翻页笔前进", "PageDown"],
  prevBranch: ["上一变例", "ArrowUp"],
  nextBranch: ["下一变例", "ArrowDown"],
  flip: ["翻转", "F"],
  new: ["新建", "Ctrl+N"],
  open: ["打开", "Ctrl+O"],
  save: ["另存棋谱", "Ctrl+S"],
  paste: ["粘贴棋谱", "Ctrl+V"],
  undo: ["撤销标记", "Ctrl+Z"],
  redo: ["重做标记", "Ctrl+Y"],
  bookmark: ["添加书签", "Ctrl+B"],
  return: ["回教学起点", "Ctrl+R"],
  start: ["设教学起点", "Ctrl+Shift+B"],
  move: ["走棋", "M"],
  arrow: ["箭头", "A"],
  circle: ["圆圈", "C"],
  shade: ["高亮", "H"],
  pen: ["手写", "P"],
  eraser: ["橡皮", "E"],
  laser: ["激光笔", "L"],
  paper: ["白板", "W"],
  pure: ["纯棋盘", "1"],
  score: ["棋盘＋棋谱", "2"],
  text: ["棋盘＋讲义", "3"],
  picture: ["导出图片", "Ctrl+Shift+P"],
  bookSave: ["导出完整教案", "Ctrl+Shift+S"],
  prevCh: ["上一章", "Ctrl+ArrowLeft"],
  nextCh: ["下一章", "Ctrl+ArrowRight"],
  clear: ["清空本步", "Shift+Delete"],
};
function combo(e) {
  const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (
    ["Control", "Meta", "Alt", "Shift", "Process", "Unidentified"].includes(key)
  )
    return "";
  return [
    e.ctrlKey ? "Ctrl" : "",
    e.shiftKey ? "Shift" : "",
    e.altKey ? "Alt" : "",
    key === " " ? "Space" : key,
  ]
    .filter(Boolean)
    .join("+");
}
export function hotkeys(action, blocked) {
  let map = Object.fromEntries(
    Object.entries(defaults).map(([k, v]) => [k, v[1]]),
  );
  try {
    const saved = JSON.parse(localStorage.getItem("shortcuts2") || "{}");
    for (const id of Object.keys(map))
      if (typeof saved[id] === "string") map[id] = saved[id];
    for (const id of ["prevCh", "nextCh"])
      if (!saved[id])
        for (const key of Object.keys(map))
          if (key !== id && map[key] === map[id]) map[key] = defaults[key][1];
  } catch {}
  const persist = () => localStorage.setItem("shortcuts2", JSON.stringify(map));
  let listening = null;
  window.onkeydown = (e) => {
    if(document.body.classList.contains("browsing"))return;
    if (listening && $("modal").open) {
      e.preventDefault();
      const k = combo(e);
      if (!k) return;
      const conflict = Object.keys(map).find(
        (id) => id !== listening.id && map[id] === k,
      );
      if (k === "Escape") {
        listening.b.textContent = map[listening.id];
        listening = null;
        return;
      }
      if (
        conflict ||
        ["Alt+F4", "Ctrl+W", "Tab", "Ctrl+C", "Ctrl+X", "Enter"].includes(k)
      ) {
        $("keyTip").textContent = conflict
          ? "已用于「" + defaults[conflict][0] + "」，请换一个键"
          : "该键保留给系统，请换一个键";
        return;
      }
      map[listening.id] = k;
      persist();
      listening.b.textContent = k;
      listening = null;
      $("keyTip").textContent = "已保存。按 Esc 退出设置。";
      return;
    }
    if (
      $("modal").open ||
      blocked() ||
      e.isComposing ||
      e.target.matches(
        "input:not([readonly]),textarea,select,[contenteditable]",
      )
    )
      return;
    const key = combo(e);
    if (key === "Escape") {
      e.preventDefault();
      action("escape");
      return;
    }
    const id = Object.keys(map).find((k) => map[k] === key);
    if (!id) return;
    if (id === "paste" && key === "Ctrl+V") return;
    e.preventDefault();
    if (e.repeat && !["back", "next", "altBack", "altNext"].includes(id))
      return;
    action(id);
  };
  return async function configure() {
    const reset = await dialog(
      "自定义快捷键",
      '<div id="keyTip">点击右侧按键，再按下新组合。Esc 取消录入。</div><div id="keys"></div>',
      [
        ["恢复默认", "reset"],
        ["完成", true, "primary"],
      ],
      () => {
        for (const [id, [label]] of Object.entries(defaults)) {
          const row = el("div", "row");
          const b = btn(map[id], () => {
            if (listening) listening.b.textContent = map[listening.id];
            listening = { b, id };
            b.textContent = tr("请按键…");
            $("keyTip").textContent = "正在设置「" + label + "」";
          });
          row.append(el("span", "", tr(label)), b);
          $("keys").append(row);
        }
      },
    );
    listening = null;
    if (reset === "reset") {
      map = Object.fromEntries(
        Object.entries(defaults).map(([k, v]) => [k, v[1]]),
      );
      persist();
      toast("已恢复默认快捷键");
    }
  };
}
