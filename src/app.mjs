// Coordinate board input, game navigation and the active lesson in the renderer.
import { scanner } from "./scan.mjs";
import { analysis } from "./analysis.mjs";
let analyzer;
import { books } from "./books.mjs";
let workspace,
  reviewRevision = 0;
import { packPosition, unpackPosition } from "./lesson.mjs";
import { classroom } from "./classroom.mjs";
import { parsePiece, EMPTY_FEN } from "chessops/fen";
import { parseSquare } from "chessops/util";
import {
  fen,
  readFen,
  makeFen,
  Study,
  status,
  validate,
  destinations,
  makeSquare,
  INITIAL_FEN,
} from "./game.mjs";
import { piece, mark } from "./pieces.mjs";
import {
  $,
  el,
  btn,
  icon,
  prefs,
  settings,
  colors,
  init,
  dialog,
  ask,
  toast,
  clickSound,
} from "./ui.mjs";
import { drawScores } from "./scores.mjs";
import example from "../examples/意大利开局.pgn";

import { tr,bindControls,applyLanguage,isEnglish } from "./language.mjs";
init();
$("logo").innerHTML = mark;
colors();
let study = new Study(),
  flipped = false,
  selected = null,
  draft = null,
  tool = "move",
  edited = false,
  drag = null;
const board = $("board"),
  roles = ["king", "queen", "rook", "bishop", "knight", "pawn"];
const square = (i) => (flipped ? 63 - i : i);
const cell = (i) => board.children[square(i) ^ 56];
const current = () => (draft ? makeFen(draft) : fen(study.at.pos));
const home = ["K", "Q", "k", "q"],
  rooks = [7, 0, 63, 56];
