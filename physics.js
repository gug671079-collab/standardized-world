// Poses and velocities in the exhibit are in mm, mm/s, degrees and rad/s.
// A ten-unit-high world gives every level the same perceived drop time.
(() => {
  'use strict';
  const { World, Vec2, Box, Circle, Chain, Settings } = window.planck;
  const { items } = window.ScaleGameData;
  const rad = Math.PI / 180;
  const dt = 1 / 120;
  Object.assign(Settings, {
    linearSlop: 0.00006, velocityThreshold: 3.1,
    timeToSleep: 0.22, linearSleepTolerance: 0.035, angularSleepTolerance: 0.04
  });

  function create(goal, pieces, impact) {
    const k = 10 / goal.h, w = goal.w * k / 2, h = 5;
    const world = new World(Vec2(0, 60));
    const frame = world.createBody();
    const wall = { friction: 0.53, restitution: 0.29 };
    // Compensate both polygon skins minus the solver's permitted overlap.
    const margin = 1.5 * Settings.linearSlop;
    if (goal.shape === 'circle') {
      // Inscribe the collision surface. The maximum chord error is 0.023 mm.
      const rim = Array.from({length: 256}, (_, i) => {
        const a = 2 * Math.PI * i / 256;
        return Vec2(h * Math.cos(a), h * Math.sin(a));
      });
      frame.createFixture(new Chain(rim, true), wall);
    } else {
      for (const d of [-1, 1]) {
        frame.createFixture(new Box(1, h + 1, Vec2(d * (w + 1 + margin), 0)), wall);
        frame.createFixture(new Box(w + 1, 1, Vec2(0, d * (h + 1 + margin))), wall);
      }
    }

    const actors = pieces.map(p => {
      const m = items[p.id], round = m.shape === 'circle';
      const a = p.angle * rad, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
      // A full-span sheet can slide but cannot tilt. Avoid side friction and
      // rounding the fitted edge inward in tight layouts (A5 in A4, A4 in A3).
      const straight = !round && goal.shape !== 'circle' && Math.min(c,s) < 1e-8;
      const lockX = straight && Math.abs(m.w*c + m.h*s - goal.w) < 1e-6;
      const lockY = straight && Math.abs(m.h*c + m.w*s - goal.h) < 1e-6;
      const body = world.createDynamicBody({
        position: Vec2(p.x*k, p.y*k), angle: a,
        linearVelocity: Vec2(lockX ? 0 : (p.vx || 0)*k, lockY ? 0 : (p.vy || 0)*k),
        angularVelocity: lockX || lockY ? 0 : p.spin || 0,
        fixedRotation: lockX || lockY, linearDamping: round ? 1.6 : 0.46,
        angularDamping: round ? 3.4 : 1.35, bullet: true
      });
      const radius = m.w*k/2;
      if (round) body.setUserData(radius);
      // Leave enough room for the solver's contact skin on exactly fitted axes.
      const shape = round ? new Circle(radius) : new Box(
        radius - margin, m.h*k/2 - margin
      );
      // Use a moderate mass ratio even for a coin supporting a sheet.
      body.createFixture(shape, {
        density: 1 / (k * Math.sqrt(m.w * m.h)),
        friction: 0.54, restitution: round ? 0.31 : 0.21
      });
      return {p, body, lockX, lockY, anchor: body.getPosition().clone(), angle: a};
    });

    // Contact friction alone permits perpetual free rolling on a slight slope.
    // Oppose rotation in proportion to normal impulse and radius, never reverse it.
    function resistRoll(body, load) {
      const radius = body.getUserData();
      if (!radius) return;
      const spin = body.getAngularVelocity();
      const loss = .032 * radius * load / body.getInertia();
      body.setAngularVelocity(Math.sign(spin) * Math.max(0, Math.abs(spin)-loss));
    }

    world.on('post-solve', (contact, impulse) => {
      const a = contact.getFixtureA().getBody(), b = contact.getFixtureB().getBody();
      resistRoll(a,impulse.normalImpulses[0]);
      resistRoll(b,impulse.normalImpulses[0]);
      if (!impact || (a !== frame && b !== frame)) return;
      if (impulse.normalImpulses[0] < (a === frame ? b : a).getMass() * 1.2) return;
      const point = contact.getWorldManifold(null).points[0];
      impact(point.x / k, point.y / k);
    });

    function sync() {
      for (const {p, body, lockX, lockY} of actors) {
        const pos = body.getPosition(), v = body.getLinearVelocity();
        p.x = lockX ? 0 : pos.x / k;
        p.y = lockY ? 0 : pos.y / k;
        p.angle = body.getAngle() / rad;
        p.vx = v.x / k;
        p.vy = v.y / k;
        p.spin = body.getAngularVelocity();
      }
    }

    // A lightly loaded stack can keep its contacts awake indefinitely.
    // Measure actual drift over 0.2 s, allowing slow rolling to finish first.
    let steps = 0;
    function resting(actor) {
      const {body, anchor, angle} = actor;
      const pos = body.getPosition(), v = body.getLinearVelocity();
      const shift = Math.hypot(pos.x-anchor.x, pos.y-anchor.y);
      const turn = Math.abs(body.getAngle()-angle);
      anchor.set(pos);
      actor.angle = body.getAngle();
      return Math.hypot(v.x,v.y)<1 && shift+turn*.35 < (steps>240 ? .065 : .016);
    }

    function step() {
      world.step(dt, 24, 14);
      let moving = actors.some(({body})=>body.isAwake());
      if (++steps % 24 === 0 && moving) {
        let quiet = true;
        for (const actor of actors) if (!resting(actor)) quiet = false;
        if (quiet) {
          // Resolve the residual contact error without reloading the stack.
          world.setGravity(Vec2(0,0));
          for (const {body} of actors) {
            body.setLinearVelocity(Vec2(0,0));
            body.setAngularVelocity(0);
            body.setAwake(true);
          }
          for (let i=0;i<14;i++) world.step(dt,8,28);
          sync();
          // In a packed round frame a corner may still be wedged against the
          // arc. Let the stack shift to a legal pose before enabling scoring.
          if (!pieces.every(p=>window.BoxFit.valid(goal,p,pieces))) {
            world.setGravity(Vec2(0,60));
            for (const {body} of actors) body.setAwake(true);
            return true;
          }
          for (const {body} of actors) body.setAwake(false);
          moving = false;
        }
      }
      sync();
      return moving;
    }
    return {step};
  }
  window.GravityBox = {create, dt};
})();
