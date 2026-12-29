// 模型工具：用圓潤的小零件拼出家具和食材，最後依材質合併成少少幾個 mesh（省效能）
import * as THREE from 'three';
import { MAT } from './materials.js';

const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const V = (x, y) => new THREE.Vector2(x, y);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _c = new THREE.Color(), _c2 = new THREE.Color();

// 圓角方塊：平的地方一片、圓角才細分
export function rboxGeo(w, h, d, r, seg = 3) {
  r = Math.min(r, w / 2, h / 2, d / 2); const key = `rb${[w, h, d, r].map((x) => x.toFixed(3))},${seg}`;
  return memo(key, () => {
    const n = seg * 2 + 2, pos = [], nor = [], idx = [];
    const line = (half) => { const a = []; for (let i = 0; i <= seg; i++) a.push([-(half - r), -Math.cos((i / seg) * Math.PI / 2), i]); for (let i = 0; i <= seg; i++) a.push([half - r, Math.sin((i / seg) * Math.PI / 2), i]); return a; };
    const faces = [[0, 1, 2, 1], [0, 1, 2, -1], [2, 1, 0, 1], [2, 1, 0, -1], [0, 2, 1, 1], [0, 2, 1, -1]], H = [w / 2, h / 2, d / 2];
    for (const [a, b, c, sgn] of faces) {
      const A = line(H[a]), B = line(H[b]), base = pos.length / 3;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const v = [0, 0, 0], ca = [0, 0, 0]; v[a] = A[i][1]; v[b] = B[j][1]; ca[a] = A[i][0]; ca[b] = B[j][0]; ca[c] = sgn * (H[c] - r);
        // 立方體投影成圓角
        const ta = Math.tan((Math.asin(Math.max(-1, Math.min(1, A[i][1])))) / 2) * 1, tb = Math.tan((Math.asin(Math.max(-1, Math.min(1, B[j][1])))) / 2) * 1;
        const nv = [0, 0, 0]; nv[a] = ta; nv[b] = tb; nv[c] = sgn; const L = Math.hypot(...nv); nv.forEach((x, k) => { nv[k] = x / L; });
        pos.push(ca[0] + nv[0] * r, ca[1] + nv[1] * r, ca[2] + nv[2] * r); nor.push(...nv);
      }
      const e = [0, 0, 0], f = [0, 0, 0]; e[a] = 1; f[b] = 1; const cr = e[(c + 1) % 3] * f[(c + 2) % 3] - e[(c + 2) % 3] * f[(c + 1) % 3];
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const p = base + j * n + i, q = p + 1, s = p + n, t = s + 1; if (cr * sgn > 0) idx.push(p, q, t, p, t, s); else idx.push(p, t, q, p, s, t); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
  });
}
export const sphereGeo = (s = 20) => memo('sp' + s, () => new THREE.SphereGeometry(1, s, Math.max(8, Math.round(s * 0.7))));
export const latheGeo = (pts, seg = 24, a0 = 0, a = Math.PI * 2) => memo('la' + pts.flat().map((x) => x.toFixed(3)) + seg + a0 + a, () => new THREE.LatheGeometry(pts.map((p) => V(p[0], p[1])), seg, a0, a));
// 圓角圓柱：r1 下、r2 上
export function cylGeo(r1, r2, h, b = 0.02, seg = 24) {
  b = Math.min(b, h / 2, Math.max(r1, 0.001), Math.max(r2, 0.001)); const p = [[0, 0]];
  for (let i = 0; i <= 3; i++) { const a = -Math.PI / 2 + (i / 3) * Math.PI / 2; p.push([r1 - b + Math.cos(a) * b, b + Math.sin(a) * b]); }
  for (let i = 0; i <= 3; i++) { const a = (i / 3) * Math.PI / 2; p.push([r2 - b + Math.cos(a) * b, h - b + Math.sin(a) * b]); }
  p.push([0, h]); return latheGeo(p, seg);
}
export const torusGeo = (R, r, a = Math.PI * 2, s = 24, t = 8) => memo(`to${R},${r},${a},${s},${t}`, () => new THREE.TorusGeometry(R, r, t, s, a));
export const tubeGeo = (pts, r, seg = 20, rad = 7, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed), seg, r, rad, closed);
export function extrudeGeo(shape, depth, bevel = 0.01, seg = 10) { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: seg }); g.translate(0, 0, -depth / 2); return g; }
export const planeGeo = (w, h, sx = 1, sy = 1) => memo(`pl${w},${h},${sx},${sy}`, () => new THREE.PlaneGeometry(w, h, sx, sy));

