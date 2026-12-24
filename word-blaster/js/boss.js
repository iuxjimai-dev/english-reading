import * as THREE from '../vendor/three.module.min.js';
import { box, merged } from './models.js?v=10';
import { shieldMat } from './character.js?v=10';
import { HALF_X, HALF_Z } from './world.js?v=10';

// 魔王關：考卷大魔王。一開始 0 分，打到 100 分就獲勝。
export const BOSS = {
  seconds: 240,
  // scale：我方攻擊的威力倍率（越小越耐打）；hurt：魔王攻擊扣的能量倍率；rest：每次攻擊之間休息幾秒；warn：地上紅圈提早幾秒出現
  easy: { scale: 0.0185, hurt: 0.55, rest: 2.3, warn: 1.5 },
  normal: { scale: 0.0195, hurt: 0.72, rest: 1.7, warn: 1.25 },
  hard: { scale: 0.018, hurt: 0.92, rest: 1.2, warn: 1.05 },
  slam: 26, slamR: 3.7, cross: 13, rain: 22, rainR: 1.55, ult: 6,
};
// 魔王丟出來的紅色叉叉
export const CROSS = { id: 'bossx', name: '叉叉', color: 0xef3b3b, damage: 1, speed: 10.5, range: 34, radius: 0.34, gravity: 0, pellets: 1, spread: 0, interval: 1, mag: 1, reload: 1, move: 1, pref: 9, burst: 1 };
const rnd = (a, b) => a + Math.random() * (b - a);
const W = 2.7, H = 3.5;

