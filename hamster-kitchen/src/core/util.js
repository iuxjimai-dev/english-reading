// 小工具：數學、亂數、事件
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const sum = (a, f = (x) => x) => a.reduce((s, x) => s + f(x), 0);
export const avg = (a, f = (x) => x) => (a.length ? sum(a, f) / a.length : 0);
export const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];
export const rnd = (a, b, r = Math.random) => a + (b - a) * r();
export const shuffle = (a, r = Math.random) => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};
// 固定種子的亂數（模型長相每次都一樣）
export const seeded = (seed = 1) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
let _uid = 1;
export const uid = () => 'f' + (_uid++).toString(36);
export class Emitter {
  constructor() { this._h = {}; }
  on(e, f) { (this._h[e] ||= []).push(f); return () => { this._h[e] = this._h[e].filter((x) => x !== f); }; }
  emit(e, ...a) { (this._h[e] || []).slice().forEach((f) => f(...a)); }
}
// 分數在理想範圍裡是 1，離開範圍慢慢變低
export const band = (v, lo, hi, soft = 0.4) => (v < lo ? clamp(1 - (lo - v) / soft) : v > hi ? clamp(1 - (v - hi) / soft) : 1);
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
