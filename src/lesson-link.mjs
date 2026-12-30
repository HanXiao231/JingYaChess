import { fen, Study } from "./game.mjs";
import { t, esc, openEditor } from "./puzzle-editor.mjs";
import { lecture } from "./lecture.mjs";
import { diagramSvg } from "./lecture-ink.mjs";
import {
  origin,
  resolve,
  extend,
  draft,
  portable,
  restore,
  key,
  analysis,
} from "./lesson-puzzles.mjs";

const $ = (s) => document.querySelector(s);
const warn = (e) => alert(e.message);
const list = (c) => (Array.isArray(c.exercises) ? c.exercises : []);
const label = (v) =>
  v?.title || v?.questions?.[0]?.zh || v?.tags || v?.fen || "—";
function panel(title, content, actions) {
  const d = document.createElement("dialog");
  d.id = "chapterExercises";
  d.style.cssText =
    "width:min(680px,90vw);max-height:85vh;overflow:auto;padding:22px;line-height:1.6;overflow-wrap:anywhere";
  d.innerHTML =
    "<h2>" +
    esc(title) +
    "</h2>" +
    content +
    '<footer style="display:flex;flex-wrap:wrap;gap:8px;margin-top:16px"></footer>';
  d.onkeydown = (e) => e.stopPropagation();
  d.onclose = () => d.remove();
  for (const [name, caption, fn] of [
    ...actions,
    ["cancel", t("取消", "Cancel"), () => d.close()],
  ]) {
    const b = document.createElement("button");
    b.textContent = caption;
    b.dataset.link = name;
    b.onclick = async () => {
      b.disabled = true;
      try {
        await fn(d);
      } catch (e) {
        warn(e);
      } finally {
        b.disabled = false;
      }
    };
    d.querySelector("footer").append(b);
  }
  document.body.append(d);
  d.showModal();
  return d;
}
async function png(boards) {
  const canvas = document.createElement("canvas");
  canvas.width = 512 * boards.length;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  for (const [i, b] of boards.entries()) {
    const img = new Image();
    img.src =
      "data:image/svg+xml;charset=utf-8," + encodeURIComponent(diagramSvg(b));
    await img.decode();
    ctx.drawImage(img, i * 512, 0, 512, 512);
  }
  return canvas.toDataURL();
}
async function load(ids) {
  const rows = new Map();
  for (let page = 0; page * 24 < ids.length; page++) {
    const result = await desk.tactics({ category: "basket", ids, page });
    for (const row of result.rows) rows.set(row.id, row);
  }
  return ids.map((i) => rows.get(i));
}
export function lessonLink(api, pause, resume) {
  function insert(row, ids = [], from) {
    api.capture();
    const book = api.current(),
      source = api.chapter(),
      study = api.read().s;
    const d = panel(
      t("加入教案", "Add to lesson"),
      "<b>" +
        esc(book.title) +
        '</b><p><select id="targetChapter">' +
        book.chapters
          .map(
            (c, i) =>
              '<option value="' +
              i +
              '" ' +
              (c === source ? "selected" : "") +
              ">" +
              (i + 1) +
              " · " +
              esc(c.name) +
              "</option>",
          )
          .join("") +
        '<option value="-1">' +
        t("＋ 新章节", "+ New chapter") +
        '</option></select> <input id="chapterName" maxlength="100" placeholder="' +
        t("新章节名称", "Chapter name") +
        '"></p><select id="selection">' +
        (row
          ? '<option value="one">' + t("单题", "Selected puzzle") + "</option>"
          : "") +
        (ids.length
          ? '<option value="basket">' +
            t("当前题篮", "Basket") +
            " · " +
            ids.length +
            "</option>"
          : "") +
        '</select><p id="summary"></p><ol style="max-height:32vh;overflow:auto"></ol>',
      [
        [
          "confirm",
          t("确认加入并跳过标记项", "Add and skip flagged items"),
          () => {
            if (!ready || !items.length) return;
            if (
              api.current() !== book ||
              api.chapter() !== source ||
              api.read().s !== study ||
              book.chapters[index] !== target ||
              JSON.stringify(list(target || {})) !== before
            )
              throw Error(
                t("目标已改变，请重试", "Destination changed. Retry."),
              );
            let c = target;
            if (!c) {
              const name = d.querySelector("input").value.trim();
              if (!name)
                throw Error(t("请输入章节名称", "Enter a chapter name"));
              c = { name, pgn: new Study().pgn() };
              book.chapters.push(c);
            }
            c.exercises = [...list(c), ...items];
            api.touch();
            d.close();
            alert(t("已加入 ", "Added to ") + c.name + " · " + items.length);
          },
        ],
      ],
    );
    let ready = false,
      items = [],
      index,
      target,
      before,
      seq = 0;
    async function refresh() {
      const token = ++seq;
      ready = false;
      const button = d.querySelector("[data-link=confirm]");
      button.disabled = true;
      index = Number(d.querySelector("#targetChapter").value);
      target = book.chapters[index];
      d.querySelector("input").hidden = !!target;
      before = JSON.stringify(list(target || {}));
      const seen = new Set(list(target || {}).map((e) => key(e?.value || {})));
      const rows =
        d.querySelector("#selection").value === "one" ? [row] : await load(ids);
      if (token !== seq) return;
      items = [];
      d.querySelector("ol").innerHTML = rows
        .map((r) => {
          let note = "",
            name = "#" + (r?.id ?? "?");
          try {
            const value = portable(r);
            name += " · " + label(value);
            if (seen.has(key(value))) note = t("重复", "Duplicate");
            else {
              seen.add(key(value));
              const ref =
                target === source &&
                !api.read().d &&
                (from?.fen ?? fen(study.at.pos)) === value.fen
                  ? from || origin(study.at)
                  : null;
              items.push({ value, ref });
            }
          } catch {
            note = t("缺失或无有效答案", "Missing or invalid answer");
          }
          return "<li>" + esc(note ? note + " · " + name : name) + "</li>";
        })
        .join("");
      d.querySelector("#summary").textContent =
        t("将加入 ", "Add ") +
        items.length +
        t("，跳过 ", ", skip ") +
        (rows.length - items.length);
      ready = true;
      button.disabled = !items.length;
    }
    d.onchange = (e) => {
      if (e.target.matches("select")) refresh().catch(warn);
    };
    refresh().catch(warn);
  }
  function create(s) {
    const ref = origin(s.at),
      lines = [];
    function visit(n, line) {
      if (line.length >= 256 || lines.length >= 1000) return;
      for (const child of n.children) {
        if (lines.length >= 1000) break;
        const next = [...line, child.data.san];
        lines.push(next.join(" "));
        visit(child, next);
      }
    }
    visit(s.at, []);
    let n = s.at,
      count = 0;
    while (n.children.length && count < 256) {
      n = n.children[0];
      count++;
    }
    panel(
      t("截取答案", "Select continuations"),
      "<p>" +
        esc(
          api.chapter().name +
            " · " +
            (ref.moves.join(" ") || t("起始局面", "Start")) +
            " · " +
            (s.at.pos.turn === "white"
              ? t("白方先走", "White to move")
              : t("黑方先走", "Black to move")),
        ) +
        "</p>" +
        t(
          "勾选终点，可选多条变化。",
          "Select endpoints, including alternate lines.",
        ) +
        '<div style="max-height:40vh;overflow:auto">' +
        lines
          .map(
            (x, i) =>
              '<label style="display:block"><input type="checkbox" value="' +
              i +
              '" ' +
              (i === count - 1 ? "checked" : "") +
              ">" +
              esc(x) +
              "</label>",
          )
          .join("") +
        "</div>" +
        (lines.length === 1000
          ? t("仅列前 1000 个终点", "First 1,000 endpoints")
          : ""),
      [
        [
          "draft",
          t("编辑草稿", "Edit draft"),
          (d) => {
            const item = draft(
              s.at,
              [...d.querySelectorAll(":checked")].map((x) => lines[x.value]),
            );
            d.close();
            openEditor(
              { fen: item.fen, body: JSON.stringify(item) },
              () => item.fen,
              async (id) => {
                try {
                  insert((await load([id]))[0], [], ref);
                } catch (e) {
                  warn(e);
                }
              },
              "chapter",
            );
          },
        ],
      ],
    );
  }
  function launch(c, s, index) {
    const entries = new Map(),
      rows = [];
    for (const [i, e] of list(c).entries()) {
      try {
        const row = restore(e.value, -i - 1);
        rows.push(row);
        entries.set(row, e);
      } catch {}
    }
    if (!rows.length) throw Error(t("没有可用习题", "No valid exercises"));
    if (
      rows.length !== list(c).length &&
      !confirm(t("跳过无效习题？", "Skip invalid exercises?"))
    )
      return;
    const unchanged = () => {
      if (api.chapter() !== c || api.read().s !== s || api.read().d)
        throw Error(t("当前章节已改变", "Chapter changed"));
    };
    const steps = (b) => {
      if (b.mode === "setup" || fen(b.steps[0].pos) !== b.row.fen)
        throw Error(t("临时摆棋无法回写", "Cannot transfer a setup position"));
      return b.steps.slice(1, b.at + 1).map((x) => x.uci);
    };
    let after;
    pause();
    lecture(rows, -index - 1, [], null, "quiz", {
      exit(row) {
        try {
          unchanged();
          const i = list(c).indexOf(entries.get(row));
          if (i >= 0 && i !== (c.exerciseIndex || 0)) {
            c.exerciseIndex = i;
            api.touch();
          }
          after?.();
        } catch (e) {
          warn(e);
        } finally {
          resume();
        }
      },
      async attach(boards) {
        const url = await png(boards);
        unchanged();
        if (
          !confirm(
            t("将讲解图追加到本章讲义？", "Append diagram to chapter notes?") +
              " · " +
              c.name,
          )
        )
          return;
        c.html = (c.html || "") + '<div><img src="' + url + '"></div>';
        api.touch();
      },
      write(b) {
        unchanged();
        const e = entries.get(b.row),
          line = steps(b);
        if (!e?.ref || e.ref.fen !== b.row.fen)
          throw Error(
            t(
              "没有来源，请用回分析新建章节",
              "No source. Use Analyze to create a chapter.",
            ),
          );
        const count = extend(s, e.ref, line);
        if (!count) throw Error(t("没有新变化", "No new moves"));
        const before = s.pgn();
        if (
          !confirm(
            c.name +
              " · " +
              e.ref.moves.join(" ") +
              "\n" +
              b.steps
                .slice(1, b.at + 1)
                .map((x) => x.san)
                .join(" ") +
              "\n" +
              t("追加新着法？", "Append new moves?") +
              " +" +
              count,
          )
        )
          return;
        unchanged();
        if (before !== s.pgn() || !list(c).includes(e))
          throw Error(t("棋谱已改变", "Game changed"));
        extend(s, e.ref, line, true);
        api.touch();
      },
      analyze(b) {
        unchanged();
        const e = entries.get(b.row);
        if (!e)
          throw Error(
            t("请先将本题加入教案", "Add this exercise to the lesson first"),
          );
        if (e.ref) {
          if (e.ref.fen !== b.row.fen)
            throw Error(t("来源不匹配", "Source mismatch"));
          const n = resolve(s, e.ref);
          if (
            !confirm(
              t(
                "退出课堂并返回来源局面？未保存的推演和标记将丢失。",
                "Leave class for the source? Unsaved trials and marks will be lost.",
              ),
            )
          )
            return false;
          after = () => {
            s.go(n);
            api.capture();
            api.touch();
          };
        } else {
          const pgn = analysis(e.value, steps(b));
          if (
            !confirm(
              t(
                "用当前推演新建分析章节并退出课堂？未保存的标记将丢失。",
                "Create a chapter with the trial moves and leave class? Unsaved marks will be lost.",
              ),
            )
          )
            return false;
          after = () => {
            const book = api.current();
            book.chapters.push({
              name: t("习题分析", "Exercise analysis"),
              pgn,
              exercises: [
                { value: e.value, ref: origin(Study.load(pgn).root) },
              ],
            });
            api.touch();
            api.select(book.chapters.length - 1);
          };
        }
        return true;
      },
    });
  }
  $("#lessonLink").onclick = () => {
    const { s, d } = api.read(),
      c = api.chapter(),
      items = list(c);
    if (d) return alert(t("请先结束摆棋", "Finish setup first"));
    const start =
      Number.isInteger(c.exerciseIndex) && items[c.exerciseIndex]
        ? c.exerciseIndex
        : 0;
    panel(
      t("教案习题", "Lesson exercises") + " · " + c.name,
      "<p>" +
        esc(origin(s.at).moves.join(" ") || t("起始局面", "Start")) +
        "</p>" +
        (items.length
          ? '<select style="max-width:100%" size="' +
            Math.min(8, items.length + 1) +
            '">' +
            items
              .map(
                (e, i) =>
                  "<option " +
                  (i === start ? "selected" : "") +
                  ">" +
                  (i + 1) +
                  " · " +
                  esc(label(e?.value)) +
                  "</option>",
              )
              .join("") +
            "</select>"
          : t(
              "从当前局面出题，或在战术习题中选择「加入教案」。",
              "Create from this position or choose Add to lesson in Tactics.",
            )),
      [
        [
          "create",
          t("当前局面出题", "Create from position"),
          (d) => {
            d.close();
            create(s);
          },
        ],
        ...(items.length
          ? [
              [
                "start",
                t("开启战术课堂", "Start class"),
                (d) => {
                  const i = d.querySelector("select").selectedIndex;
                  d.close();
                  launch(c, s, i);
                },
              ],
              [
                "relink",
                t("关联当前局面", "Link current position"),
                (d) => {
                  const i = d.querySelector("select").selectedIndex,
                    e = items[i];
                  if (
                    api.chapter() !== c ||
                    api.read().s !== s ||
                    e?.value?.fen !== fen(s.at.pos)
                  )
                    throw Error(
                      t(
                        "请先在本章选择与习题完全相同的局面",
                        "Select the exact exercise position in this chapter first",
                      ),
                    );
                  if (
                    confirm(
                      t(
                        "将此题来源设为当前局面？",
                        "Use this position as the source?",
                      ),
                    )
                  ) {
                    e.ref = origin(s.at);
                    api.touch();
                    d.close();
                  }
                },
              ],
              [
                "remove",
                t("移出本章", "Remove from chapter"),
                (d) => {
                  const i = d.querySelector("select").selectedIndex;
                  if (
                    i < 0 ||
                    !confirm(
                      t("仅从本章移除此题？", "Remove from this chapter only?"),
                    )
                  )
                    return;
                  items.splice(i, 1);
                  c.exerciseIndex = Math.max(
                    0,
                    Math.min(start - (i < start ? 1 : 0), items.length - 1),
                  );
                  api.touch();
                  d.close();
                },
              ],
            ]
          : []),
      ],
    );
  };
  return insert;
}
