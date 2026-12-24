import * as THREE from '../vendor/three.module.min.js';
import { box, merged, gunMesh } from './models.js?v=10';
import { itemOf } from './looks.js?v=10';

// 大頭方塊學生。模型面向 -Z。
const TEAM = [{ shirt: 0x3b8fe0, pants: 0x2b4470 }, { shirt: 0xef5a4c, pants: 0x4b3b52 }];
// 同隊的人用髮型、膚色、書包區分。style：0 短髮、1 丸子頭、2 鴨舌帽、3 長髮、4 刺刺頭
const LOOKS = [
  { hair: 0x4a2f22, skin: 0xffd3ad, bag: 0xffc933, style: 0 },
  { hair: 0x23242e, skin: 0xf3bd92, bag: 0x59b85c, style: 1 },
  { hair: 0x7a4a24, skin: 0xd99a6c, bag: 0xff8a3d, style: 2 },
  { hair: 0x23242e, skin: 0xffd3ad, bag: 0x8a63c9, style: 3 },
  { hair: 0x8c5a2b, skin: 0xb97a50, bag: 0x7fe0ff, style: 4 },
];
const TEAM_COLOR = ['#3b8fe0', '#ef5a4c'];
let blobMat;
const cache = {};
// 同樣的零件只做一次，之後每場都重複使用
function part(key, make, shadows) {
  const g = cache[key] ??= merged(make()).geometry;
  const m = gunMesh('bubble'); m.geometry = g; m.castShadow = shadows; return m;
}
const planeGeo = new THREE.PlaneGeometry(1.3, 1.3), faceGeo = new THREE.PlaneGeometry(0.58, 0.5), bubbleGeo = new THREE.SphereGeometry(1.25, 24, 16), shieldGeo = new THREE.SphereGeometry(1.2, 20, 14);
// 護盾：邊緣亮、中間透明，看得到裡面的人
export const shieldMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { k: { value: 0 }, hit: { value: 0 } },
  vertexShader: 'varying float r; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); r = 1. - abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz))); gl_Position = projectionMatrix * p; }',
  fragmentShader: 'uniform float k; uniform float hit; varying float r; void main(){ float e = smoothstep(.35, 1., r); gl_FragColor = vec4(mix(vec3(.22, .62, 1.), vec3(1.), e * .45 + hit * .4), k * (.13 + e * .75 + hit * .4)); }',
});

const faces = {};
function faceMaterial(skin) {
  return faces[skin] ??= new THREE.MeshToonMaterial({ map: faceTexture(skin) });
}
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

const bubbleMat = new THREE.MeshPhongMaterial({ color: 0xbff2ff, transparent: true, opacity: 0.38, shininess: 120, depthWrite: false });

