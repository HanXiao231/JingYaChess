import { t, esc, button as btn } from "./puzzle-editor.mjs";
import { courseData } from "./forge-core.mjs";
import { openSheet } from "./sheet-ui.mjs";
import { lecture } from "./lecture.mjs";
const store = "jyCourses094";
const unit = (name) => ({ name, sets: [[], [], []] });
function builtIns() {
  return {
    version: 1,
    courses: [
      {
        name: t("启蒙与战术", "Fundamentals"),
        units: [
          ["走棋、吃子与保护", "Moves, captures and defense"],
          ["将军、应将、将死与逼和", "Check, escape, mate and stalemate"],
          ["一步杀", "Mate in one"],
          ["得子", "Material gain"],
          ["双击", "Fork"],
          ["牵制", "Pin"],
          ["串击", "Skewer"],
          ["闪击、闪将与双将", "Discoveries and double checks"],
          ["二步杀组合", "Mate in two"],
          ["引离与引入", "Deflection and attraction"],
          ["消除防御", "Removing a defender"],
          ["三步综合", "Three-move tactics"],
          ["实战计算", "Game calculation"],
        ].map((pair) => unit(t(...pair))),
      },
      {
        name: t("残局与杀法", "Endgames and mates"),
        units: [
          ["后王残局", "Queen ending"],
          ["车王残局", "Rook ending"],
          ["双车", "Two rooks"],
          ["双象", "Two bishops"],
          ["马象", "Bishop and knight"],
          ["底线杀", "Back rank"],
          ["闷杀", "Smothered mate"],
          ["阿拉伯杀法", "Arabian mate"],
          ["阿纳斯塔西娅杀法", "Anastasia’s mate"],
          ["博登杀法", "Boden’s mate"],
          ["交叉双象", "Crossed bishops"],
          ["后象", "Queen and bishop"],
          ["后马", "Queen and knight"],
          ["车马", "Rook and knight"],
          ["兵与升变", "Pawns and promotion"],
        ].map((pair) => unit(t(...pair))),
      },
    ],
  };
}
export function coursePanel(root, basket, msg) {
  let doc = localStorage.getItem(store)
      ? courseData(JSON.parse(localStorage.getItem(store)))
      : builtIns(),
    i = 0,
    j = 0;
  const find = (sel) => root.querySelector(sel);
  const view = () => {
    const c = doc.courses[i],
      u = c.units[j];
    root.innerHTML = `<div><h3>${t("课程体系", "Curriculum")}</h3><div class="row7"><select id="course9">${doc.courses.map((r, n) => `<option value="${n}" ${i === n ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</select>
 ${btn("export", t("导出", "Export"))}</div>
 <div class="row7"><input id="new9" maxlength="120" placeholder="${t("输入新名称", "New name")}">${btn("newCourse", t("新课程", "New course")) + btn("newUnit", t("加知识点", "Add unit"))}</div>
 <label>${t("导入课程副本 · JSON 文本", "Import copies · JSON text")}<input type="file" id="courseFile9" accept=".txt,.json"></label>
 <p>${t("导出包括名称、顺序和题号，不含题目正文。请在同一题库下使用。", "Exports contain names, order and IDs. Use with the same puzzle library.")}</p>
 <div class="units9">${c.units.map((v, n) => btn("unit:" + n, n + 1 + " · " + esc(v.name), n === j ? "chosen" : "")).join("")}</div></div><div>
 ${
   !u
     ? ""
     : `<h2>${esc(u.name)}</h2><div class="row7">${btn("up", "↑") + btn("down", "↓") + btn("removeUnit", t("移除知识点", "Remove unit"))}</div>
 ${[
   t("示范题", "Demonstration"),
   t("课堂题", "Classwork"),
   t("课后题", "Homework"),
 ]
   .map(
     (name, n) => `<h3>${name} · ${u.sets[n].length}</h3>
 <div class="row7">${btn("assign:" + n, t("追加当前题篮", "Append basket")) + btn("teach:" + n, t("讲解", "Teach")) + btn("paper:" + n, t("组卷", "Worksheet"))}</div>
 <div>${u.sets[n].map((id) => btn("unlink:" + n + ":" + id, "#" + id + " ×")).join("")}</div>`,
   )
   .join("")}`
 }</div>`;
  };
  function save() {
    const clean = courseData(doc);
    localStorage.setItem(store, JSON.stringify(clean));
    doc = clean;
    view();
  }
  function update() {
    try {
      save();
    } catch (e) {
      doc = courseData(
        JSON.parse(localStorage.getItem(store) || JSON.stringify(builtIns())),
      );
      i = j = 0;
      view();
      throw e;
    }
  }
  view();
  return {
    async change(target) {
      if (target.id === "course9") {
        i = +target.value;
        j = 0;
        view();
      }
      if (target.id === "courseFile9" && target.files[0]) {
        const f = target.files[0];
        if (f.size > 2e6) throw Error("2 MB maximum");
        const copy = courseData(
          JSON.parse((await f.text()).replace(/^\uFEFF/, "")),
        );
        i = doc.courses.length;
        j = 0;
        doc.courses.push(...copy.courses);
        update();
        msg(t("已追加课程副本", "Copies imported"));
      }
    },
    async act(a, k, id) {
      const c = doc.courses[i],
        u = c.units[j],
        name = find("#new9").value.trim(),
        n = +k;
      if (a === "export")
        return desk.save(
          c.name,
          "txt",
          JSON.stringify({ version: 1, courses: [c] }, null, 2),
        );
      if (a === "unit") {
        j = n;
        return view();
      }
      if (a === "newCourse" || a === "newUnit") {
        if (!name) return msg(t("请先输入名称", "Enter a name first"));
        if (a === "newCourse") {
          i = doc.courses.push({ name, units: [] }) - 1;
          j = 0;
        } else j = c.units.push(unit(name)) - 1;
        return update();
      }
      if (!u) return;
      if (a === "up" || a === "down") {
        const to = Math.max(
          0,
          Math.min(c.units.length - 1, j + (a === "up" ? -1 : 1)),
        );
        c.units.splice(to, 0, ...c.units.splice(j, 1));
        j = to;
      }
      if (a === "removeUnit") {
        if (
          !confirm(
            t(
              "移除知识点？原题保留。",
              "Remove this unit? Puzzles will be kept.",
            ),
          )
        )
          return;
        c.units.splice(j, 1);
        j = Math.max(0, j - 1);
      }
      if (a === "assign") {
        if (!basket.length)
          return msg(t("当前题篮为空", "The basket is empty"));
        u.sets[n] = [...new Set([...u.sets[n], ...basket])];
      }
      if (a === "unlink") u.sets[n] = u.sets[n].filter((x) => x !== +id);
      if (a === "paper" || a === "teach") {
        const ids = u.sets[n];
        if (!ids.length) return msg(t("请先追加题篮", "Append puzzles first"));
        if (a === "paper") return openSheet(ids);
        const rows = [];
        for (let page = 0; page * 24 < ids.length; page++)
          rows.push(
            ...(await desk.tactics({ category: "basket", ids, page })).rows,
          );
        if (rows.length !== ids.length)
          throw Error(t("部分题号不存在", "Some puzzle IDs are missing"));
        return lecture(rows, ids[0], ids, null, n === 0 ? "talk" : "quiz");
      }
      update();
    },
  };
}
