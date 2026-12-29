// 廚房的狀態：托盤、每個鍋子、烤箱……不碰畫面，存檔和測試都用這裡
import { Bowl, Pan, Pot, Steamer, Oven, Blender, Chill } from '../core/sims.js';
import { mkItem, mkFood, cloneFood, clonePart } from '../core/food.js';
import { ING } from '../core/ingredients.js';
import { Emitter } from '../core/util.js';
export const TRAY_MAX = 12;
export class Kitchen extends Emitter {
  constructor() { super(); this.bowl = new Bowl(); this.pan = new Pan(); this.pot = new Pot(); this.steamer = new Steamer(); this.oven = new Oven(); this.blender = new Blender(); this.chill = new Chill(); this.tray = []; this.board = null; this.plating = { style: 'white', foods: [], garnishes: [], season: {} }; this.level = 1; this.newLog(); this.up = {}; }
  newLog() { this.log = { take: {}, wash: {}, cut: {}, in: { pan: {}, pot: {}, oven: {}, steamer: {}, bowl: {}, blender: {}, plate: {} }, out: {}, craft: {}, sea: {}, flip: 0, roll: 0, soak: 0, fat: {}, water: { pan: 0, pot: 0, bowl: 0 }, stir: {}, chill: 0, whipped: 0, blend: 0, maxKnead: 0, bowlForms: {}, seq: 0 }; }
  applyUpgrades(u = {}) { this.up = u; const p = 1 + 0.12 * (u.stove || 0); this.pan.power = this.pot.power = this.steamer.power = p; this.oven.power = 1 + 0.35 * (u.oven || 0); }
  mark(kind, a, b = 1) { const L = this.log; if (kind === 'in') { L.in[a.v][a.k] = (L.in[a.v][a.k] || 0) + b; } else L[kind][a] = (L[kind][a] || 0) + b; L.seq++; this.emit('log', kind, a); }
  markIn(v, f) { this.mark('in', { v, k: '#' + f.form }); for (const p of f.parts) this.mark('in', { v, k: p.id }, p.qty); }
  get full() { return this.tray.length >= TRAY_MAX; }
  // 從冰箱、櫃子拿：同樣的東西疊在一起
  grab(id) { const g = ING[id], same = this.tray.find((f) => f.form === 'raw' && f.parts.length === 1 && f.parts[0].id === id && f.parts[0].cut === 'whole' && !f.parts[0].done && f.parts[0].washed === !g.wash); if (same) { if (same.parts[0].qty >= g.max) return 'max'; same.parts[0].qty++; this.mark('take', id); this.emit('tray', same); return same; } if (this.full) return 'full'; const f = mkItem(id, 1); this.tray.push(f); this.mark('take', id); this.emit('tray', f); return f; }
  give(f) { if (!f) return false; // 做好的東西放回托盤（滿了也不會不見）
    if (f.form === 'raw' && f.parts.length === 1) { const p = f.parts[0], s = this.tray.find((x) => x.form === 'raw' && x.parts.length === 1 && x.parts[0].id === p.id && x.parts[0].cut === p.cut && x.parts[0].washed === p.washed && Math.abs(x.parts[0].done - p.done) < 0.1 && x.parts[0].char === p.char && Math.abs(x.parts[0].even - p.even) < 0.2); if (s) { s.parts[0].qty += p.qty; this.emit('tray', s); return s; } }
    this.tray.push(f); this.emit('tray', f); return f; }
  get(uid) { return this.tray.find((f) => f.uid === uid); }
  // 拿出來用：整顆的一次一個，切好的整份
  use(uid, all = false) { const f = this.get(uid); if (!f) return null; const p = f.parts[0]; if (!all && f.form === 'raw' && f.parts.length === 1 && p.qty > 1 && p.cut === 'whole') { p.qty--; const c = mkFood('raw', [clonePart(p)]); c.parts[0].qty = 1; this.emit('tray'); return c; } this.tray.splice(this.tray.indexOf(f), 1); this.emit('tray'); return f; }
  toss(uid) { const i = this.tray.findIndex((f) => f.uid === uid); if (i >= 0) { const [f] = this.tray.splice(i, 1); this.emit('tray'); return f; } return null; }
  // 時間：focus＝正在看的站，其他地方慢一點（35%），不會一離開就燒焦
  tick(dt, focus) { const k = (n) => (focus === n ? 1 : 0.35); const st = focus === 'stove' ? 1 : 0.35; this.pan.tick(dt, st); this.pot.tick(dt, st); this.steamer.tick(dt, st * 1.0); this.oven.tick(dt, Math.max(k('oven'), 0.6)); this.chill.tick(dt); }
  busy() { return { pan: !this.pan.empty, pot: !this.pot.empty, steamer: !this.steamer.empty, oven: !this.oven.empty }; }
  reset() { this.tray = []; this.bowl.reset(); this.pan.reset(); this.pot.reset(); this.steamer.reset(); this.pan.knob = this.pot.knob = this.steamer.knob = 0; this.oven.food = null; this.oven.set = 0; this.blender.reset(); this.chill.food = null; this.board = null; this.plating = { style: this.plating.style, foods: [], garnishes: [], season: {} }; this.newLog(); this.emit('tray'); this.emit('reset'); }
}
export { cloneFood };
