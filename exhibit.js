(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const exhibit = $("exhibit");
  const viewport = $("viewport");
  const ink = $("ink");
  const drawing = $("drawing");
  const scale = window.ExhibitScale;
  const px = n => n + "px";
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  let scene = "idle";
  let calibration = scale.read();
  let strokes = [];
  let pen = null;
  let penWidth = 0;
  let result = null;
  let rulerFrame = 0;

  function show(sceneName) {
    scene = sceneName;
    exhibit.dataset.scene = scene;
    $("poster").hidden = scene !== "idle";
    viewport.hidden = scene !== "draw";
    $("drawing-ui").hidden = scene !== "draw";
    $("wall").hidden = scene !== "wall";
    $("comparison").hidden = scene !== "result";
    $("calibration").hidden = scene !== "setup";
    exhibit.hidden = scene === "setup";
  }

  function updatePoster() {
    calibration = scale.read();
    const measured = calibration.calibrated;
    // Before setup this mark has no physical meaning. Keep its status attached.
    const width = measured ? scale.toPx(scale.referenceMm, calibration) : Math.min(300, innerWidth * .72);
    const vertical = measured && width > innerWidth - 12 && width + 64 < innerHeight * .85;
    $("poster").classList.toggle("vertical-reference", vertical);
    $("poster").style.setProperty("--reference-length", px(width));
    $("reference").style.width = px(width);
    const left = $("poster-title").parentElement.getBoundingClientRect().left;
    $("reference").style.marginLeft = px(Math.max(6, Math.min(left, innerWidth - width - 6)));
    $("calibration-note").hidden = measured;
  }

  function reset() {
    pen = null;
    strokes = [];
    result = null;
    cancelAnimationFrame(rulerFrame);
    rulerFrame = 0;
    $("ruler").replaceChildren();
    drawing.replaceChildren();
    drawing.removeAttribute("transform");
    ink.prepend(drawing);
    $("undo").disabled = true;
    $("finish").disabled = true;
    $("prompt").classList.remove("faded");
  }

  function idle(focus = false) {
    show("idle");
    reset();
    updatePoster();
    if (focus) $("poster-title").focus({ preventScroll: true });
  }

  function route() {
    const resume = location.hash === "#calibrate/start";
    if (resume || location.hash === "#calibrate") {
      reset();
      show("setup");
      window.ExhibitSetup.open(resume ? () => {
        history.replaceState(history.state, "", "#");
        startDrawing();
      } : null);
    } else {
      idle();
    }
  }

  // A touch controller can send a complete pointer tap without synthesizing a
  // click after drawing. Prefer the native click, then recover a stationary tap.
  function onAction(button, activate) {
    let touch = null;
    let fallback = 0;
    button.addEventListener("click", () => {
      clearTimeout(fallback);
      if (!button.disabled && button.getClientRects().length) activate();
    });
    button.addEventListener("pointerdown", event => {
      if (event.pointerType === "touch" && event.isPrimary && !button.disabled) {
        touch = { id: event.pointerId, x: event.clientX, y: event.clientY };
      }
    });
    button.addEventListener("pointercancel", () => { touch = null; });
    button.addEventListener("pointerup", event => {
      const tap = touch;
      touch = null;
      if (!tap || tap.id !== event.pointerId || Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 10) return;
      const target = document.elementFromPoint(event.clientX, event.clientY);
      if (!button.contains(target)) return;
      clearTimeout(fallback);
      fallback = setTimeout(() => {
        if (!button.disabled && button.getClientRects().length) activate();
      }, 100);
    });
  }

  function startDrawing() {
    calibration = scale.read();
    if (!calibration.calibrated) {
      location.hash = "calibrate/start";
      return;
    }
    reset();
    show("draw");
    penWidth = Math.max(1.8, scale.toPx(.68, calibration));
    drawing.setAttribute("stroke-width", penWidth);
    $("prompt").focus({ preventScroll: true });
  }
  onAction($("start"), startDrawing);

  function point(event) {
    const rect = ink.getBoundingClientRect();
    const radius = penWidth / 2;
    return {
      x: clamp(event.clientX - rect.left, radius, rect.width - radius),
      y: clamp(event.clientY - rect.top, radius, rect.height - radius)
    };
  }

  const coords = p => p.x.toFixed(2) + " " + p.y.toFixed(2);

  ink.addEventListener("pointerdown", event => {
    if (scene !== "draw" || pen || event.button !== 0 || !event.isPrimary) return;
    event.preventDefault();
    const first = point(event);
    const path = document.createElementNS(ink.namespaceURI, "path");
    pen = { id: event.pointerId, points: [first], path, d: "M" + coords(first), started: false };
    ink.setPointerCapture(event.pointerId);
    $("prompt").classList.add("faded");
  });

  function extend(event) {
    const p = point(event);
    const last = pen.points[pen.points.length - 1];
    if (Math.hypot(p.x - last.x, p.y - last.y) < .28) return;
    pen.points.push(p);
    // Finish the previous curve at its midpoint to keep the trace continuous.
    const mid = { x: (p.x + last.x) / 2, y: (p.y + last.y) / 2 };
    // Preserve corners when a fast gesture leaves far-apart samples.
    const prev = pen.points.at(-3);
    const sparse = prev && Math.hypot(prev.x - last.x, prev.y - last.y) > Math.max(22, calibration.pxPerMm * 5);
    pen.d += sparse ? " L" + coords(last) + " L" + coords(mid) : " Q" + coords(last) + " " + coords(mid);
    if (!pen.started) {
      const first = pen.points[0];
      if (Math.hypot(p.x - first.x, p.y - first.y) < Math.max(2, scale.toPx(.8, calibration))) return;
      pen.started = true;
      drawing.append(pen.path);
    }
    pen.path.setAttribute("d", pen.d + " L" + coords(p));
  }

  ink.addEventListener("pointermove", event => {
    if (!pen || pen.id !== event.pointerId) return;
    const samples = event.getCoalescedEvents?.() || [];
    samples.forEach(extend);
    extend(event);
    if (pen.started && !rulerFrame) rulerFrame = requestAnimationFrame(updateRuler);
  });

  function endStroke(event) {
    if (!pen || event.pointerId !== pen.id) return;
    if (event.type === "pointerup") extend(event);
    if (pen.started) {
      if (event.type === "pointerup") strokes.push(pen.points);
      else pen.path.remove();
    }
    pen = null;
    updateDrawing();
  }
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => ink.addEventListener(type, endStroke));

  function input() {
    const box = drawing.getBBox();
    const boundsPx = { x: box.x - penWidth / 2, y: box.y - penWidth / 2, width: box.width + penWidth, height: box.height + penWidth };
    return {
      calibrated: true, pxPerMm: calibration.pxPerMm, strokeWidthPx: penWidth, boundsPx,
      widthMm: scale.toMm(boundsPx.width, calibration), heightMm: scale.toMm(boundsPx.height, calibration),
      strokes: pen?.started ? [...strokes, pen.points] : strokes
    };
  }

  function updateRuler() {
    cancelAnimationFrame(rulerFrame);
    rulerFrame = 0;
    if (scene !== "draw") return;
    if (!strokes.length && !pen?.started) return $("ruler").replaceChildren();
    const draft = input();
    window.ExhibitRuler.draw(draft, window.ExhibitCatalog.measure(draft));
  }

  function updateDrawing() {
    $("undo").disabled = $("finish").disabled = !strokes.length;
    $("prompt").classList.toggle("faded", !!strokes.length);
    updateRuler();
  }

  onAction($("undo"), () => {
    if (pen || !strokes.length) return;
    strokes.pop();
    drawing.lastElementChild.remove();
    updateDrawing();
  });

  onAction($("finish"), () => {
    if (scene !== "draw" || pen || !strokes.length) return;
    const current = scale.read();
    if (!current.calibrated || current.pxPerMm !== calibration.pxPerMm) return idle();
    const draft = input();
    show("result");
    result = window.ExhibitComparison.open(draft);
    $("object-name").focus({ preventScroll: true });
  });
  onAction($("align"), () => result.toggle());
  onAction($("to-wall"), () => {
    show("wall");
    window.ExhibitWall.open({
      result, onAction,
      back() {
        show("result");
        result.layout();
        $("to-wall").focus({ preventScroll: true });
      },
      next: () => idle(true)
    });
  });
  onAction($("next"), () => idle(true));
  function refresh() {
    if (scene === "setup") return;
    const current = scale.read();
    if (scene !== "idle" && (!current.calibrated || current.pxPerMm !== calibration.pxPerMm)) return idle();
    if (scene === "idle") updatePoster();
    if (scene === "draw") updateRuler();
    if (scene === "result") result?.layout();
    if (scene === "wall") window.ExhibitWall.resize();
  }
  window.addEventListener("hashchange", route);
  ["resize", "focus", "pageshow", "storage"].forEach(type => window.addEventListener(type, refresh));
  window.visualViewport?.addEventListener("resize", refresh);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  // Moving an idle kiosk window to another display need not resize its viewport.
  window.setInterval(() => {
    if (document.hidden || scene === "setup") return;
    const state = scale.read();
    if (state.reason !== calibration.reason || state.pxPerMm !== calibration.pxPerMm) refresh();
  }, 750);
  document.fonts?.ready.then(refresh);
  route();
})();
