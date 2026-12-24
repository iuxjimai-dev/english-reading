/* ============================================================
 *  單字對戰的特效和背景音樂（battle.html）
 *  BattleFX：畫在戰鬥區上面的一層 canvas（粉筆灰、星星、字母碎片、光線…），沒有粒子時就不佔效能
 *  BattleMusic：Web Audio 即時合成的原創背景音樂（不用音檔）；念單字時自動變小聲
 * ============================================================ */
var BattleFX = (function () {
  'use strict';
  var cv = null, cx = null, W = 0, H = 0, dpr = 1, parts = [], raf = 0, last = 0, low = false, slow = 0, frames = 0;
  var REDUCE = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var PI2 = Math.PI * 2;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  function attach(canvas) { cv = canvas; cx = cv && cv.getContext ? cv.getContext('2d') : null; resize(); }
  function resize() {
    if (!cx) return;
    var r = cv.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, low ? 1 : 2);
    W = r.width; H = r.height;
    var w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function add(p) { p.t = 0; parts.push(p); if (parts.length > 420) parts.splice(0, parts.length - 420); if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }

  function starPath(r) {
    cx.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; cx.lineTo(q * Math.cos(a), q * Math.sin(a)); }
    cx.closePath();
  }
  function draw(p) {
    var k = p.t / p.life, a = p.fade === 0 ? 1 : Math.max(0, 1 - Math.pow(k, 2));
    if (p.kind === 'ring') {
      var e = 1 - Math.pow(1 - k, 3);
      cx.globalAlpha = 1 - k; cx.strokeStyle = p.c; cx.lineWidth = p.w * (1 - k) + 1;
      cx.beginPath(); cx.arc(p.x, p.y, p.r * e, 0, PI2); cx.stroke(); return;
    }
    if (p.kind === 'slash') {
      var n = Math.min(1, k * 2.4), o = Math.max(0, (k - 0.35) / 0.65);
      var x1 = p.x1 + (p.x2 - p.x1) * o, y1 = p.y1 + (p.y2 - p.y1) * o, x2 = p.x1 + (p.x2 - p.x1) * n, y2 = p.y1 + (p.y2 - p.y1) * n;
      cx.globalAlpha = 1 - k; cx.lineCap = 'round';
      cx.strokeStyle = p.c; cx.lineWidth = p.w; cx.beginPath(); cx.moveTo(x1, y1); cx.lineTo(x2, y2); cx.stroke();
      cx.strokeStyle = '#ffffff'; cx.lineWidth = p.w * 0.42; cx.beginPath(); cx.moveTo(x1, y1); cx.lineTo(x2, y2); cx.stroke(); return;
    }
    if (p.kind === 'beam') {
      var wv = p.w * Math.sin(Math.min(1, k * 1.15) * Math.PI) * (0.9 + 0.1 * Math.sin(p.t * 60));
      if (wv <= 0) return;
      cx.globalAlpha = 0.9; cx.lineCap = 'round';
      [[1, p.c], [0.62, p.c2 || '#ffd3de'], [0.3, '#ffffff']].forEach(function (q) { cx.strokeStyle = q[1]; cx.lineWidth = wv * q[0]; cx.beginPath(); cx.moveTo(p.x1, p.y1); cx.lineTo(p.x2, p.y2); cx.stroke(); });
      return;
    }
    if (p.kind === 'flash') { cx.globalAlpha = (1 - k) * p.a; cx.fillStyle = p.c; cx.fillRect(0, 0, W, H); return; }
    cx.save();
    cx.globalAlpha = a; cx.translate(p.x, p.y); cx.rotate(p.rot || 0);
    var s = p.s * (p.shrink ? 1 - k * 0.7 : 1);
    if (p.kind === 'star') { cx.fillStyle = p.c; starPath(s); cx.fill(); }
    else if (p.kind === 'text') { cx.font = '900 ' + Math.round(s) + 'px Andika, Arial, sans-serif'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineWidth = Math.max(2, s * 0.16); cx.strokeStyle = 'rgba(42,33,64,.85)'; cx.strokeText(p.ch, 0, 0); cx.fillStyle = p.c; cx.fillText(p.ch, 0, 0); }
    else if (p.kind === 'pencil') { cx.fillStyle = '#ffc93d'; cx.fillRect(-s, -s * 0.18, s * 1.7, s * 0.36); cx.fillStyle = '#ff9db5'; cx.fillRect(-s * 1.2, -s * 0.18, s * 0.25, s * 0.36); cx.fillStyle = '#ffe2c2'; cx.beginPath(); cx.moveTo(s * 0.7, -s * 0.18); cx.lineTo(s * 1.15, 0); cx.lineTo(s * 0.7, s * 0.18); cx.fill(); }
    else if (p.kind === 'page') { cx.fillStyle = '#fffdf4'; cx.fillRect(-s * 0.7, -s * 0.9, s * 1.4, s * 1.8); cx.strokeStyle = '#b7a7dd'; cx.lineWidth = 2; cx.beginPath(); for (var i = -1; i < 2; i++) { cx.moveTo(-s * 0.45, i * s * 0.45); cx.lineTo(s * 0.45, i * s * 0.45); } cx.stroke(); }
    else if (p.kind === 'sq') { cx.fillStyle = p.c; cx.fillRect(-s / 2, -s / 2, s, s); }
    else { cx.fillStyle = p.c; cx.beginPath(); cx.arc(0, 0, s, 0, PI2); cx.fill(); }
    cx.restore();
  }
  function frame(now) {
    raf = 0;
    if (!cx) { parts = []; return; }
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    if (last) { frames++; if (now - last > 34) slow++; if (frames >= 90) { if (slow > 45) setLow(); frames = slow = 0; } }
    last = now;
    cx.globalAlpha = 1; cx.clearRect(0, 0, W, H);
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.t += dt;
      if (p.t >= p.life) { parts.splice(i, 1); continue; }
      if (p.vx != null) { p.vy += (p.g || 0) * dt; var d = Math.pow(p.drag || 1, dt * 60); p.vx *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.rot = (p.rot || 0) + (p.vr || 0) * dt; }
      draw(p);
    }
    cx.globalAlpha = 1;
    if (parts.length) raf = requestAnimationFrame(frame); else { cx.clearRect(0, 0, W, H); last = 0; }
  }
  // 手機跑不動時：粒子減半、停掉場景和角色的細部動作
  function setLow() {
    if (low) return;
    low = true; document.documentElement.classList.add('low-fx'); resize();
  }
  function count(n) { return Math.max(1, Math.round(n * (REDUCE ? 0.25 : low ? 0.45 : 1))); }

  function burst(x, y, n, o) {
    o = o || {};
    for (var i = 0, m = count(n); i < m; i++) {
      var a = o.dir != null ? o.dir + rnd(-1, 1) * (o.spread || 0.6) : rnd(0, PI2), v = rnd(0.35, 1) * (o.v || 260);
      add({ kind: o.kind || 'dot', x: x + rnd(-1, 1) * (o.r || 4), y: y + rnd(-1, 1) * (o.r || 4), vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 0), g: o.g == null ? 420 : o.g, drag: o.drag || 0.975, s: rnd(0.6, 1.2) * (o.s || 5), c: pick(o.c || ['#ffffff']), life: rnd(0.7, 1.2) * (o.life || 0.7), rot: rnd(0, PI2), vr: rnd(-7, 7), shrink: true, delay: o.delay || 0, ch: '' });
    }
  }
  // 單字打中魔王後，字母四處飛散
  function letters(x, y, word, c) {
    if (REDUCE) return;
    var ls = String(word).replace(/[^A-Za-z]/g, '').split('').slice(0, 14);
    ls.forEach(function (ch, i) {
      var a = -Math.PI / 2 + (i - (ls.length - 1) / 2) * (2.6 / Math.max(3, ls.length));
      add({ kind: 'text', ch: ch, x: x, y: y, vx: Math.cos(a) * rnd(190, 330), vy: Math.sin(a) * rnd(230, 360), g: 620, drag: 0.985, s: 24, c: pick(c || ['#fff6c9', '#ffe27a']), life: rnd(0.8, 1.1), rot: 0, vr: rnd(-6, 6) });
    });
  }
  function ring(x, y, r, c, w, delay) { if (!REDUCE) add({ kind: 'ring', x: x, y: y, r: r, c: c || '#fff6c9', w: w || 8, life: 0.5, delay: delay || 0 }); }
  function slash(x, y, r, ang, c, delay, w) { if (!REDUCE) add({ kind: 'slash', x1: x - Math.cos(ang) * r, y1: y - Math.sin(ang) * r, x2: x + Math.cos(ang) * r, y2: y + Math.sin(ang) * r, c: c, w: w || 16, life: 0.38, delay: delay || 0 }); }
  function beam(x1, y1, x2, y2, c, w, life, c2) { if (!REDUCE) add({ kind: 'beam', x1: x1, y1: y1, x2: x2, y2: y2, c: c, c2: c2, w: w || 60, life: life || 0.7 }); }
  function flash(c, a, life) { if (!REDUCE) add({ kind: 'flash', c: c, a: a || 0.35, life: life || 0.22 }); }
  // 從天上掉下來（鉛筆雨、書頁、星星）
  function rain(kind, n, x, y, o) {
    o = o || {};
    if (REDUCE) return;
    for (var i = 0, m = count(n); i < m; i++) {
      var tx = x + rnd(-1, 1) * (o.w || 70), sx = tx - rnd(60, 130), sy = -30 - rnd(0, 60), life = 0.42, dx = tx - sx, dy = y + rnd(-30, 40) - sy;
      add({ kind: kind, x: sx, y: sy, vx: dx / life, vy: dy / life, g: 0, drag: 1, s: o.s || 20, c: pick(o.c || ['#ffe27a']), life: life, fade: 0, rot: kind === 'pencil' ? Math.atan2(dy, dx) : rnd(0, PI2), vr: kind === 'pencil' ? 0 : rnd(-8, 8), delay: i * (o.gap || 0.045) });
    }
  }
  function clear() { parts = []; if (cx) cx.clearRect(0, 0, W, H); }
  return { attach: attach, resize: resize, burst: burst, letters: letters, ring: ring, slash: slash, beam: beam, flash: flash, rain: rain, clear: clear, REDUCE: REDUCE, _count: function () { return parts.length; }, _low: setLow };
})();

