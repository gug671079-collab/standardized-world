/* One SVG unit remains one CSS pixel. Only rigid motions are applied to ink. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const stage = $("stage"), svg = $("actual");
  const art = $("original"), standard = $("standard"), photo = $("reference-photo");
  const cm = mm => (mm / 10).toFixed(1);
  const translate = (x, y) => "translate(" + x + " " + y + ")";

  function mark(parent, type, attrs) {
    const node = document.createElementNS(svg.namespaceURI, type);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    parent.append(node);
  }

  function heading(match, m) {
    const item = match?.item, a4 = item?.model === "A4";
    const line = m.shape === "line", circle = m.shape === "circle";
    const edge = item?.view === "短边长度" ? "短边" : "长边";
    const name = item?.name || "暂无相近尺寸";
    let description = match ? window.ExhibitCatalog.describe(match) :
      "就用你画的尺寸，试试在一张 A4 纸上能排几个。";
    if (a4 && line) {
      const delta = Math.round(m.lengthMm - match.geometry.widthMm);
      description = delta === 0 ? "你画的线，和纸的" + edge + "几乎一样长。" :
        "你画的线，比纸的" + edge + (delta < 0 ? "短" : "长") + "约 " + Math.abs(delta) + " 毫米。";
    }
    $("object-name").textContent = name;
    $("object-name").classList.toggle("long-name", name.length > 14);
    $("object-description").textContent = description;
    const measured = line ? cm(m.lengthMm) : circle ? "直径约 " + cm(m.diameterMm) :
      cm(m.sideXmm ?? m.widthMm) + " × " + cm(m.sideYmm ?? m.heightMm);
    $("mine").textContent = (line ? "你的线 " : "你的画 ") + measured + " cm";
    $("theirs").hidden = $("align").hidden = !match;
    if (match) $("theirs").textContent = a4 && line ? edge + " " + cm(match.geometry.widthMm) + " cm" :
      "物件 " + match.sizeLabel;
    $("photo-reference").hidden = !a4 && !item?.image_file;
    $("a4-preview").toggleAttribute("hidden", !a4);
    photo.hidden = a4 || !item?.image_file;
    if (a4) $("paper-edge").setAttribute("d", !line ? "M10 10H307V220H10Z" :
      edge === "短边" ? "M10 10V220" : "M10 10H307");
    if (!photo.hidden) {
      photo.alt = item.name + "参考图";
      photo.src = item.image_file;
    }
  }
  photo.addEventListener("error", () => { if (!photo.hidden) $("photo-reference").hidden = true; });

  // Both marks share a local origin: first point of a line or centre of a shape.
  function orient(d, m) {
    const b = d.boundsPx, pts = d.strokes[0], line = m.shape === "line";
    const origin = line ? pts[0] : m.centerPx ?? { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    const last = pts.at(-1);
    const angle = line ? Math.atan2(last.y - origin.y, last.x - origin.x) : m.angleRad || 0;
    const drawing = $("drawing");
    art.replaceChildren(drawing);
    drawing.setAttribute("transform", "rotate(" + (-angle * 180 / Math.PI) + ") " + translate(-origin.x, -origin.y));
    const c = Math.cos(angle), s = Math.sin(angle);
    let left = 0, right = 0, top = 0, bottom = 0;
    for (const path of d.strokes) for (const p of path) {
      const dx = p.x - origin.x, dy = p.y - origin.y;
      const x = dx * c + dy * s, y = dy * c - dx * s;
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    if (line) {
      const end = m.lengthMm * d.pxPerMm;
      mark(art, "path", { d: "M0 -10V10 M" + end + " -10V10", stroke: "var(--ink)", "stroke-width": 2 });
    }
    return { left, right, top, bottom };
  }

  function reference(g, unit, paperDepth) {
    standard.replaceChildren();
    if (!g) return;
    const w = g.widthMm * unit, h = g.heightMm * unit;
    if (g.shape === "line") {
      if (paperDepth) mark(standard, "rect", { width: w, height: paperDepth, class: "sheet" });
      mark(standard, "line", { x2: w });
      let ticks = "M0 -13V13 M" + w + " -13V13";
      if (g.minMm) ticks += " M" + g.minMm * unit + " -13V13";
      const step = unit < 1 ? 50 : 10;
      for (let n = step; n < g.widthMm; n += step) ticks += " M" + n * unit + " 0v" + (n % 50 ? 6 : 11);
      mark(standard, "path", { d: ticks, "stroke-width": 1.5 });
    } else if (g.shape === "rectangle") {
      mark(standard, "rect", { x: -w / 2, y: -h / 2, width: w, height: h });
    } else {
      mark(standard, "circle", { r: w / 2 });
      if (g.minMm) mark(standard, "circle", { r: g.minMm * unit / 2, fill: "none" });
    }
  }

  function open(d) {
    const match = window.ExhibitCatalog.match(d);
    const m = match?.measurement ?? window.ExhibitCatalog.measure(d);
    const g = match?.geometry, unit = d.pxPerMm, line = m.shape === "line";
    heading(match, m);
    const piece = window.ExhibitPacking.unit(match, m);
    $("to-wall").hidden = !piece;
    if (!piece) $("object-description").textContent = "起点和终点太近了。下一轮试试画长一点。";
    const b = orient(d, m);
    const w = g ? g.widthMm * unit : 0, h = g ? g.heightMm * unit : 0;
    let split = null;
    function layout(animate = false) {
      const length = Math.max(b.right, w) - b.left;
      const vertical = line && stage.clientHeight > stage.clientWidth && length + 4 > stage.clientWidth;
      const W = vertical ? stage.clientHeight : stage.clientWidth;
      const H = vertical ? stage.clientWidth : stage.clientHeight;
      const pad = Math.max(17, d.strokeWidthPx), gap = Math.min(90, Math.max(40, H * .17));
      const aw = b.right - b.left, ah = b.bottom - b.top;
      const across = Math.max((aw + gap + w) / W, Math.max(ah, h) / H);
      const down = Math.max((ah + gap + h) / H, Math.max(aw, w) / W);
      if (split === null) split = !!g && (line || Math.min(across, down) < .95);
      let dx = 0, dy = 0, depth = 0;
      if (split) {
        if (line) dy = b.bottom + gap;
        else if (across <= down) dx = b.right + gap + w / 2;
        else dy = b.bottom + gap + h / 2;
      }
      // On a smaller display compare just the A4 edge. Never shrink it to fit.
      if (line && match?.item.model === "A4") {
        const other = (g.widthMm === 297 ? 210 : 297) * unit;
        if (dy + other - b.top + pad * 2 <= H) depth = other;
      }
      reference(g, unit, depth);
      const left = Math.min(b.left, dx - (line ? 0 : w / 2));
      const right = Math.max(b.right, dx + (line ? w : w / 2));
      const top = Math.min(b.top, dy - h / 2), bottom = Math.max(b.bottom, dy + h / 2 + depth);
      const sidePad = line && W - length >= Math.max(4, d.strokeWidthPx) ? 0 : pad;
      const width = Math.max(W, Math.ceil(right - left + sidePad * 2));
      const height = Math.max(H, Math.ceil(bottom - top + pad * 2));
      svg.setAttribute("width", vertical ? height : width);
      svg.setAttribute("height", vertical ? width : height);
      $("samples").setAttribute("transform", vertical ? translate(height, 0) + " rotate(90)" : translate(0, 0));
      const x = (width - right - left) / 2, y = (height - bottom - top) / 2;
      art.setAttribute("transform", translate(x, y));
      standard.setAttribute("transform", translate(x + dx, y + dy));
      const pan = width > W || height > H;
      stage.classList.toggle("pan", pan);
      $("scale-info").textContent = pan ? "1∶1 局部 · 拖动查看" : "1∶1 原大";
      $("align").textContent = split ? "叠起来" : "分开看";
      standard.style.strokeWidth = split ? 2 : Math.max(4, d.strokeWidthPx + 2);
      for (const node of [art, standard]) node.getAnimations().forEach(a => a.cancel());
      if (animate && split && !pan && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const pos = (u, v) => ({ transform: "translate(" + u + "px," + v + "px)" });
        const start = pos(x + dx / 2, y + dy / 2);
        const options = { delay: 500, duration: 620, easing: "cubic-bezier(.22,.75,.23,1)", fill: "backwards" };
        art.animate([start, pos(x, y)], options);
        standard.animate([start, pos(x + dx, y + dy)], options);
      }
    }
    layout(true);
    stage.scrollTo(0, 0);
    return { match, piece, draft: d, layout, toggle() { split = !split; layout(); stage.scrollTo(0, 0); } };
  }

  stage.addEventListener("pointerdown", e => {
    if (e.pointerType === "mouse" && e.button === 0 && stage.classList.contains("pan")) stage.setPointerCapture(e.pointerId);
  });
  stage.addEventListener("pointermove", e => {
    if (stage.hasPointerCapture(e.pointerId) && e.pointerType === "mouse") stage.scrollBy(-e.movementX, -e.movementY);
  });
  window.ExhibitComparison = { open };
})();
