import { symbols } from "./symbols.mjs";
import { $, dialog, toast, btn, el } from "./ui.mjs";
import { readFen, validate, makeSquare } from "./game.mjs";
import { parsePiece } from "chessops/fen";
import { piece } from "./pieces.mjs";
import { locate } from "./locate.mjs";
import {
  recognize,
  arrangement,
  loadTemplates,
  calibrate,
} from "./recognize.mjs";

const markup = `<div id="scanner">
<div class="row" id="scanTools">
 <button id="scanChoose">选图片</button><input type="file" hidden id="scanFile" accept="image/png,image/jpeg,image/bmp,image/webp,.bmp">
 <button id="scanPaste">粘贴图片</button><button id="scanScreen" title="暂时隐藏本窗口，截取所在屏幕，再手动框选">区域截图</button>
 <small id="scanState" role="status">本地处理 · 不上传图片</small>
</div>
<div id="scanEmpty">拖入棋盘截图，或按 Ctrl+V 粘贴<br><small>PNG / JPEG / BMP / WebP　·　正视二维棋盘</small></div>
<div id="scanWork" hidden>
<div id="scanCompare">
<section><div class="row"><strong id="scanOriginal">原图</strong><button id="scanCrop">重新框选</button><button id="scanAuto">自动定位</button></div>
 <div id="scanSource"><canvas id="scanCanvas"></canvas></div>
</section>
<section><div class="row"><strong>识别结果</strong><span id="scanCount"></span><button id="scanUndo">撤销</button></div><div id="scanGrid"></div></section>
<section id="scanOptions">
 <strong>核对棋子</strong><small id="scanHint">选棋子再点格子放置，右键擦除。橙框请重点核对。</small>
 <div id="scanPieces"></div>
 <div class="row"><button id="scanErase">擦除</button><button id="scanVerify">确认单格</button></div>
 <div class="row"><select id="scanFlip" aria-label="图片方向"><option value="w">白方在下</option><option value="b">黑方在下</option></select>
 <select id="scanTurn" aria-label="行棋方"><option value="w">白方走</option><option value="b">黑方走</option></select></div>
 <div id="scanRights">易位权 <label><input type="checkbox" value="K">K</label><label><input type="checkbox" value="Q">Q</label><label><input type="checkbox" value="k">k</label><label><input type="checkbox" value="q">q</label></div>
 <div class="row"><label>过路格<select id="scanEp"><option>-</option></select></label><label>半回合<input type="number" min="0" max="9999" id="scanHalf" value="0"></label><label>回合<input type="number" min="1" max="9999" id="scanFull" value="1"></label></div>
 <details><summary>适配其他棋子样式</summary><small>先导入同一主题的标准开局截图，核对框选和方向后采样，再导入目标图。仅本次运行保留格子特征。</small><div class="row"><button id="scanLearn">采样初始局面</button><button id="scanForget">清除采样</button></div></details>
</section></div>
<div id="scanStatus"></div><div id="scanFen"></div>
<label id="scanConsent"><input type="checkbox" id="scanChecked">我已核对棋子、方向、行棋方和局面信息</label>
</div></div>`;
const supported = (f) =>
  f &&
  (/^image\/(png|jpe?g|bmp|x-ms-bmp|webp)$/i.test(f.type) ||
    /\.(png|jpe?g|bmp|webp)$/i.test(f.name || ""));
