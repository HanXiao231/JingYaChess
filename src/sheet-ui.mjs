import { exchange, readSheet } from "./exchange.mjs";
import { lecture } from "./lecture.mjs";
import { caption } from "./topics.cjs";
import { pageImage } from "./page-image.mjs";
import { recognize } from "./template.mjs";
import { word } from "./word.mjs";
import { layout, diagram, printable, presets, papers } from "./worksheet.mjs";
import { isEnglish } from "./language.mjs";
import { esc, t } from "./puzzle-editor.mjs";
const printCss = `
.jyPaper{position:relative;background:white;color:#202625;font:3.5mm/1.25 Arial,"Microsoft YaHei",sans-serif;print-color-adjust:exact;break-after:page;text-align:left}
.jyPaper:last-child{break-after:auto}
.jyPaper *{box-sizing:border-box;letter-spacing:normal}
.jyPaper .cut{position:absolute;border:0;border-left:.22mm dashed #888;border-top:.22mm dashed #888}
.jyPaper .slot{position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.jyPaper .slot>svg{flex:none;display:block}.jyPaper .head>div{flex:none}
.jyPaper .line{height:5mm;border-bottom:.2mm solid #777;width:88%;flex:none}
.jyPaper .cap{font-size:3.4mm;font-weight:600;line-height:5.5mm;white-space:nowrap}
.jyPaper .head{position:absolute;display:flex;align-items:center;justify-content:space-between;white-space:nowrap}
.jyPaper .answer{font:3.3mm/1.3 Arial,"Microsoft YaHei",sans-serif;overflow-wrap:anywhere;width:100%}
`;
function labels(items, o) {
  return {
    fields: o.teacher
      ? t("教师答案", "Teacher key")
      : o.fields
        ? t(
            "姓名 __________　日期 __________",
            "Name __________ Date __________",
          )
        : "",
    cells: items.map((item, i) => ({
      title:
        String(i + 1).padStart(2, "0") +
        "　" +
        (o.side
          ? item.black
            ? t(item.label ? "黑先" : "黑方先走", "Black to move")
            : t(item.label ? "白先" : "白方先走", "White to move")
          : "") +
        (item.label ? (o.side && isEnglish() ? " · " : "") + item.label : ""),
      prompt: o.prompts ? item.prompts.filter(Boolean).join(" · ") : "",
      answer: o.teacher
        ? item.answers.map((a) => a || t("待补答案", "No solution")).join(" · ")
        : "",
    })),
  };
}
function pageHtml(items, o, l, i) {
  const text = labels(items, o);
  const { width, height, margin, header } = l;
  const box = (x, y, w, h) =>
    "left:" + x + "mm;top:" + y + "mm;width:" + w + "mm;height:" + h + "mm";
  let html =
    '<div class="jyPaper" style="width:' +
    width +
    "mm;height:" +
    height +
    'mm">';
  if (l.cutX) html += '<div class="cut" style="left:50%;height:100%"></div>';
  if (l.cutY) html += '<div class="cut" style="top:50%;width:100%"></div>';
  for (const copy of l.pages[i]) {
    const { x, y, w, h } = copy;
    html +=
      '<div class="head" style="' +
      box(x + margin, y + margin, w - 2 * margin, header) +
      (o.stack
        ? ";flex-direction:column;justify-content:space-evenly;color:#234849"
        : "") +
      '"><div style="font-weight:700;font-size:5mm">' +
      esc(o.title) +
      "</div><div>" +
      esc(text.fields) +
      "</div></div>";
    for (const cell of copy.cells) {
      const item = items[cell.index],
        label = text.cells[cell.index],
        answer = esc(label.answer);
      const size = l.size * (o.coords ? 546 / 512 : 1);
      html +=
        '<div class="slot" style="' +
        box(cell.x, cell.y, cell.w, cell.h) +
        '"><div class="cap">' +
        esc(label.title) +
        "</div>" +
        (label.prompt
          ? '<div class="answer">' + esc(label.prompt) + "</div>"
          : "") +
        diagram(item, o).replace(
          "<svg ",
          '<svg style="width:' + size + "mm;height:" + size + 'mm" ',
        ) +
        (o.teacher
          ? '<div class="answer">' + answer + "</div>"
          : '<div class="line"></div>'.repeat(o.lines)) +
        "</div>";
    }
    if (l.footer)
      html +=
        '<div style="position:absolute;text-align:center;font-size:2.7mm;' +
        box(x, y + h - margin - l.footer + 1, w, 4) +
        '">' +
        (i + 1) +
        " / " +
        l.pages.length +
        "</div>";
  }
  return html + "</div>";
}
export async function openSheet(ids, selected, supplied, saved) {
  const en = isEnglish();
  let rows = structuredClone(supplied || []);
  if (ids.length > 200)
    return alert(t("请每次选择至多 200 题", "Select up to 200 puzzles"));
  if (!ids.length && selected) rows = [selected];
  for (let page = 0; page < Math.ceil(ids.length / 24); page++)
    rows.push(...(await desk.tactics({ category: "basket", ids, page })).rows);
  if (!saved && (!rows.length || (ids.length && rows.length !== ids.length)))
    return alert(t("请检查题篮中的题目", "Check the basket"));
  const defaults = {
    ...presets.classic,
    stack: false,
    prompts: true,
    width: 210,
    height: 297,
    breaks: [],
    center: false,
    light: "#ffffff",
    style: 0,
    side: true,
    coords: true,
    fields: true,
    labelMode: "auto",
    orientation: "white",
    title: t("国际象棋练习", "Chess practice"),
    dark: "#c8cccd",
    copies: 1,
    size: 0,
    landscape: false,
  };
  let o = {
    ...defaults,
    ...JSON.parse(localStorage.getItem("jyPrint1") || "{}"),
    teacher: false,
  };

  if (saved) {
    const result = readSheet(saved, defaults);
    rows = result.rows;
    o = result.options;
  }
  const shelf = JSON.parse(localStorage.getItem("jyShelf090") || "[]");
  let simple = false,
    step = 0;
  const d = document.createElement("dialog");
  d.id = "sheet090";
  document.body.append(d);
  d.showModal();
  d.addEventListener("close", () => {
    observer.disconnect();
    d.remove();
  });
  const find = (s) => d.querySelector(s);
  let index = 0,
    l,
    items;
  const btn = (a, label) =>
    '<button data-sheet="' + a + '">' + label + "</button>";
  const field = (k, label, options) =>
    "<label>" +
    label +
    (Array.isArray(options)
      ? '<select data-key="' +
        k +
        '">' +
        options
          .map(
            ([v, n]) =>
              '<option value="' +
              esc(v) +
              '" ' +
              (String(o[k]) === String(v) ? "selected" : "") +
              ">" +
              n +
              "</option>",
          )
          .join("") +
        "</select>"
      : '<input data-key="' +
        k +
        '" type="' +
        options +
        '" ' +
        (options === "checkbox"
          ? o[k]
            ? "checked"
            : ""
          : 'value="' + esc(o[k]) + '"') +
        ">") +
    "</label>";
  function render() {
    d.innerHTML =
      "<style>" +
      printCss +
      `
 #sheet090{position:fixed;width:96vw;max-width:1500px;height:88vh;max-height:90vh;padding:0;background:#20272d;color:#eef4f2;border:1px solid #50595e;border-radius:12px}
 #sheet090[open]{display:grid;grid-template-rows:auto 1fr auto}
 #sheet090 .tools details{margin-bottom:12px;background:#2c363f;border-radius:6px;padding:6px}
#sheet090 summary{cursor:pointer;padding:6px;color:#a3e3ca}
#sheet090 .tools .wide{width:100%!important;margin-bottom:6px}
#sheet090 .tools .order button{padding:3px 5px}
#sheet090 .tools .order{font-size:12px}
#sheet090 .strip{display:flex;align-items:center;gap:5px;padding:9px;flex-wrap:wrap}
 #sheet090 .columns{display:grid;grid-template-columns:150px 1fr 224px;min-height:0}
 #sheet090 .tools{padding:10px;overflow:auto}
 #sheet090 .tools label,#sheet090 .order{display:flex;justify-content:space-between;align-items:center;gap:2px;margin-bottom:6px}
 #sheet090 .tools input:not([type=checkbox]),#sheet090 .tools select{width:108px;min-width:0}
 #sheet090 .tools button{padding:4px 7px;height:30px}
 #sheet090 .canvas{background:#43494d;overflow:auto;display:grid;place-items:center;min-width:0;padding:10px}
 #sheet090 .note{color:#ffd998;flex:1}
 #sheet090 button.active{background:#a4e4c5;color:#152822}
 ` +
      '</style><div class="strip"><strong>' +
      t("组卷与打印", "Worksheets") +
      "　</strong>" +
      Object.keys(presets)
        .map((k, i) =>
          btn(
            k,
            [
              t("静雅经典", "Classic"),
              t("启蒙大盘", "Large"),
              t("节纸", "Compact"),
              t("两步杀 · 双份", "Mate in two · 2-up"),
            ][i],
          ),
        )
        .join("") +
      '<div style="flex:1"></div>' +
      (document.getElementById("lecture")
        ? ""
        : btn("lecture", t("课堂", "Teach"))) +
      btn("guide", t("向导", "Guide")) +
      btn("simple", simple ? t("专业", "Advanced") : t("简洁", "Simple")) +
      btn("student", t("学生卷", "Student")) +
      btn("teacher", t("教师答案", "Teacher key")) +
      btn("exit", "×") +
      '</div><div class="columns"><div class="tools">' +
      t("题序", "Order") +
      " · " +
      rows.length +
      "<hr><small>" +
      t("↵ 题前分页", "↵ Page break") +
      "</small>" +
      rows
        .map(
          (r, j) =>
            '<div class="order">#' +
            r.id +
            btn("up:" + j, "↑") +
            btn("down:" + j, "↓") +
            btn("del:" + j, "×") +
            (j ? btn("break:" + j, o.breaks.includes(j) ? "●" : "↵") : "") +
            '</div><input class="wide" maxlength="28" data-caption="' +
            j +
            '" aria-label="' +
            t("自定义题目标签", "Override label") +
            '" placeholder="' +
            esc(
              caption({ ...r, printLabel: null }, en, o.labelMode) ||
                t("自定义标签", "Custom label"),
            ) +
            '" value="' +
            esc(r.printLabel || "") +
            '">',
        )
        .join("") +
      '</div><div class="canvas"></div><div class="tools">' +
      "<details open><summary>" +
      t("更多导出", "More formats") +
      '</summary><select id="exchange10" class="wide">' +
      [
        "xlsx",
        "csv",
        "pgn",
        "fen",
        "txt",
        "zip",
        ...(o.teacher ? ["jyws"] : []),
      ]
        .map(
          (k) =>
            '<option value="' +
            k +
            '">' +
            (k === "jyws"
              ? t("教师试卷（含答案，已脱敏）", "Teacher copy • answers included")
              : k.toUpperCase()) +
            "</option>",
        )
        .join("") +
      "</select>" +
      btn("exchange", t("导出文件", "Export file")) +
      "<small>" +
      t(
        " JYWS 保留答案、题干、解析及公开来源，排除私注和使用记录。请核对手填内容，勿发给学生。",
        " JYWS includes answers, prompts, explanations and public sources. Private notes and usage are removed. Check free text. Keep for teachers.",
      ) +
      "</small></details>" +
      '<details id="library090"><summary>' +
      t("模板与锁版", "Templates & copies") +
      '</summary><input class="wide" maxlength="48" id="name090" placeholder="' +
      t("另存名称", "New name") +
      '">' +
      btn("saveLayout", t("存模板", "Save layout")) +
      btn("snapshot", t("锁版", "Freeze")) +
      '<select class="wide" id="list090">' +
      shelf
        .map(
          (s, i) =>
            '<option value="' +
            i +
            '">' +
            (s.rows ? "🔒 " : "") +
            esc(s.name) +
            "</option>",
        )
        .join("") +
      "</select>" +
      btn("loadLayout", t("套用", "Load")) +
      btn("removeLayout", t("删除", "Delete")) +
      '<hr><label style="display:block">' +
      t("识别 Word / PDF 首页面版式", "Read Word / PDF layout") +
      '<input type="file" class="wide" id="detect090" accept=".docx,.pdf"></label><small>' +
      t(
        "识别后请检查纸张、行列、标题和盘宽。锁版含教师答案，仅保存在本机。",
        "Check paper, grid, title and size. Frozen copies include keys and stay local.",
      ) +
      "</small></details>" +
      field("title", t("标题", "Title"), "text") +
      field("paper", t("纸张", "Paper"), [
        ...Object.keys(papers).map((k) => [k, k]),
        ["custom", t("自定", "Custom")],
      ]) +
      (o.paper === "custom"
        ? field("width", t("宽 mm", "Width mm"), "number") +
          field("height", t("高 mm", "Height mm"), "number")
        : "") +
      field("landscape", t("横向", "Landscape"), "checkbox") +
      field(
        "copies",
        t("拼版", "Copies"),
        [1, 2, 4].map((n) => [n, n]),
      ) +
      field("rows", t("行数", "Rows"), "number") +
      field("cols", t("列数", "Columns"), "number") +
      field("size", t("盘宽 mm¹", "Board mm¹"), "number") +
      (simple
        ? ""
        : field("margin", t("边距 mm", "Margin mm"), "number") +
          field("gap", t("间距 mm", "Gap mm"), "number") +
          field("center", t("尾行居中", "Center last"), "checkbox") +
          field("light", t("浅格", "Light"), "color") +
          field("style", t("棋子", "Pieces"), [
            [0, t("经典", "Classic")],
            [1, t("扁平", "Flat")],
            [2, t("粗线", "Bold")],
            [3, t("儿童", "Kids")],
          ])) +
      field("lines", t("答题线", "Lines"), "number") +
      field("orientation", t("朝向", "Bottom"), [
        ["white", t("白下", "White")],
        ["black", t("黑下", "Black")],
        ["solver", t("答题方下", "Solver")],
      ]) +
      field("dark", t("深格", "Dark"), "color") +
      field("coords", t("坐标", "Coordinates"), "checkbox") +
      field("fields", t("姓名日期", "Name/date"), "checkbox") +
      field("labelMode", t("题目标签", "Labels"), [
        ["auto", t("杀棋优先", "Mate first")],
        ["motif", t("主题优先", "Motif first")],
        ["off", t("不显示", "Off")],
      ]) +
      field("prompts", t("题干", "Prompts"), "checkbox") +
      field("side", t("先走方", "Turn"), "checkbox") +
      "<small>" +
      t("¹ 设为 0 自动适配。", "¹ Set to 0 for auto fit.") +
      '</small></div></div><div class="strip">' +
      btn("prev", "‹") +
      '<span class="page"></span>' +
      btn("next", "›") +
      '<span class="note"></span>' +
      '<select id="image090"><option>PNG</option><option>JPG</option><option>SVG</option></select>' +
      btn("image", t("存本页", "Save page")) +
      btn("docx", "Word") +
      btn("html", "HTML") +
      btn("pdf", t("导出 PDF", "Save PDF")) +
      "</div>";
    find("[data-sheet=" + (o.teacher ? "teacher" : "student") + "]").className =
      "active";
    preview();
  }
  function preview() {
    const canvas = find(".canvas");
    canvas.replaceChildren();
    try {
      items = rows.map((r) => ({
        ...printable(r, { teacher: o.teacher, english: en }),
        label: caption(r, en, o.labelMode),
      }));
      l = layout(rows.length, o);
      const extra = labels(items, o).cells.reduce(
        (n, v) =>
          Math.max(
            n,
            (v.prompt ? 5 : 0) +
              (o.teacher
                ? Math.ceil(
                    v.answer.length /
                      Math.max(7, Math.floor(l.pages[0][0].cells[0].w / 2)),
                  ) * 4
                : 0),
          ),
        0,
      );
      const limit =
        (l.pages[0][0].cells[0].h - 6 - extra - (o.teacher ? 0 : 5 * o.lines)) /
        (o.coords ? 546 / 512 : 1);
      if (limit < 15) throw Error(t("请减少行数", "Use fewer rows"));
      l.size = Math.min(l.size, Math.floor(limit * 10) / 10);
      index = Math.max(0, Math.min(l.pages.length - 1, index));
      canvas.innerHTML = pageHtml(items, o, l, index);
      canvas.firstChild.style.zoom = Math.max(
        0.1,
        (Math.min(
          (canvas.clientWidth - 24) / l.width,
          (canvas.clientHeight - 24) / l.height,
        ) *
          25.4) /
          96,
      );
      find(".page").textContent = index + 1 + " / " + l.pages.length;
      find(".note").textContent =
        l.size.toFixed(1) +
        " mm" +
        (l.small ? t(" · 棋盘偏小", " · Small board") : "");
      try {
        localStorage.setItem(
          "jyPaperDraft",
          JSON.stringify({ type: "JingYaSheet1", rows, options: o }),
        );
      } catch {
        find(".note").textContent = t(
          "空间不足，草稿未保存",
          "Draft storage full",
        );
      }
      localStorage.setItem(
        "jyPrint1",
        JSON.stringify({ ...o, teacher: false }),
      );
    } catch (e) {
      l = null;
      find(".note").textContent = e.message;
    }
  }
  const observer = new ResizeObserver(preview);
  d.onchange = async (e) => {
    const el = e.target,
      k = el.dataset.key;
    if (el.id === "detect090" && el.files[0]) {
      const file = el.files[0];
      find(".note").textContent = t("正在识别…", "Reading…");
      try {
        const result = await recognize(file);
        if (!d.open) return;
        o = { ...defaults, ...result, teacher: false };
        try {
          layout(rows.length, o);
        } catch {
          o.size = 0;
        }
        render();
        find(".note").textContent = t(
          "已估算，请核对并调整",
          "Estimated layout · please review",
        );
      } catch (err) {
        find(".note").textContent =
          t("无法识别，请手动设置", "Use manual settings") +
          " · " +
          err.message;
      }
      el.value = "";
      return;
    }
    if (el.dataset.caption != null) {
      rows[+el.dataset.caption].printLabel = el.value.trim() || null;
      return preview();
    }
    if (!k) return;
    o[k] =
      el.type === "checkbox"
        ? el.checked
        : typeof o[k] === "number"
          ? Number(el.value)
          : el.value;
    if (k === "labelMode") return render();
    if (k === "paper") return render();
    preview();
  };
  d.onclick = async (e) => {
    const action = e.target.dataset.sheet;
    if (!action) return;
    const [a, n] = action.split(":"),
      j = Number(n);
    if (a === "lecture") return lecture(rows, rows[0]?.id);
    if (a === "exit") return d.close();
    if (a === "simple") {
      simple = !simple;
      return render();
    }
    if (a === "guide") {
      const tips = [
        t(
          "① 左侧调题序，↵ 可在题前分页。",
          "1. Reorder at left. Use ↵ for a page break.",
        ),
        t(
          "② 选模板，右侧调整纸张、方向与行列。",
          "2. Pick a preset and set the paper and grid.",
        ),
        t(
          "③ 分别预览学生卷和教师答案，逐页核对后导出。",
          "3. Review both versions before saving separate files.",
        ),
      ];
      find(".note").textContent = tips[step++ % tips.length];
      return;
    }
    if (a === "break") {
      o.breaks = o.breaks.includes(j)
        ? o.breaks.filter((i) => i !== j)
        : [...o.breaks, j];
      return render();
    }
    if (["saveLayout", "snapshot", "loadLayout", "removeLayout"].includes(a)) {
      const id = +find("#list090").value,
        entry = shelf[id];
      if (a === "loadLayout") {
        if (!entry) return;
        o = { ...defaults, ...structuredClone(entry.options), teacher: false };
        if (entry.rows) rows = structuredClone(entry.rows);
        index = 0;
        return render();
      }
      const next = shelf.slice();
      if (a === "removeLayout") {
        if (
          !entry ||
          !confirm(t("删除本机保存的副本？", "Delete this local copy?"))
        )
          return;
        next.splice(id, 1);
      } else {
        if (!l) return;
        const name = find("#name090").value.trim();
        if (!name || shelf.some((x) => x.name === name)) {
          find(".note").textContent = t(
            "请填写未使用的名称",
            "Enter a new name",
          );
          return;
        }
        const entry = {
          name,
          options: structuredClone({ ...o, teacher: false }),
        };
        if (a === "snapshot")
          entry.rows = rows.map(
            ({ id, fen, answer, body, meta, printLabel }) => ({
              printLabel,
              meta: JSON.stringify({ tags: JSON.parse(meta || "{}").tags }),
              id,
              fen,
              answer,
              body: body
                ? JSON.stringify({
                    tags: JSON.parse(body).tags,
                    questions: JSON.parse(body).questions.map(
                      ({ zh, en, root }) => ({ zh, en, root }),
                    ),
                  })
                : null,
            }),
          );
        next.unshift(entry);
      }
      try {
        localStorage.setItem("jyShelf090", JSON.stringify(next));
      } catch {
        find(".note").textContent = t(
          "空间不足，未保存",
          "Storage full. Nothing saved.",
        );
        return;
      }
      shelf.splice(0, shelf.length, ...next);
      render();
      find("#library090").open = true;
      find(".note").textContent = t("已保存更改", "Changes saved");
      return;
    }
    if (["docx", "pdf", "html", "image", "exchange"].includes(a)) {
      if (!l) return;
      const exportBtn = e.target;
      exportBtn.disabled = true;
      try {
        const test = document.createElement("div");
        const format =
          a === "exchange"
            ? find("#exchange10").value
            : a === "image"
              ? find("#image090").value.toLowerCase()
              : a;
        const teacher = o.teacher;
        let bytes;
        test.style = "position:fixed;left:-10000px;top:0;visibility:hidden";
        d.append(test);
        let html =
          "<style>@page{size:" +
          l.width +
          "mm " +
          l.height +
          "mm;margin:0}body{margin:0}" +
          printCss +
          "</style>";
        try {
          for (
            let p = 0;
            (a !== "exchange" || format === "zip") && p < l.pages.length;
            p++
          ) {
            if (a === "image" && p !== index) continue;
            const page = pageHtml(items, o, l, p);
            test.innerHTML = page;
            if (
              [...test.querySelectorAll(".slot,.head,.cap,.answer")].some(
                (el) =>
                  el.scrollHeight > el.clientHeight + 1 ||
                  el.scrollWidth > el.clientWidth + 1 ||
                  (el.classList.contains("cap") &&
                    el.offsetWidth > el.parentElement.clientWidth + 1),
              )
            )
              throw Error(
                t("内容超出第 ", "Overflow on page ") +
                  (p + 1) +
                  t(" 页，请减小棋盘或调整排版", "; reduce the board size"),
              );
            if (a === "image") {
              bytes = await pageImage(test.firstChild, format);
              break;
            }
            html += page;
          }
        } finally {
          test.remove();
        }
        if (a === "exchange")
          bytes = exchange(format, rows, items, o, en, html);
        if (a === "docx")
          bytes = await word(items, { ...o }, l, labels(items, o));
        if (
          await desk.saveSheet({
            html: bytes ? "" : html,
            format,
            teacher,
            bytes,
          })
        )
          find(".note").textContent = t("已导出", "Saved");
      } catch (err) {
        find(".note").textContent = err.message;
      } finally {
        exportBtn.disabled = false;
      }
      return;
    }
    if (Object.hasOwn(presets, a)) {
      o = { ...defaults, ...presets[a], teacher: o.teacher };
      if (en && a === "mate2") o.title = "Chess / Mate in two";
    }
    if (a === "student" || a === "teacher") o.teacher = a === "teacher";
    if (a === "prev") index--;
    if (a === "next") index++;
    if (a === "del" && rows.length > 1) rows.splice(j, 1);
    if (a === "up" && j > 0) rows.splice(j - 1, 0, ...rows.splice(j, 1));
    if (a === "down" && j < rows.length - 1)
      rows.splice(j + 1, 0, ...rows.splice(j, 1));
    render();
  };
  render();
  observer.observe(d);
}