export class BossChar {
  constructor(scene, shadows) {
    this.scene = scene; this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body);
    this.cv = document.createElement('canvas'); this.cv.width = 384; this.cv.height = 498;
    this.tex = new THREE.CanvasTexture(this.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    const slab = merged([[box(W, H, 0.4, 0.08), 0xfffdf3], [box(W - 0.1, H - 0.1, 0.5, 0.05), 0xf1ead2]], shadows); slab.position.y = 0.75 + H / 2; this.body.add(slab);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.12, H - 0.12), new THREE.MeshBasicMaterial({ map: this.tex })); face.position.set(0, 0.75 + H / 2, -0.262); face.rotation.y = Math.PI; this.body.add(face);
    // 考卷是雙面的，背對玩家時也看得到表情和分數
    const back = new THREE.Mesh(face.geometry, face.material); back.position.set(0, 0.75 + H / 2, 0.262); this.body.add(back);
    this.legs = [-0.6, 0.6].map((x) => { const g = new THREE.Group(); g.position.set(x, 0.85, 0); g.add(merged([[box(0.4, 0.8, 0.4, 0.08), 0x34424e, 0, -0.35, 0], [box(0.55, 0.26, 0.8, 0.1), 0xef5a4c, 0, -0.72, -0.12]], shadows)); this.body.add(g); return g; });
    // 手是兩枝紅筆
    const pen = () => merged([[new THREE.CylinderGeometry(0.17, 0.17, 1.5, 12), 0xef3b3b, 0, -0.75, 0], [new THREE.CylinderGeometry(0.17, 0.03, 0.4, 12), 0xf6d9a8, 0, -1.7, 0], [new THREE.CylinderGeometry(0.2, 0.2, 0.3, 12), 0xfffdf3, 0, -0.05, 0]], shadows);
    this.arms = [-1, 1].map((s) => { const g = new THREE.Group(); g.position.set(s * (W / 2 + 0.15), 2.9, 0); g.add(pen()); this.body.add(g); return g; });
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(2.75, 28, 20), shieldMat()); this.shield.position.y = 2.4; this.root.add(this.shield);
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, '#0009'); gr.addColorStop(1, '#0000'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.blobTex = new THREE.CanvasTexture(c); this.blob = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: this.blobTex, transparent: true, depthWrite: false }));
    scene.add(this.root, this.blob); this.reset();
  }
  reset() { this.t = 0; this.pain = 0; this.glow = 0; this.k = 0; this.up = 0; this.raise = 0; this.outT = -1; this.mood = ''; this.score = -1; this.shield.visible = false; this.root.visible = this.blob.visible = true; this.root.scale.setScalar(1); this.body.rotation.set(0, 0, 0); this.body.scale.set(1, 1, 1); }
  dispose() {
    this.scene.remove(this.root, this.blob); this.tex.dispose(); this.blobTex.dispose(); this.blob.material.dispose(); this.blob.geometry.dispose();
    this.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); this.shield.material.dispose();
  }
  setWeapon() {} shot() { this.raise = 1; } land() {} doubleJump() {}
  hit(shield) { if (shield) this.glow = 1; else this.pain = 1; }
  eliminate() { this.outT = 0; }
  setShield(on, dt) {
    this.k += ((on ? 1 : 0) - this.k) * Math.min(1, dt * 9); this.glow = Math.max(0, this.glow - dt * 5);
    this.shield.visible = this.k > 0.04; this.shield.scale.setScalar(on ? 0.6 + this.k * 0.4 : 1 + (1 - this.k) * 0.5);
    const u = this.shield.material.uniforms; u.k.value = this.k * (0.85 + Math.sin(this.t * 3) * 0.15); u.hit.value = this.glow;
  }
  // 考卷正面：分數、表情、題目上的叉叉和圈圈
  draw(score, mood) {
    if (score === this.score && mood === this.mood) return; this.score = score; this.mood = mood;
    const g = this.cv.getContext('2d'), w = 384, h = 498; g.fillStyle = '#fffdf3'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#a9cfe8'; g.lineWidth = 3; for (let y = 96; y < h; y += 36) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = '#ef9a92'; g.beginPath(); g.moveTo(44, 0); g.lineTo(44, h); g.stroke();
    g.fillStyle = '#24352e'; g.font = '800 34px "PingFang TC","Microsoft JhengHei",sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('英文考卷', 58, 50);
    g.fillStyle = '#e5332a'; g.font = '900 88px Arial,sans-serif'; g.textAlign = 'center'; g.save(); g.translate(292, 62); g.rotate(-0.12); g.fillText(score, 0, 0); g.lineWidth = 7; g.strokeStyle = '#e5332a'; g.lineCap = 'round'; for (const y of [48, 60]) { g.beginPath(); g.moveTo(-52, y); g.lineTo(52, y - 3); g.stroke(); } g.restore();
    // 眼睛和嘴巴
    const X = w / 2, Y = 232; g.fillStyle = '#24352e'; g.strokeStyle = '#24352e'; g.lineWidth = 13; g.lineCap = 'round';
    const eye = (s) => {
      const x = X + s * 74;
      if (mood === 'happy') { g.beginPath(); g.arc(x, Y + 12, 26, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); return; }
      if (mood === 'dizzy') { g.lineWidth = 8; g.beginPath(); for (let a = 0; a < 15; a += 0.3) g.lineTo(x + Math.cos(a) * a * 2, Y + Math.sin(a) * a * 2); g.stroke(); g.lineWidth = 13; return; }
      g.beginPath(); g.ellipse(x, Y, 23, mood === 'mad' ? 25 : 31, 0, 0, 7); g.fill(); g.fillStyle = mood === 'mad' ? '#ff5a48' : '#fff'; g.beginPath(); g.arc(x + 7, Y - 9, 9, 0, 7); g.fill(); g.fillStyle = '#24352e';
      g.beginPath(); g.moveTo(x - s * 36, Y - 34); g.lineTo(x + s * 32, Y - (mood === 'mad' ? 72 : 58)); g.stroke();
    };
    eye(-1); eye(1); g.beginPath();
    if (mood === 'happy') { g.arc(X, Y + 58, 46, 0.15, Math.PI - 0.15); g.stroke(); } else if (mood === 'dizzy') { for (let i = 0; i <= 20; i++) g.lineTo(X - 50 + i * 5, Y + 88 + Math.sin(i * 0.9) * 9); g.stroke(); } else {
      g.fillStyle = '#24352e'; g.roundRect ? g.roundRect(X - 62, Y + 60, 124, 46, 16) : g.rect(X - 62, Y + 60, 124, 46); g.fill(); g.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(X - 54 + i * 22, Y + 60); g.lineTo(X - 43 + i * 22, Y + 82); g.lineTo(X - 32 + i * 22, Y + 60); g.fill(); }
    }
    // 分數越高，叉叉越多變成圈圈
    g.lineWidth = 9; g.strokeStyle = '#e5332a';
    for (let i = 0; i < 8; i++) { const x = 84 + (i % 4) * 78, y = 392 + (i >> 2) * 62; g.beginPath(); if (score >= (i + 1) * 12.5) g.arc(x, y, 20, 0, 7); else { g.moveTo(x - 16, y - 16); g.lineTo(x + 16, y + 16); g.moveTo(x + 16, y - 16); g.lineTo(x - 16, y + 16); } g.stroke(); }
    this.tex.needsUpdate = true;
  }
  update(f, dt, floorY, cheer = false) {
    this.t += dt; const b = this.body, dizzy = f.slip > 0; this.pain = Math.max(0, this.pain - dt * 6); this.raise = Math.max(0, this.raise - dt * 1.6);
    this.draw(Math.round(100 - f.hp), this.outT >= 0 || (cheer && f.hp <= 0) ? 'happy' : dizzy ? 'dizzy' : f.hp < 40 ? 'mad' : 'angry');
    this.root.position.copy(f.pos); this.root.rotation.y = f.yaw; this.blob.position.set(f.pos.x, floorY + 0.04, f.pos.z); this.blob.scale.setScalar(Math.max(0.35, 1 - f.pos.y * 0.09));
    const s = Math.sin(this.t * 3), air = f.pos.y > 0.05;
    b.rotation.set(0, 0, dizzy ? Math.sin(this.t * 6) * 0.16 : s * 0.035); b.position.y = air ? 0 : Math.abs(s) * 0.1;
    b.scale.set(1 + this.pain * 0.05, 1 - this.pain * 0.06, 1); if (this.pain > 0) b.rotation.x = Math.sin(this.pain * Math.PI) * 0.1;
    this.legs[0].rotation.x = air ? 0.7 : s * 0.12; this.legs[1].rotation.x = air ? -0.4 : -s * 0.12;
    const up = Math.max(this.raise, this.up); this.arms[0].rotation.set(dizzy ? 0.3 : up * 2.7 + s * 0.1, 0, -0.35 - (dizzy ? 0.5 + s * 0.2 : 0)); this.arms[1].rotation.set(dizzy ? 0.3 : up * 2.7 - s * 0.1, 0, 0.35 + (dizzy ? 0.5 + s * 0.2 : 0));
    if (this.outT >= 0) { this.outT += dt; b.rotation.y = this.outT * 5 * Math.max(0, 1 - this.outT / 2.4); b.position.y = Math.abs(Math.sin(this.outT * 5)) * 0.9 * Math.max(0, 1 - this.outT / 2.4); }
    else if (cheer) { b.position.y = Math.abs(Math.sin(this.t * 5)) * 0.6; this.arms[0].rotation.x = this.arms[1].rotation.x = 2.9; b.rotation.y = 0; } else b.rotation.y = 0;
  }
}

