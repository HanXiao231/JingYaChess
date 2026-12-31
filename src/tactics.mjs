import {levelForRow} from "./smart.mjs";
import {bankCenter} from "./bank.mjs";
import {careCenter} from "./care.mjs";
import { forge } from "./forge.mjs";
import { practice } from "./practice.mjs";
import { lecture } from "./lecture.mjs";
import { materialDesk } from "./material-ui.mjs";
import { basketDrag } from "./gestures.mjs";
import { openEditor, esc } from "./puzzle-editor.mjs";
import { openSheet } from "./sheet-ui.mjs";
import { topic, basket, emptyWorkspace, tools } from "./curate.mjs";
import { solve } from "./solve.mjs";
import { piece } from "./pieces.mjs";
import { $, prefs, dialog, toast } from "./ui.mjs";
import { isEnglish } from "./language.mjs";
import {
  createElement,
  LayoutGrid,
  Rows3,
  PanelLeft,
  Star,
  Maximize2,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  PanelRight,
  RotateCw,
  Copy,
  Presentation,
} from "lucide";
const t = (zh, en) => (isEnglish() ? en : zh);
const svg = (x) => createElement(x).outerHTML;
const roles = {
  p: "pawn",
  b: "bishop",
  k: "king",
  r: "rook",
  n: "knight",
  q: "queen",
};
export function diagram(row, flip = false) {
  const cells = row.fen
    .split(" ")[0]
    .replaceAll("/", "")
    .replace(/\d/g, (n) => ".".repeat(+n))
    .split("");
  if (flip) cells.reverse();
  return (
    '<div class="diagram">' +
    cells
      .map(
        (p, i) =>
          '<div class="' +
          ((i + (i >> 3)) % 2 ? "dk" : "lt") +
          '">' +
          (p === "."
            ? ""
            : piece(
                {
                  role: roles[p.toLowerCase()],
                  color: p === p.toUpperCase() ? "white" : "black",
                },
                prefs.style,
              )) +
          "</div>",
      )
      .join("") +
    "</div>"
  );
}
const folderNames = {
  shared:["共享题库","Shared bank"],
  basket: ["当前题篮", "Current basket"],
  starter: ["启蒙", "Beginner"],
  mates: ["杀棋", "Checkmate"],
  themes: ["专项", "Tactics"],
  mixed: ["综合", "Mixed"],
  endgames: ["残局", "Endgames"],
  lichess: ["Lichess", "Lichess"],
  extra: ["扩展包", "Expansion"],
  all: ["全部习题", "All puzzles"],
  mine: ["我的习题", "My puzzles"],
  stars: ["我的收藏", "Favorites"],
  queen: ["后杀", "Queen mate"],
  rook: ["车杀", "Rook mate"],
  bishop: ["象杀", "Bishop mate"],
  knight: ["马杀", "Knight mate"],
};
const fields = {
  board: ["棋盘", "Board"],
  id: ["编号", "Number"],
  side: ["行棋方", "Side"],
  topic: ["主题", "Theme"],
  star: ["收藏", "Favorite"],
  source: ["来源", "Source"],
  answer: ["答案", "Solution"],
  plies: ["答案半步数","Solution plies"],
  usage: ["使用次数","Times used"],
  basket: ["当前题篮状态","Basket membership"],
};
const defaults = {
  mode: "grid",
  cols: 0,
  left: true,
  right: true,
  font: 14,
  width: 310,
  theme: "inherit",
  fields: ["board", "id", "side", "topic", "star"],
  reverse: false,
};
const key = "tactics-layout-" + screen.width + "x" + screen.height;
export function mountTactics(pause, resume, gameFen, linked) {
  const root = $("tactics"),
    read = (k) => {
      try {
        return JSON.parse(localStorage.getItem(k)) || {};
      } catch {
        return {};
      }
    };
  let pickMode=false
  const picked=new Set()
  const removal=new Set()
  let removalSet
  function clearSelection(){
    pickMode=false
    picked.clear()
    removal.clear()
  }
  function syncPicked(){
    const add=root.querySelector("[data-act=addPicked]")
    if(!add)return
    const remove=root.querySelector("[data-act=removePicked]")
    if(removalSet!==basket(ws)){removal.clear();removalSet=basket(ws)}
    if(removal.size){
      const available=new Set(removalSet.ids)
      for(const id of removal)if(!available.has(id))removal.delete(id)
    }
    $("pickMode190").checked=pickMode
    const inBasket=q.category==="basket"
    add.hidden=inBasket
    remove.hidden=!inBasket
    const selected=inBasket?removal:picked
    remove.disabled=!removal.size
    remove.textContent=t("移出题篮","Remove from basket")+" · "+removal.size
    add.textContent=t("加入题篮","Add to basket")+" · "+picked.size
    add.disabled=!picked.size
    add.title=basket(ws).name
    root.querySelector("[data-act=clearPicked]").disabled=!selected.size
    const checks=[...root.querySelectorAll("[data-pick]")]
    for(const c of checks)c.checked=selected.has(+c.dataset.pick)
    const all=$("pickPage")
    all.disabled=!checks.length
    all.checked=!!checks.length&&checks.every(c=>c.checked)
    all.indeterminate=!all.checked&&checks.some(c=>c.checked)
  }
  root.addEventListener("change",e=>{
    const c=e.target
    if(c.id==="pickMode190"){pickMode=c.checked;clearTimeout(clickTimer);return}
    if(c.id!=="pickPage"&&!c.dataset.pick)return
    clearTimeout(clickTimer)
    const selected=q.category==="basket"?removal:picked
    for(const id of c.dataset.pick?[+c.dataset.pick]:data.rows.map(r=>r.id))c.checked?selected.add(id):selected.delete(id)
    syncPicked()
  })
  let ws;
  let cfg = { ...defaults, ...read(key) },
    q = {
      category: "all",
      side: "",
      page: 0,
      number: "",
      ...read("tactics-filter"),
    },
    sel = Number(localStorage.getItem("tactics-selection")),
    data,
    serial = 0,
    flip = false,
    reveal = false,
    focus = false;
  if (localStorage.tacticsStart === "stars")
    q = { category: "stars", side: "", number: "", page: 0 };
  else if (localStorage.tacticsStart === "all")
    q = { category: "all", side: "", number: "", page: 0 };
  for (const k of ["min", "max", "dev", "pop"])
    if (q.filter) delete q.filter[k];
  let folderTop = 0;
  root.addEventListener(
    "scroll",
    (e) => {
      if (!root.hidden && e.target.matches?.(".folders"))
        folderTop = e.target.scrollTop;
    },
    true,
  );
  let lastScroll = 0;
  const persist = () => {
    localStorage.setItem(key, JSON.stringify(cfg));
    localStorage.setItem("tactics-filter", JSON.stringify(q));
    localStorage.setItem("tactics-selection", String(sel));
  };
  const title = (r) =>
      r.category === "lichess"
        ? topic(r)
        : r.body
          ? esc(JSON.parse(r.body).title || t("自编题", "Custom puzzle"))
          : t(...folderNames[r.category]),
    turn = (r) =>
      r.side === "w"
        ? t("白方先走", "White to move")
        : t("黑方先走", "Black to move");
  const id = (r) => "#" + String(r.id).padStart(3, "0");
  const button = (action, label, icon, active = false) =>
    '<button data-act="' +
    action +
    '" title="' +
    label +
    '" aria-label="' +
    label +
    '" class="' +
    (active ? "picked" : "") +
    '">' +
    (icon ? svg(icon) : label) +
    "</button>";
  function editAnswer(row,closeSolver){
    openEditor(row,gameFen,async id=>{
      closeSolver()
      if(id!==row.id){
        if(picked.delete(row.id)) picked.add(id)
        if(basket(ws).ids.includes(row.id) && confirm(t("已另存个人题。用新版替换当前题篮中的原题？","Personal copy saved. Replace the original in this basket?"))){
          const copy=structuredClone(ws), set=basket(copy)
          for(const key of ["ids","locks"])set[key]=set[key].map(x=>x===row.id?id:x)
          try{await desk.tactics({op:"workspace",body:copy});ws=copy}
          catch(e){alert(e.message)}
        }
        if(!basket(ws).ids.includes(id))q={category:"mine",number:String(id),page:0}
      }
      sel=id
      return fetchRows()
    },"solve-"+row.id)
  }
  const current = () => data?.rows.find((r) => r.id === sel);
  async function fetchRows(toggle) {
    const req = ++serial;
    const stop=document.createElement("button")
    stop.textContent=t("取消检索","Cancel search")
    stop.style="position:fixed;right:24px;bottom:30px;z-index:50"
    stop.onclick=()=>desk.care("cancelSearch")
    const timer=setTimeout(()=>root.append(stop),500)
    try {
      ws ??= (await desk.tactics({ op: "workspace" })) || emptyWorkspace();
      for (const p of ws.presets)
        for (const k of ["min", "max", "pop", "dev"])
          if (p.filter) delete p.filter[k];
      let result = await desk.tactics({
        ...q,
        ids: q.category === "basket" ? basket(ws).ids : [],
        toggle,browse:true,
      });
      if (req !== serial) return;
      if(result.cancelled){if(data){q=JSON.parse(localStorage.getItem("tactics-filter")||"{}");render()}else root.innerHTML=button("retry",t("重试","Retry"));return}
      data = result;
      q.page = data.page;
      if (!current()) sel = data.rows[0]?.id || 0;
      if (!sel) focus = false;
      flip = reveal = false;
      render(true);
    } catch {
      if (req === serial)
        root.innerHTML =
          '<div class="fault">' +
          t(
            "题库无法打开。请检查 starter.sqlite 和本地数据目录权限。",
            "Cannot open the library. Check starter.sqlite and local data permissions.",
          ) +
          button("care",t("资料与维护","Data & maintenance")) +
          button("retry", t("重试", "Retry")) +
          "</div>";
    }finally{clearTimeout(timer);stop.remove()}
  }
  function preview(r) {
    if (!r) return "";
    return (
      '<div class="detailHead"><b>' +
      id(r) +
      "</b><span>" +
      (r.body
        ? t("自编题", "Custom puzzle")
        : r.category === "lichess"
          ? t("实战题", "Game")
          : t("一步杀", "Mate in one")) +
      "</span>" +
      button("favorite", t("收藏", "Favorite"), Star, r.star) +
      button(
        "focus",
        focus ? t("返回", "Back") : t("讲题", "Present"),
        focus ? ChevronLeft : Presentation,
      ) +
      "</div>" +
      (r.body
        ? '<p class="stem">' +
          esc(
            JSON.parse(r.body).questions[0][isEnglish() ? "en" : "zh"] ||
              JSON.parse(r.body).questions[0].zh,
          ) +
          "</p>"
        : "") +
      diagram(r, flip) +
      '<div class="detailHead"><strong>' +
      turn(r) +
      "</strong>" +
      button("flip", t("翻转", "Flip"), RotateCw) +
      button("copy", t("复制 FEN", "Copy FEN"), Copy) +
      "</div>" +
      button("solve", t("棋盘答题", "Solve"), null, true) +
      (!focus
        ? button(
            "put",
            basket(ws).ids.includes(r.id)
              ? t("移出题篮", "Remove")
              : t("加入题篮", "Add to basket"),
          )
        : "") +
      '<div class="solution">' +
      button(
        "answer",
        reveal
          ? t("收起答案", "Hide solution")
          : t("查看答案", "Show solution"),
      ) +
      (reveal ? "<b>" + esc(r.answer) + " · " + title(r) + "</b>" : "") +
      "</div>" +
      (!focus
        ? button(
            "edit",
            r.body&&r.category!=="shared"
              ? t("编辑习题", "Edit puzzle")
              : t("复制为自编题", "Edit a copy"),
          )
        : "") +
      (!focus
        ? "<small>" +
          (r.category === "lichess"
            ? "Lichess · " + esc(JSON.parse(r.meta).sourceId) + " · " + title(r)
            : r.category==="shared"?t("共享题库","Shared bank"): r.body
              ? t("个人题库", "Personal library")
              : t(
                  "静雅棋境原创 · 入门示例库",
                  "JingYaChess · Original starter set",
                )) +
          "</small><small>" +
          esc(levelForRow(r,isEnglish())) + " · " + esc(r.status || "") +
          " · " +
          t("已用 ", "Used ") +
          r.used +
          "</small>"
        : "")
    );
  }
  function card(r) {
    const show = (f) => cfg.fields.includes(f);
    return (
      '<div class="pickCard"><input type="checkbox" data-pick="'+r.id+'" aria-label="'+t('勾选','Select')+' '+id(r)+'"><button class="puzzle ' +
      (sel === r.id ? "selected" : "") +
      '" data-pid="' +
      r.id +
      '" aria-label="' +
      id(r) +
      " " +
      turn(r) +
      '">' +
      (show("board") ? diagram(r) : "") +
      '<div class="caption">' +
      (show("id") ? "<b>" + id(r) + "</b>" : "") +
      (show("side") ? "<span>" + turn(r) + "</span>" : "") +
      (show("star") && r.star ? svg(Star) : "") +
      '</div><div class="caption meta">' +
      (show("topic") ? title(r) : "") +
      (show("source")
        ? r.category === "lichess"
          ? " Lichess"
          : " JingYaChess"
        : "") +
      (show("answer") ? " " + esc(r.answer) : "") +
      (show("plies") && r.answer ? " · "+r.answer.trim().split(/\s+/).length+t(" 半步"," plies") : "") +
      (show("usage") ? " · "+t("用过 ","Used ")+(r.used||0) : "") +
      (show("basket")&&basket(ws).ids.includes(r.id) ? " · "+t("已入篮","In basket"):"") +
      "</div></button></div>"
    );
  }
  function drawDetail() {
    if ($("preview080")) $("preview080").innerHTML = preview(current());
  }
  function render(reset = false) {
    if (!data) return;
    if (!root.hidden && root.querySelector(".folders")?.clientHeight)
      folderTop = root.querySelector(".folders").scrollTop;
    const scroll = reset ? 0 : ($("puzzles")?.scrollTop ?? lastScroll);
    lastScroll = scroll;
    const name = (k) => t(...folderNames[k]);
    const folder = (k) =>
      '<button data-folder="' +
      k +
      '" class="' +
      (q.category === k ? "picked" : "") +
      '">' +
      (k === "stars" ? svg(Star) : "") +
      name(k) +
      (k === "stars" ? "<small>" + data.stars + "</small>" : "") +
      "</button>";
    root.className = (focus ? "present " : "") + cfg.mode;
    root.dataset.skin = cfg.theme;
    root.style.setProperty("--custom", cfg.bg || "#263347");
    root.style.setProperty("--detail", cfg.width + "px");
    root.style.setProperty("--font", cfg.font + "px");
    root.style.setProperty("--cols", cfg.cols || "auto-fill");
    root.style.setProperty("--min", cfg.cols ? "0px" : "155px");
    root.innerHTML =
      '<div class="top080">' +
      button("left", t("目录", "Folders"), PanelLeft, cfg.left) +
      "<strong>" +
      t("题库中心", "Puzzle library") +
      "</strong><span>" +
      data.total +
      '</span><small class="browseHint">' +
      (cfg.reverse
        ? t("单击答题 · 双击预览", "Click to solve · Double-click to preview")
        : t(
            "单击预览 · 双击答题",
            "Click to preview · Double-click to solve",
          )) +
      '</small><div class="grow"></div><input id="find080" inputmode="numeric" maxlength="10" placeholder="' +
      t("题号", "Number") +
      '" aria-label="' +
      t("题号", "Number") +
      '"><select id="side080"><option value="">' +
      t("双方", "Both sides") +
      '</option><option value="w">' +
      t("白方先走", "White to move") +
      '</option><option value="b">' +
      t("黑方先走", "Black to move") +
      "</option></select>" +
      button("grid", t("卡片", "Cards"), LayoutGrid, cfg.mode === "grid") +
      button("list", t("列表", "List"), Rows3, cfg.mode === "list") +
      button(
        "large",
        t("大盘", "Large board"),
        Maximize2,
        cfg.mode === "large",
      ) +
      button("right", t("预览", "Preview"), PanelRight, cfg.right) +
      (!cfg.left||focus?button("care",t("资料与维护","Data & maintenance")):"") +
      button("config", t("布局设置", "Layout settings"), SlidersHorizontal) +
      "</div>" +
      '<div class="work080">' +
      (cfg.left && !focus
        ? '<div class="folders"><small>' +
          t("本地题库", "LOCAL LIBRARY") +
          "</small>" +
          button("banks", t("题库管理中心","Puzzle banks")+(q.banks?.length?" · "+q.banks.length:""),null,!!q.banks?.length) +
          button("forge", t("生成与审核", "Puzzle workshop")) +
          button("materials", t("教材批量录题", "Scan worksheets")) +
          button("create", t("＋ 新建习题", "+ New puzzle")) + '<hr class="librarySplit">' +
          button(
            "filters",
            t("筛选与抽题", "Filter and draw"),
            null,
            !!q.filter && Object.values(q.filter).some(Boolean),
          ) +
          button(
            "sets",
            t("管理题篮", "Baskets") + " · " + basket(ws).ids.length,
          ) +
          folder("basket") +
          button("sheet", t("组卷与打印", "Worksheets")) +
          button("care",t("资料与维护","Data & maintenance")) +
          button("share", t("导入与分享", "Import / share")) +
          button("linkLesson", t("加入教案", "Add to lesson")) +
          folder("mine") +
          folder("all") +
          button("lecture", t("战术课堂", "Classroom")) +
          button("practice",t("战术训练","Training")) +
          folder("stars") +
          "<small>" +
          t("基础题库", "BASE LIBRARY") +
          "</small>" +
          [
            "starter",
            "mates",
            "themes",
            "mixed",
            "endgames",
            "lichess",
            "extra",
          ]
            .map(folder)
            .join("") +
          "<small>" +
          t("一步杀 · 按棋子", "MATE IN ONE") +
          "</small>" +
          ["queen", "rook", "bishop", "knight"].map(folder).join("") +
          "</div>"
        : "") +
      (!focus
        ? '<div class="results"><div class="sub080"><b>' +
          name(q.category) +
          '</b><div class="grow"></div>' +
          (cfg.mode === "grid"
            ? "<label>" +
              t("每行", "Columns") +
              " " +
              (cfg.cols || t("自动", "Auto")) +
              ' <input type="range" id="cols080" min="0" max="8" value="' +
              cfg.cols +
              '"></label>'
            : "") +
          '</div><div class="pickBar"><label><input type="checkbox" id="pickMode190" '+(pickMode?"checked":"")+'>'+t("单击勾选","Click to select")+'</label><label><input id="pickPage" type="checkbox">'+t("全选本页","Select page")+'</label>'+button("addPicked",t("加入题篮","Add to basket"))+button("removePicked",t("移出题篮","Remove from basket"))+button("clearPicked",t("清空勾选","Clear selection"))+'</div><div id="puzzles">' +
          (data.total
            ? data.rows.map(card).join("")
            : '<div class="fault">' +
              t("没有匹配的题目", "No puzzles found") +
              button("clear", t("清除筛选", "Clear filters")) +
              "</div>") +
          '</div><div class="pager">' +
          button("prev", t("上一页", "Previous page"), ChevronLeft) +
          (q.page + 1) +
          " / " +
          Math.max(1, Math.ceil(data.total / 24)) +
          button("next", t("下一页", "Next page"), ChevronRight) +
          "</div></div>"
        : "") +
      ((cfg.right || focus || cfg.mode === "large") && current()
        ? '<div id="preview080"></div>'
        : "") +
      "</div>";
    $("find080").value = q.number;
    $("side080").value = q.side;
    $("find080").oninput = async (e) => {
      q.number = e.target.value.replace(/\D/g, "");
      q.page = 0;
      await fetchRows();
      $("find080")?.focus();
    };
    $("side080").onchange = (e) => {
      q.side = e.target.value;
      q.page = 0;
      fetchRows();
    };
    if ($("cols080"))
      $("cols080").onchange = (e) => {
        cfg.cols = +e.target.value;
        render();
      };
    const folders = root.querySelector(".folders");
    if (folders) folders.scrollTop = folderTop;
    if ($("puzzles")) {
      syncPicked();
      $("puzzles").scrollTop = scroll;
      root.querySelector("[data-act=prev]").disabled = !q.page;
      root.querySelector("[data-act=next]").disabled =
        (q.page + 1) * 24 >= data.total;
    }
    drawDetail();
    persist();
  }
  function configure() {
    let readOptions;
    const check = (k, on, label) =>
      '<label><input type="checkbox" id="opt-' +
      k +
      '" ' +
      (on ? "checked" : "") +
      ">" +
      label +
      "</label>";
    const theme = [
      "inherit",
      "white",
      "green",
      "contrast",
      "navy",
      "warm",
      "dark",
      "custom",
    ];
    dialog(
      t("浏览设置", "Browse settings"),
      '<div class="opts080">' +
        Object.entries(fields)
          .map(([k, v]) => check(k, cfg.fields.includes(k), t(...v)))
          .join("") +
        check(
          "reverse",
          cfg.reverse,
          t("单击答题，双击预览", "Click to solve"),
        ) +
        "<label>" +
        t("字号", "Font") +
        ' <input type="range" id="size080" min="12" max="19" value="' +
        cfg.font +
        '"></label><label>' +
        t("预览宽度", "Preview width") +
        ' <input type="range" id="width080" min="220" max="480" value="' +
        cfg.width +
        '"></label><label>' +
        t("题库主题", "Theme") +
        ' <select id="skin080">' +
        theme
          .map(
            (k, i) =>
              '<option value="' +
              k +
              '" ' +
              (cfg.theme === k ? "selected" : "") +
              ">" +
              t(
                [
                  "沿用棋谱",
                  "办公白",
                  "护眼绿",
                  "投影",
                  "深蓝",
                  "暖色",
                  "深色",
                  "自定底色",
                ][i],
                [
                  "Match game",
                  "Office",
                  "Sage",
                  "Contrast",
                  "Navy",
                  "Warm",
                  "Dark",
                  "Custom",
                ][i],
              ) +
              "</option>",
          )
          .join("") +
        '</select></label><input type="color" id="custom080" value="' +
        (cfg.bg || "#263347") +
        '"></div><small id="dbDir080" style="display:block;overflow-wrap:anywhere"></small><button id="moveDb080"></button>',
      [
        [t("重置", "Reset"), 1],
        [t("应用", "Apply"), 2, "primary"],
      ],
      () => {
        $("dbDir080").textContent = data.dir;
        const migrate = $("moveDb080");
        migrate.textContent = t(
          "迁移收藏到新目录（保留原件）",
          "Copy favorites and switch folder",
        );
        migrate.onclick = async () => {
          migrate.disabled = true;
          try {
            const result = await desk.moveTactics();
            if (result?.dir) {
              clearSelection(); syncPicked();
              $("dbDir080").textContent = data.dir = result.dir;
              migrate.textContent = t(
                "迁移完成 · 原件已保留",
                "Switched · original kept",
              );
            }
            if (result?.error)
              migrate.textContent = t(
                "目标已存在，请选其他目录",
                "Folder exists. Choose another.",
              );
          } catch {
            migrate.textContent = t(
              "迁移失败，请检查目录权限",
              "Copy failed. Check permissions.",
            );
          } finally {
            migrate.disabled = false;
          }
        };
        const inputs = [
          "size080",
          "width080",
          "skin080",
          "custom080",
          "opt-reverse",
        ].map($);
        const checks = Object.keys(fields).map((k) => [k, $("opt-" + k)]);

        readOptions = () => {
          const [size, width, skin, color, rev] = inputs;
          cfg = {
            ...cfg,
            font: +size.value,
            width: +width.value,
            theme: skin.value,
            bg: color.value,
            reverse: rev.checked,
            fields: checks.filter((x) => x[1].checked).map((x) => x[0]),
          };
          if (!cfg.fields.some((k) => ["id", "board"].includes(k)))
            cfg.fields.push("id");
        };
      },
    ).then((v) => {
      if (v === 1) cfg = { ...defaults };
      if (v === 2) readOptions();
      render();
    });
  }
  let clickTimer,
    savingOrder = false;
  basketDrag(
    root,
    () => !savingOrder && q.category === "basket",
    async (from, to, after) => {
      clearTimeout(clickTimer);
      const set = basket(ws),
        previous = set.ids;
      if (!previous.includes(from) || !previous.includes(to)) return;
      const ids = previous.filter((i) => i !== from);
      ids.splice(ids.indexOf(to) + Number(after), 0, from);
      savingOrder = true;
      set.ids = ids;
      try {
        await desk.tactics({ op: "workspace", body: ws });
        if (q.category === "basket" && basket(ws) === set) {
          const scroll = $("puzzles")?.scrollTop;
          await fetchRows();
          if ($("puzzles")) $("puzzles").scrollTop = scroll || 0;
        }
      } catch (e) {
        set.ids = previous;
        alert(e.message);
      } finally {
        savingOrder = false;
      }
    },
  );
  root.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.folder) {
      q.category = b.dataset.folder;
      q.page = 0;
      q.number = "";
      return fetchRows();
    }
    if (b.dataset.pid) {
      sel = +b.dataset.pid;
      flip = reveal = false;
      persist();
      root.querySelector(".selected")?.classList.remove("selected");
      b.classList.add("selected");
      drawDetail();
      clearTimeout(clickTimer);
      const enter = () => solve(current(), () => fetchRows(), editAnswer, basket(ws).ids);
      if(pickMode){
        const check=b.closest(".pickCard").querySelector("[data-pick]");
        if(e.detail===2){
          check.click();
          enter();
        }else check.click();
        return;
      }
      if (cfg.reverse && e.detail === 1) clickTimer = setTimeout(enter, 320);
      if ((!cfg.reverse && e.detail === 2) || e.detail === 0) enter();
      return;
    }
    const a = b.dataset.act;
    switch (a) {
      case "banks":return banks();
      case "forge":
        return forge(current(),gameFen,basket(ws).ids,id=>{q={category:"mine",number:String(id),side:"",page:0};sel=id;fetchRows()});
      case "materials":
        return materialDesk(() => {
          q = { category: "mine", page: 0, side: "", number: "" };
          fetchRows();
        }, () => { clearSelection(); syncPicked() });
      case "create":
      case "edit":
        return openEditor(a === "edit" ? current() : null, gameFen, (id) => {
          q = { category: "mine", number: String(id), side: "", page: 0 };
          sel = id;
          cfg.right = true;
          fetchRows();
        });
      case "practice":
        return practice(data.rows,sel,ws,q,()=>fetchRows());
      case "lecture":
        return lecture(data.rows, sel, basket(ws).ids, {...q,ids:basket(ws).ids});
      case "linkLesson":
        return linked(current(),basket(ws).ids);
      case "sheet":
        return openSheet(basket(ws).ids, current());
      case "filters":
      case "sets":
      case "share":
        return tools(ws, q, current(), a, () => fetchRows());
      case "clearPicked": (q.category==="basket"?removal:picked).clear();return syncPicked()
      case "removePicked": {
        const copy=structuredClone(ws), set=basket(copy)
        const count=set.ids.filter(id=>removal.has(id)).length
        if(!count || !confirm(t("从当前题篮移出 "+count+" 道题？题库原题和其他题篮不受影响。",
          "Remove "+count+" puzzles from this basket only? The library and other baskets stay unchanged.")))return
        set.ids=set.ids.filter(id=>!removal.has(id))
        set.locks=set.locks.filter(id=>!removal.has(id))
        root.inert=true
        return desk.tactics({op:"workspace",body:copy}).then(()=>{
          ws=copy; removal.clear()
          toast(t("已移出 ","Removed ")+count)
          return fetchRows()
        }).catch(e=>alert(e.message)).finally(()=>root.inert=false)
      }
      case "addPicked": {
        const set=basket(ws), prev=set.ids, ids=[...new Set([...prev,...picked])]
        const added=ids.length-prev.length, skipped=picked.size-added
        const copy=structuredClone(ws)
        basket(copy).ids=ids
        root.inert=true
        return desk.tactics({op:"workspace",body:copy}).then(()=>{
          set.ids=ids; picked.clear()
          toast(t("已加入 ","Added ")+added+t(" · 跳过重复 "," · Duplicates skipped ")+skipped)
          return q.category==="basket"?fetchRows():render()
        }).catch(e=>alert(e.message)).finally(()=>root.inert=false)
      }
      case "put": {
        const set = basket(ws);
        if (set.ids.includes(sel)) {
          set.ids = set.ids.filter((x) => x !== sel);
          set.locks = set.locks.filter((x) => x !== sel);
        } else set.ids.push(sel);
        return desk
          .tactics({ op: "workspace", body: ws })
          .then(() => (q.category === "basket" ? fetchRows() : render()));
      }
      case "solve":
        return solve(current(), () => fetchRows(), editAnswer);
      case "retry":
        return fetchRows();
      case "clear":
        q = { category: "all", page: 0, side: "", number: "" };
        return fetchRows();
      case "favorite":
        if (q.category === "stars") focus = false;
        return fetchRows(sel);
      case "focus":
        focus = !focus;
        reveal = false;
        break;
      case "flip":
        flip = !flip;
        return drawDetail();
      case "answer":
        reveal = !reveal;
        return drawDetail();
      case "copy":
        return navigator.clipboard
          .writeText(current().fen)
          .then(() => (b.textContent = "✓"));
      case "prev":
      case "next":
        q.page += a === "prev" ? -1 : 1;
        return fetchRows();
      case "left":
      case "right":
        cfg[a] = !cfg[a];
        if (a === "right" && cfg.mode === "large") cfg.mode = "grid";
        break;
      case "grid":
      case "list":
      case "large":
        cfg.mode = a;
        if (a === "large") cfg.right = true;
        break;
      case "care":return careCenter(()=>{clearSelection();sel=0;data=null;ws=null;q={category:"all",page:0};fetchRows()});
      case "config":
        return configure();
      default:
        return;
    }
    render();
  };
  root.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey && cfg.mode === "grid") {
        e.preventDefault();
        cfg.cols = Math.min(
          8,
          Math.max(1, (cfg.cols || 3) + Math.sign(e.deltaY)),
        );
        render();
      }
    },
    { passive: false },
  );
  window.addEventListener("keydown", (e) => {
    if (!root.hidden && focus && e.key === "Escape" && !$("modal").open) {
      focus = false;
      reveal = false;
      render();
    }
  });
  function switchTo(active) {
    clearTimeout(clickTimer);
    if (active === !root.hidden) return;
    document.body.classList.toggle("browsing", active);
    if (!active && root.querySelector(".folders"))
      folderTop = root.querySelector(".folders").scrollTop;
    root.hidden = !active;
    $("gamesTab").classList.toggle("chosen", !active);
    $("tacticsTab").classList.toggle("chosen", active);
    localStorage.setItem("lastModule", active ? "tactics" : "game");
    if (active) {
      pause();
      if(!localStorage.hideGuide10&&!sessionStorage.guide10){
        sessionStorage.guide10="1"
        import("./ui.mjs").then(({toast})=>toast(t("备课提示：在左侧「资料与维护」中查看示例卷和使用帮助。","Find a sample worksheet and guide in Data & maintenance.")))
      }
      if (!data) fetchRows();
      else render();
    } else {
      focus = reveal = false;
      resume();
    }
  }
  function banks(source){
    if($("banks10")){if(source?.incoming)$("banks10").dispatchEvent(new Event("incomingBank"));return}
    switchTo(true)
    return bankCenter(q,ws?basket(ws).ids:[],(banks,mutated)=>{
      if(mutated) clearSelection()
      q={category:"all",number:"",page:0,side:q.side||"",filter:q.filter,banks}
      fetchRows()
    },source)
  }
  if(!localStorage.profileHint17)desk.care("profileInfo").then(info=>{
    if(info.older.length)toast(t("发现旧版资料，可在战术习题 → 资料与维护 → 迁移预览中选择","Previous data found. Open Tactics → Data & maintenance → Preview transfer."))
    localStorage.profileHint17="1"
  }).catch(()=>{})
  const pendingBank=async()=>{if(await desk.bank("pending"))banks({incoming:true})}
  desk.onBank(pendingBank)
  pendingBank()
  window.addEventListener("dragover",e=>{if(e.dataTransfer.types.includes("Files"))e.preventDefault()})
  window.addEventListener("drop",e=>{
    const f=e.dataTransfer.files[0]
    if(f&&f.name.toLowerCase().endsWith(".jybank")){e.preventDefault();banks({path:desk.bankDrop(f)})}
  })
  $("gamesTab").onclick = () => switchTo(false);
  $("tacticsTab").onclick = () => switchTo(true);
  window.addEventListener("preferences", () => {
    render();
    if (localStorage.hideTactics === "yes") switchTo(false);
  });
  if (
    localStorage.hideTactics !== "yes" &&
    (localStorage.startup === "tactics" ||
      (localStorage.startup === "last" &&
        localStorage.lastModule === "tactics"))
  )
    switchTo(true);
}
