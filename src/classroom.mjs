import {tr} from "./language.mjs";
import sample from "../examples/课堂示例-意大利开局.pgn";
import {
  createElement,
  GripVertical,
  MousePointer2,
  MoveUpRight,
  Circle,
  Square,
  PenLine,
  Eraser,
  Presentation,
  Undo2,
  Redo2,
  Trash2,
  Layers,
  Bookmark,
  Flag,
  RotateCcw,
  ImageDown,
  Expand,
  Shrink,
  Settings2,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
  LockKeyholeOpen,
  Ellipsis,
  Eye,
  EyeOff,
  BookOpen,
  Keyboard,
  Laser,
  Minus,
  Check,
  Grid2X2,
  List,
  FlipVertical2,
  ArrowUpDown,
  ArrowLeftRight,
  PanelTopClose,
  PanelRightOpen,
  X,
} from "lucide";
import { $, dialog, ask, toast, el, btn } from "./ui.mjs";
import { dataFor, emptyLayer, branchCopy, palette, nodes } from "./lesson.mjs";
import { drawing } from "./drawing.mjs";
import { picture } from "./picture.mjs";
import { hotkeys } from "./hotkeys.mjs";
import { makeFen, readFen } from "./game.mjs";

const glyph = (icon) => createElement(icon);
function control(id, icon, label, fn, text = false) {
  const b = btn(text ? label : "", fn);
  b.id = id;
  b.title = label;
  b.setAttribute("aria-label", label);
  if (icon) b.prepend(glyph(icon));
  return b;
}
function label(n) {
  return !n.parent
    ? "初始局面"
    : n.parent.pos.fullmoves +
        (n.parent.pos.turn === "white" ? ". " : "... ") +
        n.data.san;
}
const base = {
  button: 36,
  alpha: 0.86,
  pen: 5,
  ring: 7,
  arrow: 12,
  rubber: 38,
  duration: 700,
  laser: "R",
  coord: 15,
  score: 16,
  text: 20,
  locked: false,
  dock: "left",
  offset: 0.5,
  side: 368,
};
export function classroom(api) {
  let original = null,
    layout = "score",
    draftData = emptyLayer(),
    lastDraft = null,
    moving = null;
  const dock = $("dock"),
    pop = $("popup"),
    bar = $("classBar");
  const configs = [
    { ...base },
    { ...base, button: 52, score: 21, coord: 18, text: 26 },
  ];
  try {
    const saved = JSON.parse(localStorage.getItem("class2"));
    if (saved) configs.forEach((c, i) => Object.assign(c, saved[i]));
  } catch {}
  const cfg = () => configs[original ? 1 : 0];
  const persist = () => localStorage.setItem("class2", JSON.stringify(configs));
  const layer = () => (api.draft() ? draftData : dataFor(api.study().at));
  function dirty() {
    if (api.draft()) api.draftChanged();
    else {
      api.study().dirty = true;
      $("name").textContent = api.study().name + " *";
    }
  }
  const art = drawing({
    data: layer,
    flip: api.flip,
    editing: api.draft,
    cfg,
    dirty,
    deselect: api.deselect,
    update: refresh,
  });
  const tools = [
    ["move", MousePointer2, "走棋"],
    ["arrow", MoveUpRight, "箭头"],
    ["circle", Circle, "圆圈"],
    ["shade", Square, "高亮"],
    ["pen", PenLine, "棋盘手写"],
    ["eraser", Eraser, "橡皮擦"],
    ["paper", Presentation, "窗口白板"],
    ["laser", Laser, "激光笔"],
  ];
  function tool(id) {
    if (id === "paper") art.select("pen", "paper");
    else if (id === "eraser") art.select("eraser", art.scope);
    else art.select(id);
    pop.hidden = true;
  }
  function refresh() {
    if (!$("t-move")) return;
    for (const [key] of tools) {
      const active =
        key === "paper"
          ? art.scope === "paper" && art.mode === "pen"
          : art.mode === key && (key !== "pen" || art.scope === "board");
      $("t-" + key).classList.toggle("on", active);
    }
    $("t-eraser").title =
      art.scope === "paper" ? tr("擦除窗口白板") : tr("擦除棋盘手写和标记");
    $("undo").disabled = !art.can(false);
    $("redo").disabled = !art.can(true);
    $("swatch").style.setProperty(
      "--paint",
      palette[art.mode === "laser" ? cfg().laser : art.color],
    );
    $("t-pen").title = tr("棋盘手写");
    $("t-paper").classList.toggle("paperActive", art.scope === "paper");
    document.body.classList.toggle("hasPaper", art.scope === "paper");
    if ($("lessonTools"))
      $("lessonTools").classList.toggle(
        "flagged",
        !!api.study().at.lesson?.bookmark,
      );
    if ($("bookmarks"))
      $("bookmarks").classList.toggle(
        "flagged",
        !!api.study().at.lesson?.bookmark,
      );
  }
  function redraw() {
    if (lastDraft !== api.draft()) {
      lastDraft = api.draft();
      draftData = emptyLayer();
      if (art.mode !== "move") art.select("move");
    }
    art.cancel();
    art.draw();
    const s = api.study();
    if (original) {
      $("apply").hidden = true;
      $("cancelEdit").hidden = !!original.draft;
      $("lessonName").textContent = api.draft() ? "自由演示" : s.name;
      const text =
        s.at.lesson?.note ||
        s.at.data.comments?.join("\n") ||
        s.root.lesson?.note ||
        s.comments?.join("\n");
      $("lessonText").textContent = api.draft()
        ? "自由摆棋不会改动正式棋谱。可用棋谱布局调整棋子与行棋方。"
        : text || "本步没有讲义。备课时可在「教学」菜单中添加。";
      if (!api.draft()) api.handout($("lessonText"));
      $("classState").textContent = api.draft()
        ? tr("临时摆棋")
        : s.dirty
          ? tr("课堂演示 · 已修改")
          : tr("课堂演示");
      $("classBack").disabled = !s.at.parent || !!api.draft();
      $("classNext").disabled = !s.next || !!api.draft();
    }
    if (!original) {
      $("apply").hidden = false;
      $("cancelEdit").hidden = false;
    }
    $("rename").disabled = !!original;
  }
  const close = () => {
    pop.hidden = true;
  };
  function placePopup(anchor) {
    const r = anchor.getBoundingClientRect(),
      w = pop.offsetWidth,
      h = pop.offsetHeight;
    const x = r.right + w + 10 < innerWidth ? r.right + 9 : r.left - w - 9;
    pop.style.left = Math.max(5, Math.min(innerWidth - w - 5, x)) + "px";
    pop.style.top =
      Math.max(original ? 5 : 55, Math.min(innerHeight - h - 6, r.top - 8)) +
      "px";
  }
  function popup(id, build) {
    if (!pop.hidden && pop.dataset.id === id) {
      close();
      return;
    }
    pop.dataset.id = id;
    pop.hidden = false;
    pop.replaceChildren();
    const item = (name, icon, fn, keep = false, userLabel=false) => {
      const b = btn(userLabel?name:tr(name), () => {
        if (!keep) close();
        fn();
      });
      if (icon) b.prepend(glyph(icon));
      pop.append(b);
      return b;
    };
    build(item);
    placePopup($(id));
  }
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (
        !pop.contains(e.target) &&
        !dock.contains(e.target) &&
        !bar.contains(e.target) &&
        !e.target.closest("#bookmarks,#lessonTools")
      )
        close();
    },
    true,
  );
  function paletteMenu() {
    popup("swatch", () => {
      const laser = art.mode === "laser";
      pop.append(el("strong", "", laser ? "激光笔颜色" : "标记与画笔颜色"));
      const row = el("div", "colors");
      for (const [k, name] of Object.entries({
        G: "绿色",
        R: "红色",
        B: "蓝色",
        Y: "黄色",
      })) {
        if (laser && k === "B") continue;
        const b = btn("", () => {
          if (laser) {
            cfg().laser = k;
            persist();
            refresh();
          } else {
            art.setColor(k);
            if (art.mode === "move") tool("arrow");
          }
          close();
        });
        b.dataset.color = k;
        b.title = name;
        b.style.background = palette[k];
        if ((laser ? cfg().laser : art.color) === k) b.append(glyph(Check));
        row.append(b);
      }
      pop.append(row);
      sliders(
        pop,
        laser
          ? [["duration", "消失时间 ms", 200, 2000, 100]]
          : [
              ["pen", "画笔", 2, 28, 1],
              ["arrow", "箭头", 5, 24, 1],
              ["ring", "圆圈", 3, 16, 1],
              ["rubber", "橡皮", 10, 80, 2],
              ["alpha", "不透明度", 0.2, 1, 0.05],
            ],
      );
    });
  }
  function sliders(parent, items) {
    for (const [key, name, min, max, step] of items) {
      const row = el("label", "slider"),
        input = el("input"),
        out = el("span", "", cfg()[key]);
      Object.assign(input, {
        type: "range",
        min,
        max,
        step,
        value: cfg()[key],
      });
      input.oninput = () => {
        cfg()[key] = +input.value;
        out.textContent = input.value;
        persist();
        applySize();
      };
      row.append(document.createTextNode(name), input, out);
      parent.append(row);
    }
  }
  function layers() {
    popup("layers", (item) => {
      pop.append(el("strong", "", "图层管理"));
      for (const [k, name] of [
        ["shapes", "箭头与标记"],
        ["ink", "棋盘手写"],
        ["paper", "窗口白板"],
      ]) {
        const row = el("div", "layerrow");
        const button = (glyphName, title, fn) =>
          row.append(control("layer-" + k + "-" + title, glyphName, title, fn));
        button(art.shown[k] ? Eye : EyeOff, "显隐", () => {
          art.shown[k] = !art.shown[k];
          art.draw();
          close();
          layers();
        });
        row.append(el("span", "", name));
        button(Undo2, "撤销", () => art.step(false, k));
        button(Redo2, "重做", () => art.step(true, k));
        button(Trash2, "清空", () => art.clear(k));
        pop.append(row);
      }
      item(
        api.arrowLayer() ? "隐藏引擎推荐箭头" : "显示引擎推荐箭头",
        api.arrowLayer() ? EyeOff : Eye,
        () => {
          api.arrowLayer(true);
          close();
          layers();
        },
      );
      item(
        cfg().lockShapes ? "橡皮也擦标记" : "橡皮只擦手写",
        cfg().lockShapes ? LockKeyholeOpen : LockKeyhole,
        () => {
          cfg().lockShapes = !cfg().lockShapes;
          persist();
          close();
          layers();
        },
      );
      item("清空本步和窗口白板", Trash2, () => art.clear("all"));
      pop.append(el("small", "", "白板临时显示，不随棋谱保存。"));
    });
  }
  function setStart() {
    if (api.draft()) return toast("摆棋时请先返回棋谱");
    for (const n of nodes(api.study())) if (n.lesson) delete n.lesson.start;
    layer().start = true;
    dirty();
    redraw();
    toast("教学起点已设为 " + label(api.study().at));
  }
  function origin() {
    const s = api.study();
    return (
      [...nodes(s)].find((n) => n.lesson?.start) || original?.start || s.root
    );
  }
  async function returnToStart() {
    if (api.draft()) {
      if (original?.draft) {
        api.swap(api.study(), readFen(makeFen(original.draft)), false);
        draftData = structuredClone(original.draftData);
        art.draw();
        return;
      }
      if (!(await api.returnStudy())) return;
    }
    api.jump(origin());
    tool("move");
  }
  async function bookmark() {
    if (api.draft()) return toast("书签需在正式棋步上添加");
    const l = layer();
    const value = await dialog(
      "局面书签",
      '<input type="text" id="bookmarkText" maxlength="60" placeholder="填写书签名称">',
      [
        ["取消"],
        ...(l.bookmark ? [["删除", null]] : []),
        ["保存", () => $("bookmarkText").value.trim(), "primary"],
      ],
      () => ($("bookmarkText").value = l.bookmark || label(api.study().at)),
    );
    if (value === undefined) return;
    if (value) l.bookmark = value;
    else delete l.bookmark;
    dirty();
    api.render();
  }
  async function writeNote() {
    const l = layer();
    const note = await dialog(
      "本步讲义 · " + label(api.study().at),
      '<textarea id="note" maxlength="12000" placeholder="输入给学生展示的要点，起始局面的讲义会用于没有单独讲义的棋步。"></textarea>',
      [["取消"], ["保存到棋步", () => $("note").value.trim(), "primary"]],
      () => ($("note").value = l.note || ""),
    );
    if (note !== undefined) {
      l.note = note;
      dirty();
      api.render();
    }
  }
  function lessonMenu(anchor) {
    popup(anchor, (item) => {
      if (!api.draft()) {
        item("设置教学起点", Flag, setStart);
        item("返回起点 · " + label(origin()), RotateCcw, returnToStart);
        item(
          layer().bookmark ? "编辑当前书签" : "添加当前书签",
          Bookmark,
          bookmark,
        );
        if (!original) item("编辑本步讲义", BookOpen, writeNote);
        const saved = [...nodes(api.study())].filter((n) => n.lesson?.bookmark);
        if (saved.length) {
          pop.append(el("strong", "", "书签 · " + saved.length));
          for (const n of saved)
            item(n.lesson.bookmark, Bookmark, () => api.jump(n),false,true);
        }
      }
      if (!api.draft())
        item("自由演示 · 任意移子", MousePointer2, () => {
          api.free();
          if (original) changeLayout("score");
        });
      else if (!original?.draft)
        item("结束自由演示", RotateCcw, api.returnStudy);
      if (!original) item("载入课堂示例", BookOpen, () => api.load(sample));
      if (original) item("另存课堂副本", ImageDown, copyClass);
      item("教学显示设置", Settings2, preferences);
      item("自定义快捷键", Keyboard, configure);
    });
  }
  function pictureNow() {
    close();
    return picture(
      api.draft() || api.study().at.pos,
      layer(),
      api.flip(),
      art.shown,
    );
  }
  function applySize() {
    const c = cfg(),
      style = document.body.style;
    for (const k of ["button", "score", "text"])
      style.setProperty("--" + k, c[k] + "px");
    style.setProperty("--coord", c.coord / 8 + "cqw");
    style.setProperty("--width", Math.min(innerWidth * 0.44, c.side) + "px");
  }
  function position() {
    const c = cfg(),
      start = original ? 6 : 101,
      vert = ["left", "right"].includes(c.dock);
    dock.classList.toggle("vertical", vert);
    document.body.dataset.dock = c.dock;
    const bottom = innerHeight - $("prepBar").offsetHeight;
    const available = vert ? bottom - start - 7 : innerWidth - 12;
    let count = dock.classList.contains("fold") ? 1 : dock.children.length;
    let fit = Math.max(1, Math.floor((available - 14) / (c.button + 3)));
    dock.style.setProperty(
      "--steps",
      Math.ceil(count / Math.ceil(count / fit)),
    );
    const w = dock.offsetWidth,
      h = dock.offsetHeight;
    document.body.style.setProperty("--reserve", (vert ? w : h) + 14 + "px");
    dock.style.top =
      (vert
        ? start + Math.max(0, bottom - h - start - 6) * c.offset
        : c.dock === "top"
          ? start
          : bottom - h - 6) + "px";
    dock.style.left =
      (vert
        ? c.dock === "left"
          ? 6
          : innerWidth - w - 6
        : 6 + Math.max(0, innerWidth - w - 12) * c.offset) + "px";
  }
  function preferences() {
    dialog(
      "教学显示 · " + (original ? "课堂模式" : "备课模式"),
      '<div id="displayOptions"><div class="row" id="sizes"></div></div>',
      [["完成", true, "primary"]],
      () => {
        for (const [i, n] of [36, 52, 72].entries()) {
          const b = btn(
            ["标准", "大号", "超大"][i],
            () => {
              cfg().button = n;
              persist();
              applySize();
              position();
              for (const a of $("sizes").children)
                a.classList.toggle("chosen", a === b);
            },
            cfg().button === n ? "chosen" : "",
          );
          $("sizes").append(b);
        }
        sliders($("displayOptions"), [
          ["coord", "坐标字号", 11, 25, 1],
          ["score", "棋谱字号", 14, 30, 1],
          ["text", "讲义字号", 16, 48, 1],
        ]);
        const row = el("div", "row");
        for (const [id, name] of Object.entries({
          left: "左侧",
          right: "右侧",
          top: "顶部",
          bottom: "底部",
        })) {
          row.append(
            btn(tr(name), () => {
              cfg().dock = id;
              cfg().offset = 0.5;
              persist();
              position();
            }),
          );
        }
        $("displayOptions").append(row);
      },
    );
  }
  function lock() {
    cfg().locked = !cfg().locked;
    persist();
    $("handle").replaceChildren(
      glyph(cfg().locked ? LockKeyhole : GripVertical),
    );
    toast(cfg().locked ? "工具栏位置已锁定" : "工具栏已解锁");
  }
  function more() {
    popup("moreTools", (item) => {
      item("导出棋盘图片", ImageDown, pictureNow);
      item("教学显示设置", Settings2, preferences);
      item("自定义快捷键", Keyboard, configure);
      item(
        cfg().locked ? "解锁位置" : "锁定位置",
        cfg().locked ? LockKeyholeOpen : LockKeyhole,
        lock,
      );
      item(
        "横向 / 纵向",
        cfg().dock === "left" || cfg().dock === "right"
          ? ArrowLeftRight
          : ArrowUpDown,
        () => {
          cfg().dock = ["top", "bottom"].includes(cfg().dock)
            ? "left"
            : "bottom";
          persist();
          position();
        },
      );
      item("折叠工具栏", Minus, () => {
        dock.classList.add("fold");
        position();
      });
    });
  }
  dock.append(
    control(
      "handle",
      cfg().locked ? LockKeyhole : GripVertical,
      "拖动并吸附到四边",
      () => {},
    ),
  );
  for (const [id, icon, title] of tools)
    dock.append(control("t-" + id, icon, title, () => tool(id)));
  dock.append(
    control("swatch", null, "颜色、线宽与透明度", paletteMenu),
    control("undo", Undo2, "撤销", () => art.step()),
    control("redo", Redo2, "重做", () => art.step(true)),
    control("clearAll", Trash2, "清空本步标记和窗口白板", () =>
      art.clear("all"),
    ),
    control("layers", Layers, "图层管理", layers),
    control("moreTools", Ellipsis, "更多教学工具", () => {
      if (dock.classList.contains("fold")) {
        dock.classList.remove("fold");
        position();
      } else more();
    }),
  );
  $("handle").onpointerdown = (e) => {
    if (cfg().locked) return toast("请在更多工具里解锁");
    close();
    e.preventDefault();
    const r = dock.getBoundingClientRect();
    moving = [e.clientX - r.left, e.clientY - r.top];
    $("handle").setPointerCapture(e.pointerId);
  };
  $("handle").onpointermove = (e) => {
    if (!moving) return;
    dock.style.left =
      Math.max(
        0,
        Math.min(innerWidth - dock.offsetWidth, e.clientX - moving[0]),
      ) + "px";
    dock.style.top =
      Math.max(
        original ? 0 : 95,
        Math.min(innerHeight - dock.offsetHeight, e.clientY - moving[1]),
      ) + "px";
  };
  $("handle").onpointerup = (e) => {
    if (!moving) return;
    const c = cfg(),
      x = e.clientX,
      y = e.clientY;
    const ds = [x, innerWidth - x, y - (original ? 0 : 54), innerHeight - y];
    c.dock = ["left", "right", "top", "bottom"][ds.indexOf(Math.min(...ds))];
    c.offset = ["left", "right"].includes(c.dock)
      ? y / innerHeight
      : x / innerWidth;
    moving = null;
    persist();
    position();
  };
  $("handle").onlostpointercapture = () => {
    moving = null;
    position();
  };
  window.addEventListener("resize", () => {
    close();
    applySize();
    position();
  });
  const grip = $("widthGrip");
  grip.onpointerdown = (e) => {
    grip.setPointerCapture(e.pointerId);
  };
  grip.onpointermove = (e) => {
    if (grip.hasPointerCapture(e.pointerId)) {
      cfg().side = Math.max(
        256,
        Math.min(innerWidth * 0.44, cfg().side - e.movementX),
      );
      applySize();
    }
  };
  grip.onlostpointercapture = persist;
  const headerBtn = control(
    "lessonTools",
    Bookmark,
    "教学",
    () => lessonMenu("lessonTools"),
    true,
  );
  $("picture").before(headerBtn);
  $("picture").prepend(glyph(ImageDown));
  $("picture").onclick = pictureNow;
  $("teach").prepend(glyph(Expand));
  $("teach").onclick = enter;
  bar.append(el("span", "pill", tr("课堂演示")));
  bar.firstChild.id = "classState";
  bar.append(
    control("classBack", ChevronLeft, "上一步", () => $("back").click()),
    control("classNext", ChevronRight, "下一步", () => $("next").click()),
    control("classFlip", FlipVertical2, "翻转", api.flipBoard),
    control("classReturn", RotateCcw, "回起点", returnToStart, true),
    control("bookmarks", Bookmark, "书签与起点", () => lessonMenu("bookmarks")),
  );
  for (const [id, title] of Object.entries({
    pure: "纯棋盘",
    score: "棋谱",
    text: "讲义",
  }))
    bar.append(
      control("layout-" + id, null, title, () => changeLayout(id), true),
    );
  bar.append(control("exitClass", Shrink, "退出教学", exit, true));
  function changeLayout(id) {
    if (!original) return;
    layout = id;
    document.body.dataset.layout = id;
    $("handout").hidden = id !== "text";
    for (const k of ["pure", "text", "score"])
      $("layout-" + k).classList.toggle("on", k === id);
    close();
    redraw();
  }
  async function enter() {
    if (original) return exit();
    try {
      api.checkpoint();
      const s = api.study(),
        copy = branchCopy(s),
        draft = api.draft();
      original = {
        study: s,
        start: copy.at,
        draft,
        edited: api.edited(),
        flipped: api.flip(),
        draftData,
      };
      $("toast").hidden = true;
      document.body.classList.add("teaching");
      bar.hidden = false;
      api.swap(copy, draft ? readFen(makeFen(draft)) : null, false);
      if (draft) draftData = structuredClone(original.draftData);
      art.resetPaper();
      close();
      changeLayout(draft ? "pure" : layout);
      applySize();
      position();
      $("handle").replaceChildren(
        glyph(cfg().locked ? LockKeyhole : GripVertical),
      );
      await desk.fullscreen(true);
    } catch (e) {
      toast(e.message);
    }
  }
  async function copyClass() {
    if (!original) return;
    if (api.draft() && api.study().dirty) {
      if (
        !(await ask(
          "保存课堂副本",
          "棋谱与摆棋已分别修改。将依次另存棋谱、摆棋两个文件。",
          "继续",
        ))
      )
        return false;
      if (!(await api.save(false, true))) return false;
    }
    return api.save(!!api.draft(), true);
  }
  async function exit(switching = false) {
    if (!original) return;
    close();
    let value = "restore";
    if (api.study().dirty || api.edited()) {
      value = await dialog(
        "结束课堂演示",
        "<p>还原会回到上课前的棋谱与进度。保留会把课堂内容带回备课区，仍需手动保存。另存将写入新文件后还原。</p>",
        [
          ["取消"],
          ["还原原谱", "restore"],
          ["另存副本", "copy"],
          ["保留演示", "keep", "primary"],
        ],
      );
      if (!value) return;
      if (value === "copy" && !(await copyClass())) return;
    }
    const old = original,
      keep = value === "keep",
      d = keep ? api.draft() : old.draft,
      layer = keep ? draftData : old.draftData;
    original = null;
    document.body.classList.remove("teaching");
    delete document.body.dataset.layout;
    bar.hidden = $("handout").hidden = true;
    if (!keep) api.setFlip(old.flipped);
    api.swap(
      keep ? api.study() : old.study,
      d,
      keep ? api.edited() : old.edited,
    );
    draftData = layer;
    art.resetPaper();
    $("handle").replaceChildren(
      glyph(cfg().locked ? LockKeyhole : GripVertical),
    );
    applySize();
    position();
    if (switching !== true) await desk.fullscreen(false);
    if (keep) toast("已保留课堂演示，请手动保存");
  }
  function act(id) {
    if (id === "escape") {
      if (!pop.hidden) return close();
      if (art.mode !== "move") return tool("move");
      if (original) return exit();
      api.deselect();
      return;
    }
    close();
    if (tools.some((t) => t[0] === id)) return tool(id);
    if (["pure", "score", "text"].includes(id)) return changeLayout(id);
    if (["new", "open", "paste"].includes(id) && original)
      return toast("请先退出课堂演示");
    if (
      [
        "first",
        "back",
        "next",
        "end",
        "prevBranch",
        "nextBranch",
        "altBack",
        "altNext",
      ].includes(id) &&
      api.draft()
    )
      return;
    const action = {
      teach: enter,
      flip: api.flipBoard,
      undo: () => art.step(),
      redo: () => art.step(true),
      bookmark,
      return: returnToStart,
      start: setStart,
      clear: () => art.clear("all"),
      altBack: () => $("back").click(),
      altNext: () => $("next").click(),
      prevBranch: () => api.branch(-1),
      nextBranch: () => api.branch(1),
    };
    if (action[id]) action[id]();
    else $(id)?.click();
  }
  const configure = hotkeys(act, () => api.dragging() || art.busy || !!moving);
  applySize();
  position();
  refresh();
  return {
    enter,
    exit,
    redraw,
    art,
    get draftData() {
      return draftData;
    },
    get marked() {
      return !!(draftData.shapes.length || draftData.ink.length);
    },
    loadDraft(l) {
      draftData = l;
      art.draw();
    },
    get teaching() {
      return !!original;
    },
    get protectedDirty() {
      return !!(original?.study.dirty || original?.edited);
    },
    copyClass,
  };
}
