/* Legal drop poses in the box's own millimetre coordinates, centred at (0,0). */
(() => {
  'use strict';
  const {items} = window.ScaleGameData;
  const {collides, limitMove} = window.PuzzleCollision;
  const {findFree} = window.PuzzlePlacement;
  const clamp = (v, half) => Math.max(-half, Math.min(half, v));
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);

  function footprint(p) {
    const {w,h,shape} = items[p.id];
    const rad = (p.angle || 0) * Math.PI/180;
    const c = Math.cos(rad), s = Math.sin(rad);
    if (shape === 'circle') return {x:w/2,y:w/2,r:w/2};
    const a = w/2, b = h/2;
    return {x:a*Math.abs(c)+b*Math.abs(s), y:b*Math.abs(c)+a*Math.abs(s), a,b,c,s};
  }

  // In the rectangle's local axes the farthest corner lies in the quadrant
  // of the centre. Project that corner onto the inner rim of the round sign.
  function clipRound(p, f, radius) {
    if (f.r) {
      const len = Math.hypot(p.x,p.y), k = len ? Math.min(1,(radius-f.r)/len) : 1;
      return {x:p.x*k,y:p.y*k};
    }
    const u = p.x*f.c+p.y*f.s, v = p.y*f.c-p.x*f.s;
    const x = Math.abs(u)+f.a, y = Math.abs(v)+f.b;
    const k = radius/Math.hypot(x,y);
    if (k>=1) return {x:p.x,y:p.y};
    const a = Math.sign(u) * Math.max(0, Math.min(x*k, Math.sqrt(radius**2-f.b**2)) - f.a);
    const b = Math.sign(v) * Math.max(0, Math.min(y*k, Math.sqrt(radius**2-f.a**2)) - f.b);
    return {x:a*f.c-b*f.s, y:a*f.s+b*f.c};
  }

  function limits(t, f) {
    const x = t.w/2-f.x, y = t.h/2-f.y;
    // A settled, tilted rectangle can touch both walls within the solver's
    // contact tolerance. It must remain grabbable in that orientation.
    if (Math.min(x,y)<-t.h*.00004 || (t.shape==='circle' && !f.r && Math.hypot(f.a,f.b)>t.w/2+1e-8)) return null;
    return {x:Math.max(0,x),y:Math.max(0,y)};
  }

  function clip(t, f, box, p) {
    return t.shape==='circle' ? clipRound(p,f,t.w/2) : {x:clamp(p.x,box.x),y:clamp(p.y,box.y)};
  }

  // Allow only the sub-millimetre contact slop of resting physics bodies.
  // Search the exact dimensions first, so exact paper joins remain exact.
  function softened(others, epsilon) {
    return others.map(p => ({...p,w:items[p.id].w-2*epsilon,h:items[p.id].h-2*epsilon}));
  }

  function valid(t, p, others) {
    const f = footprint(p), epsilon = t.h*0.00004;
    if (t.shape==='circle') {
      if (!limits(t,f) || distance(clipRound(p,f,t.w/2),p)>epsilon) return false;
    } else if (Math.abs(p.x)+f.x>t.w/2+epsilon || Math.abs(p.y)+f.y>t.h/2+epsilon) return false;
    const fixed = others.filter(q=>q!==p);
    return !collides(p,fixed) || !collides(p,softened(fixed,epsilon));
  }

  // Prefer a clear fall over immediately stacking on the leftmost piece.
  // Include edge contacts so a slot the exact width of an A4 is reachable.
  function topDrop(p, f, box, fixed) {
    const xs = new Set([-box.x,box.x,0]);
    for (const q of fixed) {
      const gap = footprint(q).x + f.x;
      xs.add(clamp(q.x+gap,box.x));
      xs.add(clamp(q.x-gap,box.x));
    }
    let best = null, longest = -1;
    for (const x of [...xs].sort((a,b)=>a-b)) {
      const start = {...p,x,y:-box.y};
      if (collides(start,fixed)) continue;
      const {y} = limitMove(start,{x,y:box.y},fixed);
      if (y>=box.y-1e-8) return start;
      if (y+box.y>longest+1e-8) { best = start; longest = y+box.y; }
    }
    return best;
  }

  function nearby(start, fixed, box, reach) {
    // A crowded tray of coins can create thousands of irrelevant edge pairs.
    // A subset already gives a lower bound on how far a drag would have to snap.
    if (Number.isFinite(reach) && fixed.length>4) {
      fixed = fixed.slice().sort((a,b)=>distance(a,start)-distance(b,start));
      for (let n=4; n<fixed.length; n*=2) {
        const point = findFree(start,fixed.slice(0,n),box);
        if (!point || distance(point,start)>reach+1e-8) return null;
        if (!collides({...start,...point},fixed.slice(n))) return point;
      }
    }
    return findFree(start,fixed,box);
  }

  function locate(t, p, fixed, mode) {
    const f = footprint(p), box = limits(t,f);
    if (!box) return null;
    const auto = mode==='auto', round = t.shape==='circle';
    const start = clip(t,f,box,auto ? {x:round ? 0 : -box.x,y:-box.y} : p);
    const reach = mode==='drag' ? Math.max(Math.min(t.w,t.h)*.06,Math.min(f.x,f.y)) : Infinity;
    if (auto && !round) {
      const drop = topDrop(p,f,box,fixed);
      if (drop) return drop;
    }
    if (!collides({...p,...start},fixed)) return start;
    const free = nearby({...p,...start},fixed,box,reach);
    if (!free || distance(free,start)>reach+1e-8) return null;
    if (!round) return free;

    // An enclosing rectangle can offer a point in a corner outside the sign.
    // Check the projection and nearby alternatives against the actual arc.
    let best = null, nearest = reach+1e-8;
    const offer = q => {
      const pos = clipRound(q,f,t.w/2), d = distance(pos,start);
      if (d<nearest && !collides({...p,...pos},fixed)) { best=pos; nearest=d; }
    };
    offer(free);
    for (let i=0; i<72; ++i) {
      const angle = i*Math.PI/36;
      offer({x:t.w*Math.cos(angle),y:t.w*Math.sin(angle)});
    }
    return best;
  }

  function find(t, p, others, mode='auto') {
    if (mode==='drag') {
      const margin = .08*Math.min(t.w,t.h);
      if (t.shape==='circle' ? Math.hypot(p.x,p.y)>t.w/2+margin :
        Math.abs(p.x)>t.w/2+margin || Math.abs(p.y)>t.h/2+margin) return null;
    }
    const fixed = others.filter(q=>q!==p && (p.uid==null || q.uid!==p.uid));
    const angles = [p.angle||0];
    if (mode!=='turn' && items[p.id].shape!=='circle' && (mode==='auto'||!limits(t,footprint(p)))) {
      angles.push((angles[0]+90)%360);
    }
    for (const angle of angles) {
      const moving = {...p,angle};
      const pos = locate(t,moving,fixed,mode) ||
        (fixed.length && locate(t,moving,softened(fixed,t.h*.00004),mode));
      if (pos) return {x:pos.x || 0,y:pos.y || 0,angle};
    }
    return null;
  }

  window.BoxFit = Object.freeze({find,valid});
})();
