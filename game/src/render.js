// render.js — Monsoon Bridge canvas painting. Classic script: exposes window.BridgeRender.
(function () {
  'use strict';

  function createRenderer(canvas) {
    const ctx = canvas.getContext('2d');
    const W = 1280, H = 800;

    function sky(world) {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#1d2f45');
      g.addColorStop(0.45, '#33506b');
      g.addColorStop(0.75, '#4a6b7a');
      g.addColorStop(1, '#2c4a4e');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // Distant hills.
      ctx.fillStyle = '#274b52';
      ctx.beginPath();
      ctx.moveTo(0, 470);
      for (let x = 0; x <= W; x += 80) ctx.lineTo(x, 430 + Math.sin(x * 0.008 + 2) * 26);
      ctx.lineTo(W, 560); ctx.lineTo(0, 560); ctx.closePath(); ctx.fill();
      // Storm clouds.
      ctx.fillStyle = 'rgba(20,28,40,0.85)';
      const t = world.elapsed;
      for (let i = 0; i < 6; i += 1) {
        const cx = ((i * 260 + t * 12) % (W + 300)) - 150;
        const cy = 46 + (i % 3) * 34;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 150, 34, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 90, cy + 10, 110, 28, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Lightning flash every ~9 s.
      const flash = (world.elapsed % 9) < 0.12 ? 0.10 : 0;
      if (flash) { ctx.fillStyle = 'rgba(220,230,255,' + flash + ')'; ctx.fillRect(0, 0, W, H); }
    }

    function banks(world) {
      const DECK_Y = 520;
      // Left bank.
      ctx.fillStyle = '#4c3a26';
      ctx.beginPath();
      ctx.moveTo(0, DECK_Y); ctx.lineTo(260, DECK_Y); ctx.lineTo(260, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a6b35';
      ctx.fillRect(0, DECK_Y - 12, 260, 14);
      ctx.fillStyle = '#5d4a30';
      for (let i = 0; i < 14; i += 1) {
        ctx.fillRect(20 + (i * 37) % 220, DECK_Y + 30 + ((i * 53) % 220), 26, 10);
      }
      // Right bank.
      ctx.fillStyle = '#4c3a26';
      ctx.beginPath();
      ctx.moveTo(1020, DECK_Y); ctx.lineTo(W, DECK_Y); ctx.lineTo(W, H); ctx.lineTo(1020, H); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a6b35';
      ctx.fillRect(1020, DECK_Y - 12, 260, 14);
      ctx.fillStyle = '#5d4a30';
      for (let i = 0; i < 14; i += 1) {
        ctx.fillRect(1040 + (i * 41) % 200, DECK_Y + 30 + ((i * 47) % 220), 26, 10);
      }
      // Bank signs, painted on the cliff face so the cart never covers them.
      ctx.fillStyle = '#e8d9a0';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('◀ HOME BANK', 130, DECK_Y + 72);
      ctx.fillText('RICE MARKET ▶', 1150, DECK_Y + 72);
      // Anchor pegs.
      for (const a of world.anchors) {
        ctx.fillStyle = '#d8b25a';
        ctx.beginPath(); ctx.arc(a.x, a.y, 7, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#7a5c1e'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(a.x, a.y, 7, 0, Math.PI * 2); ctx.stroke();
      }
    }

    function water(world) {
      const wy = world.waterY;
      const g = ctx.createLinearGradient(0, wy, 0, H);
      g.addColorStop(0, 'rgba(38,132,130,0.92)');
      g.addColorStop(1, 'rgba(16,64,74,0.96)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(260, wy);
      for (let x = 260; x <= 1020; x += 16) {
        ctx.lineTo(x, wy + Math.sin(world.elapsed * 1.6 + x * 0.02) * 5);
      }
      ctx.lineTo(1020, H); ctx.lineTo(260, H); ctx.closePath(); ctx.fill();
      // Surface foam line.
      ctx.strokeStyle = 'rgba(190,235,225,0.7)'; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 260; x <= 1020; x += 16) {
        const y = wy + Math.sin(world.elapsed * 1.6 + x * 0.02) * 5;
        if (x === 260) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      // Splashes.
      for (const s of world.splashes) {
        const p = s.t / 0.9;
        ctx.strokeStyle = 'rgba(220,245,240,' + (1 - p) + ')';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(s.x, s.y, 8 + p * 34, Math.PI, 0); ctx.stroke();
      }
    }

    function parts(world) {
      const p = world.phys;
      // Ropes first (behind planks).
      ctx.lineCap = 'round';
      for (const rp of world.ropes) {
        ctx.strokeStyle = '#8a6b3a'; ctx.lineWidth = 3;
        ctx.beginPath();
        rp.parts.forEach(function (pt, i) { if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y); });
        ctx.stroke();
      }
      // Planks (bamboo beams — drawn through the midpoint so a bend shows).
      for (const pl of world.planks) {
        const strain = Math.max(pl.c1 ? pl.c1.strain || 0 : 0, pl.c2 ? pl.c2.strain || 0 : 0, pl.spine ? pl.spine.strain || 0 : 0);
        let col = '#c9a227';
        if (strain > 0.064) col = '#d23b2e';
        else if (strain > 0.04) col = '#d07a1e';
        ctx.strokeStyle = col; ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.moveTo(pl.a.x, pl.a.y);
        if (pl.m) ctx.lineTo(pl.m.x, pl.m.y);
        ctx.lineTo(pl.b.x, pl.b.y);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(90,60,10,0.55)'; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pl.a.x, pl.a.y - 3);
        if (pl.m) ctx.lineTo(pl.m.x, pl.m.y - 3);
        ctx.lineTo(pl.b.x, pl.b.y - 3);
        ctx.stroke();
        // Bamboo joints.
        if (pl.m) {
          ctx.fillStyle = 'rgba(90,60,10,0.7)';
          ctx.beginPath(); ctx.arc(pl.m.x, pl.m.y, 2.5, 0, Math.PI * 2); ctx.fill();
        }
      }
      // Truss braces (thinner bamboo).
      for (const br of world.braces || []) {
        ctx.strokeStyle = '#a8821f'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(br.a.x, br.a.y); ctx.lineTo(br.b.x, br.b.y); ctx.stroke();
      }
      // Cart.
      if (world.cart) drawCart(world);
      // Sacks.
      for (const s of world.sacks) drawBox(world, s, '#b5893c', '#7a5a1e');
      // Debris puffs.
      for (const d of world.debris) {
        const a = 1 - d.t / 0.8;
        ctx.fillStyle = 'rgba(230,200,120,' + a + ')';
        ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('✕', d.x, d.y - d.t * 30);
      }
    }

    function drawBox(world, box, fill, edge) {
      const pts = box.parts;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < 4; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.stroke();
    }

    function drawCart(world) {
      const cart = world.cart;
      const pts = cart.box.parts;
      // Cart bed (wood).
      ctx.fillStyle = '#8a5a2a';
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < 4; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#5d3a16'; ctx.lineWidth = 3; ctx.stroke();
      // Side rails.
      ctx.strokeStyle = '#a4713a'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); ctx.lineTo(pts[1].x, pts[1].y); ctx.stroke();
      // Wheels.
      for (const w of cart.wheels) {
        ctx.fillStyle = '#5d3a16';
        ctx.beginPath(); ctx.arc(w.x, w.y, 16, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#d8b25a'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(w.x, w.y, 16, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(w.x - 11, w.y); ctx.lineTo(w.x + 11, w.y);
        ctx.moveTo(w.x, w.y - 11); ctx.lineTo(w.x, w.y + 11);
        ctx.stroke();
      }
      // Little flag on the cart.
      const fx = pts[1].x, fy = pts[1].y;
      ctx.strokeStyle = '#3a2a12'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 26); ctx.stroke();
      ctx.fillStyle = '#d23b2e';
      ctx.beginPath(); ctx.moveTo(fx, fy - 26); ctx.lineTo(fx + 20, fy - 20); ctx.lineTo(fx, fy - 14); ctx.closePath(); ctx.fill();
    }

    function rain(world) {
      ctx.strokeStyle = 'rgba(180,205,230,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (const r of world.rain) {
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - 3, r.y + r.s);
      }
      ctx.stroke();
    }

    function ghost(g) {
      if (!g) return;
      ctx.strokeStyle = g.valid ? 'rgba(255,235,140,0.95)' : 'rgba(220,60,40,0.95)';
      ctx.lineWidth = g.tool === 'rope' ? 3 : 11;
      ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.moveTo(g.x1, g.y1); ctx.lineTo(g.x2, g.y2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = g.valid ? '#ffeb8c' : '#d23b2e';
      ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'left';
      const len = Math.round(Math.hypot(g.x2 - g.x1, g.y2 - g.y1));
      ctx.fillText(g.label + '  ' + len + 'px', g.x2 + 12, g.y2 - 10);
    }

    function draw(world, ghostState) {
      ctx.clearRect(0, 0, W, H);
      sky(world);
      banks(world);
      water(world);
      parts(world);
      rain(world);
      ghost(ghostState);
    }

    return { draw: draw };
  }

  window.BridgeRender = { createRenderer: createRenderer };
})();