$("quickFlip").onclick = flipBoard;
$("quickScan").onclick = () => $("scan").click();
function showPlayers() {
  const st = status(study.at);
  const pos = draft || study.at.pos;
  $("prepStatus").textContent = [
    draft
      ? validate(draft).pos
        ? "摆棋模式"
        : "自由教学 · 非标准局面"
      : "备课",
    flipped ? "黑方在下" : "白方在下",
    isEnglish()?"Move "+pos.fullmoves:"第 " + pos.fullmoves + " 回合",
    (!draft && st.end) || (pos.turn === "white" ? "白方走" : "黑方走"),
  ].map(tr).join("　·　");
  for (const side of ["north", "south"]) {
    const player = $(side),
      white = (side === "south") !== flipped,
      color = white ? "white" : "black";
    const name = study.headers.get(white ? "White" : "Black");
    player.innerHTML =
      '<span class="side ' +
      (white ? "" : "dark") +
      '">' +
      icon("ChessKing") +
      "</span>";
    player.append(
      el(
        "span",
        "",
        !draft && name && name !== "?"
          ? name.slice(0, 18)
          : white
            ? tr("白方")
            : tr("黑方"),
      ),
    );
    if (draft) {
      if (side === "north")
        player.append(
          el(
            "span",
            "pill warn",
            validate(draft).pos ? "摆棋模式" : "自由教学 · 非标准局面",
          ),
        );
      else player.append(el("span", "pill", tr("演示不改变原谱")));
    } else if (color === study.at.pos.turn) {
      const label =
        st.end ||
        (st.check
          ? "被将军"
          : st.claim
            ? st.claim + " · 可申请和棋"
            : "行棋中");
      if (st.claim && !study.at.children.length) {
        player.append(
          btn(
            st.claim + " · 申请和棋",
            async () => {
              if (
                await ask(
                  "确认和棋",
                  "结束当前路线并记录和棋结果？",
                  "确认和棋",
                )
              ) {
                study.claim();
                selected = null;
                render();
              }
            },
            "claim",
          ),
        );
      } else
        player.append(
          el("span", st.check || st.end ? "pill warn" : "pill", tr(label)),
        );
    }
    player.append(el("div", "grow"));
    if (side === "north") {
      const flip = btn("", flipBoard);
      flip.id = "flip";
      flip.innerHTML = icon("FlipVertical2") + tr("翻转");
      flip.title = tr("翻转棋盘  F");
      player.append(flip);
    } else {
      const sound = btn("", () => {
        prefs.sound = !prefs.sound;
        colors();
        showPlayers();
        clickSound(false);
      });
      sound.innerHTML =
        icon(prefs.sound ? "Volume2" : "VolumeX") +
        tr(prefs.sound ? "音效开" : "音效关");
      player.append(sound);
    }
  }
  analyzer?.players();
}
function flipBoard() {
  flipped = !flipped;
  selected = null;
  render();
}
function paint(anim) {
  const n = study.at,
    p = draft || n.pos;
  const moves =
    selected !== null && !draft && prefs.hints ? destinations(p, selected) : [];
  const check = !draft && p.isCheck() ? p.board.kingOf(p.turn) : -1;
  board.replaceChildren();
  for (let j = 0; j < 64; j++) {
    const i = square(j ^ 56),
      pc = p.board.get(i),
      name = makeSquare(i);
    const sq = el("div", "sq" + (((j >> 3) + (j % 8)) % 2 ? " dark" : ""));
    sq.dataset.sq = name;
    if (pc) {
      sq.innerHTML = piece(pc, prefs.style);
      if (draft || pc.color === p.turn) sq.classList.add("can");
    }
    if (!draft && (i === n.move?.from || i === n.move?.to))
      sq.classList.add("last");
    if (selected === i) sq.classList.add("sel");
    if (check === i) sq.classList.add("check");
    if (moves.includes(i)) sq.classList.add("target");
    if (prefs.coords) {
      if (j % 8 === 0) sq.append(el("span", "rank", name[1]));
      if (j >= 56) sq.append(el("span", "file", name[0]));
    }
    board.append(sq);
  }
  if (anim && prefs.speed) {
    for (let [from, to] of [
      [anim.from, anim.to],
      ...(anim.rook ? [anim.rook] : []),
    ]) {
      if (anim.undo) [from, to] = [to, from];
      const pic = cell(to).querySelector("svg");
      if (!pic) continue;
      pic.style.zIndex = 4;
      const dx = ((square(from) % 8) - (square(to) % 8)) * 100,
        dy = ((square(to) >> 3) - (square(from) >> 3)) * 100;
      pic.animate(
        [
          { transform: "translate(" + dx + "%," + dy + "%)" },
          { transform: "none" },
        ],
        { duration: prefs.speed, easing: "ease-out" },
      ).onfinish = () => (pic.style.zIndex = "");
    }
  }
}
function render(anim) {
  room.redraw();
  workspace?.trigger();
  paint(anim);
  showPlayers();
  analyzer?.sync();
  $("scores").hidden = !!draft;
  $("editor").hidden = !draft;
  $("record").classList.toggle("active", !draft);
  $("edit").classList.toggle("active", !!draft);
  $("fen").value = current();
  $("fen").title = current();
  if (draft) syncEditor();
  else
    drawScores(
      study,
      jump,
      () => load(example),
      () => {
        selected = null;
        render();
      },
    );
}
function jump(n) {
  if (!n || draft) return;
  const last = study.at;
  study.go(n);
  selected = null;
  render(
    last === n.parent
      ? n.move
      : n === last.parent
        ? { ...last.move, undo: true }
        : null,
  );
}
$("first").onclick = () => jump(study.root);
$("back").onclick = () => jump(study.at.parent);
$("next").onclick = () => jump(study.at.children[0]);
$("end").onclick = () => {
  let n = study.at;
  while (n.children.length) n = n.choice || n.children[0];
  jump(n);
};
function point(e) {
  const r = board.getBoundingClientRect();
  const x = Math.floor(((e.clientX - r.left) * 8) / r.width),
    y = Math.floor(((e.clientY - r.top) * 8) / r.height);
  return x < 0 || x > 7 || y < 0 || y > 7 ? null : square((7 - y) * 8 + x);
}
function stopDrag() {
  $("ghost")?.remove();
  board.querySelector(".over")?.classList.remove("over");
  if (drag?.pic) drag.pic.style.opacity = "";
  drag = null;
}
board.onpointerdown = (e) => {
  if (!e.isPrimary || e.button !== 0 || drag) return;
  e.preventDefault();
  const i = point(e);
  if (i === null) return;
  const p = draft || study.at.pos,
    pc = p.board.get(i);
  if (draft && tool !== "move") {
    place(i);
    return;
  }
  if (!draft && status(study.at).end) {
    toast("对局已结束，可回退或新建棋局");
    return;
  }
  if (pc && (draft || pc.color === p.turn)) {
    const same = i === selected;
    selected = i;
    paint();
    board.setPointerCapture(e.pointerId);
    drag = {
      id: e.pointerId,
      from: i,
      x: e.clientX,
      y: e.clientY,
      same,
      pic: cell(i).querySelector("svg"),
    };
  } else if (selected !== null) attempt(selected, i, false);
};
board.onpointermove = (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5)
    return;
  if (!drag.moved) {
    drag.moved = true;
    const g = drag.pic.cloneNode(true);
    g.id = "ghost";
    g.style.width = board.getBoundingClientRect().width / 8 + "px";
    document.body.append(g);
    drag.pic.style.opacity = ".2";
  }
  const ghost = $("ghost");
  ghost.style.left = e.clientX + "px";
  ghost.style.top = e.clientY + "px";
  board.querySelector(".over")?.classList.remove("over");
  const to = point(e);
  if (to !== null) cell(to).classList.add("over");
};
board.onpointerup = (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const d = drag,
    to = point(e);
  stopDrag();
  if (to !== null && to !== d.from) attempt(d.from, to, true);
  else if (d.same || d.moved) {
    selected = null;
    paint();
  }
};
board.onpointercancel = board.onlostpointercapture = stopDrag;
window.onblur = stopDrag;
board.oncontextmenu = (e) => {
  e.preventDefault();
  if (draft) {
    const i = point(e);
    if (i !== null) {
      draft.board.take(i);
      change();
    }
  } else {
    selected = null;
    paint();
  }
};
async function attempt(from, to, dragging) {
  selected = null;
  if (draft) {
    const pc = draft.board.take(from);
    if (pc) draft.board.set(to, pc);
    change();
    return;
  }
  const p = study.at.pos,
    pc = p.board.get(from);
  if (!pc || !destinations(p, from).includes(to)) {
    paint();
    toast("这一步不合法");
    return;
  }
  const m = { from, to };
  if (pc.role === "pawn" && (to < 8 || to > 55)) {
    m.promotion = await dialog(
      "兵升变 · 选择棋子",
      "",
      roles
        .slice(1, 5)
        .map((role, i) => [
          ["后", "车", "象", "马"][i],
          role,
          "",
          piece({ color: pc.color, role }, prefs.style),
        ]),
    );
    if (!m.promotion) {
      paint();
      return;
    }
  }
  if (study.play(m)) {
    const move = study.at.move;
    clickSound(study.at.data.san.includes("x"));
    render(dragging ? null : move);
  } else paint();
}
function setTool(value) {
  if (room.art.mode !== "move") room.art.select("move");
  tool = value;
  selected = null;
  for (const b of document.querySelectorAll("[data-tool]"))
    b.classList.toggle("on", b.dataset.tool === tool);
  paint();
}
for (const code of "KQRBNPkqrbnp") {
  const b = btn("", () => setTool(code));
  b.dataset.tool = code;
  b.title =
    (code === code.toUpperCase() ? "白" : "黑") +
    "王后车象马兵"["KQRBNP".indexOf(code.toUpperCase())];
  b.innerHTML = piece(parsePiece(code));
  b.onpointerdown = (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    setTool(code);
    b.setPointerCapture(e.pointerId);
    const g = b.firstElementChild.cloneNode(true);
    g.id = "ghost";
    g.style.width = board.getBoundingClientRect().width / 8 + "px";
    b.onpointermove = (ev) => {
      if (
        Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 5 &&
        !g.isConnected
      )
        document.body.append(g);
      g.style.left = ev.clientX + "px";
      g.style.top = ev.clientY + "px";
    };
    b.onpointerup = (ev) => {
      const to = point(ev);
      if (to !== null && draft) place(to);
    };
    b.onlostpointercapture = () => {
      g.remove();
      b.onpointermove = b.onpointerup = null;
    };
  };
  $("palette").append(b);
}
for (const [id, t] of [
  ["moveTool", "move"],
  ["erase", "erase"],
]) {
  $(id).dataset.tool = t;
  $(id).onclick = () => setTool(t);
}
function place(i) {
  if (tool === "erase") draft.board.take(i);
  else draft.board.set(i, parsePiece(tool));
  change();
}
function change() {
  edited = true;
  selected = null;
  for (const [i, r] of rooks.entries()) {
    const color = i < 2 ? "white" : "black";
    if (
      !draft.board.pieces(color, "rook").has(r) ||
      !draft.board.pieces(color, "king").has(i < 2 ? 4 : 60)
    )
      draft.castlingRights = draft.castlingRights.without(r);
  }
  render();
}
for (const [i, k] of home.entries()) {
  const l = el("label"),
    box = el("input");
  box.type = "checkbox";
  box.id = "castle" + i;
  box.onchange = () => {
    draft.castlingRights = draft.castlingRights[
      box.checked ? "with" : "without"
    ](rooks[i]);
    change();
  };
  l.append(box, k);
  l.title = (i < 2 ? "白方" : "黑方") + (i % 2 ? "长易位" : "短易位");
  $("castles").append(l);
}
$("ep").add(new Option("无", ""));
for (const rank of "36")
  for (const file of "abcdefgh")
    $("ep").add(new Option(file + rank, file + rank));