export class Character {
  // wear：玩家的帽子和背後的造型
  constructor(scene, team, shadows, showBar, look = 0, wear = null) {
    const hat = itemOf('hat', wear?.hat), back = itemOf('back', wear?.back);
    const T = TEAM[team], L = LOOKS[(look + team) % LOOKS.length];
    this.scene = scene;
    this.root = new THREE.Group();
    this.body = new THREE.Group();   // 用來做翻滾與彈跳動作
    this.body.position.y = 0.9;
    this.root.add(this.body);
    const limb = (x, y, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); this.body.add(g); return g; };
    this.legs = [limb(-0.15, -0.42), limb(0.15, -0.42)];
    for (const l of this.legs) l.add(part(`leg${team}`, () => [[box(.24, .36, .26, .06), T.pants, 0, -.18, 0], [box(.26, .14, .36, .06), 0xfffdf3, 0, -.41, -.04]], shadows));
    this.body.add(part(`body${team}-${L.bag}`, () => [[box(.62, .56, .38, .1), T.shirt, 0, -.18, 0], [box(.46, .44, .2, .08), L.bag, 0, -.16, .28]], shadows));
    this.head = limb(0, 0.12);
    const H = L.hair, hair = [[box(.8, .72, .74, .12), L.skin, 0, .36, 0], [box(.88, .24, .82, .1), H, 0, .7, .01], [box(.88, .5, .2, .08), H, 0, .5, .33]];
    const style = hat && L.style === 2 ? 0 : L.style;   // 戴別的帽子時，原本的鴨舌帽拿掉
    if (style === 0) hair.push([box(.5, .14, .12), H, -.14, .6, -.38]);
    if (L.style === 1) hair.push([box(.28, .28, .28, .12), H, -.5, .66, .12], [box(.28, .28, .28, .12), H, .5, .66, .12], [box(.7, .12, .1), H, 0, .62, -.38]);
    if (style === 2) hair.push([box(.92, .2, .86, .09), T.shirt, 0, .78, 0], [box(.6, .06, .34), T.shirt, 0, .7, -.52]);
    if (L.style === 3) hair.push([box(.86, .8, .16, .07), H, 0, .24, .38], [box(.12, .62, .5), H, -.42, .36, .12], [box(.12, .62, .5), H, .42, .36, .12], [box(.76, .13, .1), H, 0, .61, -.38]);
    if (style === 4 && !hat) for (const [x, z] of [[-.25, -.2], [.05, -.25], [.28, -.1], [-.15, .12], [.18, .18]]) hair.push([box(.2, .26, .2), H, x, .88, z, .3, .4, x]);
    this.head.add(part(`head${team}-${style}-${H}-${style === 4 && !!hat}`, () => hair, shadows));
    const face = new THREE.Mesh(faceGeo, faceMaterial(L.skin));
    face.position.set(0, 0.32, -0.373); face.rotation.y = Math.PI; this.head.add(face);
    if (hat) this.head.add(part(`hat-${hat.id}`, hat.make, shadows));
    if (back) this.body.add(part(`back-${back.id}`, back.make, shadows));
    this.arms = [limb(-0.4, 0.02), limb(0.4, 0.02)];
    for (const a of this.arms) a.add(part(`arm${team}-${L.skin}`, () => [[box(.18, .26, .2), T.shirt, 0, -.1, 0], [box(.16, .26, .17), L.skin, 0, -.32, 0]], shadows));
    // 手臂往前舉時槍口朝前
    this.gun = new THREE.Group(); this.gun.position.set(0, -0.46, 0); this.gun.rotation.x = -Math.PI / 2; this.arms[1].add(this.gun);

