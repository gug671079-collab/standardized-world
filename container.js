/* Cutaway orthographic view. All lengths before projection are millimetres. */
(() => {
  "use strict";

  const scenes = new WeakMap();
  let serial = 0;

  function compose(svg, width, height, { unit, grid, box, layered }) {
    const { length: L, width: W, height: H } = box;
    const { w, h, rows } = grid;
    const depth = h * rows;
    const font = Math.min(40, Math.max(15, Math.min(width, height * 1.9) * .024));
    const left = (unit.z ? 1.9 : 1.35) * font;
    const roomX = Math.max(1, width - left - 1.9 * font);
    const roomY = Math.max(1, height - 2.6 * font);

    // Turn the box towards the viewer in a taller window. The same camera
    // is used before and after stacking, so the height can be compared.
    const tilt = .72, up = Math.sqrt(1 - tilt * tilt);
    let c, d, extentX, extentY;
    for (let angle = 12; angle <= 53; angle++) {
      c = Math.cos(angle * Math.PI / 180);
      d = Math.sin(angle * Math.PI / 180);
      extentX = c * L + d * W;
      extentY = (d * L + c * W) * tilt + H * up;
      if (extentX / extentY <= roomX / roomY) break;
    }
    const s = Math.min(roomX / extentX, roomY / extentY);
    const ox = left + (roomX - extentX * s) / 2;
    const oy = .55 * font + (roomY - extentY * s) / 2 + s * (W * c * tilt + H * up);
    const x = [s * c, s * d * tilt], y = [s * d, -s * c * tilt], z = [0, -s * up];
    const point = (a, b, h) => [ox + a * x[0] + b * y[0], oy + a * x[1] + b * y[1] + h * z[1]];
    const matrix = (a, b, origin) => `matrix(${a} ${b} ${origin})`;
    const top = (v, t = 0) => matrix(x, y, point(0, v, t));
    const front = (v, t = 0) => matrix(x, z, point(0, v, t));
    const end = (u, v = 0, t = 0) => matrix(y, z, point(u, v, t));
    const rect = (transform, w, h, fill) =>
      `<rect transform="${transform}" width="${w}" height="${h}" fill="${fill}"/>`;
    const id = "container-" + ++serial + "-";
    const fill = key => `url(#${id}${key})`;
    const pattern = (name, w, h, content) =>
      `<pattern id="${id + name}" patternUnits="userSpaceOnUse" width="${w}" height="${h}">${content}</pattern>`;

    function ruler(origin, axis, mm, side = 1) {
      const distance = mm * Math.hypot(...axis);
      if (distance < font * 3.4) return "";
      const angle = Math.atan2(axis[1], axis[0]) * 180 / Math.PI;
      const tick = font * .27, offset = font * 1.26 * side;
      return `<g transform="translate(${origin}) rotate(${angle}) translate(0 ${offset})">
        <path d="M0,-${tick}v${2*tick} M0,0H${distance} M${distance},-${tick}v${2*tick}"
          fill="none" stroke="#70695e" stroke-width="${Math.max(.8,font*.047)}"/>
        <text x="${distance / 2}" y="${font*.31}" text-anchor="middle"
          font-size="${font}" font-family="Times New Roman,serif" font-style="italic"
          fill="#36312a" stroke="var(--paper,#f7f5ee)" stroke-width="${font*.42}" stroke-linejoin="round"
          paint-order="stroke">${(mm/1000).toFixed(2)} m</text>
      </g>`;
    }

    function wall(transform, length, color) {
      return `<g transform="${transform}">
        <rect width="${length}" height="${H}" fill="${color}"/>
        <rect x="110" y="85" width="${length-220}" height="${H-170}" fill="${fill("ribs")}"/>
        <path d="M0,0V${H}H${length}V0" fill="none" stroke="#46423c" stroke-width="90"/>
      </g>`;
    }
    function casting(a,b,t) {
      return `<g transform="${matrix(x,y,point(a,b,t))}">
        <rect x="-84" y="-84" width="168" height="168" fill="#393630"/>
        <rect x="-48" y="-26" width="96" height="52" rx="26" fill="#c2baaa"/>
      </g>`;
    }
    const ribs = pattern("ribs", 310, H, `
      <rect width="144" height="${H}" fill="#fff" opacity=".32"/>
      <rect x="144" width="55" height="${H}" fill="#44382c" opacity=".1"/>`);

    const line = unit.shape === "line";
    const circle = unit.shape === "circle";
    const upright = unit.z > 0 && !line;
    const pixels = s * tilt * devicePixelRatio;
    const footprint = Math.min(w, line ? w : h) * pixels;
    const dots = circle && footprint >= 2.6;
    const pen = Math.max(.85, font * .052) / s;
    // When individual units fall below a few pixels, mark groups along
    // the axes instead of sampling a high-frequency grid into moiré bands.
    const group = (size, minimum = 3) => {
      let pitch = size;
      while (pitch > 0 && pitch * pixels < minimum) pitch *= 10;
      return pitch;
    };
    const seam = (a, b, alpha) =>
      `<path d="M0,${b}V0H${a}" fill="none" stroke="#ffeedc" stroke-width="${Math.min(pen*2,a*.44,b*.44)}" opacity="${alpha}"/>`;
    let tiles = "";
    if (line) {
      const pitch = group(w);
      tiles += pattern("units", pitch, 2000,
        `<rect width="${Math.min(pen*1.6,pitch*.3)}" height="2000" fill="#fff3dc"/>`);
    } else if (dots) {
      tiles += pattern("units", w, h, `
        <circle cx="${w/2}" cy="${h/2}" r="${w/2}" fill="#bd4b33"/>
        ${upright ? `<circle cx="${w/2}" cy="${h/2}" r="${w*.31}" fill="#dd7450"/>` : ""}
      `);
    } else {
      const a = group(w), b = group(h);
      tiles += pattern("units", a, b, seam(a, b, circle ? .18 : footprint < 7 ? .32 : .54));
    }
    if (upright) {
      const a = group(w), b = group(unit.z, 1.8);
      tiles += pattern("stack", a, b, `
        <rect width="${Math.min(pen,a*.25)}" height="${b}" fill="#ffba87" opacity=".2"/>
        <rect width="${a}" height="${Math.min(pen,b*.25)}" fill="#46110b" opacity=".56"/>`);
    }

    const base = dots ? (upright ? "#7f291e" : "#fff8ec") : "#b5462d";
    const surface = (name, color, texture) => `<g class="${name}">
      <rect fill="${color}"/><rect fill="${fill(texture)}"/></g>`;
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.innerHTML = `
      <defs>${ribs}${tiles}</defs>
      ${rect(front(0,-124),L,124,"#34302b")}
      ${rect(end(L,0,-124),W,124,"#555047")}
      ${rect(top(0),L,W,"#fffdf7")}
      ${wall(front(W),L,"#e4dfd2")}
      ${wall(end(0),W,"#c0b9a9")}
      ${casting(0,0,H)}${casting(0,W,H)}${casting(L,W,H)}
      ${upright ? surface("load-front","#983221","stack") + surface("load-end","#762718","stack") : ""}
      ${surface("load-top",base,"units")}
      ${casting(L,0,0)}
      ${ruler(point(0,0,0),x,L)}
      ${ruler(point(L,0,0),y,W)}
      ${layered && upright ? ruler(point(0,0,0),z,H,-1) : ""}
    `;

    function place(node, transform, w, h) {
      node.setAttribute("transform", transform);
      for (const face of node.children) {
        face.setAttribute("width", w);
        face.setAttribute("height", h);
      }
    }
    const lid = svg.querySelector(".load-top");
    const side = svg.querySelector(".load-front");
    const door = svg.querySelector(".load-end");
    return (cols, layers) => {
      const length = w * cols;
      const height = upright && cols && rows ? layers * unit.z : 0;
      const edge = W - depth;
      if (line) {
        const thickness = Math.max(5, font * .38) / (s * tilt);
        place(lid, top((W-thickness)/2), length, thickness);
      } else {
        place(lid, top(edge,height), length, depth);
        if (upright) {
          place(side, front(edge), length, height);
          place(door, end(length,edge), depth, height);
        }
      }
    };
  }

  function draw(svg, state) {
    const { unit, grid, box, layered, progress = 1 } = state;
    const width = svg.clientWidth, height = svg.clientHeight;
    if (!width || !height) return;
    const key = [width,height,devicePixelRatio,unit.shape,unit.z,grid.w,grid.h,grid.rows,box.length,box.width,box.height,layered].join("/");
    let scene = scenes.get(svg);
    if (scene?.key !== key || scene.defs !== svg.firstElementChild) {
      scene = { key, update: compose(svg,width,height,state), defs: svg.firstElementChild };
      scenes.set(svg, scene);
    }
    const p = Math.max(0,Math.min(1,progress));
    const stack = layered && unit.z > 0;
    const cols = stack ? grid.cols : Math.floor(grid.cols * p);
    const layers = stack ? Math.max(1, Math.floor(Math.floor(box.height / unit.z) * p)) : 1;
    if (cols === scene.cols && layers === scene.layers) return;
    scene.cols = cols;
    scene.layers = layers;
    scene.update(cols, layers);
  }
  window.ExhibitContainer = { draw };
})();