export class Kit {
  constructor() { this.b = {}; this.stack = [new THREE.Matrix4()]; }
  get top() { return this.stack[this.stack.length - 1]; }
  // 群組位移：kit.at([x,y,z],[rx,ry,rz],s, ()=>{...})
  at(p, r, s, fn) { if (typeof r === 'function') { fn = r; r = null; s = 1; } else if (typeof s === 'function') { fn = s; s = 1; } _q.setFromEuler(_e.set(...(r || [0, 0, 0]))); const m = new THREE.Matrix4().compose(_p.set(...p), _q, typeof s === 'number' ? _s.set(s, s, s) : _s.set(...s)); this.stack.push(this.top.clone().multiply(m)); fn(this); this.stack.pop(); return this; }
  add(geo, col, pos = [0, 0, 0], rot = null, scl = 1, mat = 'clay') {
    const B = (this.b[mat] ||= { p: [], n: [], c: [], c2: [], i: [] });
    _q.setFromEuler(_e.set(...(rot || [0, 0, 0]))); _m.compose(_p.set(...pos), _q, typeof scl === 'number' ? _s.set(scl, scl, scl) : _s.set(...scl)).premultiply(this.top); _n.getNormalMatrix(_m);
    const P = geo.attributes.position, N = geo.attributes.normal, base = B.p.length / 3, flip = _m.determinant() < 0; let ax = 1, lo = 0, hi = 1, fn = null, cook = null;
    if (col?.isColor) col = '#' + col.getHexString();
    if (typeof col === 'function') fn = col;
    else if (typeof col === 'object') { cook = col.cook ? new THREE.Color(col.cook) : null; if (col.fn) fn = col.fn; else { _c.set(col.a || col.c); _c2.set(col.b || col.a || col.c); ax = { x: 0, y: 1, z: 2 }[col.axis || 'y']; geo.computeBoundingBox(); lo = geo.boundingBox.min.getComponent(ax); hi = geo.boundingBox.max.getComponent(ax); } } else { _c.set(col); _c2.copy(_c); }
    const t = new THREE.Color(), t2 = new THREE.Color();
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i);
      if (fn) { const r = fn(_v.x, _v.y, _v.z, i); if (Array.isArray(r)) { t.set(r[0]); t2.set(r[1]); } else { r.isColor ? t.copy(r) : t.set(r); t2.copy(cook || t); } } else { t.copy(_c).lerp(_c2, hi > lo ? (_v.getComponent(ax) - lo) / (hi - lo) : 0); t2.copy(cook || t); }
      _v.applyMatrix4(_m); B.p.push(_v.x, _v.y, _v.z); _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize(); B.n.push(_v.x, _v.y, _v.z); B.c.push(t.r, t.g, t.b); B.c2.push(t2.r, t2.g, t2.b);
    }
    const I = geo.index; if (I) for (let i = 0; i < I.count; i += 3) { const a = I.getX(i) + base, b = I.getX(i + 1) + base, c = I.getX(i + 2) + base; flip ? B.i.push(a, c, b) : B.i.push(a, b, c); } else for (let i = 0; i < P.count; i += 3) flip ? B.i.push(base + i, base + i + 2, base + i + 1) : B.i.push(base + i, base + i + 1, base + i + 2);
    return this;
  }
  box(w, h, d, r, col, pos, rot, mat, seg) { return this.add(rboxGeo(w, h, d, r, seg ?? (r > 0.05 ? 3 : 2)), col, pos, rot, 1, mat); }
  ball(r, col, pos, scl = [1, 1, 1], rot, mat, seg = 18) { return this.add(sphereGeo(seg), col, pos, rot, (typeof scl === 'number' ? [scl, scl, scl] : scl).map((s) => s * r), mat); }
  cyl(r1, r2, h, col, pos, rot, mat, b = 0.02, seg = 24) { return this.add(cylGeo(r1, r2, h, b, seg), col, pos, rot, 1, mat); }
  lathe(pts, col, pos, rot, mat, seg = 24, scl = 1) { return this.add(latheGeo(pts, seg), col, pos, rot, scl, mat); }
  tube(pts, r, col, pos, rot, mat, seg = 18, rad = 7) { return this.add(tubeGeo(pts, r, seg, rad), col, pos, rot, 1, mat); }
  torus(R, r, col, pos, rot, mat, a = Math.PI * 2, s = 24) { return this.add(torusGeo(R, r, a, s), col, pos, rot, 1, mat); }
  extrude(shape, depth, col, pos, rot, mat, bevel = 0.01) { return this.add(extrudeGeo(shape, depth, bevel), col, pos, rot, 1, mat); }
  // ground：越靠近地板越暗一點（假的環境遮蔽）
  geos({ ground = 0 } = {}) {
    const out = {};
    for (const k in this.b) {
      const B = this.b[k], g = new THREE.BufferGeometry();
      if (ground && k !== 'glow') for (let i = 0; i < B.p.length; i += 3) { const y = B.p[i + 1], ny = B.n[i + 1], q = Math.max(0, Math.min(1, y / ground)); const f = (0.74 + 0.26 * q * (2 - q)) * (ny < -0.4 ? 0.8 : 1); B.c[i] *= f; B.c[i + 1] *= f * 0.985; B.c[i + 2] *= f; }
      g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(B.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(B.c, 3));
      if (k.startsWith('food')) g.setAttribute('color2', new THREE.Float32BufferAttribute(B.c2, 3));
      g.setIndex(B.i); g.computeBoundingSphere(); out[k] = g;
    }
    return out;
  }
  build({ shadow = true, receive = true, ground = 0, mats = {} } = {}) {
    const G = new THREE.Group(), gs = this.geos({ ground });
    for (const k in gs) { const m = new THREE.Mesh(gs[k], mats[k] || MAT[k]); m.castShadow = shadow && k !== 'glass' && k !== 'glow'; m.receiveShadow = receive && k !== 'glow'; if (k === 'glass') m.renderOrder = 5; G.add(m); }
    return G;
  }
  // 全部合成一個幾何體（食材小塊用，給 InstancedMesh）
  single() {
    const o = { p: [], n: [], c: [], c2: [], i: [] };
    for (const k in this.b) { const B = this.b[k], base = o.p.length / 3; for (const a of ['p', 'n', 'c', 'c2']) for (const x of B[a]) o[a].push(x); for (const x of B.i) o.i.push(x + base); }
    this.b = { food: o }; return this.geos().food;
  }
}
export const kit = (f, o) => { const k = new Kit(); f(k); return k.build(o); };
export const heartShape = (s = 1) => { const h = new THREE.Shape(); h.moveTo(0, -0.5 * s); h.bezierCurveTo(-0.75 * s, 0, -0.5 * s, 0.6 * s, 0, 0.25 * s); h.bezierCurveTo(0.5 * s, 0.6 * s, 0.75 * s, 0, 0, -0.5 * s); return h; };
export const starShape = (R = 1, r = 0.55, n = 5) => { const s = new THREE.Shape(); for (let i = 0; i <= n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 + Math.PI / 2, q = i % 2 ? r : R; i ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(Math.cos(a) * q, Math.sin(a) * q); } return s; };
export const rrShape = (w, h, r) => { const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };
export function disposeTree(o) { o.traverse((x) => { if (x.geometry && !x.userData.shared) x.geometry.dispose(); if (x.material?.userData?.own) x.material.dispose(); }); o.removeFromParent(); }