$("turn").onchange = () => {
  draft.turn = $("turn").value;
  draft.epSquare = undefined;
  change();
};
$("ep").onchange = () => {
  draft.epSquare = parseSquare($("ep").value);
  change();
};
for (const id of ["half", "full"])
  $(id).onchange = () => {
    draft[id + "moves"] = Math.max(
      id === "half" ? 0 : 1,
      Math.min(9999, Math.floor(+$(id).value)),
    );
    change();
  };
function syncEditor() {
  const v = validate(draft);
  [...$("palette").children].forEach((b) => {
    if (b.dataset.style !== String(prefs.style)) {
      b.innerHTML = piece(parsePiece(b.dataset.tool), prefs.style);
      b.dataset.style = prefs.style;
    }
  });
  $("valid").textContent = v.reason
    ? tr(v.reason) + (isEnglish()?". Use for demonstration or export FEN.":"。可自由演示或导出 FEN。")
    : tr("局面可用，可从这里开始新棋谱。");
  if (room.teaching)
    $("valid").textContent = v.reason || "自由演示中，可连续移动任一方棋子。";
  $("valid").classList.toggle("bad", !v.pos);
  $("apply").disabled = !v.pos;
  $("turn").value = draft.turn;
  $("ep").value =
    draft.epSquare === undefined ? "" : makeSquare(draft.epSquare);
  $("full").value = draft.fullmoves;
  $("half").value = draft.halfmoves;
  rooks.forEach(
    (r, i) => ($("castle" + i).checked = draft.castlingRights.has(r)),
  );
}
function begin(setup) {
  draft = setup;
  edited = false;
  setTool("move");
  render();
}
$("edit").onclick = () => {
  if (!draft) begin(readFen(current()));
};
$("record").onclick = $("cancelEdit").onclick = async () => {
  if (
    !draft ||
    (edited &&
      !(await ask(
        "返回原谱",
        "放弃当前摆棋修改？可先用 Ctrl+S 保存。",
        "返回原谱",
      )))
  )
    return;
  draft = null;
  edited = false;
  selected = null;
  render();
};
$("clear").onclick = () => {
  draft = readFen(EMPTY_FEN);
  change();
};
$("reset").onclick = () => {
  draft = readFen(INITIAL_FEN);
  change();
};
$("apply").onclick = async () => {
  const v = validate(draft);
  if (!v.pos) return;
  if (
    (study.dirty || study.root.children.length) &&
    !(await ask(
      "从此局面开始",
      "新建棋谱将替换原谱，之前的走法不会带入。",
      "新建棋谱",
    ))
  )
    return;
  const s = new Study(v.pos);
  s.dirty = true;
  if (room.marked) {
    s.root.lesson = room.draftData;
  }
  if (room.teaching) return toast("请先退出课堂，再用摆棋新建棋谱");
  replace(s);
};
function replace(s) {
  study = s;
  selected = draft = null;
  room.art.resetPaper();
  edited = false;
  render();
}
const dirty = () =>
  study.dirty || edited || room.protectedDirty || workspace?.dirty();
