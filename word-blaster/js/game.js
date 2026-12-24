import * as THREE from '../vendor/three.module.min.js';
import { segBox, HALF_X, HALF_Z } from './world.js?v=10';
import { Character } from './character.js?v=10';
import { Bot, wrap } from './bot.js?v=10';
import { WEAPONS, WEAPON_LIST } from './weapons.js?v=10';
import { shotLook } from './models.js?v=10';
import { Bubbles, RULES } from './bubbles.js?v=10';
import { BOSS, BossBrain, BossChar, CROSS, Hazards } from './boss.js?v=10';

const R = 0.38, H = 1.75, SPEED = 6.2, GRAV = 22, JUMP = 8.3, JUMP2 = 7.8, STEP = 0.45;
export const WIN_ROUNDS = 3, ROUND_SECONDS = 100;
const TEAM_SCALE = [1, 0.34, 0.32, 0.29, 0.26, 0.23];
const V = () => new THREE.Vector3();

export class Fighter {
  constructor(team, isPlayer) {
    this.team = team; this.isPlayer = isPlayer;
    this.pos = V(); this.vel = V(); this.want = { x: 0, z: 0, jump: false, fire: false, reload: false };
    this.slots = [WEAPONS.bubble]; this.slot = 0; this.r = R; this.h = H;
  }
  get weapon() { return this.slots[this.slot]; }
  get ammo() { return this.mags[this.slot]; }
  set ammo(n) { this.mags[this.slot] = n; }
  equip(i) {
    if (!this.slots[i]) return;
    this.slot = i; this.reloading = 0; this.cool = Math.max(this.cool, 0.25); this.char.setWeapon(this.weapon);
  }
  spawn(x, z, yaw) {
    this.pos.set(x, 0, z); this.vel.set(0, 0, 0); this.yaw = yaw; this.pitch = 0;
    this.hp = 100; this.alive = true; this.grounded = true; this.air = 0; this.jumps = 2;
    this.mags = this.slots.map((w) => w.mag); this.cool = 0; this.reloading = 0; this.slip = 0; this.slipSafe = 0; this.spotted = 0; this.power = 0; this.safe = 0; this.rest = 0;
    this.equip(0);
    Object.assign(this.want, { x: 0, z: 0, jump: false, fire: false, reload: false });
  }
  eye() { return V().set(this.pos.x, this.pos.y + (this.boss ? 3.2 : 1.45), this.pos.z); }
  chest() { return V().set(this.pos.x, this.pos.y + (this.boss ? 2.1 : 1), this.pos.z); }
}

