import DOMPurify from "dompurify";
import { tr, isEnglish } from "./language.mjs";
import { $, el, btn, toast, dialog, ask } from "./ui.mjs";
import { Study, fen, readFen, makeFen } from "./game.mjs";
import {
  nodes,
  pathOf,
  atPath,
  packPosition,
  unpackPosition,
} from "./lesson.mjs";
import { render as picture } from "./picture.mjs";
import { piece } from "./pieces.mjs";
import { library } from "./library.mjs";
const clean = (html) =>
  DOMPurify.sanitize(String(html || ""), {
    ALLOWED_TAGS: [
      "div",
      "p",
      "b",
      "strong",
      "em",
      "i",
      "u",
      "font",
      "br",
      "h2",
      "ul",
      "li",
      "ol",
      "img",
      "span",
    ],
    ALLOWED_ATTR: ["color", "size", "src"],
    ALLOWED_URI_REGEXP: /^data:image\/(png|jpeg|webp);base64,/i,
  });
const fresh = () => ({
  title: "我的教案",
  index: 0,
  chapters: [{ name: "第 1 章", pgn: new Study().pgn() }],
});
const clone = structuredClone;
export function thumbnail(c) {
  const box = el("div", "thumb");
  try {
    const b = readFen(
      c.preview ||
        c.pgn.match(/\[FEN "([^"]+)"/)?.[1] ||
        fen(new Study().root.pos),
    ).board;
    for (let i = 0; i < 64; i++) {
      const sq = el("div", ((i % 8) + (i >> 3)) % 2 ? "brown" : "");
      const p = b.get(i ^ 56);
      if (p) sq.innerHTML = piece(p);
      box.append(sq);
    }
  } catch {}
  return box;
}
function hydrate(c) {
  const s = Study.load(c.pgn);
  if (Array.isArray(c.choices)) {
    let i = 0;
    for (const n of nodes(s))
      if (n.children.length > 1) {
        const j = c.choices[i++];
        if (Number.isInteger(j) && j >= 0 && j < n.children.length)
          n.choice = n.children[j];
      }
  }
  s.go(atPath(s, c.path || []) || s.root);
  s.dirty = !!c.dirty;
  const pos = c.draft ? unpackPosition(c.draft) : null;
  return {
    s,
    d: pos ? readFen(pos.fen) : null,
    l: pos?.layer,
    e: !!c.edited,
    f: !!c.flip,
  };
}
function validate(b) {
  if (
    !b ||
    typeof b.title !== "string" ||
    !Array.isArray(b.chapters) ||
    !Number.isInteger(b.index) ||
    !b.chapters[b.index]
  )
    throw Error("教案目录无效");
  for (const c of b.chapters) {
    hydrate(c);
    c.html = clean(c.html);
  }
  return b;
}
export const input = async (title, initial = "") =>
  dialog(
    title,
    '<input type="text" id="field" maxlength="100">',
    [["取消"], ["确定", () => $("field").value.trim(), "primary"]],
    () => ($("field").value = initial),
  );
