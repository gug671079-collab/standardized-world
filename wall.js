(() => {
  "use strict";
  const wall = document.getElementById("wall");
  const el = selector => wall.querySelector(selector);
  // Hapag-Lloyd 40' Standard example, interior dimensions in millimetres.
  const box = { length: 12032, width: 2352, height: 2395 };
  const A = 297, B = 210;
  const number = n => n.toLocaleString("en-US");
  const cm = n => +(n / 10).toFixed(2);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frame, redraw;

  // A small copy of the actual strokes accompanies the same specimen across scales.
  function trace(d) {
    const bounds = d.boundsPx, preview = el("#wall-trace");
    preview.setAttribute("viewBox", [bounds.x, bounds.y, bounds.width, bounds.height].join(" "));
    const strokes = document.getElementById("drawing").cloneNode(true);
    strokes.id = "wall-strokes";
    strokes.removeAttribute("transform");
    strokes.setAttribute("stroke-width", Math.max(d.strokeWidthPx, Math.max(bounds.width, bounds.height) / 60));
    preview.append(strokes);
  }
  const sheetCount = (extent, page) => Math.max(1, Math.ceil(extent / page - 1e-10));

  function paper(svg, piece, grid, rawBounds, rotated) {
    const {shape, z, view} = piece, {w, h, cols, rows, count} = grid;
    const sheetsX = sheetCount(w, A), sheetsY = sheetCount(h, B);
    const W = A * sheetsX, H = B * sheetsY;
    svg.setAttribute("viewBox", [-W * .01, -H * .01, W * 1.02, H * 1.02].join(" "));
    const rect = (width, height, attrs) => `<rect width="${width}" height="${height}" ${attrs}/>`;
    let shapeMarkup;
    if (shape === "circle") {
      const lid = !z ? "" : view.includes("罐") ?
        `<circle r="43"/><rect x="-8" y="-9" width="16" height="26" rx="7"/><circle cy="9" r="4.4"/><path d="M-15-11 Q-18-30 0-30 Q18-30 15-11"/>` :
        `<circle r="22"/><circle r="20"/><circle r="41"/>`;
      shapeMarkup = `<g transform="translate(${w/2} ${h/2}) scale(${w/100})"><circle r="50" class="face"/><g fill="none" stroke-width="1.4">${lid}</g></g>`;
    } else if (shape === "line") {
      shapeMarkup = `<path d="M0 0 H${w} M0 -5 V5 M${w} -5 V5" fill="none" vector-effect="non-scaling-stroke" stroke="currentColor" stroke-width="2.6"/>`;
    } else {
      shapeMarkup = rect(w, h, 'class="face"');
      if (rawBounds) {
        const b = rawBounds;
        shapeMarkup += `<g transform="${rotated ? "translate(" + w + " 0) rotate(90)" : "translate(0 0)"} scale(${piece.w / b.width}) translate(${-b.x} ${-b.y})"><use href="#wall-strokes"/></g>`;
      }
    }
    const height = h || 12;
    const line = shape === "line";
    const start = count ? 0 : (W - w) / 2;
    const top = line ? H/2 : count ? 0 : (H - h)/2;
    svg.innerHTML = `
      <defs>
        <pattern id="pages" patternUnits="userSpaceOnUse" width="${A}" height="${B}">
          ${rect(A, B, 'fill="#fffefa" stroke="#807d75" stroke-width="2" vector-effect="non-scaling-stroke"')}
        </pattern>
        <g id="tile-shape">${shapeMarkup}</g>
        <pattern id="units" patternUnits="userSpaceOnUse" width="${w}" height="${height}">
          <use href="#tile-shape" class="tile" y="${line ? 6 : 0}"/>
        </pattern>
      </defs>
      ${rect(W,H,'fill="url(#pages)" stroke="#807d75" vector-effect="non-scaling-stroke"')}
      <g transform="translate(${start} ${top})">
        <g transform="translate(0 ${line ? -6 : 0})">
          ${rect(0, height * rows, 'id="paper-fill" fill="url(#units)"')}
        </g>
        <use href="#tile-shape" class="first-tile${count ? "" : " on-sheets"}"/>
      </g>`;
    const fill = el("#paper-fill");
    return { sheetsX, sheetsY, fill(n) { fill.setAttribute("width", Math.min(n, cols) * w); } };
  }

  function open(context, useSketch = false) {
    cancelAnimationFrame(frame);
    const { result, back, next, onAction } = context;
    const { draft, match } = result;
    const packing = window.ExhibitPacking;
    // Repeat the actual drawing inside its bounding box, without stretching it
    // to the dimensions of the object it was compared with.
    const raw = !match || useSketch;
    const measured = match?.measurement ?? window.ExhibitCatalog.measure(draft);
    const unit = raw ? packing.unit(null, measured.shape === "line" ? measured : draft) : result.piece;
    const line = unit.shape === "line", circle = unit.shape === "circle";
    const word = unit.z ? (unit.view.includes("罐") ? "罐" : "瓶") :
      line ? "段" : unit.view === "纸面" ? "张" : "个";
    const layers = unit.z ? Math.floor(box.height / unit.z) : 0;
    const ratio = line ? unit.w / A : unit.w * unit.h * (circle ? Math.PI / 4 : 1) / (A * B);
    const percent = ratio * 100 < .01 ? "<0.01" : +(ratio * 100).toFixed(ratio < .01 ? 2 : 1);
    wall.innerHTML = `
      <header>
        <div class="wall-origin">
          <svg id="wall-trace" aria-label="你的笔迹"></svg>
          <button type="button" id="wall-source"></button>
        </div>
        <img id="wall-photo" alt="" hidden>
        <div><h2 tabindex="-1"></h2><p id="unit-data"></p></div>
      </header>
      <div id="wall-body">
        <div class="tally">
          <h3></h3>
          <div class="answer"><span id="wall-number"></span><span id="wall-word"></span></div>
          <p id="wall-formula"></p><p id="wall-note"></p>
        </div>
        <figure id="wall-diagram">
          <svg id="wall-svg" aria-hidden="true"></svg>
          <figcaption id="wall-caption"></figcaption>
        </figure>
      </div>
      <footer class="controls">
        <button type="button" class="quiet" id="wall-back"></button>
        <button type="button" class="quiet" id="wall-turn">转 90°</button>
        <button type="button" class="action" id="wall-primary"><span></span><span class="arrow" aria-hidden="true"></span></button>
      </footer>`;
    trace(draft);
    const photo = el("#wall-photo");
    const source = el("#wall-source");
    source.hidden = !match;
    source.textContent = useSketch ? "按物件排" : "按原画排";
    onAction(source, () => open(context, !useSketch));
    if (!raw && match?.item.image_file && unit.view !== "纸面") {
      photo.hidden = false;
      photo.onerror = () => { photo.hidden = true; };
      photo.src = match.item.image_file;
    }
    el("h2").textContent = unit.name;
    el("h2").classList.toggle("long", unit.name.length > 24);
    const size = (circle ? "直径 " : "") + cm(unit.w) +
      (!circle && !line ? " × " + cm(unit.h) : "") + " cm";
    el("#unit-data").textContent = [unit.view, size, unit.z ? "高 " + cm(unit.z) + " cm" : "", unit.note].filter(Boolean).join(" · ");
    const diagram = el("#wall-diagram"), svg = el("#wall-svg");
    const heading = el("h3"), value = el("#wall-number"), suffix = el("#wall-word");
    const formula = el("#wall-formula"), note = el("#wall-note"), caption = el("#wall-caption");
    const previous = el("#wall-back"), primary = el("#wall-primary"), turn = el("#wall-turn");
    let state, grid, page, running = false, rotated = false, progress = 1;

    function draw(t) {
      progress = t;
      const {cols, rows, count} = grid;
      const shown = Math.floor(t * cols);
      if ((state === "box" || state === "paper") && count && !line) {
        formula.textContent = shown ? `每排 ${number(shown)} ${word} × ${number(rows)} 排` : "开始排列";
      }
      note.style.visibility = state === "paper" && t < 1 ? "hidden" : "visible";
      let n, ending = word;
      switch (state) {
        case "one":
          n = percent; ending = "%";
          break;
        case "pages":
          n = number(page.sheetsX * page.sheetsY); ending = "张";
          break;
        case "paper":
          page.fill(shown);
          n = number(Math.max(1, shown * rows));
          break;
        default:
          const layered = state === "layers";
          window.ExhibitContainer.draw(svg, {unit, grid, box, layered, progress:t});
          const nLayers = Math.max(1, Math.floor(layers * t));
          if (layered) formula.textContent = `每层 ${number(count)} ${word} × ${nLayers} 层`;
          n = number(layered ? count * nLayers : shown * rows);
      }
      value.textContent = n;
      suffix.textContent = ending;
    }

    function render(target, animate = false, from = 0) {
      cancelAnimationFrame(frame);
      running = false;
      const container = target === "box" || target === "layers";
      grid = packing.grid(unit, container ? box.length : A, container ? box.width : B, rotated);
      const {cols, count} = grid;
      state = container ? target : !count ? "pages" : count === 1 || target !== "one" ? "paper" : "one";
      wall.dataset.phase = state;
      if (container) svg.replaceChildren();
      else page = paper(svg, unit, grid, raw ? draft.boundsPx : null, rotated);
      source.hidden = !match || container;
      previous.textContent = container ? (state === "layers" ? "看单层" : "返回 A4") : "返回对照";
      turn.hidden = unit.shape !== "rectangle" || unit.w === unit.h;
      const primaryText = state === "one" ? (line ? "排成一行" : "排满纸面") :
        !container ? "放进集装箱" : state === "box" && layers > 1 && count ? "向上叠满" : "下一轮";
      primary.firstElementChild.textContent = primaryText;
      let digits = count;
      const subject = line ? "这一段" : unit.z ? "一" + word : circle ? "一个圆面" : "一个外框";
      caption.textContent = container ? "示例箱体 · 缩尺示意 · 密集处合并显示" : "A4 · 29.7 × 21 cm · 比例示意";
      if (state === "one") {
        heading.textContent = subject + "约占";
        formula.textContent = line ? "以 A4 长边为准" : "以一张 A4 的面积为准";
        note.textContent = "向右划，看看能排几" + word + "。";
        digits = percent;
      } else if (state === "pages") {
        heading.textContent = "铺在下面要用";
        formula.textContent = `A4 横铺 ${page.sheetsX} 列 × ${page.sheetsY} 行`;
        note.textContent = line ? "这段长度约是 A4 长边的 " + (+ratio.toPrecision(3)) + " 倍。" :
          "轮廓面积约合 " + (+ratio.toPrecision(3)) + " 张 A4。";
        digits = page.sheetsX * page.sheetsY;
      } else if (state === "paper") {
        heading.textContent = line ? "沿 A4 长边" : "一张 A4 纸";
        if (line) formula.textContent = "沿纸的长边首尾相接";
        const unused = +((1 - ratio * count) * 100).toFixed(1);
        note.textContent = line ? "长边还剩 " + cm(A - count * unit.w) + " cm。" :
          unused > 0 ? "这样排，约 " + unused + "% 的纸面空着。" : "恰好铺满整张纸。";
      } else if (state === "box") {
        heading.textContent = line ? "40 尺箱内长" : "40 尺箱底";
        if (!count) formula.textContent = "这个方向放不下一整件。";
        else if (line) formula.textContent = "沿箱内长首尾相接";
        note.textContent = line ? "只比较长度。" : unit.z ? "竖放一层，横竖对齐。" : "只按平面轮廓排一层。";
      } else {
        heading.textContent = "40 尺箱内";
        note.textContent = "几何演示。实际装货还要考虑包装、载重与堆叠限制。";
        digits = count * layers;
      }
      value.parentElement.style.setProperty("--digits", String(number(digits)).length);
      if (!animate || reduced.matches || !count) { draw(1); return; }
      running = true;
      const start = performance.now(), duration = container ? 1220 : 780;
      const steps = state === "layers" ? layers : cols;
      let last = -1;
      function tick(now) {
        if (wall.hidden) return;
        const t = Math.max(0, Math.min(1, from + (now-start) / duration));
        const step = Math.floor(t * steps);
        if (step !== last) draw(t);
        last = step;
        running = t < 1;
        if (running) frame = requestAnimationFrame(tick);
      }
      tick(start);
    }
    function advance() {
      if (running) { render(state); return; }
      if (state === "one") render("paper", true);
      else if (state === "pages" || state === "paper") render("box", true);
      else if (state === "box" && layers > 1 && grid.count) render("layers", true);
      else next();
    }
    onAction(primary, advance);
    onAction(turn, () => { rotated = !rotated; render(state === "one" ? "paper" : state, true); });
    onAction(previous, () => {
      if (state === "layers") render("box");
      else if (state === "box") render("paper");
      else { cancelAnimationFrame(frame); back(); }
    });
    let drag;
    diagram.onpointerdown = e => {
      if (e.button !== 0 || !e.isPrimary || state !== "one") return;
      diagram.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId, t:0 };
    };
    diagram.onpointermove = e => {
      if (drag?.id !== e.pointerId || state !== "one") return;
      const distance = e.clientX - drag.x;
      drag.t = distance > Math.max(18, Math.abs(e.clientY - drag.y)) ?
        Math.min(1, distance / (svg.getScreenCTM().a * A)) : 0;
      page.fill(Math.ceil(drag.t * grid.cols));
    };
    diagram.onpointerup = e => {
      if (drag?.id === e.pointerId && state === "one" &&
          e.clientX - drag.x > Math.max(18, Math.abs(e.clientY - drag.y))) {
        render("paper", true, Math.ceil(drag.t * grid.cols) / grid.cols);
      }
    };
    diagram.onlostpointercapture = () => { drag = null; if (state === "one") page.fill(0); };
    redraw = () => draw(progress);
    render("one");
    el("h2").focus({preventScroll:true});
  }
  window.ExhibitWall = {open, resize: () => redraw?.()};
})();
