// 會走路的倉鼠：主廚和客人共用
import * as THREE from 'three';
import { Hamster } from '../world/hamster.js';
import { damp, clamp } from '../core/util.js';
const angD = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
export class Actor {
  constructor(G, def) { this.G = G; this.h = new Hamster(def); this.g = this.h.g; this.def = def; this.path = null; this.yaw = 0; this.ty = 0; this.v = 1.9; this.carry = null; this.stepA = 0; G.stage.scene.add(this.g); }
  get x() { return this.g.position.x; } get z() { return this.g.position.z; }
  place(x, z, yaw = this.yaw) { this.g.position.set(x, 0, z); this.yaw = this.ty = yaw; this.g.rotation.y = yaw; this.path = null; return this; }
  // 走過去；到了就叫 done（走不到就直接瞬移過去，不會卡住）
  go(x, z, { done, v, face } = {}) { const p = this.G.nav.path(this.x, this.z, x, z); this.done = done; this.face1 = face; if (v) this.v = v; if (!p) { this.place(x, z); this.arrive(); return false; } this.path = p; return true; }
  // 不看障礙，直線走（坐下、進門用）
  slide(x, z, { done, v, face } = {}) { this.path = [[x, z]]; this.done = done; this.face1 = face; if (v) this.v = v; }
  arrive() { this.path = null; if (this.face1 != null) this.ty = this.face1; const d = this.done; this.done = null; d?.(); }
  stop() { this.path = null; this.done = null; }
  // 搖桿移動
  drive(dx, dz, dt, sp = 3) { const l = Math.hypot(dx, dz); if (l < 0.08) { this.dr = false; return; } this.dr = true; this.stop(); const s = Math.min(1, l) * sp * dt, ux = dx / l, uz = dz / l, x = this.x, z = this.z, N = this.G.nav; if (N.free(x + ux * s, z + uz * s) || !N.free(x, z)) this.g.position.set(clamp(x + ux * s, -9.6, 10.1), 0, clamp(z + uz * s, -3.6, 3.8)); else if (N.free(x + Math.sign(ux) * s, z) && Math.abs(ux) > 0.2) this.g.position.x += Math.sign(ux) * s * Math.abs(ux); else if (N.free(x, z + Math.sign(uz) * s) && Math.abs(uz) > 0.2) this.g.position.z += Math.sign(uz) * s * Math.abs(uz); this.ty = Math.atan2(ux, uz); this.h.speed = 0.6 + Math.min(1, l) * 0.6; }
  hold(m) { if (this.carry) this.g.remove(this.carry); this.carry = m; if (m) { m.scale.setScalar(0.62); m.position.set(0, 0.42, 0.52); this.g.add(m); } }
  update(dt) {
    let mv = this.dr; if (this.path) { const [x, z] = this.path[0], dx = x - this.x, dz = z - this.z, d = Math.hypot(dx, dz), s = this.v * dt; if (d <= s) { this.g.position.x = x; this.g.position.z = z; this.path.shift(); if (!this.path.length) this.arrive(); } else { this.g.position.x += (dx / d) * s; this.g.position.z += (dz / d) * s; this.ty = Math.atan2(dx, dz); } mv = true; this.h.speed = clamp(this.v / 2.4, 0.7, 1.5); }
    this.yaw += angD(this.yaw, this.ty) * (1 - Math.exp(-11 * dt)); this.g.rotation.y = this.yaw; this.mv = mv;
    if (this.carry) { this.h.set('carry'); this.h.moving = mv; this.carry.position.y = 0.44 + (mv ? Math.abs(Math.sin(this.h.t * 9)) * 0.03 : 0); } else if (mv) this.h.set('walk'); else if (this.h.state === 'walk' || this.h.state === 'carry') this.h.set(this.rest || 'idle');
    if (mv) { this.stepA += dt * this.v; if (this.stepA > 0.62) { this.stepA = 0; if (this.steps) this.G.audio.play('step'); } } this.h.update(dt);
  }
  headPos(o = new THREE.Vector3()) { return o.set(this.x, this.g.position.y + 1.2 * this.h.scale, this.z); }
  dispose() { this.stop(); this.hold(null); this.h.dispose(); }
}
export { angD };