export function books(api) {
  let tabs = [fresh()],
    i = 0,
    timer,
    ready = false,
    busy = false,
    previous = "",
    switching = false;
  const current = () => tabs[i],
    chapter = () => current().chapters[current().index];
  const changed = (b) =>
    b.modified || b.chapters.some((c) => c.dirty || c.edited);
  const data = () => {
    const v = api.read();
    return {
      pgn: v.s.pgn(),
      preview: v.d ? makeFen(v.d) : fen(v.s.at.pos),
      path: pathOf(v.s.at),
      choices: [...nodes(v.s)]
        .filter((n) => n.children.length > 1)
        .map((n) => Math.max(0, n.children.indexOf(n.choice))),
      flip: v.f,
      edited: v.e,
      dirty: v.s.dirty,
      draft: v.d ? packPosition(makeFen(v.d), v.l) : null,
    };
  };
  function capture() {
    if (api.room.teaching || switching) return;
    Object.assign(chapter(), data());
  }
  function info() {
    const b = current();
    $("chapters").textContent =
      tr("章节") + " " + (b.index + 1) + " / " + b.chapters.length + " ▾";
    $("chapters").title = chapter().name;
    $("classCh").textContent = b.index + 1 + " / " + b.chapters.length;
    $("classCh").title = chapter().name;
    $("files").replaceChildren();
    tabs.forEach((t, n) => {
      const tab = el("div", n === i ? "activeFile" : "");
      const title =
        t.title === "我的教案"
          ? t.chapters[0].pgn.match(/\[Event "([^"]+)"/)?.[1] || "?"
          : t.title;
      tab.append(
        btn(
          (changed(t) ? "• " : "") + (title === "?" ? tr("未命名棋局") : title),
          () => activate(n),
        ),
        btn("×", () => remove(n)),
      );
      tab.title = title;
      $("files").append(tab);
    });
    $("files").append(btn("＋", () => add(fresh())));
    $("files").children[i]?.scrollIntoView({
      inline: "nearest",
      block: "nearest",
    });
  }
  function flush(cleanExit = false) {
    if (!ready || switching) return;
    try {
      capture();
      const text = JSON.stringify({ tabs, i, clean: cleanExit });
      if (text !== previous) {
        if (!desk.recovery(text)) throw Error("恢复副本写入失败，请导出教案");
        previous = text;
        info();
      }
    } catch (e) {
      toast(e.message);
    }
  }
  function trigger() {
    if (!ready || api.room.teaching || switching) return;
    clearTimeout(timer);
    timer = setTimeout(flush, 650);
  }
  function show() {
    const v = hydrate(chapter());
    switching = true;
    try {
      api.set(v);
    } finally {
      switching = false;
    }
    info();
    trigger();
  }
  async function activate(n, index = tabs[n].index) {
    if (busy) return;
    busy = true;
    const teaching = api.room.teaching;
    try {
      if (teaching) {
        await api.room.exit(true);
        if (api.room.teaching) return;
      }
      capture();
      i = n;
      current().index = index;
      show();
      if (teaching) {
        flush();
        await api.room.enter();
      }
    } catch (e) {
      toast(e.message);
    } finally {
      busy = false;
    }
  }
  async function remove(n) {
    capture();
    if (
      changed(tabs[n]) &&
      !(await ask(
        "关闭标签",
        "未保存的章节和讲义将被移除。请先存入棋谱库。",
        "放弃并关闭",
      ))
    )
      return;
    tabs.splice(n, 1);
    if (!tabs.length) tabs.push(fresh());
    i = Math.min(tabs.length - 1, i - (n < i ? 1 : 0));
    show();
  }
  const sources = new WeakMap();
  function add(book) {
    validate(book);
    capture();
    tabs.push(book);
    i = tabs.length - 1;
    show();
  }
  function useStudy(s) {
    const b = fresh();
    b.chapters[0].pgn = s.pgn();
    b.chapters[0].name = s.name;
    add(b);
  }
  function snapshot() {
    capture();
    const b = clone(current());
    delete b.modified;
    for (const c of b.chapters) {
      delete c.dirty;
      delete c.edited;
    }
    return b;
  }
  function saved(id, title, revision) {
    if (id) current().id = id;
    current().title = title;
    if (revision !== api.revision()) {
      info();
      return false;
    }
    current().modified = false;
    for (const c of current().chapters) {
      c.edited = false;
      c.dirty = false;
    }
    api.clean();
    info();
    trigger();
    return true;
  }
  const lib = library({
    add,
    snapshot,
    saved,
    current,
    revision: api.revision,
  });
  $("library").onclick = lib.open;
  $("store").onclick = lib.store;
  $("bookSave").onclick = async () => {
    if (api.room.teaching) return toast("请退出课堂后再导出完整教案");
    try {
      const b = snapshot(),
        revision = api.revision();
      if (
        await desk.save(b.title, "jyq", JSON.stringify({ version: 1, book: b }))
      ) {
        toast(
          saved(null, b.title, revision)
            ? "完整教案已另存"
            : "已另存教案快照，新增分析结果仍需保存",
        );
      }
    } catch (e) {
      toast(e.message);
    }
  };
  const classTools = el("div", "classChapters");
  for (const [id, name, fn] of [
    ["prevCh", "‹", () => step(-1)],
    ["classCh", "章节", directory],
    ["nextCh", "›", () => step(1)],
  ]) {
    const b = btn(name, fn);
    b.id = id;
    classTools.append(b);
  }
  $("classBar").prepend(classTools);
  function step(d) {
    const target = current().index + d;
    if (current().chapters[target]) activate(i, target);
    else toast(d < 0 ? "已经是第一章" : "已经是最后一章");
  }
  async function directory() {
    capture();
    const b = current(),
      cs = b.chapters;
    const action = await dialog(
      "章节目录",
      '<div id="chapterList"></div>',
      api.room.teaching
        ? []
        : [
            ["重置全课", "reset"],
            ["从其他标签添加", "import"],
            ["复制本章", "copy"],
            ["添加章节", "add", "primary"],
          ],
      () => {
        // Render only the current page of thumbnails for large PGN collections.
        const limit = 30,
          list = $("chapterList");
        let page = Math.floor(b.index / limit);
        function draw() {
          list.replaceChildren();
          if (cs.length > limit) {
            const bar = el("div", "row"),
              input = el("input");
            input.type = "number";
            input.min = "1";
            input.max = String(cs.length);
            input.value = String(page * limit + 1);
            input.setAttribute(
              "aria-label",
              isEnglish() ? "Game number" : "盘号",
            );
            input.id = "chapterNumber";
            input.style.width = "90px";
            const prev = btn("‹", () => {
                page--;
                draw();
              }),
              next = btn("›", () => {
                page++;
                draw();
              });
            prev.disabled = page === 0;
            next.disabled = (page + 1) * limit >= cs.length;
            const jump = btn(isEnglish() ? "Go to game" : "跳转", () => {
              if (!input.value || !input.checkValidity())
                return input.reportValidity();
              $("modal").close();
              void activate(i, Number(input.value) - 1);
            });
            bar.append(
              prev,
              document.createTextNode(
                page + 1 + " / " + Math.ceil(cs.length / limit),
              ),
              next,
              input,
              jump,
            );
            list.append(bar);
          }
          $("content").scrollTop = 0;
          cs.slice(page * limit, page * limit + limit).forEach((c, k) => {
            const j = page * limit + k;
            const row = el(
              "div",
              "chapterRow" + (b.index === j ? " chosen" : ""),
            );
            const act = (type) => {
              $("modal").close();
              queueMicrotask(() => handle(type, j));
            };
            const label = btn(j + 1 + "  " + c.name, () => act("go"));
            label.prepend(thumbnail(c));
            row.append(label);
            if (!api.room.teaching)
              for (const [title, key] of [
                ["改名", "name"],
                ["↑", "up"],
                ["重置", "reset"],
                ["删除", "del"],
              ])
                row.append(btn(title, () => act(key)));
            list.append(row);
          });
        }
        draw();
      },
    );
    if (!action) return;
    if (action === "import") {
      if (tabs.length === 1) return toast("请先打开另一个棋谱或教案标签");
      let selected;
      await dialog(
        "选取章节 · 原标签保持不变",
        '<div id="other"></div>',
        [],
        () => {
          tabs.forEach((t, k) => {
            if (k !== i)
              t.chapters.forEach((c) => {
                const b = btn(
                  t.title + " · " + c.name,
                  () => {
                    selected = c;
                    $("modal").close();
                  },
                  "chapterRow",
                );
                b.prepend(thumbnail(c));
                $("other").append(b);
              });
          });
        },
      );
      if (!selected) return;
      cs.push(clone(selected));
      b.index = cs.length - 1;
    } else if (action === "reset")
      cs.forEach((c) => {
        c.path = [];
        c.choices = [];
      });
    else {
      const c = action === "copy" ? clone(chapter()) : fresh().chapters[0];
      c.name =
        action === "copy" ? c.name + " 副本" : "第 " + (cs.length + 1) + " 章";
      cs.push(c);
      b.index = cs.length - 1;
    }
    b.modified = true;
    show();
    async function handle(type, j) {
      if (type === "go") return activate(i, j);
      if (type === "name") {
        const name = await input("章节名称", cs[j].name);
        if (!name) return;
        cs[j].name = name;
      }
      if (type === "up" && j) {
        const cur = chapter();
        cs.splice(j - 1, 0, cs.splice(j, 1)[0]);
        b.index = cs.indexOf(cur);
      }
      if (type === "reset") {
        cs[j].path = [];
        cs[j].choices = [];
      }
      if (type === "del") {
        if (cs.length === 1) return toast("至少保留一个章节");
        if (
          !(await ask(
            "删除章节",
            "确定删除这一章？请先导出教案保留副本。",
            "删除",
          ))
        )
          return;
        cs.splice(j, 1);
        b.index = Math.min(b.index - (j < b.index ? 1 : 0), cs.length - 1);
      }
      b.modified = true;
      show();
    }
  }
  $("chapters").onclick = directory;
  $("notes").onclick = async () => {
    const c = chapter(),
      { s, d, l, f } = api.read(),
      n = s.at;
    const result = await dialog(
      "章节讲义与棋步注释",
      `<div id="writer">
    <div id="format"></div><div id="rich" contenteditable="true"></div>
    <label>教师备注 · 全屏教学隐藏<textarea id="private"></textarea></label>
    <label>当前棋步注释 · 随 PGN 导出<textarea id="public"></textarea></label>
    <div class="row">棋步评价<select id="nag"><option>无</option><option>!</option><option>?</option><option>!!</option><option>??</option><option>!?</option><option>?!</option></select></div></div>`,
      [["取消"], ["应用到本章", true, "primary"]],
      () => {
        $("rich").innerHTML = clean(c.html);
        $("private").value = c.private || "";
        $("public").value = (
          (n.parent ? n.data.comments : s.comments) || []
        ).join("\n");
        $("nag").disabled = !n.parent;
        $("nag").selectedIndex = n.data.nags?.find((v) => v > 0 && v <= 6) || 0;
        let selection;
        const remember = () => {
          const sel = getSelection();
          if (sel.rangeCount && $("rich").contains(sel.anchorNode))
            selection = sel.getRangeAt(0).cloneRange();
        };
        $("rich").onkeyup = $("rich").onmouseup = $("rich").oninput = remember;
        $("rich").onpaste = (e) => {
          e.preventDefault();
          document.execCommand(
            "insertText",
            false,
            e.clipboardData.getData("text/plain"),
          );
        };
        $("rich").ondrop = (e) => e.preventDefault();
        function command(key, value) {
          $("rich").focus();
          if (selection) {
            getSelection().removeAllRanges();
            getSelection().addRange(selection);
          }
          document.execCommand(key, false, value);
          remember();
        }
        for (const [name, key, val] of [
          ["标题", "formatBlock", "h2"],
          ["正文", "formatBlock", "p"],
          ["加粗", "bold"],
          ["列表", "insertUnorderedList"],
          ["大字", "fontSize", 6],
          ["小字", "fontSize", 3],
          ["强调", "foreColor", "#eca759"],
          ["还原", "removeFormat"],
        ]) {
          const b = btn(name, () => command(key, val));
          b.onmousedown = (e) => e.preventDefault();
          $("format").append(b);
        }
        const img = el("input");
        img.type = "file";
        img.accept = "image/png,image/jpeg,image/webp";
        img.onchange = () => {
          const file = img.files[0];
          if (!file) return;
          if (file.size > 5000000) return alert("请使用 5 MB 以下的图片");
          const r = new FileReader();
          r.onload = () => command("insertImage", r.result);
          r.readAsDataURL(file);
        };
        $("format").append(
          btn(tr("图片"), () => img.click()),
          btn(tr("局面图"), async () =>
            command(
              "insertImage",
              await picture(d || n.pos, l, {
                size: 800,
                flip: f,
                coords: true,
                marks: true,
                ink: true,
              }),
            ),
          ),
        );
      },
    );
    if (!result) return;
    c.html = clean($("rich").innerHTML);
    c.private = $("private").value;
    const comment = $("public").value.trim();
    if (n.parent) {
      n.data.comments = comment ? [comment] : undefined;
      const nag = $("nag").selectedIndex;
      n.data.nags = [
        ...(nag ? [nag] : []),
        ...(n.data.nags || []).filter((v) => v > 6),
      ];
    } else s.comments = comment ? [comment] : undefined;
    s.dirty = current().modified = true;
    api.render();
    flush();
    toast("已应用。请存入棋谱库或导出完整教案");
  };
  async function boot(openingFile = false) {
    try {
      await lib.init();
      const saved = JSON.parse((await desk.vault("session")) || "null");
      if (saved?.tabs?.length && (!saved.clean || lib.start() === "resume")) {
        if (
          saved.clean ||
          (await ask(
            "发现未正常退出的会话",
            "恢复上次的标签页、章节与备课修改？",
            "恢复",
          ))
        ) {
          saved.tabs.forEach(validate);
          tabs = saved.tabs;
          i = saved.i;
          show();
        }
      }
      ready = true;
      info();
      flush();
      window.addEventListener("blur", () => flush());
      if (!openingFile && lib.start() === "home" && (!saved || saved.clean))
        lib.open();
      return true;
    } catch (e) {
      toast("恢复失败，已暂停写入。" + e.message);
      return false;
    }
  }
  window.addEventListener("unload", () => flush(true));
  $("chapters").title = tr("章节目录");
  window.addEventListener("preferences", () => {
    if (ready) info();
  });
  return {
    boot,
    findSource(key) {
      return tabs.find((t) => sources.get(t) === key);
    },
    async focusSource(book) {
      if (tabs.includes(book)) await activate(tabs.indexOf(book));
    },
    async importBook(book, key, { focus, archive, lesson }) {
      if (!ready || busy || api.room.teaching)
        throw Error("请在备课界面导入 / Import in preparation mode");
      if (lesson) validate(book);
      else hydrate(book.chapters[book.index]);
      capture();
      tabs.push(book);
      sources.set(book, key);
      if (focus) {
        i = tabs.length - 1;
        show();
      } else {
        info();
        trigger();
      }
      if (archive) {
        try {
          await lib.archive(book);
          trigger();
        } catch (e) {
          throw Error(
            (isEnglish()
              ? "Opened, but library save failed: "
              : "已打开，自动存入棋谱库失败：") + e.message,
          );
        }
      }
    },
    link: {
      current,
      chapter,
      capture,
      read: api.read,
      select: (index) => activate(i, index),
      touch() {
        api.bump();
        current().modified = true;
        api.render();
        info();
        flush();
      },
    },
    trigger,
    flush,
    useStudy,
    fromImage(fenText, pos, flip) {
      const b = fresh(),
        c = b.chapters[0],
        s = pos ? new Study(pos) : new Study();
      s.headers.set("Event", "截图局面");
      c.name = "截图局面";
      c.pgn = s.pgn();
      c.flip = flip;
      if (!pos) {
        c.draft = packPosition(fenText, { shapes: [], ink: [] });
        c.edited = true;
      } else c.dirty = true;
      add(b);
    },
    add,
    dirty: () =>
      tabs.some((t, n) => n !== i && changed(t)) ||
      current().modified ||
      current().chapters.some((c) => c !== chapter() && (c.dirty || c.edited)),
    handout(target) {
      if (chapter().html) {
        const block = el("div", "richView");
        block.innerHTML = clean(chapter().html);
        if (!api.read().s.at.lesson?.note) target.prepend(block);
        else target.append(block);
      }
    },
    open: (text) => {
      const v = JSON.parse(text);
      if (v.version !== 1) throw Error("教案版本未知");
      delete v.book.id;
      add(v.book);
    },
  };
}
