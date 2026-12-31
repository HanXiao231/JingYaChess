import { courseSamples } from "./curriculum.mjs";
import { isEnglish } from "./language.mjs";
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
const idsFor = (c) => [...new Set(c.units.flatMap((u) => u.sets.flat()))];
async function currentRefs(c, ids = idsFor(c)) {
  const refs = await desk.bank("courseRows", { ids });
  const stale = ids.filter(
    (id) => c.checks?.[id] && c.checks[id] !== refs[id].digest,
  );
  if (stale.length)
    throw Error(
      t(
        "题目已变动，请核对后移除并重新追加：",
        "Changed puzzle. Review, unlink and reassign: ",
      ) + stale.slice(0, 8).join(", "),
    );
  return refs;
}
export async function portableCourse(c) {
  const refs = await currentRefs(c);
  const text = JSON.stringify({
    version: 2,
    courses: [{ name: c.name, units: c.units }],
    puzzles: refs,
  });
  if (new TextEncoder().encode(text).length > 32e6)
    throw Error(t("超过 32 MB，请拆分课程", "Split courses above 32 MB"));
  return text;
}
export async function importCourse(raw, available) {
  if (![1, 2].includes(raw?.version))
    throw Error(t("课程版本无效", "Invalid course version"));
  const copy = courseData({ version: 1, courses: raw.courses });
  if (copy.courses.length > available)
    throw Error(t("最多 50 个课程", "Maximum 50 courses"));
  const ids = [...new Set(copy.courses.flatMap(idsFor))];
  if (!ids.length) return copy;
  if (raw.version === 1) {
    if (
      !confirm(
        t(
          "旧版课程只有本地题号，换电脑或迁移题库可能串题。仅在原题库中继续，并在上课前核对每题。确定继续？",
          "Legacy courses contain local IDs only. Continue only with the original library and check every puzzle before teaching. Continue?",
        ),
      )
    )
      return null;
    const refs = await desk.bank("courseRows", { ids });
    for (const c of copy.courses)
      c.checks = Object.fromEntries(
        idsFor(c).map((id) => [id, refs[id].digest]),
      );
    return copy;
  }
  const entries = ids.map((id) => {
    const ref = raw.puzzles?.[id];
    if (!ref?.item || typeof ref.digest !== "string")
      throw Error(t("课程缺少题目数据 #", "Missing course data #") + id);
    return { id, item: ref.item, digest: ref.digest };
  });
  let result = await desk.bank("matchCourse", { entries });
  if (result.missing) {
    if (
      !confirm(
        t("本机缺少或已停用的习题数为 ", "Missing or disabled puzzles: ") +
          result.missing +
          t(
            "。是否将所缺习题作为独立题库安装并追加课程？取消则不导入。",
            ". Install missing puzzles as a separate bank and append the course? Cancel to skip.",
          ),
      )
    )
      return null;
    result = await desk.bank("matchCourse", {
      entries,
      name: copy.courses[0].name,
      install: true,
    });
  }
  for (const c of copy.courses) {
    c.checks = {};
    for (const u of c.units)
      u.sets = u.sets.map((set) => [
        ...new Set(
          set.map((id) => {
            const mapped = result.mapped[id];
            if (!mapped) throw Error(t("无法匹配题目", "Unresolved puzzle"));
            c.checks[mapped] = raw.puzzles[id].digest;
            return mapped;
          }),
        ),
      ]);
  }
  return courseData(copy);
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
 ${btn("export", t("导出课程（含答案）", "Export with answers"))}</div>
 <details><summary>${t("添加配套示范、课堂与作业题", "Add ready-to-teach exercises")}</summary><p>${t("另建课程副本，每个知识点含示范、换色和左右镜像三种练习。示例不代表唯一解。", "Adds a separate course with a demonstration, color reversal and file reflection per topic. Examples need not be unique.")}</p>${btn("samples:0", t("启蒙与战术 · 39题", "Fundamentals · 39")) + btn("samples:1", t("残局与杀法 · 45题", "Endgames · 45"))}</details>
 <div class="row7"><input id="new9" maxlength="120" placeholder="${t("输入新名称", "New name")}">${btn("newCourse", t("新课程", "New course")) + btn("newUnit", t("加知识点", "Add unit"))}</div>
 <label>${t("导入课程副本 · JSON 文本", "Import copies · JSON text")}<input type="file" id="courseFile9" accept=".txt,.json"></label>
 <p>${t("新版课程可跨电脑使用，包含题目、答案及公开解析，不含私人备注。请先核对手填内容，仅与教师分享。", "Portable courses include puzzles, answers and explanations without private notes. Review free text before sharing with teachers.")}</p>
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
        target.value = "";
        if (f.size > 32e6) throw Error("32 MB maximum");
        const copy = await importCourse(
          JSON.parse((await f.text()).replace(/^\uFEFF/, "")),
          50 - doc.courses.length,
        );
        if (!copy) return;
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
      if (a === "samples") {
        if (doc.courses.length >= 50) throw Error("50 courses");
        const sample = builtIns().courses[n];
        sample.name += " · " + t("配套练习", "Practice");
        const records = courseSamples(n, isEnglish());
        sample.units.forEach((u, index) => {
          u.sets = [[3 * index + 1], [3 * index + 2], [3 * index + 3]];
        });
        const puzzles = await desk.bank("sampleRefs", {
          items: records.flat(),
        });
        const copy = await importCourse(
          { version: 2, courses: [sample], puzzles },
          50 - doc.courses.length,
        );
        if (!copy) return;
        i = doc.courses.length;
        j = 0;
        doc.courses.push(...copy.courses);
        update();
        return msg(t("已添加配套课程", "Course added"));
      }
      if (a === "export")
        return desk.save(c.name, "txt", await portableCourse(c));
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
        const assigned = [...new Set([...u.sets[n], ...basket])];
        if (assigned.length > 200)
          throw Error(t("每组最多 200 题", "Maximum 200 puzzles per set"));
        const refs = await currentRefs(c, basket);
        c.checks ??= {};
        for (const id of basket) c.checks[id] = refs[id].digest;
        u.sets[n] = assigned;
      }
      if (a === "unlink") u.sets[n] = u.sets[n].filter((x) => x !== +id);
      if (a === "paper" || a === "teach") {
        const ids = u.sets[n];
        if (!ids.length) return msg(t("请先追加题篮", "Append puzzles first"));
        await currentRefs(c, ids);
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
