// main.js — Monsoon Bridge boot, input, screens and screenshot staging.
// Classic script. ?seed=N fixes the rain/random. ?shot=start|play|end|win stages
// that scene instead of running the loop, paints it twice and sets __shotReady.
(function () {
  'use strict';
  const STEP = 1 / 60;
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seedParam = Number.parseInt(params.get('seed') || '', 10);
  const seed = Number.isInteger(seedParam) ? seedParam : 20261129;

  const canvas = document.getElementById('game');
  const world = BridgeWorld.createWorld(seed);
  const renderer = BridgeRender.createRenderer(canvas);

  let screen = 'title'; // title | play | paused | over
  let tool = 'plank';
  let drag = null; // {x1,y1,x2,y2}
  let best = 0;
  try { best = Number.parseInt(window.localStorage.getItem('monsoon-bridge-best') || '0', 10) || 0; } catch (e) {}

  const $ = function (id) { return document.getElementById(id); };
  const hudLevel = $('hud-level'), hudScore = $('hud-score'), hudWood = $('hud-wood'),
    hudRope = $('hud-rope'), hudFlood = $('hud-flood'), hudTime = $('hud-time'),
    msgEl = $('message'), titleEl = $('title-screen'), overEl = $('over-screen'),
    overTitle = $('over-title'), overText = $('over-text'), overBtn = $('over-btn');

  function setTool(t) {
    tool = t;
    document.querySelectorAll('.tool-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.tool === t);
    });
    canvas.style.cursor = t === 'erase' ? 'not-allowed' : 'crosshair';
  }

  function updateHud() {
    const lv = BridgeWorld.levelOf(world);
    hudLevel.textContent = 'Level ' + (world.level + 1) + '/3 — ' + lv.name;
    hudScore.textContent = 'Score ' + world.score + '  ·  Best ' + Math.max(best, world.score);
    hudWood.textContent = '🪵 Bamboo ' + world.planksLeft;
    hudRope.textContent = '🪢 Rope ' + world.ropesLeft;
    const floodPct = Math.round((775 - world.waterY) / (775 - 555) * 100);
    hudFlood.textContent = '🌊 Flood ' + Math.max(0, floodPct) + '%';
    hudFlood.style.color = floodPct > 60 ? '#ff9a7a' : '';
    hudTime.textContent = world.mode === 'test' ? '⏱ ' + world.testTime.toFixed(1) + 's' : '⏱ build';
  }

  function showMessage(text, secs) {
    msgEl.textContent = text;
    msgEl.style.opacity = '1';
    if (secs) setTimeout(function () { msgEl.style.opacity = '0'; }, secs * 1000);
  }

  function startLevel(i) {
    BridgeWorld.resetLevel(world, i);
    screen = 'play';
    titleEl.style.display = 'none';
    overEl.style.display = 'none';
    showMessage(BridgeWorld.levelOf(world).name + ' — build, then test the cart!', 3);
  }

  function endTest() {
    screen = 'over';
    const won = world.mode === 'won';
    overTitle.textContent = won ? '🌾 DELIVERED!' : '💦 CART LOST';
    overText.textContent = world.message + '  Score: ' + world.score +
      (won && world.level < 2 ? ' — next crossing is harder: heavier cart, faster flood.' : '');
    overBtn.textContent = won ? (world.level < 2 ? 'Next crossing ▶' : 'Play again') : 'Rebuild the bridge';
    if (world.score > best) {
      best = world.score;
      try { window.localStorage.setItem('monsoon-bridge-best', String(best)); } catch (e) {}
    }
  }

  function mousePos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * 1280 / r.width, y: (e.clientY - r.top) * 800 / r.height };
  }

  function ghostState() {
    if (!drag || screen !== 'play' || world.mode !== 'build') return null;
    const len = Math.hypot(drag.x2 - drag.x1, drag.y2 - drag.y1);
    const max = tool === 'rope' ? 280 : 175;
    return {
      x1: drag.x1, y1: drag.y1, x2: drag.x2, y2: drag.y2, tool: tool,
      valid: len >= 30 && len <= max && (tool !== 'plank' || world.planksLeft > 0) && (tool !== 'rope' || world.ropesLeft > 0),
      label: tool === 'rope' ? 'Rope' : 'Bamboo',
    };
  }

  canvas.addEventListener('mousedown', function (e) {
    if (screen !== 'play' || world.mode !== 'build') return;
    const p = mousePos(e);
    if (tool === 'erase') {
      if (BridgeWorld.eraseAt(world, p.x, p.y)) Sound.click();
      return;
    }
    drag = { x1: p.x, y1: p.y, x2: p.x, y2: p.y };
  });
  canvas.addEventListener('mousemove', function (e) {
    if (!drag) return;
    const p = mousePos(e);
    drag.x2 = p.x; drag.y2 = p.y;
  });
  window.addEventListener('mouseup', function () {
    if (!drag) return;
    const d = drag; drag = null;
    if (screen !== 'play' || world.mode !== 'build') return;
    const r = tool === 'rope'
      ? BridgeWorld.addRope(world, d.x1, d.y1, d.x2, d.y2)
      : BridgeWorld.addPlank(world, d.x1, d.y1, d.x2, d.y2);
    if (r.ok) Sound.place();
    else showMessage('Cannot place: ' + r.reason, 1.5);
  });

  document.querySelectorAll('.tool-btn').forEach(function (b) {
    b.addEventListener('click', function () { setTool(b.dataset.tool); Sound.click(); });
  });
  $('btn-test').addEventListener('click', function () {
    if (screen === 'play' && world.mode === 'build') { BridgeWorld.spawnCart(world); Sound.click(); }
  });
  $('btn-clear').addEventListener('click', function () {
    if (screen === 'play' && world.mode === 'build') { BridgeWorld.resetLevel(world, world.level); Sound.click(); }
  });
  $('btn-sound').addEventListener('click', function () {
    $('btn-sound').textContent = Sound.toggle() ? '🔊 Sound' : '🔇 Muted';
  });
  $('btn-pause').addEventListener('click', function () {
    if (screen === 'play') { screen = 'paused'; showMessage('Paused — press P to resume', 0); }
    else if (screen === 'paused') { screen = 'play'; msgEl.style.opacity = '0'; }
  });
  $('btn-start').addEventListener('click', function () { Sound.click(); startLevel(0); });
  overBtn.addEventListener('click', function () {
    Sound.click();
    if (world.mode === 'won' && world.level < 2) startLevel(world.level + 1);
    else startLevel(world.level);
  });

  window.addEventListener('keydown', function (e) {
    if (e.key === 'b' || e.key === 'B') setTool('plank');
    else if (e.key === 'r' || e.key === 'R') setTool('rope');
    else if (e.key === 'e' || e.key === 'E') setTool('erase');
    else if (e.key === ' ') {
      e.preventDefault();
      if (screen === 'play' && world.mode === 'build') BridgeWorld.spawnCart(world);
      else if (screen === 'title') startLevel(0);
      else if (screen === 'over') overBtn.click();
    } else if (e.key === 'p' || e.key === 'P') $('btn-pause').click();
    else if (e.key === 'c' || e.key === 'C') $('btn-clear').click();
  });

  // ---- screenshot staging ----
  function runShot(name) {
    let painted = 0;
    function paint() {
      renderer.draw(world, ghostState());
      painted += 1;
      if (painted < 2) requestAnimationFrame(paint);
      else window.__shotReady = true;
    }
    if (name === 'play') {
      BridgeWorld.demoBridge(world, { steps: 60 * 7 });
      screen = 'play';
      titleEl.style.display = 'none';
      updateHud();
      requestAnimationFrame(paint);
    } else if (name === 'end') {
      BridgeWorld.demoBridge(world, { weak: true, steps: 0 });
      // Run until the bridge gives way and the cart is lost (30 s cap). The
      // rotten beams are weakened the moment the cart rolls onto them
      // mid-span, so the collapse happens under the cart, mid-river.
      let weakened = false;
      for (let i = 0; i < 60 * 30 && world.mode === 'test'; i += 1) {
        BridgeWorld.step(world, STEP);
        if (!weakened) {
          const c = BridgeWorld.cartCentre(world);
          if (c && c.x > 520) { BridgeWorld.weakenBeams(world); weakened = true; }
        }
      }
      screen = 'over';
      titleEl.style.display = 'none';
      // No big panel for this shot: the collapsed bridge and the cart in the
      // river are the picture; the loss is a slim banner at the top.
      overEl.style.display = 'none';
      msgEl.textContent = '💦 CART LOST — the bridge snapped mid-crossing!';
      msgEl.style.opacity = '1';
      updateHud();
      requestAnimationFrame(paint);
    } else if (name === 'win') {
      BridgeWorld.demoBridge(world, { steps: 0 });
      // Run until the cart wins (or 30 s cap).
      for (let i = 0; i < 60 * 30 && world.mode === 'test'; i += 1) BridgeWorld.step(world, STEP);
      screen = 'over';
      titleEl.style.display = 'none';
      // No big panel for this shot either: the cart standing on the far bank
      // over the intact truss bridge is the picture; the win is a slim banner.
      overEl.style.display = 'none';
      msgEl.textContent = world.message || '🌾 DELIVERED! The cart made it across!';
      msgEl.style.opacity = '1';
      updateHud();
      requestAnimationFrame(paint);
    } else { // start
      BridgeWorld.resetLevel(world, 0);
      BridgeWorld.addPlank(world, 200, 520, 330, 520);
      BridgeWorld.addPlank(world, 330, 520, 460, 520);
      BridgeWorld.addRope(world, 200, 520, 330, 520);
      for (let i = 0; i < 60 * 2; i += 1) BridgeWorld.step(world, STEP);
      screen = 'title';
      updateHud();
      requestAnimationFrame(paint);
    }
  }

  function runGame() {
    let last = performance.now(), acc = 0;
    function frame(now) {
      requestAnimationFrame(frame);
      acc += Math.min((now - last) / 1000, 0.25);
      last = now;
      if (screen === 'play') {
        while (acc >= STEP) {
          BridgeWorld.step(world, STEP);
          acc -= STEP;
          if (world.mode === 'won' || world.mode === 'lost') { endTest(); break; }
        }
      } else acc = 0;
      if (world.messageT > 0 && screen === 'play') {
        msgEl.textContent = world.message;
        msgEl.style.opacity = '1';
      } else if (screen === 'play') msgEl.style.opacity = '0';
      renderer.draw(world, ghostState());
      updateHud();
    }
    setTool('plank');
    updateHud();
    requestAnimationFrame(frame);
  }

  if (shot) runShot(shot);
  else runGame();
})();