// 地上的紅圈警告和掉下來的橡皮擦
export class Hazards {
  constructor(scene) {
    const disc = new THREE.CircleGeometry(1, 36).rotateX(-Math.PI / 2), edge = new THREE.RingGeometry(0.93, 1, 40).rotateX(-Math.PI / 2);
    this.list = Array.from({ length: 14 }, () => {
      const g = new THREE.Group(), a = new THREE.Mesh(edge, new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.95, depthWrite: false })), d = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ color: 0xff3b2f, transparent: true, opacity: 0.32, depthWrite: false }));
      const drop = merged([[box(1.5, 0.75, 0.9, 0.14), 0xfffdf6], [box(0.95, 0.78, 0.94, 0.05), 0x3b8fe0, -0.28, 0, 0]]);
      g.add(a, d); g.visible = drop.visible = false; scene.add(g, drop); return { on: false, g, d, drop, x: 0, z: 0, r: 1, t: 0, warn: 1, rest: 0 };
    });
  }
  add(x, z, r, warn, drop, done) { const h = this.list.find((q) => !q.on); if (!h) return; Object.assign(h, { on: true, x, z, r, t: 0, warn, falls: drop, done, rest: 0, dodge: new Map() }); h.g.position.set(x, 0.05, z); h.g.scale.set(r, 1, r); h.g.visible = true; h.drop.rotation.set(rnd(-0.4, 0.4), rnd(0, 6), rnd(-0.4, 0.4)); }
  clear() { for (const h of this.list) { h.on = false; h.g.visible = h.drop.visible = false; } }
  update(dt) {
    for (const h of this.list) {
      if (!h.on) continue; h.t += dt; const k = Math.min(1, h.t / h.warn); h.d.scale.setScalar(Math.max(0.01, k));
      if (h.falls) { h.drop.visible = k > 0.55; h.drop.position.set(h.x, 0.4 + 13 * (1 - Math.max(0, (k - 0.55) / 0.45) ** 2), h.z); }
      if (h.t >= h.warn && !h.rest) { h.rest = 0.01; h.g.visible = false; h.done?.(h); }
      if (h.rest) { h.rest += dt; if (h.rest > (h.falls ? 0.7 : 0.05)) { h.on = false; h.drop.visible = false; } }
    }
  }
}

