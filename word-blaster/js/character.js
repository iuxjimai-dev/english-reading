import * as THREE from '../vendor/three.module.min.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { toon } from './world.js';

// 大頭方塊學生。模型面向 -Z。
const LOOKS = [
  { shirt: 0x3b8fe0, pants: 0x2b4470, hair: 0x4a2f22, skin: 0xffd3ad, bag: 0xffc933 },
  { shirt: 0xef5a4c, pants: 0x4b3b52, hair: 0x23242e, skin: 0xf3bd92, bag: 0x59b85c },
];
const TEAM_COLOR = ['#3b8fe0', '#ef5a4c'];
let shadowTex;

function faceTexture(skin) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#' + new THREE.Color(skin).getHexString(); g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#2a2320';
  for (const x of [40, 88]) { g.beginPath(); g.ellipse(x, 66, 9, 13, 0, 0, 7); g.fill(); }
  g.fillStyle = '#fff';
  for (const x of [43, 91]) { g.beginPath(); g.arc(x, 61, 4, 0, 7); g.fill(); }
  g.fillStyle = '#ff9d8c99';
  for (const x of [22, 106]) { g.beginPath(); g.ellipse(x, 88, 10, 6, 0, 0, 7); g.fill(); }
  g.strokeStyle = '#2a2320'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.arc(64, 84, 13, 0.25, Math.PI - 0.25); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Character {
  constructor(scene, team, shadows, showBar) {
    const L = LOOKS[team];
    this.scene = scene;
    this.root = new THREE.Group();
    this.body = new THREE.Group();   // 用來做翻滾與彈跳動作
    this.body.position.y = 0.9;
    this.root.add(this.body);
    const part = (parent, w, h, d, x, y, z, mat, r = 0.06) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), mat);
      m.position.set(x, y, z); m.castShadow = shadows; parent.add(m); return m;
    };
    const limb = (x, y, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); this.body.add(g); return g; };
    this.legs = [limb(-0.15, -0.42), limb(0.15, -0.42)];
    for (const l of this.legs) {
      part(l, 0.24, 0.36, 0.26, 0, -0.18, 0, toon(L.pants));
      part(l, 0.26, 0.14, 0.36, 0, -0.41, -0.04, toon(0xfffdf3));
    }
    part(this.body, 0.62, 0.56, 0.38, 0, -0.18, 0, toon(L.shirt), 0.1);
    part(this.body, 0.46, 0.44, 0.2, 0, -0.16, 0.28, toon(L.bag), 0.08);
    this.head = limb(0, 0.12);
    const skin = toon(L.skin);
    part(this.head, 0.8, 0.72, 0.74, 0, 0.36, 0, skin, 0.12);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.5), new THREE.MeshToonMaterial({ map: faceTexture(L.skin) }));
    face.position.set(0, 0.32, -0.373); face.rotation.y = Math.PI; this.head.add(face);
    const hair = toon(L.hair);
    part(this.head, 0.88, 0.24, 0.82, 0, 0.7, 0.01, hair, 0.1);
    part(this.head, 0.88, 0.5, 0.2, 0, 0.5, 0.33, hair, 0.08);
    if (team === 0) part(this.head, 0.5, 0.14, 0.12, -0.14, 0.6, -0.38, hair, 0.05);
    else { part(this.head, 0.24, 0.24, 0.24, -0.5, 0.62, 0.15, hair, 0.1); part(this.head, 0.24, 0.24, 0.24, 0.5, 0.62, 0.15, hair, 0.1); }
    this.arms = [limb(-0.4, 0.02), limb(0.4, 0.02)];
    for (const a of this.arms) {
      part(a, 0.18, 0.26, 0.2, 0, -0.1, 0, toon(L.shirt));
      part(a, 0.16, 0.26, 0.17, 0, -0.32, 0, skin);
    }
    // 泡泡手槍，手臂往前舉時槍口朝前
    const gun = new THREE.Group(); gun.position.set(0, -0.46, 0); gun.rotation.x = -Math.PI / 2; this.arms[1].add(gun);
    part(gun, 0.15, 0.17, 0.46, 0, 0.1, -0.16, toon(0xff8a3d), 0.05);
    part(gun, 0.12, 0.24, 0.13, 0, -0.06, 0.02, toon(0xffc933), 0.04);
    part(gun, 0.13, 0.2, 0.15, 0, 0.26, -0.1, toon(0x7fe0ff), 0.05);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 16), toon(0xffc933)); ring.position.set(0, 0.1, -0.42); gun.add(ring);
    this.gun = gun;

    if (!shadowTex) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, '#0008'); gr.addColorStop(1, '#0000');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64); shadowTex = new THREE.CanvasTexture(c);
    }
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2;
    // 被淘汰時包住角色飄走的泡泡
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1.25, 24, 16), new THREE.MeshPhongMaterial({ color: 0xbff2ff, transparent: true, opacity: 0.38, shininess: 120, depthWrite: false }));
    this.bubble.position.y = 0.9; this.bubble.visible = false; this.root.add(this.bubble);
    if (showBar) {
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 20;
      this.bar = { cv, tex: new THREE.CanvasTexture(cv), last: -1, color: TEAM_COLOR[team] };
      this.bar.tex.colorSpace = THREE.SRGBColorSpace;
      this.bar.sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.bar.tex }));
      this.bar.sp.scale.set(1.2, 0.19, 1); this.bar.sp.position.y = 2.2; this.root.add(this.bar.sp);
    }
    scene.add(this.root, this.blob);
    this.reset();
  }
  reset() {
    this.phase = 0; this.flip = 0; this.squash = 0; this.kick = 0; this.outT = -1;
    this.bubble.visible = false; this.root.visible = this.blob.visible = true;
    this.body.rotation.set(0, 0, 0); this.body.scale.set(1, 1, 1);
  }
  doubleJump() { this.flip = 1; }
  land() { this.squash = 1; }
  shot() { this.kick = 1; }
  eliminate() { this.outT = 0; this.bubble.visible = true; this.blob.visible = false; }

  update(f, dt, floorY) {
    const r = this.root;
    if (this.outT >= 0) {
      this.outT += dt;
      const t = this.outT, pop = Math.min(1, t * 5);
      r.position.set(f.pos.x + Math.sin(t * 2) * 0.3, f.pos.y + t * t * 1.1, f.pos.z);
      this.bubble.scale.setScalar(pop);
      this.body.rotation.set(Math.sin(t * 3) * 0.4, t * 2, Math.sin(t * 2) * 0.5);
      if (this.bar) this.bar.sp.visible = false;
      if (t > 3.2) r.visible = false;
      return;
    }
    if (this.bar) {
      this.bar.sp.visible = true;
      if (this.bar.last !== f.hp) {
        this.bar.last = f.hp;
        const g = this.bar.cv.getContext('2d');
        g.fillStyle = '#24352e'; g.fillRect(0, 0, 128, 20); g.fillStyle = this.bar.color; g.fillRect(3, 3, 122 * f.hp / 100, 14);
        this.bar.tex.needsUpdate = true;
      }
    }
    r.position.copy(f.pos);
    r.rotation.y = f.yaw;
    const sp = Math.hypot(f.vel.x, f.vel.z);
    this.phase += sp * dt * 2.1;
    // 倒退走時腳步反向
    const fw = -Math.sin(f.yaw) * f.vel.x - Math.cos(f.yaw) * f.vel.z;
    const swing = f.grounded ? Math.sin(this.phase) * Math.min(1, sp / 5) * 0.85 * (fw < -0.5 ? -1 : 1) : 0.5;
    this.legs[0].rotation.x = swing; this.legs[1].rotation.x = -swing;
    this.arms[0].rotation.x = f.reloading > 0 ? 1.1 : -swing * 0.8;
    this.kick = Math.max(0, this.kick - dt * 7);
    this.arms[1].rotation.x = Math.PI / 2 + f.pitch + this.kick * 0.35 - (f.reloading > 0 ? 0.7 : 0);
    this.head.rotation.x = f.pitch * 0.5;
    this.flip = Math.max(0, this.flip - dt * 2.4);
    this.body.rotation.x = -this.flip * Math.PI * 2;
    this.squash = Math.max(0, this.squash - dt * 6);
    const s = Math.sin(this.squash * Math.PI) * 0.14;
    this.body.scale.set(1 + s, 1 - s, 1 + s);
    this.body.position.y = 0.9 - s * 0.9 + (f.grounded ? Math.abs(Math.cos(this.phase)) * 0.05 * Math.min(1, sp / 5) : 0);
    this.blob.position.set(f.pos.x, floorY + 0.03, f.pos.z);
    this.blob.scale.setScalar(Math.max(0.4, 1 - (f.pos.y - floorY) * 0.18));
  }
}
