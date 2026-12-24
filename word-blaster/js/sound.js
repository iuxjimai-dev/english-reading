// 音效和背景音樂都用程式即時合成，沒有音檔。唸單字時會自動變小聲。
const AC = window.AudioContext || window.webkitAudioContext;
const FX = 0.5, MUSIC = 0.16;
let ctx, fx, music, noise, timer = 0, beat = 0, nextT = 0, quietUntil = 0, voices = 0;
const last = {};
export const sound = { fx: true, music: true };

// 要在手指或滑鼠點擊時呼叫，手機才允許出聲
export function wake() {
  if (!AC) return;
  if (!ctx) {
    try { ctx = new AC(); } catch { return; }
    const lim = ctx.createDynamicsCompressor(); lim.connect(ctx.destination);
    fx = ctx.createGain(); fx.connect(lim); music = ctx.createGain(); music.gain.value = 0; music.connect(lim);
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    level();
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
}
function level() {
  if (!ctx) return;
  const t = ctx.currentTime, q = t < quietUntil;
  fx.gain.setTargetAtTime(sound.fx ? FX * (q ? 0.3 : 1) : 0, t, 0.05);
  music.gain.setTargetAtTime(sound.music && timer ? MUSIC * (q ? 0.12 : 1) : 0, t, 0.08);
}
export function setSound(o) { Object.assign(sound, o); level(); }
export function quiet(sec) { if (!ctx) return; quietUntil = ctx.currentTime + sec; level(); setTimeout(level, sec * 1000 + 60); }

// 一個音：f 起始頻率、to 結束頻率、d 長度、v 音量、w 波形、at 延遲
function tone(f, to, d, v = 0.3, w = 'sine', at = 0, out = fx) {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = w; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(out); voices++; o.onended = () => { voices--; g.disconnect(); }; o.start(t); o.stop(t + d + 0.02);
}
function hiss(f, d, v = 0.3, type = 'bandpass', at = 0) {
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; b.type = type; b.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  s.connect(b).connect(g).connect(fx); voices++; s.onended = () => { voices--; g.disconnect(); }; s.start(t, Math.random() * 0.2); s.stop(t + d);
}
const run = (notes, gap, v, w, d = 0.2) => notes.forEach((n, i) => tone(n, n, d, v, w, i * gap));
const S = {
  bubble: (v) => tone(420, 900, 0.09, 0.35 * v),
  banana: (v) => tone(700, 260, 0.13, 0.3 * v, 'triangle'),
  sword: (v) => hiss(1600, 0.16, 0.4 * v),
  dog: (v) => { tone(330, 520, 0.07, 0.25 * v, 'square'); tone(480, 260, 0.08, 0.22 * v, 'square', 0.07); },
  scatter: (v) => { hiss(900, 0.14, 0.5 * v); tone(240, 90, 0.13, 0.35 * v, 'triangle'); },
  water: (v) => hiss(2400, 0.06, 0.25 * v),
  sniper: (v) => { tone(1300, 160, 0.2, 0.3 * v, 'triangle'); hiss(3000, 0.08, 0.25 * v); },
  pie: (v) => tone(200, 80, 0.22, 0.5 * v),
  splat: (v) => { hiss(500, 0.22, 0.6 * v, 'lowpass'); tone(160, 50, 0.2, 0.4 * v); },
  hit: () => tone(1050, 1500, 0.05, 0.22, 'triangle'),
  shield: () => { tone(2100, 1900, 0.09, 0.13); tone(3150, 2900, 0.07, 0.07); },
  hurt: () => tone(230, 120, 0.14, 0.4, 'triangle'),
  jump: () => tone(300, 560, 0.11, 0.16),
  jump2: () => tone(460, 900, 0.13, 0.18),
  slip: (v) => tone(950, 200, 0.4, 0.22 * v),
  out: () => { tone(500, 1300, 0.12, 0.3); tone(1300, 1900, 0.16, 0.2, 'sine', 0.1); },
  ask: () => run([880, 1175], 0.07, 0.18, 'sine', 0.14),
  // n 是連續答對幾題，越多音越高
  right: (v, n = 1) => { const k = 2 ** (Math.min(7, n - 1) / 12); run([659 * k, 784 * k, 988 * k, 1319 * k], 0.07, 0.26, 'triangle', 0.22); if (n > 2) run([1568 * k, 1976 * k], 0.07, 0.12, 'sine', 0.3); },
  wrong: () => { tone(300, 190, 0.22, 0.3, 'triangle'); tone(220, 110, 0.4, 0.3, 'triangle', 0.18); },
  ult: () => { run([523, 659, 784, 1047, 1319, 1568], 0.06, 0.28, 'triangle', 0.35); hiss(700, 0.45, 0.4, 'lowpass', 0.3); },
  count: () => tone(523, 523, 0.12, 0.25, 'triangle'),
  go: () => tone(1047, 1047, 0.3, 0.28, 'triangle'),
  roundWin: () => run([523, 659, 784, 1047], 0.11, 0.26, 'triangle', 0.25),
  roundLose: () => run([523, 440, 349], 0.15, 0.24, 'triangle', 0.28),
  win: () => { run([523, 523, 659, 784, 659, 784, 1047], 0.13, 0.28, 'triangle', 0.3); run([262, 330, 392, 523], 0.23, 0.2, 'sine', 0.4); },
  lose: () => run([440, 392, 349, 330], 0.2, 0.24, 'triangle', 0.35),
  revive: () => run([392, 523, 784], 0.08, 0.25, 'sine', 0.25),
  roar: () => { tone(150, 70, 0.5, 0.45, 'sawtooth'); hiss(300, 0.45, 0.35, 'lowpass'); },
  slam: () => { tone(120, 35, 0.45, 0.7); hiss(260, 0.35, 0.6, 'lowpass'); },
  click: () => tone(620, 760, 0.05, 0.14),
};
const GAP = { water: 0.08, hit: 0.05, shield: 0.09 };
// v 是音量（離得越遠越小）
export function play(name, v = 1, n) {
  if (!ctx || ctx.state !== 'running' || !sound.fx || v < 0.04 || voices > 26) return;
  const t = ctx.currentTime; if (t - (last[name] ?? -9) < (GAP[name] || 0.035)) return;
  last[name] = t; S[name]?.(v, n);
}

// 背景音樂：16 小節循環的輕快旋律（原創）
const HZ = (n) => 440 * 2 ** ((n - 69) / 12);
const BASS = [48, 48, 45, 45, 41, 41, 43, 43], TUNE = [
  [72, 0, 76, 0, 79, 76, 0, 74], [72, 0, 74, 76, 0, 74, 72, 0], [69, 0, 72, 0, 76, 72, 0, 74], [72, 0, 71, 69, 0, 0, 67, 0],
  [69, 0, 72, 77, 0, 76, 74, 0], [72, 0, 69, 0, 72, 74, 0, 0], [74, 0, 71, 74, 0, 79, 77, 0], [74, 0, 71, 0, 67, 0, 71, 0]];
const EIGHTH = 0.25;
function tick() {
  if (!ctx || ctx.state !== 'running') return;
  if (nextT < ctx.currentTime) nextT = ctx.currentTime + 0.05;
  while (nextT < ctx.currentTime + 0.5) {
    if (sound.music) {
      const bar = Math.floor(beat / 8) % 16, k = beat % 8, at = nextT - ctx.currentTime, b = BASS[bar % 8], n = TUNE[bar % 8][k];
      if (k % 4 === 0) tone(HZ(b), HZ(b), 0.4, 0.5, 'triangle', at, music);
      if (k % 4 === 2) for (const c of [12, b === 45 ? 15 : 16, 19]) tone(HZ(b + c), HZ(b + c), 0.16, 0.13, 'triangle', at, music);
      // 後半段旋律休息幾小節，聽久才不膩
      if (n && !(bar >= 8 && bar < 12)) tone(HZ(n), HZ(n), 0.22, 0.3, 'sine', at, music);
    }
    beat++; nextT += EIGHTH;
  }
}
export function musicOn(on) {
  if (on && !timer) { timer = setInterval(tick, 180); tick(); } else if (!on && timer) { clearInterval(timer); timer = 0; }
  level();
}
document.addEventListener('visibilitychange', () => { if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {}); });