export class BossBrain {
  constructor(f, diff) { this.f = f; this.d = BOSS[diff]; this.spots = null; this.reset(); }
  reset() { this.mode = 'rest'; this.t = this.d.rest + 2; this.last = ''; this.jump = null; this.phase = 0; this.shots = 0; }
  fired() {}
  // 站得下魔王的空地
  open(w) {
    return this.spots ??= Array.from({ length: 41 * 27 }, (_, i) => ({ x: (i % 41) - 20, z: ((i / 41) | 0) - 13 })).filter((p) => Math.abs(p.x) < HALF_X - 2.4 && Math.abs(p.z) < HALF_Z - 2.4 && !w.boxes.some((b) => p.x + 1.75 > b.x0 && p.x - 1.75 < b.x1 && p.z + 1.75 > b.z0 && p.z - 1.75 < b.z1));
  }
  near(w, x, z) { return this.open(w).reduce((a, b) => ((b.x - x) ** 2 + (b.z - z) ** 2 < (a.x - x) ** 2 + (a.z - z) ** 2 ? b : a)); }
  update(dt, g) {
    const f = this.f, D = this.d, foes = g.fighters.filter((o) => o.team === 0 && o.alive); if (!foes.length) return;
    this.t -= dt;
    // 分數到 35、65 分時進入下一階段：動作變快、招式變多
    const ph = f.hp < 35 ? 2 : f.hp < 65 ? 1 : 0; if (ph > this.phase) { this.phase = ph; g.ui.bossPhase?.(ph); g.sfx('roar'); }
    if (this.jump) {
      const j = this.jump, k = Math.min(1, (j.t += dt) / j.time); f.pos.x = j.x0 + (j.x - j.x0) * k; f.pos.z = j.z0 + (j.z - j.z0) * k; f.pos.y = Math.sin(k * Math.PI) * 5.5;
      if (k >= 1) { f.pos.y = 0; this.jump = null; this.rest(0.9); }
      return;
    }
    const face = (o, sp) => { const a = Math.atan2(-(o.pos.x - f.pos.x), -(o.pos.z - f.pos.z)), d = Math.atan2(Math.sin(a - f.yaw), Math.cos(a - f.yaw)); f.yaw += Math.max(-sp * dt, Math.min(sp * dt, d)); };
    if (!this.aim?.alive) this.aim = foes[0];
    face(this.aim, 3.4);
    if (this.mode === 'throw') {
      f.char.up = 0.7;
      if (this.t <= 0 && this.shots > 0) { this.shots--; this.t = 0.42; this.fan(g, this.aim, this.phase ? 5 : 3, 0.2); f.char.up = 0; f.char.shot(); if (!this.shots) this.rest(1); }
      return;
    }
    if (this.mode === 'spin') { f.yaw += dt * 9; f.char.up = 0.55; if (this.t <= 0) { this.fan(g, null, 14, Math.PI / 7); this.rest(1.2); } return; }
    f.char.up = 0; if (this.t > 0) return;
    // 選招：比較常找玩家，但不會每次都找
    const me = g.player.alive && Math.random() < 0.4 ? g.player : foes[Math.floor(Math.random() * foes.length)]; this.aim = me;
    const list = ['throw', 'throw', 'slam', 'slam', 'rain', ...(this.phase ? ['rain', 'spin'] : [])].filter((m) => m !== this.last), m = this.last = list[Math.floor(Math.random() * list.length)];
    const speed = 1 - this.phase * 0.1; if (m === 'slam' || m === 'rain') g.ui.bossWarn?.(m);
    if (m === 'throw') { this.mode = m; this.t = 0.75 * speed; this.shots = 1 + this.phase; }
    else if (m === 'spin') { this.mode = m; this.t = 0.95; g.sfx('roar'); }
    else if (m === 'slam') {
      const p = this.near(g.world, me.pos.x, me.pos.z), warn = D.warn * speed; this.jump = { x0: f.pos.x, z0: f.pos.z, x: p.x, z: p.z, t: 0, time: warn };
      g.sfx('jump2', f.pos); g.hazards.add(p.x, p.z, BOSS.slamR, warn, false, (h) => { g.ring({ x: h.x, y: 0, z: h.z }, 0xff8a3d, BOSS.slamR + 1.5); g.burst({ x: h.x, y: 0.2, z: h.z }, [0xffffff, 0xffc933, 0xef5a4c], 34, 9); g.shake = 1; g.sfx('slam'); g.blast(h, BOSS.slam * D.hurt, f, 0.9, 0.55); });
    } else {
      const n = 5 + this.phase * 3; g.sfx('roar'); f.char.shot();
      for (let i = 0; i < n; i++) { const o = i < foes.length ? foes[i].pos : { x: rnd(-19, 19), z: rnd(-12, 12) }; g.hazards.add(o.x + rnd(-0.7, 0.7), o.z + rnd(-0.7, 0.7), BOSS.rainR, D.warn * speed + 0.35 + i * 0.07, true, (h) => { g.burst({ x: h.x, y: 0.3, z: h.z }, [0xffffff, 0x3b8fe0], 10, 5); g.sfx('splat', { x: h.x, y: 0, z: h.z, distanceTo: (c) => Math.hypot(c.x - h.x, c.z - h.z) }); g.blast(h, BOSS.rain * D.hurt, f, 0, 9, true); }); }
      this.rest(1.3);
    }
  }
  rest(k) { this.mode = 'rest'; this.f.char.up = 0; this.t = this.d.rest * k * (1 - this.phase * 0.16); }
  // 丟叉叉：對著目標扇形丟，或向四面八方丟
  fan(g, o, n, gap) {
    const f = this.f, from = new THREE.Vector3(f.pos.x, 1.5, f.pos.z), a0 = o ? Math.atan2(-(o.pos.x - f.pos.x), -(o.pos.z - f.pos.z)) : f.yaw, dist = o ? Math.max(3, Math.hypot(o.pos.x - f.pos.x, o.pos.z - f.pos.z)) : 12, dy = o ? (o.pos.y + 1 - 1.5) / dist : -0.03;
    for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * gap, d = new THREE.Vector3(-Math.sin(a), dy, -Math.cos(a)); g.shoot(f, CROSS, from.clone().addScaledVector(d, 1.5), d.normalize()); }
    g.sfx('sword', f.pos);
  }
}
