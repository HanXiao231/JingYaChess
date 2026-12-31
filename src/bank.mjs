import { button as b, t, esc } from "./puzzle-editor.mjs";
import { tags } from "./topics.cjs";
import { isEnglish } from "./language.mjs";
const size = (n) => (n / 1048576).toFixed(2) + " MiB";
export async function bankCenter(query, ids, apply, source) {
  const d = document.createElement("dialog");
  d.className = "studio";
  d.id = "banks10";
  document.body.append(d);
  d.showModal();
  const get = (s) => d.querySelector(s);
  const msg = (s) => (get("output").textContent = s);
  let rows = [],
    pending,
    working = false,
    mutated = false,
    changed = false,
    chosen = new Set(query.banks || []);
  const local = [
    ["@base", t("内置基础库", "Built in")],
    ["@mine", t("我的习题", "My puzzles")],
    ["@csv", t("CSV 扩展", "CSV imports")],
  ];
  const selected = () =>
    new Set(
      [...d.querySelectorAll("[data-bank]:checked")].map((x) => x.dataset.bank),
    );
  const names = () => [
    ...local,
    ...rows.filter((x) => x.enabled).map((x) => [x.id, x.name]),
  ];
  function render() {
    d.innerHTML =
      '<div class="heading"><strong>' +
      t("题库管理中心", "Puzzle bank manager") +
      "</strong>" +
      b("exit", t("关闭", "Close")) +
      '</div><article><div class="bankBar">' +
      b("import", t("＋ 导入题库", "＋ Import bank"), "main10") +
      b("export", t("导出题库", "Export bank")) +
      b("associate", t("启用双击打开", "Enable double-click")) +
      '</div><div id="bankStep"></div><h3>' +
      t("已安装的独立题库", "Installed banks") +
      " · " +
      rows.length +
      "</h3>" +
      (rows.length
        ? rows
            .map(
              (x, i) =>
                "<section><div><b>" +
                esc(x.name) +
                "</b> · v" +
                x.version +
                "<br><small>" +
                esc(x.author) +
                " · " +
                x.total +
                t(" 题", " puzzles") +
                " · " +
                size(x.bytes) +
                "</small></div><span>" +
                b(
                  "toggle:" + i,
                  x.enabled ? t("停用", "Disable") : t("启用", "Enable"),
                ) +
                b("remove:" + i, t("卸载", "Remove")) +
                "</span></section>",
            )
            .join("")
        : "<p>" +
          t(
            "将 .jybank 文件拖入窗口，或选择「导入题库」。导入前可核对来源和题量。",
            "Drop a .jybank file here or choose Import bank to review its source and contents.",
          ) +
          "</p>") +
      "<h3>" +
      t("联合筛选", "Combine banks") +
      "</h3><p>" +
      t(
        "可勾选多个来源，再使用原有的战术、阶段和杀棋条件。留空时显示全部已启用题库。",
        "Select several sources and combine with theme filters. Leave empty for all enabled banks.",
      ) +
      '</p><div class="bankChecks">' +
      names()
        .map(
          ([id, name]) =>
            '<label><input type="checkbox" data-bank="' +
            esc(id) +
            '" ' +
            (chosen.has(id) ? "checked" : "") +
            ">" +
            esc(name) +
            "</label>",
        )
        .join("") +
      "</div>" +
      b("apply", t("应用筛选", "Apply"), "main10") +
      b("clear", t("全部来源", "All sources")) +
      "</article><output></output>";
  }
  function form() {
    const opts = [
      ["current", t("当前筛选结果", "Filtered results")],
      ["category", t("当前分类", "Current category")],
      ["basket", t("当前题篮", "Current basket")],
      ["all", t("全部已启用习题", "All enabled puzzles")],
      ["mine", t("我的习题", "My puzzles")],
      ...rows.filter((r) => r.enabled).map((r) => [r.id, r.name]),
    ];
    get("#bankStep").innerHTML =
      "<h3>" +
      t("制作分享包", "Create a shareable bank") +
      '</h3><select id="scopeBank">' +
      opts
        .map(
          ([k, name]) =>
            '<option value="' + esc(k) + '">' + esc(name) + "</option>",
        )
        .join("") +
      '</select> <input id="bankName" maxlength="96" placeholder="' +
      t("题库名称", "Bank name") +
      '"> <input id="bankAuthor" maxlength="96" placeholder="' +
      t("作者（选填）", "Author (optional)") +
      '"><p><select id="bankVersion"><option value="">' +
      t("新建独立题库", "New independent bank") +
      "</option>" +
      rows
        .map(
          (x) =>
            '<option value="' +
            esc(x.id) +
            '">' +
            t("增量追加至 ", "Append to ") +
            esc(x.name) +
            " · v" +
            (x.version + 1) +
            "</option>",
        )
        .join("") +
      "</select></p><p>" +
      t(
        "每包最多 10 万题。增量包需先安装原包，由接收方确认后追加，不删除旧题。保留题干、提示、解析、答案树和来源，排除私人笔记、收藏和使用记录。仅分享有权分发的内容。",
        "Up to 100,000 puzzles. Updates append to an installed bank. Includes prompts, hints, explanations, lines and sources. Excludes notes, stars and usage. Share only authorized content.",
      ) +
      "</p>" +
      ["tags", "hints", "notes"]
        .map(
          (k, i) =>
            '<label><input type="checkbox" checked id="share200' +
            k +
            '">' +
            [
              t("主题标签", "Tags"),
              t("提示与标记", "Hints and marks"),
              t("公开解析", "Explanations"),
            ][i] +
            "</label>",
        )
        .join("") +
      "<p>" +
      t(
        "始终包含局面、题干、答案和来源。预览列出前三道题的实际公开字段。",
        "Position, prompts, solutions and sources are always included. Preview shows up to three projected items.",
      ) +
      "</p>" +
      "<details><summary>" +
      t("质量与先手配额", "Quality and side quotas") +
      "</summary>" +
      [
        ["likes", "最低好评", "Min. likes"],
        ["plays", "最低实战次数", "Min. plays"],
        ["deviation", "最大偏差", "Max. deviation"],
        ["plies", "最多半回合", "Max. plies"],
        ["total", "目标题数", "Total puzzles"],
        ["white", "白先比例 %", "White %"],
      ]
        .map(
          ([key, z, en]) =>
            "<label>" +
            t(z, en) +
            '<input type="number" min="0" step="1" id="rule200' +
            key +
            '" style="width:90px"></label>',
        )
        .join("") +
      "<p>" +
      t(
        "留空不限。先手比例须配合目标题数。质量条件排除缺失数据，按当前范围顺序选取。",
        "Blank means unlimited. Set a total for a side quota. Quality filters exclude unknown values. Uses selection order.",
      ) +
      "</p></details>" +
      b("previewExport", t("预览分享内容", "Preview shared fields")) +
      '<pre style="white-space:pre-wrap;max-height:180px;overflow:auto" id="preview200"></pre>' +
      b("save", t("保存 .jybank", "Save .jybank"), "main10");
  }
  async function run(k, arg) {
    if (working) return;
    if (k === "exit") return d.close();
    if (k === "export") {
      msg("");
      pending = null;
      await desk.bank("discard");
      return form();
    }
    if (k === "apply" || k === "clear") {
      chosen = k === "clear" ? new Set() : selected();
      changed = true;
      return d.close();
    }
    working = true;
    try {
      chosen = selected();
      if (k === "associate") {
        if (
          !confirm(
            t(
              "将当前用户的 .jybank 打开方式设为此版本？移动软件后需重新设置。",
              "Associate .jybank with this installation for the current Windows user? Repeat after moving it.",
            ),
          )
        )
          return;
        await desk.bank("associate");
        return msg(t("已注册打开方式", "File association registered"));
      }
      if (k === "save" || k === "previewExport") {
        const scope = get("#scopeBank").value;
        const q =
          scope === "current"
            ? { ...query, ids }
            : scope === "category"
              ? { category: query.category, ids }
              : scope === "basket"
                ? { category: "basket", ids }
                : scope === "all" || scope === "mine"
                  ? { category: scope }
                  : { category: "all", banks: [scope] };
        msg(t("正在核对答案并打包…", "Checking solutions and packing…"));
        const rules = {};
        for (const key of [
          "likes",
          "plays",
          "deviation",
          "plies",
          "total",
          "white",
        ]) {
          const input = get("#rule200" + key);
          if (!input.reportValidity()) return;
          if (input.value !== "") rules[key] = +input.value;
        }
        if (rules.white != null && !rules.total)
          throw Error(t("请填写目标题数", "Specify the total first"));
        const result = await desk.bank(
          k === "save" ? "export" : "previewExport",
          {
            include: {
              rules,
              ...Object.fromEntries(
                ["tags", "hints", "notes"].map((key) => [
                  key,
                  get("#share200" + key).checked,
                ]),
              ),
            },
            name: get("#bankName").value,
            author: get("#bankAuthor").value,
            query: q,
            update: get("#bankVersion").value,
          },
        );
        if (k === "previewExport") {
          get("#preview200").textContent = result.sample
            .map(
              (x, i) =>
                "#" +
                (i + 1) +
                " " +
                [
                  x.title,
                  x.fen,
                  x.tags,
                  x.source || x.sourceId,
                  x.answer,
                  ...(x.questions || []).flatMap((q) => [
                    q.zh,
                    q.en,
                    q.hint,
                    q.notes,
                    JSON.stringify(q.root),
                  ]),
                ]
                  .filter(Boolean)
                  .join("\n"),
            )
            .join("\n\n");
          return msg(
            t("预览题数 ", "Puzzles ") +
              result.total +
              " · " +
              size(result.bytes),
          );
        }
        return msg(
          result
            ? t("已导出 ", "Exported ") +
                result.total +
                " · " +
                size(result.bytes)
            : "",
        );
      }
      if (k === "import") {
        pending = null;
        get("#bankStep").replaceChildren();
        msg(
          t(
            "正在校验文件和逐题回放答案…",
            "Checking file and replaying solutions…",
          ),
        );
        pending = await desk.bank("preview", arg || {});
        msg("");
        if (!pending) return;
        const x = pending,
          prev = rows.find((r) => r.id === x.id);
        const duplicate = prev?.digest === x.digest;
        const conflict =
          (prev &&
            !duplicate &&
            (prev.version + 1 !== x.version ||
              x.author !== prev.author ||
              x.name !== prev.name)) ||
          (!prev && x.version > 1);
        get("#bankStep").innerHTML =
          "<h3>" +
          esc(x.name) +
          " · v" +
          x.version +
          "</h3><p>" +
          esc(x.author) +
          " · " +
          size(x.bytes) +
          " · " +
          x.total +
          t(" 题", " puzzles") +
          " · " +
          t("白先 ", "White ") +
          x.white +
          " / " +
          t("黑先 ", "Black ") +
          (x.total - x.white) +
          "</p><p>" +
          esc(
            x.tags
              .map(
                ([tag, n]) =>
                  (Object.hasOwn(tags, tag) ? tags[tag][+isEnglish()] : tag) +
                  " " +
                  n,
              )
              .join(" · "),
          ) +
          "</p><small>" +
          esc(x.license) +
          (x.personal && !duplicate && !conflict
            ? "</small><p>" +
              t(
                "与我的习题内容相同，默认复用，私人备注不改动。",
                "Matching personal puzzles will be reused. Private notes are unchanged.",
              ) +
              " × " +
              x.personal +
              '<br><label><input type="checkbox" id="separate101">' +
              t("另存独立副本", "Keep separate copies") +
              "</label></p><small>"
            : "") +
          "</small><p>" +
          (duplicate && x.repair
            ? b(
                "install",
                t("从原包恢复标签和来源", "Recover tags and sources") +
                  " · " +
                  x.repair,
                "main10",
              )
            : duplicate
              ? t("已安装此文件，无需重复导入。", "Already installed.")
              : conflict
                ? t(
                    "版本冲突，请先安装对应的原版或更新包。",
                    "Version conflict. Install the matching earlier version first.",
                  )
                : b(
                    "install",
                    prev
                      ? t("确认追加更新", "Confirm update")
                      : t("确认导入", "Confirm import"),
                    "main10",
                  )) +
          "</p>";
        return;
      }
      if (k === "remove" || (k === "toggle" && rows[arg].enabled)) {
        const courses = JSON.parse(
          localStorage.jyCourses094 || '{"courses":[]}',
        ).courses.flatMap((c) => c.units.flatMap((u) => u.sets.flat()));
        const affected = await desk.bank("impact", {
          id: rows[arg].id,
          courses,
        });
        const warn = affected.length
          ? t(
              "题篮或课程中有 ",
              "Unavailable puzzles in baskets or courses: ",
            ) +
            affected.length +
            t(" 道题会暂时无法使用，编号为 ", " · IDs ") +
            affected.slice(0, 6).join(", ") +
            t(
              "。重新启用或安装原包可恢复。",
              " Re-enable or reinstall to restore them.",
            )
          : "";
        if (
          (affected.length || k === "remove") &&
          !confirm(
            warn +
              " " +
              (k === "remove"
                ? t(
                    "卸载并先备份？共享题与原文件保留。",
                    "Back up and remove? Shared puzzles and files remain.",
                  )
                : t("仍要停用吗？", "Disable anyway?")),
          )
        )
          return;
      }
      if (!["install", "remove", "toggle"].includes(k)) return;
      const result = await desk.bank(k, {
        token: pending?.token,
        repair: !!pending?.repair,
        separate: !!get("#separate101")?.checked,
        id: rows[arg]?.id,
      });
      mutated = changed = true;
      rows = await desk.bank("list");
      chosen = new Set(
        [...chosen].filter((id) => names().some((x) => x[0] === id)),
      );
      render();
      if (result?.repaired)
        return msg(
          t("已恢复标签和来源 · ", "Restored tags and sources · ") +
            result.repaired,
        );
      if (k === "install")
        msg(
          t("安装完成 · 新增 / 复用 ", "Installed · New / reused ") +
            result.added +
            " / " +
            (result.linked - result.added),
        );
    } catch (e) {
      msg(e.message);
    } finally {
      working = false;
    }
  }
  d.addEventListener("input", () => {
    const p = get("#preview200");
    if (p) p.textContent = "";
  });
  d.onclick = (e) => {
    const action = e.target.closest("[data-do]")?.dataset.do;
    if (action) run(...action.split(":"));
  };
  d.oncancel = (e) => {
    if (working) e.preventDefault();
  };
  d.onclose = () => {
    desk.bank("discard");
    d.remove();
    if (changed) apply([...chosen], mutated);
  };
  d.addEventListener("incomingBank", () => run("import", { incoming: true }));
  d.ondrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files[0])
      run("import", { path: desk.bankDrop(e.dataTransfer.files[0]) });
  };
  render();
  try {
    await desk.tactics({ op: "workspace" });
    rows = await desk.bank("list");
    render();
    if (source) await run("import", source);
  } catch (e) {
    msg(e.message);
  }
}
