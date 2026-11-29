// world.js — Monsoon Bridge: build a bamboo bridge over a flooding river and
// get the buffalo cart across. Classic script: exposes window.BridgeWorld.
// Geometry: canvas 1280x800. Left bank x 0..260, right bank x 1020..1280, deck y 520.
(function () {
  'use strict';

  var W = 1280, H = 800;
  var DECK_Y = 520;
  var LEFT_EDGE = 260, RIGHT_EDGE = 1020;
  var PLANK_MIN = 30, PLANK_MAX = 175;
  var ROPE_MAX = 340;
  var STEP = 1 / 60;

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var LEVELS = [
    { name: 'Crossing 1 — Empty Cart', sacks: 0, planks: 26, ropes: 14, floodRate: 0.55, wind: 0, cartSpeed: 1.25 },
    { name: 'Crossing 2 — Two Sacks of Rice', sacks: 2, planks: 26, ropes: 14, floodRate: 0.85, wind: 0, cartSpeed: 1.15 },
    { name: 'Crossing 3 — Storm Crossing', sacks: 3, planks: 24, ropes: 12, floodRate: 1.15, wind: 60, cartSpeed: 1.05 },
  ];

  function createWorld(seed) {
    const rng = mulberry32(seed || 1234);
    const phys = Phys.createWorld({ gravity: 900, iterations: 5 });
    const world = {
      W: W, H: H, rng: rng, phys: phys,
      level: 0, mode: 'build', // build | test | won | lost
      score: 0, delivered: 0, elapsed: 0, testTime: 0,
      waterY: 775, floodRate: LEVELS[0].floodRate,
      planksLeft: LEVELS[0].planks, ropesLeft: LEVELS[0].ropes,
      planks: [], ropes: [], braces: [], cart: null, sacks: [],
      splashes: [], debris: [], rain: [],
      message: '', messageT: 0,
      windT: 0,
    };
    for (let i = 0; i < 160; i += 1) {
      world.rain.push({ x: rng() * W, y: rng() * H, s: 9 + rng() * 7 });
    }
    setupBanks(world);
    return world;
  }

  function setupBanks(world) {
    const p = world.phys;
    // Bank tops and cliff faces, riverbed. The cliff faces start 20 px below
    // the deck line so a cart rolling off a sagging deck is not wedged on the
    // bank's corner — it can climb onto the bank top.
    Phys.addSeg(p, 0, DECK_Y, LEFT_EDGE, DECK_Y, { bounce: 0, fric: 0.08 });
    Phys.addSeg(p, LEFT_EDGE, DECK_Y + 20, LEFT_EDGE, H, { bounce: 0 });
    Phys.addSeg(p, RIGHT_EDGE, DECK_Y, W, DECK_Y, { bounce: 0, fric: 0.08 });
    Phys.addSeg(p, RIGHT_EDGE, DECK_Y + 20, RIGHT_EDGE, H, { bounce: 0 });
    Phys.addSeg(p, LEFT_EDGE, H - 6, RIGHT_EDGE, H - 6, { bounce: 0.1 });
    // Anchor pegs: two on each bank top, well clear of the cart's driving line,
    // and two low pegs on the cliff faces for rope tie-downs.
    world.anchors = [
      Phys.addParticle(p, 60, DECK_Y, { pinned: true, r: 6, data: { anchor: true } }),
      Phys.addParticle(p, LEFT_EDGE + 8, DECK_Y + 44, { pinned: true, r: 6, data: { anchor: true } }),
      Phys.addParticle(p, RIGHT_EDGE - 8, DECK_Y + 44, { pinned: true, r: 6, data: { anchor: true } }),
      Phys.addParticle(p, W - 60, DECK_Y, { pinned: true, r: 6, data: { anchor: true } }),
    ];
  }

  function levelOf(world) { return LEVELS[Math.min(world.level, LEVELS.length - 1)]; }

  function resetLevel(world, levelIndex) {
    world.level = levelIndex;
    const lv = levelOf(world);
    // Remove all built parts and the cart.
    const p = world.phys;
    for (let i = p.particles.length - 1; i >= 0; i -= 1) {
      const pt = p.particles[i];
      if (!pt.pinned) p.particles.splice(i, 1);
    }
    p.constraints.length = 0;
    world.planks = []; world.ropes = []; world.braces = []; world.cart = null; world.sacks = [];
    world.debris = []; world.splashes = [];
    world.mode = 'build';
    world.waterY = 775; world.floodRate = lv.floodRate;
    world.planksLeft = lv.planks; world.ropesLeft = lv.ropes;
    world.elapsed = 0; world.testTime = 0; world.windT = 0;
    world.message = lv.name; world.messageT = 3;
  }

  function snapPoint(world, x, y) {
    // Returns {x, y, particle} — particle when snapping to an existing joint.
    let best = null, bestD = 30;
    function consider(px, py, particle) {
      const d = Math.hypot(px - x, py - y);
      if (d < bestD) { bestD = d; best = { x: px, y: py, particle: particle || null }; }
    }
    for (const a of world.anchors) consider(a.x, a.y, a);
    for (const pl of world.planks) {
      consider(pl.a.x, pl.a.y, pl.a); consider(pl.b.x, pl.b.y, pl.b);
      if (pl.m) consider(pl.m.x, pl.m.y, pl.m);
    }
    for (const rp of world.ropes) {
      for (const pt of rp.parts) consider(pt.x, pt.y, pt);
    }
    if (best) return best;
    // Snap to a bank top.
    if (x < LEFT_EDGE && Math.abs(y - DECK_Y) < 22) return { x: Math.min(x, LEFT_EDGE - 4), y: DECK_Y, particle: null, ground: true };
    if (x > RIGHT_EDGE && Math.abs(y - DECK_Y) < 22) return { x: Math.max(x, RIGHT_EDGE + 4), y: DECK_Y, particle: null, ground: true };
    return { x: x, y: y, particle: null };
  }

  function endpointParticle(world, snap) {
    if (snap.particle) return snap.particle;
    // A ground-snapped joint sits on the driving line: keep it tiny (r=3) so
    // the cart's wheels roll over it instead of jamming on a bollard.
    return Phys.addParticle(world.phys, snap.x, snap.y, { pinned: !!snap.ground, r: snap.ground ? 3 : 5, data: snap.ground ? { ground: true } : null });
  }

  // A bamboo plank is a bendable beam: two end joints + a midpoint, with a
  // stiff spine. A load in the middle bends it (the half-constraints stretch)
  // and it snaps when the bend gets too deep — that is how bridges collapse.
  function addPlank(world, x1, y1, x2, y2) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < PLANK_MIN || len > PLANK_MAX) return { ok: false, reason: len < PLANK_MIN ? 'too short' : 'too long' };
    if (world.planksLeft <= 0) return { ok: false, reason: 'out of bamboo' };
    const s1 = snapPoint(world, x1, y1), s2 = snapPoint(world, x2, y2);
    const a = endpointParticle(world, s1), b = endpointParticle(world, s2);
    if (a === b) return { ok: false, reason: 'same joint' };
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const m = Phys.addParticle(world.phys, mx, my, { r: 4, inv: 0.8 });
    const c1 = Phys.addConstraint(world.phys, a, m, { stiff: 1, breakStrain: 0.08, kind: 'plank' });
    const c2 = Phys.addConstraint(world.phys, m, b, { stiff: 1, breakStrain: 0.08, kind: 'plank' });
    const spine = Phys.addConstraint(world.phys, a, b, { stiff: 0.5, breakStrain: 0.08, kind: 'plank' });
    const plank = { a: a, m: m, b: b, c: spine, c1: c1, c2: c2, spine: spine };
    world.planks.push(plank);
    world.planksLeft -= 1;
    return { ok: true, plank: plank };
  }

  function addRope(world, x1, y1, x2, y2) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < PLANK_MIN || len > ROPE_MAX) return { ok: false, reason: len < PLANK_MIN ? 'too short' : 'too long' };
    if (world.ropesLeft <= 0) return { ok: false, reason: 'out of rope' };
    const s1 = snapPoint(world, x1, y1), s2 = snapPoint(world, x2, y2);
    const a = endpointParticle(world, s1), b = endpointParticle(world, s2);
    if (a === b) return { ok: false, reason: 'same joint' };
    // Sagging rope: chain of 5 particles, endpoints shared with the joints.
    const n = 4, pts = [a];
    for (let i = 1; i < n; i += 1) {
      const t = i / n;
      const mx = a.x + (b.x - a.x) * t, my = a.y + (b.y - a.y) * t + 26 * Math.sin(t * Math.PI);
      pts.push(Phys.addParticle(world.phys, mx, my, { r: 3, inv: 0.6 }));
    }
    pts.push(b);
    const cons = [];
    for (let i = 0; i < n; i += 1) {
      cons.push(Phys.addConstraint(world.phys, pts[i], pts[i + 1], { stiff: 1, breakStrain: 0.55, kind: 'rope' }));
    }
    world.ropes.push({ parts: pts, cons: cons });
    world.ropesLeft -= 1;
    return { ok: true };
  }

  function eraseAt(world, x, y) {
    let best = null, bestD = 34;
    for (let i = 0; i < world.planks.length; i += 1) {
      const pl = world.planks[i];
      const d = Math.min(Math.hypot(pl.a.x - x, pl.a.y - y), Math.hypot(pl.b.x - x, pl.b.y - y));
      if (d < bestD) { bestD = d; best = { type: 'plank', index: i, item: pl }; }
    }
    for (let i = 0; i < world.ropes.length; i += 1) {
      const rp = world.ropes[i];
      for (const pt of rp.parts) {
        const d = Math.hypot(pt.x - x, pt.y - y);
        if (d < bestD) { bestD = d; best = { type: 'rope', index: i, item: rp }; }
      }
    }
    if (!best) return false;
    const p = world.phys;
    if (best.type === 'plank') {
      const pl = best.item;
      const p = world.phys;
      for (const cc of [pl.c1, pl.c2, pl.spine]) { const ci = p.constraints.indexOf(cc); if (ci >= 0) p.constraints.splice(ci, 1); }
      world.planks.splice(best.index, 1);
      world.planksLeft += 1;
      for (const pt of [pl.a, pl.m, pl.b]) {
        const used = p.constraints.some((c) => c.a === pt || c.b === pt);
        if (!used && !pt.pinned) { const pi = p.particles.indexOf(pt); if (pi >= 0) p.particles.splice(pi, 1); }
      }
    } else {
      const rp = best.item;
      for (const c of rp.cons) { const ci = p.constraints.indexOf(c); if (ci >= 0) p.constraints.splice(ci, 1); }
      world.ropes.splice(best.index, 1);
      world.ropesLeft += 1;
      for (const pt of rp.parts) {
        const used = p.constraints.some((c) => c.a === pt || c.b === pt);
        if (!used && !pt.pinned) { const pi = p.particles.indexOf(pt); if (pi >= 0) p.particles.splice(pi, 1); }
      }
    }
    return true;
  }

  function spawnCart(world) {
    const lv = levelOf(world);
    const p = world.phys;
    const cx = 150, cy = DECK_Y - 26;
    const box = Phys.makeBox(p, cx, cy, 34, 20, { r: 6, stiff: 1, breakStrain: 0 });
    // Big wheels (r=16) carry the box 20 px above the rolling surface, so the
    // box corners never snag on deck joints.
    const w1 = Phys.addParticle(p, cx - 22, cy + 24, { r: 16, inv: 1 });
    const w2 = Phys.addParticle(p, cx + 22, cy + 24, { r: 16, inv: 1 });
    Phys.addConstraint(p, box.parts[3], w1, { stiff: 0.9, kind: 'axle' });
    Phys.addConstraint(p, box.parts[2], w2, { stiff: 0.9, kind: 'axle' });
    Phys.addConstraint(p, box.parts[3], w2, { stiff: 0.4, kind: 'axle' });
    Phys.addConstraint(p, box.parts[2], w1, { stiff: 0.4, kind: 'axle' });
    const sacks = [];
    for (let i = 0; i < lv.sacks; i += 1) {
      const sx = cx - 16 + i * 20;
      sacks.push(Phys.makeBox(p, sx, cy - 32, 10, 10, { r: 5, stiff: 1, breakStrain: 0.6 }));
    }
    world.cart = { box: box, wheels: [w1, w2], speed: lv.cartSpeed };
    world.sacks = sacks;
    world.mode = 'test'; world.testTime = 0;
  }

  function cartCentre(world) {
    if (!world.cart) return null;
    const pts = world.cart.box.parts;
    let x = 0, y = 0;
    for (const pt of pts) { x += pt.x; y += pt.y; }
    return { x: x / pts.length, y: y / pts.length };
  }

  function cartSpeed(world) {
    if (!world.cart) return 0;
    const pts = world.cart.box.parts;
    let v = 0;
    for (const pt of pts) v += pt.x - pt.ox;
    return (v / pts.length) * 60;
  }

  function step(world, dt) {
    const p = world.phys;
    world.elapsed += dt;
    world.windT += dt;
    // Rain falls (visual only).
    for (const r of world.rain) {
      r.y += r.s * dt * 60; r.x += 2.2 * dt * 60;
      if (r.y > H) { r.y = -10; r.x = world.rng() * W; }
      if (r.x > W) r.x = 0;
    }
    // Flood rises while testing; in build mode it creeps very slowly.
    const rise = world.mode === 'test' ? world.floodRate : world.floodRate * 0.12;
    world.waterY = Math.max(555, world.waterY - rise * dt);
    // Drive the cart.
    if (world.mode === 'test' && world.cart) {
      world.testTime += dt;
      const c = cartCentre(world);
      if (c && cartSpeed(world) < 78 && c.x < RIGHT_EDGE + 60) {
        for (const pt of world.cart.box.parts) pt.ox -= 0.10;
        for (const w of world.cart.wheels) w.ox -= 0.10;
      }
      // Storm wind pushes everything sideways.
      const lv = levelOf(world);
      if (lv.wind) {
        const gust = Math.sin(world.windT * 0.9) * lv.wind;
        for (const pt of p.particles) { if (!pt.pinned) pt.ox += gust * dt * dt * 60 * 0.02; }
      }
    }
    Phys.step(p, dt);
    // The cart rolls on the planks: collide its wheels, bed and sacks against
    // every plank's two half-segments, pushing a share of the load back into
    // the beam so a weak bridge bends, strains and snaps under the cart.
    if (world.cart) {
      const riders = world.cart.box.parts.concat(world.cart.wheels);
      for (const s of world.sacks) for (const pt of s.parts) riders.push(pt);
      for (const pl of world.planks) {
        if (pl.c1.broken || pl.c2.broken) continue;
        for (const pt of riders) {
          if (pt === pl.a || pt === pl.b || pt === pl.m) continue;
          Phys.collideSeg(pt, pl.a.x, pl.a.y, pl.m.x, pl.m.y, { a: pl.a, b: pl.m, transfer: 0.15, fric: 0.02 });
          Phys.collideSeg(pt, pl.m.x, pl.m.y, pl.b.x, pl.b.y, { a: pl.m, b: pl.b, transfer: 0.15, fric: 0.02 });
        }
      }
    }
    // Water: buoyancy + waves on submerged particles.
    for (const pt of p.particles) {
      if (pt.pinned) continue;
      if (pt.y > world.waterY) {
        const depth = Math.min(1, (pt.y - world.waterY) / 60);
        pt.oy += 1.35 * depth; // lift
        pt.ox += Math.sin(world.elapsed * 1.6 + pt.x * 0.02) * 0.35 * depth; // wave push
        pt.ox += (pt.x - pt.ox) * 0.06; // water drag
        pt.oy += (pt.y - pt.oy) * 0.06;
      }
    }
    // Events: breaks and splashes.
    for (const ev of p.events) {
      if (ev.type === 'break') {
        world.debris.push({ x: ev.x, y: ev.y, t: 0, kind: 'snap' });
        if (window.Sound) window.Sound.snap();
      }
    }
    // Splash when a part crosses the water surface fast.
    for (const pt of p.particles) {
      if (!pt.pinned && pt.y > world.waterY && pt.y - pt.oy > 3.5 && !pt._splashed) {
        pt._splashed = true;
        world.splashes.push({ x: pt.x, y: world.waterY, t: 0 });
        if (world.splashes.length < 6 && window.Sound) window.Sound.splash();
      }
      if (pt.y < world.waterY - 10) pt._splashed = false;
    }
    for (const d of world.debris) d.t += dt;
    for (const s of world.splashes) s.t += dt;
    world.debris = world.debris.filter((d) => d.t < 0.8);
    world.splashes = world.splashes.filter((s) => s.t < 0.9);
    // Win / lose.
    if (world.mode === 'test' && world.cart) {
      const c = cartCentre(world);
      if (c) {
        // Stuck in the sag: the cart has barely moved for 3 s (after a 4 s
        // grace period) — a flat chain deck cannot be crossed; triangulate.
        if (world.testTime > 4 && Math.abs(cartSpeed(world)) < 5) {
          world.stuckT = (world.stuckT || 0) + dt;
          if (world.stuckT > 3) {
            world.mode = 'lost';
            world.message = 'The cart is stuck in the sag — add diagonal braces and try again!';
            world.messageT = 4;
          }
        } else world.stuckT = 0;
        if (c.x > RIGHT_EDGE + 40 && c.y < DECK_Y + 30) {
          world.mode = 'won';
          const sacksIn = world.sacks.filter((s) => {
            let sx = 0; for (const pt of s.parts) sx += pt.x; return sx / 4 > RIGHT_EDGE + 20;
          }).length;
          const timeBonus = Math.max(0, Math.round(200 - world.testTime * 4));
          const gained = 250 + sacksIn * 100 + timeBonus;
          world.score += gained;
          world.delivered += sacksIn;
          world.message = 'DELIVERED! +' + gained + '  (' + sacksIn + ' sacks, ' + timeBonus + ' time bonus)';
          world.messageT = 4;
          if (window.Sound) window.Sound.deliver();
        } else if (c.y > world.waterY + 30 || c.y > H - 40) {
          world.mode = 'lost';
          world.message = 'The cart went into the river!';
          world.messageT = 4;
        } else if (world.testTime > 75) {
          world.mode = 'lost';
          world.message = 'Out of time — the flood took the bridge.';
          world.messageT = 4;
        }
      }
    }
    if (world.messageT > 0) world.messageT -= dt;
  }

  // Deterministic demo bridge for screenshots: a Warren-truss bamboo bridge
  // (deck planks + a bottom node under each bay, tied to both joints) + cart.
  // opts.weak drops the truss diagonals and weakens the middle deck planks,
  // so the bridge is doomed to snap under the cart.
  function demoBridge(world, opts) {
    opts = opts || {};
    resetLevel(world, opts.level || 0);
    const deckY = DECK_Y;
    // Deck joints every ~130 px across the gap; the end joints sit on the banks
    // (10 px in, so they snap to pinned ground joints). A bare chain deck
    // sags ~30 px mid-span, so in weak mode the joints are built on that
    // sag curve already — no drop transient, no settle spike.
    const joints = [];
    const jointY = [];
    let x = LEFT_EDGE - 10;
    while (x < RIGHT_EDGE + 10) {
      joints.push(x);
      const t = (x - (LEFT_EDGE - 10)) / ((RIGHT_EDGE + 10) - (LEFT_EDGE - 10));
      jointY.push(deckY + (opts.weak ? Math.round(30 * Math.sin(Math.PI * t)) : 0));
      x += 130;
    }
    joints.push(RIGHT_EDGE + 10);
    jointY.push(deckY);
    const deckPlanks = [];
    for (let i = 0; i < joints.length - 1; i += 1) {
      const before = world.planks.length;
      addPlank(world, joints[i], jointY[i], joints[i + 1], jointY[i + 1]);
      if (world.planks.length > before) deckPlanks.push(world.planks[world.planks.length - 1]);
    }
    // The demo deck is built at full beam strength; the real 8% limit is
    // applied after the settle, so the build transient can never snap a beam.
    for (const pl of deckPlanks) {
      pl.c1.breakStrain = 0.30; pl.c2.breakStrain = 0.30; pl.spine.breakStrain = 0.30;
    }
    // Truss: a bottom node under each bay, tied to both joints (a triangle),
    // and a bottom chord tying the nodes together — that is what makes the
    // deck a rigid beam instead of a sagging chain.
    const nodes = [];
    if (!opts.weak) {
      for (let i = 0; i < joints.length - 1; i += 1) {
        const mid = (joints[i] + joints[i + 1]) / 2;
        const node = Phys.addParticle(world.phys, mid, deckY + 46, { r: 4, inv: 0.7 });
        nodes.push(node);
        const leftPt = deckPlanks[i].a, rightPt = deckPlanks[i].b;
        const cL = Phys.addConstraint(world.phys, leftPt, node, { stiff: 1, breakStrain: 0.4, kind: 'brace' });
        const cR = Phys.addConstraint(world.phys, rightPt, node, { stiff: 1, breakStrain: 0.4, kind: 'brace' });
        world.braces.push({ a: leftPt, b: node, c: cL });
        world.braces.push({ a: rightPt, b: node, c: cR });
      }
      for (let i = 0; i < nodes.length - 1; i += 1) {
        Phys.addConstraint(world.phys, nodes[i], nodes[i + 1], { stiff: 1, breakStrain: 0.4, kind: 'chord' });
      }
    } else {
      // The middle beams are rotten: the shot staging weakens them the moment
      // the cart rolls onto them mid-span (see weakenBeams), so they snap
      // under the cart's real load and the deck folds into the river.
      world.weakBeams = [deckPlanks[Math.floor(deckPlanks.length / 2)], deckPlanks[Math.floor(deckPlanks.length / 2) - 1]];
    }
    // Suspension stays from the bank-top anchors to the deck — only on the
    // doomed bridge, where their weight helps drag the deck down. (On the
    // strong bridge they only pull the deck out of shape.)
    if (opts.weak) {
      addRope(world, 60, deckY, joints[1], jointY[1]);
      addRope(world, W - 60, deckY, joints[joints.length - 2], jointY[joints.length - 2]);
    }
    // Let the deck settle under its own weight before the cart sets off, so
    // the settle transient never snaps a beam.
    for (let i = 0; i < 120; i += 1) step(world, STEP);
    // Now the real beam limit applies.
    for (const pl of deckPlanks) {
      pl.c1.breakStrain = 0.08; pl.c2.breakStrain = 0.08; pl.spine.breakStrain = 0.08;
    }
    spawnCart(world);
    const steps = opts.steps || 0;
    for (let i = 0; i < steps; i += 1) step(world, STEP);
    return world;
  }

  // Weaken the demo's rotten middle beams (called by the end-shot staging
  // when the cart rolls onto them): under the cart their half-constraints
  // strain past the lowered limit within a second and snap for real.
  function weakenBeams(world) {
    for (const pl of world.weakBeams || []) {
      if (!pl) continue;
      pl.c1.breakStrain = 0.03; pl.c2.breakStrain = 0.03; pl.spine.breakStrain = 0.03;
    }
    world.weakBeams = [];
  }

  window.BridgeWorld = {
    createWorld: createWorld,
    resetLevel: resetLevel,
    addPlank: addPlank,
    addRope: addRope,
    eraseAt: eraseAt,
    spawnCart: spawnCart,
    step: step,
    cartCentre: cartCentre,
    levelOf: levelOf,
    demoBridge: demoBridge,
    weakenBeams: weakenBeams,
    LEVELS: LEVELS,
    W: W, H: H, DECK_Y: DECK_Y, LEFT_EDGE: LEFT_EDGE, RIGHT_EDGE: RIGHT_EDGE,
    STEP: STEP,
  };
})();