window.addEventListener("beforeunload", (e) => {
  workspace?.flush();
  if (dirty()) {
    e.preventDefault();
    e.returnValue = false;
  }
});
$("new").onclick = async () => {
  workspace.useStudy(new Study());
};
$("rename").onclick = async () => {
  const name = await dialog(
    "棋局名称",
    '<input id="event" type="text" maxlength="80">',
    [["取消"], ["确定", () => $("event").value.trim(), "primary"]],
    () => ($("event").value = study.name),
  );
  if (name && study.name !== name) {
    study.headers.set("Event", name);
    study.dirty = true;
    render();
  }
};
async function load(text, ext = "") {
  try {
    const t = text.trim();
    if (ext === ".jyq") return workspace.open(t);
    if (ext === ".crpos") {
      const input = unpackPosition(t),
        setup = readFen(input.fen);
      if (
        edited &&
        !(await ask("导入标注局面", "将替换当前摆棋草稿。", "继续"))
      )
        return;
      begin(setup);
      room.loadDraft(input.layer);
      toast("已恢复带标记的摆棋局面");
      return;
    }
    if (room.teaching) {
      toast("请先退出课堂演示");
      return;
    }
    if (!t) throw Error("请输入棋谱或局面");
    if (t.length > 12 * 1024 * 1024) throw Error("请使用单盘棋谱");
    if (
      ext === ".fen" ||
      (ext !== ".pgn" && t.split(/\s/)[0].split("/").length === 8)
    ) {
      const setup = readFen(t),
        v = validate(setup);
      if (!v.pos) {
        if (
          edited &&
          !(await ask("导入自由教学局面", "将替换当前摆棋草稿。", "继续"))
        )
          return;
        begin(setup);
        toast("已进入自由教学模式");
      } else workspace.useStudy(new Study(v.pos));
    } else {
      const s = Study.load(t);
      workspace.useStudy(s);
    }
  } catch (e) {
    toast(e.message);
  }
}
$("open").onclick = async () => {
  try {
    const file = await desk.open();
    if (file) await load(file.text, file.ext);
  } catch (e) {
    toast(e.message);
  }
};
async function save(asFen, copyOnly = false, plain = false) {
  const annotated = !!(draft && asFen && !plain && room.marked);
  try {
    const revision = reviewRevision,
      original = study;
    const ok = await desk.save(
      (asFen ? "棋盘局面" : study.name) + (copyOnly ? "-课堂演示" : ""),
      annotated ? "crpos" : asFen ? "fen" : "pgn",
      annotated
        ? packPosition(current(), room.draftData)
        : asFen
          ? current()
          : study.pgn(analyzer.headers(study)),
      copyOnly,
    );
    if (ok) {
      if (original !== study || revision !== reviewRevision) {
        toast("已保存当时的快照。随后仍有修改，请再次保存");
        return false;
      }
      if (!asFen && !copyOnly) study.dirty = false;
      if (draft && !copyOnly && (!plain || !room.marked)) edited = false;
      render();
      toast(
        annotated
          ? "已保存局面和标记 .crpos"
          : asFen
            ? "已保存当前局面 FEN（不含图层）"
            : "已保存棋谱与所有变例",
      );
      return true;
    }
  } catch (e) {
    toast(e.message);
  }
}
$("save").onclick = () => (room.teaching ? room.copyClass() : save(!!draft));
$("export").onclick = () => save(true, false, true);
$("copy").onclick = async () => {
  try {
    await desk.copy(current());
    toast("已复制当前局面 FEN");
  } catch {
    toast("未能写入剪贴板，请选择 FEN 文字手动复制");
  }
};
$("paste").onclick = async () => {
  const text = await dialog(
    "导入棋谱或局面",
    '<textarea id="text" placeholder="在这里粘贴单盘 PGN 或 FEN 文本"></textarea>',
    [["取消"], ["导入", () => $("text").value, "primary"]],
  );
  if (text !== undefined) load(text);
};
const scan = scanner({
  blocked: () => room.teaching,
  apply: (...args) => workspace.fromImage(...args),
});
window.addEventListener("paste", (e) => {
  if(document.body.classList.contains("browsing") && !$("modal").open)return;
  if (scan.paste(e)) return;
  if (
    !room.teaching &&
    !$("modal").open &&
    !e.target.matches("input:not([readonly]),textarea")
  ) {
    e.preventDefault();
    load(e.clipboardData.getData("text"));
  }
});
$("settings").onclick = () =>
  settings(() => {
    selected = null;
    render();
  });
