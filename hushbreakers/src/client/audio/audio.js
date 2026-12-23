// 音樂與音效：全部即時合成，沒有音檔。
// 音樂會跟著英文走：連續答對，樂器一層一層加進來；聲量變弱，整個世界會像沉到水裡一樣悶掉。
const BPM = 116, S16 = 60 / BPM / 4;
const N = n => 440 * Math.pow(2, (n - 69) / 12);
// D 小調：Dm B♭ F C ｜ Gm Dm A A
const CH = [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55], [43, 46, 50], [50, 53, 57], [45, 49, 52], [45, 49, 55]];
const BASS = [38, 34, 41, 36, 31, 38, 33, 33];
const LEAD = [[74, 0, 0, 77, 0, 76, 74, 0, 72, 0, 74, 0, 0, 0, 69, 0], [70, 0, 0, 74, 0, 72, 70, 0, 69, 0, 70, 0, 0, 0, 65, 0], [69, 0, 0, 72, 0, 74, 77, 0, 76, 0, 77, 0, 0, 0, 72, 0], [76, 0, 0, 79, 0, 77, 76, 0, 74, 0, 72, 0, 0, 0, 67, 0], [70, 0, 74, 0, 79, 0, 0, 77, 74, 0, 70, 0, 74, 0, 0, 0], [69, 0, 74, 0, 77, 0, 0, 76, 74, 0, 69, 0, 74, 0, 0, 0], [73, 0, 76, 0, 81, 0, 0, 79, 76, 0, 73, 0, 76, 0, 0, 0], [73, 0, 76, 0, 79, 0, 81, 0, 82, 0, 81, 0, 79, 0, 76, 0]];
export class Audio {
  constructor() { this.vol = { music: .55, sfx: .8 }; this.layer = 0; this.voice = 1; this.mode = 'off'; this.beat = 0; this.level = 0; this.step = 0; this.next = 0; }
  start() {
    if (this.c) { if (this.c.state === 'suspended') this.c.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C({ latencyHint: 'interactive' });
    this.out = c.createDynamicsCompressor(); this.out.threshold.value = -14; this.out.ratio.value = 5; this.out.connect(c.destination);
    this.mus = c.createGain(); this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 18000; this.duck = c.createGain(); this.mus.connect(this.lp).connect(this.duck).connect(this.out); this.sfx = c.createGain(); this.sfx.connect(this.out);
    const len = c.sampleRate * 1.8, ir = c.createBuffer(2, len, c.sampleRate); for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); } this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = .3; this.rev.connect(rg); rg.connect(this.lp);
    const nb = c.createBuffer(1, c.sampleRate, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = nb; this.setVol(); this.next = c.currentTime + .1; this.timer = setInterval(() => this.tick(), 40);
  }
  setVol(v) { if (v) Object.assign(this.vol, v); if (this.c) { this.mus.gain.setTargetAtTime(this.vol.music * .5, this.c.currentTime, .1); this.sfx.gain.setTargetAtTime(this.vol.sfx * .7, this.c.currentTime, .05); } }
  setMode(m) { if (m !== this.mode) { this.mode = m; if (m === 'battle') this.step = 0; } }
  setState(layer, voice, silent) { this.layer = layer; this.voice = voice; if (!this.c) return; const f = silent ? 260 : voice > .5 ? 18000 : 500 + Math.pow(voice * 2, 2.2) * 9000; this.lp.frequency.setTargetAtTime(f, this.c.currentTime, .35); }
  duckFor(s) { if (!this.c) return; const t = this.c.currentTime, g = this.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(.32, t, .05); g.setTargetAtTime(1, t + s, .3); }
  osc(t, f, d, type, v, dst, { a = .005, f2, det = 0, q } = {}) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d); o.detune.value = det; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(.0008, t + d); if (q) { const b = c.createBiquadFilter(); b.type = q.t || 'lowpass'; b.frequency.setValueAtTime(q.f, t); if (q.f2) b.frequency.exponentialRampToValueAtTime(q.f2, t + d); b.Q.value = q.q ?? 1; o.connect(b).connect(g); } else o.connect(g); g.connect(dst); o.start(t); o.stop(t + d + .05); return g; }
  nz(t, d, v, dst, type, f, f2, q = 1) { const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + d); b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(b).connect(g).connect(dst); s.start(t, Math.random() * .4); s.stop(t + d + .02); }
  tick() {
    const c = this.c; if (!c || c.state !== 'running') return; if (this.next < c.currentTime - .3) this.next = c.currentTime + .05;
    while (this.next < c.currentTime + .16) { if (this.mode !== 'off') this.play16(this.step, this.next); this.step++; this.next += S16; }
  }
  play16(s, t) {
    const bar = Math.floor(s / 16) % 8, i = s % 16, ch = CH[bar], L = this.mode === 'menu' ? -1 : this.layer, M = this.mus;
    if (i === 0) for (const n of ch) for (const d of [-7, 7]) this.osc(t, N(n + 12), S16 * 17, 'sawtooth', .028, M, { a: .25, det: d, q: { f: 700 + Math.max(0, L) * 260, q: .7 } });
    if (L < 0) { if (i % 2 === 0) { const n = ch[(i / 2) % 3] + 24 + (i % 8 === 6 ? 12 : 0), g = this.osc(t, N(n), .7, 'triangle', .07, M); g.connect(this.rev); } if (i === 0) this.osc(t, N(BASS[bar]), S16 * 14, 'sine', .22, M, { a: .03 }); this.mark(t, i % 4 === 0 ? .5 : 0); return; }
    // 低音與大鼓（低語）
    const bp = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1][i]; if (bp) this.osc(t, N(BASS[bar] + (i === 10 ? 12 : 0)), S16 * 1.8, 'sawtooth', .17, M, { q: { f: 520 + L * 160, f2: 130, q: 5 } });
    const kick = L >= 1 ? i % 4 === 0 : i % 8 === 0; if (kick) { this.osc(t, 150, .24, 'sine', .6, M, { f2: 42, a: .002 }); this.mark(t, 1); }
    if (i % 4 === 2) this.nz(t, .05, .09, M, 'highpass', 8000);
    if (L >= 1) { if (i === 4 || i === 12) { this.nz(t, .17, .3, M, 'bandpass', 1900, 900, .8); this.osc(t, 210, .1, 'triangle', .2, M, { f2: 130 }); } if (i % 2 === 1) this.nz(t, .03, .05, M, 'highpass', 9500); const n = ch[[0, 1, 2, 1][i % 4]] + 24 + (i % 8 > 3 ? 12 : 0); this.osc(t, N(n), .16, 'square', .028, M, { q: { f: 2600, q: 2 } }).connect(this.rev); }
    if (L >= 2) { const n = LEAD[bar][i]; if (n) { this.osc(t, N(n), .34, 'sawtooth', .05, M, { det: 6, q: { f: 3800, f2: 1500, q: 1.4 } }).connect(this.rev); this.osc(t, N(n), .34, 'square', .024, M, { det: -6 }); } if (i % 8 === 7) this.nz(t, .06, .1, M, 'bandpass', 3000); }
    if (L >= 3) { if (i % 8 === 0) for (const n of ch) this.osc(t, N(n + 24), S16 * 7.5, 'sawtooth', .022, M, { a: .05, det: (n % 3) * 5 - 5, q: { t: 'bandpass', f: 900, q: 1.6 } }).connect(this.rev); const n = LEAD[bar][i]; if (n) this.osc(t, N(n + 12), .22, 'triangle', .06, M).connect(this.rev); if (bar % 4 === 3 && i > 11) this.osc(t, 190 - (i - 12) * 22, .16, 'sine', .4, M, { f2: 70 }); }
  }
  mark(t, v) { const w = Math.max(0, (t - this.c.currentTime) * 1000); setTimeout(() => { this.beat = Math.max(this.beat, v); }, w); }
  frame(dt) { this.beat = Math.max(0, this.beat - dt * 4.5); }
  get now() { return this.c ? this.c.currentTime : 0; }
  chord() { return CH[Math.floor(this.step / 16) % 8]; }
  // ── 音效 ──
  fx(name, o = {}) {
    if (!this.c || this.c.state !== 'running') return; const t = this.now, S = this.sfx, v = o.v ?? 1, P = (f, d, ty, g, x) => this.osc(t + (x?.at || 0), f, d, ty, g * v, S, x);
    switch (name) {
      case 'ok': { const c = this.chord(), up = Math.min(12, (o.streak || 0) * 1), ns = [c[0], c[1], c[2], c[0] + 12]; ns.forEach((n, i) => { const g = P(N(n + 24 + (up > 5 ? 12 : 0)), .5, 'triangle', .3, { at: i * .045 }); g.connect(this.rev); P(N(n + 36), .25, 'sine', .1, { at: i * .045 }); }); break; }
      case 'tier': [0, 1, 2, 3, 4, 5].forEach(i => { const c = this.chord(); P(N(c[i % 3] + 24 + 12 * Math.floor(i / 3)), .55, 'sawtooth', .1, { at: i * .06, q: { f: 4200, f2: 900, q: 2 } }).connect(this.rev); }); this.nz(t, .7, .14 * v, S, 'highpass', 2000, 9000); break;
      case 'no': P(155, .3, 'sawtooth', .22, { f2: 92, q: { f: 700, q: 1 } }); P(164, .3, 'square', .1, { f2: 88, q: { f: 500 } }); break;
      case 'key': P(N([62, 64, 65, 67, 69][o.i % 5]), .5, 'triangle', .25).connect(this.rev); break;
      case 'shot': { const k = o.k || 0, n = this.chord()[(o.i || 0) % 3] + 36; P(N(n), .13, 'square', .11 + k * .015, { f2: N(n - 7), q: { f: 5200, f2: 900, q: 3 } }); P(N(n - 12), .16, 'triangle', .26, { f2: N(n - 24) }); this.nz(t, .05, .12 * v, S, 'highpass', 3500); break; }
      case 'dry': P(320, .05, 'square', .08); P(240, .06, 'square', .08, { at: .06 }); break;
      case 'hit': P(880 + (o.i || 0) * 60, .07, 'square', .16, { q: { f: 4200 } }); P(1320, .05, 'sine', .16); break;
      case 'shield': P(1700, .12, 'sine', .12, { f2: 2300 }); break;
      case 'elim': [0, 4, 7, 12, 16].forEach((d, i) => P(N(69 + d), .3, 'square', .1, { at: i * .05, q: { f: 3800 } }).connect(this.rev)); this.nz(t, .4, .3 * v, S, 'bandpass', 1200, 300); P(120, .35, 'sine', .5, { f2: 40 }); break;
      case 'hurt': P(210, .2, 'sawtooth', .28, { f2: 80, q: { f: 900 } }); this.nz(t, .12, .25 * v, S, 'lowpass', 900); break;
      case 'down': P(440, 1.1, 'sawtooth', .22, { f2: 55, q: { f: 2000, f2: 200 } }); this.nz(t, .8, .22 * v, S, 'lowpass', 1600, 120); break;
      case 'spawn': [0, 7, 12].forEach((d, i) => P(N(57 + d), .5, 'triangle', .22, { at: i * .08 }).connect(this.rev)); break;
      case 'dash': this.nz(t, .24, .34 * v, S, 'bandpass', 500, 3600, 1.2); break;
      case 'jump': P(260, .12, 'sine', .14, { f2: 430 }); break;
      case 'land': P(110, .1, 'sine', .22, { f2: 60 }); break;
      case 'pad': P(90, .4, 'sine', .7, { f2: 210 }); this.nz(t, .12, .3 * v, S, 'lowpass', 700); break;
      case 'pick': [0, 5, 9].forEach((d, i) => P(N(76 + d), .22, 'triangle', .2, { at: i * .05 })); break;
      case 'hint': P(N(81), .3, 'sine', .14); break;
      case 'charge': P(80, .6, 'sawtooth', .24, { f2: 900, a: .3, q: { f: 400, f2: 6000, q: 6 } }); this.nz(t, .6, .2 * v, S, 'bandpass', 300, 5000, 2); break;
      case 'boom': P(95, 1.6, 'sine', .95, { f2: 24 }); this.nz(t, 1.3, .7 * v, S, 'lowpass', 3500, 90); this.chord().forEach((n, i) => { P(N(n + 24), 1.5, 'sawtooth', .12, { det: i * 6, q: { f: 5000, f2: 300 } }).connect(this.rev); P(N(n + 36), 1.2, 'square', .05).connect(this.rev); }); break;
      case 'storm': [0, 3, 7, 12].forEach((d, i) => P(N(50 + d), 1.1, 'sawtooth', .15, { at: i * .09, q: { f: 900, f2: 3200, q: 3 } }).connect(this.rev)); break;
      case 'warn': P(N(57), .18, 'square', .16, { q: { f: 1400 } }); P(N(56), .22, 'square', .16, { at: .2, q: { f: 1400 } }); break;
      case 'heart': P(62, .16, 'sine', .8, { f2: 40 }); P(56, .16, 'sine', .55, { at: .2, f2: 36 }); break;
      case 'count': P(N(69), .2, 'square', .15, { q: { f: 2400 } }).connect(this.rev); break;
      case 'go': [0, 4, 7, 12].forEach(d => P(N(69 + d), .8, 'sawtooth', .09, { q: { f: 5000, f2: 700 } }).connect(this.rev)); break;
      case 'ui': P(N(76), .07, 'triangle', .14); break;
      case 'win': [0, 4, 7, 12, 7, 12, 16, 19].forEach((d, i) => P(N(62 + d), .6, 'sawtooth', .1, { at: i * .11, q: { f: 4200, f2: 900 } }).connect(this.rev)); break;
      case 'lose': [12, 8, 7, 3, 0].forEach((d, i) => P(N(50 + d), .7, 'triangle', .26, { at: i * .17 }).connect(this.rev)); break;
    }
  }
}
