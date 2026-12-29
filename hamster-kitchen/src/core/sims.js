// 鍋具模擬：只算溫度、熟度、焦掉、攪拌……不碰畫面，Node 可以直接測。
// 熟度 done：0 生 → 1 剛好 → 1.4 以上過熟；char：0 → 1 全焦。
import { ING, SEA } from './ingredients.js';
import { mkFood, mkPart, addPart, addSeason, mergeQ, clonePart, hasId, qtyOf } from './food.js';
import { clamp, lerp, smooth, sum, avg, rnd } from './util.js';

let seq = 1;
export const nextSeq = () => seq++;
export const heatZh = (k) => (k < 0.04 ? '關火' : k < 0.4 ? '小火' : k < 0.75 ? '中火' : '大火');

class Vessel {
  constructor() { this.reset(); }
  reset() { this.parts = []; this.season = {}; this.q = {}; this.subs = []; this.t = 0; this.seasonT = {}; }
  get empty() { return !this.parts.length && !Object.keys(this.season).length; }
  _take(f) { // 共用：把食物的材料收進來
    const added = f.parts.map((p) => { const c = clonePart(p); c.t = nextSeq(); this.parts.push(c); return c; });
    addSeason(this.season, f.season); mergeQ(this.q, f.q);
    for (const s of [f.form, ...f.subs]) if (s !== 'raw' && !this.subs.includes(s)) this.subs.push(s);
    return added;
  }
  seasonAdd(id, n = 1) { this.season[id] = (this.season[id] || 0) + n; this.seasonT[id] = nextSeq(); }
  _food(form) {
    const f = mkFood(form, this.parts.map(clonePart));
    f.season = { ...this.season }; f.q = { ...this.q }; f.subs = this.subs.filter((s) => s !== form); f.seasonT = { ...this.seasonT };
    return f;
  }
}

// ───────── 大碗 ─────────
export class Bowl extends Vessel {
  reset() { super.reset(); this.mix = 0; this.knead = 0; this.shell = 0; this.yolks = 0; }
  add(f) {
    this._take(f);
    this.mix *= 0.45; if (f.parts.some((p) => p.id === 'egg' && !p.beaten)) this.yolks += qtyOf(f, 'egg');
    if (f.q.mixed != null && this.parts.length === f.parts.length) this.mix = f.q.mixed;
  }
  crackEgg(shell = 0) { const p = mkPart('egg', 1, { m: ['crack'] }); p.t = nextSeq(); addPart(this.parts, p); this.yolks++; this.mix *= 0.45; this.shell += shell; }
  amounts() {
    const g = (id) => sum(this.parts.filter((p) => p.id === id), (p) => p.qty);
    const L = g('milk') + g('water') + g('cream'), E = g('egg'), F = g('flour'), B = g('butter');
    return { L, E, F, B, cream: g('cream'), wet: E * 0.6 + L + B * 0.5 };
  }
  form() {
    if (!this.parts.length) return null;
    const { L, E, F, wet, cream } = this.amounts();
    const solids = this.parts.filter((p) => !['milk', 'water', 'cream', 'egg', 'flour', 'butter', 'yeast', 'cocoa'].includes(p.id));
    if (this.parts.some((p) => ING[p.id].ground)) return 'filling';
    if (F > 0) { if (wet <= 0) return 'flour'; return wet / F < 0.85 ? 'dough' : 'batter'; }
    if (hasId(this, 'bread') && (E > 0 || L > 0)) return 'soaked';
    if (E > 0 && !solids.some((p) => ING[p.id].kind !== 'solid' || p.cut === 'whole')) return 'eggmix';
    if (cream > 0 && !solids.length && E === 0) return this.mix > 0.72 ? 'whipped' : 'creamy';
    if (solids.length) return 'salad';
    return L > 0 ? 'liquid' : 'flour';
  }
  need() { return { whipped: 1.9, creamy: 1.9, batter: 1.15, eggmix: 0.75, dough: 1, filling: 1.1, salad: 0.8 }[this.form()] || 1; }
  stir(turns) { // turns：攪了幾圈
    const f = this.form(); if (!f) return;
    this.mix = Math.min(2.2, this.mix + turns / (8 * this.need()));
    if (this.mix > 0.16) this.yolks = 0;
  }
  doKnead(n) { if (this.form() === 'dough') { this.mix = Math.max(this.mix, Math.min(1, this.mix + n * 0.12)); this.knead = Math.min(1.6, this.knead + n / 9); } }
  soak(n) { this.q.soak = clamp((this.q.soak || 0) + n, 0, 1.4); }
  take() {
    const form = this.form(), f = this._food(form);
    f.q.mixed = this.mix; if (form === 'dough') f.q.knead = this.knead;
    if (form === 'whipped') f.q.whip = this.mix;
    if (this.shell) f.q.shell = this.shell;
    f.parts.forEach((p) => { if (p.id === 'egg' && this.mix > 0.2) p.beaten = 1; });
    f.subs = f.subs.filter((s) => !['eggmix', 'liquid', 'flour', 'creamy', 'batter', 'dough'].includes(s) || (s === 'batter' && form === 'batter'));
    this.reset(); return f;
  }
}

