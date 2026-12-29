// Keep tap, click and drag separate; pointer capture starts only after intent.
export function boardDrag(dialog, canPick, highlight, drop, selector = "#solveBoard [data-index]") {
  let drag,
    ignore = false;
  function stop() {
    if (!drag) return;
    drag.ghost?.remove();
    drag.icon.style.opacity = "";
    highlight();
    drag = null;
  }
  dialog.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    ignore = false;
    const square = e.target.closest(selector),
      icon = square?.querySelector("svg");
    if (!icon || !canPick(+square.dataset.index)) return;
    highlight(+square.dataset.index);
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      from: +square.dataset.index,
      icon,
      square,
    };
  });
  dialog.addEventListener("pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
      dialog.setPointerCapture(e.pointerId);
      const r = drag.square.getBoundingClientRect();
      drag.ghost = drag.icon.cloneNode(true);
      drag.ghost.style.cssText =
        "position:fixed;pointer-events:none;z-index:5000;transform:translate(-50%,-50%);width:" +
        r.width +
        "px;height:" +
        r.height +
        "px";
      dialog.append(drag.ghost);
      drag.icon.style.opacity = ".18";
    }
    drag.ghost.style.left = e.clientX + "px";
    drag.ghost.style.top = e.clientY + "px";
  });
  dialog.addEventListener("pointerup", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const { from, ghost } = drag;
    stop();
    if (!ghost) return;
    ignore = true;
    const sq = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest(selector);
    drop(from, sq && dialog.contains(sq) ? sq : null);
  });
  dialog.addEventListener(
    "click",
    (e) => {
      if (ignore && e.detail) {
        e.stopImmediatePropagation();
        ignore = false;
      }
    },
    true,
  );
  for (const k of ["close", "pointercancel", "lostpointercapture"])
    dialog.addEventListener(k, stop);
}
export function basketDrag(root, enabled, move) {
  let g,
    ignore = false;
  function clear() {
    if (!g) return;
    clearTimeout(g.timer);
    cancelAnimationFrame(g.frame);
    g.card.classList.remove("moving");
    g.marker?.remove();
    g.ghost?.remove();
    g = null;
  }
  function point() {
    const { x, y, box } = g;
    const rect = box.getBoundingClientRect();
    const dy = y < rect.top + 32 ? -9 : y > rect.bottom - 32 ? 9 : 0;
    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom)
      box.scrollTop += dy;
    const to = document.elementFromPoint(x, y)?.closest(".puzzle");
    g.to = null;
    g.marker.hidden = true;
    if (to && box.contains(to)) {
      const r = to.getBoundingClientRect(),
        list = root.matches(".list,.large");
      g.after = list ? y > r.top + r.height / 2 : x > r.left + r.width / 2;
      g.to = +to.dataset.pid;
      g.marker.hidden = false;
      Object.assign(g.marker.style, {
        left: (list || !g.after ? r.left : r.right - 3) + "px",
        top: (!list || !g.after ? r.top : r.bottom - 3) + "px",
        width: (list ? r.width : 4) + "px",
        height: (list ? 4 : r.height) + "px",
      });
    }
  }
  function tick() {
    if (!g?.ghost) return;
    point();
    g.frame = requestAnimationFrame(tick);
  }
  root.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    clear();
    ignore = false;
    const card = e.target.closest(".puzzle");
    if (!card || !enabled()) return;
    g = {
      card,
      box: card.closest("#puzzles"),
      x: e.clientX,
      y: e.clientY,
      id: e.pointerId,
    };
    g.timer = setTimeout(() => {
      if (!card.isConnected || !enabled()) return clear();
      root.setPointerCapture(g.id);
      ignore = true;
      g.ghost = document.createElement("div");
      g.marker = document.createElement("div");
      g.ghost.textContent = "↕  #" + card.dataset.pid;
      g.ghost.className = "drag090";
      g.marker.className = "insert090";
      document.body.append(g.ghost, g.marker);
      card.classList.add("moving");
      follow();
      tick();
    }, 380);
  });
  function follow() {
    g.ghost.style.left = g.x + 12 + "px";
    g.ghost.style.top = g.y + 10 + "px";
  }
  root.addEventListener("pointermove", (e) => {
    if (!g || g.id !== e.pointerId) return;
    if (!g.ghost) {
      if (Math.hypot(g.x - e.clientX, g.y - e.clientY) > 7) clear();
      return;
    }
    g.x = e.clientX;
    g.y = e.clientY;
    follow();
  });
  root.addEventListener("pointerup", (e) => {
    if (!g || g.id !== e.pointerId) return;
    if (!g.ghost) return clear();
    g.x = e.clientX;
    g.y = e.clientY;
    point();
    const { card, to, after } = g;
    clear();
    if (to && to !== +card.dataset.pid) move(+card.dataset.pid, to, after);
  });
  root.addEventListener(
    "click",
    (e) => {
      if (ignore && e.detail) {
        e.stopImmediatePropagation();
        ignore = false;
      }
    },
    true,
  );
  root.addEventListener("pointercancel", clear);
  root.addEventListener("lostpointercapture", clear);
  window.addEventListener("blur", clear);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") clear();
  });
}