$("help").onclick = () =>
  dialog(
    isEnglish()?"JingYaChess 1.10.0 · Offline teaching":"静雅棋境 · 1.10.0 离线教学版",
    isEnglish()?"<p>Click or drag to move. Step through the main line with the arrow keys. Click a move in the list to explore a variation.</p><p>Ctrl+O opens a game. Ctrl+S saves a PGN or position. Ctrl+Shift+S exports the complete lesson. Use F11 to present.</p><p>In Tactics, click a card to preview and double-click to present. Use the star to save favorites. Escape returns to the library.</p>":
    "<p>战术习题：单击预览，双击讲题，按 Esc 返回。可用星形按钮收藏，右上角调整布局或迁移收藏。</p><p>点击起点和终点，或直接拖动。兵到底线时选择升变棋子。王向车移动两格即可易位。</p><p>← → 或翻页键逐步回看，Home / End 跳到首尾，F 翻转。退回后改走会保留原路线。右键棋步可提升变例或删除。</p><p>摆棋时先选棋子再点格子，右键擦除。缺少王等非标准局面可以保存 FEN。点击返回原谱可结束演示。</p><p>Ctrl+N 新建，Ctrl+O 打开，Ctrl+V 粘贴。Ctrl+S 将棋谱另存为 PGN，摆棋时有标记会保存 .crpos，无标记时保存 FEN。完整教案请点「存入棋谱库」或 Ctrl+Shift+S。Ctrl+左右键切换章节。</p><p>右侧当前局面旁点击「截图识别」，也可直接粘贴或拖入棋盘图片，核对后在新标签打开。</p><p>右键拖动画箭头，单击画圈，Shift 红 / Alt 蓝 / Ctrl 黄。F11 全屏教学，1 / 2 / 3 切换纯棋盘、棋谱、讲义。Esc 退出工具。备课时点击教学菜单设置书签、起点与讲义。窗口白板临时使用，只有棋盘图层写入 PGN。</p>",
    [["知道了", true, "primary"]],
  );
