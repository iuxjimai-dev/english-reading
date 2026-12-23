// 唱片競技場的畫面。碰撞資料來自 shared/arena.js，兩邊用同一份座標。
import * as THREE from 'three';
import { GLYPHS } from './glyphs.js';
import { Builder, M4, worldMaterial, shared } from './mat.js';
import { SUN } from './sky.js';
import { STORM } from '../../shared/config.js';

const IVORY = new THREE.Color(0xf7e6c4), IVORY2 = new THREE.Color(0xd9c19a), BRASS = new THREE.Color(0xd99a3e), DARK = new THREE.Color(0x15181f), CORAL = new THREE.Color(0xe8573a), TEAL = new THREE.Color(0x1d7f80), INK = new THREE.Color(0x0e1420);
const cache = new Map();
export function letterGeo(ch, bevel = .035, depth = .2) {
  const k = ch + bevel + depth; if (cache.has(k)) return cache.get(k);
  const sp = new THREE.ShapePath(), t = GLYPHS[ch].split(' '); let i = 0; const n = () => +t[i++];
  while (i < t.length) { const c = t[i++]; if (c === 'M') sp.moveTo(n(), n()); else if (c === 'L') sp.lineTo(n(), n()); else if (c === 'Q') sp.quadraticCurveTo(n(), n(), n(), n()); else if (c === 'C') sp.bezierCurveTo(n(), n(), n(), n(), n(), n()); }
  const g = new THREE.ExtrudeGeometry(sp.toShapes(), { depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * .6, bevelOffset: -bevel * .6, bevelSegments: 2, curveSegments: 6 }); g.translate(0, 0, -(depth - bevel * 2) / 2); cache.set(k, g); return g;
}

export function textSprite(w = 512, h = 160) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false })); m.renderOrder = 20;
  m.userData.draw = fn => { const g = cv.getContext('2d'); g.clearRect(0, 0, w, h); fn(g, w, h); tex.needsUpdate = true; }; return m;
}
export const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
export const fitFont = (g, text, max, size, font) => { do { g.font = font.replace('$', size); if (g.measureText(text).width <= max) break; size -= 3; } while (size > 14); return size; };

