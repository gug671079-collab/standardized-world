/* Compare game faces in millimetres. Only the calibrated view uses physical pixels. */
(() => {
  'use strict';

  const paper = {w: 210, h: 297};
  const box = {length: 12032, width: 2352, height: 2395};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const number = new Intl.NumberFormat('zh-CN', {maximumFractionDigits: 2});
  let root, model, subject, view, rotated, filled, animator, frame, renderKey;
  let serial = 0;
  const find = selector => root.querySelector(selector);

  function element(tag, attributes, parent) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
    return parent.appendChild(node);
  }

  function selected() {
    const mine = subject === 'assembly';
    const item = model.target;
    const m = model.measurements[subject];
    return {
      name: mine ? '我的拼搭' : item.name,
      w: m.width, h: m.height, area: m.area,
      shape: !mine && item.shape === 'circle' ? 'circle' : 'rectangle',
      pieces: mine ? model.assembly : [item],
      x: mine ? m.x : 0, y: mine ? m.y : 0,
      basis: mine ? item.angle || 0 : 0, mine, z: 0
    };
  }

  // Put the complete subject into SVG defs once, preserving the same alpha
  // padding, centre and rotation as its cutout on the game board.
  function artwork(svg, unit, turn) {
    const defs = element('defs', {}, svg);
    const id = 'cmp-unit-' + (++serial);
    const group = element('g', {id}, defs);
    const canvas = turn
      ? element('g', {transform: 'translate('+unit.h+' 0) rotate(90)'}, group)
      : group;
    const face = element('g', {transform:
      'translate('+unit.w/2+' '+unit.h/2+') rotate('+(-unit.basis)+')'}, canvas);
    for (const [index, p] of unit.pieces.entries()) {
      const shape = element('g', {transform: 'translate('+((p.x || 0)-unit.x)+' '+((p.y || 0)-unit.y)+') rotate('+(p.angle || 0)+')'}, face);
      const clipId = id+'-clip-'+index;
      const clip = element('clipPath',{id:clipId},defs);
      if (p.shape === 'circle') element('ellipse',{cx:0,cy:0,rx:p.w/2,ry:p.h/2},clip);
      else element('rect',{x:-p.w/2,y:-p.h/2,width:p.w,height:p.h},clip);
      const imageW = p.w*(p.artScaleX || 1), imageH = p.h*(p.artScaleY || 1);
      element('image',{href:p.image,x:-imageW/2,y:-imageH/2,width:imageW,height:imageH,
        preserveAspectRatio:'none','clip-path':'url(#'+clipId+')'},shape);
    }
    return {defs, href:'#'+id};
  }

  function thumbnail(unit) {
    const preview = find('.cmp-preview');
    preview.replaceChildren();
    preview.setAttribute('viewBox','0 0 '+unit.w+' '+unit.h);
    element('use',{href:artwork(preview,unit,false).href},preview);
  }

  function extents(svg, w, h, margin = .045) {
    // Give elongated objects a visible margin on their shorter axis as well.
    const pad = Math.min(w,h)*margin;
    svg.setAttribute('viewBox',[-pad,-pad,w+2*pad,h+2*pad].join(' '));
  }

  function animate(steps, duration, apply, play) {
    const start = performance.now();
    let last = -1;
    animator = (t) => {
      const index = Math.min(steps, Math.max(1, Math.floor(t*steps)));
      if (last === index) return;
      last = index;
      apply(index);
    };
    if (!play || reduced.matches || steps <= 1) return animator(1);
    function step(now) {
      const t = Math.min(1, (now-start)/duration);
      animator(t);
      if (t < 1) frame = requestAnimationFrame(step);
    }
    step(start);
  }

  function stopAnimation() {
    cancelAnimationFrame(frame);
    animator = null;
  }

  function stat(title, value, suffix, explanation) {
    find('.cmp-stat-label').textContent = title;
    count(value,suffix);
    find('.cmp-explanation').textContent = explanation;
  }

  function count(value, suffix) {
    find('.cmp-value').textContent = typeof value === 'number' ? number.format(value) : value;
    find('.cmp-suffix').textContent = suffix;
  }

  function renderPaper(svg, unit, play) {
    const grid = ExhibitPacking.grid(unit,paper.w,paper.h,rotated);
    const art = artwork(svg,unit,rotated);
    const fits = grid.count > 0;
    const cols = fits ? 1 : Math.ceil(grid.w/paper.w - 1e-10);
    const rows = fits ? 1 : Math.ceil(grid.h/paper.h - 1e-10);
    const W = cols*paper.w, H = rows*paper.h;
    extents(svg,W,H);
    const paperGrid = element('pattern',{id:'cmp-pages',patternUnits:'userSpaceOnUse',width:paper.w,height:paper.h},art.defs);
    element('rect',{width:paper.w,height:paper.h,fill:'#fff'},paperGrid);
    element('path',{d:'M0,'+paper.h+'V0H'+paper.w,fill:'none',stroke:'#aaa393','stroke-width':Math.max(.9,W/620)},paperGrid);
    const clip = element('clipPath',{id:'cmp-growing-pages'},art.defs);
    const columns = element('rect',{width:0,height:H},clip);
    const partial = element('rect',{width:paper.w,height:H},clip);
    const sheets = element('g',{'clip-path':'url(#cmp-growing-pages)'},svg);
    element('rect',{width:W,height:H,fill:'url(#cmp-pages)',class:'cmp-sheet-edge'},sheets);
    const share = unit.area/(paper.w*paper.h);
    const artW = grid.w, artH = grid.h;
    const itemLabel = unit.mine ? '组' : '件';
    const comparison = unit.mine ? '拼搭覆盖面积' : '物件图面面积';
    const ratioText = '约为一张 A4 面积的 '+number.format(share)+' 倍。';
    find('.cmp-caption').textContent = 'A4 纸面 · 210 × 297 mm';
    find('[data-action="fill"]').hidden = !fits || filled || grid.count < 2;
    if (!fits) {
      stat('铺满外框需要',0,'张 A4',cols+' 列 × '+rows+' 行，'+comparison+ratioText);
      element('use',{href:art.href,opacity:'.72'},svg);
      // Draw the seams over the actual image, keeping every whole sheet visible.
      const seam = element('pattern',{id:'cmp-seam',patternUnits:'userSpaceOnUse',width:paper.w,height:paper.h},art.defs);
      element('path',{d:'M0,'+paper.h+'V0H'+paper.w,fill:'none',stroke:'#723624','stroke-width':Math.max(1,W/660)},seam);
      element('rect',{width:W,height:H,fill:'url(#cmp-seam)','clip-path':'url(#cmp-growing-pages)'},svg);
      const boundary = element('rect',{width:artW,height:artH,class:'cmp-bounds'},svg);
      boundary.setAttribute('fill','none');
      animate(cols*rows,680,(n)=>{
        const full = Math.floor(n/rows), remaining = n%rows;
        columns.setAttribute('width',full*paper.w);
        partial.setAttribute('x',full*paper.w);
        partial.setAttribute('height',remaining*paper.h);
        count(n,'张 A4');
      },play);
      return;
    }
    columns.setAttribute('width',W);
    const pct = number.format(100*share)+'%';
    if (!filled) {
      const x = (W-artW)/2, y = (H-artH)/2;
      element('use',{href:art.href,transform:'translate('+x+' '+y+')'},svg);
      if (unit.mine) element('rect',{x,y,width:artW,height:artH,class:'cmp-bounds'},svg);
      stat('占一张 A4 纸的面积',number.format(100*share),'%',comparison+'约 '+number.format(unit.area/100)+' cm²。');
      return;
    }
    stat('一张 A4 上排下',0,itemLabel,grid.cols+' 列 × '+grid.rows+' 行，每'+itemLabel+'约占纸面 '+pct+'。');
    const tiles = element('pattern',{id:'cmp-tiles',patternUnits:'userSpaceOnUse',width:artW,height:artH},art.defs);
    element('use',{href:art.href},tiles);
    if (unit.mine) element('rect',{width:artW,height:artH,class:'cmp-bounds'},tiles);
    const run = element('rect',{height:grid.rows*artH,fill:'url(#cmp-tiles)'},svg);
    animate(grid.cols,620,(n)=>{
      run.setAttribute('width',n*artW);
      count(n*grid.rows,itemLabel);
    },play);
  }

  function renderBox(svg, unit, play) {
    const grid = ExhibitPacking.grid(unit,box.length,box.width,rotated);
    const itemLabel = unit.mine ? '组' : '件';
    const side = !unit.mine && model.target.id === 'container';
    if (!grid.count) {
      const exceedsWidth = grid.h > box.width;
      const limit = exceedsWidth ? box.width : box.length;
      const span = exceedsWidth ? grid.h : grid.w;
      const direction = exceedsWidth ? '宽' : '长';
      const label = side ? '侧面图形' : unit.mine ? '拼搭外框' : '这个图面';
      stat(label+'比箱底'+direction,(span-limit)/10,'cm',
        label+'沿箱'+direction+'方向占 '+number.format(span/10)+' cm，箱底净'+direction+' '+number.format(limit/10)+' cm。此朝向可排 0 '+itemLabel+'。');
      find('.cmp-caption').textContent = (side ? '按侧面图形比 · ' : '')+'40 尺箱底 12.032 × 2.352 m · 斜线标出超出的图面';
      const art = artwork(svg,unit,rotated);
      const W = Math.max(grid.w,box.length), H = Math.max(grid.h,box.width);
      extents(svg,W,H,.13);
      element('rect',{width:box.length,height:box.width,fill:'#fffcf5'},svg);
      element('use',{href:art.href,opacity:'.85'},svg);
      const clip = element('clipPath',{id:'cmp-footprint'},art.defs);
      if (unit.shape === 'circle') element('ellipse',{cx:grid.w/2,cy:grid.h/2,rx:grid.w/2,ry:grid.h/2},clip);
      else element('rect',{width:grid.w,height:grid.h},clip);
      const spacing = Math.max(W,H)/90;
      const hatch = element('pattern',{id:'cmp-excess',width:spacing,height:spacing,patternUnits:'userSpaceOnUse'},art.defs);
      element('rect',{width:spacing,height:spacing,fill:'#ec6843','fill-opacity':'.3'},hatch);
      element('path',{d:'M0,'+spacing+'L'+spacing+',0',stroke:'#792815','stroke-width':spacing*.25},hatch);
      const excess = element('g',{'clip-path':'url(#cmp-footprint)',fill:'url(#cmp-excess)'},svg);
      if (grid.h > box.width) element('rect',{y:box.width,width:grid.w,height:grid.h-box.width},excess);
      if (grid.w > box.length) element('rect',{x:box.length,width:grid.w-box.length,height:Math.min(grid.h,box.width)},excess);
      element('rect',{width:box.length,height:box.width,class:'cmp-floor-edge'},svg);
      element('rect',{width:grid.w,height:grid.h,class:'cmp-bounds'},svg);
      return;
    }
    stat('箱底排一层',0,itemLabel,
      grid.cols+' 列 × '+grid.rows+' 行，'+(unit.mine ? '每组以整个拼搭的外框占位。' : '每件以这个图面占位。'));
    find('.cmp-caption').textContent = (side ? '用 20 尺箱的外部侧面排列。' : '')+'40 尺普通箱示例 · 平面排布，数量仅作尺度对照。';
    animate(Math.max(1,grid.cols),850,n=>{
      const progress = grid.cols ? (n+.000001)/grid.cols : 1;
      ExhibitContainer.draw(svg,{unit,grid,box,layered:false,progress:Math.min(progress,1)});
      count(grid.rows * (grid.cols ? n : 0),itemLabel);
    },play);
  }

  function renderActual(unit) {
    const measurement = ExhibitScale.read();
    const port = find('.cmp-pan');
    find('.cmp-calibrate').hidden = measurement.calibrated;
    port.hidden = !measurement.calibrated;
    if (!measurement.calibrated) {
      stat('当前展屏','待校准','','先用实物直尺校准 10 cm，再回到这里看原大。');
      find('.cmp-caption').textContent = '';
      return;
    }
    const w = rotated ? unit.h : unit.w, h = rotated ? unit.w : unit.h;
    const svg = find('.cmp-original');
    svg.replaceChildren();
    svg.setAttribute('viewBox','0 0 '+w+' '+h);
    // CSS px come from the physical ruler on this screen, never from a fit ratio.
    svg.style.width = (w*measurement.pxPerMm)+'px';
    svg.style.height = (h*measurement.pxPerMm)+'px';
    element('use',{href:artwork(svg,unit,rotated).href},svg);
    stat('展屏上的真实尺度','1∶1','','图面尺寸 '+number.format(w/10)+' × '+number.format(h/10)+' cm。');
    find('.cmp-caption').textContent = '已按本屏校准 · 拖动或滚动查看图面';
  }

  function render(play = false) {
    if (!model) return;
    stopAnimation();
    const unit = selected();
    const svg = find('.cmp-diagram');
    const paperView = view === 'a4';
    const actual = view === 'actual';
    root.dataset.view = view;
    svg.replaceChildren();
    svg.hidden = actual;
    svg.style.display = actual ? 'none' : '';
    find('.cmp-calibrate').hidden = true;
    find('.cmp-pan').hidden = true;
    find('[data-action="fill"]').hidden = true;
    find('[data-action="rotate"]').hidden = unit.shape !== 'rectangle';
    find('[data-action="rotate"]').setAttribute('aria-pressed',String(rotated));
    root.querySelectorAll('[data-subject]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.subject === subject)));
    root.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view === view)));
    const heading = find('.cmp-title');
    heading.textContent = unit.name;
    find('.cmp-measure').textContent = (unit.mine ? '外接框 ' : model.target.id === 'container' ? '外部侧面 ' : '')+number.format(unit.w)+' × '+number.format(unit.h)+' mm';
    thumbnail(unit);
    if (actual) renderActual(unit);
    else if (paperView) renderPaper(svg,unit,play);
    else renderBox(svg,unit,play);
    renderKey = statusKey();
  }

  function statusKey() {
    const stage = find('.cmp-stage');
    const calibration = view === 'actual' ? ExhibitScale.read() : null;
    return [stage.clientWidth,stage.clientHeight,calibration?.calibrated,calibration?.pxPerMm].join('/');
  }

  function resize() {
    if (model && statusKey() !== renderKey) render();
  }

  function exit() {
    const callback = model?.onClose;
    close();
    if (callback) callback();
  }

  function keyboard(e) {
    if (model && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      exit();
    }
  }

  function open(context) {
    close();
    root = document.getElementById('comparison');
    model = context;
    subject = 'target'; view = 'a4'; filled = false; rotated = false;
    root.innerHTML = `
      <div class="cmp-shell">
        <header class="cmp-nav">
          <button type="button" data-action="back"><span aria-hidden="true">←</span> 返回拼搭结果</button>
          <nav aria-label="对照方式">
            <button type="button" data-view="a4">和 A4 比</button><button type="button" data-view="box">40 尺箱</button><button type="button" data-view="actual">1∶1 原大</button>
          </nav>
        </header>
        <div class="cmp-main">
          <div class="cmp-aside">
            <div class="cmp-switch" role="group" aria-label="选择图面"><button type="button" data-subject="target">关卡目标</button><button type="button" data-subject="assembly">我的拼搭</button></div>
            <div class="cmp-identity"><svg class="cmp-preview" aria-hidden="true"></svg><div><h2 class="cmp-title" tabindex="-1"></h2><p class="cmp-measure"></p></div></div>
            <div class="cmp-reading">
              <p class="cmp-stat-label"></p><p class="cmp-count"><b class="cmp-value"></b><span class="cmp-suffix"></span></p>
              <p class="cmp-explanation"></p>
            </div>
            <div class="cmp-actions">
              <button type="button" data-action="fill">排满纸面 <span aria-hidden="true">→</span></button>
              <button type="button" data-action="rotate">转 90°</button>
            </div>
          </div>
          <figure class="cmp-stage">
            <div class="cmp-visual">
              <svg class="cmp-diagram" role="img" aria-label="按相同比例绘制的图面与尺度参照"></svg>
              <div class="cmp-pan" tabindex="0" aria-label="原大图面，可滚动查看" hidden><div><svg class="cmp-original" role="img" aria-label="按校准尺寸显示的原大图面"></svg></div></div>
              <div class="cmp-calibrate" hidden><a href="#calibrate" target="_blank" rel="noopener">打开现场校准 <span aria-hidden="true">↗</span></a></div>
            </div><figcaption class="cmp-caption"></figcaption>
          </figure>
        </div>
      </div>`;
    root.hidden = false;
    root.setAttribute('aria-label','尺寸对照');
    root.onclick = e=>{
      const button = e.target.closest('button');
      if (!button) return;
      if (button.dataset.action === 'back') return exit();
      if (button.dataset.view) view = button.dataset.view;
      else if (button.dataset.subject) { subject=button.dataset.subject; filled=false; rotated=false; }
      else if (button.dataset.action === 'rotate') rotated = !rotated;
      else if (button.dataset.action === 'fill') filled = true;
      render(true);
      if (button.hidden) find('[data-view="'+view+'"]').focus({preventScroll:true});
    };
    const port = find('.cmp-pan');
    let drag;
    port.onpointerdown = e=>{
      if (e.pointerType !== 'mouse' || e.button || !e.isPrimary) return;
      drag = {x:e.clientX,y:e.clientY,left:port.scrollLeft,top:port.scrollTop};
      port.setPointerCapture(e.pointerId);
    };
    port.onpointermove = e=>{
      if (drag) port.scrollTo(drag.left+drag.x-e.clientX,drag.top+drag.y-e.clientY);
    };
    port.onlostpointercapture = ()=>{drag=null;};
    window.addEventListener('keydown',keyboard,true);
    ['focus','storage','resize','pageshow'].forEach(type=>window.addEventListener(type,resize));
    render(true);
    find('.cmp-title').focus({preventScroll:true});
  }

  function close() {
    stopAnimation();
    window.removeEventListener('keydown',keyboard,true);
    ['focus','storage','resize','pageshow'].forEach(type=>window.removeEventListener(type,resize));
    if (root) { root.hidden=true; root.onclick=null; root.replaceChildren(); }
    model = null;
  }
  window.ExhibitComparison = {open,close,resize};
})();
