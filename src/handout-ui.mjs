import { lesson, blocks, figure } from "./handout.mjs";
import { handoutWord } from "./word.mjs";
import { esc, t } from "./puzzle-editor.mjs";
import { isEnglish } from "./language.mjs";

const css = `
.jyh{font:11pt/1.55 Arial,"Microsoft YaHei",sans-serif;color:#223c38;background:#fff;text-align:left;overflow-wrap:anywhere}
.jyh *{box-sizing:border-box}
.jyh p{white-space:pre-wrap;margin:2mm 0}
.jyh .title{font-size:19pt;font-weight:700;border-bottom:2px solid #20765d;padding-bottom:3mm}
.jyh .heading{font-weight:700;color:#14604f;font-size:14pt;margin-top:6mm}
.jyh .intro{border-left:3px solid #65ad94;background:#f0f7f5;padding:2mm 3mm}
.jyh .moves,.jyh .error{font-weight:bold;color:#1c5447}
.jyh .error{color:#9f3a25}
.jyh .heading,.jyh .moves,.jyh .error,.jyh .prompt{break-after:avoid}
.jyh .illustrations{display:flex;align-items:start;break-inside:avoid;margin:3mm 0 4mm}
.jyh figure{margin:0;padding:0 2mm;text-align:center}
.jyh figure svg{width:100%;max-width:105mm;display:block;margin:auto}
.jyh figcaption{font-size:10pt;font-weight:600;margin-top:1mm}
.jyh .note13{font-size:10pt;white-space:pre-wrap;font-weight:400;color:#374c48}
.jyh .turnpage{break-before:page}
`;
function render(parts, opts) {
  return (
    '<article class="jyh">' +
    parts
      .map((b) => {
        if (b.kind === "break") return '<div class="turnpage"></div>';
        if (b.kind !== "figures")
          return '<p class="' + b.kind + '">' + esc(b.text) + "</p>";
        return (
          '<div class="illustrations">' +
          b.cards
            .map(
              (c) =>
                '<figure style="width:' +
                100 / b.columns +
                '%">' +
                figure(c, opts) +
                "<figcaption>" +
                esc(c.title) +
                "</figcaption>" +
                (c.note
                  ? '<div class="note13">' + esc(c.note) + "</div>"
                  : "") +
                "</figure>",
            )
            .join("") +
          "</div>"
        );
      })
      .join("") +
    "</article>"
  );
}
export function openHandout(rows, o, items) {
  const d = document.createElement("dialog");
  d.id = "lesson130";
  const en = isEnglish(),
    key = "jyIllustrations130";
  let prefs = {
    mode: "key",
    lines: "all",
    notation: "san",
    columns: 2,
    coverage: false,
    notes: true,
    arrows: true,
    separate: false,
    orientation: o.orientation,
  };
  try {
    Object.assign(prefs, JSON.parse(localStorage.getItem(key) || "{}"));
  } catch {}
  prefs.showLabels=o.labelMode!=="off";
  const select = (name, title, values) =>
    "<label>" +
    title +
    '<select id="h_' +
    name +
    '">' +
    values
      .map(
        ([v, label]) =>
          '<option value="' +
          v +
          '" ' +
          (String(prefs[name]) === String(v) ? "selected" : "") +
          ">" +
          esc(label) +
          "</option>",
      )
      .join("") +
    "</select></label>";
  const check = (name, title) =>
    '<label><input id="h_' +
    name +
    '" type="checkbox" ' +
    (prefs[name] ? "checked" : "") +
    ">" +
    title +
    "</label>";
  const area = (name, title) =>
    "<label>" +
    title +
    '<textarea maxlength="2000" rows="2" id="h_' +
    name +
    '"></textarea></label>';
  d.innerHTML =
    "<style>" +
    css +
    `
 #lesson130{width:96vw;max-width:1320px;height:92vh;max-height:96vh;padding:0;border:1px solid #566463;border-radius:12px;color:#f1f7f5;background:#20282d}
 #lesson130[open]{display:grid;grid-template-rows:auto 1fr auto}
 #lesson130 header,#lesson130 footer{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 14px}
 #lesson130 .body13{display:grid;min-height:0;grid-template-columns:clamp(228px,23vw,296px) minmax(0,1fr)}
 #lesson130 .panel13,#lesson130 .preview13{overflow:auto;padding:14px}
 #lesson130 .panel13 label{display:block;font-size:13px;margin-bottom:10px}
 #lesson130 select,#lesson130 input:not([type=checkbox]),#lesson130 textarea{width:100%;display:block;background:#303c43;color:#fff;border:1px solid #52646a;border-radius:5px;padding:6px;margin-top:4px;font:inherit}
 #lesson130 .preview13{background:#485257}
 #lesson130 .jyh{max-width:210mm;min-height:100%;padding:5%;margin:auto;box-shadow:0 4px 20px #17212460}
 #lesson130 .hint13{color:#ffda97;font-size:13px}
 #lesson130 button[data-fmt=pdf]{background:#9ee1c3;color:#173d32}
 </style>` +
    "<header><strong>" +
    t("图解答案与教学讲义", "Illustrated answers & handouts") +
    '</strong><span class="hint13">' +
    t("教师用 · 含答案", "Teacher copy · includes solutions") +
    '</span><div style="flex:1"></div><button id="h_prev">‹</button><span id="h_page"></span><button id="h_next">›</button><button id="h_save">' +
    t("存草稿", "Save draft") +
    '</button><button id="h_load">' +
    t("读草稿", "Load draft") +
    '</button><button id="h_exit">' +
    t("返回组卷", "Back to worksheet") +
    "</button></header>" +
    '<div class="body13"><div class="panel13"><label>' +
    t("讲义标题", "Title") +
    '<input id="h_title" maxlength="120" value="' +
    esc(o.title + " · " + t("图解", "Solutions")) +
    '"></label>' +
    select("mode", t("图解方式", "Diagram mode"), [
      ["key", t("关键局面", "Key positions")],
      ["each", t("逐着图", "Every move")],
      ["pair", t("走前与走后对照", "Before and after")],
      ["quick", t("答案速查（无图）", "Text key")],
    ]) +
    select("lines", t("答案范围", "Lines"), [
      ["first", t("仅首着", "First move")],
      ["main", t("完整主线", "Main line")],
      ["all", t("主线与正确变化", "Main line and alternatives")],
      ["errors", t("含错解与反驳", "Include mistakes and refutations")],
    ]) +
    select("notation", t("记谱", "Notation"), [
      ["san", "SAN"],
      ["glyph", t("棋符", "Figurines")],
      ["long", t("全坐标", "Long algebraic")],
      ["uci", "UCI"],
      ["zh", "中文"],
    ]) +
    select(
      "columns",
      t("每行图数", "Boards per row"),
      [1, 2, 3, 4].map((n) => [n, n]),
    ) +
    select("orientation", t("棋盘朝向", "Bottom side"), [
      ["white", t("白方", "White")],
      ["black", t("黑方", "Black")],
      ["solver", t("答题方", "Solver")],
    ]) +
    check("showLabels", t("显示战术标签","Show tactic labels")) +
    check("coverage", t("显示落点攻防子", "Show destination control")) +
    check("arrows", t("标注走子箭头", "Move arrows")) +
    check("notes", t("公开解析与教学评价", "Explanations and evaluations")) +
    check("separate", t("每题另起一页", "New page per puzzle")) +
    area("intro", t("导入讲解", "Introduction")) +
    area("lead", t("本题讲解", "Current puzzle note")) +
    area("summary", t("课堂总结", "Summary")) +
    '</div><div class="preview13"></div></div><footer><span id="h_status" class="hint13" style="flex:1"></span>' +
    select("scope", t("导出", "Export"), [
      ["all", t("全部题目", "All puzzles")],
      ["one", t("当前题目", "Current puzzle")],
    ]) +
    '<button data-fmt="html">HTML</button><button data-fmt="docx">Word</button><button data-fmt="pdf">' +
    t("导出 PDF", "Save PDF") +
    "</button></footer>";
  document.body.append(d);
  d.showModal();
  const get = (name) => d.querySelector("#h_" + name),
    status = (s) => (get("status").textContent = s);
  const preview = d.querySelector(".preview13"),
    leads = rows.map((r, i) => o.blocks?.[i]?.instruction || "");
  let current = 0,
    busy = false;
  function options() {
    const settings = {};
    for (const k of ["mode", "lines", "notation", "orientation"])
      settings[k] = get(k).value;
    for (const k of ["notes", "arrows", "separate", "coverage"])
      settings[k] = get(k).checked;
    settings.columns = Number(get("columns").value);
    try {
      localStorage.setItem(key, JSON.stringify(settings));
    } catch {}
    return {
      ...settings,
      title: get("title").value,
      intro: get("intro").value,
      summary: get("summary").value,
      english: en,
      showLabels:get("showLabels").checked,
      labelMode:o.labelMode==="motif"||o.labelMode==="off"&&o.preferredLabelMode==="motif"?"motif":"auto",
      style: o.style,
      light: o.light,
      dark: o.dark,
      coords: o.coords,
    };
  }
  function section(i, opt) {
    try {
      return lesson(rows[i], i, opt, { no: items?.[i]?.no, lead: leads[i] });
    } catch (err) {
      throw Error("#" + rows[i].id + " · " + err.message);
    }
  }
  function refresh() {
    const opt = options();
    leads[current] = get("lead").value;
    get("columns").disabled = ["pair", "quick"].includes(opt.mode);
    get("prev").disabled = current === 0;
    get("next").disabled = current === rows.length - 1;
    get("page").textContent = current + 1 + " / " + rows.length;
    try {
      const parts = blocks([section(current, opt)], opt);
      const count = parts.reduce((n, b) => n + (b.cards?.length || 0), 0);
      if (count > 400)
        throw Error(
          t(
            "单题图数过多，请减少变化",
            "Too many diagrams. Reduce variations.",
          ),
        );
      preview.innerHTML = render(parts, opt);
      status(
        t("当前预览一题 · ", "One puzzle preview · ") +
          count +
          t(
            " 幅图 · 关闭前请存草稿或导出",
            " diagrams · Save or export before closing",
          ),
      );
    } catch (e) {
      preview.replaceChildren();
      status(e.message);
    }
  }
  function go(delta) {
    current += delta;
    get("lead").value = leads[current];
    preview.scrollTop = 0;
    refresh();
  }
  get("prev").onclick = () => go(-1);
  get("next").onclick = () => go(1);
  get("exit").onclick = () => d.close();
  d.onclose = () => d.remove();
  d.oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  d.oninput = refresh;
  const draftKey = "jyTeachingDraft130";
  const identity = JSON.stringify(rows.map((r) => [r.id, r.fen, r.answer]));
  get("save").onclick = () => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (
        raw &&
        JSON.parse(raw).identity !== identity &&
        !confirm(
          t(
            "替换上次保存在本机的讲义草稿？",
            "Replace the other handout draft on this device?",
          ),
        )
      )
        return;
      const opts = options();
      localStorage.setItem(
        draftKey,
        JSON.stringify({ identity, leads, current, opts }),
      );
      status(
        t(
          "草稿已保存在本机，使用相同题序可读取",
          "Saved locally. Reopen with the same puzzle order.",
        ),
      );
    } catch {
      status(t("草稿保存失败", "Could not save draft"));
    }
  };
  get("load").onclick = () => {
    try {
      const draft = JSON.parse(localStorage.getItem(draftKey) || "null");
      if (!draft || draft.identity !== identity)
        return status(
          t(
            "找不到题目和顺序一致的草稿",
            "No draft matches this worksheet and order",
          ),
        );
      for (const name of [
        "title",
        "intro",
        "summary",
        "mode",
        "lines",
        "notation",
        "orientation",
        "columns",
      ])
        get(name).value = draft.opts[name];
      for (const name of ["arrows", "notes", "coverage", "separate"])
        get(name).checked = draft.opts[name];
      if(typeof draft.opts.showLabels==="boolean")get("showLabels").checked=draft.opts.showLabels;
      leads.splice(0, leads.length, ...draft.leads);
      current = draft.current;
      go(0);
      status(t("已载入本机讲义草稿", "Local draft loaded"));
    } catch {
      status(t("无法载入草稿", "Could not load draft"));
    }
  };
  for (const button of d.querySelectorAll("[data-fmt]"))
    button.onclick = async () => {
      if (busy) return;
      busy = true;
      const fmt = button.dataset.fmt,
        opt = options();
      const controls = [
        ...d.querySelectorAll("button,select,input,textarea"),
      ].filter((x) => !x.disabled);
      controls.forEach((el) => (el.disabled = true));
      try {
        const list =
          get("scope").value === "one" ? [current] : rows.map((_, i) => i);
        const sections = [];
        let count = 0;
        for (const i of list) {
          const s = section(i, opt);
          for (const q of s.questions)
            for (const group of q.groups) count += group.cards.length;
          if (count > (fmt === "docx" ? 300 : 600))
            throw Error(
              t(
                "图数过多，请分批导出或改用关键局面",
                "Too many diagrams. Split the worksheet or use key positions.",
              ),
            );
          sections.push(s);
          if (sections.length % 10 === 0) {
            status(sections.length + " / " + list.length);
            await new Promise((r) => setTimeout(r, 0));
          }
        }
        const parts = blocks(sections, opt);
        let html = "",
          bytes;
        if (fmt === "docx")
          bytes = await handoutWord(parts, opt, figure, (n) =>
            status(n + " / " + count),
          );
        else
          html =
            "<style>@page{size:A4;margin:13mm}body{margin:0} @media screen{body{margin:18px auto;max-width:190mm;padding:0 12px}}" +
            css +
            "</style>" +
            render(parts, opt);
        const ok = await desk.saveSheet({
          html,
          bytes,
          format: fmt,
          teacher: true,
          handout: true,
        });
        status(
          ok ? t("讲义已导出", "Handout saved") : t("已取消", "Cancelled"),
        );
      } catch (e) {
        status(e.message);
      } finally {
        controls.forEach((el) => (el.disabled = false));
        busy = false;
      }
    };
  go(0);
}
