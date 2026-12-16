(() => {
  'use strict';

  const board = document.getElementById('board');
  const scale = board.querySelector('.scale');
  const frame = document.createElement('div');
  frame.id = 'targetFrame';
  frame.setAttribute('aria-hidden', 'true');
  frame.innerHTML = '<span class="measure-wide"></span><span class="measure-tall"></span>';
  board.insertBefore(frame, document.getElementById('pieces'));
  const [wide, tall] = frame.children;

  let target, pixels;

  function layout(t, width, height, hit) {
    target = t;
    const gutter = Math.max(hit / 2 + (height < 230 ? 5 : 16), Math.min(58, Math.min(width, height) * .085));
    const fit = Math.max(.0001, Math.min((width - 2*gutter) / t.w, (height - 2*gutter) / t.h));
    const physical = window.ExhibitScale.read();
    pixels = physical.calibrated ? Math.min(fit, physical.pxPerMm) : fit;
    const w = pixels * t.w, h = pixels * t.h;

    frame.style.left = width / 2 + 'px';
    frame.style.top = height / 2 + 'px';
    frame.style.width = w + 'px';
    frame.style.height = h + 'px';
    frame.style.setProperty('--offset', gutter * .67 + 'px');
    frame.classList.toggle('round', t.shape === 'circle');
    wide.textContent = (t.shape === 'circle' ? 'Ø ' : '') + t.w + ' mm';
    tall.hidden = t.shape === 'circle';
    tall.style.width = h + 'px';
    tall.textContent = t.h + ' mm';
    frame.querySelectorAll('.wall-impact').forEach(el => el.remove());

    const step = 50 * pixels;
    board.style.setProperty('--grid-spacing', step + 'px');
    board.style.setProperty('--grid-dot', Math.min(1.2, step / 12) + 'px');
    board.style.setProperty('--grid-opacity', Math.min(1, step / 10));
    board.style.setProperty('--hint-width', w * .9 + 'px');
    board.style.setProperty('--hint-font', Math.max(12, Math.min(w / 14.5, height / 20, 44)) + 'px');
    board.classList.toggle('small-frame', w < 100);

    let ratio = '等比显示';
    if (physical.calibrated) {
      const divisor = physical.pxPerMm / pixels;
      ratio = divisor === 1 ? '1∶1 原大' : '约 1∶' + Number(divisor.toFixed(2));
    }
    document.getElementById('scaleLabel').textContent = ratio + ' · 点距 5 cm';
    document.getElementById('scaleLine').style.width = step + 'px';
    scale.classList.remove('inline');
    if ((width - w) / 2 < scale.offsetWidth + gutter * 1.6) scale.classList.add('inline');
    return pixels;
  }

  // Project the contact onto the inner wall. Keep the flash in the wall thickness.
  function impact(x, y) {
    if (!target) return;
    const a = target.w / 2, b = target.h / 2;
    let angle;
    if (target.shape === 'circle') {
      angle = Math.atan2(y, x);
      x = a * Math.cos(angle);
      y = a * Math.sin(angle);
    } else if (a - Math.abs(x) < b - Math.abs(y)) {
      angle = x < 0 ? Math.PI : 0;
      x = x < 0 ? -a : a;
      y = Math.min(b, Math.max(-b, y));
    } else {
      angle = y < 0 ? -Math.PI/2 : Math.PI/2;
      x = Math.min(a, Math.max(-a, x));
      y = y < 0 ? -b : b;
    }
    const mark = document.createElement('i');
    mark.className = 'wall-impact';
    mark.style.left = (a + x) * pixels + 'px';
    mark.style.top = (b + y) * pixels + 'px';
    mark.style.transform = 'translate(-50%, -50%) rotate(' + angle + 'rad) translateX(2px)';
    frame.append(mark);
    mark.addEventListener('animationend', () => mark.remove(), {once:true});
  }

  window.TargetFrame = {layout, impact};
})();