export function scanner(api) {
  let receive,
    samples = [],
    templates;
  const allowed = () => !api.blocked() && (!$("modal").open || !!receive);
  function input(blob) {
    if (!allowed()) return;
    if (receive) receive(blob);
    else open(blob);
  }
  $("scan").onclick = () => input();
  window.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) e.preventDefault();
  });
  window.addEventListener("drop", (e) => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (supported(file)) input(file);
    else toast("请拖入 PNG、JPEG、BMP 或 WebP 图片");
  });
  async function open(first) {
    let image,
      box,
      cells = [],
      history = [],
      tool = null,
      source,
      ctx,
      grid,
      apply,
      cropping = false,
      seq = 0,
      drag,
      prepared,
      active = true;
    const flip = () => $("scanFlip").value === "b";
    function message(text) {
      $("scanState").textContent = text;
    }
    function drawSource(frame) {
      const cv = $("scanCanvas");
      $("scanWork").classList.toggle("isCropping", cropping);
      const { x, y, size } = frame || box;
      cv.width = cropping ? image.width : Math.round(size);
      cv.height = cropping ? image.height : Math.round(size);
      const c = cv.getContext("2d");
      if (!cropping)
        c.drawImage(source, x, y, size, size, 0, 0, cv.width, cv.height);
      else {
        c.drawImage(source, 0, 0);
        c.fillStyle = "#0008";
        c.fillRect(0, 0, cv.width, cv.height);
        if (size > 0) {
          c.drawImage(source, x, y, size, size, x, y, size, size);
          c.strokeStyle = "#75ffc4";
          c.lineWidth = Math.max(2, cv.width / 430);
          c.strokeRect(x, y, size, size);
        }
      }
      $("scanOriginal").textContent = cropping ? "拖框选棋盘" : "原图对照";
      $("scanCrop").textContent = cropping ? "取消框选" : "重新框选";
    }
    function setCrop(on) {
      cropping = on;
      drag = null;
      drawSource();
      update();
      if (on)
        message(
          "从棋盘一角拖向对角，只框 64 格，不含边框。重新识别会重置修正。",
        );
      else message("请对照原图逐格核实，确认后才会导入");
    }
    function analyze(rect) {
      drag = null;
      box = rect;
      history = [];
      cropping = false;
      const models = [...(templates || []), ...samples];
      cells = models.length
        ? recognize(image, box, models)
        : Array.from({ length: 64 }, () => ({ code: "", uncertain: true }));
      drawSource();
      paint();
      message(
        !models.length
          ? "未找到识别资源，请放回 model 文件夹或手动摆放"
          : rect.uncertain
            ? "定位不确定，请核对原图或重新框选"
            : samples.length
              ? "已使用本次采样，请逐格核对"
              : "请核对橙框和其他格子，可用原图重新框选",
      );
    }
    function update() {
      $("scanChecked").checked = false;
      apply.disabled = true;
      prepared = null;
      if (!cells.length) return;
      try {
        const rights =
          [...$("scanRights").querySelectorAll("input:checked")]
            .map((i) => i.value)
            .join("") || "-";
        const counters = ["scanHalf", "scanFull"].map((id) => {
          const val = $(id).valueAsNumber;
          if (!Number.isInteger(val) || val < +$(id).min || val > 9999)
            throw Error("请检查半回合与回合数");
          return val;
        });
        const fen = [
          arrangement(cells, flip()),
          $("scanTurn").value,
          rights,
          $("scanEp").value,
          ...counters,
        ].join(" ");
        $("scanFen").textContent = fen;
        const { pos, reason } = validate(readFen(fen));
        $("scanStatus").textContent = pos
          ? "标准局面 · 将在新标签开始走棋"
          : "自由教学 · 非标准局面 · " + reason + "，导入摆棋模式后引擎禁用";
        $("scanStatus").classList.toggle("warning", !pos);
        if (!cropping) prepared = [fen, pos, flip()];
      } catch (e) {
        $("scanStatus").textContent = e.message;
        $("scanFen").textContent = "";
      }
      $("scanChecked").disabled = !prepared;
    }
    function edit(i, code) {
      if (cropping) return;
      history.push([i, cells[i]]);
      cells[i] = {
        code: code ?? cells[i].code,
        uncertain: false,
        checked: true,
      };
      paint();
    }
    function paint() {
      grid.replaceChildren();
      cells.forEach((cell, i) => {
        const b = btn(
          "",
          () => edit(i, tool),
          (((i % 8) + (i >> 3)) % 2 ? "dark " : "") +
            (cell.uncertain ? "unsure" : cell.checked ? "verified" : ""),
        );
        const coord = makeSquare((flip() ? 63 - i : i) ^ 56);
        b.title =
          coord +
          " " +
          (cell.code || "空格") +
          (cell.uncertain ? " · 需核对" : "");
        b.dataset.square = coord;
        b.dataset.code = cell.code;
        b.oncontextmenu = (e) => {
          e.preventDefault();
          edit(i, "");
        };
        if (cell.code) b.innerHTML = piece(parsePiece(cell.code));
        if (!(i % 8)) b.append(el("small", "rank", coord[1]));
        if (i >= 56) b.append(el("small", "file", coord[0]));
        grid.append(b);
      });
      $("scanCount").textContent =
        "橙框 " + cells.filter((c) => c.uncertain).length;
      $("scanUndo").disabled = !history.length;
      update();
    }
    function choose(code, button) {
      tool = code;
      for (const b of $("scanOptions").querySelectorAll("button"))
        b.classList.toggle("chosen", b === button);
    }
    async function read(input) {
      drag = null;
      prepared = null;
      const id = ++seq;
      try {
        message("正在读取图片…");
        apply.disabled = true;
        $("scanWork").hidden = true;
        $("scanEmpty").hidden = false;
        const screen = input === "screen";
        const blob =
          typeof input === "string"
            ? new Blob([await desk.scanSource(input)], { type: "image/png" })
            : input;
        if (!supported(blob) || blob.size > 32 * 1024 * 1024)
          throw Error("请选择 32 MB 内的 PNG、JPEG、BMP 或 WebP");
        const bitmap = await createImageBitmap(blob);
        if (!active || seq !== id) {
          bitmap.close();
          return;
        }
        const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
        source = el("canvas");
        source.width = Math.round(bitmap.width * scale);
        source.height = Math.round(bitmap.height * scale);
        ctx = source.getContext("2d", { willReadFrequently: true });
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, source.width, source.height);
        ctx.drawImage(bitmap, 0, 0, source.width, source.height);
        bitmap.close();
        image = ctx.getImageData(0, 0, source.width, source.height);
        if (!templates)
          try {
            templates = [
              ...loadTemplates(await desk.scanModel()),
              ...symbols(),
            ];
          } catch {}
        if (!active || seq !== id) return;
        $("scanWork").hidden = false;
        $("scanEmpty").hidden = true;
        $("scanTurn").value = "w";
        $("scanEp").value = "-";
        $("scanFull").value = 1;
        $("scanHalf").value = 0;
        for (const b of $("scanRights").querySelectorAll("input"))
          b.checked = false;
        choose(null, $("scanVerify"));
        const located = locate(image);
        analyze(located);
        if (screen || located.uncertain) setCrop(true);
      } catch (e) {
        if (active && seq === id) {
          $("scanWork").hidden = true;
          $("scanEmpty").hidden = false;
          message(
            e.name === "InvalidStateError"
              ? "无法解码图片，请更换格式"
              : e.message,
          );
        }
      }
    }
    const ok = await dialog(
      "截图识别 · 离线核对",
      markup,
      [["取消"], ["确认导入新标签", true, "primary"]],
      () => {
        apply = $("actions").lastElementChild;
        apply.disabled = true;
        apply.id = "scanApply";
        grid = $("scanGrid");
        $("scanChoose").onclick = () => $("scanFile").click();
        $("scanFile").onchange = (e) => {
          const f = e.target.files[0];
          if (f) read(f);
          e.target.value = "";
        };
        $("scanPaste").onclick = () => read("clipboard");
        $("scanScreen").onclick = () => read("screen");
        $("scanCrop").onclick = () => setCrop(!cropping);
        $("scanAuto").onclick = () => analyze(locate(image));
        $("scanUndo").onclick = () => {
          if (history.length) {
            const [i, c] = history.pop();
            cells[i] = c;
            paint();
          }
        };
        $("scanForget").disabled = !samples.length;
        $("scanLearn").onclick = () => {
          if (cropping) return message("请先完成框选");
          try {
            samples = calibrate(image, box, flip());
            $("scanForget").disabled = false;
            analyze(box);
            message("已采样。请选取同主题的目标图片。");
          } catch (e) {
            message(e.message);
          }
        };
        $("scanForget").onclick = () => {
          samples = [];
          $("scanForget").disabled = true;
          message("已清除采样，下一次识别恢复内置模板");
        };
        for (const file of "abcdefgh")
          for (const rank of "36") $("scanEp").add(new Option(file + rank));
        for (const code of "KQRBNPkqrbnp") {
          const b = btn("", () => choose(code, b));
          b.dataset.code = code;
          b.innerHTML = piece(parsePiece(code));
          b.title =
            (code === code.toUpperCase() ? "白" : "黑") +
            "王后车象马兵"["KQRBNP".indexOf(code.toUpperCase())];
          $("scanPieces").append(b);
        }
        $("scanVerify").onclick = () => choose(null, $("scanVerify"));
        $("scanErase").onclick = () => choose("", $("scanErase"));
        $("scanOptions").oninput = (e) =>
          e.target.id === "scanFlip" ? paint() : update();
        $("scanChecked").onchange = () =>
          (apply.disabled = !prepared || !$("scanChecked").checked);
        const cv = $("scanCanvas");
        const point = (e) => {
          const r = cv.getBoundingClientRect();
          return [
            ((e.clientX - r.left) * cv.width) / r.width,
            ((e.clientY - r.top) * cv.height) / r.height,
          ];
        };
        function rect(e) {
          const [x, y] = drag,
            [u, v] = point(e),
            sx = u >= x ? 1 : -1,
            sy = v >= y ? 1 : -1;
          const size = Math.min(
            Math.max(Math.abs(u - x), Math.abs(v - y)),
            sx > 0 ? image.width - x : x,
            sy > 0 ? image.height - y : y,
          );
          return {
            x: Math.max(0, sx > 0 ? x : x - size),
            y: Math.max(0, sy > 0 ? y : y - size),
            size,
          };
        }
        cv.onpointerdown = (e) => {
          if (cropping && e.button === 0) {
            cv.setPointerCapture(e.pointerId);
            drag = point(e);
          }
        };
        cv.onpointermove = (e) => {
          if (drag) drawSource(rect(e));
        };
        cv.onpointercancel = () => {
          drag = null;
          drawSource();
        };
        cv.onpointerup = (e) => {
          if (!drag) return;
          const area = rect(e);
          drag = null;
          if (area.size < 64) {
            drawSource();
            return message("请框选至少 64 像素宽的棋盘");
          }
          analyze(area);
        };
        receive = read;
        if (first) read(first);
      },
    );
    active = false;
    receive = null;
    if (ok && prepared && $("scanChecked").checked && !api.blocked()) {
      try {
        api.apply(...prepared);
        toast(prepared[1] ? "已导入截图局面" : "已导入自由教学局面");
      } catch (e) {
        toast(e.message);
      }
    }
    if ($("scanner")) {
      $("content").replaceChildren();
      $("actions").replaceChildren();
    }
  }
  return {
    paste(e) {
      if (
        !allowed() ||
        e.target.closest?.("input:not([readonly]),textarea,[contenteditable]")
      )
        return false;
      const f = [...e.clipboardData.files].find(supported);
      if (!f) return false;
      e.preventDefault();
      input(f);
      return true;
    },
  };
}
