import { button as b, t, esc } from "./puzzle-editor.mjs";
import { openSheet } from "./sheet-ui.mjs";
import { store } from "./material-ui.mjs";

const mb = (n) => (n / 1048576).toFixed(2) + " MB";
const keep = (k) => /^(jy|editor081-|tactics-|prompt081)/.test(k);
async function extras() {
  const scan = await store(true);
  return {
    prefs: Object.fromEntries(
      Object.keys(localStorage)
        .filter(keep)
        .map((k) => [k, localStorage.getItem(k)]),
    ),
    scan: await scan(),
  };
}
export async function careCenter(refresh) {
  let info = await desk.care("info"),
    tab = "files";
  const d = document.createElement("dialog");
  d.className = "studio";
  d.id = "care10";
  document.body.append(d);
  const get = (s) => d.querySelector(s),
    notice = (s) => (get("output").textContent = s);
  const sections = {
    files: t("备份与恢复", "Backups"),
    tasks: t("性能与任务", "Performance"),
    update: t("资源与更新", "Resources"),
    help: t("使用帮助", "Offline guide"),
  };
  const card = (title, content) =>
    "<section><h3>" + title + "</h3>" + content + "</section>";
  const guide = () =>
    card(
      t("三步备课", "Prepare a lesson"),
      t(
        "① 选择基础题或在「生成与审核」中按主题出题。双击试走，点击棋子查看合法走法。② 加入题篮，长按拖动排序。③ 进入战术课堂，或在组卷中选择学生卷和教师答案。",
        "1. Choose or generate puzzles. Double-click to solve and select a piece to see legal moves. 2. Add to a basket and hold to reorder. 3. Open Classroom or export student sheets and teacher keys.",
      ) +
        "<p>" +
        b("sample", t("打开六题示例卷", "Open sample worksheet")) +
        b("dismiss", t("不再显示备课提示", "Dismiss tip")) +
        "</p>",
    ) +
    card(
      t("常见问题", "FAQ"),
      t(
        "教材录题时先导入一页清晰的试卷，检查棋盘边框、朝向、先手和答案，确认后再入库。课堂左上角或 Esc 退出。组卷时学生卷不含解答，教师卷的 JYWS 会保存答案和原题资料，请勿发给学生。",
        "Scan a clear worksheet page and verify boundaries, orientation, turn and solutions before saving. Exit class at top left or with Esc. Student exports omit solutions. Teacher JYWS includes source records and answers. Keep it private.",
      ),
    );
  function paint() {
    const { limits: l } = info;
    let html = "";
    if (tab === "files") {
      html =
        card(
          t("试卷与草稿", "Worksheets"),
          '<input hidden id="load10" type="file" accept=".jyws">' +
            b("load", t("打开 JYWS 试卷", "Open JYWS")) +
            (localStorage.jyPaperDraft
              ? b("draft", t("恢复上次试卷", "Last worksheet"))
              : "") +
            (info.interrupted
              ? "<p>" +
                t(
                  "上次未正常退出，请检查试卷及编题草稿。",
                  "Unexpected exit. Check worksheet and puzzle drafts.",
                ) +
                "</p>"
              : ""),
        ) +
        card(
          t("本地战术资料", "Local tactics data") + " · " + mb(info.size),
          esc(info.dir) +
            "<p>" +
            t(
              "手动备份包含个人题库、扩展、收藏、题篮、课程、试卷和扫描草稿。自动备份仅含战术数据库。手动备份不自动清理。棋谱库请单独保管。",
              "Manual snapshots include the tactics database, courses, sheets and scan drafts. Automatic snapshots cover the database only. Manual snapshots are retained. Keep your game library separately.",
            ) +
            "</p>" +
            b("backup", t("立即备份", "Back up now")) +
            b("location", t("更改备份目录", "Backup folder")) +
            b("restore", t("选择备份目录恢复", "Restore from folder")) +
            b(
              "migrate",
              t("迁入旧版 Tactics 目录", "Migrate old Tactics folder"),
            ),
        ) +
        card(
          t("可再生缓存", "Regenerable cache") + " · " + mb(info.cache),
          b("cache", t("清理浏览器缓存", "Clear browser cache")) +
            t(
              " 保留原图、题库和草稿。",
              " Keeps originals, puzzles and drafts.",
            ),
        ) +
        card(
          t("备份记录", "Snapshots") + " · " + info.backups.length,
          esc(info.folder) +
            "<p>" +
            esc(info.warning) +
            "</p>" +
            info.backups
              .map(
                (x) =>
                  '<div class="bk10">' +
                  esc(new Date(x.time).toLocaleString()) +
                  " · " +
                  (x.full ? t("手动", "Manual") : t("数据库", "Database")) +
                  " · " +
                  mb(x.size) +
                  b(x.name, t("恢复", "Restore")) +
                  "</div>",
              )
              .join(""),
        );
    } else if (tab === "tasks") {
      html =
        card(
          t("引擎资源上限", "Engine limits") + " · " + info.memory + " MB",
          '<select id="mode10">' +
            ["balanced", "eco", "fast", "auto", "custom"]
              .map(
                (k, i) =>
                  '<option value="' +
                  k +
                  '" ' +
                  (info.mode === k ? "selected" : "") +
                  ">" +
                  t(
                    ["均衡", "节能", "高性能", "自动", "自定义"][i],
                    ["Balanced", "Eco", "Performance", "Auto", "Custom"][i],
                  ) +
                  "</option>",
              )
              .join("") +
            "</select> " +
            t("自定义线程", "Custom threads") +
            ' <input id="threads10" type="number" min="1" max="16" value="' +
            l.threads +
            '"> Hash MB <input id="hash10" type="number" min="32" max="512" value="' +
            l.hash +
            '"><p>' +
            t("自动备份保留数（2–50）", "Automatic snapshots to keep (2–50)") +
            ' <input id="keep10" type="number" min="2" max="50" value="' +
            info.keep +
            '">' +
            b("settings", t("应用", "Apply")) +
            "</p>" +
            t("当前上限", "Current limits") +
            " · " +
            l.threads +
            " × CPU · " +
            l.hash +
            " MB" +
            (l.low ? t(" · 内存偏低，已降载", " · Low memory") : ""),
        ) +
        card(
          t("Lichess 批量导入", "Lichess import"),
          '<p id="job10"></p>' +
            '<label><input type="checkbox" id="slow10" ' +
            (info.task.slow ? "checked" : "") +
            ">" +
            t("低优先级", "Low priority") +
            "</label>" +
            b("pause", t("暂停 / 继续", "Pause / resume")) +
            b("stop", t("停止导入和引擎", "Stop import and engines")) +
            "<p>" +
            t(
              "进入战术课堂自动暂停导入。重新选择同一未改动文件可续传，系统会跳过已保存的行。",
              "Classroom pauses import. Select the same unchanged file to resume from the checkpoint.",
            ) +
            " " +
            (info.checkpoint || "") +
            "</p>",
        ) +
        card(
          t(
            "最近导入记录 · 已读 / 新增 / 无效",
            "Recent imports · Scanned / added / invalid",
          ),
          info.history
            .map(
              (j) =>
                "<p>" +
                esc(new Date(j.started).toLocaleString()) +
                " · " +
                esc([j.scanned, j.added, j.rejected || 0].join(" / ")) +
                " · " +
                (j.cancel
                  ? t("已停止", "Stopped")
                  : j.percent === 100
                    ? t("完成", "Done")
                    : t("中断", "Interrupted")) +
                "</p>",
            )
            .join("") || "—",
        );
    } else if (tab === "update") {
      html =
        card(
          t("离线资源", "Offline resources"),
          b(
            "resources",
            t("校验基础库、引擎和识别资源", "Verify bundled resources"),
          ) +
            b(
              "repair",
              t("从同版完整目录修复", "Repair from matching installation"),
            ) +
            '<div id="results10"></div>',
        ) +
        card(
          "JingYaChess " + info.version,
          t(
            "新版支持试卷交换、备份恢复、断点导入与资源管理。默认离线。手动下载后选择 ZIP 和可信的 SHA256.txt，比对通过后另解压到新目录，保留旧版用于回退。",
            "New worksheet formats, recovery, resumable import and resource checks. Offline by default. Select ZIP and trusted SHA256.txt. Extract separately after verification and retain the old version for rollback.",
          ) +
            "<p>" +
            b("release", t("校验本地 ZIP", "Verify ZIP")) +
            b("stable", t("稳定版 ↗", "Stable ↗")) +
            b("web", t("全部版本 ↗", "All releases ↗")) +
            "</p>",
        );
    } else html = guide();
    d.innerHTML =
      '<div class="heading"><strong>' +
      t("资料与维护", "Data & maintenance") +
      "</strong>" +
      b("exit", t("关闭", "Close")) +
      "</div><nav>" +
      Object.entries(sections)
        .map(([k, v]) => b(k, v, tab === k ? "on10" : ""))
        .join("") +
      "</nav><article>" +
      html +
      "</article><output></output>";
    if (tab === "tasks") tick();
  }
  async function tick() {
    const el = get("#job10");
    if (!el) return;
    const j = await desk.care("progress");
    el.textContent = !j.started
      ? t("暂无任务", "Idle")
      : (j.running
          ? j.paused
            ? t("已暂停", "Paused")
            : t("导入中", "Importing")
          : j.cancel
            ? t("已停止", "Stopped")
            : t("已结束", "Finished")) +
        " · " +
        (j.percent || 0) +
        "% · " +
        t("已读 / 新增 / 无效 ", "Scanned / new / invalid ") +
        [j.scanned, j.added, j.rejected || 0].join(" / ") +
        (j.percent > 0 && j.running && !j.paused
          ? t(" · 预计剩余 ", " · ETA ") +
            Math.round(
              ((Date.now() - j.started) * (100 - j.percent)) / j.percent / 1000,
            ) +
            " s"
          : "");
  }
  const timer = setInterval(tick, 1000);
  d.onclose = () => {
    clearInterval(timer);
    d.remove();
  };
  async function open(text) {
    await openSheet([], null, null, text);
    d.close();
  }
  d.onchange = async (e) => {
    if (e.target.id === "slow10")
      return desk.care("priority", { slow: e.target.checked });
    if (e.target.id === "load10")
      try {
        const file = e.target.files[0];
        if (file.size > 64e6) throw Error("64 MB");
        await open(await file.text());
      } catch (err) {
        notice(err.message);
        e.target.value = "";
      }
  };
  let busy = false;
  d.onclick = async (e) => {
    const k = e.target.closest("button")?.dataset.do;
    if (!k || busy) return;
    if (k === "exit") return d.close();
    if (Object.hasOwn(sections, k)) {
      tab = k;
      return paint();
    }
    busy = true;
    try {
      if (k === "sample") {
        await openSheet([1, 2, 3, 4, 5, 6]);
        return d.close();
      }
      if (k === "dismiss") {
        localStorage.hideGuide10 = "1";
        return notice(t("已关闭", "Dismissed"));
      }
      if (k === "draft") return await open(localStorage.jyPaperDraft);
      if (k === "load") return get("#load10").click();
      if (k === "web" || k === "stable")
        return await desk.care("website", { stable: k === "stable" });
      if (k === "release") {
        const name = await desk.care(k);
        if (name) notice(name + " ✓ SHA256");
        return;
      }
      if (k === "resources" || k === "repair") {
        const rows = await desk.care(k);
        get("#results10").innerHTML = rows
          .map(
            (r) =>
              "<p>" +
              (r.ok ? "✓ " : "✗ ") +
              esc(r.key) +
              " · " +
              mb(r.size) +
              "</p>",
          )
          .join("");
        return;
      }
      if (k === "pause" || k === "stop") {
        await desk.care(k);
        if (k === "stop") notice(t("已请求停止", "Stop requested"));
        return await tick();
      }
      if (k === "restore" || k === "migrate" || k.startsWith("jy-")) {
        if (
          !confirm(
            t(
              "仅选择自己信任的资料。将先备份当前资料，再切换到新副本。原目录保留。迁入旧版仅复制战术数据库。继续吗？",
              "Use trusted data only. Back up now and switch to a new copy? Old folders are retained. Migration copies the database only.",
            ),
          )
        )
          return;
        const r = await desk.care(k === "migrate" ? k : "restore", {
          name: k.startsWith("jy-") ? k : undefined,
          extras: await extras(),
        });
        if (!r) return;
        try {
          if (r.extras) {
            const save = await store(true);
            await save(r.extras.scan || { pages: [], p: 0, r: 0 });
            for (const key of Object.keys(localStorage).filter(keep))
              localStorage.removeItem(key);
            for (const [key, v] of Object.entries(r.extras.prefs))
              if (keep(key)) localStorage.setItem(key, v);
          }
        } finally {
          refresh();
        }
      } else if (k === "backup") await desk.care(k, { extras: await extras() });
      else if (k === "settings")
        await desk.care(k, {
          mode: get("#mode10").value,
          threads: +get("#threads10").value,
          hash: +get("#hash10").value,
          keep: +get("#keep10").value,
        });
      else await desk.care(k);
      info = await desk.care("info");
      paint();
      notice(t("操作完成", "Done"));
    } catch (err) {
      notice(err.message);
    } finally {
      busy = false;
    }
  };
  paint();
  d.showModal();
}
