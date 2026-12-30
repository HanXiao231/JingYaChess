import {
  invalidateReview,
  needsReview,
  sourceSquare,
  undoReview,
  pairAnswers,
  pageRange,
  scaled,
  report,
} from "./scan-review.mjs";
import {
  templates,
  scanFiles,
  readBoard,
  record,
  readHeader,
  readKey,
} from "./material.mjs";
import { button, t, esc, playBoard } from "./puzzle-editor.mjs";
import { parseBoardFen } from "chessops/fen";
import { arrangement } from "./recognize.mjs";
import { isEnglish } from "./language.mjs";

export async function store(single = false) {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open("JingYaScan", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("work");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return (value) =>
    new Promise((resolve, reject) => {
      const tx = db.transaction("work", value ? "readwrite" : "readonly"),
        s = tx.objectStore("work");
      const request = value ? s.put(value, "current") : s.get("current");
      tx.oncomplete = () => {
        if (single) db.close();
        resolve(request.result);
      };
      tx.onabort = () => reject(tx.error);
    });
}
function problem(r) {
  try {
    record(r);
    return "";
  } catch (e) {
    return e.message;
  }
}
function codes(r) {
  const board = r.fen.split(" ")[0];
  if (parseBoardFen(board).isErr) throw Error("Invalid FEN");
  return board
    .replaceAll("/", "")
    .replace(/\d/g, (n) => ".".repeat(+n))
    .split("")
    .map((c) => ({ code: c === "." ? "" : c }));
}
async function checkConflicts(rows) {
  const found = await desk.tactics({ op: "scanCheck", rows });
  const conflicts = found.flatMap((m, i) =>
    m && (!m.same || (m.tags || "") !== (rows[i].tags || "")) ? [i] : [],
  );
  found.forEach((x, i) => {
    if (x?.same) rows[i].choice = "skip";
  });
  if (!conflicts.length) return true;
  const d = document.createElement("dialog");
  d.style.cssText =
    "max-width:720px;max-height:80vh;overflow:auto;padding:22px";
  d.innerHTML =
    "<h2>" +
    t("核对同局同问", "Review matching questions") +
    "</h2>" +
    conflicts
      .map((i) => {
        const r = rows[i],
          m = found[i];
        return (
          "<p>#" +
          esc(r.number) +
          (m.batch == null
            ? t(" · 已有题库", " · Library")
            : t(" · 本批第 ", " · Batch row ") + (m.batch + 1) + t(" 题", "")) +
          " · " +
          esc(m.answer) +
          " → " +
          esc(r.answer) +
          "<br>" +
          esc(m.tags || "—") +
          " → " +
          esc(r.tags || "—") +
          ' <select data-review="' +
          i +
          '"><option value="defer">' +
          t("待处理", "Defer") +
          '</option><option value="skip">' +
          t("跳过", "Skip") +
          '</option><option value="keep">' +
          t("双留", "Keep both") +
          "</option>" +
          (m.same
            ? '<option value="merge">' +
              t("合并标签另存", "Merge tags into new copy") +
              "</option>"
            : "") +
          "</select></p>"
        );
      })
      .join("") +
    '<form method="dialog"><button value="cancel">' +
    t("取消", "Cancel") +
    '</button> <button value="ok">' +
    t("继续", "Continue") +
    "</button></form>";
  document.body.append(d);
  d.showModal();
  await new Promise((resolve) => (d.onclose = resolve));
  for (const select of d.querySelectorAll("select")) {
    const i = +select.dataset.review;
    rows[i].choice = select.value;
    rows[i].prior = found[i];
  }
  d.remove();
  return d.returnValue === "ok";
}
export async function materialDesk(refresh, onRemoved = () => {}) {
  const d = document.createElement("dialog");
  d.id = "materials";
  d.className = "studio";
  const get = (s) => d.querySelector(s);
  document.body.append(d);
  d.innerHTML =
    '<div class="heading bar081"><strong>' +
    t("教材录题", "Scan worksheets") +
    "</strong>" +
    button("files", t("添加文件", "Add files"), "primary") +
    button("folder", t("文件夹", "Folder")) +
    button("stop", t("停止", "Stop")) +
    '<div class="grow"></div>' +
    button("undo", t("撤销入库", "Undo import")) +
    button("close", "✕") +
    '</div><input hidden type="file" id="files091" multiple accept=".pdf,.zip,.docx,.pptx,.png,.jpg,.jpeg,.bmp,.webp"><input hidden type="file" id="folder091" webkitdirectory multiple><div class="work091"><section id="pages091"></section><section id="image091"></section><section id="review091"></section></div><div class="bar081 bottom091"><span id="report091"></span><div class="grow"></div>' +
    button("clear", t("清空草稿", "Clear drafts")) +
    button("all", t("勾选可重放题", "Select replayable")) +
    button("commit", t("确认入库", "Import selected"), "primary") +
    "</div>";
  d.showModal();
  d.inert = true;
  const msg = (s) => (get("#report091").textContent = s);
  let persist,
    state = { pages: [], p: 0, r: 0 },
    busy = false,
    stop = false,
    changed = false,
    mask = false,
    placing = false,
    timer,
    epoch = 0;
  const current = () => state.pages[state.p],
    row = () => current()?.rows[state.r];
  const all = () => state.pages.filter((p) => !p.skip).flatMap((p) => p.rows);
  const save = async () => {
    clearTimeout(timer);
    try {
      await persist?.(state);
    } catch {
      msg(t("草稿保存失败，请检查空间", "Draft save failed. Check storage."));
    }
  };
  function later() {
    clearTimeout(timer);
    timer = setTimeout(save, 400);
  }
  const userClose = () => {
    if (busy) {
      stop = true;
      return;
    }
    d.close();
  };
  d.oncancel = (e) => {
    e.preventDefault();
    userClose();
  };
  d.onclose = () => {
    save();
    d.remove();
    if (changed) refresh();
  };
  try {
    persist = await store();
    state = (await persist()) || state;
    await templates();
    for (const page of state.pages)
      for (const r of page.rows) {
        r.uncertain ??= [];
        if ((r.checked || r.reviewed) && problem(r)) invalidateReview(r);
      }
  } catch (e) {
    msg(e.message);
  }
  const field = (k, label, value) =>
    "<label>" +
    label +
    '<input data-k="' +
    k +
    '" value="' +
    esc(value) +
    '"></label>';
  function count() {
    const records = all();
    msg(
      t("页 / 题 / 已选　", "Pages / puzzles / selected  ") +
        [
          state.pages.length,
          records.length,
          records.filter((r) => r.checked).length,
        ].join(" / "),
    );
  }
  function showBoard() {
    const r = row();
    if (!r) return;
    const m = problem(r);
    const weak = r.uncertain || [];
    get("#confidence180").textContent = [
      r.score ? t("样式匹配 ", "Style match ") + r.score : "",
      parseFloat(r.score) < 75 ? t("匹配较弱", "Weak match") : "",
      r.hatch ? t("斜纹图", "Hatched print") : "",
      weak.length
        ? t("橙框 ", "Orange squares ") +
          weak.length +
          " · " +
          weak
            .slice(0, 8)
            .map((i) => sourceSquare(i, r.flip))
            .join(" ")
        : "",
      r.reviewed ? t("已逐题核对", "Reviewed individually") : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const verify = get("[data-do=verifyCell]");
    verify.hidden = !weak.length;
    if (weak.length)
      verify.textContent =
        t("确认格子 ", "Verify square ") + sourceSquare(weak[0], r.flip);
    get("#valid091").textContent =
      m || t("答案可合法重放，仍请核对原图", "Line legal. Check the original.");
    get("#valid091").className = m ? "bad091" : "ok091";
    const target = get("#board091");
    target.replaceChildren();
    try {
      codes(r);
      target.innerHTML = playBoard(r.fen, r.flip);
      Array.from(target.querySelectorAll("[data-index]")).forEach((el, i) => {
        if (weak.includes(i)) el.classList.add("weak091");
        if (i === weak[0]) el.classList.add("active180");
      });
    } catch {}
    get("#confirm091").disabled = !!m;
    if (m && (r.checked || r.reviewed)) invalidateReview(r);
    get("#confirm091").checked = !!r.checked;
    count();
  }
  function markBoxes() {
    const p = current();
    get("#paper091")
      .querySelectorAll("button")
      .forEach((b) => b.remove());
    const img = get("#paper091 img");
    if (!img.naturalWidth) return;
    for (const [i, r] of p.rows.entries()) {
      const { x, y, size } = r.box;
      const b = document.createElement("button");
      b.dataset.do = "pick:" + i;
      b.textContent = r.number || i + 1;
      b.className = i === state.r ? "picked091" : "";
      Object.assign(b.style, {
        left: (x / img.naturalWidth) * 100 + "%",
        top: (y / img.naturalHeight) * 100 + "%",
        width: (size / img.naturalWidth) * 100 + "%",
        height: (size / img.naturalHeight) * 100 + "%",
      });
      img.parentElement.append(b);
    }
  }
  function refreshIndex() {
    const p = current(),
      r = row();
    const sidebar = get("#pages091"),
      top = sidebar.scrollTop;
    get("#pages091").innerHTML =
      '<div class="bar081">' +
      button(
        "risk",
        mask ? t("显示全部", "Show all") : t("只看待核", "Needs review"),
      ) +
      "</div>" +
      state.pages
        .map(
          (page, i) =>
            '<div class="page091">' +
            button(
              "page:" + i,
              i +
                1 +
                " · " +
                (page.skip ? "⏭ " : "") +
                esc(page.source) +
                " · " +
                page.page,
              i === state.p ? "chosen" : "",
            ) +
            "<div>" +
            page.rows
              .map((a, j) =>
                mask && (page.skip || !needsReview(a))
                  ? ""
                  : button(
                      "jump:" + i + ":" + j,
                      (needsReview(a) ? "⚠ " : "✓ ") + esc(a.number || j + 1),
                      a === r ? "chosen" : "",
                    ),
              )
              .join("") +
            "</div></div>",
        )
        .join("") +
      button("report", t("查看报告", "Report")) +
      button("exportReport", t("导出核对表", "Export report")) +
      (p
        ? "<label>" +
          t("页序", "Pages") +
          '<input id="rangeSpec" style="width:100%" placeholder="2-5,8" value="' +
          (state.p + 1) +
          '"></label>' +
          button("range", t("跨页套框", "Apply layout")) +
          button("skipPages", t("跳过或恢复页", "Skip / restore")) +
          button("earlier", t("本题前移", "Move earlier")) +
          button("later", t("本题后移", "Move later"))
        : "");
    sidebar.scrollTop = top;
  }
  function render() {
    const p = current(),
      r = row(),
      n = ++epoch;
    placing = false;
    refreshIndex();
    if (!p) {
      get("#image091").innerHTML =
        "<h2>" +
        t("从教材录入战术题", "Build puzzles from teaching material") +
        "</h2><p>" +
        t(
          "添加 PDF、Word、PPTX、图片或图片 ZIP，也可粘贴截图。文件夹包含子目录。",
          "Choose PDF, DOCX, PPTX, images or an image ZIP. Paste screenshots or select a folder including subfolders.",
        ) +
        "</p><p>" +
        t(
          "自动识别棋盘和文字层后，可手动框选、改子、检查先手与答案。草稿和原图暂存本机，确认后才写入个人库。",
          "Review each board and line before importing. Original pages and drafts stay local until cleared.",
        ) +
        "</p>";
      get("#review091").replaceChildren();
      count();
      return;
    }
    get("#image091").innerHTML =
      '<div class="bar081">' +
      button("add", t("框选新增", "Draw box")) +
      button("crop", t("重框本题", "Reframe")) +
      button("remove", t("移除此题", "Remove")) +
      button("repeat", t("套到下一页", "Apply to next page")) +
      button("ocr", t("识别文字", "Read text")) +
      '</div><div id="paper091"><img draggable="false"></div>';
    const img = get("#paper091 img");
    img.onload = () => {
      if (epoch === n) markBoxes();
    };
    img.src = p.image;
    get("#review091").innerHTML = r
      ? '<div class="bar081">' +
        button("prev", "‹") +
        button("next", "›") +
        button("flip", t("切换盘底", "Flip orientation")) +
        '<select id="side091"><option value="w">' +
        t("白先", "White") +
        '</option><option value="b">' +
        t("黑先", "Black") +
        '</option></select></div><div id="board091"></div><div class="bar081"><select id="piece091">' +
        [...".KQRBNPkqrbnp"]
          .map(
            (c, i) =>
              '<option value="' +
              c +
              '">' +
              (i ? "♔♕♖♗♘♙♚♛♜♝♞♟"[i - 1] + " " + c : t("擦除", "Erase")) +
              "</option>",
          )
          .join("") +
        "</select><small>" +
        t(
          "选子后点格修改，橙框请核对",
          "Pick then click. Check orange squares.",
        ) +
        '</small></div><div class="bar081"><small id="confidence180"></small>' +
        button("verifyCell", t("确认格子", "Verify square")) +
        "</div>" +
        (p.skip
          ? t("此页不入库", "Page excluded")
          : r.ambiguous && !r.answer
            ? t("答案重号，请核对", "Ambiguous key")
            : "") +
        field("title", t("题干", "Prompt"), r.title || "") +
        field("number", t("题号", "No."), r.number) +
        field("tags", t("标签", "Tags"), r.tags) +
        field("fen", "FEN", r.fen) +
        field("answer", t("答案 SAN / UCI", "Answer SAN / UCI"), r.answer) +
        '<p id="valid091"></p><label><input type="checkbox" id="confirm091" style="width:auto;flex:none">' +
        t("已核对本题", "Reviewed") +
        "</label>" +
        button("review", t("确认并下一题", "Accept & next"), "primary")
      : "<p>" +
        t(
          "未检测到棋盘。可跳过此页或点击「框选新增」。",
          "No board detected. Skip this page or draw a box.",
        ) +
        "</p>";
    if (r) {
      get("#side091").value = r.fen.split(" ")[1] || "w";
      showBoard();
    }
    count();
  }
  function bitmap() {
    const img = get("#paper091 img"),
      canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext("2d").drawImage(img, 0, 0);
    return canvas;
  }
  function navigate(delta) {
    const list = all(),
      index = list.indexOf(row());
    const candidates =
      delta > 0 ? list.slice(index + 1) : list.slice(0, index).reverse();
    const a = mask
      ? candidates.find(needsReview) || list.find(needsReview)
      : candidates[0];
    if (!a) return;
    state.p = state.pages.findIndex((p) => p.rows.includes(a));
    state.r = current().rows.indexOf(a);
  }
  function revise(r) {
    r.edited = true;
    invalidateReview(r);
    get("#side091").value = r.fen.split(" ")[1] || "w";
    showBoard();
    refreshIndex();
    later();
  }
  d.oninput = (e) => {
    const r = row(),
      k = e.target.dataset.k;
    if (!r || busy) return;
    if (k) {
      r[k] = e.target.value;
      revise(r);
    }
    if (e.target.id === "side091") {
      r.fen = r.fen.replace(/ [wb] /, " " + e.target.value + " ");
      get("[data-k=fen]").value = r.fen;
      revise(r);
    }
    if (e.target.id === "confirm091") {
      r.reviewed = r.checked = e.target.checked;
      r.deferred = false;
      render();
      later();
    }
  };
  let first;
  function point(e) {
    const img = get("#paper091 img"),
      rect = img.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - rect.left) * img.naturalWidth) / rect.width),
      y: Math.round(((e.clientY - rect.top) * img.naturalHeight) / rect.height),
    };
  }
  d.onpointerdown = (e) => {
    if (!placing || !e.target.closest("#paper091")) return;
    e.preventDefault();
    first = point(e);
    d.setPointerCapture(e.pointerId);
  };
  d.onpointermove = (e) => {
    if (!first) return;
    const a = point(e),
      img = get("#paper091 img");
    let box = get("#frame091");
    if (!box) {
      box = document.createElement("div");
      box.id = "frame091";
      img.parentElement.append(box);
    }
    box.style.cssText =
      "left:" +
      (Math.min(first.x, a.x) * 100) / img.naturalWidth +
      "%;top:" +
      (Math.min(first.y, a.y) * 100) / img.naturalHeight +
      "%;width:" +
      (Math.max(Math.abs(first.x - a.x), Math.abs(first.y - a.y)) * 100) /
        img.naturalWidth +
      "%;aspect-ratio:1";
  };
  d.onpointercancel = () => {
    first = null;
    get("#frame091")?.remove();
  };
  d.onpointerup = (e) => {
    if (!first) return;
    const a = point(e),
      p = current(),
      c = bitmap(),
      x = Math.max(0, Math.min(first.x, a.x)),
      y = Math.max(0, Math.min(first.y, a.y)),
      size = Math.min(
        c.width - x,
        c.height - y,
        Math.max(Math.abs(first.x - a.x), Math.abs(first.y - a.y)),
      );
    first = null;
    get("#frame091")?.remove();
    if (size < 64) return msg(t("请框选完整棋盘", "Draw a larger square"));
    const old = placing === "crop" ? row() : null;
    const nr = readBoard(
      c,
      { x, y, size },
      {
        tags: old?.tags || "",
        side: old?.fen.split(" ")[1] || "w",
        number: old?.number || String(all().length + 1),
      },
      old?.answer,
    );
    nr.edited = true;
    nr.title = old?.title || "";
    if (old) p.rows[state.r] = nr;
    else p.rows.push(nr);
    p.rows.sort((a, b) =>
      Math.abs(a.box.y - b.box.y) < a.box.size * 0.3
        ? a.box.x - b.box.x
        : a.box.y - b.box.y,
    );
    state.r = p.rows.indexOf(nr);
    render();
    later();
  };
  const queue = [];
  let importing = false;
  async function start(files) {
    if (importing) {
      queue.push([...files]);
      return;
    }
    if (busy)
      return msg(
        t("请在当前操作完成后再添加", "Wait for the current operation"),
      );
    importing = true;
    try {
      await readFiles(files);
      while (queue.length && !stop) await readFiles(queue.shift());
    } finally {
      importing = false;
      queue.length = 0;
    }
  }
  async function readFiles(files) {
    const input = [...files].filter((f) =>
      /\.(pdf|docx|pptx|zip|png|jpe?g|webp|bmp)$/i.test(f.name),
    );
    if (!input.length) return;
    busy = true;
    stop = false;
    const from = state.pages.length;
    get(".work091").inert = true;
    let error;
    try {
      await scanFiles(
        input,
        async (page) => {
          const offset = all().length;
          page.rows.forEach((r, i) => {
            if (!r.number) r.number = String(offset + i + 1);
          });
          if (state.pages.length >= 100)
            throw Error(t("单批最多100页，请分批处理", "100 pages per batch"));
          state.pages.push(page);
          if (state.pages.length % 10 === 0) await save();
          msg(
            t("本机识别中 · ", "Scanning · ") +
              state.pages.length +
              " · " +
              page.source,
          );
        },
        () => stop,
      );
    } catch (e) {
      error = e.message;
    } finally {
      busy = false;
      get(".work091").inert = false;
      if (state.pages.length > from) {
        const next = state.pages.findIndex(
          (p, i) => i >= from && p.rows.length,
        );
        state.p = next < 0 ? from : next;
        state.r = 0;
      }
      render();
      await save();
      if (error) msg(error);
    }
  }
  for (const id of ["files091", "folder091"])
    get("#" + id).onchange = (e) => {
      const files = [...e.target.files];
      e.target.value = "";
      start(files);
    };
  d.onpaste = (e) => {
    if (e.clipboardData.files.length) {
      e.preventDefault();
      e.stopPropagation();
      start(e.clipboardData.files);
    }
  };
  d.onclick = async (e) => {
    const sq = e.target.closest("[data-index]");
    if (sq && !busy) {
      const r = row(),
        i = +sq.dataset.index ^ 56;
      const a = codes(r),
        value = get("#piece091").value;
      a[i].code = value === "." ? "" : value;
      r.fen = arrangement(a) + " " + r.fen.split(" ").slice(1).join(" ");
      r.uncertain = r.uncertain.filter((j) => j !== (r.flip ? 63 - i : i));
      get("[data-k=fen]").value = r.fen;
      revise(r);
      return;
    }
    const action = e.target.closest("[data-do]")?.dataset.do;
    if (!action) return;
    const [k, i, j] = action.split(":");
    if (k === "stop") {
      stop = true;
      return;
    }
    if (k === "close") return userClose();
    if (busy) return;
    const r = row(),
      p = current();
    try {
      switch (k) {
        case "files":
        case "folder":
          return get("#" + k + "091").click();
        case "risk":
          mask = !mask;
          if (mask && (!r || p.skip || !needsReview(r))) navigate(1);
          break;
        case "page":
          state.p = +i;
          state.r = 0;
          break;
        case "jump":
          state.p = +i;
          state.r = +j;
          break;
        case "pick":
          state.r = +i;
          break;
        case "add":
        case "crop":
          placing = k;
          get("#paper091").classList.add("drawing");
          return msg(
            t(
              "拖动框选棋盘，不含外侧坐标",
              "Drag over the board without outside coordinates",
            ),
          );
        case "remove":
          p.custom = true;
          if (r && confirm(t("移除草稿？", "Remove draft?"))) {
            p.rows.splice(state.r, 1);
            state.r = Math.max(0, state.r - 1);
          }
          break;
        case "exportReport":
          return await desk.save(
            "JingYaChess-review",
            "txt",
            report(state.pages, problem, isEnglish()),
            true,
          );
        case "earlier":
        case "later": {
          const dest = state.r + (k === "earlier" ? -1 : 1);
          if (!r || !p.rows[dest]) return;
          p.rows.splice(state.r, 1);
          p.rows.splice(dest, 0, r);
          state.r = dest;
          p.custom = true;
          break;
        }
        case "range":
        case "skipPages": {
          const skip = k === "skipPages",
            spec = get("#rangeSpec").value;
          const targets = pageRange(spec, state.pages.length).filter(
            (n) =>
              skip ||
              (n !== state.p &&
                !state.pages[n].skip &&
                !state.pages[n].custom &&
                !state.pages[n].rows.some((x) => x.checked || x.edited)),
          );
          if (!targets.length || (!skip && !p.rows.length))
            return msg(t("没有可套用的未修改页", "No eligible pages"));
          if (
            !confirm(
              (skip
                ? t("切换跳过状态", "Toggle exclusion")
                : t("用本页框替换未修改的草稿", "Replace unedited layouts")) +
                " · " +
                targets.map((n) => n + 1).join(", "),
            )
          )
            return;
          if (skip) {
            for (const n of targets) state.pages[n].skip = !state.pages[n].skip;
            break;
          }
          busy = true;
          stop = false;
          const source = get("#paper091 img"),
            w = source.naturalWidth,
            h = source.naturalHeight,
            changes = [];
          for (const n of targets) {
            if (stop) {
              busy = false;
              return;
            }
            const page = state.pages[n],
              img = new Image();
            img.src = page.image;
            await img.decode();
            const c = document.createElement("canvas");
            c.width = img.width;
            c.height = img.height;
            c.getContext("2d").drawImage(img, 0, 0);
            const rows = p.rows.map((v, i) => {
              const box = scaled(v.box, w, h, c.width, c.height),
                header = readHeader(page.text || [], box);
              return readBoard(c, box, {
                ...header,
                number: header.number || String(i + 1),
              });
            });
            changes.push({ page, rows });
          }
          busy = false;
          if (!stop)
            for (const change of changes) change.page.rows = change.rows;
          break;
        }
        case "repeat": {
          const next = state.pages[state.p + 1];
          if (
            !next ||
            next.skip ||
            next.custom ||
            next.rows.some((x) => x.edited || x.checked) ||
            !confirm(
              t(
                "将框应用到下一页，替换该页草稿？",
                "Replace the next page’s drafts using these boxes?",
              ),
            )
          )
            return;
          const img = new Image();
          img.src = next.image;
          await img.decode();
          const canvas = document.createElement("canvas");
          canvas.width = img.width;
          canvas.height = img.height;
          canvas.getContext("2d").drawImage(img, 0, 0);
          if (
            img.width !== get("#paper091 img").naturalWidth ||
            img.height !== get("#paper091 img").naturalHeight
          )
            throw Error(t("页面尺寸不同", "Page sizes differ"));
          next.rows = p.rows.map((v, i) =>
            readBoard(canvas, v.box, { number: String(i + 1), tags: v.tags }),
          );
          state.p++;
          state.r = 0;
          break;
        }
        case "verifyCell":
          if (r.uncertain?.length) {
            r.uncertain.shift();
            r.edited = true;
            showBoard();
            refreshIndex();
            later();
          }
          return;
        case "flip":
          r.fen =
            r.fen.split(" ")[0].split("").reverse().join("") +
            " " +
            r.fen.split(" ").slice(1).join(" ");
          r.flip = !r.flip;
          r.edited = true;
          invalidateReview(r);
          break;
        case "prev":
          navigate(-1);
          break;
        case "review":
          if (problem(r)) return msg(problem(r));
          r.reviewed = r.checked = true;
          r.deferred = false;
          navigate(1);
          break;
        case "next":
          navigate(1);
          break;
        case "all":
          if (
            !confirm(
              t(
                "合法重放不代表识别无误。已核对原图，勾选可重放题？",
                "Select replayable lines after checking the diagrams?",
              ),
            )
          )
            return;
          for (const x of all()) x.checked = !problem(x);
          break;
        case "clear":
          if (
            !confirm(
              t(
                "清空本机扫描草稿和暂存原图？不影响个人库。",
                "Clear scan drafts and images? Imported puzzles stay.",
              ),
            )
          )
            return;
          state = { pages: [], p: 0, r: 0 };
          break;
        case "commit": {
          const selected = state.pages
            .filter((page) => !page.skip)
            .flatMap((page) =>
              page.rows
                .filter((x) => x.checked && !problem(x))
                .map(({ fen, answer, number, tags, title }) => ({
                  title,
                  fen,
                  answer,
                  number,
                  tags,
                  source: page.source,
                  page: page.page,
                })),
            );
          if (!selected.length)
            return msg(t("请勾选已核对的题", "Review a puzzle first"));
          busy = true;
          let reviewed;
          try {
            reviewed = await checkConflicts(selected);
          } finally {
            busy = false;
          }
          if (!reviewed) return;
          if (
            !confirm(
              t("确认存入个人题库？ ", "Import into personal library? ") +
                selected.length,
            )
          )
            return;
          const chosen = all().filter((x) => x.checked && !problem(x));
          const pending = chosen.filter(needsReview).length;
          if (
            pending &&
            !confirm(
              t(
                "仍有 " + pending + " 道题待核。已逐一对照原图，确认入库？",
                "Check " +
                  pending +
                  " flagged puzzles against the originals. Confirm import?",
              ),
            )
          )
            return;
          busy = true;
          get(".work091").inert = true;
          const result = await desk.tactics({
            op: "scanBatch",
            rows: selected,
            details: true,
          });
          const ids = result.added;
          let inserted = 0;
          chosen.forEach((x, i) => {
            x.deferred = selected[i].choice === "defer";
            x.reviewed = !x.deferred;
            if (result.states[i]) x.importId = ids[inserted++];
            x.outcome = result.states[i]
              ? t("新增", "Added")
              : x.deferred
                ? t("待处理", "Deferred")
                : t("跳过", "Skipped");
          });
          changed = true;
          busy = false;
          get(".work091").inert = false;
          render();
          await save();
          return msg(
            t("新增 / 跳过　", "Added / skipped  ") +
              ids.length +
              " / " +
              (selected.length - ids.length),
          );
        }
        case "undo": {
          if (
            !confirm(
              t(
                "撤销最近一批录入？已修改、收藏或已使用的题将保留。",
                "Undo latest scan import? Edited, starred or used puzzles stay.",
              ),
            )
          )
            return;
          const courseIds = JSON.parse(
            localStorage.jyCourses094 || '{"courses":[]}',
          ).courses.flatMap((c) => c.units.flatMap((u) => u.sets.flat()));
          busy = true;
          get(".work091").inert = true;
          const result = await desk.tactics({
            op: "undoScan",
            courseIds,
            details: true,
          });
          undoReview(state.pages, result.removedIds);
          busy = false;
          get(".work091").inert = false;
          render();
          await save();
          if (result.removed) onRemoved();
          changed = true;
          return msg(
            t("撤销 / 保留　", "Removed / kept  ") +
              result.removed +
              " / " +
              result.kept,
          );
        }
        case "report":
          return alert(
            state.pages
              .map(
                (a) =>
                  a.source +
                  " · " +
                  a.page +
                  "\n" +
                  a.rows
                    .map(
                      (x) =>
                        "#" +
                        x.number +
                        " " +
                        (problem(x) ||
                          x.outcome ||
                          (needsReview(x) ? t("待核", "Pending") : "✓")) +
                        " · " +
                        x.uncertain.length +
                        t(" 格待核", " uncertain"),
                    )
                    .join("\n"),
              )
              .join("\n"),
          );
        case "ocr": {
          busy = true;
          msg(t("正在读取文字", "Reading text"));
          const lines = await desk.pageText(p.image);
          const keys = new Map();
          readKey(lines, keys);
          for (const v of p.rows) {
            const info = readHeader(lines, v.box);
            if (!v.checked && !v.edited) {
              if (info.title) v.title = info.title;
              if (info.tags) v.tags = info.tags;
              if (info.number) v.number = info.number;
              if (info.side)
                v.fen = v.fen.replace(/ [wb] /, " " + info.side + " ");
            }
          }
          pairAnswers(
            state.pages.filter((x) => x.source === p.source),
            keys,
          );
          busy = false;
          break;
        }
        default:
          return;
      }
      render();
      later();
    } catch (err) {
      busy = false;
      get(".work091").inert = false;
      msg(err.message);
    }
  };
  render();
  d.inert = false;
}
