import {tr} from "./language.mjs";
import { $, el, btn, dialog, toast } from "./ui.mjs";
import {
  scope,
  describe,
  grades,
  summary,
  branch,
  report,
  method,
} from "./review-core.mjs";
import {
  terminal,
  percent,
  format,
  cp,
  lineFor,
  position,
} from "./analysis-core.mjs";
export function review(api, channel) {
  let task = null;
  const tab = btn(tr("整盘"), open);
  tab.id = "reviewTab";
  tab.title = tr("整盘分析与报告");
  document.querySelector(".tabs").append(tab);
  const strip = el("div", "row");
  strip.id = "reviewProgress";
  strip.hidden = true;
  strip.innerHTML =
    '<progress></progress><small></small><button id="holdReview">暂停</button><button id="cancelReview">取消</button>';
  $("scores").before(strip);
  function progress() {
    strip.hidden = !task;
    if (!task) return;
    const { queue, index, paused } = task;
    strip.firstChild.max = queue.length;
    strip.firstChild.value = index;
    strip.querySelector("small").textContent = index + " / " + queue.length;
    $("holdReview").textContent = paused ? "继续" : "暂停";
  }
  function finish(text) {
    if (!task) return;
    task = null;
    channel.release();
    progress();
    if (text) toast(text);
  }
  $("holdReview").onclick = () => {
    task.paused = !task.paused;
    if (task.paused) channel.release();
    else advance(task);
    progress();
  };
  $("cancelReview").onclick = () => finish("已取消，已完成的评价保留在棋谱中");
  function sync() {
    tab.disabled = !!api.draft() || api.teaching();
    if (task && (task.study !== api.study() || tab.disabled))
      finish("已停止整盘分析，已完成的评价保留");
  }
  function advance(t) {
    if (task !== t || t.paused) return;
    const n = t.queue[t.index];
    if (!n) {
      finish("本次整盘分析完成，点击「整盘」查看报告");
      api.render();
      return;
    }
    let c = n;
    while (c.parent) {
      if (!c.parent.children.includes(c))
        return finish("原路线已删除，分析已停止");
      c = c.parent;
    }
    if (c !== api.study().root || api.teaching() || api.draft())
      return finish();
    for (const target of [n.parent, n]) {
      if (t.cache.has(target)) continue;
      const end = terminal(target);
      if (end) {
        t.cache.set(target, { ...end, pv: [], depth: 0 });
        continue;
      }
      let best, second;
      channel.search(
        { depth: t.depth, ms: t.ms, multi: 2, position: position(target) },
        (e) => {
          if (task !== t || t.paused) return;
          if (e.error) return finish(e.error);
          if (e.info) {
            if (e.name) t.engine = e.name;
            const l = lineFor(target, e.info);
            if (!l) return;
            if (l.rank === 1) best = l;
            if (l.rank === 2) second = l;
          }
          if (e.done) {
            if (!best)
              return finish("引擎未返回有效结果，请检查引擎或提高限时");
            const { kind, score, depth, sans } = best;
            const gap =
              second && second.depth === depth
                ? Math.max(
                    0,
                    (cp(best) - cp(second)) *
                      (target.pos.turn === "white" ? 1 : -1),
                  )
                : undefined;
            t.cache.set(target, {
              kind,
              score,
              depth,
              pv: sans.slice(0, 8),
              gap,
            });
            advance(t);
          }
        },
      );
      return;
    }
    n.review = {
      before: t.cache.get(n.parent),
      after: t.cache.get(n),
      engine: t.engine,
      manual: n.review?.manual,
      run: t.run,
    };
    t.study.dirty = true;
    t.index++;
    progress();
    api.changed();
    setTimeout(() => advance(t), 0);
  }
  async function setup() {
    const study = api.study(),
      all = scope(study, { branches: true });
    if (!all.length) return toast("请先走棋或打开一盘棋谱");
    const start = study.root.pos.fullmoves,
      end = Math.max(...all.map((n) => n.parent.pos.fullmoves));
    const ok = await dialog(
      "整盘分析",
      '<div id="reviewSetup"><label class="row">深度<select id="rvPreset"><option>12</option><option selected>16</option><option>20</option><option value="0">自定义</option></select><input hidden id="rvDepth" type="number" min="1" max="40" value="16"></label><label class="row">每局面限时（秒）<input id="rvTime" type="number" min="1" max="120" value="10"></label><label class="row">路线<select id="rvLine"><option>主线</option><option>主线及全部变例</option></select></label><label class="row">行棋方<select id="rvSide"><option value="both">双方</option><option value="white">白方</option><option value="black">黑方</option></select></label><div class="row">回合<input type="number" id="rvFrom">至<input type="number" id="rvTo"></div><label><input id="rvSkip" type="checkbox">跳过已有评价，接续未完成的走法</label><p id="rvEstimate"></p><small>接管实时引擎，用双线比较。覆盖所选走法的引擎评价，保留人工评级和原注释。切换棋局、摆棋或上课时停止。可用 Ctrl+S 保存已完成部分。</small></div>',
      [["取消"], ["开始分析", true, "primary"]],
      () => {
        $("rvFrom").value = start;
        $("rvTo").value = end;
        $("rvPreset").onchange = () =>
          ($("rvDepth").hidden = $("rvPreset").value !== "0");
        function estimate() {
          const queue = selection(),
            positions = new Set(queue.flatMap((n) => [n.parent, n])).size;
          $("rvEstimate").textContent =
            queue.length +
            " 手 · 最多 " +
            positions +
            " 个局面 · 搜索预算约 " +
            Math.ceil((positions * limit()) / 60) +
            " 分钟";
        }
        $("reviewSetup").oninput = estimate;
        estimate();
      },
    );
    function selection() {
      return scope(study, {
        branches: $("rvLine").selectedIndex === 1,
        from: +$("rvFrom").value,
        to: +$("rvTo").value,
        side: $("rvSide").value,
      }).filter((n) => !$("rvSkip").checked || !n.review);
    }
    function limit() {
      return Math.max(1, Math.min(120, Math.floor(+$("rvTime").value)));
    }
    if (!ok || study !== api.study() || tab.disabled) return;
    const queue = selection();
    if (!queue.length) return toast("范围内没有待分析走法，请检查回合及筛选");
    channel.claim();
    task = {
      study,
      queue,
      cache: new Map(),
      index: 0,
      run: Date.now(),
      engine: "UCI",
      depth: Math.max(
        1,
        Math.min(40, Math.floor(+$("rvPreset").value || +$("rvDepth").value)),
      ),
      ms: limit() * 1000,
    };
    progress();
    advance(task);
  }
  async function open() {
    const study = api.study();
    const all = scope(study, { branches: true }).filter((n) => n.review);
    if (!all.length)
      return task ? toast("正在分析首步，进度见棋谱上方") : setup();
    const recent = Math.max(...all.map((n) => n.review.run));
    const actions = [["关闭"]];
    if (!task) actions.push(["重新分析", "setup", "primary"]);
    const choice = await dialog(
      (task ? "分析中 · 当前快照 · " : "整盘报告 · ") + study.name,
      '<div id="reviewReport"><div class="row"><select id="rvFilter"><option>全部已评走法</option><option>仅主线</option><option>最近一次</option></select><small id="rvTotal"></small><button id="rvExport">导出 TXT</button></div><div id="rvStats"></div><canvas id="rvChart" width="1500" height="180"></canvas><small id="rvHint"></small><details><summary>评价与准确率算法</summary><p id="rvMethod"></p></details><div class="row"><strong>走法与评价</strong><label><input type="checkbox" id="rvKeys">只看关键点</label></div><div id="rvRows"></div></div>',
      actions,
      () => {
        $("rvMethod").textContent = method;
        function jump(n) {
          $("modal").close();
          api.jump(n);
        }
        function draw() {
          const filter = $("rvFilter").selectedIndex;
          const main = new Set(scope(study));
          const rows = all
            .filter(
              (n) =>
                filter === 0 ||
                (filter === 1 && main.has(n)) ||
                (filter === 2 && n.review.run === recent),
            )
            .map(describe);
          $("rvTotal").textContent =
            rows.length +
            " 手 · 关键点 " +
            rows.filter((r) => r.key).length +
            " · 漏杀 " +
            rows.filter((r) => r.missed).length;
          $("rvStats").replaceChildren(
            ...[true, false].map((w) => {
              const card = el("div"),
                [side, avg, cats] = summary(rows, w);
              card.append(
                el("small", "", side),
                el("strong", "", avg),
                el("small", "", cats),
              );
              return card;
            }),
          );
          const line = rows.filter((r) => main.has(r.n));
          const chart = $("rvChart");
          chart.hidden = !line.length;
          $("rvHint").textContent = line.length
            ? "主线 · 上白优，下黑优。橙点为关键点，点击曲线或走法跳转。"
            : "当前范围没有已评主线，点击走法跳转。";
          if (line.length) {
            const ctx = chart.getContext("2d"),
              w = chart.width,
              h = chart.height;
            ctx.clearRect(0, 0, w, h);
            ctx.fillStyle = "#47535b";
            ctx.fillRect(0, h / 2, w, 2);
            const x = (i) => ((i + 0.5) * w) / line.length,
              y = (r) =>
                8 + ((100 - percent(r.n.review.after)) * (h - 16)) / 100;
            ctx.beginPath();
            line.forEach((r, i) => ctx.lineTo(x(i), y(r)));
            ctx.strokeStyle = "#8de1b0";
            ctx.lineWidth = 4;
            ctx.stroke();
            line.forEach((r, i) => {
              ctx.fillStyle = r.key ? "#ffb967" : "#8de1b0";
              ctx.beginPath();
              ctx.arc(x(i), y(r), r.key ? 9 : 5, 0, Math.PI * 2);
              ctx.fill();
            });
            const pick = (e) =>
              line[
                Math.min(
                  line.length - 1,
                  Math.floor((e.offsetX / chart.clientWidth) * line.length),
                )
              ];
            chart.onclick = (e) => jump(pick(e).n);
            chart.onmousemove = (e) => {
              const r = pick(e);
              chart.title =
                r.move + " · " + r.grade + " · " + format(r.n.review.after);
            };
          }
          $("rvExport").textContent = tr("导出 TXT");
          $("rvExport").title = "导出当前路线筛选下的全部已评走法";
          $("rvExport").onclick = async () => {
            try {
              if (
                await desk.save(
                  study.name + "-整盘分析",
                  "txt",
                  report(study.name, rows),
                )
              )
                $("rvExport").textContent = tr("已导出");
            } catch (e) {
              $("rvTotal").textContent = e.message;
            }
          };
          const list = $("rvRows");
          list.replaceChildren();
          const shown = rows.filter((r) => !$("rvKeys").checked || r.key);
          let i = 0;
          function more() {
            for (const r of shown.slice(i, i + 60)) {
              const { n } = r,
                { before: b, after: a, manual } = n.review;
              const row = el("div", "rvRow" + (r.key ? " critical" : ""));
              const info = el("div");
              info.append(
                el(
                  "strong",
                  "",
                  format(b) + " → " + format(a) + "　损失 " + r.loss + " cp",
                ),
                el("div", "", "推荐 " + b.pv.join(" ")),
                el(
                  "div",
                  "",
                  "实战 " +
                    n.data.san +
                    (a.pv.length ? " · 引擎续着 " + a.pv.join(" ") : " · 终局"),
                ),
                el(
                  "small",
                  "",
                  branch(n) +
                    " · " +
                    r.reason +
                    " · " +
                    n.review.engine +
                    " 深度 " +
                    b.depth +
                    "/" +
                    (a.terminal ? "终局" : a.depth),
                ),
              );
              const select = el("select");
              select.title = tr("人工覆盖评级");
              select.add(new Option("自动 · " + r.auto, ""));
              for (const g of grades) select.add(new Option("人工 · " + g, g));
              select.value = manual || "";
              select.onchange = () => {
                n.review.manual = select.value || undefined;
                study.dirty = true;
                api.changed();
                const scroll = $("content").scrollTop;
                draw();
                $("content").scrollTop = scroll;
              };
              row.append(
                btn((r.key ? "★ " : "") + r.move, () => jump(n)),
                info,
                select,
              );
              list.append(row);
            }
            i += 60;
            if (i < shown.length) {
              const next = btn(tr("继续显示"), () => {
                next.remove();
                more();
              });
              list.append(next);
            }
          }
          more();
          if (!shown.length) list.append(el("small", "", "没有符合条件的走法"));
        }
        $("rvFilter").onchange = draw;
        $("rvKeys").onchange = draw;
        draw();
      },
    );
    if (choice === "setup") setup();
  }
  return { sync, active: () => !!task };
}