// ───────── 平底鍋 ─────────
const FLAT = new Set(['bread', 'tortilla', 'salmon', 'chicken', 'ham', 'tofu', 'bun', 'cheese', 'nori']);
export class Pan extends Vessel {
  reset() {
    super.reset(); this.T = this.T ? Math.min(this.T, 90) : 24; this.knob = this.knob || 0;
    this.fat = 0; this.fatKind = ''; this.fatMelt = 0; this.wet = 0; this.bodies = []; this.pool = null; this.stirred = 0; this.flips = 0;
    this.caramel = 0; this.maxT = 0; this.heatSum = 0; this.heatN = 0; this.rolled = 0; this.batter = null; this.power = this.power || 1; this.glaze = 0;
  }
  get heat() { return clamp((this.T - 70) / 110, 0, 2); }
  get empty() { return !this.bodies.length && !this.pool && !Object.keys(this.season).length; }
  _body(o) { const b = { x: rnd(-0.18, 0.18), z: rnd(-0.18, 0.18), y: 0.25, vx: 0, vz: 0, vy: 0, a: rnd(0, 6.28), r: 0.07, A: 0, B: 0, ch: 0, ct: 0, side: 0, fl: 0, ...o }; this.bodies.push(b); return b; }
  addFat(kind) { this.fat = Math.min(4, this.fat + 1); this.fatKind = this.fatKind && this.fatKind !== kind ? 'mix' : kind; if (kind === 'butter') this.fatMelt = 0; else this.fatMelt = 1; this.q.fat = this.fat; this.q['fat_' + kind] = 1; }
  crackEgg(shell = 0, x = null, z = null) {
    const p = mkPart('egg', 1, { m: ['crack'] }); p.t = nextSeq(); this.parts.push(p); if (shell) this.q.shell = (this.q.shell || 0) + shell;
    this._body({ k: 'egg', p, r: 0.17, x: x ?? rnd(-0.15, 0.15), z: z ?? rnd(-0.1, 0.1) }); this.T -= 6;
  }
  // 倒一份麵糊，回傳這一片的物件（按住越久越大片）
  pourBatter(food, amt = 1, x = 0, z = 0) {
    if (!this.batter) { this._take(food); this.batter = { parts: this.parts.slice(-food.parts.length), left: food.q.vol ?? sum(food.parts, (p) => (['flour', 'milk', 'egg', 'water'].includes(p.id) ? p.qty : 0)) }; }
    return this._body({ k: 'cake', p: this.batter.parts[0], group: this.batter.parts, r: 0.1 + 0.09 * amt, x, z, y: 0.02 });
  }
  add(f) {
    if (f.form === 'raw' && f.parts[0].id === 'butter') { this.addFat('butter'); addPart(this.parts, { ...f.parts[0], done: 1, t: nextSeq() }); return []; }
    const parts = this._take(f), out = [];
    this.T = Math.max(24, this.T - 5);
    if (f.form === 'eggmix') {
      const eggs = qtyOf(f, 'egg');
      if (this.pool) { this.pool.qty += eggs; this.pool.parts.push(...parts); this.pool.set *= 0.6; } else this.pool = { parts, qty: Math.max(1, eggs), set: 0, scr: 0, done: 0, ch: 0, ct: 0, A: 0, B: 0, side: 0 };
      return out;
    }
    if (f.form === 'soaked') { // 吐司各自下鍋，蛋液跟著吐司
      const br = parts.find((p) => p.id === 'bread'); this.soakParts = parts;
      for (let i = 0; i < Math.min(3, br.qty); i++) out.push(this._body({ k: 'flat', p: br, group: parts, r: 0.2, soaked: 1, x: [-0.2, 0.2, 0][i], z: [0, 0.05, -0.2][i] }));
      return out;
    }
    if (f.form === 'patty' || f.form === 'dumplingRaw') {
      const n = f.q.n || 3;
      for (let i = 0; i < n; i++) out.push(this._body({ k: 'flat', p: parts[0], group: parts, r: f.form === 'patty' ? 0.15 : 0.1, form: f.form, x: Math.cos(i * 2.1) * 0.2, z: Math.sin(i * 2.1) * 0.2 }));
      return out;
    }
    for (const p of parts) {
      const g = ING[p.id];
      if (p.id === 'water' || p.id === 'milk' || p.id === 'cream') { this.wet += p.qty; continue; }
      const base = { A: p.done * 0.85, B: p.done * 0.85, ch: p.char };
      if (g.kind === 'egg') {
        if (p.done > 0.4 || p.beaten) for (let i = 0; i < Math.min(16, 7 * p.qty); i++) out.push(this._body({ k: 'piece', p, r: 0.062, cut: 'curd', ...base }));
        else for (let i = 0; i < p.qty; i++) this._body({ k: 'egg', p, r: 0.17 });
        continue;
      }
      if (g.kind === 'powder') { continue; }
      if (g.kind === 'rice') { for (let i = 0; i < Math.min(34, 22 * p.qty); i++) out.push(this._body({ k: 'piece', p, r: 0.052, cut: 'rice', ...base })); continue; }
      if (g.kind === 'noodle') { for (let i = 0; i < Math.min(18, 9 * p.qty); i++) out.push(this._body({ k: 'piece', p, r: 0.08, cut: 'noodle' })); continue; }
      if (g.ground) { for (let i = 0; i < Math.min(20, 10 * p.qty); i++) out.push(this._body({ k: 'piece', p, r: 0.05, cut: 'dice', ...base })); continue; }
      if (g.grain) { for (let i = 0; i < Math.min(26, 13 * p.qty); i++) out.push(this._body({ k: 'piece', p, r: 0.035, cut: 'grain', ...base })); continue; }
      const flat = p.cut === 'whole' && FLAT.has(p.id);
      const per = { whole: 1, half: 2, slice: 5, dice: 9 }[p.cut];
      const n = flat ? Math.min(4, Math.ceil(p.qty)) : Math.min(20, Math.max(1, Math.round(per * p.qty)));
      for (let i = 0; i < n; i++) out.push(this._body({ ...base, k: flat ? 'flat' : 'piece', p, cut: p.cut, r: flat ? (p.id === 'tortilla' ? 0.36 : p.id === 'tofu' ? 0.14 : 0.19) : { whole: 0.11, half: 0.1, slice: 0.075, dice: 0.05 }[p.cut], x: flat ? (n > 1 ? Math.cos(i * 2.2) * 0.19 : 0) : rnd(-0.2, 0.2), z: flat ? (n > 1 ? Math.sin(i * 2.2) * 0.17 : 0) : rnd(-0.2, 0.2) }));
    }
    return out;
  }
  // 鍋鏟攪拌：amt 是這次動了多少（0～1）
  stir(amt = 0.1, bodies = this.bodies) {
    this.stirred += amt;
    for (const b of bodies) {
      b.ct = Math.max(0, b.ct - amt * 9); if (b.k === 'piece' && amt > 0.05) { const m = (b.A + b.B) / 2; b.A = lerp(b.A, m, amt); b.B = lerp(b.B, m, amt); }
      if (b.k === 'egg' && b.A < 0.75 && amt > 0.04) this._breakEgg(b);
    }
    if (this.pool) { const P = this.pool; P.ct = Math.max(0, P.ct - amt * 9); if (P.set > 0.06) P.scr = Math.min(1, P.scr + amt * 0.35); }
  }
  _breakEgg(b) { // 還沒凝固就攪 → 變成炒蛋
    this.bodies.splice(this.bodies.indexOf(b), 1); b.p.beaten = 1;
    if (this.pool) { this.pool.qty += 1; if (!this.pool.parts.includes(b.p)) this.pool.parts.push(b.p); } else this.pool = { parts: [b.p], qty: 1, set: b.A * 0.8, scr: 0.1, done: b.A * 0.8, ch: 0, ct: 0, A: b.A, B: 0, side: 0 };
    if (!this.subs.includes('streaky')) this.subs.push('streaky');
  }
  flip(b) { [b.A, b.B] = [b.B, b.A]; b.side ^= 1; b.ct = 0; b.fl++; this.flips++; }
  flipPool() { const P = this.pool; if (!P) return; [P.A, P.B] = [P.B, P.A]; P.side ^= 1; P.ct = 0; this.flips++; this.q.poolFlip = 1; }
  tick(dt, k = 1) {
    this.t += dt;
    const target = 22 + 228 * Math.pow(this.knob, 0.7) * this.power;
    this.T += (target - this.T) * (1 - Math.exp(-dt * (target > this.T ? 0.38 : 0.2)));
    if (this.wet > 0.05 && this.T > 104) { this.wet = Math.max(0, this.wet - dt * 0.045 * clamp((target - 90) / 60, 0, 2)); this.T = Math.min(this.T, 112); }
    this.maxT = Math.max(this.maxT, this.T);
    const h = this.heat; dt *= k;
    if (this.fat && this.fatMelt < 1) this.fatMelt = clamp(this.fatMelt + dt * smooth(40, 90, this.T) * 0.5);
    const busy = this.bodies.length || this.pool; if (busy) { this.heatSum += h * dt; this.heatN += dt; }
    const dry = this.fat || this.wet > 0.05 ? 1 : 1.9;
    const over = Math.max(0, (this.T - 150) / 100), lim = 4.8 - (this.T - 150) / 40;
    for (const b of this.bodies) {
      const g = ING[b.p.id]; b.ct += dt;
      const rate = (b.k === 'cake' ? 1.05 : b.form === 'patty' ? 0.85 : b.soaked ? 1.1 : g.rate) * h / (b.k === 'piece' ? 13 : 12);
      if (b.k === 'piece') { b.A += rate * dt; b.B += rate * dt * 0.8; } else { b.A += rate * dt; b.B += rate * dt * (b.k === 'egg' ? 0.35 : 0.14); }
      if (over && b.ct > (b.k === 'piece' ? lim : lim + 6)) b.ch += dt * over * 0.11 * dry;
      if (b.A > 1.45) b.ch += dt * h * 0.05 * dry;
      b.ch = Math.min(1.2, b.ch);
    }
    if (this.pool) {
      const P = this.pool; P.ct += dt; const r = h / (6 + P.qty * 1.6);
      P.set = Math.min(1, P.set + r * dt); P.A += r * dt; P.B += r * dt * (P.scr > 0.3 ? 0.9 : 0.3); P.done += r * dt * 0.95;
      if (over && P.ct > lim + 2.5) P.ch += dt * over * 0.1 * dry; if (P.done > 1.5) P.ch += dt * h * 0.05;
      P.ch = Math.min(1.2, P.ch);
    }
    const sugar = (this.season.sugar || 0) + (this.season.honey || 0) * 0.6;
    if (sugar >= 2 && this.wet < 0.1) this.caramel += dt * h / 13;
    if (busy && this.wet < 0.4 && (this.season.soy || this.season.ketchup || this.season.honey)) this.glaze = Math.min(1.3, this.glaze + dt * h * 0.07);
  }
  form() {
    const kinds = new Set(this.bodies.map((b) => b.k)), ids = new Set(this.bodies.map((b) => b.p.id));
    const flat = this.bodies.filter((b) => b.k === 'flat'), P = this.pool;
    if (!this.bodies.length && !P) { if (this.caramel > 0.3) return 'caramel'; return this.wet > 0 || Object.keys(this.season).length ? 'sauce' : null; }
    if (ids.has('seeds') && this.caramel > 0.35) return 'brittle';
    if (ids.has('tortilla') && (P || kinds.has('egg'))) return 'crepe';
    if (this.bodies.some((b) => b.form === 'patty') && ids.size === 1) return 'patty';
    if (this.bodies.some((b) => b.form === 'dumplingRaw')) return 'potsticker';
    if (this.bodies.some((b) => b.soaked)) return 'frenchToast';
    if (kinds.has('cake') && !P) return 'pancake';
    if (kinds.size === 1 && kinds.has('egg') && !P) return 'friedEgg';
    if (P && !this.bodies.length) return P.scr > 0.35 ? 'scramble' : 'omelette';
    if (ids.has('bread') && ids.size === 1 && !P) return 'toast';
    if (flat.length && ids.size === 1 && !P) return this.wet > 0.05 || (this.season.soy && ids.has('tofu')) ? 'stirfry' : 'seared';
    return 'stirfry';
  }
  // 出鍋：把每一塊的熟度平均回材料
  take() {
    const form = this.form(); if (!form) return null;
    const by = new Map();
    for (const b of this.bodies) for (const p of b.group || [b.p]) { if (!by.has(p)) by.set(p, []); by.get(p).push(b); }
    for (const [p, bs] of by) {
      const d = bs.map((b) => (b.k === 'egg' ? b.A * 0.85 + b.B * 0.15 : (b.A + b.B) / 2));
      p.done = ING[p.id].kind === 'noodle' ? p.done + avg(d) * 0.15 : avg(d); p.char = Math.max(p.char, avg(bs, (b) => b.ch)); p.m = [...new Set([...p.m, 'fry'])];
      const flat = bs.filter((b) => b.k !== 'piece' && b.k !== 'egg');
      if (flat.length) { this.q.sideGap = Math.max(this.q.sideGap || 0, Math.max(...flat.map((b) => Math.abs(b.A - b.B)))); this.q.flips = Math.max(this.q.flips || 0, Math.min(...flat.map((b) => b.fl))); this.q.minSide = Math.min(this.q.minSide ?? 9, ...flat.map((b) => Math.min(b.A, b.B))); this.q.n = flat.length; }
    }
    if (this.pool) for (const p of this.pool.parts) { p.done = this.pool.done; p.char = this.pool.ch; p.m = [...new Set([...p.m, 'fry'])]; }
    if (this.pool) this.q.scr = this.pool.scr;
    if (this.bodies.filter((b) => b.k === 'egg').length) this.q.eggs = this.bodies.filter((b) => b.k === 'egg').length;
    const f = this._food(form);
    f.parts = f.parts.filter((p) => p.qty > 0);
    f.q.heat = this.heatN ? this.heatSum / this.heatN : 0; f.q.stir = this.stirred; f.q.wetLeft = this.wet; f.q.glaze = this.glaze; f.q.caramel = this.caramel; f.q.rolled = this.rolled;
    const T = this.T; this.reset(); this.T = T; return f;
  }
}

