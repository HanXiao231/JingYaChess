import { $, dialog, toast } from "./ui.mjs";
import { isEnglish } from "./language.mjs";
import { fileOptions } from "./file-options.mjs";
const t = (zh, en) => (isEnglish() ? en : zh);
const image = (f) =>
  /\.(png|jpe?g|bmp|webp)$/i.test(f.name) ||
  /^image\/(png|jpe?g|x-ms-bmp|bmp|webp)$/i.test(f.type);
const bank = (f) => /\.jybank$/i.test(f.name);
const supported = (f) => /\.(pgn|fen|jyq|txt)$/i.test(f.name);
function parse(file, index, total, signal) {
  return new Promise((resolve, reject) => {
    const worker = new Worker("pgn-worker.js");
    const box = document.createElement("dialog"),
      text = document.createElement("p"),
      progress = document.createElement("progress"),
      cancel = document.createElement("button");
    box.id = "importProgress";
    progress.max = 100;
    const title = index + 1 + " / " + total + " · " + file.name;
    text.textContent = title;
    cancel.textContent = t("取消导入", "Cancel import");
    box.append(text, progress, cancel);
    document.body.append(box);
    const tick = setTimeout(() => box.showModal(), 180);
    function finish(data) {
      clearTimeout(tick);
      worker.terminate();
      box.remove();
      if (data.error) reject(Error(data.error));
      else resolve(data.result);
    }
    cancel.onclick = box.oncancel = (e) => {
      e.preventDefault();
      signal.cancelled = true;
      finish({});
    };
    worker.onerror = (e) => finish({ error: e.message || "PGN worker error" });
    worker.onmessage = ({ data }) => {
      if ("percent" in data) {
        progress.value = data.percent;
        text.textContent =
          title + " · " + data.percent + "% · " + data.n + t(" 盘", " games");
      } else finish(data);
    };
    try {
      worker.postMessage({ file, en: isEnglish() });
    } catch (e) {
      finish({ error: e.message });
    }
  });
}
async function report(errors) {
  const text = errors.join("\n");
  await dialog(
    t("导入报告", "Import report"),
    '<textarea id="importReport" rows="9" readonly></textarea>',
    [[t("关闭", "Close"), true, "primary"]],
    () => {
      $("importReport").value = text;
      const a = document.createElement("a");
      a.textContent = t("保存错误报告", "Save report");
      a.download = "PGN-import.txt";
      a.href = "data:text/plain;charset=utf-8," + encodeURIComponent(text);
      $("content").append(a);
    },
  );
}
export function fileImport({ workspace, room, analyzer, load, opening }) {
  const veil = document.createElement("div");
  veil.id = "fileDrop201";
  veil.hidden = true;
  veil.innerHTML = "<div><strong></strong><p></p></div>";
  document.body.append(veil);
  const browsing = () => document.body.classList.contains("browsing");
  const modal = () => document.querySelector("dialog[open]");
  let busy = false,
    depth = 0;
  function hide() {
    depth = 0;
    veil.hidden = true;
  }
  async function ingest(files) {
    if (busy || room.teaching || modal())
      return toast(
        t(
          "请先退出课堂或完成当前操作",
          "Finish the current action or leave class first",
        ),
      );
    busy = true;
    const cfg = fileOptions(),
      errors = [],
      signal = {};
    let success = 0;
    try {
      for (const [index, file] of files.entries()) {
        if (signal.cancelled) break;
        try {
          if (!supported(file))
            throw Error(
              t(
                "不支持的格式，请使用 PGN、FEN、JYQ 或 TXT",
                "Unsupported format. Use PGN, FEN, JYQ or TXT",
              ),
            );
          const data = await parse(file, index, files.length, signal);
          if (!data) break;
          while (modal()) await new Promise((r) => setTimeout(r, 100));
          const { book, lesson, digest } = data,
            key = file.name.toLowerCase() + "|" + digest;
          const prev = workspace.findSource(key);
          if (prev && cfg.duplicate) {
            const action = await dialog(
              t("这份文件已打开", "File already open"),
              '<p id="duplicateName"></p>',
              [
                [t("取消", "Cancel")],
                [t("重新导入", "Import again"), "again"],
                [t("切换至原标签", "Show existing tab"), "switch", "primary"],
              ],
              () => {
                $("duplicateName").textContent = file.name;
              },
            );
            if (action === "switch") await workspace.focusSource(prev);
            if (action !== "again") continue;
          }
          if (data.errors.length) {
            for (const e of data.errors) errors.push(file.name + " · " + e);
            if (!book.chapters.length) continue;
            const keep = await dialog(
              t("部分棋局无法读取", "Some games could not be read"),
              '<p id="partial201"></p>',
              [
                [t("跳过此文件", "Skip file")],
                [t("导入有效棋局", "Import valid games"), true, "primary"],
              ],
              () => {
                $("partial201").textContent =
                  file.name +
                  " · " +
                  book.chapters.length +
                  t(" 盘可用，", " valid, ") +
                  data.errors.length +
                  t(" 盘异常", " invalid");
              },
            );
            if (!keep) continue;
          }
          if (!lesson && !cfg.split && book.chapters.length > 1) {
            const pick = await dialog(
              t("选择要导入的棋局", "Select a game"),
              '<select id="pick201"></select>',
              [
                [t("取消", "Cancel")],
                [
                  t("导入", "Import"),
                  () => $("pick201").selectedIndex,
                  "primary",
                ],
              ],
              () =>
                book.chapters.forEach((c, i) =>
                  $("pick201").add(new Option(i + 1 + " · " + c.name)),
                ),
            );
            if (pick == null) continue;
            book.chapters = [book.chapters[pick]];
          }
          if (room.teaching || modal())
            throw Error(
              t("请先完成当前操作", "Finish the current action first"),
            );
          if (cfg.focus && browsing()) $("gamesTab").click();
          await workspace.importBook(book, key, { ...cfg, lesson });
          success += book.chapters.length;
          if (cfg.focus && cfg.engine && !book.chapters[book.index].draft)
            analyzer.start();
        } catch (e) {
          errors.push(file.name + " · " + e.message);
        }
      }
      if (errors.length) {
        while (modal()) await new Promise((r) => setTimeout(r, 100));
        await report(errors);
      }
      if (signal.cancelled)
        toast(
          t(
            "已取消，之前已打开的文件保留",
            "Cancelled. Previously opened files kept.",
          ),
        );
      else if (success)
        toast(t("已导入 ", "Imported ") + success + t(" 章", " chapters"));
    } finally {
      busy = false;
    }
  }
  $("open").onclick = async () => {
    try {
      const f = await desk.open();
      if (!f) return;
      if (f.ext === ".crpos") return load(f.text, f.ext);
      await ingest([{ name: f.name || "Game" + f.ext, textContent: f.text }]);
    } catch (e) {
      toast(e.message);
    }
  };
  const external = (e) => e.dataTransfer?.types.includes("Files");
  window.addEventListener(
    "dragenter",
    (e) => {
      if (!external(e) || modal() || browsing() || room.teaching || busy)
        return;
      depth++;
      const opt = fileOptions();
      if (!opt.drop || !opt.overlay) return;
      veil.hidden = false;
      veil.querySelector("strong").textContent = t(
        "松开鼠标导入文件",
        "Drop to import",
      );
      const n = e.dataTransfer.items.length;
      veil.querySelector("p").textContent =
        n > 1
          ? n + t(" 个文件", " files")
          : e.dataTransfer.files[0]?.name ||
            "PGN · FEN · JYQ · JYBANK · " + t("棋盘图片", "Board image");
    },
    true,
  );
  window.addEventListener(
    "dragover",
    (e) => {
      if (external(e)) {
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }
    },
    true,
  );
  window.addEventListener(
    "dragleave",
    (e) => {
      if (
        --depth <= 0 ||
        (!e.relatedTarget &&
          (e.target === document || e.clientX <= 0 || e.clientY <= 0))
      )
        hide();
    },
    true,
  );
  window.addEventListener("blur", hide);
  window.addEventListener("dragend", hide, true);
  window.addEventListener(
    "drop",
    (e) => {
      hide();
      if (!external(e)) return;
      e.preventDefault();
      const files = [...e.dataTransfer.files];
      if (modal() || browsing()) return;
      if (!fileOptions().drop) {
        e.stopImmediatePropagation();
        return toast(t("拖拽导入已关闭", "File drops disabled"));
      }
      if (room.teaching || busy) {
        e.stopImmediatePropagation();
        return toast(
          t("请先退出课堂或完成导入", "Leave class or finish importing first"),
        );
      }
      if (files.length === 1 && (bank(files[0]) || image(files[0]))) return;
      e.stopImmediatePropagation();
      void ingest(files);
    },
    true,
  );
  let polling = false,
    pending = false;
  async function incoming() {
    pending = true;
    if (polling) return;
    polling = true;
    try {
      while (pending) {
        pending = false;
        if (busy || modal() || room.teaching) {
          setTimeout(incoming, 800);
          return;
        }
        const f = opening || (await desk.nextPGN());
        if (!f) continue;
        opening = f;
        if (busy || modal() || room.teaching) {
          setTimeout(incoming, 800);
          return;
        }
        opening = null;
        pending = true;
        if (f.error) {
          toast(f.error);
          continue;
        }
        if (browsing()) $("gamesTab").click();
        await ingest([{ name: f.name, textContent: f.text }]);
      }
    } catch (e) {
      toast(e.message);
    } finally {
      polling = false;
    }
  }
  desk.onPGN(incoming);
  void incoming();
}
