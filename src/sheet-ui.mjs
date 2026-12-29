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
function pageHtml(items, o, l, i) {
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
      (o.teacher
        ? t("教师答案", "Teacher key")
        : o.fields
          ? t(
              "姓名 __________　日期 __________",
              "Name __________ Date __________",
            )
          : "") +
      "</div></div>";
    for (const cell of copy.cells) {
      const item = items[cell.index],
        num = String(cell.index + 1).padStart(2, "0");
      const side = item.black
        ? t("黑方先走", "Black to move")
        : t("白方先走", "White to move");
      const answer = o.teacher
        ? item.answers
            .map((a) => esc(a || t("待补答案", "No solution")))
            .join(" · ")
        : "";
      const size = l.size * (o.coords ? 546 / 512 : 1);
      html +=
        '<div class="slot" style="' +
        box(cell.x, cell.y, cell.w, cell.h) +
        '"><div class="cap">' +
        num +
        "　" +
        (o.side ? side : "") +
        "</div>" +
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
export async function openSheet(ids, selected) {
  const en = isEnglish();
  let rows = [];
  if (ids.length > 200)
    return alert(t("请每次选择至多 200 题", "Select up to 200 puzzles"));
  if (!ids.length && selected) rows = [selected];
  for (let page = 0; page < Math.ceil(ids.length / 24); page++)
    rows.push(...(await desk.tactics({ category: "basket", ids, page })).rows);
  if (!rows.length || (ids.length && rows.length !== ids.length))
    return alert(t("请检查题篮中的题目", "Check the basket"));
  const defaults = {
    ...presets.classic,
    stack: false,
    side: true,
    coords: true,
    fields: true,
    orientation: "white",
    title: t("国际象棋练习", "Chess practice"),
    dark: "#a8b8a2",
    copies: 1,
    size: 0,
    landscape: false,
  };
  let o = {
    ...defaults,
    ...JSON.parse(localStorage.getItem("jyPrint1") || "{}"),
    teacher: false,
  };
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
      btn("student", t("学生卷", "Student")) +
      btn("teacher", t("教师答案", "Teacher key")) +
      btn("exit", "×") +
      '</div><div class="columns"><div class="tools">' +
      t("题序", "Order") +
      " · " +
      rows.length +
      "<hr>" +
      rows
        .map(
          (r, j) =>
            '<div class="order">#' +
            r.id +
            btn("up:" + j, "↑") +
            btn("down:" + j, "↓") +
            btn("del:" + j, "×") +
            "</div>",
        )
        .join("") +
      '</div><div class="canvas"></div><div class="tools">' +
      field("title", t("标题", "Title"), "text") +
      field(
        "paper",
        t("纸张", "Paper"),
        Object.keys(papers).map((k) => [k, k]),
      ) +
      field("landscape", t("横向", "Landscape"), "checkbox") +
      field(
        "copies",
        t("拼版", "Copies"),
        [1, 2, 4].map((n) => [n, n]),
      ) +
      field("rows", t("行数", "Rows"), "number") +
      field("cols", t("列数", "Columns"), "number") +
      field("size", t("盘宽 mm¹", "Board mm¹"), "number") +
      field("margin", t("边距 mm", "Margin mm"), "number") +
      field("gap", t("间距 mm", "Gap mm"), "number") +
      field("lines", t("答题线", "Lines"), "number") +
      field("orientation", t("朝向", "Bottom"), [
        ["white", t("白下", "White")],
        ["black", t("黑下", "Black")],
        ["solver", t("答题方下", "Solver")],
      ]) +
      field("dark", t("深格", "Dark"), "color") +
      field("coords", t("坐标", "Coordinates"), "checkbox") +
      field("fields", t("姓名日期", "Name/date"), "checkbox") +
      field("side", t("先走方", "Turn"), "checkbox") +
      "<small>" +
      t("¹ 设为 0 自动适配。", "¹ Set to 0 for auto fit.") +
      '</small></div></div><div class="strip">' +
      btn("prev", "‹") +
      '<span class="page"></span>' +
      btn("next", "›") +
      '<span class="note"></span>' +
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
      items = rows.map((r) =>
        printable(r, { teacher: o.teacher, english: en }),
      );
      l = layout(rows.length, o);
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
  d.onchange = (e) => {
    const el = e.target,
      k = el.dataset.key;
    if (!k) return;
    o[k] =
      el.type === "checkbox"
        ? el.checked
        : typeof o[k] === "number"
          ? Number(el.value)
          : el.value;
    preview();
  };
  d.onclick = async (e) => {
    const action = e.target.dataset.sheet;
    if (!action) return;
    const [a, n] = action.split(":"),
      j = Number(n);
    if (a === "exit") return d.close();
    if (a === "pdf" || a === "html") {
      if (!l) return;
      const exportBtn = e.target;
      exportBtn.disabled = true;
      try {
        const test = document.createElement("div");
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
          for (let p = 0; p < l.pages.length; p++) {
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
            html += page;
          }
        } finally {
          test.remove();
        }
        if (await desk.saveSheet({ html, format: a, teacher: o.teacher }))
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
