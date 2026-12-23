// 角色「聲靈」：沒有嘴巴的面具、像鐘一樣的長袍、手持音叉。他們的聲音就是玩家答對的單字。
import * as THREE from 'three';
import { Builder, M4, worldMaterial, shared } from './mat.js';
import { textSprite, rr, fitFont } from './stage.js';
import { TEAMS, HUES } from '../../shared/config.js';
const IVORY = 0xf6ead2, BRASS = 0xd99a3e, INK = 0x10141c, HUE = new THREE.Color(1, 0, 1);   // 洋紅＝玩家代表色的位置
const V2 = (...a) => new THREE.Vector2(...a), geos = {};
export function fork(B, k = 1, m = new THREE.Matrix4()) { const at = q => new THREE.Matrix4().multiplyMatrices(m, q), c = { color: BRASS, metal: 1 }; B.add(new THREE.CylinderGeometry(.035 * k, .045 * k, .5 * k, 10), { ...c, matrix: at(M4(0, -.25 * k, 0)) }); B.add(new THREE.TorusGeometry(.13 * k, .032 * k, 8, 16, Math.PI), { ...c, matrix: at(M4(0, .13 * k, 0, 0, 1, 1, 1, 0, Math.PI)) }); for (const s of [-1, 1]) B.add(new THREE.BoxGeometry(.055 * k, .56 * k, .055 * k), { ...c, matrix: at(M4(s * .13 * k, .41 * k, 0)) }); B.add(new THREE.SphereGeometry(.06 * k, 10, 8), { ...c, matrix: at(M4(0, -.5 * k, 0)) }); }
function bodyGeo() {
  if (geos.body) return geos.body; const B = new Builder();
  B.add(new THREE.LatheGeometry([V2(.02, 1.2), V2(.2, 1.17), V2(.27, 1.02), V2(.29, .8), V2(.36, .5), V2(.482, .25), V2(.484, .246), V2(.52, .185), V2(.522, .181), V2(.58, .12), V2(.55, .1), V2(.4, .3), V2(.1, .5)], 28), { color: HUE, tint: (x, y) => y > .183 && y < .248 ? { color: new THREE.Color(BRASS), metal: 1 } : y < .183 && y > .11 ? { color: new THREE.Color(IVORY) } : null });
  for (let i = 0; i < 3; i++) B.add(new THREE.TorusGeometry(.305 + i * .035, .012, 6, 28), { color: IVORY, matrix: M4(0, .78 - i * .13, 0, 0, 1, 1, 1, Math.PI / 2) });
  B.add(new THREE.TorusGeometry(.2, .085, 10, 24), { color: IVORY, matrix: M4(0, 1.18, 0, 0, 1, 1, .85, Math.PI / 2) }); B.add(new THREE.BoxGeometry(.16, .5, .05), { color: IVORY, matrix: M4(.1, .98, .3, .2, 1, 1, 1, .32) });
  B.add(new THREE.SphereGeometry(.12, 14, 10), { color: HUE, emis: 2.2, matrix: M4(0, .2, 0) }); return geos.body = B.geometry();
}
function headGeo(form) {
  if (geos[form]) return geos[form]; const B = new Builder(), b = { color: BRASS, metal: 1 };
  B.add(new THREE.SphereGeometry(.3, 24, 18), { color: HUE, matrix: M4(0, .02, .03, 0, 1.03, 1.12, 1) });
  B.add(new THREE.SphereGeometry(.27, 24, 18), { color: IVORY, matrix: M4(0, 0, -.1, 0, .98, 1.12, .82) });
  for (const s of [-1, 1]) { B.add(new THREE.CapsuleGeometry(.04, .09, 4, 10), { color: INK, matrix: M4(s * .1, .03, -.297, 0, 1.25, 1.25, .5) }); B.add(new THREE.SphereGeometry(.021, 8, 6), { color: 0xffffff, emis: 1.5, matrix: M4(s * .1 + .012, .075, -.327) }); B.add(new THREE.SphereGeometry(.045, 8, 6), { color: 0xf09a7c, matrix: M4(s * .175, -.075, -.26, 0, 1, .6, .4) }); }
  B.add(new THREE.TorusGeometry(.3, .03, 6, 28), { ...b, matrix: M4(0, 0, .0, 0, 1, 1.12, 1) });
  if (form === 'bell') { B.add(new THREE.LatheGeometry([V2(0, .3), V2(.06, .29), V2(.1, .2), V2(.12, .1), V2(.2, .0)], 18), { ...b, matrix: M4(0, .31, .02) }); B.add(new THREE.SphereGeometry(.05, 10, 8), { color: HUE, emis: 1.4, matrix: M4(0, .64, .02) }); }
  if (form === 'horn') for (const s of [-1, 1]) { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[.24, .12, .02], [.42, .2, .04], [.5, .38, .02], [.42, .56, -.04]].map(p => new THREE.Vector3(p[0] * s, p[1], p[2]))), 14, .05, 8), a = g.attributes.position; B.add(g, b); B.add(new THREE.ConeGeometry(.12, .16, 14, 1, true), { ...b, matrix: M4(.38 * s, .62, -.07, 0, 1, 1, 1, .3, s * -2.6) }); }
  if (form === 'lyre') { for (const s of [-1, 1]) B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[.05, .3, 0], [.2, .4, 0], [.2, .58, 0], [.12, .72, 0], [.2, .8, 0]].map(p => new THREE.Vector3(p[0] * s, p[1], p[2] + .03))), 14, .028, 8), b); B.add(new THREE.BoxGeometry(.34, .04, .04), { ...b, matrix: M4(0, .68, .03) }); for (let i = -1; i < 2; i++) B.add(new THREE.BoxGeometry(.012, .34, .012), { color: 0xffffff, emis: 1, matrix: M4(i * .06, .51, .03) }); }
  if (form === 'pipe') for (let i = -2; i <= 2; i++) { const h = .42 - Math.abs(i) * .09; B.add(new THREE.CylinderGeometry(.05, .05, h, 10), { ...b, matrix: M4(i * .105, .29 + h / 2 - Math.abs(i) * .03, .03, 0, 1, 1, 1, 0, -i * .08) }); }
  if (form === 'fork') fork(B, .62, M4(0, .52, .03));
  if (form === 'reed') for (const [s, r, h] of [[-1, .5, .5], [0, .05, .62], [1, -.5, .5]]) B.add(new THREE.SphereGeometry(.1, 10, 8), { color: s ? HUE : new THREE.Color(IVORY), emis: s ? .3 : 0, matrix: M4(s * .17, .3 + h * .45, .08, 0, .55, h * 2.4, .35, .18, r) });
  return geos[form] = B.geometry();
}
function handGeo() { if (geos.hand) return geos.hand; const B = new Builder(); B.add(new THREE.SphereGeometry(.1, 14, 10), { color: IVORY }); B.add(new THREE.TorusGeometry(.085, .028, 6, 16), { color: HUE, matrix: M4(0, 0, .07) }); return geos.hand = B.geometry(); }
function forkGeo() { if (geos.fork1) return geos.fork1; const B = new Builder(); B.add(new THREE.SphereGeometry(.1, 14, 10), { color: IVORY }); B.add(new THREE.TorusGeometry(.085, .028, 6, 16), { color: HUE, matrix: M4(0, 0, .07) }); fork(B, .62, M4(0, .22, -.02, 0, 1, 1, 1, -.25)); return geos.fork1 = B.geometry(); }