export class Game {
  constructor(scene, camera, world, shadows, ui) {
    Object.assign(this, { scene, camera, world, shadows, ui });
    this.fighters = []; this.bots = []; this.state = 'idle';
    this.yaw = 0; this.pitch = -0.08; this.camDist = 4.4; this.target = null;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; this.shake = 0; this.openT = 0;
    this.initPools(); this.bubbles = new Bubbles(scene); this.hazards = new Hazards(scene);
  }
  get live() { return this.state === 'play' || this.state === 'practice'; }
  initPools() {
    this.shots = Array.from({ length: 220 }, () => {
      const m = new THREE.Mesh();
      m.visible = false; this.scene.add(m);
      return { m, on: false, pos: V(), vel: V(), left: 0, owner: null, w: null };
    });
    this.N = 320;
    this.pm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), this.N);
    this.pm.frustumCulled = false; this.pm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.parts = Array.from({ length: this.N }, (_, i) => { this.pm.setColorAt(i, new THREE.Color(1, 1, 1)); return { p: V(), v: V(), life: 0, s: 0, spin: 0 }; });
    this.pi = 0; this.partT = 0; this.dummy = new THREE.Object3D(); this.scene.add(this.pm);
    // 地上擴散的光圈
    const ring = new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2);
    this.rings = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.visible = false; this.scene.add(m); return { m, t: 9, size: 1 }; });
  }
  ring(p, color, size) {
    const r = this.rings.reduce((a, b) => (a.t > b.t ? a : b)); r.t = 0; r.size = size; r.m.material.color.set(color); r.m.position.set(p.x, p.y + 0.08, p.z); r.m.visible = true;
  }
  // 聲音：離玩家越遠越小聲
  sfx(name, p) { this.ui.sfx?.(name, !p ? 1 : p === this.player?.pos ? 0.8 : 0.6 / (1 + p.distanceTo(this.camera.position) * 0.13)); }
  burst(p, colors, n, power) {
    this.partT = 0.9;
    for (let k = 0; k < n; k++) {
      const i = this.pi = (this.pi + 1) % this.N, q = this.parts[i];
      q.p.copy(p); q.v.set(Math.random() - .5, Math.random() * .8, Math.random() - .5).multiplyScalar(power);
      q.life = 0.35 + Math.random() * 0.45; q.s = 0.07 + Math.random() * 0.09; q.spin = Math.random() * 9;
      this.pm.setColorAt(i, new THREE.Color(colors[k % colors.length]));
    }
    this.pm.instanceColor.needsUpdate = true;
  }

  // 玩家穿自己選的造型，隊友接著用後面的髮型，才不會撞臉
  dress(f, i) { return new Character(this.scene, f.team, this.shadows, !f.isPlayer && !!this.opt, i + (f.team ? 0 : this.wear?.look || 0), f.isPlayer ? this.wear : null); }
  // opt：size 每隊人數、diff 難度、loadout 玩家帶的武器
  start(opt) {
    for (const f of this.fighters) f.char.dispose();
    this.opt = opt; this.size = opt.size;
    this.fighters = [];
    this.need = opt.boss ? 1 : WIN_ROUNDS;
    for (let team = 0; team < 2; team++) for (let i = 0; i < (team && opt.boss ? 1 : opt.size); i++) {
      const f = new Fighter(team, !team && !i);
      if (team && opt.boss) { this.boss = f; f.boss = true; f.r = 1.35; f.h = 4.1; f.char = new BossChar(this.scene, this.shadows); f.bot = new BossBrain(f, opt.diff); this.fighters.push(f); continue; }
      f.char = this.dress(f, i);
      this.fighters.push(f);
      if (!f.isPlayer) f.bot = new Bot(f, opt.diff);
    }
    this.player = this.fighters[0];
    this.bots = this.fighters.filter((f) => f.bot).map((f) => f.bot);
    if (!opt.boss) this.boss = null;
    this.outroOn = false; this.retry = []; this.tap = null; this.score = [0, 0]; this.round = 0; this.log = []; this.right = 0; this.combo = 0;
    this.nextRound();
  }
  nextRound() {
    this.round++;
    this.player.slots = this.opt.loadout.map((id) => WEAPONS[id]);
    const n = this.size, order = [[], []];
    for (const l of order) { for (let i = 0; i < n; i++) l.push(i); l.sort(() => Math.random() - .5); }
    for (const f of this.fighters) {
      // 電腦每回合隨機換武器，讓玩家看得到各種武器的特性
      if (f.boss) { f.spawn(12, 0, Math.PI / 2); const p = f.bot.near(this.world, 11, 0); f.pos.set(p.x, 0, p.z); f.char.reset(); f.bot.reset(); continue; }
      if (f.bot) f.slots = [WEAPON_LIST[Math.floor(Math.random() * WEAPON_LIST.length)]];
      const s = f.team ? 1 : -1, z = (order[f.team].pop() - (n - 1) / 2) * 2.3 + (Math.random() - .5) * (n > 1 ? .4 : 6);
      f.spawn(s * 18, z, f.team ? Math.PI / 2 : -Math.PI / 2);
      f.char.reset(); f.bot?.reset();
    }
    this.hazards.clear(); this.reviveT = 0;
    this.clock = this.boss ? BOSS.seconds : ROUND_SECONDS; this.openT = 0; this.roundRight = 0; this.winner = null; this.cardT = 0; this.revived = false; this.wordT = RULES.first; this.bubbles.hide(); this.zoom = false; this.watch = null; this.spotT = 0;
    for (const s of this.shots) { s.on = false; s.m.visible = false; }
    this.yaw = this.player.yaw; this.pitch = -0.08; this.target = null;
    this.state = 'count'; this.timer = 2.4;
    this.ui.round(this);
  }

  // 射擊練習：打中靶子 5 次。靶子被打中就換位置
  startPractice(id) {
    for (const f of this.fighters) f.char.dispose();
    this.opt = null; this.boss = null; this.hazards.clear(); this.size = 1; this.bots = []; this.score = [0, 0]; this.round = 0; this.hits = 0;
    this.fighters = Array.from({ length: 4 }, (_, i) => { const f = new Fighter(i ? 1 : 0, !i); f.char = this.dress(f, i); return f; });
    this.player = this.fighters[0]; this.player.slots = [WEAPONS[id]];
    for (const s of this.shots) { s.on = false; s.m.visible = false; }
    this.player.spawn(-18, 0, -Math.PI / 2);
    for (const f of this.fighters.slice(1)) { f.spawn(-10, 0, Math.PI / 2); this.placeTarget(f); }
    this.yaw = -Math.PI / 2; this.pitch = -0.08; this.zoom = false; this.watch = null; this.spotT = 0; this.cardT = 0; this.openT = 0; this.winner = null; this.bubbles.hide();
    this.state = 'practice'; this.moveT = 6; this.ui.practice(this);
  }
  placeTarget(f) {
    const p = this.player, near = p.weapon.melee ? 4 : Math.min(12, p.weapon.pref), eye = p.eye();
    let best = null, bs = -Infinity;
    for (let i = 0; i < 60; i++) {
      const a = p.yaw + (Math.random() - .5) * 2, r = near * (0.6 + Math.random() * 0.8), x = p.pos.x - Math.sin(a) * r, z = p.pos.z - Math.cos(a) * r;
      if (Math.abs(x) > HALF_X - 1 || Math.abs(z) > HALF_Z - 1) continue;
      const c = this.world.cell(x, z); if (this.world.blocked[c]) continue;
      const q = this.world.center(c); if (this.fighters.some((o) => o !== f && Math.hypot(o.pos.x - q.x, o.pos.z - q.z) < 2)) continue;
      // 從眼睛和槍口兩側都要看得到靶子的上下半身，才不會躲在矮障礙物後面
      const sx = Math.cos(a) * 0.5, sz = -Math.sin(a) * 0.5;
      const clear = [[0, eye.y], [1, p.pos.y + 0.7], [-1, p.pos.y + 0.7]].every(([k, y]) => [0.4, 1.3].every((h) => this.world.clear({ x: p.pos.x + sx * k, y, z: p.pos.z + sz * k }, { x: q.x, y: h, z: q.z })));
      const s = (clear ? 5 : 0) + Math.random();
      if (s > bs) { bs = s; best = q; }
    }
    if (best) f.spawn(best.x, best.z, Math.atan2(-(p.pos.x - best.x), -(p.pos.z - best.z)));
  }

  // input 已經換算好；dt 為這個畫面的秒數
  frame(dt, input) {
    const p = this.player;
    if (p.alive) {
      const k = this.zoom ? 0.32 : 1;
      this.yaw = wrap(this.yaw - input.dx * k);
      this.pitch = Math.max(-1.0, Math.min(0.8, this.pitch - input.dy * k));
      if (input.swap && p.slots.length > 1) { p.equip(1 - p.slot); this.zoom = false; }
      if (input.slot !== undefined && input.slot !== p.slot && p.slots[input.slot]) { p.equip(input.slot); this.zoom = false; }
      if (input.zoom && p.weapon.zoom) this.zoom = !this.zoom;
    }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const play = this.live;
    p.want.x = play ? input.x * c + input.y * s : 0;
    p.want.z = play ? -input.x * s + input.y * c : 0;
    p.want.fire = play && input.fire;
    if (play && input.jump && p.slip <= 0) p.want.jump = true;
    if (play && input.reload) p.want.reload = true;

    const n = Math.max(1, Math.ceil(dt * 60 - 0.01));
    for (let i = 0; i < n; i++) this.step(dt / n, input.touch);
    this.animate(dt);
    this.updateParts(dt);
    this.updateCamera(dt);
    this.bubbles.update(this.live ? dt : 0, p, this.yaw, this.camera, this.lookDir(this.yaw, this.pitch), this.zoom);
    this.ui.hud(this);
  }

  animate(dt) {
    const shield = this.state === 'play' && this.openT <= 0;
    for (const f of this.fighters) { f.char.update(f, dt, this.floor(f), (this.winner === f.team || (f.boss && this.state === 'over')) && f.alive); f.char.setShield(shield && f.team === 1 && f.alive, dt); }
    for (const r of this.rings) if (r.m.visible) { r.t += dt * 1.8; r.m.visible = r.t < 1; r.m.scale.setScalar(0.3 + r.size * (1 - (1 - r.t) ** 3)); r.m.material.opacity = Math.max(0, 1 - r.t); }
  }
  // 比賽結束：鏡頭繞著贏的隊伍，灑彩帶
  outro(dt) {
    const won = this.score[0] > this.score[1] ? 0 : 1, team = this.fighters.filter((o) => o.team === won || o.boss);
    if (!this.outroOn) {
      this.outroOn = true; this.outroT = 0; this.winner = won;
this.hazards.clear(); const n = team.length, d = 5 + n * 0.8 + (this.boss ? 2 : 0), W = this.world; let best = null;
      // 找一塊前面沒有東西擋住鏡頭的空地
      for (let k = 0; k < 400 && !best; k++) {
        const a = Math.random() * Math.PI * 2, x = (Math.random() - .5) * 30, z = (Math.random() - .5) * 18, fx = Math.sin(a), fz = Math.cos(a), cam = { x: x + fx * d, y: 2.6, z: z + fz * d };
        const line = Array.from({ length: n }, (_, q) => { const o = (q - (n - 1) / 2) * 1.5; return { x: x + fz * o, z: z - fx * o }; });
        if (Math.abs(cam.x) < HALF_X && Math.abs(cam.z) < HALF_Z && line.every((q) => Math.abs(q.x) < HALF_X - 1 && Math.abs(q.z) < HALF_Z - 1 && !W.blocked[W.cell(q.x, q.z)] && W.hit(cam, { x: q.x, y: 0.4, z: q.z }, 0.4) > 1)) best = { a, x, z, line };
      }
      best ??= { a: 0, x: 0, z: 0, line: Array.from({ length: n }, (_, q) => ({ x: (q - (n - 1) / 2) * 1.5, z: 0 })) };
      this.spot0 = { ...best, d };
      team.forEach((o, q) => {
        const hp = o.hp; o.spawn(best.line[q].x, best.line[q].z, best.a + Math.PI); o.char.reset();
        // 考 100 分的考卷也很開心，縮小站在旁邊一起慶祝
        if (o.boss) { o.hp = hp; if (!won) o.char.root.scale.setScalar(0.5); }
      });
      for (const o of this.fighters) if (!team.includes(o)) o.char.root.visible = o.char.blob.visible = false;
      for (const s of this.shots) { s.on = false; s.m.visible = false; }
    }
    this.outroT += dt; this.animate(dt); for (const o of this.fighters) if (!team.includes(o)) o.char.root.visible = o.char.blob.visible = false;
    if (won === 0 && (this.fetti = (this.fetti || 0) - dt) < 0) { this.fetti = 0.22; this.burst(V().set(this.spot0.x + (Math.random() - .5) * 6, 2.8 + Math.random() * 1.5, this.spot0.z + (Math.random() - .5) * 6), [0xffc933, 0xef5a4c, 0x3b8fe0, 0x59b85c, 0xff7bac], 10, 4); }
    this.updateParts(dt);
const o = this.spot0, a = o.a + Math.sin(this.outroT * 0.4) * 0.12, c = this.camera; if (c.fov !== this.baseFov) { c.fov = this.baseFov; c.updateProjectionMatrix(); }
    c.position.set(o.x + Math.sin(a) * o.d, 2.6, o.z + Math.cos(a) * o.d); c.lookAt(o.x, 1.3, o.z);
  }
  advance() {
    if (Math.max(...this.score) >= this.need) { this.state = 'over'; this.ui.over(this); } else this.nextRound();
  }
  step(dt, touch) {
    this.timer -= dt; this.cardT -= dt;
    if (this.state === 'count') {
      this.ui.count(Math.ceil(this.timer / 0.8));
      if (this.timer <= 0) { this.state = 'play'; this.ui.go(); }
    } else if (this.state === 'roundEnd' && this.timer <= 0) {
      this.advance();
      return;
    }
    // 6 秒都沒打中就把靶子換到好打的位置
    if (this.state === 'practice' && (this.moveT -= dt) <= 0) { this.moveT = 6; for (const f of this.fighters.slice(1)) this.placeTarget(f); }
    if (this.state === 'fallen') { if (this.timer <= 0) { this.state = 'revive'; this.ui.revive(this); } return; }
    const play = this.live;
    if (this.state === 'play') { this.openT -= dt; this.words(dt); if ((this.clock -= dt) <= 0) { this.timeUp(); return; } }
    if (this.state === 'practiceEnd' && this.timer <= 0) { this.state = 'idle'; this.ui.practiceDone(this); return; }
    if ((this.spotT -= dt) <= 0) this.spot();
    this.findTarget();
    // 自動瞄準：射擊時鏡頭會輕輕跟住目標，觸控的輔助比較強
    if (play && this.player.alive && this.target && !this.bubbles.aim && this.player.want.fire) {
      const e = this.player.eye(), t = this.target.chest(), k = Math.min(1, dt * (touch ? 3.2 : 1));
      this.yaw = wrap(this.yaw + wrap(Math.atan2(-(t.x - e.x), -(t.z - e.z)) - this.yaw) * k);
    }
    if (this.player.alive) { this.player.yaw = this.yaw; this.player.pitch = this.pitch; }
    if (play) for (const b of this.bots) if (b.f.alive && (b.f.slip <= 0 || b.jump)) b.update(dt, this);
    for (const f of this.fighters) if (f.alive) { f.slip -= dt; f.slipSafe -= dt; f.power -= dt; f.safe -= dt; if (f.boss) continue; this.move(f, dt); this.weapon(f, dt, play); }
    this.separate();
    if (this.boss) this.hazards.update(dt);
    this.updateShots(dt);
  }

  overlaps(x, y, z, b) {
    return x + R > b.x0 && x - R < b.x1 && z + R > b.z0 && z - R < b.z1 && y + H > b.y0 && y < b.y1;
  }
  move(f, dt) {
    const w = f.want, v = f.vel, P = f.pos, B = this.world.boxes, e = 1e-4;
    const slip = f.slip > 0, a = Math.min(1, dt * (slip ? 2.2 : f.grounded ? 14 : 6)), sp = slip ? 0 : SPEED * f.weapon.move;
    if (slip) w.jump = false;
    v.x += (w.x * sp - v.x) * a; v.z += (w.z * sp - v.z) * a;
    f.air = f.grounded ? 0 : f.air + dt;
    if (!f.grounded && f.air > 0.1 && f.jumps === 2) f.jumps = 1;   // 走出邊緣後只剩一次空中跳
    if (w.jump) {
      if (f.jumps > 0) {
        const second = f.jumps === 1;
        v.y = second ? JUMP2 : JUMP; f.jumps--; f.grounded = false; f.air = 1;
        if (f.isPlayer) this.sfx(second ? 'jump2' : 'jump');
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
    if (f.grounded) { f.jumps = 2; if (!was && fall < -4) { f.char.land(); if (fall < -7) this.burst(P, [0xffffff, 0xdfeedd], 5, 2.5); } }
  }
  separate() {
    const F = this.fighters;
    for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
      const a = F[i], b = F[j]; if (!a.alive || !b.alive || Math.abs(a.pos.y - b.pos.y) > H) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz) || 0.01, o = a.r + b.r - d;
      // 用速度推開，牆壁碰撞仍由 move 處理
      if (o > 0) { const k = o * 6; a.vel.x -= dx / d * k; a.vel.z -= dz / d * k; b.vel.x += dx / d * k; b.vel.z += dz / d * k; }
    }
  }
  floor(f) {
    let y = 0;
    for (const b of this.world.boxes) if (b.y1 <= f.pos.y + 0.05 && b.y1 > y && f.pos.x > b.x0 && f.pos.x < b.x1 && f.pos.z > b.z0 && f.pos.z < b.z1) y = b.y1;
    return y;
  }

  // 小地圖：隊友看得到的對手才會顯示
  spot() {
    this.spotT = 0.2;
    for (const o of this.fighters) {
      o.spotted = Math.max(0, o.spotted - 0.2);
      if (o.team === 1 && o.alive && this.fighters.some((f) => f.team === 0 && f.alive && this.world.clear(f.eye(), o.eye()))) o.spotted = 1.2;
    }
  }
  alive(team) { return this.fighters.filter((f) => f.team === team && f.alive).length; }

  lookDir(yaw, pitch) { return V().set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)); }
  findTarget() {
    this.target = null; const p = this.player; if (!p.alive) return;
    const cam = this.camera.position, dir = this.lookDir(this.yaw, this.pitch), e = p.eye(); let best = this.zoom ? 0.05 : 0.24;   // 約 14 度
    for (const o of this.fighters) {
      if (o.team === p.team || !o.alive) continue;
      const c = o.chest(), dist = Math.max(0, c.distanceTo(e) - (o.r - R)); if (dist > p.weapon.range) continue;
      const ang = c.clone().sub(cam).angleTo(dir);
      // 很近的敵人在畫面上比較大，容許角度放寬
      const lim = best + Math.max(0, 0.5 - dist * 0.09) + (o.boss ? 0.1 : 0);
      if (ang < lim && (this.world.clear(e, c) || this.world.clear(e, o.eye()))) { best = Math.min(best, ang); this.target = o; }
    }
  }
  weapon(f, dt, play) {
    const w = f.weapon; f.cool -= dt;
    // 手機直接點泡泡：不管有沒有子彈都能作答
    if (f.isPlayer && this.tap) {
      if (!this.bubbles.on || !play) this.tap = null;
      else if (f.cool <= 0 && f.slip <= 0) { const b = this.tap; this.tap = null; f.cool = Math.max(0.2, Math.min(0.5, w.interval)); f.char.shot(); this.sfx(w.id, f.pos); this.burst(f.chest(), [w.color, 0xffffff], 4, 3); this.hitBubble(b); return; }
    }
    if (f.reloading > 0) { f.reloading -= dt; if (f.reloading <= 0) f.ammo = w.mag; f.want.reload = false; return; }
    if (!w.melee && ((f.want.reload && f.ammo < w.mag) || f.ammo <= 0)) { f.reloading = w.reload; f.want.reload = false; if (f.isPlayer) this.zoom = false; return; }
    f.want.reload = false;
    if (!play || !f.want.fire || f.cool > 0 || f.slip > 0) return;
    f.cool = w.interval; f.char.shot(); f.bot?.fired(); this.sfx(w.id, f.pos);
    const pop = f.isPlayer ? this.bubbles.ready : null;
    if (w.melee) { if (pop) this.hitBubble(pop); else this.swing(f, w); return; }
    f.ammo--;
    const from = f.eye(); from.y -= 0.2;
    const muzzle = from.clone().add(V().set(Math.cos(f.yaw) * 0.38, 0, -Math.sin(f.yaw) * 0.38)).addScaledVector(this.lookDir(f.yaw, f.pitch), 0.8);
    if (!this.world.clear(from, muzzle)) muzzle.copy(from);   // 避免槍口穿牆
    let dir;
    if (pop) { const time = pop.pos.distanceTo(muzzle) / w.speed; dir = pop.pos.clone().sub(muzzle); dir.y += w.gravity * time * time / 2; }
    else if (!f.isPlayer) dir = this.lookDir(f.yaw, f.pitch).multiplyScalar(30).add(f.eye()).sub(muzzle);
    else if (this.target) {
      const t = this.target, c = this.world.clear(muzzle, t.chest()) ? t.chest() : t.eye(), time = c.distanceTo(muzzle) / w.speed;
      if (w.splash) c.y -= 0.6;   // 派餅瞄準腳邊
      dir = c.add(V().set(t.vel.x * time, w.gravity * time * time / 2, t.vel.z * time)).sub(muzzle);
    } else {
      const d = this.lookDir(this.yaw, this.pitch), a = this.camera.position.clone().addScaledVector(d, this.camDist), b = a.clone().addScaledVector(d, 60);
      dir = a.lerp(b, Math.max(0.05, Math.min(1, this.world.hit(a, b)))).sub(muzzle);
      if (w.gravity) dir.y += w.gravity * (Math.min(18, dir.length()) / w.speed) ** 2 / 2;
    }
    dir.normalize();
    const spread = f.isPlayer && this.zoom ? 0 : w.spread, look = shotLook(w);
    const chase = w.homing && !pop ? (f.isPlayer ? this.target : f.bot.target) : null;
    for (let i = 0; i < w.pellets; i++) {
      const s = this.shots.find((q) => !q.on); if (!s) return;
      const d = dir.clone().add(V().set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(spread * 2)).normalize();
      s.on = true; s.owner = f; s.w = w; s.left = w.range; s.chase = chase; s.pop = pop; s.word = this.bubbles.word; s.pos.copy(muzzle); s.vel.copy(d).multiplyScalar(w.speed);
      s.m.geometry = look.geo; s.m.material = look.mat; s.spin = look.spin; s.m.scale.setScalar(look.scale); s.m.position.copy(muzzle); s.m.visible = true;
    }
    if (f.isPlayer) this.burst(muzzle, [w.color, 0xffffff], 3, 2.5);
  }
  swing(f, w) {
    const d = this.lookDir(f.yaw, 0);
    if (f.grounded) { f.vel.x += d.x * 7; f.vel.z += d.z * 7; }   // 往前跨一步
    for (const o of this.fighters) {
      if (!o.alive || o.team === f.team) continue;
      const dx = o.pos.x - f.pos.x, dz = o.pos.z - f.pos.z, l = Math.hypot(dx, dz) || 0.01;
      if (l > w.melee + o.r - R || Math.abs(o.pos.y - f.pos.y) > 1.8 || (l > 0.9 && (dx * d.x + dz * d.z) / l < 0.4) || !this.world.clear(f.eye(), o.eye())) continue;
      this.burst(o.chest(), [w.color, 0xffffff, 0xffc933], 12, 5);
      this.damage(o, w.damage, f, w);
    }
  }
  // 魔王的子彈
  shoot(f, w, from, dir) {
    const s = this.shots.find((q) => !q.on); if (!s) return; const look = shotLook(w);
    s.on = true; s.owner = f; s.w = w; s.left = w.range; s.chase = s.pop = null; s.pos.copy(from); s.vel.copy(dir).multiplyScalar(w.speed);
    s.m.geometry = look.geo; s.m.material = look.mat; s.spin = look.spin; s.m.scale.setScalar(look.scale); s.m.position.copy(from); s.m.rotation.set(0, f.yaw, 0); s.m.visible = true;
  }
  // 範圍攻擊：跳起來（離地 high 以上）或頭上有東西擋著就躲得掉
  blast(p, hurt, by, slip, high, roof = false) {
    for (const f of this.fighters) {
      if (f.team === by.team || !f.alive || Math.hypot(f.pos.x - p.x, f.pos.z - p.z) > p.r || f.pos.y > high) continue;
      if (roof && !this.world.clear({ x: f.pos.x, y: f.pos.y + 1.6, z: f.pos.z }, { x: f.pos.x + 0.01, y: 9, z: f.pos.z + 0.01 })) continue;
      this.damage(f, hurt / TEAM_SCALE[this.size], by, slip ? { slip } : {});
    }
  }
  updateShots(dt) {
    for (const s of this.shots) {
      if (!s.on) continue;
      s.vel.y -= s.w.gravity * dt;
      if (s.chase?.alive) {
        // 追蹤：每秒能轉的角度有限，躲到障礙物後面就能甩掉
        const want = s.chase.chest().sub(s.pos).normalize(), cur = s.vel.clone().normalize(), ang = cur.angleTo(want);
        if (ang > 1.5) s.chase = null;
        else if (ang > 0.001) s.vel.copy(cur.lerp(want, Math.min(1, s.w.homing * dt / ang)).normalize()).multiplyScalar(s.w.speed);
      }
      if (s.spin) { s.m.rotation.y += dt * 11; s.m.rotation.x += dt * 4; }
      const to = s.pos.clone().addScaledVector(s.vel, dt), r = s.w.radius;
      if (s.pop) {
        // 瞄準泡泡射出的子彈只會打中那顆泡泡，不會被場景擋住，也不會誤傷別顆
        const b = s.pop.pos, live = this.bubbles.on && this.bubbles.word === s.word;
        if (!live) s.pop = null;
        else if (segBox(s.pos, to, b.x - .8, b.y - .8, b.z - .8, b.x + .8, b.y + .8, b.z + .8) <= 1) { s.on = false; s.m.visible = false; this.hitBubble(s.pop); continue; }
        else { s.left -= s.w.speed * dt; s.pos.copy(to); s.m.position.copy(to); if (s.left <= 0) { s.on = false; s.m.visible = false; } continue; }
      }
      let t = this.world.hit(s.pos, to, 0.05), who = null;
      if (to.y < 0) t = Math.min(t, s.pos.y / (s.pos.y - to.y));
      for (const f of this.fighters) {
        if (!f.alive || f.team === s.owner.team) continue;
        const u = segBox(s.pos, to, f.pos.x - f.r - r, f.pos.y - r, f.pos.z - f.r - r, f.pos.x + f.r + r, f.pos.y + f.h + r, f.pos.z + f.r + r);
        if (u < t) { t = u; who = f; }
      }
      s.left -= s.w.speed * dt;
      if (t <= 1) {
        s.pos.lerp(to, t); s.on = false; s.m.visible = false;
        if (s.w.splash) this.explode(s, who);
        else {
          this.burst(s.pos, [s.w.color, 0xffffff], who ? 7 : 3, who ? 5 : 3);
          if (who) this.damage(who, s.w === CROSS ? BOSS.cross * BOSS[this.opt.diff].hurt / TEAM_SCALE[this.size] : s.w.damage, s.owner, s.w);
        }
      } else { s.pos.copy(to); s.m.position.copy(to); if (s.left <= 0) { s.on = false; s.m.visible = false; } }
    }
  }
  explode(s, who) {
    this.burst(s.pos, [s.w.color, 0xffffff, 0xef5a4c], 34, 10); this.ring(s.pos, 0xfff3c4, s.w.splash); this.sfx('splat', s.pos);
    const c = s.pos.clone().addScaledVector(s.vel, -0.012);
    for (const f of this.fighters) {
      if (!f.alive || f.team === s.owner.team) continue;
      const d = Math.max(0, f.chest().distanceTo(c) - (f.r - R));
      if (f === who) this.damage(f, s.w.damage, s.owner, s.w);
      else if (d < s.w.splash && this.world.clear(c, f.chest())) this.damage(f, Math.round(s.w.damage * (1 - 0.6 * d / s.w.splash)), s.owner, s.w);
    }
  }
  damage(f, amount, by, w) {
    if (this.state === 'practice' && f !== this.player) {
      if (this.hits >= 5) return;
      this.hits++; this.moveT = 6; this.ui.hit(); this.sfx('out'); this.burst(f.chest(), [0xffc933, 0xef5a4c, 0x3b8fe0, 0xffffff], 24, 8); this.placeTarget(f); this.ui.practice(this);
      if (this.hits === 5) { this.state = 'practiceEnd'; this.timer = 1.3; }
      return;
    }
    if (this.state !== 'play' || !f.alive || f.safe > 0) return;
    // 威力依人數調低，每回合才夠長，單字泡泡才有機會決定勝負
    // 對手的單字護盾完全擋住傷害，只有答對單字才會消失，所以不答單字絕對贏不了
    const shield = f.team === 1 && this.openT <= 0;
    f.rest += amount * (f.boss ? BOSS[this.opt.diff].scale : TEAM_SCALE[this.size]) * (by.power > 0 ? RULES.powerTimes : 1) * (shield ? 0 : 1);
    const n = Math.floor(f.rest + 1e-6); f.rest -= n; f.hp = Math.max(0, f.hp - n);
    f.char.hit(shield);
    if (by.isPlayer) { if (shield) { this.sfx('shield'); this.ui.blocked(); } else { this.ui.hit(); this.sfx('hit'); } }
    if (f.isPlayer) { this.sfx('hurt'); this.shake = Math.max(this.shake, 0.35); }
    if (f.isPlayer) this.ui.hurt(wrap(Math.atan2(-(by.pos.x - f.pos.x), -(by.pos.z - f.pos.z)) - this.yaw));
    // 滑倒後有 3 秒不會再滑倒，避免一直站不起來
    if (w.slip && !shield && !f.boss && f.hp > 0 && f.slipSafe <= 0) { f.slip = w.slip; f.slipSafe = w.slip + 3; this.sfx('slip', f.pos); if (f.isPlayer) this.zoom = false; }
    if (f.hp > 0) return;
    f.alive = false; f.char.eliminate();
    this.burst(f.chest(), [0xffc933, 0xef5a4c, 0x3b8fe0, 0x59b85c, 0xffffff], 40, 9); this.ring(f.pos, 0xffffff, 2.5); this.sfx('out');
    if (f.isPlayer) { this.zoom = false; this.outAt = this.clock; this.bubbles.hide(); this.wordT = 2; this.ui.askEnd(); }
    this.ui.out(f, by);
    // 玩家第一次被淘汰：先停住，答對一題就復活
    if (f.isPlayer && !this.revived && this.alive(1) && this.ui.canRevive()) { this.revived = true; this.state = 'fallen'; this.timer = 1.1; return; }
    if (f.isPlayer) { this.cardT = 3; this.ui.showCard(); this.reviveT = 8; }
    const left = [0, 1].map((t) => this.fighters.some((o) => o.team === t && o.alive));
    if (left[0] && left[1]) return;
    this.endRound(left[0] ? 0 : 1);
  }
  // ---- 單字泡泡 ----
  words(dt) {
    const p = this.player, b = this.bubbles;
    // 被淘汰但隊友還在場上：每 8 秒可以再挑戰一次復活
    if (!p.alive) { if (this.cardT <= 0 && (this.reviveT -= dt) <= 0 && this.alive(0) && this.alive(1) && this.ui.canRevive()) { this.reviveT = 8; this.state = 'revive'; this.ui.revive(this); } return; }
    if (b.on) {
      if (b.t < b.life) return;
      // 沒打中：被對手搶走，全隊扣能量
      const w = b.word; b.hide(); this.wordT = RULES.gap; this.teamPenalty(RULES.lateHurt, 0);
      for (const f of this.fighters) if (f.team === 1 && f.alive) f.hp = Math.min(100, f.hp + RULES.foeHeal);
      this.log.push({ w, ok: null }); this.combo = 0; this.again(w); this.ui.askEnd('late', w); return;
    }
    if ((this.wordT -= dt) > 0) return;
    // 這場答錯或沒打到的字，隔 2 題再出現一次
    const k = this.retry.findIndex((x) => this.log.length >= x.at), again = k >= 0 ? this.retry.splice(k, 1)[0].w : null;
    const q = this.ui.nextWord(this.log.slice(-6).map((l) => l.w.id), this.camera.aspect > 1 ? 4 : 3, again); this.wordT = RULES.gap; if (!q) return;
    b.show(q.w, q.options, RULES.seconds[this.opt.diff], this.yaw); this.ui.ask(q.w, q);
  }
  // 畫面座標（-1 到 1）點到哪一顆泡泡
  tapAt(x, y) {
    const b = this.bubbles, c = this.camera; if (!b.on || this.state !== 'play' || !this.player.alive) return false;
    let best = null, bd = 1.25;
    for (const o of b.list) {
      if (!o.sp.visible) continue;
      const v = o.pos.clone().project(c); if (v.z > 1) continue;
      const r = 1.3 / (o.pos.distanceTo(c.position) * Math.tan(c.fov * Math.PI / 360)), d = Math.hypot((x - v.x) * c.aspect, y - v.y) / r;
      if (d < bd) { bd = d; best = o; }
    }
    if (best) this.tap = best;
    return !!best;
  }
  hitBubble(x) {
    const b = this.bubbles; if (!b.on || this.state !== 'play') return;
    const w = b.word, ok = x.w === w || !!x.w.good;
    this.burst(x.pos, ok ? [0xffc933, 0x59b85c, 0xffffff] : [0xb9c7d3, 0xffffff], ok ? 40 : 14, ok ? 8 : 4);
    b.hide(); this.wordT = RULES.gap; this.answered(w, ok);
    if (ok) {
      for (const f of this.fighters) if (f.team === 0 && f.alive) {
        f.hp = Math.min(100, f.hp + (f.isPlayer ? RULES.heal : RULES.teamHeal));
        f.mags = f.slots.map((w) => w.mag); f.reloading = 0;   // 子彈立刻補滿
      }
      // 魔王關：答對還能救回一位被淘汰的隊友
      const down = this.boss && this.fighters.find((f) => f.team === 0 && !f.alive && !f.isPlayer);
      if (down) { const q = this.world.center(this.world.cell(this.player.pos.x, this.player.pos.z)); down.spawn(q.x, q.z, this.player.yaw); down.hp = 60; down.safe = 2; down.char.reset(); down.bot.reset(); }
      this.player.power = RULES.power;
    }
    this.ui.askEnd(ok ? 'right' : 'wrong', w);
    if (ok) { this.openShield(); this.tryUlt(); } else this.teamPenalty(RULES.wrongHurt, RULES.slip);
  }
  // 答對：對手護盾消失、全部滑倒
  openShield() {
    // 連續答對越多題，護盾消失越久
    this.openT = RULES.open + Math.min(RULES.comboMax, Math.max(0, this.combo - 1)) * RULES.comboOpen; this.ring(this.player.pos, 0xffc933, 9);
    for (const f of this.fighters) if (f.team === 1 && f.alive) { this.knock(f, RULES.slip); this.burst(f.chest(), [0x7fd4ff, 0xffffff], 16, 6); }
  }
  knock(f, sec) { if (f.boss && !f.bot.jump) f.bot.rest(0.7); f.slip = sec; f.slipSafe = sec + 1.5; if (f.isPlayer) this.zoom = false; this.sfx('slip', f.pos); }
  // 答錯或沒打中：我方全隊受牽連
  teamPenalty(hurt, slip) {
    for (const f of this.fighters) if (f.team === 0 && f.alive) {
      if (f.safe <= 0) f.hp = Math.max(1, f.hp - hurt);
      if (slip) this.knock(f, slip); f.char.hit(false); this.burst(f.chest(), [0xb9c7d3, 0x8a97a3], 8, 4);
    }
    this.shake = Math.max(this.shake, 0.5);
  }
  again(w) { if (!this.retry.some((x) => x.w === w)) this.retry.push({ w, at: this.log.length + 2 }); }
  answered(w, ok) { this.log.push({ w, ok }); this.combo = ok ? this.combo + 1 : 0; if (!ok) this.again(w); if (ok) { this.right++; this.roundRight++; } this.ui.answered(w, ok); }
  // 每答對 3 個：大招，全部對手滑倒、扣能量
  tryUlt() {
    if (this.right % RULES.ultAt || this.state !== 'play') return;
    this.ui.ult(); this.sfx('ult'); this.shake = 1; this.ring(this.player.pos, 0xff7bac, 16);
    for (const f of this.fighters) if (f.team === 1 && f.alive) {
      f.slip = RULES.ultSlip; f.slipSafe = RULES.ultSlip + 3; this.burst(f.chest(), [0xffc933, 0xff7bac, 0x7fe0ff], 26, 8);
      this.damage(f, f.boss ? BOSS.ult / BOSS[this.opt.diff].scale : RULES.ultDamage / TEAM_SCALE[this.size], { isPlayer: true, power: 0, pos: this.player.pos }, {});
    }
  }
  // 復活題作答後由畫面呼叫
  reviveResult(w, ok) {
    this.answered(w, ok); this.state = 'play';
    const p = this.player;
    if (ok) {
      p.spawn(-18, 0, -Math.PI / 2); p.hp = RULES.reviveHp; p.safe = RULES.reviveSafe; p.char.reset(); this.yaw = p.yaw; this.pitch = -0.08; this.wordT = 3;
      this.sfx('revive'); this.openShield(); this.tryUlt();
    } else { this.outAt = this.clock + 3; this.reviveT = 8; if (!this.alive(0)) this.endRound(1); }
  }
  // 時間到：這回合沒答對過單字就輸；否則剩下的人多的贏，人數一樣比能量總和，再一樣就平手
  timeUp() {
    const v = [0, 1].map((t) => this.fighters.reduce((n, f) => n + (f.team === t && f.alive ? 1000 + f.hp : 0), 0));
    this.endRound(this.boss || !this.roundRight ? 1 : v[0] === v[1] ? -1 : v[0] > v[1] ? 0 : 1, true);
  }
  endRound(win, time = false) {
    if (win >= 0) this.score[win]++;
    this.bubbles.hide(); this.hazards.clear(); this.ui.askEnd();
    this.winner = win; this.state = 'roundEnd'; this.timer = this.cardT > 0 ? this.cardT + 1.8 : 3; this.zoom = false;
    this.ui.roundEnd(win, this, time);
  }
  updateParts(dt) {
    if (this.partT <= -0.1) return;   // 沒有碎片時不用算
    this.partT -= dt;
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
    const me = this.player, cam = this.camera;
    // 被淘汰 2.5 秒後改看還在場上的隊友
    let p = me;
    if (!me.alive && this.outAt - this.clock > 3) {
      if (!this.watch?.alive) this.watch = this.fighters.find((f) => f.team === 0 && f.alive) || null;
      if (this.watch) { p = this.watch; this.yaw = wrap(this.yaw + wrap(p.yaw - this.yaw) * Math.min(1, dt * 4)); this.pitch += (-0.15 - this.pitch) * Math.min(1, dt * 4); }
    }
    const dir = this.lookDir(this.yaw, this.pitch);
    const head = V().set(p.pos.x, p.pos.y + 1.75, p.pos.z);
    const side = V().set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    // 先往右肩移，再往後退；碰到障礙就縮短
    const shoulder = head.clone().addScaledVector(side, 0.75);
    const t1 = this.world.hit(head, shoulder, 0.15); if (t1 <= 1) shoulder.lerpVectors(head, shoulder, Math.max(0, t1 - 0.05));
    const want = this.zoom ? 0.3 : p.alive ? 4.4 : 7, back = shoulder.clone().addScaledVector(dir, -want);
    let t = this.world.hit(shoulder, back, 0.2);
    if (back.y < 0.25 && shoulder.y > 0.25) t = Math.min(t, (shoulder.y - 0.25) / (shoulder.y - back.y));
    const d = Math.max(0.3, Math.min(1, t) * want);
    this.camDist = d < this.camDist ? d : this.camDist + (d - this.camDist) * Math.min(1, dt * 6);
    cam.position.copy(shoulder).addScaledVector(dir, -this.camDist);
    this.shake = Math.max(0, this.shake - dt * 2.5); const k = this.calm ? 0 : this.shake * this.shake * 0.03;
    cam.rotation.set(this.pitch + (Math.random() - .5) * k, this.yaw + (Math.random() - .5) * k, 0, 'YXZ');
    if (me.alive) me.char.root.visible = this.camDist > 1.3;
    const fov = this.zoom ? me.weapon.zoom : this.baseFov;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 16); cam.updateProjectionMatrix(); }
  }
}
