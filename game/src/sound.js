// sound.js — tiny WebAudio synth for Monsoon Bridge. No audio files.
// Classic script: exposes window.Sound.
(function () {
  'use strict';
  let ctx = null;
  let enabled = true;
  function ac() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, type, vol, slideTo) {
    if (!enabled) return;
    const c = ac(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), c.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.12, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    o.connect(g); g.connect(c.destination);
    o.start(); o.stop(c.currentTime + dur + 0.02);
  }
  function noise(dur, vol, low) {
    if (!enabled) return;
    const c = ac(); if (!c) return;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low || 1200;
    const g = c.createGain(); g.gain.setValueAtTime(vol || 0.15, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    src.connect(f); f.connect(g); g.connect(c.destination); src.start();
  }
  window.Sound = {
    place: function () { tone(180, 0.08, 'triangle', 0.15, 90); noise(0.05, 0.06, 900); },
    snap: function () { noise(0.25, 0.25, 500); tone(120, 0.3, 'sawtooth', 0.1, 40); },
    splash: function () { noise(0.4, 0.2, 700); tone(300, 0.3, 'sine', 0.06, 80); },
    deliver: function () { tone(523, 0.12, 'sine', 0.14); setTimeout(function () { tone(659, 0.12, 'sine', 0.14); }, 110); setTimeout(function () { tone(784, 0.22, 'sine', 0.16); }, 220); },
    click: function () { tone(660, 0.05, 'square', 0.05); },
    toggle: function () { enabled = !enabled; return enabled; },
    isEnabled: function () { return enabled; },
  };
})();
