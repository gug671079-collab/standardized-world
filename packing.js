/* Same-direction grid of complete flat units, dimensions in millimetres. */
(() => {
  "use strict";
  const positive = n => Number.isFinite(n) && n > 0;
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

  window.ExhibitPacking = { grid };
})();
