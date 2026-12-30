// 冰箱（含冷凍庫、急速冰鎮）和儲藏櫃：打開門，看得到真的食材，點一下就拿
import { Station, THREE, clamp, damp, kit, disposeTree, easeBack } from './base.js';
import { ING } from '../core/ingredients.js';
import { wholeModel } from '../world/foodmodels.js';
import { foodModel } from '../world/dishmodels.js';
import { foodName } from '../core/food.js';
const LAY = {
  fridge: [[['milk', 'cream', 'butter', 'cheese'], 2.0], [['strawberry', 'blueberry', 'lemon', 'mushroom'], 1.985, 1], [['chicken', 'salmon', 'beef', 'pork'], 1.47], [['egg', 'ham', 'shrimp', 'tofu'], 1.455, 1], [['lettuce', 'cabbage', 'bokchoy'], 0.945], [['tomato', 'cucumber', 'scallion'], 0.945, 1], [['icecream', 'ice', 'corn'], 0.2, 1]],
  pantry: [[['nori', 'wakame', 'tea', 'pearls', 'curry', 'cocoa', 'yeast'], 1.8], [['flour', 'rice', 'pasta', 'macaroni', 'seeds', 'chocolate', 'marshmallow'], 1.26], [['bread', 'bun', 'tortilla', 'wrapper', 'apple', 'banana'], 0.72], [['potato', 'onion', 'carrot', 'pumpkin', 'garlic'], 0.15]],
};
export class StoreStation extends Station {
  constructor(G, id) { super(G, id); }
  build() { this.items = new THREE.Group(); this.g.add(this.items); this.list = []; this.lv = 0; }
  fill() { // 等級夠才會出現在架上
    if (this.lv === this.k.level) return; this.lv = this.k.level; while (this.items.children.length) { const c = this.items.children[0]; this.items.remove(c); disposeTree(c); } this.list = []; const F = this.id === 'fridge', W = F ? 1.28 : 2.08;
    for (const [all, y, front] of LAY[this.id]) { const ids = all.filter((id) => ING[id].lv <= this.k.level), n = ids.length; ids.forEach((id, i) => { const m = wholeModel(id), bb = new THREE.Box3().setFromObject(m), s = bb.getSize(new THREE.Vector3()), gap = Math.min(F ? 0.42 : 0.5, W / n), k = Math.min(gap * 0.94 / s.x, (F ? 0.36 : 0.4) / s.y, (F ? 0.34 : 0.42) / Math.max(s.x, s.z)); m.scale.setScalar(k); const g = new THREE.Group(); m.position.set(-(bb.min.x + bb.max.x) / 2 * k, -bb.min.y * k, -(bb.min.z + bb.max.z) / 2 * k); g.add(m); g.position.set((i - (n - 1) / 2) * gap + (F && !front ? 0.1 : 0) - (F && front ? 0.06 : 0), y, F ? (front ? 0.2 : -0.22) : 0.04); this.items.add(g); this.list.push({ id, g, c: new THREE.Vector3(g.position.x, y + s.y * k * 0.5, g.position.z), y }); }); }
  }
  enter() { this.fill(); const f = this.G.house.fridge; if (this.id === 'fridge') { f.ta = 1; f.tb = 1; this.G.audio.play('door'); } this.items.visible = true; }
  exit() { super.exit(); const f = this.G.house.fridge; if (this.id === 'fridge') { f.ta = f.tb = 0; this.G.audio.play('doorclose'); } }
  work() { const L = this.list.flatMap((o) => [[o.c.x, o.c.y, o.c.z], [o.c.x - 0.13, o.c.y - 0.06, o.c.z], [o.c.x + 0.13, o.c.y - 0.06, o.c.z], [o.c.x, o.c.y + 0.12, o.c.z]]); if (this.k.chill.food) L.push([0, 0.5, 0.2]); return L; }
  // 點一下拿食材；拖曳＝移動視角，看架子的其他地方
  onMove(e, p, dx, dz, d) { if (d.dist > 12) { if (!d.look) { d.look = 1; return; } this.G.look(e.x - d.lx, e.y - d.ly); } }
  onUp(e, p, d) { if (d.dist > 16) return; const it = this.near(e, this.list, (o) => o.c, 95); if (it) this.take(it); else if (this.chillM) { const p = this.screen(new THREE.Vector3(0, 0.5, 0.2)); if (Math.hypot(p.x - e.x, p.y - e.y) < 130) this.takeChill(); } }
  take(it) {
    const r = this.k.grab(it.id), I = ING[it.id]; if (r === 'full') { this.G.ui.toast('托盤滿了，先用掉一些吧'); this.G.audio.play('oops'); return; } if (r === 'max') { this.G.ui.toast(`${I.zh}一次最多拿 ${I.max} ${I.unit}`); this.G.audio.play('oops'); return; }
    this.G.audio.play('pick'); this.G.buzz(8); const m = it.g.clone(), a = it.g.position.clone(); this.g.add(m); this.tween(0.5, (t) => { const q = t * t; m.position.set(a.x * (1 - q), a.y + Math.sin(t * Math.PI) * 0.25 - q * (a.y - 0.4), a.z + q * 3.2); m.rotation.y = t * 3; }, () => this.g.remove(m)); it.g.scale.setScalar(0.55); this.tween(0.4, (t) => it.g.scale.setScalar(0.55 + 0.45 * easeBack(t)));
    this.float(`${this.G.label(I)} ×${r.parts[0].qty}`, it.c.x, it.c.y + 0.16, it.c.z + 0.2, 'name');
  }
  // 冰箱可以幫料理急速冰鎮
  accept(f) { return this.id === 'fridge' && f.form !== 'raw' && !this.k.chill.food; }
  drop(f) { if (!this.accept(f)) { this.G.ui.toast(this.id === 'fridge' && this.k.chill.food ? '冷凍庫正在冰另一道' : '這裡是拿食材的地方，點架上的食材就能拿'); return false; } this.k.chill.put(f); this.chillM = foodModel(f); this.chillM.scale.setScalar(0.75); this.toss(this.chillM, [0, 0.62, 0.05], { from: [0, 1, 1.6] }); this.G.ui.toast('放進冷凍庫急速冰鎮，等一下下就好'); return true; }
  takeChill() { const c = this.k.chill; if (!c.food) return; if (c.t < 1) { this.G.ui.toast('再冰一下下……'); return; } const f = c.take(); this.free(this.chillM); this.chillM = null; this.k.log.chill = 1; this.k.log.seq++; this.k.give(f); this.G.audio.play('ding'); this.G.ui.toast(`${foodName(f)}冰得涼涼的了！`); this.G.refresh(); }
  actions() { return this.k.chill.food ? [{ id: 'chill', zh: this.k.chill.t < 1 ? '冰鎮中…' : '拿出冰好的料理', ic: 'snow', fn: () => this.takeChill(), primary: this.k.chill.t >= 1 }] : []; }
  status() { return this.id === 'fridge' ? (this.k.chill.food ? (this.k.chill.t < 1 ? '急速冰鎮中，冒著白白的冷氣' : '冰好了！') : '') : ''; }
  tick(dt) { if (this.active && !this.lv) this.fill(); this.items.visible = this.id === 'pantry' ? !!this.lv : this.G.house.fridge.a > 0.03 || this.G.house.fridge.b > 0.03; if (this.id === 'pantry' && !this.lv) this.fill(); const want = this.G.guideNeeds?.(); for (const it of this.list) { const w = this.active && want?.has(it.id); it.g.position.y = damp(it.g.position.y, it.y + (w ? Math.abs(Math.sin(this.t * 4)) * 0.05 : 0), 14, dt); if (w && Math.random() < dt * 5) this.emit('spark', it.c.x, it.c.y + 0.1, it.c.z + 0.12, 1, { color: '#ffd95e', life: 0.7, size: 0.05, spread: 0.12, v: [0, 0.25, 0] }); }
    if (this.active && this.id === 'fridge' && Math.random() < dt * 5) this.emit('steam', 0, 0.45, 0.3, 1, { v: [0, -0.12, 0.25], life: 1.4, size: 0.3, spread: 0.4, alpha: 0.25 }); const c = this.k.chill; if (c.food && this.chillM) { if (Math.random() < dt * 9) this.emit('spark', 0, 0.7, 0.15, 1, { color: '#cfeaff', life: 0.8, size: 0.04, spread: 0.25, v: [0, 0.2, 0] }); if (c.t >= 1 && !this._cd) { this._cd = 1; this.G.audio.play('ding'); this.G.refresh(); } } else this._cd = 0; }
}
void clamp; void kit;
