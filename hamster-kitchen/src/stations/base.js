// 料理站共用：座標換算、手上的工具、掉落動畫、調味瓶、倒東西
import * as THREE from 'three';
import { ANCHORS } from '../world/house.js';
import { kit, Kit, disposeTree } from '../engine/kit.js';
import { paw } from '../world/hamster.js';
import { SEA } from '../core/ingredients.js';
import { clamp, damp, lerp, rnd, smooth } from '../core/util.js';
const TAU = Math.PI * 2, _r = new THREE.Raycaster(), _n = new THREE.Vector2(), _pl = new THREE.Plane(), _v = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export const ring = (r, y = 0, x = 0, z = 0, n = 12) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * TAU) * r, y, z + Math.sin((i / n) * TAU) * r]), pad = (w, z0, z1, y = 0, n = 5) => { const L = []; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) L.push([(i / (n - 1) - 0.5) * w, y, z0 + ((z1 - z0) * j) / 3]); return L; };
export class Station {
  constructor(G, id) { this.G = G; this.id = id; this.a = ANCHORS[id]; this.k = G.k; this.g = new THREE.Group(); this.g.position.set(...this.a.p); if (id === 'pantry') this.g.rotation.y = Math.PI / 2; G.stage.scene.add(this.g); this.tw = []; this.tool = null; this.sea = null; this.t = 0; this.build(); this.g.updateMatrixWorld(true); }
  build() {} enter() {} exit() { this.pickSea(null); this.down = null; } actions() { return []; } status() { return ''; } dial() { return null; } accept() { return false; } drop() { return false; }
  onDown() {} onMove() {} onUp() {} tick() {}
  // 手要碰的地方（這一站的座標）：鏡頭會確保它們不被面板擋住
  work() { return ring(0.3); }
  // 第二根手指放下來：這個手勢不算數，改成移動視角
  letGo(e) { const d = this.down; if (!d) return; this.down = null; d.dist = 999; d.cancel = 1; d.x = e.x; d.y = e.y; this.flick = this.stTap = 0; if (this.sea) { this.sea.on = false; return; } if (!this.crack) this.onUp(e, this.p, d, false); }
  get active() { return this.G.station === this; }
  view() { return this.a; } // 鏡頭；可以依狀態換
  // 螢幕座標 → 這一站的平面座標（y＝離檯面多高）
  local(e, y = 0, out = new THREE.Vector3()) { _n.set((e.x / innerWidth) * 2 - 1, 1 - (e.y / innerHeight) * 2); _r.setFromCamera(_n, this.G.stage.cam); _pl.setFromNormalAndCoplanarPoint(UP, _v.set(0, this.a.p[1] + y, 0)); if (!_r.ray.intersectPlane(_pl, out)) out.set(0, 0, 0); return this.g.worldToLocal(out); }
  screen(v) { _v.copy(v); this.g.localToWorld(_v); _v.project(this.G.stage.cam); return { x: ((_v.x + 1) / 2) * innerWidth, y: ((1 - _v.y) / 2) * innerHeight }; }
  near(e, list, get, r = 80) { let b = null, d0 = r; for (const o of list) { const s = this.screen(get(o)), d = Math.hypot(s.x - e.x, s.y - e.y); if (d < d0) { d0 = d; b = o; } } return b; }
  world(v) { return this.g.localToWorld(v instanceof THREE.Vector3 ? v.clone() : new THREE.Vector3(...v)); }
  tween(dur, fn, done) { const o = { t: 0, dur, fn, done }; this.tw.push(o); fn(0); return o; }
  emit(kind, x, y, z, n = 1, o = {}) { const w = this.world([x, y, z]); this.G.parts.burst(kind, w, n, o); }
  float(text, x, y, z, cls) { const w = this.world([x, y, z]); this.G.ui.float(text, w, cls); }
  // 食物飛進來：拋物線
  toss(mesh, to, { from = [0, 0.55, 0.75], h = 0.35, dur = 0.42, spin = 0, done } = {}) { this.g.add(mesh); const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), r0 = mesh.rotation.y; return this.tween(dur, (t) => { mesh.position.lerpVectors(a, b, t); mesh.position.y += Math.sin(t * Math.PI) * h; mesh.rotation.y = r0 + spin * t; }, () => { this.G.audio.play('drop'); done?.(); }); }
  squash(o, k = 0.25, dur = 0.35) { const s = o.scale.clone(); this.tween(dur, (t) => { const q = Math.sin(t * Math.PI * 2.5) * (1 - t) * k; o.scale.set(s.x * (1 + q * 0.5), s.y * (1 - q), s.z * (1 + q * 0.5)); }, () => o.scale.copy(s)); }
  free(o) { if (!o) return; this.g.remove(o); disposeTree(o); }
  // 調味
  seaTarget() { return null; } // 回傳 { y, r, add(id) }
  pickSea(id) { if (this.sea) { this.free(this.sea.m); this.sea = null; } this.G.ui?.seaActive?.(id); if (!id) return; const T = this.seaTarget(); if (!T) return; const m = bottle(id); m.position.set(0.1, T.y + 0.42, 0.12); this.g.add(m); this.sea = { id, m, T, acc: 0, n: 0, vx: 0, tilt: 0, x: 0.05, z: 0.05, ly: 0, hold: 0 }; this.G.audio.play('pick'); this.G.ui.toast(SEA[id].type === 'shake' ? `上下搖一搖，撒${SEA[id].zh}` : `按住，${SEA[id].type === 'pour' ? '倒' : '擠'}${SEA[id].zh}`, 'hand'); }
  _sea(dt) {
    const s = this.sea; if (!s) return; const S = SEA[s.id], m = s.m, sh = S.type === 'shake'; s.tilt = damp(s.tilt, s.on ? 1 : 0.25, 9, dt); m.position.x = damp(m.position.x, s.x + 0.06, 14, dt); m.position.z = damp(m.position.z, s.z + 0.02, 14, dt); s.bob = damp(s.bob || 0, 0, 10, dt); m.position.y = s.T.y + 0.36 + (s.bob || 0) + Math.sin(this.t * 3) * 0.008; m.rotation.z = -s.tilt * (sh ? 2.5 : 2.1);
    if (s.on && !sh) { s.hold += dt; const w = m.position; if (Math.random() < 0.8) this.emit('dot', w.x + 0.06, w.y - 0.06, w.z, 1, { color: S.col, v: [0, -1.2, 0], life: 0.28, size: 0.05, spread: 0.008, jit: 0.02, g: 2 }); if (s.hold > 0.42) { s.hold = 0; this._seaOne(); } }
  }
  _seaOne() { const s = this.sea, S = SEA[s.id]; s.n++; s.T.add(s.id, s.x, s.z); this.k.mark('sea', s.id); this.G.audio.play(S.type === 'shake' ? 'shake' : S.type === 'pour' ? 'pour' : 'squeeze'); this.G.buzz(8); this.float(`${S.zh} ×${s.T.count?.(s.id) ?? s.n}`, s.x, s.T.y + 0.3, s.z, 'sea'); }
  // 事件：由主程式呼叫
  pd(e) { this.p = this.local(e, this.planeY || 0); this.down = { x: e.x, y: e.y, t: performance.now(), px: this.p.x, pz: this.p.z, lx: e.x, ly: e.y, dist: 0 }; if (this.sea) { this.sea.on = true; this.sea.hold = 0.25; this._seaMove(e); return; } this.onDown(e, this.p); }
  pm(e) { if (!this.down) { this.p = this.local(e, this.planeY || 0); this.onHover?.(e, this.p); return; } const q = this.p; this.p = this.local(e, this.planeY || 0); const d = this.down, dx = this.p.x - q.x, dz = this.p.z - q.z; d.dist += Math.hypot(e.x - d.lx, e.y - d.ly); if (this.sea) this._seaMove(e, e.y - d.ly); else this.onMove(e, this.p, dx, dz, d); d.lx = e.x; d.ly = e.y; }
  pu(e) { const d = this.down; this.down = null; if (this.sea) { const s = this.sea; if (d && d.dist < 14 && performance.now() - d.t < 260) { this._seaOne(); s.bob = 0.08; this._puff(); } s.on = false; return; } if (d) this.onUp(e, this.p, d, d.dist < 14 && performance.now() - d.t < 400); }
  _seaMove(e, dy = 0) { const s = this.sea, p = this.local(e, s.T.y + 0.1), r = s.T.r, l = Math.hypot(p.x, p.z), k = l > r ? r / l : 1; s.x = p.x * k; s.z = p.z * k; if (SEA[s.id].type !== 'shake') return; s.bob = clamp((s.bob || 0) - dy * 0.0035, -0.12, 0.12); const sg = Math.sign(dy); if (sg && sg !== s.sg) { s.sg = sg; s.run = 0; } s.run = (s.run || 0) + Math.abs(dy); if (s.run > 16 && sg > 0 && !s.fired) { s.fired = 1; this._seaOne(); this._puff(); } if (sg < 0) s.fired = 0; }
  _puff() { const s = this.sea, S = SEA[s.id]; this.emit('dot', s.x + 0.06, s.T.y + 0.28, s.z, 12, () => ({ color: S.col, v: [rnd(-0.12, 0.12), -0.5, rnd(-0.12, 0.12)], life: 0.45, size: 0.02, spread: 0.05, jit: 0.12, g: 2.4 })); }
  update(dt) { this.t += dt; for (let i = this.tw.length - 1; i >= 0; i--) { const o = this.tw[i]; if (o.wait > 0) { o.wait -= dt; continue; } o.t = Math.min(1, o.t + dt / o.dur); o.fn(o.t); if (o.t >= 1) { this.tw.splice(i, 1); o.done?.(); } } if (this.active) this._sea(dt); this.tick(dt); }
  after(sec, fn) { this.tween(sec, () => {}, fn); }
}
export const ease = (t) => 1 - (1 - t) ** 3, easeBack = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
// 手拿的工具（含倉鼠小手）
export const PAW = { fur: 'golden' };
export function handTool(fn, { fur = 'golden', at = [0, 0.3, 0.2], rot = [0, 0, 0], s = 0.72 } = {}) { const g = new THREE.Group(); g.add(kit(fn)); const h = paw(PAW.fur, s); h.position.set(...at); h.rotation.set(-rot[0] * 0.35, Math.PI - rot[1], rot[2], 'YXZ'); void fur; g.add(h); g.userData.paw = h; return g; }
export function bottle(id) {
  const S = SEA[id], g = kit((k) => {
    if (S.type === 'shake') { k.cyl(0.062, 0.07, 0.15, S.col === '#ffffff' || id === 'sugar' ? '#eaf4ff' : S.col, [0, -0.08, 0], null, 'gloss', 0.02, 20); k.cyl(0.05, 0.062, 0.055, { salt: '#cdb6ea', sugar: '#f7a8bd', pepper: '#5a4c44', herb: '#7fc07a', cinnamon: '#c98a5a', chili: '#d8371f' }[id] || '#cdb6ea', [0, 0.07, 0], null, 'metal', 0.015, 18); for (let i = 0; i < 5; i++) k.ball(0.006, '#5a4a55', [Math.cos(i * 1.256) * 0.025, 0.126, Math.sin(i * 1.256) * 0.025], [1, 0.4, 1], null, 'satin', 6); k.box(0.075, 0.075, 0.012, 0.006, '#fffdf6', [0, 0, 0.064], null, 'satin'); k.ball(0.02, S.col === '#ffffff' ? '#b9d6ee' : S.col, [0, 0, 0.072], [1, 1, 0.4], null, 'satin', 10); }
    else if (S.type === 'pour') { k.lathe([[0, -0.12], [0.06, -0.12], [0.068, -0.1], [0.068, 0.02], [0.03, 0.09], [0.026, 0.15], [0.032, 0.155], [0.03, 0.17], [0, 0.17]], { fn: (x, y) => (y > 0.13 ? '#e8bd6a' : S.col) }, [0, 0, 0], null, 'gloss', 22); k.box(0.09, 0.08, 0.02, 0.008, '#fffdf6', [0, -0.045, 0.062], null, 'satin'); k.ball(0.02, S.col, [0, -0.045, 0.073], [1, 1, 0.4], null, 'satin', 10); }
    else { k.lathe([[0, -0.12], [0.065, -0.12], [0.075, -0.09], [0.07, 0.04], [0.035, 0.085], [0.034, 0.1], [0.012, 0.18], [0, 0.182]], { fn: (x, y) => (y > 0.092 ? '#fffaf0' : S.col) }, [0, 0, 0], null, 'gloss', 22); k.box(0.09, 0.075, 0.02, 0.008, '#fffdf6', [0, -0.03, 0.066], null, 'satin'); k.ball(0.02, S.col, [0, -0.03, 0.078], [1, 1, 0.4], null, 'satin', 10); }
  }); return g;
}
// 倒液體：杯子傾斜＋一條細細的水流
export function pourAnim(st, { color = '#fff', x = 0, z = 0, y0 = 0.05, h = 0.42, dur = 0.85, big = 1, cup = '#e8f4ff', powder = false, done }) {
  const g = new THREE.Group(); g.add(kit((k) => { k.lathe([[0, 0], [0.085, 0], [0.105, 0.18], [0.112, 0.182], [0.09, 0.006]], cup, [0, -0.09, 0], null, powder ? 'gloss' : 'glass', 24); k.cyl(0.095, 0.083, 0.12, color, [0, -0.085, 0], null, powder ? 'clay' : 'gloss', 0.01, 20); k.torus(0.045, 0.014, cup === '#e8f4ff' ? '#cfe3f6' : cup, [0.13, 0, 0], null, 'gloss', TAU, 14); })); st.g.add(g);
  const s = powder ? null : new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 1, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.15 })); if (s) { s.visible = false; st.g.add(s); } st.G.audio.play(powder ? 'shake' : 'pour');
  return st.tween(dur, (t) => { const a = smooth(0, 0.28, t) * (1 - smooth(0.82, 1, t)); g.position.set(x + 0.2 - a * 0.05, y0 + h + (1 - smooth(0, 0.2, t)) * 0.3 + smooth(0.85, 1, t) * 0.4, z + 0.02); g.rotation.z = a * 1.75; if (s) { const on = t > 0.24 && t < 0.86; s.visible = on; const top = y0 + h - 0.02, len = (top - y0) * clamp((t - 0.24) / 0.1); s.scale.set(big, Math.max(0.001, len), big); s.position.set(x + 0.02, top - len / 2, z + 0.02); if (on && Math.random() < 0.5) st.emit('dot', x + 0.02, y0 + 0.03, z + 0.02, 1, { color, v: [rnd(-0.3, 0.3), 0.5, rnd(-0.3, 0.3)], life: 0.3, size: 0.022, g: 3, jit: 0.1 }); } else if (t > 0.25 && t < 0.85) st.emit('dot', x + 0.03, y0 + h - 0.06, z, 3, () => ({ color, v: [rnd(-0.1, 0.1), -0.9, rnd(-0.1, 0.1)], life: 0.42, size: rnd(0.02, 0.05), spread: 0.04, jit: 0.1, g: 1.2 })); }, () => { st.free(g); if (s) { st.g.remove(s); s.geometry.dispose(); s.material.dispose(); } done?.(); });
}
export { TAU, clamp, damp, lerp, rnd, smooth, kit, Kit, THREE, SEA, disposeTree };
