// 音效和音樂：全部用 Web Audio 即時合成，不需要音檔，也沒有版權問題
import { clamp, rnd, pick } from '../core/util.js';
const f = (n) => 440 * Math.pow(2, (n - 69) / 12);
export class Audio {
  constructor() { this.vol = { music: 0.55, sfx: 0.8 }; this.loops = {}; this.on = false; }
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = (this.ctx = new C()); this.master = c.createGain(); const cmp = c.createDynamicsCompressor(); cmp.threshold.value = -16; cmp.ratio.value = 5; this.master.connect(cmp).connect(c.destination);
    this.sfx = c.createGain(); this.mus = c.createGain(); this.sfx.connect(this.master); this.mus.connect(this.master);
    // 小小的殘響
    const len = c.sampleRate * 1.6, ir = c.createBuffer(2, len, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    this.rev = c.createConvolver(); this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.22; this.rev.connect(rg).connect(this.master);
    const nl = c.sampleRate * 2, nb = c.createBuffer(1, nl, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1; this.nb = nb;
    this.setVol(); this.on = true; this._music();
  }
  setVol(v) { if (v) Object.assign(this.vol, v); if (!this.ctx) return; const t = this.ctx.currentTime; this.sfx.gain.setTargetAtTime(this.vol.sfx, t, 0.05); this.mus.gain.setTargetAtTime(this.vol.music * 0.5, t, 0.1); }
  suspend(b) { if (!this.ctx) return; b ? this.ctx.suspend() : this.ctx.resume(); }
  tone(fr, { t = 0, d = 0.2, type = 'sine', v = 0.2, to = null, a = 0.005, rev = 0, bus = this.sfx, q = null } = {}) {
    const c = this.ctx; if (!c) return; const s = c.currentTime + t, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(fr, s); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + d);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(v, s + a); g.gain.exponentialRampToValueAtTime(0.0001, s + d); o.connect(g); let n = g; if (q) { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = q; g.connect(b); n = b; } n.connect(bus); if (rev) { const r = c.createGain(); r.gain.value = rev; n.connect(r).connect(this.rev); } o.start(s); o.stop(s + d + 0.05);
  }
  noise({ t = 0, d = 0.1, v = 0.2, fr = 2000, q = 1, type = 'bandpass', to = null, a = 0.002, rev = 0 } = {}) {
    const c = this.ctx; if (!c) return; const s = c.currentTime + t, n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.nb; n.loop = true; b.type = type; b.frequency.setValueAtTime(fr, s); if (to) b.frequency.exponentialRampToValueAtTime(to, s + d); b.Q.value = q;
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(v, s + a); g.gain.exponentialRampToValueAtTime(0.0001, s + d); n.connect(b).connect(g).connect(this.sfx); if (rev) { const r = c.createGain(); r.gain.value = rev; g.connect(r).connect(this.rev); } n.start(s, Math.random()); n.stop(s + d + 0.05);
  }
  play(n, x = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return; const T = (...a) => this.tone(...a), N = (o) => this.noise(o);
    ({
      tap: () => { T(660, { d: 0.07, v: 0.09, type: 'triangle', to: 880 }); },
      back: () => T(520, { d: 0.09, v: 0.09, type: 'triangle', to: 360 }),
      pick: () => { T(520, { d: 0.09, v: 0.12, to: 900 }); N({ d: 0.04, v: 0.05, fr: 3000 }); },
      drop: () => { T(210, { d: 0.12, v: 0.25, to: 110 }); N({ d: 0.05, v: 0.09, fr: 900 }); },
      door: () => { N({ d: 0.35, v: 0.12, fr: 300, to: 900, q: 0.7 }); T(130, { d: 0.16, v: 0.22, to: 80 }); T(1400, { t: 0.05, d: 0.05, v: 0.03 }); },
      doorclose: () => { N({ d: 0.22, v: 0.15, fr: 700, to: 200, q: 0.7 }); T(95, { t: 0.13, d: 0.18, v: 0.35, to: 55 }); },
      chop: () => { N({ d: 0.045, v: 0.32 * x, fr: 2300, q: 0.8 }); T(230 + rnd(-20, 20), { d: 0.08, v: 0.3 * x, to: 120, type: 'triangle' }); },
      crackS: () => { N({ d: 0.03, v: 0.25, fr: 4200 }); T(900, { d: 0.03, v: 0.1, type: 'square' }); },
      crack: () => { [0, 0.03, 0.07].forEach((t) => N({ t, d: 0.03, v: 0.28, fr: 3400 + t * 9000 })); T(180, { t: 0.13, d: 0.16, v: 0.18, to: 90 }); },
      splash: () => { N({ d: 0.25, v: 0.16, fr: 900, to: 2400, q: 0.8 }); [0, 0.05, 0.11].forEach((t) => T(rnd(500, 900), { t, d: 0.08, v: 0.09, to: 1300 })); },
      bubble: () => T(rnd(260, 620), { d: 0.07, v: 0.05, to: rnd(700, 1200) }),
      whisk: () => { N({ d: 0.09, v: 0.07 * x, fr: rnd(2600, 3800), q: 2 }); T(rnd(1700, 2300), { d: 0.05, v: 0.02 * x, type: 'triangle' }); },
      squish: () => { N({ d: 0.14, v: 0.12, fr: 420, to: 180, q: 1.4 }); T(150, { d: 0.12, v: 0.13, to: 90 }); },
      shake: () => { N({ d: 0.05, v: 0.16, fr: rnd(5200, 7600), q: 1.2 }); }, squeeze: () => { N({ d: 0.18, v: 0.08, fr: 500, to: 260, q: 2 }); T(260, { d: 0.14, v: 0.08, to: 140 }); },
      pour: () => { for (let i = 0; i < 5; i++) T(rnd(380, 700), { t: i * 0.05, d: 0.08, v: 0.05, to: rnd(800, 1100) }); N({ d: 0.3, v: 0.06, fr: 1300, q: 1 }); },
      flip: () => { N({ d: 0.2, v: 0.09, fr: 500, to: 2600, q: 1 }); }, land: () => { N({ d: 0.35, v: 0.2, fr: 4200, q: 0.6 }); T(140, { d: 0.1, v: 0.2, to: 70 }); },
      sizzle: () => N({ d: 0.6, v: 0.2, fr: 5200, q: 0.5 }),
      ding: () => { T(1568, { d: 1.1, v: 0.16, rev: 0.6 }); T(3136, { d: 0.5, v: 0.05 }); }, bell: () => { T(1318, { d: 0.9, v: 0.14, rev: 0.7 }); T(1760, { t: 0.12, d: 1.1, v: 0.12, rev: 0.7 }); T(2637, { d: 0.4, v: 0.03 }); },
      plate: () => { T(2100, { d: 0.35, v: 0.09, rev: 0.3 }); T(3300, { d: 0.18, v: 0.05 }); N({ d: 0.03, v: 0.08, fr: 5000 }); },
      coin: () => { T(988, { d: 0.09, v: 0.1, type: 'square', q: 3000 }); T(1318, { t: 0.08, d: 0.35, v: 0.1, type: 'square', q: 3200, rev: 0.3 }); },
      ok: () => { [0, 4, 7].forEach((k, i) => T(f(72 + k), { t: i * 0.07, d: 0.3, v: 0.11, type: 'triangle', rev: 0.4 })); },
      star: () => T(f(79 + 3 * x), { d: 0.5, v: 0.13, type: 'triangle', rev: 0.6 }),
      unlock: () => { [0, 4, 7, 12, 16, 19].forEach((k, i) => T(f(67 + k), { t: i * 0.08, d: 0.6, v: 0.11, type: 'triangle', rev: 0.7 })); },
      fanfare: () => { [[60, 0], [64, 0.12], [67, 0.24], [72, 0.36], [76, 0.36], [79, 0.52]].forEach(([k, t]) => T(f(k + 7), { t, d: 0.75, v: 0.1, type: 'triangle', rev: 0.8 })); },
      oops: () => { T(330, { d: 0.18, v: 0.13, type: 'triangle', to: 262 }); T(262, { t: 0.17, d: 0.3, v: 0.13, type: 'triangle', to: 196 }); },
      blender: () => {}, steam: () => N({ d: 0.9, v: 0.1, fr: 3500, to: 1200, q: 0.4, a: 0.1 }),
      squeak: () => this.voice('hi'), step: () => N({ d: 0.03, v: 0.025, fr: rnd(500, 900), q: 1 }), heart: () => { T(f(76), { d: 0.25, v: 0.09, rev: 0.5 }); T(f(83), { t: 0.1, d: 0.4, v: 0.09, rev: 0.5 }); },
      camera: () => { N({ d: 0.05, v: 0.2, fr: 2600 }); N({ t: 0.09, d: 0.07, v: 0.16, fr: 1700 }); }, page: () => N({ d: 0.22, v: 0.09, fr: 2600, to: 5200, q: 0.6, a: 0.05 }),
    })[n]?.();
  }
  // 倉鼠的聲音：吱吱、嗯～、驚訝、咀嚼
  voice(m = 'hi', pitch = 1) {
    if (!this.ctx || this.ctx.state !== 'running') return; const p = pitch * 1250, S = (a, b, t, d, v = 0.09) => { this.tone(a, { t, d, v, to: b, type: 'sine', rev: 0.15 }); this.tone(a * 2.01, { t, d: d * 0.7, v: v * 0.22, to: b * 2, type: 'triangle' }); };
    ({ hi: () => { S(p, p * 1.45, 0, 0.09); S(p * 1.2, p * 1.6, 0.13, 0.1); }, happy: () => { for (let i = 0; i < 4; i++) S(p * (1 + i * 0.09), p * (1.45 + i * 0.09), i * 0.1, 0.08); }, yum: () => { S(p * 0.75, p * 0.95, 0, 0.2); S(p * 0.95, p * 0.7, 0.2, 0.34); }, hmm: () => { S(p * 0.7, p * 0.62, 0, 0.25); S(p * 0.62, p * 0.9, 0.3, 0.22); }, sad: () => { S(p * 0.95, p * 0.55, 0, 0.42); }, wow: () => S(p * 0.7, p * 1.9, 0, 0.36), laugh: () => { for (let i = 0; i < 5; i++) S(p * 1.3, p * 1.05, i * 0.085, 0.06); }, munch: () => { this.noise({ d: 0.05, v: 0.1, fr: rnd(1300, 2200), q: 1.2 }); this.tone(rnd(180, 260), { d: 0.05, v: 0.05 }); } })[m]?.();
  }
  // 持續的聲音：油鍋、沸騰、水聲、果汁機、烤箱
  loop(name, level) {
    const c = this.ctx; if (!c) return; let L = this.loops[name];
    if (!L) {
      if (level <= 0.01) return; const n = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.nb; n.loop = true; g.gain.value = 0;
      const cfg = { sizzle: ['highpass', 3800, 0.6], boil: ['lowpass', 420, 2.2], water: ['bandpass', 1500, 0.5], blender: ['bandpass', 720, 1.5], fire: ['lowpass', 240, 0.6], oven: ['lowpass', 170, 0.6] }[name]; b.type = cfg[0]; b.frequency.value = cfg[1]; b.Q.value = cfg[2]; n.connect(b).connect(g).connect(this.sfx); n.start(0, Math.random()); L = this.loops[name] = { g, b, extra: null, lv: 0 };
      if (name === 'blender') { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 118; const og = c.createGain(); og.gain.value = 0.35; o.connect(og).connect(g); o.start(); L.extra = o; }
    }
    if (Math.abs(L.lv - level) > 0.004 || level === 0) { L.lv = level; L.g.gain.setTargetAtTime(level * { sizzle: 0.17, boil: 0.5, water: 0.16, blender: 0.16, fire: 0.16, oven: 0.12 }[name], c.currentTime, 0.12); }
    if (name === 'sizzle' && level > 0.1 && Math.random() < level * 0.35) this.noise({ d: rnd(0.01, 0.05), v: rnd(0.03, 0.12) * level, fr: rnd(3000, 8500), q: 2 });
    if (name === 'boil' && level > 0.1 && Math.random() < level * 0.28) this.play('bubble');
  }
  hushLoops() { for (const k in this.loops) this.loop(k, 0); }
  // ── 背景音樂：三首輕柔的小曲，音樂盒＋木琴＋柔軟和弦 ──
  _music() {
    const S = [ // [和弦（根音, 組成）], 旋律（音階級數, null 休止）
      { bpm: 84, key: 60, ch: [[0, 4, 7, 11], [9, 12, 16, 19], [5, 9, 12, 16], [7, 11, 14, 17]], mel: [[7, null, 4, 7, 9, null, 7, null], [12, null, 11, 9, 7, null, 4, null], [9, null, 7, 5, 9, null, 12, null], [11, null, 9, 7, 11, null, 14, null]] },
      { bpm: 76, key: 65, ch: [[0, 4, 7, 14], [4, 7, 11, 14], [9, 12, 16, 19], [5, 9, 12, 14]], mel: [[12, null, null, 11, 7, null, 4, null], [11, null, null, 7, 4, null, 2, null], [12, null, 16, null, 14, 12, 7, null], [9, null, 12, null, 14, null, null, null]] },
      { bpm: 96, key: 62, ch: [[0, 4, 7, 9], [5, 9, 12, 14], [2, 5, 9, 12], [7, 11, 14, 17]], mel: [[7, 9, 12, null, 9, 7, 4, null], [5, 9, 12, null, 14, 12, 9, null], [9, null, 5, 9, 12, null, 9, null], [11, 14, null, 11, 7, null, 2, null]] },
    ];
    let song = 0, bar = 0, next = this.ctx.currentTime + 0.4; const B = this.mus;
    const sched = () => {
      if (!this.ctx) return; const c = this.ctx;
      while (next < c.currentTime + 0.6) {
        const s = S[song], beat = 60 / s.bpm / 2, t = next - c.currentTime, ch = s.ch[bar % 4], M = s.mel[(bar + (bar >> 2 & 1 ? 2 : 0)) % 4], rest = bar % 16 >= 14;
        ch.forEach((n, i) => { this.tone(f(s.key - 12 + n), { t: Math.max(0, t), d: beat * 8, v: 0.045, a: 0.35, type: 'sine', bus: B }); if (!rest) this.tone(f(s.key + n), { t: Math.max(0, t + beat * (i * 2 + 1)), d: 0.6, v: 0.05, type: 'triangle', bus: B, rev: 0.25 }); });
        this.tone(f(s.key - 24 + ch[0]), { t: Math.max(0, t), d: beat * 4, v: 0.1, bus: B, a: 0.02 });
        if (!rest) M.forEach((n, i) => { if (n == null || (bar % 8 > 5 && i % 2)) return; const oc = bar % 8 > 3 ? 24 : 12; this.tone(f(s.key + oc + n), { t: Math.max(0, t + i * beat), d: 1.1, v: 0.075, bus: B, rev: 0.6 }); this.tone(f(s.key + oc + n) * 3, { t: Math.max(0, t + i * beat), d: 0.16, v: 0.012, bus: B }); });
        next += beat * 8; bar++; if (bar >= 32) { bar = 0; song = (song + 1) % S.length; next += 1.2; }
      }
    };
    sched(); setInterval(() => { if (this.ctx.state === 'running') { if (next < this.ctx.currentTime) next = this.ctx.currentTime + 0.1; sched(); } }, 220);
  }
}