var BattleMusic = (function () {
  'use strict';
  var ctx = null, gain = null, timer = 0, step = 0, next = 0, mode = '', noise = null, VOL = 0.16, ducked = false;
  // 和弦（根音的 MIDI 音高）：一般 Am–F–C–G；隱藏魔王 Dm–B♭–Gm–A
  var CHORDS = { normal: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], hidden: [[50, 53, 57], [46, 50, 53], [43, 46, 50], [45, 49, 52]] };
  var LEAD = [76, 0, 74, 72, 0, 69, 72, 0, 72, 0, 69, 67, 0, 65, 69, 0, 67, 0, 72, 76, 0, 79, 76, 0, 74, 0, 71, 74, 0, 79, 74, 0];
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function note(t, m, dur, type, v, lp) {
    var o = ctx.createOscillator(), g = ctx.createGain(), n = o;
    o.type = type; o.frequency.value = hz(m);
    if (lp) { var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); n = f; }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(g); g.connect(gain); o.start(t); o.stop(t + dur + 0.03);
  }
  function kick(t) { var o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.11); g.gain.setValueAtTime(0.75, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16); o.connect(g); g.connect(gain); o.start(t); o.stop(t + 0.18); }
  function hat(t, v, f) {
    if (!noise) { noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate); var d = noise.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    var s = ctx.createBufferSource(), g = ctx.createGain(), h = ctx.createBiquadFilter();
    s.buffer = noise; h.type = 'highpass'; h.frequency.value = f || 6500; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06); s.connect(h); h.connect(g); g.connect(gain); s.start(t); s.stop(t + 0.08);
  }
  function tick() {
    if (!ctx || document.hidden) { if (ctx) next = ctx.currentTime + 0.1; return; }
    var rage = mode.indexOf('rage') >= 0, hid = mode.indexOf('hidden') >= 0, dt = 60 / (rage ? 150 : hid ? 112 : 124) / 4;
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + 0.3) {
      var ch = CHORDS[hid ? 'hidden' : 'normal'][Math.floor(step / 16) % 4], s = step % 16, t = next;
      if (s % 4 === 0) kick(t);
      if (s % 4 === 2 || rage) hat(t, s % 4 === 2 ? 0.16 : 0.07);
      if (s === 4 || s === 12) hat(t, 0.3, 2200);
      if ([0, 3, 6, 8, 11, 14].indexOf(s) >= 0) note(t, ch[0] - 12, dt * 2, 'triangle', 0.5);
      note(t, ch[[0, 1, 2, 1][step % 4]] + 12, dt * 1.4, 'square', 0.07, 1800);
      var m = LEAD[Math.floor(step / 2) % 32];
      if (step % 2 === 0 && m && (rage || Math.floor(step / 64) % 2 === 1)) note(t, hid ? m - 7 : m, dt * 2.6, 'square', 0.1, 2400);
      step++; next += dt;
    }
  }
  function ramp(v, sec) { if (!gain) return; try { var t = ctx.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t); gain.gain.linearRampToValueAtTime(Math.max(0.0001, v), t + sec); } catch (e) { /* 忽略 */ } }
  return {
    start: function (c, m) {
      this.stop();
      if (!c) return;
      ctx = c; mode = m || 'normal'; step = 0; next = ctx.currentTime + 0.1;
      try { gain = ctx.createGain(); gain.gain.value = ducked ? VOL * 0.2 : VOL; gain.connect(ctx.destination); } catch (e) { gain = null; return; }
      timer = setInterval(tick, 110);
    },
    rage: function () { if (timer && mode.indexOf('rage') < 0) mode += '-rage'; },
    stop: function () {
      clearInterval(timer); timer = 0;
      if (gain) { var g = gain; ramp(0, 0.25); gain = null; setTimeout(function () { try { g.disconnect(); } catch (e) { /* 忽略 */ } }, 400); }
    },
    duck: function (on) { ducked = on; if (gain) ramp(on ? VOL * 0.2 : VOL, on ? 0.08 : 0.35); },   // 念單字時變小聲
    playing: function () { return !!timer; }
  };
})();
