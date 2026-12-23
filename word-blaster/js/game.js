import * as THREE from '../vendor/three.module.min.js';
import { segBox, HALF_X, HALF_Z } from './world.js';
import { Character } from './character.js';
import { Bot, wrap } from './bot.js';
import { WEAPONS } from './weapons.js';

const R = 0.38, H = 1.75, SPEED = 6.2, GRAV = 22, JUMP = 8.3, JUMP2 = 7.8, STEP = 0.45;
export const WIN_ROUNDS = 3;
const V = () => new THREE.Vector3();

export class Fighter {
  constructor(team, isPlayer) {
    this.team = team; this.isPlayer = isPlayer;
    this.pos = V(); this.vel = V(); this.want = { x: 0, z: 0, jump: false, fire: false, reload: false };
    this.weapon = WEAPONS.bubble;
  }
  spawn(x, z, yaw) {
    this.pos.set(x, 0, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0;
    this.hp = 100; this.alive = true; this.grounded = true; this.air = 0; this.jumps = 2;
    this.ammo = this.weapon.mag; this.cool = 0; this.reloading = 0;
    Object.assign(this.want, { x: 0, z: 0, jump: false, fire: false, reload: false });
  }
  eye() { return V().set(this.pos.x, this.pos.y + 1.45, this.pos.z); }
  chest() { return V().set(this.pos.x, this.pos.y + 1.0, this.pos.z); }
}

export class Game {
  constructor(scene, camera, world, shadows, ui) {
    Object.assign(this, { scene, camera, world, shadows, ui });
    this.fighters = []; this.bots = []; this.state = 'idle';
    this.yaw = 0; this.pitch = -0.08; this.camDist = 4.4; this.target = null;
    this.initPools();
  }
  initPools() {
    const geo = new THREE.SphereGeometry(1, 14, 10);
    this.shots = Array.from({ length: 80 }, () => {
      const m = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ transparent: true, opacity: 0.85, shininess: 140 }));
      m.visible = false; this.scene.add(m);
      return { m, on: false, pos: V(), vel: V(), left: 0, owner: null, w: null };
    });
    this.N = 180;
    this.pm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), this.N);
    this.pm.frustumCulled = false; this.pm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.parts = Array.from({ length: this.N }, (_, i) => { this.pm.setColorAt(i, new THREE.Color(1, 1, 1)); return { p: V(), v: V(), life: 0, s: 0, spin: 0 }; });
    this.pi = 0; this.dummy = new THREE.Object3D(); this.scene.add(this.pm);
  }
  burst(p, colors, n, power) {
    for (let k = 0; k < n; k++) {
      const i = this.pi = (this.pi + 1) % this.N, q = this.parts[i];
      q.p.copy(p); q.v.set(Math.random() - .5, Math.random() * .8, Math.random() - .5).multiplyScalar(power);
      q.life = 0.35 + Math.random() * 0.45; q.s = 0.07 + Math.random() * 0.09; q.spin = Math.random() * 9;
      this.pm.setColorAt(i, new THREE.Color(colors[k % colors.length]));
    }
    this.pm.instanceColor.needsUpdate = true;
  }

  start(diff) {
    for (const f of this.fighters) this.scene.remove(f.char.root, f.char.blob);
    this.player = new Fighter(0, true);
    const foe = new Fighter(1, false);
    this.fighters = [this.player, foe];
    for (const f of this.fighters) f.char = new Character(this.scene, f.team, this.shadows, !f.isPlayer);
    foe.bot = new Bot(foe, diff);
    this.bots = [foe.bot];
    this.score = [0, 0]; this.round = 0;
    this.nextRound();
  }
  nextRound() {
    this.round++;
    for (const f of this.fighters) {
      const s = f.team ? 1 : -1;
      f.spawn(s * 18, (Math.random() - .5) * 6, f.team ? Math.PI / 2 : -Math.PI / 2);
      f.char.reset(); f.bot?.reset();
    }
    for (const s of this.shots) { s.on = false; s.m.visible = false; }
    this.yaw = this.player.yaw; this.pitch = -0.08; this.target = null;
    this.state = 'count'; this.timer = 2.4;
    this.ui.round(this);
  }

  // input 已經換算好；dt 為這個畫面的秒數
  frame(dt, input) {
    const p = this.player;
    if (p.alive) {
      this.yaw = wrap(this.yaw - input.dx);
      this.pitch = Math.max(-1.0, Math.min(0.8, this.pitch - input.dy));
    }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const play = this.state === 'play';
    p.want.x = play ? input.x * c + input.y * s : 0;
    p.want.z = play ? -input.x * s + input.y * c : 0;
    p.want.fire = play && input.fire;
    if (play && input.jump) p.want.jump = true;
    if (play && input.reload) p.want.reload = true;

    const n = Math.max(1, Math.ceil(dt * 60 - 0.01));
    for (let i = 0; i < n; i++) this.step(dt / n, input.touch);
    for (const f of this.fighters) f.char.update(f, dt, this.floor(f));
    this.updateParts(dt);
    this.updateCamera(dt);
    this.ui.hud(this);
  }

  step(dt, touch) {
    this.timer -= dt;
    if (this.state === 'count') {
      this.ui.count(Math.ceil(this.timer / 0.8));
      if (this.timer <= 0) { this.state = 'play'; this.ui.go(); }
    } else if (this.state === 'roundEnd' && this.timer <= 0) {
      if (Math.max(...this.score) >= WIN_ROUNDS) { this.state = 'over'; this.ui.over(this); } else this.nextRound();
      return;
    }
    const play = this.state === 'play';
    this.findTarget();
    // 自動瞄準：射擊時鏡頭會輕輕跟住目標，觸控的輔助比較強
    if (play && this.player.alive && this.target && this.player.want.fire) {
      const e = this.player.eye(), t = this.target.chest(), k = Math.min(1, dt * (touch ? 3.2 : 1));
      this.yaw = wrap(this.yaw + wrap(Math.atan2(-(t.x - e.x), -(t.z - e.z)) - this.yaw) * k);
    }
    if (this.player.alive) { this.player.yaw = this.yaw; this.player.pitch = this.pitch; }
    if (play) for (const b of this.bots) if (b.f.alive) b.update(dt, this);
    for (const f of this.fighters) if (f.alive) { this.move(f, dt); this.weapon(f, dt, play); }
    this.separate();
    this.updateShots(dt);
  }

  overlaps(x, y, z, b) {
    return x + R > b.x0 && x - R < b.x1 && z + R > b.z0 && z - R < b.z1 && y + H > b.y0 && y < b.y1;
  }
  move(f, dt) {
    const w = f.want, v = f.vel, P = f.pos, B = this.world.boxes, e = 1e-4;
    const a = Math.min(1, dt * (f.grounded ? 14 : 6));
    v.x += (w.x * SPEED - v.x) * a; v.z += (w.z * SPEED - v.z) * a;
    f.air = f.grounded ? 0 : f.air + dt;
    if (!f.grounded && f.air > 0.1 && f.jumps === 2) f.jumps = 1;   // 走出邊緣後只剩一次空中跳
    if (w.jump) {
      if (f.jumps > 0) {
        const second = f.jumps === 1;
        v.y = second ? JUMP2 : JUMP; f.jumps--; f.grounded = false; f.air = 1;
        if (second) { f.char.doubleJump(); this.burst(P, [0xffffff, 0xbff2ff], 8, 3); }
      }
      w.jump = false;
    }
    v.y = Math.max(-25, v.y - GRAV * dt);
    for (const ax of ['x', 'z']) {
      P[ax] += v[ax] * dt;
      for (const b of B) {
        if (!this.overlaps(P.x, P.y + e, P.z, b)) continue;
        const up = b.y1 - P.y;
        if (f.grounded && up <= STEP && !B.some((o) => o !== b && this.overlaps(P.x, b.y1 + e, P.z, o))) { P.y = b.y1; continue; }
        const lo = b[ax + '0'], hi = b[ax + '1'];
        P[ax] = P[ax] < (lo + hi) / 2 ? lo - R - e : hi + R + e;
        v[ax] = 0;
      }
    }
    P.x = Math.max(-HALF_X + R, Math.min(HALF_X - R, P.x));
    P.z = Math.max(-HALF_Z + R, Math.min(HALF_Z - R, P.z));
    const was = f.grounded, fall = v.y, y0 = P.y;
    P.y += v.y * dt; f.grounded = false;
    for (const b of B) {
      if (!this.overlaps(P.x, P.y, P.z, b)) continue;
      if (v.y <= 0 && y0 >= b.y1 - 0.02) { P.y = b.y1; v.y = 0; f.grounded = true; }
      else if (v.y > 0) { P.y = b.y0 - H - e; v.y = 0; }
    }
    if (P.y <= 0) { P.y = 0; v.y = 0; f.grounded = true; }
    if (f.grounded) { f.jumps = 2; if (!was && fall < -4) f.char.land(); }
  }
  separate() {
    const F = this.fighters;
    for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
      const a = F[i], b = F[j]; if (!a.alive || !b.alive || Math.abs(a.pos.y - b.pos.y) > H) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 0.01, o = R * 2 - d;
      // 用速度推開，牆壁碰撞仍由 move 處理
      if (o > 0) { const k = o * 6; a.vel.x -= dx / d * k; a.vel.z -= dz / d * k; b.vel.x += dx / d * k; b.vel.z += dz / d * k; }
    }
  }
  floor(f) {
    let y = 0;
    for (const b of this.world.boxes) if (b.y1 <= f.pos.y + 0.05 && b.y1 > y && f.pos.x > b.x0 && f.pos.x < b.x1 && f.pos.z > b.z0 && f.pos.z < b.z1) y = b.y1;
    return y;
  }

  lookDir(yaw, pitch) { return V().set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); }
  findTarget() {
    this.target = null; const p = this.player; if (!p.alive) return;
    const cam = this.camera.position, dir = this.lookDir(this.yaw, this.pitch), e = p.eye(); let best = 0.24;   // 約 14 度
    for (const o of this.fighters) {
      if (o.team === p.team || !o.alive) continue;
      const c = o.chest(), dist = c.distanceTo(e); if (dist > p.weapon.range) continue;
      const ang = c.clone().sub(cam).angleTo(dir);
      // 很近的敵人在畫面上比較大，容許角度放寬
      const lim = best + Math.max(0, 0.5 - dist * 0.09);
      if (ang < lim && (this.world.clear(e, c) || this.world.clear(e, o.eye()))) { best = Math.min(best, ang); this.target = o; }
    }
  }
  weapon(f, dt, play) {
    const w = f.weapon; f.cool -= dt;
    if (f.reloading > 0) { f.reloading -= dt; if (f.reloading <= 0) f.ammo = w.mag; f.want.reload = false; return; }
    if ((f.want.reload && f.ammo < w.mag) || f.ammo <= 0) { f.reloading = w.reload; f.want.reload = false; return; }
    f.want.reload = false;
    if (!play || !f.want.fire || f.cool > 0) return;
    f.cool = w.interval; f.ammo--;
    const from = f.eye(); from.y -= 0.2;
    const muzzle = from.clone().add(V().set(Math.cos(f.yaw) * 0.38, 0, -Math.sin(f.yaw) * 0.38)).addScaledVector(this.lookDir(f.yaw, f.pitch), 0.8);
    if (!this.world.clear(from, muzzle)) muzzle.copy(from);   // 避免槍口穿牆
    let dir;
    if (!f.isPlayer) dir = this.lookDir(f.yaw, f.pitch).multiplyScalar(30).add(f.eye()).sub(muzzle);
    else if (this.target) {
      const t = this.target, c = this.world.clear(muzzle, t.chest()) ? t.chest() : t.eye(), time = c.distanceTo(muzzle) / w.speed;
      dir = c.add(V().set(t.vel.x * time, 0, t.vel.z * time)).sub(muzzle);
    } else {
      const d = this.lookDir(this.yaw, this.pitch), a = this.camera.position.clone().addScaledVector(d, this.camDist), b = a.clone().addScaledVector(d, 60);
      dir = a.lerp(b, Math.max(0.05, Math.min(1, this.world.hit(a, b)))).sub(muzzle);
    }
    dir.normalize().add(V().set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(w.spread * 2)).normalize();
    const s = this.shots.find((q) => !q.on); if (!s) return;
    s.on = true; s.owner = f; s.w = w; s.left = w.range; s.pos.copy(muzzle); s.vel.copy(dir).multiplyScalar(w.speed);
    s.m.material.color.set(w.color); s.m.position.copy(muzzle); s.m.scale.setScalar(w.radius); s.m.visible = true;
    f.char.shot(); f.bot?.fired();
  }
  updateShots(dt) {
    for (const s of this.shots) {
      if (!s.on) continue;
      const to = s.pos.clone().addScaledVector(s.vel, dt), r = s.w.radius;
      let t = this.world.hit(s.pos, to, 0.05), who = null;
      if (to.y < 0) t = Math.min(t, s.pos.y / (s.pos.y - to.y));
      for (const f of this.fighters) {
        if (!f.alive || f.team === s.owner.team) continue;
        const u = segBox(s.pos, to, f.pos.x - R - r, f.pos.y - r, f.pos.z - R - r, f.pos.x + R + r, f.pos.y + H + r, f.pos.z + R + r);
        if (u < t) { t = u; who = f; }
      }
      s.left -= s.w.speed * dt;
      if (t <= 1) {
        s.pos.lerp(to, t); s.on = false; s.m.visible = false;
        this.burst(s.pos, [s.w.color, 0xffffff], who ? 9 : 5, who ? 5 : 3);
        if (who) this.damage(who, s);
      } else { s.pos.copy(to); s.m.position.copy(to); if (s.left <= 0) { s.on = false; s.m.visible = false; } }
    }
  }
  damage(f, s) {
    if (this.state !== 'play') return;
    f.hp = Math.max(0, f.hp - s.w.damage);
    if (s.owner.isPlayer) this.ui.hit();
    if (f.isPlayer) this.ui.hurt(wrap(Math.atan2(-(s.owner.pos.x - f.pos.x), -(s.owner.pos.z - f.pos.z)) - this.yaw));
    if (f.hp > 0) return;
    f.alive = false; f.char.eliminate();
    this.burst(f.chest(), [0xffc933, 0xef5a4c, 0x3b8fe0, 0x59b85c, 0xffffff], 40, 9);
    const left = [0, 1].map((t) => this.fighters.some((o) => o.team === t && o.alive));
    if (left[0] && left[1]) return;
    const win = left[0] ? 0 : 1;
    this.score[win]++; this.state = 'roundEnd'; this.timer = 3;
    this.ui.roundEnd(win === 0, this);
  }
  updateParts(dt) {
    const d = this.dummy;
    this.parts.forEach((q, i) => {
      q.life -= dt;
      if (q.life > 0) { q.v.y -= 12 * dt; q.p.addScaledVector(q.v, dt); if (q.p.y < 0.05) { q.p.y = 0.05; q.v.y *= -0.4; } }
      d.position.copy(q.p); d.rotation.set(q.spin + q.life * 8, q.life * 6, 0); d.scale.setScalar(q.life > 0 ? q.s * Math.min(1, q.life * 5) : 0);
      d.updateMatrix(); this.pm.setMatrixAt(i, d.matrix);
    });
    this.pm.instanceMatrix.needsUpdate = true;
  }
  updateCamera(dt) {
    const p = this.player, dir = this.lookDir(this.yaw, this.pitch), cam = this.camera;
    const head = V().set(p.pos.x, p.pos.y + 1.75, p.pos.z);
    const side = V().set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    // 先往右肩移，再往後退；碰到障礙就縮短
    const shoulder = head.clone().addScaledVector(side, 0.75);
    const t1 = this.world.hit(head, shoulder, 0.15); if (t1 <= 1) shoulder.lerpVectors(head, shoulder, Math.max(0, t1 - 0.05));
    const want = p.alive ? 4.4 : 7, back = shoulder.clone().addScaledVector(dir, -want);
    let t = this.world.hit(shoulder, back, 0.2);
    if (back.y < 0.25 && shoulder.y > 0.25) t = Math.min(t, (shoulder.y - 0.25) / (shoulder.y - back.y));
    const d = Math.max(0.3, Math.min(1, t) * want);
    this.camDist = d < this.camDist ? d : this.camDist + (d - this.camDist) * Math.min(1, dt * 6);
    cam.position.copy(shoulder).addScaledVector(dir, -this.camDist);
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ');
    if (p.alive) p.char.root.visible = this.camDist > 1.3;
  }
}