// ───────── 湯鍋 ─────────
export class Pot extends Vessel {
  reset() { super.reset(); this.T = this.T ? Math.min(this.T, 80) : 24; this.knob = this.knob || 0; this.liq = { water: 0, milk: 0, cream: 0 }; this.bodies = []; this.ct = 0; this.spill = 0; this.stirred = 0; this.maxBoil = 0; this.burn = 0; this.misoBoil = 0; this.power = this.power || 1; this.lastStir = 9; this.ribbon = null; this.puree = 0; }
  get level() { return this.liq.water + this.liq.milk + this.liq.cream + this.puree; }
  get empty() { return this.level <= 0 && !this.bodies.length; }
  get boil() { return this.level > 0 ? smooth(92, 99, this.T) * (0.25 + 0.75 * this.knob) : 0; }
  get thick() {
    let t = 0; for (const p of this.parts) { if (p.id === 'curry') t += 0.5 * p.qty * clamp(p.done); if (p.id === 'flour') t += 0.35 * p.qty; if (p.id === 'potato') t += 0.12 * p.qty * clamp(p.done - 0.4); if (p.id === 'corn') t += 0.08 * p.qty; if (p.id === 'cream') t += 0.12 * p.qty; }
    return clamp(t + (this.subs.includes('puree') ? 0.55 : 0));
  }
  add(f) {
    const parts = this._take(f), out = [];
    if (f.form === 'eggmix') { // 蛋液倒進滾水 → 蛋花
      const hot = this.T > 88 && this.level > 0; this.ribbon = { hot, stir: this.stirred, t: 0, q: hot ? 0.45 : 0.1, parts };
      parts.forEach((p) => { p.m.push('boil'); }); return out;
    }
    if (f.form === 'puree') { this.puree += f.q.vol || 2; }
    for (const p of parts) {
      const g = ING[p.id];
      if (p.id in this.liq) { if (f.form !== 'puree') this.liq[p.id] += p.qty; this.T = lerp(this.T, 30, clamp((p.qty * 0.7) / (this.level + 0.5)) * 0.5); continue; }
      if (g.kind === 'powder' || f.form === 'puree') continue;
      if (f.form === 'dumplingRaw') continue;
      const per = g.grain ? 14 : g.kind === 'rice' ? 12 : g.kind === 'noodle' ? 10 : g.ground ? 9 : { whole: 1, half: 2, slice: 5, dice: 9 }[p.cut];
      const n = Math.min(24, Math.max(1, Math.round(per * p.qty)));
      for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), r = Math.sqrt(Math.random()) * 0.3, b = { p, cut: g.grain ? 'grain' : g.kind === 'noodle' ? 'noodle' : g.kind === 'rice' ? 'rice' : g.ground ? 'dice' : p.cut, x: Math.cos(a) * r, z: Math.sin(a) * r, y: 0.5, vy: 0, a: rnd(0, 6), ph: rnd(0, 6) }; this.bodies.push(b); out.push(b); }
    }
    if (f.form === 'dumplingRaw') for (let i = 0; i < (f.q.n || 5); i++) { const a = i * 1.26, b = { p: parts[0], form: 'dumpling', x: Math.cos(a) * 0.2, z: Math.sin(a) * 0.2, y: 0.5, vy: 0, a, ph: i }; this.bodies.push(b); out.push(b); }
    this.T -= 3 * clamp(parts.length / 3); return out;
  }
  stir(amt) { this.stirred += amt; this.lastStir = 0; this.ct = Math.max(0, this.ct - amt * 12); if (this.ribbon && this.ribbon.t < 4) this.ribbon.q = Math.min(1, this.ribbon.q + amt * 0.5 * (this.ribbon.hot ? 1 : 0.3)); }
  tick(dt, k = 1) {
    this.t += dt; this.lastStir += dt; const full = this.level > 0.1;
    const target = full ? 24 + 90 * Math.pow(this.knob, 0.35) * this.power : 24 + 200 * this.knob;
    this.T += (target - this.T) * (1 - Math.exp(-dt * (target > this.T ? 0.24 / (0.75 + 0.1 * this.level) : 0.05)));
    if (full) this.T = Math.min(this.T, 100);
    const b = this.boil; this.maxBoil = Math.max(this.maxBoil, b); dt *= k;
    const f = full ? smooth(62, 98, this.T) * 1.15 : clamp((this.T - 70) / 100, 0, 1.5);
    for (const p of this.parts) {
      const g = ING[p.id]; if (g.kind === 'liquid') continue;
      const rate = (g.kind === 'egg' && !p.beaten ? 1.15 : g.kind === 'egg' ? 3 : g.rate) * f / 15; p.done += rate * dt * (p.cut === 'dice' ? 1.35 : p.cut === 'slice' ? 1.2 : 1);
      if (!full) p.char = Math.min(1, p.char + dt * f * 0.05);
      if (!p.m.includes('boil') && p.done > 0.15) p.m.push('boil');
    }
    if (this.season.miso && b > 0.55) this.misoBoil += dt;
    this.ct += dt;
    if (full && this.thick > 0.35 && this.knob > 0.5 && this.ct > 8) { this.burn = Math.min(1, this.burn + dt * 0.03 * this.knob); }
    if ((this.liq.milk + this.liq.cream > 0.5 || hasId(this, 'pasta') || hasId(this, 'macaroni')) && b > 0.85) this.spill += dt; else this.spill = Math.max(0, this.spill - dt * 2);
    if (this.spill > 7) { this.spill = 0; this.q.spilled = (this.q.spilled || 0) + 1; this.onSpill?.(); }
    if (this.ribbon) this.ribbon.t += dt;
  }
  _finish(form) {
    const f = this._food(form); this.parts = [];
    if (this.burn > 0.12) f.parts.forEach((p) => { p.char = Math.max(p.char, this.burn); });
    f.q.maxBoil = this.maxBoil; f.q.stir = this.stirred; f.q.misoBoil = this.misoBoil; f.q.thick = clamp(this._thick || 0); f.q.vol = this.level;
    if (this.ribbon) { f.q.ribbon = this.ribbon.q; f.subs.push('ribbon'); }
    const T = this.T; this.reset(); this.T = T; return f;
  }
  form() {
    if (this.empty) return null;
    if (this.level < 0.1) return 'stirfry';
    const ids = new Set(this.parts.map((p) => p.id));
    const savory = this.parts.some((p) => ING[p.id].grp === 'savory') || this.season.miso || this.season.soy || this.season.salt || ids.has('egg');
    if ((ids.has('tea') || ids.has('chocolate') || ids.has('cocoa')) && !savory) return 'drink';
    if (ids.has('curry') || (this.thick > 0.5 && !this.liq.milk && !this.liq.cream && !this.subs.includes('puree'))) return 'stew';
    return 'soup';
  }
  ladle() { const fm = this.form(); this._thick = this.thick; return fm && this._finish(fm); }
  // 用漏勺撈起來，湯汁留在鍋裡倒掉
  strain() {
    if (!this.bodies.length) return null;
    this._thick = 0; const f = this._finish(this.bodies.some((b) => b.form === 'dumpling') ? 'dumplings' : 'boiled');
    f.parts = f.parts.filter((p) => ING[p.id].kind !== 'liquid' && (p.id !== 'tea')); return f;
  }
}