export class Stage {
  constructor(scene, arena, sky, q) {
    this.scene = scene; this.A = arena; this.g = new THREE.Group(); scene.add(this.g); this.q = q; this.t = 0;
    scene.background = sky.cube; scene.environment = sky.env; scene.environmentIntensity = 1.15; scene.fog = new THREE.FogExp2(0x54303c, .0042);
    const sun = this.sun = new THREE.DirectionalLight(0xffb070, 4.2); sun.position.copy(SUN).multiplyScalar(70).setY(34); this.g.add(sun, sun.target);
    if (q.shadow) { sun.castShadow = true; const s = sun.shadow; s.mapSize.set(q.shadow, q.shadow); Object.assign(s.camera, { left: -31, right: 31, top: 31, bottom: -31, near: 20, far: 130 }); s.bias = -.0006; s.normalBias = .05; s.radius = 3; s.autoUpdate = q.dynShadow; s.needsUpdate = true; }
    this.g.add(new THREE.HemisphereLight(0xa9c4e6, 0x7a4038, 1.35));
    const rim = new THREE.DirectionalLight(0x6fc8d8, 1.5); rim.position.set(40, 26, 40); this.g.add(rim);
    this.buildFloor(); this.buildStatic(); this.buildDynamic(); this.buildStorm(); this.buildBackdrop();
  }
  buildFloor() {
    const geo = new THREE.CircleGeometry(27.6, 96); geo.rotateX(-Math.PI / 2); const n = geo.attributes.position.count; for (const [k, v] of [['aM', 0], ['aE', 0]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(n).fill(v), 1)); geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    const head = `float ln(float r,float a,float w){float f=fwidth(r);return 1.-smoothstep(w,w+f*1.5,abs(r-a));}`;
    const color = `float R=length(vWP.xz);float A=atan(vWP.z,vWP.x);vec2 rd=vWP.xz/max(R,.001);
      float fw=fwidth(R*9.);float gv=(.5+.5*sin(R*9.*6.2831))*clamp(1.-fw*1.4,0.,1.)+.5*clamp(fw*1.4,0.,1.);
      diffuseColor.rgb=mix(vec3(.022,.027,.038),vec3(.05,.058,.076),gv);
      float band=smoothstep(.0,.05,sin(R*1.55))*.5;diffuseColor.rgb*=.8+band*.5;
      float br=0.;for(int i=0;i<5;i++){br=max(br,ln(R,12.6+float(i)*.34,.022));}br=max(br,ln(R,8.4,.05));br=max(br,ln(R,24.9,.09));br=max(br,ln(R,25.35,.03));
      float sp=step(.985,cos(A*24.))*step(23.7,R)*step(R,24.6);br=max(br,sp);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.55,.2),br);`;
    const m = worldMaterial({ roughness: .42 }, { key: 'floor', head, color, rough: `roughnessFactor=mix(.34+.22*gv,.3,br);`, emis: `vec2 vd=normalize(cameraPosition.xz-vWP.xz);vec2 ld=normalize(vec2(${SUN.x.toFixed(3)},${SUN.z.toFixed(3)}));vec2 hd=normalize(ld-vd+.0001);float s1=pow(abs(dot(rd,normalize(ld+vd+.0001))),46.);float s2=pow(abs(dot(rd,hd)),90.);totalEmissiveRadiance+=vec3(1.,.5,.3)*(s1*.34+s2*.1)*(.35+.65*gv)*smoothstep(4.,9.,R);totalEmissiveRadiance+=vec3(.9,.5,.18)*br*(.12+uBeat*.35);` });
    m.metalness = .15; const f = new THREE.Mesh(geo, m); f.receiveShadow = !!this.q.shadow; this.g.add(f);
    const rim = new Builder(); rim.add(new THREE.CylinderGeometry(27.6, 24, 3.2, 96, 1, true), { color: 0x10141c, matrix: M4(0, -1.62, 0) }); rim.add(new THREE.TorusGeometry(27.6, .16, 8, 96), { color: BRASS, metal: 1, matrix: M4(0, 0, 0, 0, 1, 1, 1, Math.PI / 2) }); this.g.add(new THREE.Mesh(rim.geometry(), worldMaterial()));
  }
  buildStatic() {
    const B = new Builder(), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    // 巨大字母：正面象牙白、側面黃銅
    const tint = (x, y, z, nx, ny, nz) => null;
    for (const L of this.A.letters) {
      const depth = L.D / L.S, g = letterGeo(L.ch, .03, depth);
      const m = L.flat ? new THREE.Matrix4().multiplyMatrices(M4(L.x, L.D / 2, L.z, L.yaw), M4(0, 0, L.S / 2, 0, L.S, L.S, L.S, -Math.PI / 2)) : M4(L.x, 0, L.z, L.yaw, L.S);
      B.add(g, { color: IVORY, matrix: m, tint: (x, y, z, nx, ny, nz, gg, i) => { const uvz = g.attributes.normal; const k = Math.abs((g.index ? 0 : uvz.getZ(i))); return k > .9 ? null : { color: BRASS, metal: .9 }; } });
      if (!L.flat) B.add(box(1.02, .05, 1.35 / L.S), { color: INK, matrix: M4(L.x, .1, L.z, L.yaw, L.S) });
    }
    for (const p of this.A.props) {
      if (p.t === 'dais') { B.add(new THREE.CylinderGeometry(p.r, p.r + .08, p.h, 64), { color: CORAL, matrix: M4(0, p.h / 2, 0), tint: (x, y, z, nx, ny) => ny > .5 ? { color: CORAL } : { color: IVORY2 } }); for (const [r, w, c, m] of [[p.r, .1, BRASS, 1], [3.3, .06, IVORY, 0], [1.9, .06, IVORY, 0]]) B.add(new THREE.TorusGeometry(r, w, 8, 64), { color: c, metal: m, matrix: M4(0, p.h, 0, 0, 1, 1, .5, Math.PI / 2) }); const word = 'HUSHBREAKERS'; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, ch = word[i % 12]; B.add(letterGeo(ch, .02, .1), { color: IVORY, matrix: new THREE.Matrix4().multiplyMatrices(M4(Math.sin(a) * 4.0, p.h, Math.cos(a) * 4.0, a), M4(0, .02, 0, 0, .74, .74, .4, -Math.PI / 2)) }); } }
      if (p.t === 'spindle') { B.add(new THREE.CylinderGeometry(p.r * .78, p.r, p.h, 32), { color: BRASS, metal: 1, matrix: M4(0, p.y + p.h / 2, 0) }); B.add(new THREE.SphereGeometry(p.r * .78, 24, 12), { color: BRASS, metal: 1, matrix: M4(0, p.y + p.h, 0) }); for (let i = 0; i < 4; i++) B.add(new THREE.TorusGeometry(p.r * (1 - i * .06) + .02, .06, 6, 32), { color: i % 2 ? CORAL : IVORY, emis: i % 2 ? .8 : 0, matrix: M4(0, p.y + .5 + i * .72, 0, 0, 1, 1, 1, Math.PI / 2) }); }
      if (p.t === 'ramp') { const s = new THREE.Shape([new THREE.Vector2(-p.hx, 0), new THREE.Vector2(p.hx, 0), new THREE.Vector2(-p.hx, p.h)]), g = new THREE.ExtrudeGeometry(s, { depth: p.hz * 2, bevelEnabled: false }); g.translate(0, 0, -p.hz); B.add(g, { color: IVORY2, matrix: M4(p.x, 0, p.z, p.yaw), tint: (x, y, z, nx, ny) => ny > .3 ? { color: CORAL } : null }); for (const s of [-1, 1]) B.add(box(Math.hypot(p.hx * 2, p.h) + .06, .09, .09), { color: BRASS, metal: 1, matrix: new THREE.Matrix4().multiplyMatrices(M4(p.x, 0, p.z, p.yaw), M4(0, p.h / 2 + .03, s * p.hz, 0, 1, 1, 1, 0, -Math.atan2(p.h, p.hx * 2))) }); }
      if (p.t === 'amp') { B.add(box(p.hx * 2, p.h, p.hz * 2), { color: 0x23303a, matrix: M4(p.x, p.h / 2, p.z), tint: (x, y, z, nx, ny) => ny > .5 ? { color: TEAL } : null }); for (const [w, d, x, z] of [[p.hx * 2 + .16, .16, 0, p.hz], [p.hx * 2 + .16, .16, 0, -p.hz], [.16, p.hz * 2, p.hx, 0], [.16, p.hz * 2, -p.hx, 0]]) for (const y of [.08, p.h]) B.add(box(w, .16, d), { color: BRASS, metal: 1, matrix: M4(p.x + x, y, p.z + z) }); for (let i = 0; i < 26; i++) B.add(box(.03, p.h - .3, .1), { color: 0x33454f, matrix: M4(p.x - p.side * (p.hx + .01), p.h / 2, p.z - p.hz + .3 + i * (p.hz * 2 - .6) / 25) }); for (const z of [-4, 0, 4]) B.add(new THREE.TorusGeometry(.96, .09, 8, 36), { color: BRASS, metal: 1, matrix: M4(p.x - p.side * (p.hx + .05), p.h / 2, p.z + z, Math.PI / 2) }); }
      if (p.t === 'metro') { const g = new THREE.CylinderGeometry(.32, .95, p.h, 4); g.rotateY(Math.PI / 4); B.add(g, { color: 0x7a3a22, matrix: M4(p.x, p.y + p.h / 2, p.z, p.yaw) }); B.add(new THREE.CylinderGeometry(.3, .36, .1, 4), { color: BRASS, metal: 1, matrix: M4(p.x, p.y + p.h, p.z, p.yaw + Math.PI / 4) }); }
      if (p.t === 'cube') { const s = p.s; B.add(new THREE.BoxGeometry(s, s, s), { color: 0x39434f, metal: .55, matrix: M4(p.x, p.y + s / 2, p.z, p.yaw) }); for (let k = 0; k < 4; k++) B.add(letterGeo(p.ch, .03, .16), { color: IVORY, matrix: new THREE.Matrix4().multiplyMatrices(M4(p.x, p.y + s * .16, p.z, p.yaw + k * Math.PI / 2), M4(0, 0, s / 2, 0, s * .68, s * .68, .6)) }); B.add(letterGeo(p.ch, .03, .16), { color: IVORY, matrix: new THREE.Matrix4().multiplyMatrices(M4(p.x, p.y + s, p.z, p.yaw), M4(0, 0, s * .34, 0, s * .68, s * .68, .6, -Math.PI / 2)) }); for (const y of [.03, s - .03]) B.add(box(s + .06, .07, s + .06), { color: BRASS, metal: 1, matrix: M4(p.x, p.y + y, p.z, p.yaw) }); }
    }
    // 管風琴圍牆
    const N = 116; for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, w = Math.sin(a * 4) * .5 + .5, w2 = Math.sin(a * 9 + 1) * .5 + .5, h = 3.4 + w * 4.2 + w2 * 1.5, r = .56, x = Math.sin(a) * 28.5, z = Math.cos(a) * 28.5, c = i % 3 === 0 ? BRASS : new THREE.Color(0xb98a4a).lerp(new THREE.Color(0x7d6a66), w2 * .7); B.add(new THREE.CylinderGeometry(r, r, h, 10, 1, true), { color: c, metal: .92, matrix: M4(x, h / 2 - .4, z) }); B.add(new THREE.TorusGeometry(r, .06, 5, 10), { color: BRASS, metal: 1, matrix: M4(x, h - .4, z, 0, 1, 1, 1, Math.PI / 2) }); }
    B.add(new THREE.CylinderGeometry(27.9, 28.1, 1.0, 96, 1, true), { color: 0x4a2230, matrix: M4(0, .5, 0), tint: () => null }); B.add(new THREE.TorusGeometry(27.9, .12, 8, 96), { color: BRASS, metal: 1, matrix: M4(0, 1.02, 0, 0, 1, 1, 1, Math.PI / 2) });
    const mesh = this.static = new THREE.Mesh(B.geometry(), worldMaterial({ side: THREE.DoubleSide, shadowSide: THREE.FrontSide })); mesh.castShadow = mesh.receiveShadow = !!this.q.shadow; this.g.add(mesh);
  }
  buildDynamic() {
    const key = new THREE.BoxGeometry(1, 1, 1);
    // 鋼琴鍵階梯
    this.keys = []; for (const p of this.A.props.filter(p => p.t === 'key')) { const B = new Builder(); B.add(key, { color: IVORY, matrix: M4(0, p.h / 2, 0, 0, p.hx * 2, p.h, p.hz * 2 - .05) }); for (const s of [-1, 0, 1]) B.add(key, { color: INK, matrix: M4(s * 1.05, p.h + .02, Math.sign(p.z) * .12, 0, .5, .05, p.hz * 1.3) }); const m = new THREE.Mesh(B.geometry(), worldMaterial()); m.position.set(p.x, 0, p.z); m.receiveShadow = m.castShadow = !!this.q.shadow; this.g.add(m); this.keys.push({ m, p, d: 0 }); }
    // 鼓面彈跳台
    this.pads = this.A.pads.map(p => { const B = new Builder(); B.add(new THREE.CylinderGeometry(p.r + .1, p.r + .2, .34, 32), { color: 0xb8321f, matrix: M4(0, .1, 0), tint: (x, y, z, nx, ny) => ny > .5 ? { color: IVORY } : null }); B.add(new THREE.TorusGeometry(p.r + .1, .08, 8, 32), { color: BRASS, metal: 1, matrix: M4(0, .28, 0, 0, 1, 1, 1, Math.PI / 2) }); for (const r of [.45, .8]) B.add(new THREE.TorusGeometry(r, .03, 6, 32), { color: CORAL, emis: 1.6, matrix: M4(0, .285, 0, 0, 1, 1, .6, Math.PI / 2) }); const m = new THREE.Mesh(B.geometry(), worldMaterial()); m.position.set(p.x, 0, p.z); this.g.add(m); const col = beam(p.r * .8, 3.2, 0xffb27a, .28); col.position.set(p.x, .3, p.z); this.g.add(col); return { m, col, k: 0 }; });
    // 音箱單體
    const cone = new Builder(); cone.add(new THREE.LatheGeometry([[0, .34], [.28, .3], [.34, .1], [.86, .36], [.92, .3]].map(a => new THREE.Vector2(...a)), 32), { color: 0x14191f, tint: (x, y, z) => Math.hypot(x, z) < .3 ? { color: BRASS, metal: .8 } : null }); const cg = cone.geometry(), cm = worldMaterial({ side: THREE.DoubleSide }); this.cones = []; for (const p of this.A.props.filter(p => p.t === 'amp')) for (const z of [-4, 0, 4]) { const m = new THREE.Mesh(cg, cm); m.rotation.z = p.side * Math.PI / 2; m.position.set(p.x - p.side * (p.hx - .28), p.h / 2, p.z + z); this.g.add(m); this.cones.push(m); }
    // 補給
    this.picks = this.A.pickups.map((p, i) => { const B = new Builder(); if (p.k === 'page') { const g = new THREE.PlaneGeometry(.62, .8, 6, 1), a = g.attributes.position; for (let k = 0; k < a.count; k++) a.setZ(k, Math.sin(a.getX(k) * 5) * .06); g.computeVertexNormals(); B.add(g, { color: IVORY, emis: .55 }); for (let k = 0; k < 4; k++) B.add(new THREE.BoxGeometry(.42 - (k === 3 ? .16 : 0), .035, .02), { color: k ? INK : CORAL, matrix: M4(k === 3 ? -.08 : 0, .24 - k * .15, .06) }); } else { B.add(new THREE.SphereGeometry(.2, 16, 12), { color: 0x6fe3b4, emis: .9, matrix: M4(-.14, -.26, 0, 0, 1.25, .9, 1, 0, .4) }); B.add(new THREE.CylinderGeometry(.035, .035, .8, 8), { color: 0x6fe3b4, emis: .9, matrix: M4(.07, .12, 0) }); B.add(new THREE.BoxGeometry(.3, .09, .05), { color: 0x6fe3b4, emis: .9, matrix: M4(.2, .43, 0, 0, 1, 1, 1, 0, -.5) }); }
      const m = new THREE.Mesh(B.geometry(), worldMaterial({ side: THREE.DoubleSide })); m.position.set(p.x, p.y + 1.05, p.z); const c = beam(.5, 1.7, p.k === 'page' ? 0xffe2a0 : 0x6fe3b4, .3); c.position.set(p.x, p.y + .02, p.z); this.g.add(m, c); return { m, c, y: p.y + 1.05, on: true, s: 1 }; });
  }
  buildBackdrop() {
    // 漂浮字母塵埃＋遠方的唱片、五線譜光帶
    const n = this.q.dust, g = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffd9a8, transparent: true, opacity: .0, depthWrite: false }), 1); this.g.add(g); g.visible = false;
    this.ribbon = new THREE.Group(); for (let i = 0; i < 5; i++) { const pts = []; for (let k = 0; k <= 120; k++) { const a = k / 120 * Math.PI * 2; pts.push(new THREE.Vector3(Math.sin(a) * 74, 24 + i * 1.5 + Math.sin(a * 3) * 7 + Math.sin(a * 5 + 1) * 2, Math.cos(a) * 74)); } const l = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 220, .09, 4, true), new THREE.MeshBasicMaterial({ color: 0xffc07a, transparent: true, opacity: .55, fog: false, blending: THREE.AdditiveBlending, depthWrite: false })); this.ribbon.add(l); } this.g.add(this.ribbon);
    const nb = new Builder(); for (let i = 0; i < 34; i++) { const a = i / 34 * Math.PI * 2 + (i % 3) * .05, y = 24 + (i * 7 % 5) * 1.5 + Math.sin(a * 3) * 7 + Math.sin(a * 5 + 1) * 2, x = Math.sin(a) * 74, z = Math.cos(a) * 74, up = i % 2 ? 1 : -1; nb.add(new THREE.SphereGeometry(.95, 12, 8), { color: 0xffd9a0, emis: 1.5, matrix: M4(x, y, z, a, 1.3, .9, .5, 0, .4) }); nb.add(new THREE.BoxGeometry(.18, 5, .18), { color: 0xffd9a0, emis: 1.5, matrix: M4(x + Math.cos(a) * up * 1.05, y + up * 2.4, z - Math.sin(a) * up * 1.05, a) }); } const nm = new THREE.Mesh(nb.geometry(), worldMaterial({ fog: false })); this.ribbon.add(nm);
    // 巨大留聲機喇叭（遠景地標）
    const hb = new Builder(), prof = [[.5, 0], [.7, 4], [1.2, 8], [2.6, 12], [5.6, 15.5], [9.5, 17.2], [10.2, 17]].map(a => new THREE.Vector2(...a)), hg = new THREE.LatheGeometry(prof, 48), hp = hg.attributes.position; for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i), a = Math.atan2(z, x), k = 1 + Math.abs(Math.cos(a * 4)) * .13 * Math.min(1, y / 14); hp.setXYZ(i, x * k, y, z * k); } hg.computeVertexNormals(); hb.add(hg, { color: BRASS, metal: 1 }); const horn = new THREE.Mesh(hb.geometry(), worldMaterial({ side: THREE.DoubleSide, fog: false })); horn.position.set(34, -9, -44); horn.rotation.set(.75, .5, -.35); horn.scale.setScalar(1.25); this.g.add(horn);
  }
  buildStorm() {
    this.beacons = this.A.beacons.map((b, i) => { const g = new THREE.Group(); g.position.set(b.x, 0, b.z); const col = beam(STORM.r, 13, 0xffffff, .5), ring = new THREE.Mesh(new THREE.RingGeometry(STORM.r - .16, STORM.r, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .06; const s = textSprite(512, 170); s.position.y = 3.6; g.add(col, ring, s); g.visible = false; this.g.add(g); return { g, col, ring, s, state: 0 }; });
    this.sign = textSprite(1024, 256); this.sign.position.set(0, 8.4, 0); this.sign.visible = false; this.g.add(this.sign);
  }
  stormStart(e) {
    const HUE = [0xff8a5c, 0x4fd6d0, 0xf7c548, 0xc79bff]; this.storm = { t: 0 };
    this.beacons.forEach((b, i) => { b.g.visible = true; b.dead = 0; b.col.material.uniforms.c.value.set(HUE[i]); b.ring.material.color.set(HUE[i]); b.hue = HUE[i]; b.txt = e.o[i]; this.paintBeacon(b, '#fff6e2', '#12202b', HUE[i]); });
    this.sign.visible = true; this.sign.userData.draw((g, w, h) => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.fillStyle = '#fff3da'; g.strokeStyle = 'rgba(12,20,32,.85)'; const f = '900 $px Lexend, "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif'; fitFont(g, e.p, w - 80, 120, f); g.lineWidth = 22; g.strokeText(e.p, w / 2, h / 2); g.fillText(e.p, w / 2, h / 2); });
  }
  paintBeacon(b, bg, fg, edge) { b.s.userData.draw((g, w, h) => { rr(g, 14, 14, w - 28, h - 28, 34); g.fillStyle = bg; g.fill(); g.lineWidth = 12; g.strokeStyle = '#' + new THREE.Color(edge).getHexString(); g.stroke(); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; fitFont(g, b.txt, w - 90, 84, '700 $px Lexend, "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif'); g.fillText(b.txt, w / 2, h / 2 + 5); }); }
  stormEnd(a) { this.beacons.forEach((b, i) => { if (i === a) { this.paintBeacon(b, '#e9b44c', '#12202b', 0xfff3da); b.dead = 2.4; } else b.dead = .3; }); this.sign.visible = false; this.storm = null; }
  hitPad(x, z) { let k = 0, d = 1e9; this.A.pads.forEach((p, i) => { const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < d) { d = q; k = i; } }); this.pads[k].k = 1; }
  update(dt, cam, feet, beat, level) {
    this.t += dt; const t = this.t; shared.uTime.value = t; shared.uBeat.value = beat; shared.uLevel.value = level;
    for (const k of this.keys) { let on = 0; for (const f of feet) if (Math.abs(f.x - k.p.x) < k.p.hx && Math.abs(f.z - k.p.z) < k.p.hz && Math.abs(f.y - k.p.h) < .3) on = 1; k.d += (on - k.d) * Math.min(1, 14 * dt); k.m.position.y = -k.d * .09; if (on && !k.was && this.onKey) this.onKey(k.p.i); k.was = on; }
    for (const p of this.pads) { p.k = Math.max(0, p.k - dt * 3); p.m.scale.set(1 + p.k * .12, 1 - p.k * .5 * Math.sin(p.k * 9), 1 + p.k * .12); p.col.material.uniforms.a.value = .22 + p.k * .8 + beat * .1; }
    this.cones.forEach((c, i) => { c.scale.y = 1 + beat * .32 * (i % 3 === 1 ? 1 : .6); });
    this.picks.forEach((p, i) => { p.s += ((p.on ? 1 : 0) - p.s) * Math.min(1, 8 * dt); p.m.visible = p.c.visible = p.s > .02; p.m.scale.setScalar(p.s); p.m.rotation.y = t * 1.6 + i; p.m.position.y = p.y + Math.sin(t * 2.2 + i) * .1; p.c.material.uniforms.a.value = .28 * p.s; });
    this.ribbon.rotation.y = t * .012;
    for (const b of this.beacons) if (b.g.visible) { if (b.dead > 0) { b.dead -= dt; if (b.dead <= 0) { b.g.visible = false; continue; } } const d = cam.position.distanceTo(b.g.position), s = Math.max(2.6, Math.min(5.2, d * .19)); b.s.scale.set(s, s * .332, 1); b.s.position.y = 3 + s * .2 + Math.sin(t * 2) * .08; b.col.material.uniforms.a.value = .42 + beat * .2; b.ring.material.opacity = .6 + beat * .4; }
    if (this.sign.visible) { const s = Math.max(9, cam.position.distanceTo(this.sign.position) * .42); this.sign.scale.set(s, s / 4, 1); }
  }
  dispose() { this.scene.remove(this.g); this.g.traverse(o => { if (o.geometry && !cacheHas(o.geometry)) o.geometry.dispose(); if (o.material) { for (const m of [].concat(o.material)) { if (m.map) m.map.dispose(); m.dispose(); } } }); if (this.sun.shadow.map) this.sun.shadow.map.dispose(); }
}
const cacheHas = g => [...cache.values()].includes(g);
export function beam(r, h, color, a) { const g = new THREE.CylinderGeometry(r, r, h, 28, 1, true); g.translate(0, h / 2, 0); return new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) }, a: { value: a }, h: { value: h }, uTime: shared.uTime }, vertexShader: 'varying float vy;varying float va;uniform float h;void main(){vy=position.y/h;va=atan(position.x,position.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float vy;varying float va;uniform vec3 c;uniform float a;uniform float uTime;void main(){float s=.65+.35*sin(va*9.+uTime*1.3+vy*7.);float k=pow(1.-vy,1.7)*s*smoothstep(0.,.015,vy+.01);gl_FragColor=vec4(c*k*a*1.6,1.);}' })); }
