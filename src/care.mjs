import { button as b, t, esc } from "./puzzle-editor.mjs";
import { openSheet } from "./sheet-ui.mjs";
import { store } from "./material-ui.mjs";

const mb = (n) => (n / 1048576).toFixed(2) + " MB";
const keep = (k) =>
  /^(jy|editor081-|tactics-|prompt081|boardStyles1$|board$|language$|startup$|hideTactics$)/.test(
    k,
  );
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
export async function restoreProfile() {
  const data = await desk.care("handoff");
  if (!data) return false;
  if (data.scan) await (await store(true))(data.scan);
  for (const [k, v] of Object.entries(data.prefs || {}))
    if (keep(k) && typeof v === "string") localStorage.setItem(k, v);
  await desk.care("loaded", { imported: true });

  return true;
}
async function confirmProfile(plan) {
  const d = document.createElement("dialog");
  d.style.cssText = "max-width:670px;padding:24px;overflow-wrap:anywhere";
  d.innerHTML =
    "<h2>" +
    t("迁移预览", "Migration preview") +
    "</h2>" +
    esc(plan.src) +
    " → " +
    esc(plan.dest) +
    "<p>" +
    t("可用空间 ", "Free ") +
    mb(plan.free) +
    "</p>" +
    plan.entries
      .map(
        (x) =>
          '<p><label><input type="checkbox" checked value="' +
          esc(x.name) +
          '"> ' +
          esc(x.name) +
          " · " +
          mb(x.size) +
          "</label></p>",
      )
      .join("") +
    "<p>" +
    t(
      "未选项目沿用当前资料。先备份再复制，重启后启用新副本。请先保存未完成的工作。",
      "Unchecked items retain current data. A backup is made first. Save your work before restarting into the new copy.",
    ) +
    '</p><form method="dialog"><button value="cancel">' +
    t("取消", "Cancel") +
    '</button> <button value="yes">' +
    t("确认复制", "Copy") +
    "</button></form>";
  document.body.append(d);
  d.showModal();
  await new Promise((resolve) => (d.onclose = resolve));
  d.remove();
  return d.returnValue === "yes"
    ? [...d.querySelectorAll("input:checked")].map((x) => x.value)
    : [];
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
          t("跨版本迁移与回退", "Profile transfer and rollback"),
          esc(info.profile.root) +
            " · " +
            t("可用 ", "Free ") +
            mb(info.profile.free) +
            (info.profile.free < 1073741824
              ? " ⚠ " + t("可用空间不足 1 GB", "Less than 1 GB free")
              : "") +
            (info.profile.older.length
              ? "<p>" +
                t("发现其他版本 ", "Other installations ") +
                esc(info.profile.older.join(" · ")) +
                "</p>"
              : "") +
            "<p>" +
            t(
              "备份含战术库、棋谱库、样式及扫描草稿。增量备份先选目标，再选基线。迁移先选可信旧版程序目录或完整备份，再选目标目录。若棋谱在单独的目录，请勾选下方选项并依次选择旧程序、棋谱库与目标。",
              "Includes tactics, lessons, styles and scan drafts. Incremental backup asks for destination then baseline. For transfer choose a trusted installation or snapshot, then a destination. For a custom library, check the option and choose the old installation, its library and the destination.",
            ) +
            "</p>" +
            "<p>" +
            t(
              "增量备份可能与基线共用同一磁盘文件。独立存档请在另一块磁盘做完整备份。",
              "Incremental copies can share files with the baseline. Use a full snapshot on a separate drive for an independent copy.",
            ) +
            "</p>" +
            '<label><input type="checkbox" id="custom200">' +
            t(
              "迁移时另选旧版自定义棋谱库",
              "Choose a custom legacy lesson folder during transfer",
            ) +
            "</label><br>" +
            b("snapshot", t("完整备份", "Full snapshot")) +
            b("incremental", t("增量备份", "Incremental")) +
            (info.profile.pending
              ? t("请重启启用新资料", "Restart to activate")
              : b("previewProfile", t("迁移预览", "Preview transfer"))) +
            (info.profile.rollback
              ? b("rollback", t("回退资料目录", "Revert profile"))
              : "") +
            b("diagnostic", t("导出诊断", "Export diagnostics")),
        ) +
        card(
          t("试卷与草稿", "Worksheets"),
          JSON.parse(localStorage.getItem("jyPriorSheets") || "[]")
            .map((v, i) =>
              b(
                "prior:" + i,
                t("恢复试卷 ", "Restore sheet ") +
                  new Date(v.time).toLocaleString(),
              ),
            )
            .join("") +
            (localStorage.jySession200
              ? "<p>" +
                t(
                  "有已保存课堂，可在战术课堂选择「续课」。",
                  "A session is available. Open Classroom and choose Resume.",
                ) +
                "</p>"
              : "") +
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
            t(" 容量 MB（0 不限）", " Limit MB (0 unlimited)") +
            '<input id="cap10" type="number" min="0" value="' +
            info.cap +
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
          t("引擎任务", "Engine jobs"),
          '<p id="queue200"></p>' +
            b(
              "pauseQueue",
              t("暂停 / 继续后台复核", "Pause / resume background reviews"),
            ) +
            "<p>" +
            t(
              "课堂期间暂停排队的后台复核与 CSV 导入，优先处理课堂请求。下载会暂停，课后可续传。",
              "Classroom requests take priority. Background reviews and CSV imports pause. Resume downloads after class.",
            ) +
            "</p>",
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
            b("install", t("安装本地 ZIP", "Install local ZIP")) +
            b(
              "toggleOffline",
              info.offline
                ? t("已锁定离线 · 解除", "Offline lock · Unlock")
                : t("锁定离线模式", "Lock offline"),
            ) +
            b("onlineStable", t("检查稳定版", "Check stable")) +
            b("onlinePreview", t("检查预览版", "Check previews")) +
            '<div id="online17"></div>' +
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
    const queue = get("#queue200"),
      a = j.engine;
    if (queue && a)
      queue.textContent = [
        a.running ? t("计算中", "Running") : t("空闲", "Idle"),
        a.paused ? t("后台暂停", "Paused") : "",
        t("排队 ", "Queued ") + a.waiting,
        t("完成 ", "Done ") + a.completed,
        t("失败 ", "Failed ") + a.failed,
        t("缓存命中 ", "Cache hits ") + a.hits,
        a.eta && !a.paused ? "≈ " + a.eta + " s" : "",
      ]
        .filter(Boolean)
        .join(" · ");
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
    if (k === "pauseDownload") return desk.care(k);
    if (!k || busy) return;
    if (k === "exit") return d.close();
    if (Object.hasOwn(sections, k)) {
      tab = k;
      return paint();
    }
    busy = true;
    try {
      if (k === "pauseQueue") {
        await desk.care(k);
        return tick();
      }
      if (k === "toggleOffline") {
        await desk.care(k);
        info = await desk.care("info");
        return paint();
      }
      if (k === "diagnostic")
        return await desk.save(
          "JingYa-diagnostic",
          "txt",
          JSON.stringify(
            {
              version: info.version,
              memoryMB: info.memory,
              databaseBytes: info.size,
              cacheBytes: info.cache,
              backups: info.backups.length,
              freeBytes: info.profile.free,
              interrupted: info.interrupted,
            },
            null,
            2,
          ),
          true,
        );
      if (k === "snapshot" || k === "incremental") {
        const target = await desk.care(k, { extras: await extras() });
        if (target) notice("✓ " + target);
        return;
      }
      if (k === "previewProfile" || k === "rollback") {
        if (k === "rollback") {
          if (
            !confirm(
              t(
                "重启后恢复之前的数据目录？当前副本保留。",
                "Switch back on restart and retain this copy?",
              ),
            )
          )
            return;
          await desk.care(k);
        } else {
          const plan = await desk.care(k, {
            custom: !!get("#custom200")?.checked,
          });
          if (!plan) return;
          const names = await confirmProfile(plan);
          if (!names.length) return;
          if (
            names.includes("personal.sqlite") !== names.includes("desk.json") &&
            !confirm(
              t(
                "仅迁移题库或桌面设置之一，旧课程、题篮和偏好中的题号可能不再对应。仍继续？",
                "The database and desktop settings will come from different sources. Course references may change. Continue?",
              ),
            )
          )
            return;
          await desk.care("activateProfile", { names, extras: await extras() });
        }
        info = await desk.care("info");
        paint();
        alert(t("操作完成，请保存工作并重启。", "Save your work and restart."));
        return;
      }
      if (k === "onlineStable" || k === "onlinePreview") {
        const box = get("#online17");
        box.textContent = t("正在连接 GitHub", "Contacting GitHub");
        const item = await desk.care("checkVersion", {
          preview: k === "onlinePreview",
        });
        box.innerHTML = item
          ? "<p>" +
            esc(item.version) +
            " · " +
            mb(item.size) +
            "</p><details><summary>" +
            t("更新记录", "Release notes") +
            "</summary>" +
            esc(item.notes) +
            "</details>" +
            b("download", t("下载或续传", "Download / resume"))
          : t("没有可用的新版完整包", "No newer compatible package");
        return;
      }
      if (k === "download") {
        const box = get("#online17");
        box.innerHTML = b("pauseDownload", t("暂停下载", "Pause download"));
        try {
          const path = await desk.care(k);
          if (path) {
            box.innerHTML =
              esc(path) +
              " ✓ SHA256 " +
              b("installDownload", t("另目录安装", "Install separately"));
            return;
          }
        } finally {
          if (!get('[data-do="installDownload"]'))
            box.innerHTML = b("download", t("下载或续传", "Download / resume"));
        }
        return;
      }
      if (k === "install" || k === "installDownload") {
        if (
          !confirm(
            t(
              "仅使用可信的安装包与校验清单。将先备份战术资料，另目录安装，保留旧版。继续？",
              "Use a trusted package and manifest. Back up tactics and install separately, retaining this version?",
            ),
          )
        )
          return;
        const path = await desk.care(k, { extras: await extras() });
        if (path)
          alert(
            t(
              "已安装，请从新目录启动。回退可直接启动旧版。",
              "Installed. Start from the new folder, or launch the old build to revert.",
            ) +
              "\n" +
              path,
          );
        return;
      }
      if (k === "sample") {
        await openSheet([1, 2, 3, 4, 5, 6]);
        return d.close();
      }
      if (k === "dismiss") {
        localStorage.hideGuide10 = "1";
        return notice(t("已关闭", "Dismissed"));
      }
      if (k.startsWith("prior:"))
        return await open(
          JSON.parse(localStorage.jyPriorSheets)[+k.split(":")[1]].raw,
        );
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
          cap: +get("#cap10").value,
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