// ───────── 蒸籠 ─────────
export class Steamer extends Vessel {
  reset() { super.reset(); this.T = this.T || 24; this.knob = this.knob || 0; this.food = null; this.lid = true; this.done = 0; this.comb = 0; this.power = this.power || 1; }
  get empty() { return !this.food; }
  get steam() { return smooth(80, 99, this.T); }
  put(f) { this.food = f; this.done = avg(f.parts, (p) => p.done) * 0.8; this.comb = 0; }
  tick(dt, k = 1) {
    const target = 24 + 90 * Math.pow(this.knob, 0.35) * this.power;
    this.T += (target - this.T) * (1 - Math.exp(-dt * (target > this.T ? 0.3 : 0.05))); this.T = Math.min(100, this.T);
    if (!this.food) return; dt *= k;
    this.done += dt * this.steam * (this.lid ? 1 : 0.3) / 16;
    const custard = ['chawanRaw', 'custardRaw'].includes(this.food.form);
    if (custard && this.knob > 0.55 && this.steam > 0.5) this.comb = Math.min(1, this.comb + dt * (this.knob - 0.5) * 0.12);
  }
  form() { const f = this.food?.form; return f && ({ chawanRaw: 'chawan', custardRaw: 'custard', cupRaw: 'cupcake', cakeRaw: 'cake', bunDough: 'bread', dumplingRaw: 'dumplings' }[f] || 'steamed'); }
  take() {
    const f = this.food; if (!f) return null; const form = this.form();
    f.parts.forEach((p) => { p.done = Math.max(p.done, this.done); if (this.done > 0.15) p.m = [...new Set([...p.m, 'steam'])]; });
    if (this.done > 0.15) { if (f.form !== 'raw') f.subs = f.subs.filter((s) => s !== f.form); f.form = form; }
    f.q.comb = this.comb; f.q.inside = this.done; this.food = null; this.done = 0; return f;
  }
}

