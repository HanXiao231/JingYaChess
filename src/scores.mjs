import {tr,isEnglish} from "./language.mjs";
import { $, el, btn, ask, dialog } from "./ui.mjs";
const glyphs = ["", "!", "?", "!!", "??", "!?", "?!"];
const emptyArt =
  '<svg viewBox="0 0 132 98" fill="none" stroke-linejoin="round" stroke-linecap="round"><g stroke="#44534f" stroke-width="1.6"><path d="M12 70H33M99 70H120M66 63V45M36 57V37Q36 29 44 29H88Q96 29 96 37V57"/><path d="M66 29V17"/><circle cx="66" cy="13" r="4" fill="#43594e"/><rect x="22" y="56" width="28" height="28" rx="8" fill="#2b3534"/><rect x="82" y="56" width="28" height="28" rx="8" fill="#2b3534"/></g><path d="M31 75L34 70A4 4 0 1 1 38 70L41 75ZM91 75L94 70A4 4 0 1 1 98 70L101 75Z" stroke="#7b9389" stroke-width="1.8"/><rect x="45" y="20" width="42" height="42" rx="11" fill="#253c34" stroke="#63947d" stroke-width="1.6"/><path d="M56 51Q57 46 64 42L61 41L57 43L55 39L61 33L61 29L66 31L71 29V33Q76 36 76 51ZM56 55H76M62 36H63" stroke="#91deb4" stroke-width="2.2"/></svg>';
export function drawScores(s, jump, demo, redraw) {
  const n = s.at,
    area = $("moves");
  $("name").textContent = (s.name==="未命名棋局"&&s.headers.get("Event")!=="未命名棋局"?tr(s.name):s.name) + (s.dirty ? " *" : "");
  $("name").title = s.name;
  $("back").disabled = $("first").disabled = !n.parent;
  $("next").disabled = $("end").disabled = !n.children.length;
  const comments = n.data.comments || (!n.parent ? s.comments : null);
  $("comment").hidden = !comments?.length;
  $("comment").textContent = comments?.join(" ") || "";
  area.replaceChildren();
  const format = localStorage.getItem("notation") || "SAN",
    view = localStorage.getItem("scoreView") || "双列";
  let controls = $("scoreDisplay");
  if (!controls) {
    controls = el("div");
    controls.id = "scoreDisplay";
    $("count").before(controls);
    for (const [k, opts] of [
      ["scoreView", ["双列", "树形", "连续"]],
      ["notation", ["SAN", "图形", "中文"]],
    ]) {
      const field = el("select");
      for (const v of opts) field.add(new Option(tr(v), v));
      field.value = localStorage.getItem(k) || opts[0];
      field.onchange = () => {
        localStorage.setItem(k, field.value);
        field.blur();
        redraw();
      };
      controls.append(field);
    }
  }
  for (const opt of controls.querySelectorAll("option"))opt.textContent=tr(opt.value);
  area.dataset.view = view;
  document.querySelector(".cols").hidden = view !== "双列";
  let active,
    count = 0;
  if (!s.root.children.length) {
    const empty = el("div", "empty");
    empty.innerHTML = emptyArt;
    empty.append(
      el("strong", "", tr("在棋盘上走出第一步")),
      btn(tr("载入示例棋谱  ›"), demo),
    );
    area.append(empty);
  }
  function move(c, inline = false) {
    const san =
      c.data.san + (c.data.nags || []).map((i) => glyphs[i] || "").join("");
    const notation =
      format === "SAN"
        ? san
        : san.replace(
            /[KQRBN]/g,
            (key) =>
              (format === "中文"
                ? "王后车象马"
                : c.parent.pos.turn === "white"
                  ? "♔♕♖♗♘"
                  : "♚♛♜♝♞")["KQRBN".indexOf(key)],
          );
    const b = btn(notation, () => jump(c), c === n ? "on" : "");
    if (inline)
      b.prepend(
        el(
          "small",
          "",
          c.parent.pos.fullmoves +
            (c.parent.pos.turn === "white" ? "." : "..."),
        ),
      );
    if (c.lesson?.bookmark) b.classList.add("bookmarked");
    b.title = (c.data.comments || []).join(" ") || "右键管理此步";
    b.oncontextmenu = async (e) => {
      e.preventDefault();
      if (document.body.classList.contains("teaching")) return;
      const isSide = c.parent.children[0] !== c;
      const a = await dialog(
        "管理棋步 · " + san,
        "删除将同时移除此步之后的所有路线。",
        [
          ["取消"],
          ...(isSide ? [["提升为主线", "up"]] : []),
          ["删除此步", "del"],
        ],
      );
      if (a === "up") {
        s.promote(c);
        s.go(c);
        redraw();
      }
      if (
        a === "del" &&
        (await ask("删除路线", "确认移除此步及其后续走法？", "删除"))
      ) {
        s.remove(c);
        redraw();
      }
    };
    if (c === n) active = b;
    count++;
    return b;
  }
  function branches(node, container, level) {
    for (const alt of node.children.slice(1)) {
      const sub = el("div", "branch");
      if (level > 3) sub.style.marginLeft = "0px";
      const box = el("details", "variation");
      box.open = true;
      const head = el("summary", "", "变例 · " + alt.data.san);
      box.append(head, sub);
      container.append(box);
      if (view === "连续") {
        head.hidden = true;
      } else if (alt.collapsed !== false) {
        box.open = false;
      }
      box.ontoggle = () => {
        alt.collapsed = !box.open;
      };
      sub.append(move(alt, true));
      for (let a = alt; a.children.length; a = a.children[0]) {
        sub.append(move(a.children[0], true));
        if (a.children.length > 1) branches(a, sub, level + 1);
      }
    }
  }
  let line;
  for (let a = s.root; a.children.length; a = a.children[0]) {
    if (view !== "双列") {
      area.append(move(a.children[0], true));
      branches(a, area, 1);
      continue;
    }
    const white = a.pos.turn === "white";
    if (white || !line) {
      line = el("div", "line");
      line.append(el("span", "", a.pos.fullmoves + "."));
      if (!white) line.append(el("span", "", "…"));
      area.append(line);
    }
    line.append(move(a.children[0]));
    if (a.children.length > 1) {
      branches(a, area, 1);
      line = null;
    }
  }
  $("count").textContent = count + (isEnglish()?" moves":" 步");
  if (active) {
    for (
      let el = active.parentElement;
      el && el !== area;
      el = el.parentElement
    )
      if (el.tagName === "DETAILS") el.open = true;
    active.scrollIntoView({ block: "nearest" });
  } else area.scrollTop = 0;
}
