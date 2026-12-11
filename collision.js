

/* Convex footprints in millimetres. A shared edge or tangent point is legal. */

(function (host) {

  'use strict';

  const radians = Math.PI / 180;

  const fullTurn = 2*Math.PI;

  const dot = (a,b) => a.x*b.x+a.y*b.y;

  const difference = (a,b) => ({x:a.x-b.x,y:a.y-b.y});

  const length = v => Math.hypot(v.x,v.y);

  const axes = body => [[body.u,body.a],[body.v,body.b]];

  const clamp = (x,lo,hi) => Math.max(lo,Math.min(hi,x));



  function rotateVector(v,c,s) {return {x:v.x*c-v.y*s,y:v.x*s+v.y*c};}

  function body(p) {

    const spec=host.ScaleGameData?.items?.[p.id];

    const w=p.w??spec?.w, h=p.h??spec?.h, kind=p.shape??spec?.shape, angle=p.angle??0;

    if(![p.x,p.y,w,h,angle].every(Number.isFinite) || w<=0 || h<=0 ||

       !['circle','rect','rectangle'].includes(kind))throw new RangeError('物件需要有效的圆或矩形尺寸及位置。');

    const circle=kind==='circle', a=w/2, b=h/2, theta=(angle%360)*radians;

    const c=Math.cos(theta),s=Math.sin(theta);

    return {x:p.x,y:p.y,a,b,u:{x:c,y:s},v:{x:-s,y:c},circle,radius:circle?a:Math.hypot(a,b)};

  }

  function obstacles(piece,others) {

    return others.filter(p=>p!==piece && !(piece.uid!=null && p.uid===piece.uid)).map(body);

  }

  function corners(b) {

    return [[1,1],[1,-1],[-1,-1],[-1,1]].map(([sx,sy])=>

      ({x:sx*b.a*b.u.x+sy*b.b*b.v.x,y:sx*b.a*b.u.y+sy*b.b*b.v.y}));

  }

  function projection(b,axis) {return b.a*Math.abs(dot(b.u,axis))+b.b*Math.abs(dot(b.v,axis));}

  function closestOffset(circle,rect) {

    const d=difference(circle,rect), x=dot(d,rect.u), y=dot(d,rect.v);

    const dx=x-clamp(x,-rect.a,rect.a),dy=y-clamp(y,-rect.b,rect.b);

    return {x:dx*rect.u.x+dy*rect.v.x,y:dx*rect.u.y+dy*rect.v.y};

  }

  function intersects(a,b) {

    // This is a rounding allowance for the projections, relative to the shapes'

    // size. There is no clearance margin in physical units.

    const epsilon=8*Number.EPSILON*Math.max(a.radius,b.radius);

    const d=difference(a,b);

    if(length(d)>=a.radius+b.radius-epsilon)return false;

    if(a.circle && b.circle)return true;

    if(a.circle || b.circle){

      const circle=a.circle?a:b,rect=a.circle?b:a;

      return length(closestOffset(circle,rect))<circle.a-epsilon;

    }

    for(const axis of [a.u,a.v,b.u,b.v]){

      if(Math.abs(dot(d,axis))>=projection(a,axis)+projection(b,axis)-epsilon)return false;

    }

    return true;

  }

  function collides(piece,others) {

    const a=body(piece);

    return obstacles(piece,others).some(b=>intersects(a,b));

  }



  // Every change between disjoint and penetrating footprints occurs at a feature

  // contact. Test open intervals between analytic contacts, rather than sampling

  // the path in steps: an entire thin obstacle can fit between two such steps.

  function lastFree(lo,hi,overlap) {

    while(true) {

      const mid=lo+(hi-lo)/2;

      if(mid===lo||mid===hi)return lo;

      if(overlap(mid))hi=mid;else lo=mid;

    }

  }

  function firstEntry(events,end,overlap) {

    if(overlap(0))return 0;

    const cuts=events.filter(t=>t>0 && t<end).sort((a,b)=>a-b);

    cuts.push(end);

    let start=0,knownFree=0;

    for(const next of cuts){

      if(next<=start)continue;

      const mid=start+(next-start)/2;

      if(overlap(mid))return overlap(start)?lastFree(knownFree,start,overlap):start;

      knownFree=mid;start=next;

    }

    return overlap(end)?lastFree(knownFree,end,overlap):Infinity;

  }

  function lineCrossings(events,position,speed,halfWidth) {

    if(!speed)return;

    events.push((-halfWidth-position)/speed,(halfWidth-position)/speed);

  }

  function diskCrossings(events,d,travel,radius) {

    const distance=length(travel), ux=travel.x/distance,uy=travel.y/distance;

    const along=d.x*ux+d.y*uy,perp=Math.abs(d.y*ux-d.x*uy);

    if(perp>radius)return;

    const offset=Math.sqrt((radius-perp)*(radius+perp));

    events.push((-along-offset)/distance,(-along+offset)/distance);

  }

  function moved(a,travel,t) {return {...a,x:a.x+travel.x*t,y:a.y+travel.y*t};}

  function translationEntry(a,b,travel) {

    const d=difference(a,b);

    const t=clamp(-dot(d,travel)/dot(travel,travel),0,1);

    if(Math.hypot(d.x+travel.x*t,d.y+travel.y*t)>a.radius+b.radius)return Infinity;

    const events=[];

    if(a.circle&&b.circle)diskCrossings(events,d,travel,a.a+b.a);

    else if(!a.circle&&!b.circle){

      for(const axis of [a.u,a.v,b.u,b.v])

        lineCrossings(events,dot(d,axis),dot(travel,axis),projection(a,axis)+projection(b,axis));

    }else{

      // In the rectangle's local frame the circle centre travels through a

      // rounded rectangle: four straight offsets and four circular corner arcs.

      const rect=a.circle?b:a, circle=a.circle?a:b;

      const offset=difference(circle,rect),sign=a.circle?1:-1;

      const start={x:dot(offset,rect.u),y:dot(offset,rect.v)};

      const v={x:sign*dot(travel,rect.u),y:sign*dot(travel,rect.v)};

      lineCrossings(events,start.x,v.x,rect.a+circle.a);

      lineCrossings(events,start.y,v.y,rect.b+circle.a);

      for(const x of [-rect.a,rect.a])for(const y of [-rect.b,rect.b])

        diskCrossings(events,{x:start.x-x,y:start.y-y},v,circle.a);

    }

    return firstEntry(events,1,t=>intersects(moved(a,travel,t),b));

  }

  function sweep(a,travel,blocking,limits) {

    let fraction=1,hit=null,wall=null;

    for(const other of blocking){

      const entry=translationEntry(a,other,travel);

      if(entry<fraction){fraction=entry;hit=other;}

    }

    if(limits)for(const axis of ['x','y']){

      const speed=travel[axis];

      if(!speed)continue;

      const sign=Math.sign(speed),edge=sign*limits[axis];

      if(sign*(a[axis]+speed-edge)<=0)continue;

      const entry=clamp((edge-a[axis])/speed,0,1);

      if(entry<=fraction){

        fraction=entry;hit=null;

        wall=axis==='x'?{x:-sign,y:0}:{x:0,y:-sign};

      }

    }

    return {fraction,hit,wall};

  }

  function normalAt(a,b) {

    let n;

    if(a.circle&&b.circle)n=difference(a,b);

    else if(a.circle||b.circle){

      n=a.circle?closestOffset(a,b):closestOffset(b,a);

      if(b.circle)n={x:-n.x,y:-n.y};

    }

    else{

      const d=difference(a,b);

      let nearest=Infinity;

      for(const axis of [a.u,a.v,b.u,b.v]){

        const gap=Math.abs(projection(a,axis)+projection(b,axis)-Math.abs(dot(d,axis)));

        if(gap<nearest){nearest=gap;n=dot(d,axis)>=0?axis:{x:-axis.x,y:-axis.y};}

      }

    }

    const len=length(n);

    return len?{x:n.x/len,y:n.y/len}:null;

  }

  function insideLimits(p,limits) {

    return !limits || (Math.abs(p.x)<=limits.x && Math.abs(p.y)<=limits.y);

  }

  // Old saved poses may already be inside by a rounding error. Only release a

  // point if a machine-scale step along the user's outward motion clears every

  // contact. A real overlap or inward move is never treated as an escape.

  function releaseRoundoff(a,travel,blocking,limits) {

    const overlaps=blocking.filter(b=>intersects(a,b));

    if(!overlaps.length)return a;

    const distance=length(travel),scale=Math.max(a.radius,Math.abs(a.x),Math.abs(a.y),...overlaps.map(b=>b.radius));

    if(overlaps.some(b=>{const n=normalAt(a,b);return !n||dot(n,travel)<=0;}))return null;

    const release=moved(a,travel,Math.min(1,64*Number.EPSILON*scale/distance));

    if(!insideLimits(release,limits)||blocking.some(b=>intersects(release,b)))return null;

    const step=difference(release,a);

    if(blocking.some(b=>!overlaps.includes(b)&&translationEntry(a,b,step)<1))return null;

    return release;

  }

  function verifiedEnd(a,travel,fraction,desired,blocking,limits) {

    const blocked=p=>!insideLimits(p,limits)||blocking.some(b=>intersects(p,b));

    // a+(to-a) and to can differ by floating-point rounding. Whichever pose

    // is returned must be the pose that was actually checked.

    if(fraction===1&&desired&&!blocked({...a,x:desired.x,y:desired.y}))

      return {...a,x:desired.x,y:desired.y};

    const end=moved(a,travel,fraction);

    return !blocked(end)?end:moved(a,travel,lastFree(0,fraction,t=>blocked(moved(a,travel,t))));

  }

  function slideVector(request,normal) {

    const inward=dot(request,normal);

    const v={x:request.x-inward*normal.x,y:request.y-inward*normal.y};

    const epsilon=16*Number.EPSILON*length(request);

    let scale=1;

    // A diagonal contact must not invent a sideways motion. Scale the entire

    // tangent together so its direction stays legal and neither component can

    // exceed or reverse the user's remaining pointer movement on that axis.

    for(const k of ['x','y']){

      if(Math.abs(v[k])<=epsilon){v[k]=0;continue;}

      scale=Math.min(scale,Math.max(0,request[k]/v[k]));

    }

    return {x:v.x*scale,y:v.y*scale};

  }

  function limitMove(piece,to,others,{slide=false,limits=null}={}) {

    if(!Number.isFinite(to.x)||!Number.isFinite(to.y))throw new RangeError('移动终点需要有效的坐标。');

    if(limits&&(!Number.isFinite(limits.x)||!Number.isFinite(limits.y)||limits.x<0||limits.y<0))

      throw new RangeError('画布中心边界需为有效的非负长度。');

    const a=body(piece),blocking=obstacles(piece,others),requested=difference(to,a);

    if(!length(requested))return {x:a.x,y:a.y};

    let start=releaseRoundoff(a,requested,blocking,limits);

    if(!start)return {x:a.x,y:a.y};

    let travel=difference(to,start);

    // Follow consecutive contacts (including board edges). Two nonparallel

    // faces reached at the exact same point have no further tangent in common.

    let previousStationaryNormal=null;

    for(let i=0;i<2*blocking.length+5 && length(travel)>0;i++){

      const {fraction,hit,wall}=sweep(start,travel,blocking,limits);

      const end=verifiedEnd(start,travel,fraction,i===0?to:null,blocking,limits);

      const n=wall||(hit&&normalAt(end,hit));

      const stationary=start.x===end.x && start.y===end.y;

      start=end;

      if(!slide||!n||fraction===1)break;

      if(stationary && previousStationaryNormal)break;

      previousStationaryNormal=stationary?n:null;

      travel=slideVector({x:travel.x*(1-fraction),y:travel.y*(1-fraction)},n);

    }

    return {x:start.x,y:start.y};

  }



  // Solve fixed · R(direction * t) rotating = value for all angles in one turn.

  function angleCrossings(events,fixed,rotating,value,direction) {

    const c=dot(fixed,rotating),s=direction*(fixed.y*rotating.x-fixed.x*rotating.y);

    const magnitude=Math.hypot(c,s);

    if(!magnitude || Math.abs(value)>magnitude*(1+4*Number.EPSILON))return;

    const phase=Math.atan2(s,c),offset=Math.acos(clamp(value/magnitude,-1,1));

    for(let t of [phase-offset,phase+offset]){

      if(t<0)t+=fullTurn;

      events.push(t);

    }

  }

  function rotationEntry(a,b,direction,span) {

    const d=difference(b,a);

    if(length(d)>a.radius+b.radius)return Infinity;

    const events=[],vertices=corners(a);

    if(b.circle){

      // Circle centre reaches an offset edge or touches a rotating vertex.

      for(const [axis,half] of axes(a))for(const sign of [-1,1])

        angleCrossings(events,d,axis,sign*(half+b.a),direction);

      for(const vertex of vertices)

        angleCrossings(events,d,vertex,(dot(d,d)+dot(vertex,vertex)-b.a*b.a)/2,direction);

    }else{

      // First contact is a vertex on a side, of either rectangle.

      for(const vertex of vertices)for(const [axis,half] of axes(b))for(const sign of [-1,1])

        angleCrossings(events,axis,vertex,dot(axis,d)+sign*half,direction);

      for(const corner of corners(b)){

        const vertex={x:d.x+corner.x,y:d.y+corner.y};

        for(const [axis,half] of axes(a))for(const sign of [-1,1])

          angleCrossings(events,vertex,axis,sign*half,direction);

      }

    }

    return firstEntry(events,span,t=>{

      const c=Math.cos(t),s=direction*Math.sin(t);

      return intersects({...a,u:rotateVector(a.u,c,s),v:rotateVector(a.v,c,s)},b);

    });

  }

  function limitTurn(piece,delta,others) {

    if(!Number.isFinite(delta))throw new RangeError('旋转角度需要是有效数字。');

    const a=body(piece),blocking=obstacles(piece,others);

    if(!delta||blocking.some(b=>intersects(a,b)))return 0;

    if(a.circle)return delta;

    const span=Math.min(Math.abs(delta),360)*radians, direction=Math.sign(delta);

    let first=Infinity;

    for(const b of blocking)first=Math.min(first,rotationEntry(a,b,direction,span));

    const magnitude=Number.isFinite(first)?first/radians:Math.abs(delta);

    // Adding a signed delta to stored degrees and wrapping to [0,360) may

    // round differently from composing two sin/cos rotations at a contact.

    // Check both representations the caller can persist.

    function blockedAfterRounding(part) {

      const angle=(piece.angle??0)+direction*part;

      const raw=body({...piece,angle}), wrapped=body({...piece,angle:((angle%360)+360)%360});

      return blocking.some(b=>intersects(raw,b)||intersects(wrapped,b));

    }

    return direction*(blockedAfterRounding(magnitude)?lastFree(0,magnitude,blockedAfterRounding):magnitude);

  }

  const api=Object.freeze({collides,limitMove,limitTurn});

  host.PuzzleCollision=api;

  if(typeof module!=='undefined'&&module.exports)module.exports=api;

})(typeof window==='undefined'?globalThis:window);
