import prep from "./prep.cjs";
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
  function advancedFilters() {
    const option = (key, zh, en, rows) =>
      "<label>" +
      t(zh, en) +
      select(
        key,
        [["", t("不限", "Any")], ...rows.map(([id, z, e]) => [id, t(z, e)])],
        filter[key],
      ) +
      "</label>";
    return (
      '<details class="advanced190" ' +
      (prep.keys.some((k) => filter[k]) ? "open" : "") +
      "><summary>" +
      t(
        "高级筛选 · 棋子位置、解析、引擎、用题日期",
        "Advanced · pieces, notes, engine and usage",
      ) +
      "</summary>" +
      '<div class="bar081">' +
      select(
        "piece190",
        Array.from("KQRBNPkqrbnp.", (c, i) => [
          c,
          i === 12
            ? t("空格", "Empty")
            : t(
                (i < 6 ? "白" : "黑") + "王后车象马兵"[i % 6],
                (i < 6 ? "White " : "Black ") +
                  ["king", "queen", "rook", "bishop", "knight", "pawn"][i % 6],
              ),
        ]),
        "K",
      ) +
      select(
        "file190",
        Array.from("abcdefgh", (k) => [k, k]),
        "e",
      ) +
      select(
        "rank190",
        Array.from("12345678", (k) => [k, k]),
        "1",
      ) +
      button("addSquare", t("加入位置", "Add square")) +
      button("clearSquares", t("清空位置", "Clear squares")) +
      "</div>" +
      input(
        "squares",
        "棋子位置 · 多格同时满足",
        "Piece placement · match all",
        filter.squares,
      ) +
      "<small>" +
      t(
        "输入 Ke1 ke8 .d4 表示白王 e1、黑王 e8、d4 空格。大写白，小写黑。",
        "Ke1 ke8 .d4 means white king on e1, black king on e8 and an empty d4. Uppercase is White.",
      ) +
      "</small>" +
      '<div class="pair081">' +
      option("explanation", "公开解析", "Public explanation", [
        ["yes", "有解析", "With notes"],
        ["no", "无解析", "Without notes"],
      ]) +
      option("firstChoices", "首问已录正确首着", "Recorded first moves", [
        ["one", "一种", "One"],
        ["many", "多种", "Multiple"],
        ["none", "未录入", "Missing"],
      ]) +
      option("auditState", "引擎逐着复核", "Engine line review", [
        ["pass", "全部符合", "All accepted"],
        ["differs", "有差异", "Differences"],
        ["pending", "待判断", "Uncertain"],
        ["none", "无记录", "No record"],
      ]) +
      option("usedMode", "区间内用题", "Usage in range", [
        ["used", "用过", "Used"],
        ["unused", "未用过", "Unused"],
      ]) +
      input("usedFrom", "起始日期", "From", filter.usedFrom, "date") +
      input("usedTo", "结束日期", "Through", filter.usedTo, "date") +
      "</div><small>" +
      t(
        "只填日期时查找期间用过的题。首着数仅统计录入的解法，不证明唯一解。",
        "Dates alone select puzzles used in that period. Recorded moves do not prove uniqueness.",
      ) +
      "</small></details>"
    );
  }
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

  ws.directories ??= [];
  let banks = query.banks || [],
    side = query.side || "";
  let plan = ws.lastPlan || {},
    presetName = "";
  const bands = [
    ["easy", "基础", "Easy"],
    ["medium", "进阶", "Intermediate"],
    ["hard", "挑战", "Advanced"],
  ];
  const children = [
    ["", "不限", "All"],
    ["few", "少子 ≤6", "Up to 6 pieces"],
    ["rook", "王车对王", "King and rook"],
    ["queen", "王后对王", "King and queen"],
    ["knight", "马双击", "Knight fork"],
    ["single", "单着无需回应", "One ply"],
    ["simple", "排除特殊规则", "No special moves"],
    ["clean", "仅一个非王棋子", "One non-king piece"],
    ...bands,
  ];
  const quotaKeys = [...groups[2], ...groups[3]];
  function options() {
    const counts = (keys) =>
      Object.fromEntries(
        keys.filter((k) => val("n_" + k)).map((k) => [k, +val("n_" + k)]),
      );
    return {
      total: +val("drawCount"),
      white: val("white") === "" ? null : +val("white"),
      quotas: counts(quotaKeys),
      levels: counts(bands.map((x) => x[0])),
      sort: find("#sort110").checked,
    };
  }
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
        advancedFilters() +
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
        input(
          "days",
          "近几天（空为全部日期）",
          "Past days (blank = all dates)",
          filter.days,
          "number",
        ) +
        "<label>" +
        t("儿童预设 / 难度", "Children / level") +
        select(
          "child",
          children.map(([k, z, e]) => [k, t(z, e)]),
          filter.child,
        ) +
        "</label>" +
        "<label>" +
        t("个人目录（含下级）", "Folder incl. children") +
        select(
          "directory",
          [
            ["", t("不限", "All")],
            ...ws.directories.map((x) => [
              x.path,
              x.path + " · " + x.ids.length,
            ]),
          ],
          filter.directory,
        ) +
        "</label>" +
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
        "<label>" +
        t("导入方案", "Import preset") +
        '<input type="file" accept=".json" id="import110"></label>' +
        "</div>" +
        ws.presets
          .map(
            (p, j) =>
              '<div class="bar081">' +
              button("load:" + j, esc(p.name)) +
              button("copyPlan:" + j, t("复制", "Copy")) +
              button("sharePlan:" + j, t("导出", "Export")) +
              button("forget:" + j, "×") +
              "</div>",
          )
          .join("") +
        "<hr><strong>" +
        t("按当前目录和条件抽题", "Draw from current folder and filters") +
        '</strong><div class="pair081">' +
        input(
          "drawCount",
          "总数（含锁定题）",
          "Total incl. locks",
          plan.total ?? 10,
          "number",
        ) +
        input(
          "white",
          "白先数量（可空）",
          "White to move (optional)",
          plan.white ?? "",
          "number",
        ) +
        "</div>" +
        "<details><summary>" +
        t("主题配额与难度分段", "Theme and level quotas") +
        "</summary><p>" +
        t(
          "每组余量随机补齐，每题只占一个主题。难度按自定 1–3 / 4–7 / 8–10，未设按 1 / 2–3 / 4+ 半步。",
          "Unassigned slots are free. One motif per puzzle. Levels 1–3 / 4–7 / 8–10, otherwise 1 / 2–3 / 4+ plies.",
        ) +
        '</p><div class="pair081">' +
        bands
          .map(([k, z, e]) => input("n_" + k, z, e, plan.levels?.[k], "number"))
          .join("") +
        quotaKeys
          .map((k) => input("n_" + k, ...tags[k], plan.quotas?.[k], "number"))
          .join("") +
        '</div></details><label><input type="checkbox" id="sort110" ' +
        (plan.sort ? "checked" : "") +
        ">" +
        t("由易到难", "Easy first") +
        "</label>" +
        button("draw", t("重抽未锁定题", "Replace unlocked items"));
    } else if (tab === "sets") {
      target.innerHTML =
        "<details><summary>" +
        t("个人目录 · 批量整理本篮", "Personal folders · organize basket") +
        "</summary>" +
        select(
          "from110",
          [
            ["", t("选择原目录", "Source folder")],
            ...ws.directories.map((f) => [
              f.path,
              f.path + " · " + f.ids.length,
            ]),
          ],
          "",
        ) +
        input(
          "path110",
          "目标路径，如 启蒙/第1课",
          "Target, e.g. Beginner/Lesson 1",
        ) +
        buttons([
          ["mkdir", "建目录", "Create"],
          ["fileCopy", "复制本篮", "Copy basket"],
          ["fileMove", "移动本篮", "Move basket"],
          ["unfile", "从原目录移除本篮", "Unfile basket"],
          ["rmdir", "删除空目录", "Delete empty folder"],
        ]) +
        "</details>" +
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
      find("#preset083").value = presetName;
      if (presetName)
        msg(
          t("方案范围 · 题库 ", "Preset · banks ") +
            (banks.length || t("全部", "all")) +
            " · " +
            (side === "w"
              ? t("白先", "White")
              : side === "b"
                ? t("黑先", "Black")
                : t("双方", "Both")),
        );
      if (
        filter.directory &&
        !ws.directories.some((x) => x.path === filter.directory)
      ) {
        find("#directory").add(
          new Option(
            filter.directory + t("（缺失）", " (missing)"),
            filter.directory,
            true,
            true,
          ),
        );
      }
      find("#import110").onchange = async (e) => {
        const file = e.target.files[0];
        if (!file || working) return;
        try {
          if (file.size > 65536) throw Error();
          const p = JSON.parse(await file.text());
          if (
            p.format !== "JYFilter1" ||
            typeof p.name !== "string" ||
            !p.name.trim() ||
            !p.filter ||
            !p.plan
          )
            throw Error();
          const f = {};
          for (const k of [
            "pieces",
            "steps",
            "plays",
            "days",
            "child",
            "status",
          ])
            if (typeof p.filter[k] === "string")
              f[k] = p.filter[k].slice(0, 40);
          for (const k of prep.keys)
            if (typeof p.filter[k] === "string")
              f[k] = p.filter[k].slice(0, 512);
          prep.criteria(f);
          for (const k of ["kids", "star"]) f[k] = p.filter[k] === true;
          f.themes = Object.keys(tags).filter(
            (k) =>
              Array.isArray(p.filter.themes) && p.filter.themes.includes(k),
          );
          let name = p.name.trim().slice(0, 80);
          while (ws.presets.some((x) => x.name === name)) name += " +";
          const clean = (keys) =>
            Object.fromEntries(
              keys
                .filter((k) => Number.isInteger(p.plan.quotas?.[k]))
                .map((k) => [k, p.plan.quotas[k]]),
            );
          const data = {
            total: Number(p.plan.total) || 10,
            white: p.plan.white == null ? null : Number(p.plan.white),
            sort: !!p.plan.sort,
            quotas: clean(quotaKeys),
            levels: Object.fromEntries(
              bands.map(([k]) => [k, Number(p.plan.levels?.[k]) || 0]),
            ),
          };
          ws.presets.push({ name, filter: f, plan: data });
          await save();
          paint();
          msg(t("已导入 ", "Imported ") + name);
        } catch {
          msg(t("无法导入方案", "Cannot import preset"));
        }
      };
      let timer,
        version = 0;
      target.oninput = () => {
        const id = ++version;
        clearTimeout(timer);
        timer = setTimeout(async () => {
          if (!target.isConnected) return;
          const label = find("#count091");
          const category = find("#scope091")?.checked ? "all" : query.category;
          try {
            const result = await desk.tactics({
              category,
              ids: category === "basket" ? basket(ws).ids : [],
              side,
              filter: collect(),
              banks,
              countOnly: true,
            });
            if (!result.cancelled && id === version && label.isConnected)
              label.textContent = result.total + t(" 题", " matches");
          } catch (e) {
            if (id === version && label.isConnected)
              label.textContent = e.message;
          }
        }, 180);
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
    find("#basket083 + b").textContent = b.ids.length;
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
            (tab === "filters" && !b.locks.includes(id)
              ? button("replace:" + j, t("换题", "Replace"))
              : "") +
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
    for (const k of [
      "text",
      "group",
      "status",
      "days",
      "directory",
      "child",
      ...prep.keys,
      ...filters.map((v) => v[0]),
    ])
      if (val(k)) f[k] = val(k);
    const themes = Array.from(
      d.querySelectorAll("[data-topic]:checked"),
      (el) => el.dataset.topic,
    );
    if (themes.length) f.themes = themes;
    prep.criteria(f);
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
          if (tab === "filters") {
            plan = options();
            filter = collect();
            presetName = val("preset083");
          }
          tab = k;
          return paint();
        case "addSquare":
        case "clearSquares": {
          const field = find("#squares");
          if (k === "clearSquares") field.value = "";
          else {
            const square = val("file190") + val("rank190");
            const existing = prep.squares(field.value);
            existing.set(
              (8 - Number(square[1])) * 8 + "abcdefgh".indexOf(square[0]),
              val("piece190"),
            );
            field.value = [...existing]
              .map(([i, c]) => c + "abcdefgh"[i % 8] + (8 - (i >> 3)))
              .join(" ");
          }
          field.dispatchEvent(new Event("input", { bubbles: true }));
          return;
        }
        case "apply":
        case "clear": {
          const nextFilter = k === "clear" ? {} : collect();
          if (find("#scope091")?.checked) query.category = "all";
          if (k === "apply") Object.assign(query, { banks, side });
          query.filter = nextFilter;
          query.page = 0;
          query.number = "";
          dirty = true;
          return d.close();
        }
        case "mkdir":
        case "fileCopy":
        case "fileMove":
        case "unfile":
        case "rmdir": {
          const path = val("path110")
            .split("/")
            .map((s) => s.trim())
            .filter(Boolean)
            .join("/");
          const src = ws.directories.find((x) => x.path === val("from110"));
          if (["fileMove", "unfile", "rmdir"].includes(k) && !src)
            return msg(t("请选择原目录", "Choose source"));
          if (k === "rmdir") {
            if (
              src.ids.length ||
              ws.directories.some((x) => x.path.startsWith(src.path + "/"))
            )
              return msg(t("请先清空目录及子目录", "Folder is not empty"));
            ws.directories.splice(ws.directories.indexOf(src), 1);
            break;
          }
          if (k !== "unfile" && (!path || path.length > 180))
            return msg(t("请输入目标路径", "Enter target path"));
          if (
            k !== "mkdir" &&
            (!b.ids.length ||
              !confirm(
                t("整理题篮，题数 ", "Organize basket, puzzles: ") +
                  b.ids.length,
              ))
          )
            return;
          if (k === "fileMove" || k === "unfile")
            src.ids = src.ids.filter((id) => !b.ids.includes(id));
          if (k !== "unfile") {
            let prefix = "";
            for (const part of path.split("/")) {
              prefix += (prefix ? "/" : "") + part;
              if (!ws.directories.some((x) => x.path === prefix))
                ws.directories.push({ path: prefix, ids: [] });
            }
            const dest = ws.directories.find((x) => x.path === path);
            if (k !== "mkdir") dest.ids = [...new Set([...dest.ids, ...b.ids])];
            ws.directories.sort((a, b) => a.path.localeCompare(b.path));
          }
          report = t("目录已更新", "Folders updated");
          break;
        }
        case "copyPlan": {
          plan = options();
          filter = collect();
          const p = structuredClone(ws.presets[j]);
          do {
            p.name += " +";
          } while (ws.presets.some((x) => x.name === p.name));
          ws.presets.push(p);
          break;
        }
        case "sharePlan": {
          const p = ws.presets[j],
            { group, text, directory, ...portable } = p.filter;
          if (
            await desk.tactics({
              op: "savePlan",
              data: {
                format: "JYFilter1",
                name: p.name,
                filter: portable,
                plan: p.plan || { total: 10 },
              },
            })
          )
            msg(
              t(
                "已导出，不含班名、关键词、目录和题目",
                "Exported without class, search text, folders or puzzles",
              ),
            );
          return;
        }
        case "preset": {
          const name = val("preset083");
          if (!name) return;
          const p = ws.presets.find((x) => x.name === name);
          plan = options();
          presetName = name;
          const data = { name, filter: collect(), plan, banks, side };
          if (p) Object.assign(p, data);
          else ws.presets.push(data);
          filter = collect();
          break;
        }
        case "forget":
          if (!confirm(t("删除方案？", "Delete preset?"))) return;
          ws.presets.splice(j, 1);
          break;
        case "load":
          banks = ws.presets[j].banks ?? query.banks ?? [];
          side = ws.presets[j].side ?? query.side ?? "";
          plan = ws.presets[j].plan || {};
          presetName = ws.presets[j].name;
          filter = { ...ws.presets[j].filter };
          for (const k of ["min", "max", "dev", "pop"]) delete filter[k];
          return paint();
        case "replace":
        case "draw": {
          filter = collect();
          plan = options();
          const locks = b.ids.filter((v) =>
            k === "replace" ? v !== id : b.locks.includes(v),
          );
          const result = await desk.tactics({
            category:
              find("#scope091")?.checked || query.category === "basket"
                ? "all"
                : query.category,
            banks,
            filter,
            side,
            draw: true,
            exclude: b.ids,
            plan: {
              ...plan,
              total: k === "replace" ? b.ids.length : plan.total,
              locks,
            },
          });
          if (!result.ids) {
            const labels = {
              total: t(
                "总数、配额或先手数无效",
                "Invalid total, quotas or side",
              ),
              locks: t("锁题无效或局面重复", "Invalid or duplicate locks"),
              limit: t("组合过多，请简化配额", "Search limit, simplify quotas"),
              conflict: t("锁题、先手与配额冲突", "Conflicting constraints"),
              w: t("白先", "White"),
              b: t("黑先", "Black"),
              "*": t("可用新题", "Fresh puzzles"),
              ...Object.fromEntries(bands.map(([k, z, e]) => [k, t(z, e)])),
            };
            return msg(
              t("原题篮已保留 · ", "Basket unchanged · ") +
                (labels[result.key] || tags[result.key]?.[+isEnglish()] || "") +
                (result.missing && result.key !== "total"
                  ? t(" 缺 ", " short by ") + result.missing
                  : ""),
            );
          }
          if (k === "replace")
            b.ids[j] = result.ids.find((x) => !locks.includes(x));
          else {
            if (
              b.ids.length &&
              !confirm(t("替换本篮未锁定项？", "Replace unlocked items?"))
            )
              return;
            b.ids = result.ids;
          }
          ws.lastPlan = plan;
          report = t("已选题 ", "Selected ") + b.ids.length;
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
      if (["up", "down", "lock", "drop", "draw", "replace"].includes(k))
        order();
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