// ───────── 烤箱 ─────────
// 高溫：外皮很快上色、裡面還沒熟。低溫：裡面熟了、外皮還白白的。
const BAKE = { cookieDough: [1.3, 1.15], bunDough: [0.95, 1], cupRaw: [1, 0.95], cakeRaw: [0.8, 0.8], pizzaRaw: [1.2, 0.5], pieRaw: [0.95, 0.75], gratinRaw: [1.15, 0.8], custardRaw: [0.9, 0.4], chawanRaw: [0.9, 0.4], raw: [0.95, 0.7] };
export const BAKED = { cookieDough: 'cookies', bunDough: 'bread', cupRaw: 'cupcake', cakeRaw: 'cake', pizzaRaw: 'pizza', pieRaw: 'pie', gratinRaw: 'gratin', custardRaw: 'custard', chawanRaw: 'chawan', dough: 'bread', flatDough: 'bread' };
export class Oven {
  constructor() { this.T = 24; this.set = 0; this.food = null; this.inside = 0; this.crust = 0; this.power = 1; }
  get empty() { return !this.food; }
  put(f) { this.food = f; this.inside = avg(f.parts, (p) => p.done) * 0.6; this.crust = 0; this.T -= 12; }
  tick(dt, k = 1) {
    this.T += ((this.set || 24) - this.T) * (1 - Math.exp(-dt * (this.set > this.T ? 0.35 * this.power : 0.12)));
    if (!this.food) return; dt *= k;
    const [a, c] = BAKE[this.food.form] || [0.9, 0.8];
    this.inside += dt * a * Math.max(0, (this.T - 90) / 90) / 21;
    this.crust += dt * c * Math.pow(Math.max(0, (this.T - 120) / 60), 1.6) / 21;
  }
  get char() { return clamp((this.crust - 1.65) / 0.9, 0, 1.1); }
  take() {
    const f = this.food; if (!f) return null;
    f.parts.forEach((p) => { p.done = Math.max(p.done, this.inside); p.char = Math.max(p.char, this.char); if (this.inside > 0.15) p.m = [...new Set([...p.m, 'bake'])]; });
    if (this.inside > 0.15) { f.subs = f.subs.filter((s) => s !== f.form); f.form = f.form === 'raw' || !BAKED[f.form] ? (f.form === 'raw' || f.form === 'salad' ? 'roast' : f.form) : BAKED[f.form]; }
    f.q.inside = this.inside; f.q.crust = this.crust; this.food = null; this.inside = this.crust = 0; return f;
  }
}

