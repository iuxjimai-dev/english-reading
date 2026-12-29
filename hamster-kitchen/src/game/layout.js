// 餐廳擺設：把存檔裡的家具放進 3D 世界，算出座位和障礙物
import * as THREE from 'three';
import { DECOR, decorModel } from '../world/decor.js';
import { disposeTree } from '../engine/kit.js';
import { WALL_SLOTS, DOOR } from '../world/house.js';
export const AREA = [0.2, -3.62, 10.2, 3.75];
export const DEFAULT = { items: [{ id: 'rug_round', x: 4.5, z: 1.5, r: 0 }, { id: 'set_wood', x: 2.5, z: -0.75, r: 0 }, { id: 'set_wood', x: 5.75, z: 0.5, r: 0 }, { id: 'plant_fern', x: 0.75, z: -3, r: 0 }], slots: { W1: 'pic_hamster' } };
const V = new THREE.Vector3();
export class Layout {
  constructor(G) { this.G = G; this.items = []; this.slots = {}; this.t = 0; }
  load() { this.clear(); const L = this.G.save.d.layout || (this.G.save.d.layout = JSON.parse(JSON.stringify(DEFAULT))); for (const o of L.items) if (DECOR[o.id]) this.items.push(this.mk({ ...o })); for (const s in L.slots) if (DECOR[L.slots[s]] && WALL_SLOTS[s]) this.setSlot(s, L.slots[s], true); this.apply(); }
  clear() { for (const o of this.items) this.kill(o); for (const s in this.slots) this.kill(this.slots[s]); this.items = []; this.slots = {}; }
  kill(o) { this.G.stage.scene.remove(o.g); disposeTree(o.g); }
  mk(o) { o.D = DECOR[o.id]; o.g = decorModel(o.id); this.place(o); this.G.stage.scene.add(o.g); return o; }
  place(o) { o.g.position.set(o.x, o.D.flat ? 0.002 + this.items.indexOf(o) * 0.0006 : 0, o.z); o.g.rotation.y = (o.r * Math.PI) / 2; }
  setSlot(s, id, quiet) { if (this.slots[s]) { this.kill(this.slots[s]); delete this.slots[s]; } if (id) { const W = WALL_SLOTS[s], D = DECOR[id], g = decorModel(id, D.photo ? { photos: this.G.save.d.album.slice(-4).map((a) => a.img).filter(Boolean) } : undefined); g.position.set(...W.p); this.G.stage.scene.add(g); this.slots[s] = { id, g, D }; } if (!quiet) this.store(); }
  size(o, r = o.r) { return r % 2 ? [o.D.d, o.D.w] : [o.D.w, o.D.d]; }
  rect(o, x = o.x, z = o.z, r = o.r) { const [w, d] = this.size(o, r); return [x - w / 2, z - d / 2, x + w / 2, z + d / 2]; }
  blocks(skip) { return this.items.filter((o) => o !== skip && !o.D.flat).map((o) => { const q = this.rect(o); return [q[0] + 0.08, q[1] + 0.08, q[2] - 0.08, q[3] - 0.08]; }); }
  toWorld(o, x, z) { V.set(x, 0, z).applyAxisAngle(THREE.Object3D.DEFAULT_UP, (o.r * Math.PI) / 2); return [o.x + V.x, o.z + V.z]; }
  seats() { const S = []; this.items.forEach((o, i) => (o.D.seats || []).forEach((s, j) => { const [x, z] = this.toWorld(o, s.x, s.z), c = o.id === 'chair_solo' ? 0.42 : 0, [dx, dz] = this.toWorld(o, c + s.dx * (c ? -0.3 : 1), 0); const yaw = s.r + (o.r * Math.PI) / 2; S.push({ key: i + '-' + j, o, x, z, yaw, dish: [dx, o.id === 'set_picnic' ? 0.63 : 0.645, dz] }); })); return S; }
  apply() { this.G.nav.set(this.blocks()); this.G.house.updateAO(this.items.filter((o) => !o.D.flat).map((o) => { const q = this.rect(o); return [q[0] + 0.12, q[1] + 0.12, q[2] - 0.12, q[3] - 0.12, o.D.seats ? 0.22 : 0.4]; })); }
  // 放得下嗎？回傳 '' 或說明文字
  why(o, x = o.x, z = o.z, r = o.r) {
    const [a, b, c, d] = this.rect(o, x, z, r); if (a < AREA[0] - 0.01 || b < AREA[1] - 0.01 || c > AREA[2] + 0.01 || d > AREA[3] + 0.01) return '超出餐廳的範圍了'; if (o.D.flat) return '';
    if (c > DOOR.x - 0.8 && a < DOOR.x + 0.8 && b < -2.2) return '這裡是門口，客人要走路'; if (a < 7.8 && c > 6.9 && b < -3.05) return '這裡有菜單黑板'; for (const p of this.items) { if (p === o || p.D.flat) continue; const q = this.rect(p); if (a < q[2] - 0.05 && c > q[0] + 0.05 && b < q[3] - 0.05 && d > q[1] + 0.05) return `和「${p.D.zh}」撞在一起了`; }
    const N = this.G.nav; N.set([...this.blocks(o), [a + 0.08, b + 0.08, c - 0.08, d - 0.08]]); let bad = ''; const sx = o.x, sz = o.z, sr = o.r; o.x = x; o.z = z; o.r = r; for (const s of this.seats()) { const k = N.nearest(s.x, s.z), q = k < 0 ? null : N.pos(k); if (!q || Math.hypot(q[0] - s.x, q[1] - s.z) > 1.35 || !N.path(DOOR.in[0], DOOR.in[1], q[0], q[1]) || !N.path(-1.35, 2.2, q[0], q[1])) { bad = '這樣客人會走不到座位'; break; } } o.x = sx; o.z = sz; o.r = sr; this.G.nav.set(this.blocks()); return bad;
  }
  used(id) { return this.items.filter((o) => o.id === id).length + Object.values(this.slots).filter((s) => s.id === id).length; }
  store() { this.G.save.d.layout = { items: this.items.map(({ id, x, z, r }) => ({ id, x, z, r })), slots: Object.fromEntries(Object.entries(this.slots).map(([k, v]) => [k, v.id])) }; this.G.save.touch(); this.apply(); }
  update(dt) { this.t += dt; const run = (g) => { for (const f of g.userData.anims) f(this.t, dt); if (g.userData.fx === 'fountain' && Math.random() < dt * 26) this.G.parts.emit('dot', V.set(g.position.x, 0.78, g.position.z), { color: '#d6f1ff', size: 0.035, life: 0.7, v: [(Math.random() - 0.5) * 0.7, 1.1, (Math.random() - 0.5) * 0.7], g: 4, jit: 0.02 }); }; for (const o of this.items) run(o.g); for (const s in this.slots) run(this.slots[s].g); }
}
