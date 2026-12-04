/* Dimensions in mm. Count complete units in a uniform, unbroken grid. */
(() => {
  "use strict";
  const positive = n => Number.isFinite(n) && n > 0;

  function face(item) {
    const part = item.view || "";
    if (item.shape === "line") return part || "长度";
    if (item.shape === "circle") {
      if (/最大外径/.test(part)) return "最大外径";
      if (/球头|羽毛|蛋筒|管端|冰球/.test(part)) return part;
      if (/球.*投影/.test(part)) return "球体投影";
      if (/冰壶/.test(item.category)) return "壶身外圆";
      return "圆形轮廓";
    }
    if (/纸张|照片|证件照/.test(item.category)) return "纸面";
    if (/表壳/.test(part)) return "表壳正面";
    if (/俯视/.test(part)) return "俯视外框";
    if (/侧面|瓶身外径/.test(part)) return "侧面外框";
    if (/面板/.test(part)) return "面板外框";
    if (/书皮/.test(item.category)) return "展开外框";
    return "正面外框";
  }

  function unit(match, m) {
    let item = match?.item;
    const name = item?.name || "你的画";
    function make(shape, w, h, view, note = "", z = 0) {
      if (!positive(w) || (shape === "line" ? w < 2 : !positive(h))) return null;
      return { name, shape, w, h, z, view, note };
    }
    if (!item) {
      if (!m) return null;
      if (m.shape === "line") return make("line", m.lengthMm, 0, "两端距离");
      if (m.shape === "circle") return make("circle", m.diameterMm, m.diameterMm, "圆形轮廓", "按估算直径排列");
      return make("rectangle", m.widthMm, m.heightMm, "画迹外框");
    }

    const can = item.category === "饮料罐";
    const bottle = item.category === "饮料瓶" && name.includes("可口可乐");
    if (item.model && (can || bottle || item.shape === "line")) {
      const same = (window.ExhibitItems || []).filter(i =>
        i.model === item.model && i.brand === item.brand && i.category === item.category && i.name === name);
      if (can || bottle) {
        const rects = same.filter(i => i.shape === "rectangle");
        if (rects.length === 1) {
          const r = rects[0], d = r.short_mm, z = r.long_mm;
          const capped = can && r.dimension_basis?.includes("外径上限");
          const round = same.some(i => i.shape === "circle" && i.diameter_mm === d && /最大外径/.test(i.view));
          const tall = same.some(i => i.shape === "line" && i.length_mm === z && /高度/.test(i.view));
          if (positive(d) && positive(z) && tall && (capped || round)) {
            return make("circle", d, d, can ? "罐身俯视" : "瓶身俯视",
              capped ? "外径取上限，高度取标称值" : "以最大外径排布", z);
          }
        }
      }
      // Use a model's 2D view only when the measured edge belongs to it.
      // For example a printer's depth cannot be inferred from its front face.
      if (item.shape === "line" && positive(item.length_mm) && !item.length_max_mm) {
        const faces = same.filter(i =>
          i.shape === "rectangle" && [i.short_mm, i.long_mm].includes(item.length_mm) ||
          i.shape === "circle" && i.diameter_mm === item.length_mm);
        if (faces.length === 1) item = faces[0];
      }
    }

    const view = face(item);
    if (item.shape === "rectangle") return make("rectangle", item.long_mm, item.short_mm, view);
    if (item.shape === "circle") {
      const d = item.diameter_max_mm ?? item.diameter_mm;
      return make("circle", d, d, view, item.diameter_max_mm ? "直径取范围上限" : "");
    }
    return make("line", item.length_max_mm ?? item.length_mm, 0, view,
      item.length_max_mm ? "长度取范围上限" : "");
  }

  function grid(unit, W, H, rotated = false) {
    let { w, h } = unit;
    if (rotated && unit.shape === "rectangle") [w, h] = [h, w];
    function fit(span, size) {
      if (!positive(span) || !positive(size)) return 0;
      const n = span / size;
      return Math.floor(n + 4 * Number.EPSILON * n);
    }
    const cols = fit(W, w), rows = unit.shape === "line" ? 1 : fit(H, h);
    return { w, h, cols, rows, count: cols * rows };
  }

  window.ExhibitPacking = { unit, grid };
})();