// ───────── 果汁機 ─────────
export class Blender extends Vessel {
  reset() { super.reset(); this.blend = 0; }
  add(f) { this._take(f); this.blend *= 0.3; }
  get liquid() { return sum(this.parts, (p) => (ING[p.id].kind === 'liquid' ? p.qty : p.id === 'icecream' ? 0.6 * p.qty : p.id === 'tomato' ? 0.4 * p.qty : p.done > 0.7 ? 0.5 * p.qty : 0)); }
  run(dt) { if (this.parts.length) this.blend = Math.min(2.6, this.blend + dt / (this.liquid > 0.4 ? 4.2 : 12)); }
  take() {
    if (!this.parts.length) return null;
    const savory = this.parts.some((p) => ING[p.id].grp === 'savory' || p.id === 'pumpkin' || p.id === 'corn') ;
    const f = this._food(this.blend < 0.25 ? 'salad' : savory ? 'puree' : 'drink');
    f.q.blend = this.blend; f.q.vol = Math.max(1, sum(this.parts, (p) => p.qty) * 0.7); f.subs.push('smoothie'); this.reset(); return f;
  }
}

// ───────── 冰鎮 ─────────
export class Chill {
  constructor() { this.food = null; this.t = 0; }
  put(f) { this.food = f; this.t = 0; }
  tick(dt) { if (this.food) this.t += dt / 6; }
  take() { const f = this.food; if (!f) return null; if (this.t > 0.6) f.q.chilled = 1; this.food = null; return f; }
}