    if (!blobMat) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, '#0008'); gr.addColorStop(1, '#0000');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64); blobMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
    }
    this.blob = new THREE.Mesh(planeGeo, blobMat);
    this.blob.rotation.x = -Math.PI / 2;
    // 被淘汰時包住角色飄走的泡泡
    this.bubble = new THREE.Mesh(bubbleGeo, bubbleMat);
    this.bubble.position.y = 0.9; this.bubble.visible = false; this.root.add(this.bubble);
    if (team === 1) {
      this.shield = new THREE.Mesh(shieldGeo, shieldMat());
      this.shield.position.y = 0.95; this.shield.visible = false; this.shieldK = 0; this.root.add(this.shield);
    }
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
    this.phase = 0; this.flip = 0; this.squash = 0; this.kick = 0; this.outT = -1; this.pain = 0; this.glow = 0; this.slipT = 0; this.t = Math.random() * 6; if (this.shield) { this.shield.visible = false; this.shieldK = 0; }
    this.bubble.visible = false; this.root.visible = this.blob.visible = true;
    this.body.rotation.set(0, 0, 0); this.body.scale.set(1, 1, 1);
    if (this.bar) this.bar.last = -1;
  }
  // 從場景拿掉並釋放這個角色自己的東西，連玩很多場也不會越來越慢
  dispose() {
    this.scene.remove(this.root, this.blob); this.shield?.material.dispose();
    if (this.bar) { this.bar.tex.dispose(); this.bar.sp.material.dispose(); }
  }
  setWeapon(w) { this.gun.clear(); this.gun.add(gunMesh(w.id)); this.melee = !!w.melee; }
  doubleJump() { this.flip = 1; }
  hit(shield) { if (shield) this.glow = 1; else this.pain = 1; }
  setShield(on, dt) {
    if (!this.shield) return;
    this.shieldK += ((on ? 1 : 0) - this.shieldK) * Math.min(1, dt * 9); this.glow = Math.max(0, this.glow - dt * 5);
    // 護盾消失時往外散開
    this.shield.visible = this.shieldK > 0.04; this.shield.scale.setScalar(on ? 0.6 + this.shieldK * 0.4 : 1 + (1 - this.shieldK) * 0.6);
    const u = this.shield.material.uniforms; u.k.value = this.shieldK * (0.85 + Math.sin(this.t * 3) * 0.15); u.hit.value = this.glow;
  }
  land() { this.squash = 1; }
  shot() { this.kick = 1; }
  eliminate() { this.outT = 0; this.bubble.visible = true; this.blob.visible = false; }

  update(f, dt, floorY, cheer = false) {
    const r = this.root; this.t += dt;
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
    if (f.safe > 0) r.visible = Math.sin(f.safe * 22) > -0.4;   // 復活保護時閃爍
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
    this.kick = Math.max(0, this.kick - dt * (this.melee ? 3.5 : 7));
    this.arms[1].rotation.x = this.melee ? Math.PI / 2 + 0.7 - Math.sin(this.kick * Math.PI) * 1.9 : Math.PI / 2 + f.pitch + this.kick * 0.35 - (f.reloading > 0 ? 0.7 : 0);
    this.arms[1].rotation.z = this.melee ? Math.sin(this.kick * Math.PI) * 0.7 : 0;
    this.head.rotation.x = f.pitch * 0.5;
    this.flip = Math.max(0, this.flip - dt * 2.4);
    this.body.rotation.x = -this.flip * Math.PI * 2;
    this.squash = Math.max(0, this.squash - dt * 6);
    const s = Math.sin(this.squash * Math.PI) * 0.14;
    this.body.scale.set(1 + s, 1 - s, 1 + s);
    this.body.position.y = 0.9 - s * 0.9 + (f.grounded ? Math.abs(Math.cos(this.phase)) * 0.05 * Math.min(1, sp / 5) : 0);
    // 滑倒：往後倒下，再站起來
    this.slipT = f.slip > 0 ? this.slipT + dt : 0;
    if (f.slip > 0) {
      const k = Math.min(1, f.slip * 5, this.slipT * 8);
      this.body.rotation.x = k * 1.5; this.body.position.y = 0.9 - k * 0.5; this.legs[0].rotation.x = this.legs[1].rotation.x = 0.6; this.arms[0].rotation.x = this.arms[1].rotation.x = 2.4;
    }
    // 被打中：身體往後縮一下
    this.pain = Math.max(0, this.pain - dt * 6);
    if (this.pain > 0 && f.slip <= 0) { this.body.rotation.x += Math.sin(this.pain * Math.PI) * 0.22; this.head.rotation.z = Math.sin(this.pain * 9) * 0.12; } else this.head.rotation.z = 0;
    if (cheer) {   // 贏了：跳起來揮手
      const j = Math.abs(Math.sin(this.t * 5));
      this.body.position.y = 0.9 + j * 0.45; this.arms[0].rotation.x = this.arms[1].rotation.x = 2.8; this.arms[0].rotation.z = -0.3 - j * 0.3; this.arms[1].rotation.z = 0.3 + j * 0.3; this.legs[0].rotation.x = j * 0.5; this.legs[1].rotation.x = -j * 0.5;
    } else { this.arms[0].rotation.z = 0; if (sp < 0.3 && f.grounded && f.slip <= 0) this.head.position.y = 0.12 + Math.sin(this.t * 2.4) * 0.012; }
    this.blob.position.set(f.pos.x, floorY + 0.03, f.pos.z);
    this.blob.scale.setScalar(Math.max(0.4, 1 - (f.pos.y - floorY) * 0.18));
  }
}