export function playerMaterial(color) {
  const uH = { value: new THREE.Color(color) }, uV = { value: 1 }, uF = { value: 0 };
  const m = worldMaterial({ roughness: .55, side: THREE.DoubleSide }, { key: 'pl', uniforms: { uH, uV, uF }, head: 'uniform vec3 uH;uniform float uV,uF;', color: `float isH=clamp(min(diffuseColor.r,diffuseColor.b)-diffuseColor.g*1.02,0.,1.);isH=isH>.3?isH:0.;diffuseColor.rgb=max(vec3(0.),diffuseColor.rgb-isH*vec3(1.,0.,1.))+isH*uH;float gl=dot(diffuseColor.rgb,vec3(.3,.6,.1));diffuseColor.rgb=mix(vec3(gl)*.75,diffuseColor.rgb,uV);`, emis: `float fr=pow(1.-max(0.,dot(normalize(vViewPosition),normal)),2.5);totalEmissiveRadiance+=uH*fr*.75*uV+vec3(1.,.95,.85)*uF;` });
  m.userData = { uH, uV, uF }; return m;
}
export const colorOf = r => r.team >= 0 ? TEAMS[r.team].color : r.hue ?? HUES[r.n % HUES.length];
let shadowTex;
const blob = () => { if (!shadowTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); shadowTex = new THREE.CanvasTexture(c); } const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.x = -Math.PI / 2; return m; };
const shellMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color() }, a: { value: 0 }, uTime: shared.uTime }, vertexShader: 'varying vec3 n;varying vec3 v;varying vec3 p;void main(){vec4 q=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-q.xyz);p=position;gl_Position=projectionMatrix*q;}', fragmentShader: 'varying vec3 n;varying vec3 v;varying vec3 p;uniform vec3 c;uniform float a,uTime;void main(){float f=pow(1.-abs(dot(n,v)),2.2);float l=smoothstep(.82,1.,sin(p.y*26.+uTime*4.));gl_FragColor=vec4(c*(f*1.3+l*.22*f+.03)*a,1.);}' });

