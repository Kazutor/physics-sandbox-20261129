// physics.js — a small verlet physics engine for 2D sandbox games.
// Particles + distance constraints + static segments/circles. Boxes, planks, ropes
// and balloons are all built from the same parts, so bridges can sag, snap and
// collapse, marbles can roll, and paper planes can lift and stall.
// Classic script: exposes window.Phys. No dependencies, no network.
(function () {
  'use strict';

  function createWorld(opts) {
    opts = opts || {};
    const w = {
      gravity: opts.gravity != null ? opts.gravity : 900, // px/s^2
      iterations: opts.iterations || 5,
      airDrag: opts.airDrag != null ? opts.airDrag : 0.999,
      particles: [],
      constraints: [],
      segs: [],      // static line colliders {x1,y1,x2,y2,bounce,fric}
      circles: [],   // static bumpers {x,y,r,bounce}
      events: [],    // break / pop events since last step
      time: 0,
      wind: opts.wind || null, // function(x, y, t) -> {x, y} acceleration
    };
    return w;
  }

  function addParticle(w, x, y, opts) {
    opts = opts || {};
    const p = {
      x: x, y: y, ox: x, oy: y,
      r: opts.r != null ? opts.r : 4,
      inv: opts.pinned ? 0 : (opts.inv != null ? opts.inv : 1),
      pinned: !!opts.pinned,
      grav: opts.grav != null ? opts.grav : 1,   // gravity multiplier (negative = floats)
      windMul: opts.windMul != null ? opts.windMul : 1,
      drag: opts.drag != null ? opts.drag : 1,
      group: opts.group || 0,
      data: opts.data || null,
      id: w.particles.length,
    };
    w.particles.push(p);
    return p;
  }

  function addConstraint(w, a, b, opts) {
    opts = opts || {};
    const dx = b.x - a.x, dy = b.y - a.y;
    const c = {
      a: a, b: b,
      rest: opts.rest != null ? opts.rest : Math.hypot(dx, dy),
      stiff: opts.stiff != null ? opts.stiff : 1,
      breakStrain: opts.breakStrain || 0, // 0 = unbreakable; e.g. 0.25 snaps at 25% stretch
      broken: false,
      kind: opts.kind || 'rod',
      strain: 0,
    };
    w.constraints.push(c);
    return c;
  }

  function addSeg(w, x1, y1, x2, y2, opts) {
    opts = opts || {};
    const s = { x1: x1, y1: y1, x2: x2, y2: y2, bounce: opts.bounce || 0, fric: opts.fric != null ? opts.fric : 0.05, oneWay: !!opts.oneWay };
    w.segs.push(s);
    return s;
  }

  function addCircle(w, x, y, r, opts) {
    opts = opts || {};
    const c = { x: x, y: y, r: r, bounce: opts.bounce != null ? opts.bounce : 0.6 };
    w.circles.push(c);
    return c;
  }

  // A rigid-ish box: 4 corner particles + 6 constraints (edges + diagonals).
  function makeBox(w, cx, cy, hw, hh, opts) {
    opts = opts || {};
    const p = [
      addParticle(w, cx - hw, cy - hh, opts),
      addParticle(w, cx + hw, cy - hh, opts),
      addParticle(w, cx + hw, cy + hh, opts),
      addParticle(w, cx - hw, cy + hh, opts),
    ];
    const cs = [];
    const stiff = opts.stiff != null ? opts.stiff : 1;
    const brk = opts.breakStrain || 0;
    cs.push(addConstraint(w, p[0], p[1], { stiff: stiff, breakStrain: brk, kind: 'box' }));
    cs.push(addConstraint(w, p[1], p[2], { stiff: stiff, breakStrain: brk, kind: 'box' }));
    cs.push(addConstraint(w, p[2], p[3], { stiff: stiff, breakStrain: brk, kind: 'box' }));
    cs.push(addConstraint(w, p[3], p[0], { stiff: stiff, breakStrain: brk, kind: 'box' }));
    cs.push(addConstraint(w, p[0], p[2], { stiff: stiff, breakStrain: brk, kind: 'box' }));
    cs.push(addConstraint(w, p[1], p[3], { stiff: stiff, breakStrain: brk, kind: 'box' }));
    return { parts: p, cons: cs, cx: cx, cy: cy, hw: hw, hh: hh };
  }

  // A rope/chain of n particles between two points.
  function makeRope(w, x1, y1, x2, y2, n, opts) {
    opts = opts || {};
    const pts = [];
    for (let i = 0; i <= n; i += 1) {
      const t = i / n;
      pts.push(addParticle(w, x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, opts));
    }
    const cs = [];
    for (let i = 0; i < n; i += 1) cs.push(addConstraint(w, pts[i], pts[i + 1], { stiff: 1, kind: 'rope' }));
    return { parts: pts, cons: cs };
  }

  function removeParticle(w, p) {
    p.dead = true;
    for (let i = w.constraints.length - 1; i >= 0; i -= 1) {
      const c = w.constraints[i];
      if (c.a === p || c.b === p) w.constraints.splice(i, 1);
    }
    const idx = w.particles.indexOf(p);
    if (idx >= 0) w.particles.splice(idx, 1);
  }

  function step(w, dt) {
    const dt2 = dt * dt;
    w.time += dt;
    w.events.length = 0;
    // Integrate.
    for (let i = 0; i < w.particles.length; i += 1) {
      const p = w.particles[i];
      if (p.inv === 0) { p.ox = p.x; p.oy = p.y; continue; }
      let ax = 0, ay = w.gravity * p.grav;
      if (w.wind) {
        const f = w.wind(p.x, p.y, w.time);
        ax += f.x * p.windMul; ay += f.y * p.windMul;
      }
      const vx = (p.x - p.ox) * w.airDrag * p.drag;
      const vy = (p.y - p.oy) * w.airDrag * p.drag;
      p.ox = p.x; p.oy = p.y;
      p.x += vx + ax * dt2;
      p.y += vy + ay * dt2;
    }
    // Solve constraints.
    for (let it = 0; it < w.iterations; it += 1) {
      for (let i = 0; i < w.constraints.length; i += 1) {
        const c = w.constraints[i];
        if (c.broken) continue;
        const dx = c.b.x - c.a.x, dy = c.b.y - c.a.y;
        const d = Math.hypot(dx, dy) || 0.0001;
        const strain = Math.abs(d - c.rest) / c.rest;
        c.strain = strain;
        if (c.breakStrain > 0 && strain > c.breakStrain) {
          c.broken = true;
          w.events.push({ type: 'break', x: (c.a.x + c.b.x) / 2, y: (c.a.y + c.b.y) / 2, kind: c.kind });
          continue;
        }
        const diff = (d - c.rest) / d;
        const ia = c.a.inv, ib = c.b.inv, sum = ia + ib;
        if (sum === 0) continue;
        const k = c.stiff;
        const ox = dx * diff * k, oy = dy * diff * k;
        c.a.x += ox * (ia / sum);
        c.a.y += oy * (ia / sum);
        c.b.x -= ox * (ib / sum);
        c.b.y -= oy * (ib / sum);
      }
    }
    // Collide: particle vs static segment.
    for (let i = 0; i < w.particles.length; i += 1) {
      const p = w.particles[i];
      if (p.inv === 0) continue;
      for (let j = 0; j < w.segs.length; j += 1) {
        const s = w.segs[j];
        const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
        t = t < 0 ? 0 : (t > 1 ? 1 : t);
        const cx = s.x1 + dx * t, cy = s.y1 + dy * t;
        let nx = p.x - cx, ny = p.y - cy;
        const d = Math.hypot(nx, ny);
        if (d >= p.r || d === 0) continue;
        nx /= d; ny /= d;
        // Restitution: reflect the velocity along the normal.
        const vx = p.x - p.ox, vy = p.y - p.oy;
        const vn = vx * nx + vy * ny;
        p.x = cx + nx * p.r; p.y = cy + ny * p.r;
        if (vn < 0) {
          const bounce = s.bounce;
          p.ox = p.x - (vx - (1 + bounce) * vn * nx) * (1 - s.fric);
          p.oy = p.y - (vy - (1 + bounce) * vn * ny) * (1 - s.fric);
        }
      }
      // Particle vs static circle (bumper).
      for (let j = 0; j < w.circles.length; j += 1) {
        const c = w.circles[j];
        let nx = p.x - c.x, ny = p.y - c.y;
        const d = Math.hypot(nx, ny);
        const min = c.r + p.r;
        if (d >= min || d === 0) continue;
        nx /= d; ny /= d;
        const vx = p.x - p.ox, vy = p.y - p.oy;
        const vn = vx * nx + vy * ny;
        p.x = c.x + nx * min; p.y = c.y + ny * min;
        if (vn < 0) {
          p.ox = p.x - (vx - (1 + c.bounce) * vn * nx);
          p.oy = p.y - (vy - (1 + c.bounce) * vn * ny);
          w.events.push({ type: 'bounce', x: p.x, y: p.y, hard: -vn > 260 });
        }
      }
    }
    // Collide: particle vs particle.
    for (let i = 0; i < w.particles.length; i += 1) {
      const a = w.particles[i];
      for (let j = i + 1; j < w.particles.length; j += 1) {
        const b = w.particles[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d, ny = dy / d;
        const push = (min - d) / 2;
        const ia = a.inv, ib = b.inv, sum = ia + ib;
        if (sum === 0) continue;
        a.x -= nx * push * (ia / sum) * 2; a.y -= ny * push * (ia / sum) * 2;
        b.x += nx * push * (ib / sum) * 2; b.y += ny * push * (ib / sum) * 2;
      }
    }
  }

  // Collide one particle against a segment (which may move, e.g. a plank).
  // Pushes the particle out, and optionally transfers a share of the push back
  // onto the segment's endpoint particles (opts.a/b with opts.transfer 0..1),
  // so a bridge sags and strains under a load instead of feeling nothing.
  function collideSeg(p, x1, y1, x2, y2, opts) {
    opts = opts || {};
    if (p.inv === 0) return;
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((p.x - x1) * dx + (p.y - y1) * dy) / len2;
    t = t < 0 ? 0 : (t > 1 ? 1 : t);
    const cx = x1 + dx * t, cy = y1 + dy * t;
    let nx = p.x - cx, ny = p.y - cy;
    const d = Math.hypot(nx, ny);
    if (d >= p.r || d === 0) return;
    nx /= d; ny /= d;
    const depth = p.r - d;
    p.x = cx + nx * p.r; p.y = cy + ny * p.r;
    const vx = p.x - p.ox, vy = p.y - p.oy;
    const vn = vx * nx + vy * ny;
    if (vn < 0) {
      const bounce = opts.bounce || 0;
      const fric = opts.fric != null ? opts.fric : 0.02;
      p.ox = p.x - (vx - (1 + bounce) * vn * nx) * (1 - fric);
      p.oy = p.y - (vy - (1 + bounce) * vn * ny) * (1 - fric);
    }
    if (opts.a && opts.b && opts.transfer) {
      const k = depth * opts.transfer;
      opts.a.x -= nx * k * (1 - t); opts.a.y -= ny * k * (1 - t);
      opts.b.x -= nx * k * t; opts.b.y -= ny * k * t;
    }
  }

  window.Phys = {
    createWorld: createWorld,
    addParticle: addParticle,
    addConstraint: addConstraint,
    addSeg: addSeg,
    addCircle: addCircle,
    makeBox: makeBox,
    makeRope: makeRope,
    removeParticle: removeParticle,
    collideSeg: collideSeg,
    step: step,
  };
})();
