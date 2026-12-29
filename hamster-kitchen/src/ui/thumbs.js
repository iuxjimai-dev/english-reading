// 小圖：把 3D 模型拍成圖片，拍過的記起來
import * as THREE from 'three';
import { foodModel, platedDish, garnishModel } from '../world/dishmodels.js';
import { sampleDish } from '../core/samples.js';
import { mkItem } from '../core/food.js';
import { Hamster } from '../world/hamster.js';
import { decorModel, DECOR } from '../world/decor.js';
import { disposeTree } from '../engine/kit.js';
import { GUESTS } from '../game/content.js';
// 小份的料理拍近一點，照片裡的食物才看得清楚
const zoom = (m, mx) => { m.updateMatrixWorld(true); const a = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()), b = new THREE.Box3(); for (const c of m.children.slice(1)) b.expandByObject(c); if (b.isEmpty()) return mx; const s = b.getSize(new THREE.Vector3()); return Math.min(mx, Math.max(0.5, (Math.max(s.x, s.z * 0.9, s.y * 1.25) / Math.max(a.x, a.z)) * 1.02)); };
export class Thumbs {
  constructor(stage) { this.st = stage; this.c = new Map(); }
  get(key, make, o) { let u = this.c.get(key); if (u) return u; if (this.c.size > 420) this.c.delete(this.c.keys().next().value); const m = make(); const cv = this.st.thumb(m, o); u = cv.toDataURL('image/png'); if (m.userData.end) m.userData.end(); else disposeTree(m); this.c.set(key, u); return u; }
  food(f) { const p = f.parts, key = 'f:' + f.form + ':' + p.map((x) => [x.id, Math.min(6, Math.ceil(x.qty)), x.cut, x.washed ? 1 : 0, Math.round(x.done * 4), Math.round(x.char * 4)].join('.')).join('|') + ':' + Object.keys(f.season).join() + ':' + (f.shapes || []).join() + ':' + ['mixed', 'crust', 'whip', 'n'].map((q) => Math.round((f.q[q] || 0) * 4)).join(); return this.get(key, () => (f.form === 'raw' && p.length === 1 ? foodModel({ ...f, parts: [{ ...p[0], qty: Math.min(p[0].qty, p[0].cut === 'whole' ? 1 : 3) }] }, { one: 1 }) : foodModel(f)), { size: 144, lit: 0.52 }); }
  ing(id) { const f = mkItem(id, 1); f.parts[0].washed = true; return this.get('i:' + id, () => foodModel(f, { one: 1 }), { size: 112, lit: 0.5 }); }
  dish(id) { const o = { size: 220, dir: [0.3, 0.92, 1], pad: 0.8, lit: 0.42 }; return this.get('d:' + id, () => { const m = platedDish(sampleDish(id), 'white'); o.pad = zoom(m, 0.85); return m; }, o); }
  photo(d, style, size = 300) { const m = platedDish(d, style), cv = this.st.thumb(m, { size, dir: [0.3, 0.85, 1], pad: zoom(m, 0.86), lit: 0.42 }); disposeTree(m); return cv; }
  garnish(id) { return this.get('g:' + id, () => garnishModel(id), { size: 96, lit: 0.52 }); }
  ham(def, key, state = 'idle') { return this.get('h:' + key, () => { const h = new Hamster(def); h.set(state); for (let i = 0; i < 12; i++) h.update(0.05); h.g.userData.end = () => h.dispose(); return h.g; }, { size: 220, dir: [0.12, 0.16, 1], pad: 0.92, lit: 0.44 }); }
  guest(id) { return this.ham(GUESTS[id], 'g-' + id); }
  chef(c) { return this.ham(chefDef(c), 'c-' + JSON.stringify(c), 'idle'); }
  decor(id) { const D = DECOR[id]; return this.get('o:' + id, () => decorModel(id), { size: 176, dir: D.wall || D.long ? [0.25, 0.15, 1] : D.flat ? [0.2, 1, 0.8] : [0.5, 0.55, 1], pad: 0.98, lit: 0.46 }); }
}
export const chefDef = (c) => ({ fur: c.fur, chub: 1.08, size: 1, outfit: ['apron', c.apron, '#fffaf4'], acc: c.hat && c.hat !== 'none' ? [[c.hat, HATC[c.hat] || '#ffffff']] : [] });
export const HATC = { chef: '#ffffff', beret: '#e87a7a', bow: '#f7a8bd', flower: '#ffd36a', crown: '#f2c14e', straw: '#f0d49a', glasses: '#8a6a5a', phones: '#8fd0c0', party: '#ffb84d', leaf: '#8fcf8a', santa: '#e05a5a', ninja: '#4a4660' };
