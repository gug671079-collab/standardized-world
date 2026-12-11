

/* Place a fixed-orientation footprint in millimetres. Boundary contact is legal. */

(function (host) {

  'use strict';

  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

  const cross = (a, b) => a.x*b.y - a.y*b.x;

  const dot = (a, b) => a.x*b.x + a.y*b.y;

  const minus = (a, b) => ({x:a.x-b.x, y:a.y-b.y});

  const sum = (a, b) => ({x:a.x+b.x, y:a.y+b.y});

  const along = (p, v, t) => ({x:p.x+t*v.x, y:p.y+t*v.y});



  function footprint(piece) {

    const spec=host.ScaleGameData?.items?.[piece.id];

    const w=piece.w??spec?.w, h=piece.h??spec?.h;

    if((piece.shape??spec?.shape)==='circle')return {vertices:[{x:0,y:0}], radius:w/2};

    const angle=(piece.angle??0)*Math.PI/180, c=Math.cos(angle), s=Math.sin(angle);

    const vertices=[[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]]

      .map(([x,y])=>({x:c*x-s*y,y:s*x+c*y}));

    return {vertices,radius:0};

  }

  function hull(points) {

    const sorted=points.sort((a,b)=>a.x-b.x||a.y-b.y);

    function half(list) {

      const chain=[];

      for(const p of list){

        while(chain.length>=2){

          const a=chain[chain.length-2], b=chain[chain.length-1];

          if(cross(minus(b,a),minus(p,a))>0)break;

          chain.pop();

        }

        chain.push(p);

      }

      chain.pop();

      return chain;

    }

    return half(sorted).concat(half(sorted.reverse()));

  }

  function segment(a,b,owner) {

    return {a,b,owner,loX:Math.min(a.x,b.x),hiX:Math.max(a.x,b.x),loY:Math.min(a.y,b.y),hiY:Math.max(a.y,b.y)};

  }

  function circle(c,r,owner) {

    return {c,r,owner,loX:c.x-r,hiX:c.x+r,loY:c.y-r,hiY:c.y+r};

  }

  // Grow each obstacle by the moving footprint. Both supported shapes are

  // centrally symmetric, so reflection leaves its rotated footprint unchanged.

  function contactEdges(moving,obstacle,owner) {

    const fixed=footprint(obstacle),radius=fixed.radius+moving.radius;

    if(fixed.radius && moving.radius)return [circle(obstacle,radius,owner)];

    const local=fixed.radius?moving.vertices:moving.radius?fixed.vertices:

      hull(fixed.vertices.flatMap(a=>moving.vertices.map(b=>sum(a,b))));

    const vertices=local.map(p=>sum(obstacle,p)), edges=[];

    for(let i=0;i<vertices.length;i++){

      const a=vertices[i],b=vertices[(i+1)%vertices.length],v=minus(b,a),len=Math.hypot(v.x,v.y);

      if(!len)continue;

      const offset={x:v.y*radius/len,y:-v.x*radius/len};

      edges.push(segment(sum(a,offset),sum(b,offset),owner));

      // The rounded corner occupies an arc of this circle. The collision oracle

      // discards candidates on the rest of the circle, inside the forbidden set.

      if(radius)edges.push(circle(a,radius,owner));

    }

    return edges;

  }

  function closest(edge,wanted,offer) {

    if(edge.r){

      const d=minus(wanted,edge.c),len=Math.hypot(d.x,d.y);

      offer(len?along(edge.c,d,edge.r/len):{x:edge.c.x+edge.r,y:edge.c.y});

    }else{

      const v=minus(edge.b,edge.a),den=dot(v,v);

      offer(edge.a);offer(edge.b);

      if(den)offer(along(edge.a,v,clamp(dot(minus(wanted,edge.a),v)/den,0,1)));

    }

  }

  function intersections(a,b,offer,eps) {

    if(a.hiX+eps<b.loX||b.hiX+eps<a.loX||a.hiY+eps<b.loY||b.hiY+eps<a.loY)return;

    if(a.r&&b.r){

      const v=minus(b.c,a.c),d=Math.hypot(v.x,v.y);

      if(!d||d>a.r+b.r+eps||d<Math.abs(a.r-b.r)-eps)return;

      const mid=(d+(a.r-b.r)*(a.r+b.r)/d)/2;

      const h=Math.sqrt(Math.max(0,(a.r-mid)*(a.r+mid)));

      const u={x:v.x/d,y:v.y/d},normal={x:-u.y,y:u.x},base=along(a.c,u,mid);

      offer(along(base,normal,h));offer(along(base,normal,-h));return;

    }

    if(a.r||b.r){

      const disk=a.r?a:b,line=a.r?b:a,v=minus(line.b,line.a),len=Math.hypot(v.x,v.y);

      if(!len)return;

      const u={x:v.x/len,y:v.y/len},to=minus(disk.c,line.a);

      const lateral=Math.abs(cross(u,to));

      if(lateral>disk.r+eps)return;

      const mid=dot(u,to),half=Math.sqrt(Math.max(0,(disk.r-lateral)*(disk.r+lateral)));

      for(const t of [mid-half,mid+half])if(t>=-eps&&t<=len+eps)offer(along(line.a,u,clamp(t,0,len)));

      return;

    }

    const v=minus(a.b,a.a),w=minus(b.b,b.a),den=cross(v,w);

    // Parallel overlaps need only the endpoints and the closest projections.

    if(!den)return;

    const q=minus(b.a,a.a),t=cross(q,w)/den,u=cross(q,v)/den;

    if(t>=0&&t<=1&&u>=0&&u<=1)offer(along(a.a,v,t));

  }

  function findFree(piece,blockers,limits) {

    const {x,y}=limits;

    if(![x,y,piece.x,piece.y].every(Number.isFinite)||x<0||y<0)return null;

    const testing=blockers.filter(b=>b!==piece && !(piece.uid!=null&&b.uid===piece.uid));

    const inside=p=>({x:clamp(p.x,-x,x),y:clamp(p.y,-y,y)});

    const start=inside(piece);

    if(!host.PuzzleCollision.collides({...piece,...start},testing))return start;

    const moving=footprint(piece),bounds=[{x:-x,y:-y},{x,y:-y},{x,y},{x:-x,y}];

    const edges=bounds.map((p,i)=>segment(p,bounds[(i+1)%4],-1)),regions=[];

    for(let i=0;i<testing.length;i++){

      const boundary=contactEdges(moving,testing[i],i);

      edges.push(...boundary);

      regions.push({piece:testing[i],loX:Math.min(...boundary.map(e=>e.loX)),hiX:Math.max(...boundary.map(e=>e.hiX)),

        loY:Math.min(...boundary.map(e=>e.loY)),hiY:Math.max(...boundary.map(e=>e.hiY))});

    }

    const eps=32*Number.EPSILON*Math.max(1,x,y,Math.abs(piece.x),Math.abs(piece.y));

    const visited=new Map();

    let best=null,bestDistance=Infinity;

    function attempt(p) {

      const pos=inside(p),dx=pos.x-piece.x,dy=pos.y-piece.y,distance=dx*dx+dy*dy;

      if(distance>=bestDistance)return true;

      // Large restored layouts contain many identical edge intersections. Each

      // distinct centre needs only one narrow-phase test, against nearby pieces.

      const key=pos.x+','+pos.y;

      let blocked=visited.get(key);

      if(blocked===undefined){

        const close=regions.filter(b=>pos.x>=b.loX-eps&&pos.x<=b.hiX+eps&&pos.y>=b.loY-eps&&pos.y<=b.hiY+eps);

        blocked=host.PuzzleCollision.collides({...piece,...pos},close.map(b=>b.piece));

        visited.set(key,blocked);

      }

      if(blocked)return false;

      bestDistance=distance;best=pos;return true;

    }

    function offer(p) {

      if(p.x < -x-eps || p.x > x+eps || p.y < -y-eps || p.y > y+eps)return;

      if(attempt(p))return;

      // At an exact tangency, fast trigonometry and the collision oracle may

      // round to opposite sides. Inspect its immediate floating-point vicinity.

      for(const dx of [-eps,0,eps])for(const dy of [-eps,0,eps]){

        if(dx||dy)attempt({x:p.x+dx,y:p.y+dy});

      }

    }

    // A nearest free point is either the requested point, a projection on an

    // exposed boundary, or where two boundaries meet (including the board).

    // This also finds zero-width gaps which a regular placement grid can miss.

    for(const edge of edges)closest(edge,piece,offer);

    for(let i=0;i<edges.length;i++)for(let j=0;j<i;j++){

      if(edges[i].owner!==edges[j].owner)intersections(edges[i],edges[j],offer,eps);

    }

    return best;

  }

  const api=Object.freeze({findFree});

  host.PuzzlePlacement=api;

  if(typeof module!=='undefined'&&module.exports)module.exports=api;

})(typeof window==='undefined'?globalThis:window);