const room = classroom({
  arrowLayer: (toggle) => analyzer.arrowLayer(toggle),
  checkpoint: () => workspace?.flush(),
  study: () => study,
  draft: () => draft,
  flip: () => flipped,
  flipBoard,
  setFlip: (v) => (flipped = v),
  edited: () => edited,
  dragging: () => !!drag,
  draftChanged: () => {
    edited = true;
    workspace?.trigger();
  },
  handout: (target) => workspace?.handout(target),
  swap(s, d, e) {
    study = s;
    draft = d;
    edited = e;
    selected = null;
    if (draft) setTool("move");
    render();
  },
  deselect() {
    stopDrag();
    selected = null;
    paint();
  },
  jump,
  render,
  save,
  load,
  branch(step) {
    const cs = study.at.parent?.children;
    if (cs?.length > 1)
      jump(cs[(cs.indexOf(study.at) + step + cs.length) % cs.length]);
  },
  free: () => {
    begin(readFen(current()));
    room.loadDraft(structuredClone(study.at.lesson || { shapes: [], ink: [] }));
  },
  returnStudy: async () => {
    await $("cancelEdit").onclick();
    return !draft;
  },
});
analyzer = analysis({
  changed: () => {
    reviewRevision++;
    workspace?.trigger();
  },
  study: () => study,
  draft: () => draft,
  flip: () => flipped,
  teaching: () => room.teaching,
  render,
  jump,
});
render();
workspace = books({
  bump: () => reviewRevision++,
  revision: () => reviewRevision,
  room,
  render,
  read: () => ({
    s: study,
    d: draft,
    l: room.draftData,
    e: edited,
    f: flipped,
  }),
  clean() {
    study.dirty = edited = false;
    render();
  },
  set(v) {
    study = v.s;
    draft = v.d;
    flipped = v.f;
    edited = v.e;
    selected = null;
    tool = "move";
    room.art.resetPaper();
    render();
    if (v.l) room.loadDraft(v.l);
  },
});
import { mountTactics } from "./tactics.mjs";
bindControls(document,true);applyLanguage();
import { lessonLink } from "./lesson-link.mjs";
import { restoreProfile } from "./care.mjs";
async function startWorkspace(){
if(await restoreProfile())return
const restored=await workspace.boot();
const linked=lessonLink(workspace.link,()=>analyzer.pauseForTactics(),()=>render());
mountTactics(()=>{analyzer.pauseForTactics();},()=>render(),current,linked);
document.addEventListener("pointerup", () => workspace.trigger());
document.addEventListener("keyup", () => workspace.trigger());
if(restored)await desk.care("loaded");
}
startWorkspace().catch(e=>alert(e.message));
