(function () {
  "use strict";

  const cm = mm => (mm / 10).toFixed(1);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const metrics = document.createElement("canvas").getContext("2d");
  let previousLine;

  function draw(input, m) {
    const ruler = document.getElementById("ruler");
    ruler.replaceChildren();
    if (!m || !(input.pxPerMm > 0)) return;
    const { clientWidth: w, clientHeight: h } = ruler.ownerSVGElement;
    const { boundsPx: box, strokes, pxPerMm: px } = input;
    const line = m.shape === "line", circle = m.shape === "circle";
    const width = m.sideXmm ?? m.widthMm, height = m.sideYmm ?? m.heightMm;
    const value = (line ? cm(m.lengthMm) : circle ? "直径约 " + cm(m.diameterMm)
      : cm(width) + " × " + cm(height)) + " cm";
    const family = 'Arial, "Microsoft YaHei", sans-serif';
    metrics.font = "600 100px " + family;
    const em = metrics.measureText(value).width / 100;
    const font = Math.min(clamp(Math.min(w, h) * .034, 20, 56), w / (em + 1));
    const halfW = font * (em / 2 + .2), halfH = font * .74;
    const gap = Math.max(font * .6, px * 5), tick = font * .38;
    function add(tag, attrs) {
      const node = document.createElementNS(ruler.namespaceURI, tag);
      for (const key in attrs) node.setAttribute(key, attrs[key]);
      ruler.append(node);
      return node;
    }
    ruler.setAttribute("pointer-events", "none");

    const a = strokes[0][0], b = strokes.at(-1).at(-1);
    const angle = line ? Math.atan2(b.y - a.y, b.x - a.x) : (m.angleRad || 0);
    const c = Math.cos(angle), s = Math.sin(angle);
    const center = line ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      : m.centerPx || { x: box.x + box.width / 2, y: box.y + box.height / 2 };

    // Try both sides. Keep the readout horizontal and outside the rotated edge.
    function guide(ux, uy, length, depth) {
      function side(sign) {
        const nx = -uy * sign, ny = ux * sign;
        const offset = depth / 2 + gap;
        const x = center.x + offset * nx, y = center.y + offset * ny;
        const at = line ? b : center;
        const clear = offset + Math.max(tick, px * 6) + Math.abs(nx) * halfW + Math.abs(ny) * halfH;
        let tx = clamp(at.x + clear * nx, halfW, w - halfW);
        let ty = clamp(at.y + clear * ny, halfH, h - halfH);
        // Near a corner, slide the label back along the ruler until clear.
        const need = () => clear - (tx - at.x) * nx - (ty - at.y) * ny;
        if (need() > 0 && Math.abs(nx) > .25) tx = clamp(tx + need() / nx, halfW, w - halfW);
        if (need() > 0 && Math.abs(ny) > .25) ty = clamp(ty + need() / ny, halfH, h - halfH);
        // Small changes of direction should not flip the scale across the finger.
        const flip = line && previousLine?.start === a && nx * previousLine.nx + ny * previousLine.ny < 0;
        const score = Math.max(0, need()) * 8 + Math.hypot(tx - at.x, ty - at.y) - clear
          + font * (ny + .4 * nx + (flip ? .6 : 0));
        return { nx, ny, x, y, tx, ty, score, overlap: need() };
      }
      const pos = side(1), neg = side(-1);
      const best = pos.score < neg.score ? pos : neg;
      const { x, y, nx, ny } = best;
      if (line) previousLine = { start: a, nx, ny };
      let path = "M0 0H" + length + "M0 0v" + tick + "M" + length + " 0v" + tick;
      // Centimetre divisions, coarsened on low-density exhibition screens.
      let step = 10 * px;
      while (step < tick) step *= 5;
      for (let i = 1; i * step < length - 2; i++) {
        path += "M" + i * step + " 0v" + tick * (i % 5 ? .44 : .78);
      }
      add("path", {
        transform: "matrix(" + [ux, uy, nx, ny, x - ux * length / 2, y - uy * length / 2].join(" ") + ")",
        d: path, fill: "none", stroke: "var(--vermilion)", "stroke-width": Math.max(1.25, font / 19)
      });
      return best;
    }

    let label;
    if (line) label = guide(c, s, m.lengthMm * px, 0);
    else if (circle) label = guide(1, 0, m.diameterMm * px, box.height);
    else {
      label = guide(c, s, width * px, height * px);
      const other = guide(-s, c, height * px, width * px);
      if (label.overlap > 1 && other.overlap < label.overlap) label = other;
    }
    if (!line && label.overlap > gap + tick) {
      label.tx = clamp(center.x, halfW, w - halfW);
      label.ty = clamp(center.y, halfH, h - halfH);
    }
    add("text", {
      x: label.tx, y: label.ty, "text-anchor": "middle", "dominant-baseline": "central",
      "font-size": font, "font-weight": 600, "font-family": family, fill: "var(--vermilion)",
      "paint-order": "stroke", stroke: "var(--paper)", "stroke-width": font * .25, "stroke-linejoin": "round"
    }).textContent = value;
  }

  window.ExhibitRuler = { draw };
})();
