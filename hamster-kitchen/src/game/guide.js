// 食譜學習：看玩家做了什麼，自動判斷做到第幾步（不碰畫面，可以用 Node 測）
import { ING, SEA } from '../core/ingredients.js';
import { clamp, avg } from '../core/util.js';
const STORE = { fridge: 'fridge', freezer: 'fridge', pantry: 'pantry', tap: 'sink' };
const TOOL = { onigiri: 'press', patty: 'press', bunDough: 'press', sandwich: 'stack', burger: 'stack', pizzaRaw: 'stack', pieRaw: 'stack', parfait: 'stack', dumplingRaw: 'wrap', sushiRoll: 'sushi', flatDough: 'roll', cookieDough: 'stamp', chawanRaw: 'mold', gratinRaw: 'mold', custardRaw: 'mold', cupRaw: 'mold', cakeRaw: 'mold' };
const MOLD = { chawanRaw: 'chawan', gratinRaw: 'gratin', custardRaw: 'pudding', cupRaw: 'cup', cakeRaw: 'cake' };
const HARD = new Set(['take', 'wash', 'cut', 'in', 'bowl', 'craft', 'out', 'plate']); // 做完一定會留下紀錄的步驟
const NEED = { chawanRaw: ['eggmix'], custardRaw: ['eggmix'], cupRaw: ['batter'], cakeRaw: ['batter'], patty: ['filling'], dumplingRaw: ['filling'], flatDough: ['dough'], cookieDough: ['dough'], bunDough: ['dough'] };
const ST = { pan: 'stove', pot: 'stove', steamer: 'stove', oven: 'oven', bowl: 'bowl', table: 'table', plate: 'plate', blender: 'blender', fridge: 'fridge' };
// 平底鍋裡煮出來的東西：火候不同會變成別的（炒蛋 → 蛋皮），步驟卡也要接得下去
const KIN = new Set(['scramble', 'omelette', 'stirfry', 'seared', 'pancake', 'friedEgg', 'crepe', 'frenchToast', 'toast', 'patty', 'potsticker', 'brittle', 'caramel', 'sauce']);
export class Guide {
  constructor(k, r) { this.k = k; this.r = r; this.steps = r.steps; this.known = new Set(r.steps.filter((q) => q[0] === 'take').flatMap((q) => Object.keys(q[1]))); this.done = this.steps.map(() => false); this.base = {}; for (const f of k.tray) if (f.form === 'raw') for (const p of f.parts) this.base[p.id] = (this.base[p.id] || 0) + p.qty; k.newLog(); this.where = this.steps.map((_, i) => this._where(i)); this.check(); }
  // 這一步在哪個容器做
  _where(i) {
    const S = this.steps, own = ([t, a]) => (t === 'in' || t === 'water' || t === 'heat' || t === 'cook' || t === 'stir' ? a[0] : t === 'boil' ? a : t === 'bowl' || t === 'mix' || t === 'knead' || t === 'soak' ? 'bowl' : t === 'craft' ? 'table' : t === 'plate' ? 'plate' : t === 'bakeset' || t === 'bake' ? 'oven' : t === 'blend' ? 'blender' : t === 'chill' ? 'fridge' : ['flip', 'roll', 'glaze', 'fat', 'caramel'].includes(t) ? 'pan' : null);
    const s = S[i]; if (s[0] === 'take' || s[0] === 'wash' || s[0] === 'cut') return null; const o = own(s); if (o) return o; if (s[0] === 'sea' && /工作檯/.test(s[2])) return 'table';
    for (let j = i - 1; j >= 0; j--) { const v = own(S[j]); if (v) return v; } for (let j = i + 1; j < S.length; j++) { const v = own(S[j]); if (v) return v; } return 'bowl';
  }
  // 本來要做的東西變成了別的樣子 → 是哪一種？
  alt(form) { const L = this.k.log; if (!KIN.has(form) || L.out[form]) return null; const ex = new Set(this.steps.filter((q) => q[0] === 'out').map((q) => q[1])); return Object.keys(L.out).find((f) => KIN.has(f) && !ex.has(f)) || null; }
  // 到這一步為止，同一種動作總共要幾次
  _cum(i, id) { const s = this.steps[i]; let n = 0; for (let j = 0; j <= i; j++) { const q = this.steps[j]; if (q[0] !== s[0]) continue; const a = q[0] === 'in' ? (q[1][0] === s[1][0] ? q[1][1] : null) : q[1]; if (a && typeof a === 'object' && !Array.isArray(a) && a[id]) n += a[id]; } return n; }
  have(i) { // 這一步要的東西：[{ id, n 需要, h 已經有 }]
    const [t, a] = this.steps[i], L = this.k.log, row = (id, h) => ({ id, n: this._cum(i, id), h });
    if (t === 'take') return Object.keys(a).map((id) => row(id, (L.take[id] || 0) + (this.base[id] || 0)));
    if (t === 'bowl') return Object.keys(a).map((id) => row(id, id === 'water' ? Math.max(L.water.bowl, L.in.bowl.water || 0) : L.in.bowl[id] || 0));
    if (t === 'sea') return Object.keys(a).map((id) => row(id, L.sea[id] || 0));
    if (t === 'in' && !a[1].form) return Object.keys(a[1]).map((id) => row(id, L.in[a[0]][id] || 0));
    if (t === 'wash') return a.map((id) => ({ id, n: 1, h: L.wash[id] || L.cut[id] || this.k.tray.some((f) => f.parts.some((p) => p.id === id && p.washed)) ? 1 : 0 }));
    if (t === 'plate') return a.map((id) => ({ id, n: 1, h: (L.in.plate[id] || L.in.plate['#' + id] || L.in.plate['#' + this.alt(id)]) ? 1 : 0 }));
    return null;
  }
  ok(i) {
    const [t, a] = this.steps[i], k = this.k, L = k.log, H = this.have(i); if (H) return H.every((x) => x.h >= x.n - 0.01);
    switch (t) {
      case 'cut': return !!L.cut[a[0]] || k.tray.some((f) => f.form === 'raw' && f.parts.length === 1 && f.parts[0].id === a[0] && f.parts[0].cut !== 'whole'); // 托盤裡有上次剩下、已經切好的也算
      case 'heat': { const v = k[a[0]].knob; return v >= a[1] - 0.04 && v <= a[2] + 0.04; } case 'fat': return !!(L.fat.oil || L.fat.butter); case 'in': return !!(L.in[a[0]]['#' + a[1].form] || L.in[a[0]]['#' + this.alt(a[1].form)]);
      case 'cook': { const d = this.doneOf(a[0], a[1]); return d != null && d >= a[2]; } case 'out': { let n = 0; for (let j = 0; j <= i; j++) if (this.steps[j][0] === 'out' && this.steps[j][1] === a) n++; return (L.out[a] || 0) >= n || (!!this.alt(a) && !k.pan.bodies.length && !k.pan.pool) || (a === 'soup' && !!(L.out.stew || (L.out.puree && !this.steps.some((q) => q[0] === 'blend')))) || (a === 'stew' && !!L.out.soup); }
      case 'water': return L.water[a[0]] >= a[1] - (a[0] === 'pot' ? 1 : 0) && L.water[a[0]] > 0; case 'mix': return (L.bowlForms[a[0]] || 0) >= (a[0] === 'dough' ? Math.min(a[1], 0.36) : a[1]) || !!L.out[a[0]]; case 'craft': return !!L.craft[a];
      case 'soak': return Math.max(k.bowl.q.soak || 0, L.soak) >= a; case 'flip': return L.flip >= a; case 'roll': return L.roll >= a; case 'glaze': return k.pan.glaze >= a; case 'knead': return Math.max(L.maxKnead, k.bowl.knead) >= a; case 'bakeset': return k.oven.set >= a[0] - 4 && k.oven.set <= a[1] + 4;
      case 'bake': return !!k.oven.food && k.oven.inside >= a && k.oven.crust >= a * 0.72; case 'chill': return !!L.chill; case 'blend': return Math.max(k.blender.blend || 0, L.blend) >= a; case 'stir': return (L.stir[a[0]] || 0) >= a[1]; case 'boil': return k[a].boil > 0.35 || k[a].maxBoil > 0.5 || (this.r.q?.maxBoil?.[0] <= 0.1 && k[a].maxBoil > 0.12); case 'caramel': return k.pan.caramel >= a;
    } return false;
  }
  doneOf(v, id) { const P = this.k[v]; if (v === 'pan') { const b = P.bodies.filter((x) => x.p.id === id || x.group?.some((p) => p.id === id)); if (b.length) return avg(b, (x) => (x.k === 'egg' ? x.A * 0.85 + x.B * 0.15 : (x.A + x.B) / 2)); return P.pool?.parts.some((p) => p.id === id) ? P.pool.done : null; } if (v === 'steamer') return P.food ? P.done : null; const p = P.parts.find((x) => x.id === id); return p ? p.done : null; }
  check() {
    const S = this.steps, before = this.i ?? -1; let ch = false; const put = (i) => { if (!this.done[i]) { this.done[i] = true; ch = true; } };
    for (let guard = 0; guard < 30; guard++) { const i = this.done.indexOf(false); if (i < 0 || !this.ok(i)) break; put(i); }
    const c = this.done.indexOf(false); if (c >= 0) for (let j = S.length - 1; j > c; j--) { if (this.done[j] || !HARD.has(S[j][0]) || !this.ok(j)) continue; put(j); // 後面的步驟已經做了 → 中間的小步驟就不再追問
        if (!['take', 'wash', 'cut', 'bowl'].includes(S[j][0])) for (let q = c; q < j; q++) { if (this.done[q]) continue; const t = S[q][0]; if (HARD.has(t)) { if (!['wash', 'cut'].includes(t) && !(S[j][0] === 'out' || S[j][0] === 'plate' || S[j][0] === 'craft')) continue; if (t === 'take') continue; } if (t === 'heat' && this.k[S[q][1][0]].knob < 0.04 && S[j][0] === 'in') continue; put(q); } }
    this.i = this.done.indexOf(false); if (this.i < 0) this.i = S.length; return ch || this.i !== before;
  }
  skip() { if (this.i < this.steps.length) { this.done[this.i] = true; this.check(); } }
  prev() { let j = this.i - 1; while (j >= 0 && !this.done[j]) j--; if (j >= 0) { this.done[j] = false; this.i = j; } }
  get step() { return this.steps[this.i]; } get finished() { return this.i >= this.steps.length; }
  // 這一步要用的東西還在大碗（或果汁機）裡 → 先去倒出來
  collect(i = this.i) {
    if (i >= this.steps.length) return null; const [t, a] = this.steps[i], w = t === 'in' && a[1].form ? [a[1].form] : t === 'craft' ? NEED[a] : t === 'in' && a[0] !== 'bowl' ? Object.keys(a[1]) : t === 'plate' ? a.filter((x) => !this.k.log.in.plate['#' + x] && !this.k.log.in.plate[x]) : null; if (!w) return null;
    for (const f of w) { if (this.k.tray.some((x) => x.form === f || (ING[f] && x.parts.some((p) => p.id === f)))) continue; if (this.k.bowl.form() === f) return 'bowl'; if (ING[f]) { if (t === 'in' && (this.k.log.in[a[0]][f] || 0) < a[1][f] && this.k.bowl.parts.some((p) => p.id === f)) return 'bowl'; continue; } if (this.k.blender.parts?.length && ((f === 'drink' && this.k.blender.blend > 0.2) || (f === 'puree' && this.k.blender.blend > 0.2))) return 'blender'; } return null;
  }
  // 現在要去哪一站
  goal(i = this.i) {
    if (i >= this.steps.length) return { st: 'plate' }; const c0 = this.collect(i); if (c0) return { st: c0, collect: 1 }; const [t, a] = this.steps[i];
    if (t === 'take') { const m = this.have(i).find((x) => x.h < x.n); return { st: STORE[ING[m?.id || Object.keys(a)[0]].store], ing: m?.id }; } if (t === 'wash') return { st: 'sink' }; if (t === 'cut') return { st: 'board' };
    const v = this.where[i], g = { st: ST[v] }; if (g.st === 'stove') g.tab = v; if (g.st === 'table') { const S = this.steps, c = t === 'craft' ? a : (S.slice(i).find((q) => q[0] === 'craft') || S.slice(0, i).reverse().find((q) => q[0] === 'craft'))?.[1]; g.tool = TOOL[c]; g.mold = MOLD[c]; } return g;
  }
  // 托盤裡哪一樣是現在要用的
  wants(f, accept) {
    if (this.finished) return false; const [t, a] = this.step, ids = f.parts.map((p) => p.id); const H = this.have(this.i);
    if (t === 'craft' || (t === 'sea' && this.where[this.i] === 'table')) return !!accept?.(f) && (f.form !== 'raw' || ids.every((x) => this.known.has(x)));
    if (t === 'blend') return f.form === 'raw' || f.form === 'boiled' ? ids.some((x) => this.known.has(x)) : false;
    if (t === 'in') return a[1].form ? f.form === a[1].form || f.form === this.alt(a[1].form) : f.form !== 'raw' ? false : H.some((x) => x.h < x.n && ids.includes(x.id)); if (t === 'plate') return H.some((x) => !x.h && (f.form === x.id || f.form === this.alt(x.id) || (f.form === 'raw' && ids[0] === x.id)));
    if (t === 'wash') return a.some((id) => ids.includes(id)) && f.parts.some((p) => !p.washed); if (t === 'cut') return f.form === 'raw' && ids[0] === a[0] && f.parts[0].cut === 'whole'; if (t === 'bowl') return f.form === 'raw' && H.some((x) => x.h < x.n && ids[0] === x.id);
    if (t === 'fat') return ids[0] === 'butter' && f.form === 'raw'; if (t === 'bake' || t === 'cook') return false; return false;
  }
  needs() { if (this.finished) return null; const S = new Set(); const all = this.have(this.i); if (this.step[0] === 'take') all.forEach((x) => x.h < x.n && S.add(x.id)); return S; }
  progress() { return clamp(this.done.filter(Boolean).length / this.steps.length); }
}
// 食譜的材料清單（給食譜書看）
export const shopping = (r) => { const m = {}; for (const [t, a] of r.steps) if (t === 'take') for (const id in a) m[id] = (m[id] || 0) + a[id]; return m; };
export const seasons = (r) => { const m = {}; for (const [t, a] of r.steps) if (t === 'sea') for (const id in a) m[id] = (m[id] || 0) + a[id]; return m; };
void SEA;
