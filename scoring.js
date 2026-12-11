

/* Shape dimensions and centre coordinates are in millimetres; angles are degrees. */

(function (global) {

  'use strict';



  const weights = Object.freeze({length: 0.35, width: 0.35, area: 0.25, shape: 0.05});

  const sensitivity = 1.5;

  const radians = Math.PI / 180;

  const isRound = shape => shape === 'circle' || shape === 'ellipse';

  const unit = value => Math.min(1, Math.max(0, value));

  const ratio = (a, b) => Math.min(a, b) / Math.max(a, b);

  const gaussOffset = Math.sqrt(3 / 5);

  const emptyResult = () => ({percent: 0, components: {length: 0, width: 0, area: 0, shape: 0}});



  function positiveDimensions(item) {

    return item && Number.isFinite(item.w) && item.w > 0 && Number.isFinite(item.h) && item.h > 0;

  }



  function geometry(piece, reference, targetAngle) {

    const a = piece.w / 2, b = piece.h / 2;

    // Subtract a common origin before rotating, to keep the math translation-invariant.

    const dx = piece.x - reference.x, dy = piece.y - reference.y;

    const targetCos = Math.cos(targetAngle), targetSin = Math.sin(targetAngle);

    const x = dx * targetCos + dy * targetSin, y = dy * targetCos - dx * targetSin;

    const angle = (piece.angle || 0) * radians - targetAngle;

    const snapZero = value => Math.abs(value) < 1e-14 ? 0 : value;

    const c = snapZero(Math.cos(angle)), s = snapZero(Math.sin(angle));

    if (isRound(piece.shape)) {

      const rx = Math.hypot(a * c, b * s), ry = Math.hypot(a * s, b * c);

      return {

        left: x - rx, right: x + rx, top: y - ry, bottom: y + ry,

        cuts: [x - rx, x + rx],

        slice(at) {

          const offset = at - x, t = offset / rx;

          if (Math.abs(t) >= 1) return null;

          const middle = y + (a*a - b*b) * c * s * offset / (rx*rx);

          const half = (a*b / rx) * Math.sqrt(Math.max(0, 1 - t*t));

          return [middle - half, middle + half];

        }

      };

    }



    const corners = [[-a,-b],[a,-b],[a,b],[-a,b]].map(([u,v]) => [x+u*c-v*s,y+u*s+v*c]);

    const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);

    const edges = corners.map((p,i) => [p,corners[(i+1)%4]]).filter(([p,q]) => p[0] !== q[0])

      .map(([p,q]) => ({min: Math.min(p[0],q[0]), max: Math.max(p[0],q[0]), x: p[0], y: p[1],

        slope: (q[1]-p[1])/(q[0]-p[0])}));

    return {

      left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys),

      cuts: xs,

      slice(at) {

        let low = Infinity, high = -Infinity;

        for (const edge of edges) {

          if (at < edge.min || at > edge.max) continue;

          const v = edge.y + (at-edge.x)*edge.slope;

          low = Math.min(low,v); high = Math.max(high,v);

        }

        return high > low ? [low,high] : null;

      }

    };

  }



  // Integrate vertical slices. Merge their intervals before measuring filled area.

  // All dimensions in the integrals are normalized by the assembly's bounding box.

  function areas(pieces, bounds, roundTarget) {

    const {left, top, width, height} = bounds;

    const cuts = new Set([0, 1]);

    for (const piece of pieces) {

      for (const x of piece.cuts) cuts.add(unit((x-left)/width));

    }

    const ordered = [...cuts].sort((a,b) => a-b);

    function slice(u) {

      const x = left + u*width, intervals = [];

      for (const piece of pieces) {

        if (x <= piece.left || x >= piece.right) continue;

        const span = piece.slice(x);

        if (span) intervals.push(span);

      }

      intervals.sort((a,b) => a[0]-b[0]);

      const half = roundTarget ? Math.sqrt(Math.max(0,u*(1-u))) : 0.5;

      const targetLow = top + (0.5-half)*height, targetHigh = top + (0.5+half)*height;

      let occupied = 0, common = 0, low = 0, high = 0, started = false;

      for (const [a,b] of intervals) {

        if (started && a <= high) { high = Math.max(high,b); continue; }

        if (started) {

          occupied += high-low;

          common += Math.max(0,Math.min(high,targetHigh)-Math.max(low,targetLow));

        }

        low = a; high = b; started = true;

      }

      if (started) {

        occupied += high-low;

        common += Math.max(0,Math.min(high,targetHigh)-Math.max(low,targetLow));

      }

      return [occupied/height,common/height];

    }



    let occupied = 0, common = 0;

    for (let i=1; i<ordered.length; i++) {

      const start = ordered[i-1], length = ordered[i]-start;

      if (length <= Number.EPSILON) continue;

      // Split at every silhouette corner/extremum, including very narrow pieces.

      // Subdivide long spans to resolve crossings between different silhouettes.

      const count = Math.max(1,Math.ceil(length*384)), step = length/count;

      for (let j=0;j<count;j++) {

        const mid = start+(j+0.5)*step, offset = gaussOffset*step/2;

        const a = slice(mid-offset), b = slice(mid), c = slice(mid+offset);

        occupied += step*(5*a[0]+8*b[0]+5*c[0])/18;

        common += step*(5*a[1]+8*b[1]+5*c[1])/18;

      }

    }

    return {occupied: unit(occupied), common: unit(common)};

  }



  function evaluate(target, pieces) {

    if (!positiveDimensions(target)) throw new RangeError('目标的长和宽需要是正数。');

    if (!Array.isArray(pieces)) throw new TypeError('拼搭物件需要是数组。');

    if (!pieces.length) return emptyResult();

    for (const p of pieces) {

      if (!positiveDimensions(p) || !Number.isFinite(p.x) || !Number.isFinite(p.y) ||

          (p.angle != null && !Number.isFinite(p.angle))) {

        throw new RangeError('拼搭物件的尺寸、坐标或角度无效。');

      }

    }

    const piecesGeometry = pieces.map(p => geometry(p,pieces[0],(target.angle || 0)*radians));

    let left=Infinity, right=-Infinity, top=Infinity, bottom=-Infinity;

    for (const p of piecesGeometry) {

      left=Math.min(left,p.left); right=Math.max(right,p.right);

      top=Math.min(top,p.top); bottom=Math.max(bottom,p.bottom);

    }

    const width=right-left, height=bottom-top, round=isRound(target.shape);

    const {occupied,common} = areas(piecesGeometry,{left,top,width,height},round);

    const targetFill = round ? Math.PI/4 : 1;

    const assemblyArea = occupied*width*height;

    const targetArea = targetFill*target.w*target.h;

    const components = {

      length: ratio(Math.max(width,height),Math.max(target.w,target.h)),

      width: ratio(Math.min(width,height),Math.min(target.w,target.h)),

      area: ratio(assemblyArea,targetArea),

      shape: unit(common/(occupied+targetFill-common))

    };

    // Remove integration noise in an otherwise exact match (e.g. two identical discs).

    for (const key of Object.keys(components)) {

      if (Math.abs(components[key]-1)<1e-6) components[key]=1;

    }

    const similarity = Object.entries(weights).reduce((s,[key,w]) => s*Math.pow(components[key],w),1);

    const angle = (target.angle || 0)*radians;

    const centerX = left+width/2, centerY = top+height/2;

    return {

      percent: Math.round(Math.pow(unit(similarity),sensitivity)*1000)/10,

      components,

      measurements: {

        assembly: {

          width, height, area: assemblyArea,

          x: pieces[0].x+centerX*Math.cos(angle)-centerY*Math.sin(angle),

          y: pieces[0].y+centerX*Math.sin(angle)+centerY*Math.cos(angle)

        },

        target: {width:target.w,height:target.h,area:targetArea}

      }

    };

  }



  global.PuzzleScoring = Object.freeze({evaluate, weights});

})(typeof window === 'undefined' ? globalThis : window);
