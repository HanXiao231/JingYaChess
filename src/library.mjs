import {tr} from "./language.mjs";
import { $, el, btn, dialog, ask, toast } from "./ui.mjs";
import { Study, fen } from "./game.mjs";
import { thumbnail, input } from "./books.mjs";
export function library(api) {
  const folded = new Set();
  const fresh = () => ({
    format: "jy1",
    items: [],
    folders: [],
    limit: 10,
    start: "board",
  });
  let db = fresh(),
    path = "",
    scope = "全部",
    q = "",
    page = 0,
    sort = "手动";
  const safe =
    (fn) =>
    async (...args) => {
      try {
        return await fn(...args);
      } catch (e) {
        toast(e.message);
      }
    };
  const save = () => desk.vault("library", JSON.stringify(db));
  function parse(raw) {
    const x = JSON.parse(raw);
    if (
      x.format !== "jy1" ||
      !Array.isArray(x.items) ||
      !x.items.every(
        (a) => a.book?.chapters?.length && typeof a.title === "string",
      )
    )
      throw Error("棋谱库格式无效");
    return x;
  }
  async function init() {
    try {
      path = await desk.vault("path");
    } catch {
      if (!(await ask("存储目录不可写", "请选择新的可写位置。", "选择目录")))
        throw Error("未选择目录");
      path = await desk.vault("choose");
      if (!path) throw Error("未选择目录");
    }
    const raw = await desk.vault("library");
    db = raw ? parse(raw) : fresh();
  }
  function add(book, title, folder = "", tags = "") {
    const id = crypto.randomUUID();
    book.id = id;
    book.title = title;
    const a = {
      id,
      title,
      folder,
      tags,
      book,
      versions: [],
      time: Date.now(),
      seen: Date.now(),
    };
    db.items.unshift(a);
    return a;
  }
  function details(title, old) {
    return dialog(
      "保存到本地棋谱库",
      '<label>教案名称<input type="text" id="bookTitle" maxlength="100"></label><div class="row">目录<select id="folder"></select></div><label>标签<input type="text" id="tags" placeholder="开局、初级、周六班"></label>',
      [
        ["取消"],
        [
          "保存",
          () => ({
            title: $("bookTitle").value.trim() || title,
            folder: $("folder").value,
            tags: $("tags").value,
          }),
          "primary",
        ],
      ],
      () => {
        $("bookTitle").value = title;
        $("tags").value = old?.tags || "";
        for (const f of ["", ...db.folders])
          $("folder").add(new Option(f || "默认目录", f));
        $("folder").value = old?.folder || "";
      },
    );
  }
  const store = safe(async () => {
    let b = api.snapshot(),
      old = db.items.find((a) => a.id === b.id && !a.deleted);
    const title =
      old?.title ||
      (b.title === "我的教案"
        ? b.chapters[0].pgn
            .match(/\[Event "([^"]+)"/)?.[1]
            ?.replace(/^\?$/, "我的教案")
        : b.title) ||
      "我的教案";
    const opts = await details(title, old);
    if (!opts) return;
    b = api.snapshot();
    const revision = api.revision();
    let a = old;
    if (a) {
      a.versions.unshift({ time: a.time, book: a.book });
      a.versions.length = Math.min(db.limit, a.versions.length);
      Object.assign(a, opts, { time: Date.now(), book: b });
      b.title = opts.title;
    } else a = add(b, opts.title, opts.folder, opts.tags);
    await save();
    if (!api.saved(a.id, a.title, revision))
      return toast("已保存教案快照，新增分析结果仍需保存");
    toast("已保存 " + a.title + " · " + b.chapters.length + " 章");
  });
  const close = () => $("modal").close();
  function open() {
    dialog(
      "本地棋谱库",
      '<div id="vault"><div id="filters"></div><div id="catalog"><div id="tools"></div><div id="cards"></div><div id="pages"></div></div></div>',
      [],
      () => {
        const query = el("input"),
          order = el("select");
        query.placeholder = tr("搜索名称、标签、棋手、赛事、开局");
        query.value = q;
        query.oninput = () => {
          q = query.value;
          page = 0;
          refresh();
        };
        for (const v of ["手动", "时间", "名称"]) order.add(new Option(tr(v), v));
        order.value = sort;
        order.onchange = () => {
          sort = order.value;
          refresh();
        };
        const run = (fn) => {
          close();
          setTimeout(safe(fn), 0);
        };
        $("tools").append(
          query,
          order,
          btn(tr("批量导入 PGN"), () => run(bulk)),
          btn(tr("备份与设置"), () => run(settings)),
        );
        function refresh() {
          const filters = $("filters");
          filters.replaceChildren();
          for (const f of [
            "全部",
            "最近",
            "收藏",
            "回收站",
            ...db.folders
              .sort()
              .filter(
                (f) =>
                  ![...folded].some((parent) => f.startsWith(parent + "/")),
              ),
          ]) {
            const b = btn(
              db.folders.includes(f) ? f.split("/").at(-1) : tr(f),
              () => {
                scope = f;
                page = 0;
                refresh();
              },
              scope === f ? "on" : "",
            );
            if (f === "全部" || db.folders.includes(f)) {
              b.ondragover = (e) => e.preventDefault();
              b.ondrop = safe(async (e) => {
                const a = db.items.find(
                  (x) => x.id === e.dataTransfer.getData("text"),
                );
                if (a) {
                  a.folder = f === "全部" ? "" : f;
                  await save();
                  refresh();
                }
              });
            }
            if (db.folders.includes(f))
              b.oncontextmenu = (e) => {
                e.preventDefault();
                run(async () => {
                  const raw = await input(
                    "重命名或移动目录 · 用 / 指定路径",
                    f,
                  );
                  const parts = raw
                    ? raw
                        .split("/")
                        .map((x) => x.trim())
                        .filter(Boolean)
                    : [];
                  const v = parts.join("/");
                  if (
                    v &&
                    !db.folders.includes(v) &&
                    !v.startsWith(f + "/") &&
                    !["全部", "最近", "收藏", "回收站"].includes(parts[0])
                  ) {
                    const rename = (n) =>
                      n === f || n.startsWith(f + "/")
                        ? v + n.slice(f.length)
                        : n;
                    db.folders = db.folders.map(rename);
                    folded.clear();
                    for (let i = 1; i < parts.length; i++) {
                      const path = parts.slice(0, i).join("/");
                      if (!db.folders.includes(path)) db.folders.push(path);
                    }
                    db.items.forEach((a) => {
                      if (!a.group) a.folder = rename(a.folder);
                    });
                    scope = v;
                    await save();
                  }
                  open();
                });
              };
            if (db.folders.includes(f)) {
              const row = el("div", "folderRow");
              b.title = f + " · 右键重命名或移动";
              const parent = db.folders.some((x) => x.startsWith(f + "/"));
              const toggle = btn(folded.has(f) ? "▸" : "▾", () => {
                if (folded.has(f)) folded.delete(f);
                else folded.add(f);
                refresh();
              });
              toggle.title = folded.has(f) ? "展开" : "收起";
              if (!parent) toggle.style.visibility = "hidden";
              row.style.paddingLeft =
                Math.min(68, 12 * (f.split("/").length - 1)) + "px";
              row.append(toggle, b);
              filters.append(row);
            } else filters.append(b);
          }
          filters.append(
            btn(tr("＋ 新建目录"), () =>
              run(async () => {
                const f = await input(
                  "目录名称 · 用 / 创建多级目录",
                  db.folders.includes(scope) ? scope + "/" : "",
                );
                if (f) {
                  let n = "";
                  for (const part of f
                    .split("/")
                    .map((s) => s.trim())
                    .filter(Boolean)) {
                    n += (n ? "/" : "") + part;
                    if (["全部", "最近", "收藏", "回收站"].includes(n)) break;
                    if (!db.folders.includes(n)) db.folders.push(n);
                  }
                  folded.clear();
                  scope = n;
                  await save();
                }
                open();
              }),
            ),
          );
          function restorePath(path) {
            let parent = "";
            for (const part of path.split("/").filter(Boolean)) {
              parent += (parent ? "/" : "") + part;
              if (!db.folders.includes(parent)) db.folders.push(parent);
            }
          }
          if (db.folders.includes(scope)) {
            const target = scope;
            const inside = (f) => f === target || f.startsWith(target + "/");
            filters.append(
              btn(tr("目录移入回收站"), () =>
                run(async () => {
                  const items = db.items.filter(
                    (a) => !a.deleted && inside(a.folder),
                  );
                  if (
                    await ask(
                      "移除所选目录及子目录",
                      "将同时移入 " +
                        items.length +
                        " 份教案，可在回收站恢复。",
                      "移入回收站",
                    )
                  ) {
                    const id = crypto.randomUUID();
                    (db.removedFolders ??= []).push({
                      id,
                      target,
                      paths: db.folders.filter(inside),
                    });
                    db.folders = db.folders.filter((f) => !inside(f));
                    for (const a of items) {
                      a.deleted = true;
                      a.group = id;
                    }
                    folded.clear();
                    scope = "回收站";
                    await save();
                  }
                  open();
                }),
              ),
            );
          }
          if (scope === "回收站")
            for (const group of db.removedFolders || []) {
              const restore = btn(
                "恢复目录 · " + group.target,
                safe(async () => {
                  for (const path of group.paths) restorePath(path);
                  for (const a of db.items)
                    if (a.group === group.id) {
                      a.deleted = false;
                      delete a.group;
                    }
                  db.removedFolders = db.removedFolders.filter(
                    (g) => g !== group,
                  );
                  folded.clear();
                  scope = group.target;
                  await save();
                  refresh();
                }),
              );
              restore.title = group.target + " · 同名目录会合并，保留各自教案";
              filters.append(restore);
            }
          const list = db.items.filter((a) => {
            if (!!a.deleted !== (scope === "回收站")) return false;
            if ((scope === "收藏" && !a.star) || (scope === "最近" && !a.seen))
              return false;
            if (
              db.folders.includes(scope) &&
              a.folder !== scope &&
              !a.folder.startsWith(scope + "/")
            )
              return false;
            return (
              !q ||
              [
                a.title,
                a.tags,
                a.folder,
                ...a.book.chapters.map(
                  (c) => c.name + " " + c.pgn.split("\n\n", 1)[0],
                ),
              ]
                .join(" ")
                .toLowerCase()
                .includes(q.toLowerCase())
            );
          });
          if (scope === "最近") list.sort((a, b) => b.seen - a.seen);
          else if (sort === "时间") list.sort((a, b) => b.time - a.time);
          else if (sort === "名称")
            list.sort((a, b) => a.title.localeCompare(b.title));
          const cards = $("cards");
          cards.replaceChildren();
          page = Math.max(0, Math.min(page, Math.ceil(list.length / 12) - 1));
          if (!list.length)
            cards.append(
              el(
                "p",
                "",
                "这里还没有匹配的教案。可在棋盘上方点击「存入棋谱库」，或批量导入 PGN。",
              ),
            );
          for (const a of list.slice(page * 12, page * 12 + 12)) {
            const row = el("div", "catalogRow"),
              info = el("div", "summary");
            info.append(
              el("strong", "", a.title),
              el(
                "small",
                "",
                a.book.chapters.length +
                  " 章 · " +
                  (a.folder || "默认目录") +
                  "　" +
                  a.tags,
              ),
              el("small", "", new Date(a.time).toLocaleString()),
            );
            row.append(thumbnail(a.book.chapters[a.book.index]), info);
            const action = (name, fn) =>
              row.append(
                btn(
                  name,
                  safe(async () => {
                    fn();
                    await save();
                    if ($("cards")) refresh();
                  }),
                ),
              );
            if (a.deleted)
              action("恢复", () => {
                restorePath(a.folder);
                delete a.group;
                a.deleted = false;
              });
            else {
              row.draggable = true;
              row.ondragstart = (e) => e.dataTransfer.setData("text", a.id);
              row.ondragover = (e) => e.preventDefault();
              row.ondrop = safe(async (e) => {
                const i = db.items.findIndex(
                  (x) => x.id === e.dataTransfer.getData("text"),
                );
                if (i < 0 || db.items[i] === a) return;
                const moved = db.items.splice(i, 1)[0];
                db.items.splice(db.items.indexOf(a), 0, moved);
                sort = "手动";
                order.value = sort;
                await save();
                refresh();
              });
              action(a.star ? "★" : "☆", () => (a.star = !a.star));
              action("打开", () => {
                api.add(structuredClone(a.book));
                a.seen = Date.now();
                close();
              });
              row.append(btn(tr("管理"), () => run(() => manage(a))));
            }
            cards.append(row);
          }
          $("pages").replaceChildren(
            btn(tr("上一页"), () => {
              page--;
              refresh();
            }),
            el("small", "", list.length + " 份 · 第 " + (page + 1) + " 页"),
            btn(tr("下一页"), () => {
              page++;
              refresh();
            }),
          );
        }
        refresh();
      },
    );
  }
  async function manage(a) {
    let selected;
    const v = await dialog(
      a.title,
      '<div id="versions"></div>',
      [
        ["返回"],
        ["改名 / 移动", "edit"],
        ["复制", "dup"],
        ["移入回收站", "trash"],
      ],
      () => {
        $("versions").append(
          el("strong", "", "历史版本 · 点击作为独立副本打开"),
        );
        for (const ver of a.versions)
          $("versions").append(
            btn(new Date(ver.time).toLocaleString(), () => {
              selected = ver;
              close();
            }),
          );
      },
    );
    if (selected) {
      const b = structuredClone(selected.book);
      delete b.id;
      api.add(b);
      return;
    }
    if (v === "edit") {
      const d = await details(a.title, a);
      if (d) {
        Object.assign(a, d);
        a.book.title = a.title;
      }
    }
    if (v === "dup")
      add(structuredClone(a.book), a.title + " 副本", a.folder, a.tags);
    if (v === "trash") a.deleted = true;
    await save();
    open();
  }
  async function settings() {
    const op = await dialog(
      "棋谱库设置",
      '<p id="where"></p><div class="row">启动<select id="startup"><option value="board">初始棋盘</option><option value="resume">上次会话</option><option value="home">棋谱库首页</option></select></div><div class="row">每份教案历史数量<input type="number" min="1" max="50" id="limit"></div>',
      [
        ["切换目录", "choose"],
        ["全库备份", "backup"],
        ["恢复备份", "restore"],
        ["完成", "done", "primary"],
      ],
      () => {
        $("where").textContent = path;
        $("startup").value = db.start;
        $("limit").value = db.limit;
      },
    );
    if (!op) return;
    db.start = $("startup").value;
    db.limit = Math.min(50, Math.max(1, Math.round(+$("limit").value) || 10));
    await save();
    if (op === "backup" && (await desk.vault("backup", JSON.stringify(db))))
      toast("全库备份已保存");
    if (op === "choose" && (await desk.vault("choose"))) {
      await init();
      scope = "全部";
    }
    if (op === "restore") {
      const raw = await desk.vault("restore");
      if (raw) {
        const candidate = parse(raw);
        if (
          await ask(
            "恢复备份",
            "将替换当前棋谱库。当前库会先保存到 safety.json，已打开的标签不受影响。",
            "恢复",
          )
        ) {
          await desk.vault("safety", JSON.stringify(db));
          db = candidate;
          await save();
          scope = "全部";
        }
      }
    }
    open();
  }
  async function bulk() {
    const picked = new Map();
    let chunk = await desk.vault("pgn"),
      offset = 0,
      filter = "";
    while (chunk) {
      let single;
      const action = await dialog(
        "分批读取 PGN · 从第 " + (offset + 1) + " 盘开始",
        '<div id="bulk"><input id="filter" placeholder="棋手、开局、比赛、日期、结果（空格分隔）"><div id="batch"></div></div>',
        [
          ["取消"],
          ["全选匹配", "all"],
          ...(chunk.more ? [["下一批", "next"]] : []),
          ["导入已选", "import", "primary"],
        ],
        () => {
          const redraw = () => {
            $("batch").replaceChildren();
            filter = $("filter").value;
            chunk.rows.forEach((raw, i) => {
              const tags = Object.fromEntries(
                [...raw.matchAll(/^\s*\[(\w+)\s+"([^"]*)"/gm)].map((m) => [
                  m[1],
                  m[2],
                ]),
              );
              const name =
                [
                  tags.White,
                  tags.Black,
                  tags.Event,
                  tags.Opening,
                  tags.Date,
                  tags.Result,
                ]
                  .filter(Boolean)
                  .join(" · ") || "第 " + (offset + i + 1) + " 盘";
              if (
                !filter
                  .toLowerCase()
                  .split(/\s+/)
                  .every((t) => name.toLowerCase().includes(t))
              )
                return;
              const row = el("label", "batchRow"),
                check = el("input");
              check.type = "checkbox";
              check.checked = picked.has(offset + i);
              check.onchange = () =>
                check.checked
                  ? picked.set(offset + i, { raw, name })
                  : picked.delete(offset + i);
              row.append(
                check,
                el("span", "", name),
                btn(tr("单开"), (e) => {
                  e.preventDefault();
                  single = { raw, name };
                  close();
                }),
              );
              $("batch").append(row);
            });
          };
          $("filter").value = filter;
          $("filter").oninput = redraw;
          redraw();
          $("actions").children[1].onclick = () => {
            for (const c of $("batch").querySelectorAll("input")) {
              c.checked = true;
              c.onchange();
            }
          };
        },
      );
      if (single) {
        api.add(asBook(single.raw, single.name));
        return;
      }
      if (action === "next") {
        offset += chunk.rows.length;
        chunk = await desk.vault("batch");
        continue;
      }
      if (action === "import") {
        let count = 0;
        for (const { raw, name } of picked.values())
          try {
            add(
              asBook(raw, name),
              name,
              db.folders.includes(scope) ? scope : "",
            );
            count++;
            if (count % 30 === 0) await new Promise((r) => setTimeout(r, 1));
          } catch {}
        await save();
        toast("已导入 " + count + " 盘，跳过 " + (picked.size - count) + " 盘");
      }
      break;
    }
  }
  function asBook(raw, title) {
    const s = Study.load(raw);
    return {
      title,
      index: 0,
      chapters: [{ name: title, pgn: s.pgn(), preview: fen(s.mainEnd.pos) }],
    };
  }
  async function archive(book) {
    const item=add(structuredClone(book),book.title);
    try{await save();book.id=item.id}
    catch(e){db.items=db.items.filter(x=>x!==item);throw e}
  }
  return { init, store, open, archive, start: () => db.start };
}
