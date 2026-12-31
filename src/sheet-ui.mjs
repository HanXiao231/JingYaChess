import {mainLine} from "./puzzle-core.mjs";
import { zipSync } from "fflate";
import { openHandout } from "./handout-ui.mjs";
import {
  distribute,
  answerRows,
  arrange,
  conflict,
  numberLabel,
} from "./arrange.mjs";
import { cleanTemplate, exchange, readSheet } from "./exchange.mjs";
import { lecture } from "./lecture.mjs";
import { caption } from "./topics.cjs";
import { pageImage } from "./page-image.mjs";
import { recognize } from "./template.mjs";
import { fixedWord, word } from "./word.mjs";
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
.jyPaper .cap{font-size:3.4mm;font-weight:600;line-height:5.5mm;max-width:100%;overflow-wrap:anywhere;flex:none}
.jyPaper .head{position:absolute;display:flex;align-items:center;justify-content:space-between;white-space:nowrap}
.jyPaper .answer{font:3.3mm/1.3 Arial,"Microsoft YaHei",sans-serif;overflow-wrap:anywhere;width:100%}
`;
function labels(items, o) {
  return {
    fields: o.teacher
      ? t("教师答案", "Teacher key")
      : o.fields
        ? [
            o.showName && t("姓名 ______", "Name ______"),
            o.showClass && t("班级 ____", "Class ____"),
            o.showDate && t("日期 ______", "Date ______"),
            o.signature && t("签字 ____", "Sign ____"),
          ]
            .filter(Boolean)
            .join("　")
        : "",
    cells: items.map((item, i) => ({
      title:
        (item.no ?? String(i + 1).padStart(2, "0")) +
        "　" +
        (o.side
          ? o.turnFormat === "icon"
            ? item.black
              ? "● "
              : "○ "
            : o.turnFormat === "short" || o.labelMode === "off"
              ? item.black
                ? t("黑先", "Black")
                : t("白先", "White")
              : item.black
                ? t(item.label ? "黑先" : "黑方先走", "Black to move")
                : t(item.label ? "白先" : "白方先走", "White to move")
          : "") +
        (item.label ? (o.side && isEnglish() ? " · " : "") + item.label : ""),
      prompt: [
        o.blocks?.[i]?.instruction,
        o.prompts ? item.prompts.filter(Boolean).join(" · ") : "",
      ]
        .filter(Boolean)
        .join(" · "),
      blanks: answerRows(
        o.blocks?.[i]?.response || o.response,
        o.blocks?.[i]?.lines ?? (o.card ? o.cardLines : o.lines),
        item.black,
      ),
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
      esc(o.grids?.[i]?.heading || o.title) +
      (o.card ? t(" · 答题卡", " · Answer card") : "") +
      "</div><div>" +
      esc(text.fields) +
      "</div></div>";
    for (const cell of copy.cells) {
      const item = items[cell.index],
        label = text.cells[cell.index],
        answer = esc(label.answer);
      const size = cell.size * (o.coords ? 546 / 512 : 1);
      html +=
        '<div class="slot" data-block="' +
        cell.index +
        '" style="' +
        box(cell.x, cell.y, cell.w, cell.h) +
        '"><div class="cap">' +
        esc(label.title) +
        "</div>" +
        (label.prompt
          ? '<div class="answer">' + esc(label.prompt) + "</div>"
          : "") +
        (o.card
          ? ""
          : diagram(item, { ...o, orientation: cell.orientation }).replace(
              "<svg ",
              '<svg style="width:' + size + "mm;height:" + size + 'mm" ',
            )) +
        (o.teacher
          ? '<div class="answer">' + answer + "</div>"
          : label.blanks
              .map((v) =>
                v
                  ? '<div class="answer" style="line-height:5mm">' +
                    esc(v) +
                    "</div>"
                  : '<div class="line"></div>',
              )
              .join("")) +
        "</div>";
    }
    for (const [n, note] of l.notes.entries())
      if (note.page === i)
        html +=
          '<div class="answer note110" data-note="' +
          n +
          '" style="position:absolute;white-space:pre-wrap;' +
          box(copy.x + note.x, copy.y + note.y, note.w, note.h) +
          '">' +
          esc(note.text) +
          "</div>";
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
    grids: [],
    blocks: [],
    notes: [],
    response: "lines",
    rulers: false,
    card: false,
    cardLines: 3,
    wordStyle: "table",
    free: false,
    snap: true,
    showName: true,
    showDate: true,
    showClass: false,
    signature: false,
    turnFormat: "normal",
    numbering: "continuous",
    startNo: 1,
    center: false,
    light: "#ffffff",
    style: 0,
    side: true,
    coords: true,
    fields: true,
    labelMode: "auto",
    preferredLabelMode: "auto",
    orientation: "white",
    title: t("国际象棋练习", "Chess practice"),
    dark: "#c8cccd",
    copies: 1,
    size: 0,
    landscape: false,
  };
  let recordedDraft=false;
  let o = {
    ...structuredClone(defaults),
    ...JSON.parse(localStorage.getItem("jyPrint1") || "{}"),
    teacher: false,
  };

  if (saved) {
    const result = readSheet(saved, defaults);
    rows = result.rows;
    o = result.options;
  }
  o.blocks ??= [];
  o.grids ??= [];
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
  const questionSets = new WeakMap();
  function partSelector(row,i){
    if(!row.body)return "";
    if(!questionSets.has(row)){
      const qs=JSON.parse(row.body).questions;
      if(!(qs?.length>1))return "";
      questionSets.set(row,{qs,selected:qs.map((_,index)=>index)});
    }
    const {qs,selected}=questionSets.get(row);
    return '<details><summary>'+t("小问","Questions")+' · '+selected.length+"/"+qs.length+'</summary>'+qs.map((q,j)=>'<label>Q'+(j+1)+'<input type="checkbox" data-part="'+i+'" value="'+j+'" '+(selected.includes(j)?"checked":"")+'></label>').join("")+'</details>';
  }
  const picked = new Set(),
    history = [];
  function checkpoint() {
    history.push({ o: structuredClone(o), rows: rows.slice(), index });
    if (history.length > 25) history.shift();
  }
  let dragging,
    advanced = false;
  const block = (i) => (o.blocks[i] ??= {});
  const responses = [
    ["lines", t("横线", "Lines")],
    ["moves", t("记谱", "Moves")],
    ["choice", t("四选一", "Choice")],
    ["judge", t("判断", "True / false")],
    ["boxes", t("方格", "Boxes")],
  ];
  const tools = () =>
    '<details id="compose120" ' +
    (advanced ? "open" : "") +
    "><summary>" +
    t("本页与自由排版", "Page & free layout") +
    "</summary>" +
    "<label>" +
    t("本页行 × 列", "Page rows × cols") +
    '<input type="number" min="1" max="16" id="pr120" style="width:48px"><input type="number" min="1" max="12" id="pc120" style="width:48px"></label>' +
    '<input class="wide" maxlength="60" id="heading120" placeholder="' +
    t("本页章节标题", "Page heading") +
    '">' +
    btn("pageGrid", t("应用本页", "Apply page")) +
    btn("resetGrid", t("跟随全卷", "Inherit")) +
    field("free", t("自由拖动", "Move freely"), "checkbox") +
    '<details id="notes110"><summary>' +
    t("本页文字块", "Text blocks") +
    '</summary><select class="wide" id="noteList110"></select>' +
    '<textarea class="wide" id="noteText110" maxlength="300" placeholder="' +
    t("学生可见，添加后拖动定位", "Visible to students. Drag to move.") +
    '"></textarea>' +
    "<label>" +
    t("宽 mm", "Width mm") +
    '<input id="noteW110" type="number" value="60"></label><label>' +
    t("高 mm", "Height mm") +
    '<input id="noteH110" type="number" value="9"></label>' +
    btn("saveNote", t("添加或修改", "Save text")) +
    btn("dropNote", t("删除", "Delete")) +
    "</details>" +
    field(
      "rulers",
      t("厘米参考网格（不打印）", "1 cm grid (screen only)"),
      "checkbox",
    ) +
    field("snap", t("吸附 5 mm", "Snap 5 mm"), "checkbox") +
    "<small>" +
    t(
      "点选题块，Ctrl 多选。自由模式默认缩至 80%。Word 按表格重排，精确位置请导出 PDF。",
      "Click a block, Ctrl for more. Free mode starts at 80%. Word reflows tables. Use PDF for exact positions.",
    ) +
    '</small><p id="chosen120"></p>' +
    "<label>" +
    t("题块 %", "Block %") +
    '<input type="number" min="40" max="100" id="scale120"></label>' +
    "<label>" +
    t("答题线", "Lines") +
    '<input type="number" min="0" max="12" id="lines120"></label>' +
    "<label>" +
    t("方向", "View") +
    '<select id="view120"><option value="">' +
    t("随全卷", "Inherit") +
    '</option><option value="white">' +
    t("白下", "White") +
    '</option><option value="black">' +
    t("黑下", "Black") +
    '</option><option value="solver">' +
    t("先手下", "Solver") +
    "</option></select></label>" +
    '<input class="wide" maxlength="100" id="instruction120" placeholder="' +
    t("学生可见的补充题干", "Visible student instruction") +
    '">' +
    "<label>" +
    t("本题答区", "Response") +
    '<select id="response110"><option value="">' +
    t("随全卷", "Inherit") +
    "</option>" +
    responses
      .map(([k, v]) => '<option value="' + k + '">' + v + "</option>")
      .join("") +
    "</select></label>" +
    btn("editBlock", t("应用选中", "Apply selection")) +
    btn("lockBlock", t("锁定", "Lock")) +
    btn("unlockBlock", t("解锁", "Unlock")) +
    btn("spaceX", t("水平等距", "Space across")) +
    btn("spaceY", t("垂直等距", "Space down")) +
    btn("alignX", t("左对齐", "Left")) +
    btn("alignY", t("顶对齐", "Top")) +
    btn("undo120", t("撤销排版", "Undo layout")) +
    btn("resetBlock", t("还原选中", "Reset selection")) +
    btn("resetPage", t("还原本页题块", "Reset page blocks")) +
    field("numbering", t("编号", "Numbers"), [
      ["continuous", t("连续", "Continuous")],
      ["page", t("每页重置", "Per page")],
      ["source", t("原题号", "Original ID")],
      ["bracket", t("括号", "Brackets")],
      ["none", t("无", "None")],
    ]) +
    field("startNo", t("起始号", "Start at"), "number") +
    field("turnFormat", t("先手标记", "Turn label"), [
      ["normal", t("标准", "Standard")],
      ["short", t("简写", "Short")],
      ["icon", "○ / ●"],
    ]) +
    field("showName", t("姓名", "Name"), "checkbox") +
    field("showDate", t("日期", "Date"), "checkbox") +
    field("showClass", t("班级", "Class"), "checkbox") +
    field("signature", t("签字", "Signature"), "checkbox") +
    "</details>";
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
 #sheet090 .canvas .note110{cursor:move;outline:1px dashed #688;touch-action:none;z-index:3;background:#fffde8}
 #sheet090 .canvas .slot{cursor:pointer;user-select:none}
 #sheet090 .canvas .jyPaper.free120{background-image:linear-gradient(#598c9e25 1px,transparent 1px),linear-gradient(90deg,#598c9e25 1px,transparent 1px);background-size:5mm 5mm}
 #sheet090 .free120 .slot{outline:.35mm dashed #86a7ae;touch-action:none;cursor:move}
 #sheet090 .canvas .slot.selected120{outline:.7mm solid #118365;z-index:2}
 #sheet090 .canvas .slot.lock120{cursor:not-allowed;box-shadow:inset 0 0 0 .7mm #d98e32}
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
              t("2版4题", "2-up · 4 puzzles"),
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
      btn("card", t("答题卡", "Answer card")) +
      btn("student", t("学生卷", "Student")) +
      btn("teacher", t("教师答案", "Teacher key")) +
      btn("exit", "×") +
      '</div><div class="columns"><div class="tools">' +
      '<label style="display:flex;gap:8px;align-items:center;margin-bottom:12px;cursor:pointer"><input type="checkbox" id="showLabels190" style="width:auto;accent-color:var(--mint)" ' +
      (o.labelMode !== "off" ? "checked" : "") +
      ">" +
      t("显示战术标签", "Show tactic labels") +
      "</label>" +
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
            '">'+partSelector(r,j),
        )
        .join("") +
      '</div><div class="canvas"></div><div class="tools">' +
      '<button class="wide" data-sheet="handout">' +
      t("图解答案与讲义", "Illustrated handout") +
      "</button>" +
      (simple
        ? ""
        : tools() +
          "<details><summary>" +
          t("用途模板", "Quick layouts") +
          "</summary>" +
          btn("quiz", t("课堂小测", "Quiz")) +
          btn("exam", t("考试", "Exam")) +
          btn("booklet", t("练习册", "Workbook")) +
          btn("ink", t("省墨配色", "Low ink")) +
          "</details>") +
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
              ? t(
                  "教师试卷（含答案，已脱敏）",
                  "Teacher copy • answers included",
                )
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
            (s.star ? "★ " : "") +
            (s.rows ? "🔒 " : "") +
            esc(s.name) +
            "</option>",
        )
        .join("") +
      "</select>" +
      btn("loadLayout", t("套用", "Load")) +
      btn("rename110", t("改名", "Rename")) +
      btn("star110", t("收藏 / 取消", "Toggle favorite")) +
      btn("template110", t("导出当前版式", "Export layout")) +
      '<label style="display:block">' +
      t("导入版式（不含题目）", "Import layout only") +
      '<input class="wide" type="file" id="import110" accept=".jytemplate"></label>' +
      btn("removeLayout", t("删除", "Delete")) +
      '<hr><label style="display:block">' +
      t("识别 Word / PDF 首页面版式", "Read Word / PDF layout") +
      '<input type="file" class="wide" id="detect090" accept=".docx,.pdf"></label><small>' +
      t(
        "识别后请检查纸张、行列、标题和盘宽。锁版含教师答案，仅保存在本机。",
        "Check paper, grid, title and size. Frozen copies include keys and stay local.",
      ) +
      "</small></details>" +
      "<details><summary>" +
      t("打印、Word 与图片", "Print, Word & images") +
      "</summary>" +
      field("wordStyle", t("Word 版式", "Word layout"), [
        ["table", t("可编辑文字", "Editable text")],
        ["fixed", t("整页保版", "Page image")],
        ["symbols", t("可编辑棋子", "Editable pieces")],
        ["text", t("纯文字", "Text only")],
      ]) +
      "<small>" +
      t(
        "保版保留文字块和拖动位置。棋子模式使用符号字体，无坐标。",
        "Page image preserves notes and positions. Editable pieces use symbols without coordinates.",
      ) +
      "</small><hr>" +
      btn("print", t("系统打印", "Print dialog")) +
      btn("pages110", t("逐页图片 ZIP", "Page images ZIP")) +
      btn("singles110", t("逐题图片 ZIP", "Puzzle images ZIP")) +
      "<small>" +
      t(
        "使用下方图片格式；单题不含页眉与独立文字块。",
        "Uses selected image format. Individual images omit page notes and headers.",
      ) +
      "</small></details>" +
      field("response", t("全卷答区", "Answer space"), responses) +
      field("cardLines", t("答题卡行数", "Card rows"), "number") +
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
        ["original",t("题目原向","Original")],
      ]) +
      field("dark", t("深格", "Dark"), "color") +
      field("coords", t("坐标", "Coordinates"), "checkbox") +
      field("fields", t("学生信息栏", "Student fields"), "checkbox") +
      field("labelMode", t("题目标签", "Labels"), [
        ["auto", t("杀棋优先", "Mate first")],
        ["motif", t("主题优先", "Motif first")],
        ["combined", t("主题＋杀棋", "Motif + mate")],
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
    find(
      "[data-sheet=" +
        (o.teacher ? "teacher" : o.card ? "card" : "student") +
        "]",
    ).className = "active";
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
      arrange(l, o, labels(items, o).cells);
      items.forEach(
        (v, i) => (v.no = numberLabel(o, i, l.placements[i].local, rows[i].id)),
      );
      index = Math.max(0, Math.min(l.pages.length - 1, index));
      canvas.innerHTML = pageHtml(items, o, l, index);
      if (o.rulers)
        Object.assign(canvas.firstChild.style, {
          backgroundImage:
            "linear-gradient(#509a9740 1px,transparent 1px),linear-gradient(90deg,#509a9740 1px,transparent 1px)",
          backgroundSize: "10mm 10mm",
        });
      canvas.firstChild.classList.toggle("free120", o.free);
      for (const i of picked)
        if (l.placements[i]?.page !== index) picked.delete(i);
      if (find("#compose120")) {
        find("#compose120").ontoggle = (e) => (advanced = e.target.open);
        const list = find("#noteList110");
        list.replaceChildren(
          new Option(t("新增文字块", "New text block"), "-1"),
        );
        o.notes.forEach((v, n) => {
          if (v.page === index) list.add(new Option(v.text.slice(0, 24), n));
        });
        list.onchange = () => {
          const note = o.notes[+list.value];
          find("#noteText110").value = note?.text || "";
          find("#noteW110").value = note?.w || 60;
          find("#noteH110").value = note?.h || 9;
        };
        find("#heading120").value = o.grids[index]?.heading || "";
        find("#pr120").value = l.settings[index].rows;
        find("#pc120").value = l.settings[index].cols;
      }
      selection();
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
        (conflict(l)
          ? t("重叠或越界 · 第 ", "Overlap or outside · page ") +
            conflict(l) +
            " · "
          : "") +
        l.settings[index].rows +
        " × " +
        l.settings[index].cols +
        " · " +
        (o.card
          ? t("答题卡", "Answer card")
          : Math.min(...l.pages[index][0].cells.map((c) => c.size)).toFixed(1) +
            " mm") +
        (l.small ? t(" · 棋盘偏小", " · Small board") : "");
      try {
        const latest=JSON.stringify({type:"JingYaSheet1",rows,options:o});
        const last=localStorage.getItem("jyPaperDraft");
        if(!recordedDraft&&last&&last!==latest){
          try{
            const old=JSON.parse(localStorage.getItem("jyPriorSheets")||"[]");
            const prior=[{time:Date.now(),raw:last},...old.filter(f=>f.raw!==last)].slice(0,4);
            while(prior.length>1&&JSON.stringify(prior).length>1500000)prior.pop();
            if(last.length<=1500000)localStorage.setItem("jyPriorSheets",JSON.stringify(prior));
          }catch{}
        }
        recordedDraft=true;
        localStorage.setItem("jyPaperDraft",latest);
      } catch {
        find(".note").textContent = t(
          "空间不足，草稿未保存",
          "Draft storage full",
        );
      }
      localStorage.setItem(
        "jyPrint1",
        JSON.stringify({
          ...o,
          teacher: false,
          card: false,
          blocks: [],
          notes: [],
          grids: [],
          breaks: [],
          free: false,
        }),
      );
    } catch (e) {
      l = null;
      find(".note").textContent = e.message;
    }
  }
  function selection() {
    for (const el of d.querySelectorAll(".canvas [data-block]")) {
      const i = +el.dataset.block;
      el.classList.toggle("selected120", picked.has(i));
      el.classList.toggle("lock120", !!o.blocks[i]?.locked);
    }
    if (!find("#compose120")) return;
    const b = o.blocks[[...picked][0]] || {};
    find("#chosen120").textContent = picked.size
      ? t("已选 ", "Selected ") + [...picked].map((i) => i + 1).join(", ")
      : t("尚未选中", "No selection");
    find("#instruction120").value = b.instruction || "";
    find("#scale120").value = b.scale ?? 80;
    find("#lines120").value = b.lines ?? (o.card ? o.cardLines : o.lines);
    find("#response110").value = b.response || "";
    find("#view120").value = b.orientation || "";
  }
  function handleLayout(a) {
    const note = (s) => {
      find(".note").textContent = s;
      return true;
    };
    if (a === "pageGrid" || a === "resetGrid") {
      const rows = +find("#pr120").value,
        cols = +find("#pc120").value;
      const old = o.grids[index];
      o.grids[index] =
        a === "resetGrid"
          ? null
          : { rows, cols, heading: find("#heading120").value.trim() };
      try {
        layoutCheck();
      } catch (e) {
        o.grids[index] = old;
        return note(e.message);
      }
      picked.clear();
      preview();
      return true;
    }
    if (
      ![
        "editBlock",
        "lockBlock",
        "unlockBlock",
        "alignX",
        "alignY",
        "resetBlock",
        "resetPage",
      ].includes(a)
    )
      return false;

    if (!l) return note(t("请先修正纸张尺寸", "Check paper settings"));
    const targets =
      a === "resetPage"
        ? l.pages[index][0].cells.map((c) => c.index)
        : [...picked];
    if (!targets.length) return note(t("请先点选题块", "Select a block first"));
    const old = structuredClone(o.blocks);
    if (
      a === "editBlock" &&
      targets.length > 1 &&
      !confirm(
        t(
          "将首个选中题块的设置和补充题干应用到所有未锁定选中题？",
          "Apply the first block’s settings and instruction to all unlocked selected blocks?",
        ),
      )
    )
      return true;
    for (const i of targets) {
      const b = block(i);
      if (a === "unlockBlock") b.locked = false;
      if (b.locked) continue;
      if (a === "lockBlock") b.locked = true;
      if (a === "resetPage" || a === "resetBlock") o.blocks[i] = null;
      if (a === "editBlock") {
        const scale = +find("#scale120").value,
          lines = +find("#lines120").value;
        if (
          !Number.isInteger(scale) ||
          scale < 40 ||
          scale > 100 ||
          !Number.isInteger(lines) ||
          lines < 0 ||
          lines > 12
        )
          return note(
            t("题块 40–100%，答题线 0–12", "Scale 40–100%, lines 0–12"),
          );
        Object.assign(b, {
          scale,
          lines,
          response: find("#response110").value,
          instruction: find("#instruction120").value.trim(),
          orientation: find("#view120").value,
        });
      }
      if (a === "alignX" || a === "alignY") {
        if (!o.free) return note(t("请启用自由拖动", "Enable free mode"));
        const k = a === "alignX" ? "x" : "y";
        b["d" + k] =
          (b["d" + k] || 0) + l.placements[targets[0]][k] - l.placements[i][k];
      }
    }
    try {
      layoutCheck();
    } catch (e) {
      o.blocks = old;
      return note(e.message);
    }
    preview();
    return true;
  }
  function layoutCheck() {
    const test = arrange(layout(rows.length, o), o, labels(items, o).cells);
    if (conflict(test))
      throw Error(t("调整会重叠或超出边界", "Would overlap or exceed bounds"));
  }
  d.addEventListener("pointerdown", (e) => {
    const note = e.target.closest(".canvas .note110");
    if (note && l && e.button === 0) {
      e.preventDefault();
      const n = +note.dataset.note;
      if (find("#notes110")) {
        find("#compose120").open = true;
        find("#notes110").open = true;
        find("#noteList110").value = String(n);
        find("#noteList110").onchange();
      }
      dragging = {
        note: n,
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        dx: 0,
        dy: 0,
        ratio: note.parentElement.getBoundingClientRect().width / l.width,
      };
      d.setPointerCapture(e.pointerId);
      return;
    }
    const el = e.target.closest(".canvas .slot");
    if (!el || e.button !== 0 || !l) return;
    const i = +el.dataset.block;
    if (find("#compose120")) find("#compose120").open = true;
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
      if (picked.has(i)) picked.delete(i);
      else picked.add(i);
      selection();
      return;
    }
    if (!picked.has(i)) {
      picked.clear();
      picked.add(i);
    }
    selection();
    if (!o.free || o.blocks[i]?.locked) return;
    e.preventDefault();
    const ids = [...picked].filter((n) => !o.blocks[n]?.locked);
    dragging = {
      id: e.pointerId,
      i,
      x: e.clientX,
      y: e.clientY,
      ids,
      ratio: el.parentElement.getBoundingClientRect().width / l.width,
      dx: 0,
      dy: 0,
    };
    d.setPointerCapture(e.pointerId);
  });
  d.addEventListener("pointermove", (e) => {
    const g = dragging;
    if (!g || g.id !== e.pointerId) return;
    const c = g.note != null ? o.notes[g.note] : l.placements[g.i];
    for (const k of ["x", "y"]) {
      const delta = ((k === "x" ? e.clientX : e.clientY) - g[k]) / g.ratio;
      g["d" + k] =
        o.snap && Math.abs(delta) > 1
          ? Math.round((c[k] + delta) / 5) * 5 - c[k]
          : delta;
    }
    for (const el of d.querySelectorAll(".canvas .slot,.canvas .note110"))
      if (
        g.note != null
          ? +el.dataset.note === g.note
          : g.ids.includes(+el.dataset.block)
      )
        el.style.transform = "translate(" + g.dx + "mm," + g.dy + "mm)";
  });
  function finish(e) {
    const g = dragging;
    if (!g || g.id !== e.pointerId) return;
    dragging = null;
    if (g.note != null) {
      if (e.type === "pointerup" && Math.hypot(g.dx, g.dy) >= 0.6) {
        checkpoint();
        const n = o.notes[g.note],
          copy = l.pages[index][0];
        n.x = Math.max(0, Math.min(copy.w - n.w, n.x + g.dx));
        n.y = Math.max(0, Math.min(copy.h - n.h, n.y + g.dy));
        preview();
      }
      return;
    }
    if (e.type !== "pointerup" || Math.hypot(g.dx, g.dy) < 0.6)
      return preview();
    checkpoint();
    const old = structuredClone(o.blocks);
    for (const i of g.ids) {
      const b = block(i);
      b.dx = (b.dx || 0) + g.dx;
      b.dy = (b.dy || 0) + g.dy;
    }
    try {
      layoutCheck();
      preview();
    } catch (err) {
      o.blocks = old;
      preview();
      find(".note").textContent = err.message;
    }
  }
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    d.addEventListener(event, finish);
  const observer = new ResizeObserver(preview);
  d.onchange = async (e) => {
    const el = e.target,
      k = el.dataset.key;
    if (el.id === "import110" && el.files[0]) {
      try {
        const f = el.files[0];
        if (f.size > 200000) throw Error("File too large");
        const data = JSON.parse(await f.text());
        if (data.type !== "JingYaLayout1") throw Error("Invalid layout");
        const next = {
          ...structuredClone(defaults),
          ...cleanTemplate(data.options, defaults),
          title: o.title,
          teacher: false,
        };
        layout(rows.length, next);
        checkpoint();
        o = next;
        index = 0;
        picked.clear();
        render();
        find(".note").textContent = t(
          "已套用，可另存模板",
          "Applied. Save to keep this template.",
        );
      } catch (err) {
        find(".note").textContent = err.message;
      }
      return;
    }
    if (el.id === "detect090" && el.files[0]) {
      const file = el.files[0];
      find(".note").textContent = t("正在识别…", "Reading…");
      try {
        const result = await recognize(file);
        if (!d.open) return;
        o = {
          ...structuredClone(defaults),
          ...result,
          labelMode: o.labelMode,
          preferredLabelMode: o.preferredLabelMode,
          teacher: false,
        };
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
    if (el.id === "showLabels190") {
      checkpoint();
      if (!el.checked && o.labelMode !== "off")
        o.preferredLabelMode = o.labelMode;
      o.labelMode = el.checked
        ? ["combined", "motif"].includes(o.preferredLabelMode)
          ? o.preferredLabelMode
          : "auto"
        : "off";
      return render();
    }
    if(el.dataset.part!=null){
      const i=+el.dataset.part,row=rows[i],{qs}=questionSets.get(row);
      const selected=[...d.querySelectorAll('[data-part="'+i+'"]:checked')].map(box=>+box.value);
      if(!selected.length){el.checked=true;return}
      const questions=selected.map(j=>qs[j]);
      checkpoint();
      const doc=JSON.parse(row.body),answer=mainLine(questions[0].root);
      const replacement={...row,answer,body:JSON.stringify({...doc,questions,answer})};
      questionSets.set(replacement,{qs,selected});rows[i]=replacement;
      el.closest("details").querySelector("summary").textContent=t("小问","Questions")+" · "+questions.length+"/"+qs.length;
      return preview();
    }
    if (el.dataset.caption != null) {
      rows[+el.dataset.caption].printLabel = el.value.trim() || null;
      return preview();
    }
    if (!k) return;
    checkpoint();
    if (k === "cardLines")
      el.value = String(Math.max(1, Math.min(12, Math.round(+el.value) || 1)));
    if (k === "startNo")
      el.value = String(
        Math.max(1, Math.min(2000, Math.round(+el.value) || 1)),
      );
    o[k] =
      el.type === "checkbox"
        ? el.checked
        : typeof o[k] === "number"
          ? Number(el.value)
          : el.value;
    if (k === "labelMode") {
      if (o.labelMode !== "off") o.preferredLabelMode = o.labelMode;
      return render();
    }
    if (k === "paper") return render();
    preview();
  };
  d.onclick = async (e) => {
    const action = e.target.dataset.sheet;
    if (!action) return;
    const [a, n] = action.split(":"),
      j = Number(n);
    if (a === "undo120") {
      const last = history.pop();
      if (!last)
        return (find(".note").textContent = t(
          "没有可撤销的排版",
          "No layout changes",
        ));
      o = { ...last.o, teacher: o.teacher, card: o.card };
      rows = last.rows;
      index = last.index;
      picked.clear();
      return render();
    }
    if (
      [
        "pageGrid",
        "resetGrid",
        "editBlock",
        "lockBlock",
        "unlockBlock",
        "alignX",
        "alignY",
        "resetBlock",
        "resetPage",
        "quiz",
        "exam",
        "booklet",
        "ink",
        "break",
        "del",
        "up",
        "down",
      ].includes(a) ||
      Object.hasOwn(presets, a)
    )
      checkpoint();
    if (a === "saveNote" || a === "dropNote") {
      const n = +find("#noteList110").value,
        old = o.notes[n],
        text = find("#noteText110").value.trim(),
        w = +find("#noteW110").value,
        h = +find("#noteH110").value;
      if (!l) return;
      if (
        a === "saveNote" &&
        (!text ||
          w < 10 ||
          h < 5 ||
          w > l.pages[index][0].w ||
          h > l.pages[index][0].h ||
          (!old && o.notes.length >= 200))
      ) {
        find(".note").textContent = t(
          "检查文字与尺寸",
          "Check text and dimensions",
        );
        return;
      }
      checkpoint();
      if (a === "dropNote") {
        if (old) o.notes.splice(n, 1);
      } else
        o.notes[old ? n : o.notes.length] = {
          text,
          w,
          h,
          page: index,
          x: old?.x ?? l.margin,
          y: old?.y ?? l.margin + l.header,
        };
      find("#noteText110").value = "";
      preview();
      return;
    }
    if (a === "spaceX" || a === "spaceY") {
      const old = structuredClone(o.blocks);
      try {
        if (!o.free || !l)
          throw Error(t("请先启用自由拖动", "Enable free mode"));
        const k = a === "spaceX" ? "x" : "y";
        const changes = distribute(l.placements, [...picked], k);
        checkpoint();
        for (const [id, delta] of changes) {
          const b = block(id);
          b["d" + k] = (b["d" + k] || 0) + delta;
        }
        layoutCheck();
        preview();
      } catch (err) {
        o.blocks = old;
        find(".note").textContent = err.message;
      }
      return;
    }
    if (handleLayout(a)) return;
    if (a === "handout") return openHandout(rows, o, items);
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
    if (a === "break" && o.blocks.slice(j).some((b) => b?.locked)) {
      find(".note").textContent = t(
        "请先解锁受影响的题块",
        "Unlock affected blocks first",
      );
      return;
    }
    if (a === "break") {
      o.breaks = o.breaks.includes(j)
        ? o.breaks.filter((i) => i !== j)
        : [...o.breaks, j];
      return render();
    }
    if (a === "template110") {
      try {
        const bytes = new TextEncoder().encode(
          JSON.stringify({
            type: "JingYaLayout1",
            options: cleanTemplate(o, defaults),
          }),
        );
        if (
          await desk.saveSheet({
            format: "jytemplate",
            html: "",
            teacher: false,
            bytes,
          })
        )
          find(".note").textContent = t(
            "版式已导出，不含题目或文字",
            "Layout saved without puzzles or text",
          );
      } catch (err) {
        find(".note").textContent = err.message;
      }
      return;
    }
    if (a === "star110" || a === "rename110") {
      const i = +find("#list090").value,
        entry = shelf[i];
      if (!entry) return;
      const next = structuredClone(shelf);
      if (a === "star110") next[i].star = !entry.star;
      else {
        const name = find("#name090").value.trim();
        if (!name || shelf.some((s) => s.name === name))
          return (find(".note").textContent = t(
            "请填写未使用的名称",
            "Enter an unused name",
          ));
        next[i].name = name;
      }
      try {
        localStorage.setItem("jyShelf090", JSON.stringify(next));
        shelf.splice(0, shelf.length, ...next);
        render();
        find("#library090").open = true;
        find("#list090").value = String(i);
      } catch (err) {
        find(".note").textContent = err.message;
      }
      return;
    }
    if (["saveLayout", "snapshot", "loadLayout", "removeLayout"].includes(a)) {
      const id = +find("#list090").value,
        entry = shelf[id];
      if (a === "loadLayout") {
        checkpoint();
        if (!entry) return;
        o = {
          ...structuredClone(defaults),
          ...structuredClone(entry.options),
          teacher: false,
        };
        if (entry.rows) rows = structuredClone(entry.rows);
        picked.clear();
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
        if (a === "saveLayout") {
          entry.options.notes = [];
          entry.options.grids = entry.options.grids.map((g) =>
            g ? { rows: g.rows, cols: g.cols } : null,
          );
        }
        if (a === "saveLayout")
          entry.options.blocks = entry.options.blocks.map((b) => {
            if (!b) return null;
            const { instruction, ...format } = b;
            return format;
          });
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
    if (
      [
        "docx",
        "pdf",
        "html",
        "image",
        "exchange",
        "print",
        "pages110",
        "singles110",
      ].includes(a)
    ) {
      if (!l) return;
      if (l.notes.some((n) => n.page >= l.pages.length))
        return (find(".note").textContent = t(
          "有文字块超出页数，请撤销调整",
          "Text block on missing page. Undo the change.",
        ));
      if (conflict(l))
        return (find(".note").textContent =
          t("请处理重叠或越界 · 第 ", "Fix overlap or bounds · page ") +
          conflict(l));
      const exportBtn = e.target;
      exportBtn.disabled = true;
      try {
        const test = document.createElement("div");
        const batch = ["pages110", "singles110"].includes(a);
        const fixed = a === "docx" && o.wordStyle === "fixed";
        if (a === "docx" && !fixed && l.notes.length)
          throw Error(
            t(
              "包含自由文字块，请将 Word 版式选为整页保版",
              "Select Page image to keep text blocks",
            ),
          );
        const pictures = {},
          pages = [],
          imageType = find("#image090").value.toLowerCase();
        let total = 0;
        const format = batch
          ? "zip"
          : a === "exchange"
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
            if (fixed || batch) {
              if (fixed) {
                const data = await pageImage(test.firstChild, "png");
                pages.push(data);
                total += data.length;
              } else {
                const parts =
                  a === "pages110"
                    ? [test.firstChild]
                    : [...test.querySelectorAll(".slot")].slice(
                        0,
                        l.pages[p][0].cells.length,
                      );
                for (const part of parts) {
                  const i = a === "pages110" ? p : +part.dataset.block;
                  const data = await pageImage(part, imageType);
                  pictures[String(i + 1).padStart(3, "0") + "." + imageType] =
                    data;
                  total += data.length;
                }
              }
              if (total > (batch ? 62e6 : 150e6))
                throw Error(
                  t(
                    "内容过大，请分批导出",
                    "File too large. Export in batches.",
                  ),
                );
              continue;
            }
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
        if (batch)
          bytes = zipSync(pictures, { level: imageType === "svg" ? 6 : 0 });
        if (a === "docx")
          bytes = fixed
            ? fixedWord(pages, l)
            : await word(
                items,
                { ...o, cardTitle: t(" · 答题卡", " · Answer card") },
                l,
                labels(items, o),
              );
        if (
          await desk.saveSheet({
            html: bytes ? "" : html,
            format,
            teacher,
            bytes,
          })
        )
          find(".note").textContent =
            a === "print"
              ? t("已发送打印", "Sent to printer")
              : t("已导出", "Saved");
      } catch (err) {
        find(".note").textContent = err.message;
      } finally {
        exportBtn.disabled = false;
      }
      return;
    }
    if (a === "ink") {
      o.light = "#ffffff";
      o.dark = "#e2e2e2";
      return render();
    }
    if (["quiz", "exam", "booklet"].includes(a)) {
      const formats = {
        quiz: {
          rows: 2,
          cols: 2,
          lines: 2,
          title: t("课堂小测", "Class quiz"),
        },
        exam: {
          rows: 3,
          cols: 2,
          lines: 3,
          showClass: true,
          title: t("国际象棋测试", "Chess test"),
        },
        booklet: {
          rows: 3,
          cols: 3,
          lines: 1,
          fields: false,
          title: t("战术练习册", "Tactics workbook"),
        },
      };
      picked.clear();
      o = {
        ...structuredClone(defaults),
        ...formats[a],
        labelMode: o.labelMode,
        preferredLabelMode: o.preferredLabelMode,
        teacher: o.teacher,
      };
      index = 0;
      return render();
    }
    if (Object.hasOwn(presets, a)) {
      o = {
        ...structuredClone(defaults),
        ...presets[a],
        labelMode: o.labelMode,
        preferredLabelMode: o.preferredLabelMode,
        teacher: o.teacher,
      };
      index = 0;
      if (en && a === "mate2") o.title = "Chess / Mate in two";
    }
    if (["student", "teacher", "card"].includes(a)) {
      o.teacher = a === "teacher";
      o.card = a === "card";
    }
    if (a === "prev") index--;
    if (a === "next") index++;
    if (
      ["up", "down", "del", "prev", "next"].includes(a) ||
      Object.hasOwn(presets, a)
    )
      picked.clear();
    if (["del", "up", "down"].includes(a)) {
      const end = a === "del" ? rows.length : j + (a === "up" ? -1 : 1);
      if (
        o.blocks
          .slice(Math.max(0, Math.min(j, end)), Math.max(j, end) + 1)
          .some((b) => b?.locked)
      ) {
        find(".note").textContent = t(
          "请先解锁受影响的题块",
          "Unlock affected blocks first",
        );
        return;
      }
    }
    if (a === "del" && rows.length > 1) {
      rows.splice(j, 1);
      o.blocks.splice(j, 1);
      o.breaks = o.breaks
        .filter((n) => n !== j)
        .map((n) => (n > j ? n - 1 : n))
        .filter(Boolean);
    }
    if ((a === "up" && j > 0) || (a === "down" && j < rows.length - 1)) {
      const next = j + (a === "up" ? -1 : 1);
      [o.blocks[j], o.blocks[next]] = [o.blocks[next], o.blocks[j]];
    }
    if (a === "up" && j > 0) rows.splice(j - 1, 0, ...rows.splice(j, 1));
    if (a === "down" && j < rows.length - 1)
      rows.splice(j + 1, 0, ...rows.splice(j, 1));
    render();
  };
  render();
  observer.observe(d);
}