export class Avatar {
  constructor(scene, r, opt) {
    this.r = r; this.color = colorOf(r); this.g = new THREE.Group(); scene.add(this.g); this.scene = scene; const m = this.mat = playerMaterial(this.color), sh = !!opt.shadow;
    this.body = new THREE.Mesh(bodyGeo(), m); this.head = new THREE.Mesh(headGeo(r.form), m); this.left = new THREE.Mesh(handGeo(), m); this.right = new THREE.Mesh(forkGeo(), m); this.in = new THREE.Group(); this.in.add(this.body, this.head, this.left, this.right); this.g.add(this.in); this.in.children.forEach(c => c.castShadow = sh);
    this.shell = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), shellMat()); this.shell.scale.set(.82, 1.12, .82); this.shell.position.y = .95; this.shell.material.uniforms.c.value.set(this.color).lerp(new THREE.Color(1, 1, 1), .25); this.g.add(this.shell);
    this.blob = blob(); this.g.add(this.blob); this.tag = textSprite(384, 112); this.tag.material.depthTest = true; this.tag.position.y = 2.35; this.g.add(this.tag); this.tagKey = '';
    this.p = new THREE.Vector3(0, -50, 0); this.v = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.t = Math.random() * 9; this.flash = 0; this.land = 0; this.recoil = 0; this.on = 1; this.shellK = 0; this.hp = 100; this.vis = true;
  }
  // s：{ x,y,z,yaw,pitch,hp,sh,voice,flags }
  set(s, dt, ground, friend) {
    const px = this.p.x, pz = this.p.z, py = this.p.y, tele = Math.hypot(s.x - px, s.z - pz) > 4; this.p.set(s.x, s.y, s.z); if (dt > 0 && !tele) { const k = Math.min(1, 10 * dt); this.v.x += ((s.x - px) / dt - this.v.x) * k; this.v.z += ((s.z - pz) / dt - this.v.z) * k; this.v.y += ((s.y - py) / dt - this.v.y) * k; } else this.v.set(0, 0, 0);
    const dead = s.f & 1, silent = s.f & 2, on = s.f & 8; this.t += dt; this.yaw = s.yaw; this.pitch = s.pitch; this.vis = !dead; this.g.visible = !dead; if (dead) return;
    this.g.position.copy(this.p); if (on && !this.on) this.land = 1; this.on = on; this.land = Math.max(0, this.land - dt * 5); this.flash = Math.max(0, this.flash - dt * 6); this.recoil = Math.max(0, this.recoil - dt * 7);
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw), fwd = -(this.v.x * n + this.v.z * c), side = this.v.x * c - this.v.z * n, sp = Math.hypot(this.v.x, this.v.z);
    this.in.rotation.set(-fwd * .032, s.yaw, -side * .032, 'YXZ'); const bob = on ? Math.sin(this.t * (4 + sp * 1.1)) * (.03 + sp * .006) : .06, sq = 1 - this.land * .22 + (on ? 0 : .06); this.in.scale.set(1 + (1 - sq) * .6, sq, 1 + (1 - sq) * .6); this.body.position.y = bob * .5; this.body.rotation.z = Math.sin(this.t * (3 + sp)) * .03;
    this.head.position.set(0, 1.47 + bob * 1.4 - (silent ? .12 : 0), silent ? -.08 : 0); this.head.rotation.x = s.pitch * .7 - (silent ? .5 : 0) + fwd * .02;
    const sw = Math.sin(this.t * (4 + sp * 1.1) + 1) * .03 * sp * .3; this.left.position.set(-.5, .92 + bob, -.12 + sw); this.right.position.set(.46, 1.02 - bob - (silent ? .3 : 0), -.34 - sw + this.recoil * .16); this.right.rotation.x = s.pitch + this.recoil * .5 - .15 + (silent ? 1.2 : 0);
    const U = this.mat.userData; U.uV.value += (Math.min(1, .12 + s.voice / 55) - U.uV.value) * Math.min(1, 6 * dt); U.uF.value = this.flash * .9; const pr = s.f & 4; this.shellK += ((s.sh > 0 || pr ? .25 + Math.min(1, s.sh / 60) * .5 + (pr ? .5 : 0) : 0) - this.shellK) * Math.min(1, 8 * dt); this.shell.material.uniforms.a.value = this.shellK + this.flash * .8 * (s.sh > 0 ? 1 : 0); this.shell.visible = this.shell.material.uniforms.a.value > .02;
    this.blob.position.y = ground - s.y + .03; const h = s.y - ground; this.blob.material.opacity = Math.max(0, .8 - h * .18); this.blob.scale.setScalar(1 + h * .12);
    const key = Math.ceil(s.hp / 4) + '|' + (silent ? 1 : 0) + '|' + friend + '|' + Math.ceil(s.sh / 6); if (key !== this.tagKey) { this.tagKey = key; this.paintTag(s, friend, silent); }
  }
  paintTag(s, friend, silent) { this.tag.userData.draw((g, w, h) => { const col = '#' + new THREE.Color(this.color).getHexString(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = 'rgba(8,12,20,.8)'; g.fillStyle = silent ? '#aeb6bf' : '#fff'; const t = this.r.name + (silent ? '（失聲）' : ''); fitFont(g, t, w - 30, 42, '700 $px Lexend, "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif'); g.strokeText(t, w / 2, 34); g.fillText(t, w / 2, 34); const x = 62, W = w - 124; rr(g, x, 68, W, 20, 10); g.fillStyle = 'rgba(8,12,20,.75)'; g.fill(); if (s.hp > 0) { rr(g, x + 3, 71, Math.max(14, (W - 6) * s.hp / 100), 14, 7); g.fillStyle = friend ? '#7fe3a1' : col; g.fill(); } if (s.sh > 1) { rr(g, x + 3, 71, Math.max(10, (W - 6) * s.sh / 100), 5, 2.5); g.fillStyle = '#eafcff'; g.fill(); } }); }
  scaleTag(cam, show) { this.tag.visible = show; const d = cam.position.distanceTo(this.p), s = Math.max(1.35, Math.min(4.2, d * .085)); this.tag.scale.set(s, s * .2917, 1); this.tag.position.y = 2.25 + s * .15; }
  dispose() { this.scene.remove(this.g); this.mat.dispose(); this.tag.material.map.dispose(); this.tag.material.dispose(); this.shell.material.dispose(); }
}
