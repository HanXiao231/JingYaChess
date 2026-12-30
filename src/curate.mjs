import { esc, t, button } from "./puzzle-editor.mjs";
import { toast } from "./ui.mjs";
import { isEnglish } from "./language.mjs";
import { tags, groups, caption } from "./topics.cjs";
export function topic(r) {
  return caption(r, isEnglish()) || t("综合", "Mixed");
}
export const emptyWorkspace = () => ({
  active: 0,
  sets: [{ name: t("默认题篮", "Default basket"), ids: [], locks: [] }],
  presets: [],
});
export function basket(ws) {
  return ws.sets[ws.active];
}
export function tools(ws, query, selected, tab, refresh) {
  const d = document.createElement("dialog");
  d.className = "studio";
  d.id = "curate";
  document.body.append(d);
  d.showModal();
  const find = (s) => d.querySelector(s),
    val = (k) => find("#" + k)?.value?.trim() || "";
  const msg = (s) => (find(".notice").textContent = s);
  const save = () => desk.tactics({ op: "workspace", body: ws });
  let filter = { ...query.filter },
    dirty = false,
    working = false;
  const input = (key, zh, en, value = "", type = "text") =>
    "<label>" +
    t(zh, en) +
    '<input id="' +
    key +
    '" type="' +
    type +
    '" value="' +
    esc(value) +
    '"></label>';
  const select = (key, values, current) =>
    '<select id="' +
    key +
    '">' +
    values
      .map(
        ([k, name]) =>
          '<option value="' +
          esc(k) +
          '" ' +
          (k === current ? "selected" : "") +
          ">" +
          esc(name) +
          "</option>",
      )
      .join("") +
    "</select>";
  const filters = [
    ["pieces", "最多棋子", "Max pieces"],
    ["steps", "最多半步", "Max plies"],
    ["plays", "最低作答次数", "Min plays"],
  ];
  const states = [
    ["active", t("正常", "Active")],
    ["checked", t("教师已审核", "Approved")],
    ["best", t("精品", "Featured")],
    ["disputed", t("争议", "Disputed")],
    ["disabled", t("停用", "Disabled")],
  ];
  const buttons = (list) =>
    list.map(([k, z, e]) => button(k, t(z, e))).join("");
  function paint() {
    const b = basket(ws);
    d.innerHTML =
      '<div class="bar081 heading">' +
      button(
        "filters",
        t("筛选与抽题", "Filter and draw"),
        tab === "filters" ? "chosen" : "",
      ) +
      button("sets", t("选题篮", "Baskets"), tab === "sets" ? "chosen" : "") +
      button(
        "share",
        t("导入与分享", "Import and share"),
        tab === "share" ? "chosen" : "",
      ) +
      '<div class="grow"></div>' +
      button("exit", "✕") +
      '</div><div class="columns081"><section id="tools083"></section><section><div class="bar081">' +
      select(
        "basket083",
        ws.sets.map((s, j) => [j, s.name]),
        ws.active,
      ) +
      "<b>" +
      b.ids.length +
      "</b>" +
      button("view", t("浏览本篮", "Browse basket"), "primary") +
      '</div><div class="notice"></div><div id="order083"></div></section></div>';
    const target = find("#tools083");
    if (tab === "filters") {
      target.innerHTML =
        '<div class="bar081 filterBar091">' +
        button("apply", t("应用筛选", "Apply filters"), "primary") +
        button("clear", t("重置", "Clear")) +
        (query.category !== "all"
          ? '<label><input id="scope091" type="checkbox">' +
            t("全库", "All folders") +
            "</label>"
          : "") +
        '<strong id="count091"></strong></div><p>' +
        t(
          "同组满足任一项，不同组须同时满足。留空不限。",
          "Any within a group, all across groups. Leave blank for all.",
        ) +
        "</p>" +
        groups
          .map(
            (group, i) =>
              '<fieldset class="topics091"><legend>' +
              [
                t("类别", "Category"),
                t("阶段", "Phase"),
                t("杀棋步数", "Mate length"),
                t("战术主题", "Motifs"),
              ][i] +
              "</legend>" +
              group
                .map(
                  (k) =>
                    '<label><input type="checkbox" data-topic="' +
                    k +
                    '" ' +
                    ((filter.themes || [filter.theme]).includes(k)
                      ? "checked"
                      : "") +
                    ">" +
                    t(...tags[k]) +
                    "</label>",
                )
                .join("") +
              "</fieldset>",
          )
          .join("") +
        '<div class="bar081">' +
        select(
          "status",
          [["", t("全部状态", "All states")], ...states],
          filter.status,
        ) +
        "</div>" +
        input(
          "text",
          "标题、目录、标签、Lichess 编号",
          "Title, folder, tag or Lichess ID",
          filter.text,
        ) +
        '<div class="pair081">' +
        filters
          .map(([k, z, e]) => input(k, z, e, filter[k], "number"))
          .join("") +
        input("group", "排除该班已用题", "Exclude class", filter.group) +
        "</div>" +
        '<label><input id="kids" type="checkbox" ' +
        (filter.kids ? "checked" : "") +
        "> " +
        t(
          "启蒙 · ≤8 子、单着、无易位升变",
          "Beginner · up to 8 pieces, one ply, no castling or promotion",
        ) +
        "</label>" +
        '<label><input id="star" type="checkbox" ' +
        (filter.star ? "checked" : "") +
        "> " +
        t("仅收藏", "Favorites only") +
        "</label>" +
        '<div class="bar081"><input id="preset083" placeholder="' +
        t("筛选方案名", "Filter name") +
        '">' +
        button("preset", t("保存方案", "Save filters")) +
        "</div>" +
        ws.presets
          .map(
            (p, j) =>
              button("load:" + j, esc(p.name)) + button("forget:" + j, "×"),
          )
          .join("") +
        "<hr><strong>" +
        t("按当前目录和条件抽题", "Draw from current folder and filters") +
        '</strong><div class="pair081">' +
        input(
          "drawCount",
          "总数（含锁定题）",
          "Total incl. locks",
          10,
          "number",
        ) +
        input(
          "white",
          "白先数量（可空）",
          "White to move (optional)",
          "",
          "number",
        ) +
        "</div>" +
        button("draw", t("重抽未锁定题", "Replace unlocked items"));
    } else if (tab === "sets") {
      target.innerHTML =
        input("name083", "题篮名称", "Basket name", b.name) +
        '<div class="bar081">' +
        buttons([
          ["new", "新建", "New"],
          ["rename", "改名", "Rename"],
          ["clone", "复制", "Duplicate"],
          ["delete", "删除本篮", "Delete"],
        ]) +
        '</div><div class="bar081">' +
        select(
          "merge083",
          ws.sets.map((s, j) => [j, s.name]),
          ws.active,
        ) +
        button("merge", t("合并至本篮", "Merge into current")) +
        "</div><hr>" +
        input("class083", "班级（不填写学生姓名）", "Class name only") +
        input("purpose", "用途", "Purpose", t("课堂", "Lesson")) +
        button("mark", t("记录本篮使用", "Log basket use")) +
        '<hr><div class="bar081">' +
        select("newStatus", states, "active") +
        button("markOne", t("标记当前题", "Set selected status")) +
        button("markAll", t("批量标记本篮", "Set basket status")) +
        "</div><p>" +
        t(
          "锁定题目可在重抽时保留。停用和争议题不会被新抽取。",
          "Lock items to keep them when drawing. Disabled and disputed entries are excluded from new draws.",
        ) +
        "</p>";
      target.innerHTML +=
        "<hr><strong>" +
        t("批量修改本篮自编题", "Edit personal puzzles in basket") +
        "</strong>" +
        input("tags083", "统一标签", "Tags") +
        input("folder083", "移动到目录", "Folder") +
        input(
          "zh083",
          "统一中文题干（含所有小问）",
          "Chinese prompt for all questions",
        ) +
        button("bulk", t("预览并修改", "Preview and apply")) +
        button("undo", t("撤销上次批量修改", "Undo batch"));
    } else {
      target.innerHTML =
        "<h3>" +
        t("导入本地题库", "Import a local file") +
        "</h3><p>" +
        t(
          "支持旧版 0.8.0–0.8.2 本地数据/Tactics/personal.sqlite（合并自编题与原 64 题收藏），Lichess CSV、CSV.ZST 或本软件分享的 JSON。扩展题按批次校验并跳过相同 FEN，不覆盖收藏。",
          "Choose a 0.8.0–0.8.2 personal.sqlite file, Lichess CSV, CSV.ZST or a shared JSON set. New positions are checked in batches.",
        ) +
        "</p>" +
        input(
          "limit083",
          "最多新增实战题（1～1000000）",
          "Maximum new Lichess positions",
          10000,
          "number",
        ) +
        button("import", t("选择文件并导入", "Choose and import")) +
        "<hr><h3>" +
        t("分享当前题篮", "Share current basket") +
        "</h3><p>" +
        t(
          "包含局面、公开题干、标签和来源。默认排除答案、老师私注和用题记录。请选择新文件名。",
          "Includes positions, prompts, tags and sources. No private notes or class history. Choose a new filename.",
        ) +
        '</p><label><input type="checkbox" id="solutions"> ' +
        t(
          "包含答案、着法注释和解析",
          "Include solutions, annotations and explanations",
        ) +
        "</label>" +
        button("export", t("导出 JSON", "Export JSON"));
    }
    if (tab === "filters") {
      let timer,
        version = 0;
      target.oninput = () => {
        const id = ++version;
        clearTimeout(timer);
        timer = setTimeout(async () => {
          if (!target.isConnected) return;
          const label = find("#count091");
          const category = find("#scope091")?.checked ? "all" : query.category;
          const result = await desk.tactics({
            category,
            ids: category === "basket" ? basket(ws).ids : [],
            side: query.side,
            filter: collect(),
            banks: query.banks,
            countOnly: true,
          });
          if (!result.cancelled && id === version && label.isConnected)
            label.textContent = result.total + t(" 题", " matches");
        }, 125);
      };
      target.oninput();
    }
    find("#basket083").onchange = (e) => {
      ws.active = +e.target.value;
      save();
      paint();
    };
    order();
  }
  function order() {
    const b = basket(ws);
    find("#order083").innerHTML =
      b.ids
        .map(
          (id, j) =>
            '<div class="bar081"><span>' +
            (j + 1) +
            ".</span>" +
            button("jump:" + j, "#" + id) +
            '<div class="grow"></div>' +
            button(
              "lock:" + j,
              b.locks.includes(id) ? t("已锁", "Locked") : t("锁定", "Lock"),
            ) +
            button("up:" + j, "↑") +
            button("down:" + j, "↓") +
            button("drop:" + j, "×") +
            "</div>",
        )
        .join("") ||
      t("在习题预览里点击「加入题篮」。", "Add puzzles in the preview.");
  }
  function collect() {
    const f = { kids: find("#kids").checked, star: find("#star").checked };
    for (const k of ["text", "group", "status", ...filters.map((v) => v[0])])
      if (val(k)) f[k] = val(k);
    const themes = Array.from(
      d.querySelectorAll("[data-topic]:checked"),
      (el) => el.dataset.topic,
    );
    if (themes.length) f.themes = themes;
    return f;
  }
  d.oncancel = (e) => {
    if (working && !find("[data-do=pauseImport]")) e.preventDefault();
  };
  d.onclose = () => {
    desk.care("cancelSearch", { countOnly: true });
    d.remove();
    if (dirty) refresh();
  };
  d.onclick = async (e) => {
    const action = e.target.closest("[data-do]")?.dataset.do;
    if (working && action === "exit" && find("[data-do=pauseImport]"))
      return d.close();
    if (working && action === "pauseImport") return desk.care("pause");
    if (working && action === "stopImport") return desk.care("stop");
    if (!action || working) return;
    const [k, num] = action.split(":"),
      j = +num,
      b = basket(ws),
      id = b.ids[j],
      name = val("name083");
    let report = "";
    working = true;
    try {
      switch (k) {
        case "exit":
          return d.close();
        case "sets":
        case "share":
        case "filters":
          tab = k;
          return paint();
        case "apply":
        case "clear":
          if (find("#scope091")?.checked) query.category = "all";
          query.filter = k === "clear" ? {} : collect();
          query.page = 0;
          query.number = "";
          dirty = true;
          return d.close();
        case "preset": {
          const name = val("preset083");
          if (!name) return;
          const p = ws.presets.find((x) => x.name === name);
          if (p) p.filter = collect();
          else ws.presets.push({ name, filter: collect() });
          filter = collect();
          break;
        }
        case "forget":
          ws.presets.splice(j, 1);
          break;
        case "load":
          filter = { ...ws.presets[j].filter };
          for (const k of ["min", "max", "dev", "pop"]) delete filter[k];
          return paint();
        case "draw": {
          const n = +val("drawCount"),
            white = val("white");
          if (
            !Number.isInteger(n) ||
            n < 1 ||
            n > 500 ||
            n < b.locks.length ||
            (white && (!Number.isInteger(+white) || +white > n || +white < 0))
          )
            return msg(
              t(
                "数量须为 1–500，且不能少于锁定数",
                "Check total and locked count",
              ),
            );
          filter = collect();
          const draw = (size, side) =>
            size
              ? desk.tactics({
                  ...query,
                  category:
                    find("#scope091")?.checked || query.category === "basket"
                      ? "all"
                      : query.category,
                  filter,
                  banks: query.banks,
                  draw: size,
                  side,
                  exclude: b.locks,
                })
              : [];
          let picks;
          if (white) {
            const w = (
              await desk.tactics({
                category: "basket",
                ids: b.locks,
                side: "w",
              })
            ).total;
            if (+white < w || n - white < b.locks.length - w || query.side)
              return msg(
                t(
                  "请核对锁定题比例，并将行棋方切到双方",
                  "Check locks and select both sides",
                ),
              );
            picks = [
              ...(await draw(+white - w, "w")),
              ...(await draw(n - white - b.locks.length + w, "b")),
            ];
          } else picks = await draw(n - b.locks.length, query.side);
          if (picks.length + b.locks.length < n)
            return msg(
              t(
                "题量不足，保留原题篮。缺 ",
                "Not enough matches. Basket unchanged. Missing ",
              ) +
                (n - b.locks.length - picks.length),
            );
          if (
            b.ids.length &&
            !confirm(t("替换本篮未锁定项？", "Replace unlocked items?"))
          )
            return;
          b.ids = [...b.ids.filter((v) => b.locks.includes(v)), ...picks];
          report = t("已抽取 ", "Selected ") + n;
          break;
        }
        case "jump":
        case "view":
          Object.assign(query, {
            category: k === "view" ? "basket" : "all",
            filter: {},
            side: "",
            page: 0,
            number: k === "jump" ? String(id) : "",
          });
          dirty = true;
          return d.close();
        case "lock":
          b.locks = b.locks.includes(id)
            ? b.locks.filter((x) => x !== id)
            : [...b.locks, id];
          break;
        case "drop":
          b.ids.splice(j, 1);
          b.locks = b.locks.filter((x) => x !== id);
          break;
        case "up":
        case "down": {
          const to = j + (k === "up" ? -1 : 1);
          if (to < 0 || to >= b.ids.length) return;
          b.ids.splice(to, 0, ...b.ids.splice(j, 1));
          break;
        }
        case "new":
        case "clone":
        case "rename": {
          if (!name || ws.sets.some((s) => s.name === name))
            return msg(t("请输入新名称", "Enter an unused name"));
          if (k === "rename") b.name = name;
          else
            ws.active =
              ws.sets.push(
                k === "clone"
                  ? { ...structuredClone(b), name }
                  : { name, ids: [], locks: [] },
              ) - 1;
          break;
        }
        case "delete":
          if (
            ws.sets.length < 2 ||
            !confirm(
              t("删除此题篮？不删除原题。", "Delete basket? Puzzles are kept."),
            )
          )
            return;
          ws.sets.splice(ws.active, 1);
          ws.active = 0;
          break;
        case "merge":
          b.ids = [...new Set([...b.ids, ...ws.sets[+val("merge083")].ids])];
          break;
        case "mark":
          if (!val("class083") || !b.ids.length)
            return msg(
              t("请填写班级并选择题目", "Enter a class and select puzzles"),
            );
          await desk.tactics({
            op: "mark",
            ids: b.ids,
            group: val("class083"),
            purpose: val("purpose"),
          });
          report = t("已记录", "Recorded");
          break;
        case "markOne":
        case "markAll": {
          const ids = k === "markOne" ? [selected?.id].filter(Boolean) : b.ids;
          if (
            !ids.length ||
            !confirm(
              t("更新状态，题数 ", "Change status for ") + ids.length + "?",
            )
          )
            return;
          await desk.tactics({ op: "status", ids, name: val("newStatus") });
          report = t("已更新", "Updated");
          break;
        }
        case "bulk": {
          const ids = b.ids.filter((v) => v >= 1000001 && v < 10000000);
          const changes = {
            tags: val("tags083"),
            folder: val("folder083"),
            zh: val("zh083"),
          };
          if (!ids.length || !Object.values(changes).some(Boolean))
            return msg(
              t(
                "请在篮中加入自编题并填写字段",
                "Add personal puzzles and enter a change",
              ),
            );
          if (
            !confirm(
              t(
                "仅修改以下自编题，空字段不变",
                "Only change the following IDs. Blank fields stay unchanged",
              ) +
                "\n" +
                ids.join(", ") +
                "\n" +
                Object.values(changes).filter(Boolean).join(" · "),
            )
          )
            return;
          report =
            t("已更新 ", "Updated ") +
            (await desk.tactics({ op: "bulk", ids, changes }));
          break;
        }
        case "undo":
          report =
            t("已撤销 ", "Restored ") + (await desk.tactics({ op: "undo" }));
          break;
        case "import": {
          msg(t("正在导入，请勿关闭", "Importing…"));
          const ctrl = document.createElement("div");
          ctrl.innerHTML =
            button("pauseImport", t("暂停 / 继续", "Pause / resume")) +
            button("stopImport", t("停止", "Stop"));
          e.target.after(ctrl);
          const timer = setInterval(async () => {
            const j = await desk.care("progress");
            if (j.running)
              msg(
                (j.paused
                  ? t("已暂停", "Paused")
                  : t("后台导入", "Importing")) +
                  " · " +
                  j.percent +
                  "% · " +
                  j.scanned +
                  " / " +
                  j.added,
              );
          }, 600);
          const info = await desk
            .tactics({
              op: "importSet",
              limit: +val("limit083"),
            })
            .finally(() => {
              clearInterval(timer);
              ctrl.remove();
            });
          if (!d.open) {
            if (info) {
              refresh();
              toast(
                info.cancelled
                  ? t("导入已停止", "Stopped")
                  : t("导入已完成", "Import finished"),
              );
            }
            return;
          }
          if (!info) return msg("");
          dirty = true;
          return msg(
            t("已读取 / 新增 / 无效 ", "Scanned / added / invalid ") +
              [info.scanned, info.added, info.rejected].join(" / ") +
              (info.stars != null ? " · ★ " + info.stars : ""),
          );
        }
        case "export":
          if (!b.ids.length) return msg(t("题篮为空", "Empty basket"));
          return msg(
            t("已导出 ", "Exported ") +
              ((await desk.tactics({
                op: "exportSet",
                ids: b.ids,
                solutions: find("#solutions").checked,
              })) || 0),
          );
      }
      dirty = true;
      await save();
      if (["up", "down", "lock", "drop", "draw"].includes(k)) order();
      else paint();
      msg(report);
    } catch (error) {
      if (!d.open) toast(error.message);
      else msg(error.message);
    } finally {
      working = false;
    }
  };
  paint();
}
