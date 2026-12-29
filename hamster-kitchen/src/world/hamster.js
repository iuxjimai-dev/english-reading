// 倉鼠：用距離場捏出圓滾滾的身體，加上表情、動作、衣服和配件
import * as THREE from 'three';
import { sdfMesh, recolor, sSph, sEll, sCap, sMin, sMax } from '../engine/sdf.js';
import { MAT, furShellMat } from '../engine/materials.js';
import { Kit, kit, heartShape, starShape, rboxGeo } from '../engine/kit.js';
import { clamp, lerp, damp, smooth, rnd, pick } from '../core/util.js';

const NECK = 0.56;
const body = (x, y, z) => { const ax = Math.abs(x); let d = sEll(x, y, z, [0, 0.37, -0.01], [0.285, 0.33, 0.265]); d = sMin(d, sEll(x, y, z, [0, 0.27, 0.05], [0.325, 0.245, 0.285]), 0.16); d = sMin(d, sEll(ax, y, z, [0.17, 0.14, 0.09], [0.15, 0.13, 0.17]), 0.1); d = sMin(d, sSph(x, y, z, [0, 0.17, -0.31], 0.062), 0.07); return d; };
const head = (x, y, z) => { const ax = Math.abs(x); let d = sEll(x, y, z, [0, 0.25, 0], [0.365, 0.315, 0.325]); d = sMin(d, sEll(ax, y, z, [0.2, 0.13, 0.115], [0.2, 0.165, 0.19]), 0.13); d = sMin(d, sEll(x, y, z, [0, 0.135, 0.265], [0.125, 0.085, 0.085]), 0.1); return d; };
const earC = [0.235, 0.505, -0.02];
const ear = (x, y, z) => { const a = -0.42, X = (x - earC[0]) * Math.cos(a) - (y - earC[1]) * Math.sin(a), Y = (x - earC[0]) * Math.sin(a) + (y - earC[1]) * Math.cos(a), Z = z - earC[2]; return sMax(sEll(X, Y, Z, [0, 0.03, 0], [0.115, 0.125, 0.055]), -sEll(X, Y, Z, [0, 0.035, 0.055], [0.083, 0.092, 0.052]), 0.02); };
const headAll = (x, y, z) => head(x, y, z);
export const surfZ = (f, x, y, z0 = 0.6) => { let z = z0; for (let i = 0; i < 60; i++) { const d = f(x, y, z); if (d < 0.0006) break; z -= d * 0.8; } return z; };

// ── 毛色 ──
const C = (h) => new THREE.Color(h);
const mix = (a, b, t) => a.clone().lerp(b, clamp(t));
export const FURS = {
  golden: { a: '#eab176', b: '#fff4e3', name: '金黃' }, cream: { a: '#f6dcae', b: '#fffaf0', name: '奶油' }, gray: { a: '#a5a0ab', b: '#fbf8f7', stripe: '#5d5763', name: '灰條紋' }, white: { a: '#fffdfa', b: '#ffffff', name: '雪白' }, cinnamon: { a: '#d08050', b: '#ffeedd', name: '肉桂' },
  choco: { a: '#80563f', b: '#efd8c0', name: '巧克力' }, panda: { a: '#4a434c', b: '#fffdf8', panda: 1, name: '熊貓' }, robo: { a: '#d9b07a', b: '#fffaf2', brow: 1, name: '沙漠' }, lilac: { a: '#c4b0dd', b: '#fbf6ff', name: '薰衣草' }, sable: { a: '#6d6470', b: '#d8cfd2', name: '煙燻' }, calico: { a: '#e8a05c', b: '#fffaf2', patch: '#7a5a4c', name: '三花' }, mint: { a: '#a9d8c4', b: '#f6fffa', name: '薄荷' }, pink: { a: '#f5b8c6', b: '#fff6f7', name: '櫻花' }, star: { a: '#5b6bb0', b: '#e6ecff', stripe: '#39437c', name: '星空' },
};
const wob = (x, y, z) => Math.sin(x * 23 + y * 9) * Math.sin(y * 19 + z * 13) * 0.02;
function headColor(F) {
  const a = C(F.a), b = C(F.b), pk = C('#ffb3b6'), st = C(F.stripe || F.a), pa = C(F.patch || F.a);
  return (x, y, z) => {
    const ax = Math.abs(x), w = wob(x, y, z);
    let t = smooth(0.235, 0.12, Math.hypot(x * 0.85, (y - 0.1) * 1.05, (z - 0.27) * 0.9) + w); // 口鼻白白的
    t = Math.max(t, smooth(0.13, 0.03, y + w - 0.02) * 0.95, smooth(0.075, 0.02, ax + w) * smooth(0.12, 0.3, z) * smooth(0.48, 0.3, y) * 0.8);
    t = Math.max(t, smooth(0.17, 0.09, Math.hypot(ax - 0.25, y - 0.1, z - 0.2)) * 0.8);
    let c;
    if (F.panda) { c = b.clone(); const e = smooth(0.12, 0.085, Math.hypot(ax - 0.155, (y - 0.245) * 1.0, z - 0.29) + w); c.lerp(a, e); c.lerp(a, smooth(-0.12, -0.2, z + w)); } else c = mix(a, b, t);
    if (F.stripe) c.lerp(st, smooth(0.07, 0.03, ax + w) * smooth(0.06, -0.06, z - 0.12) * 0.85);
    if (F.patch) { c.lerp(pa, smooth(0.2, 0.14, Math.hypot(x - 0.24, y - 0.4, z - 0.02) + w)); c.lerp(b, smooth(0.17, 0.12, Math.hypot(x + 0.22, y - 0.42, z + 0.05) + w)); }
    if (F.brow) c.lerp(b, smooth(0.055, 0.03, Math.hypot(ax - 0.15, (y - 0.335) * 1.4, z - 0.27)));
    c.lerp(pk, smooth(0.105, 0.03, Math.hypot(ax - 0.265, y - 0.135, z - 0.215)) * 0.62); // 腮紅
    return c;
  };
}
function bodyColor(F) {
  const a = C(F.a), b = C(F.b), st = C(F.stripe || F.a), pa = C(F.patch || F.a);
  return (x, y, z) => { const w = wob(x, y, z); let t = smooth(-0.02, 0.13, z + w + (0.32 - Math.abs(y - 0.3)) * 0.12) * smooth(0.27, 0.17, Math.abs(x) + w); let c = F.panda ? mix(b, a, smooth(0.4, 0.47, y + w)) : mix(a, b, t); if (F.stripe) c.lerp(st, smooth(0.065, 0.025, Math.abs(x) + w) * smooth(-0.04, -0.14, z) * 0.85); if (F.patch) c.lerp(pa, smooth(0.2, 0.13, Math.hypot(x + 0.2, y - 0.38, z + 0.16) + w)); if (z < -0.31 && y < 0.25) c.lerp(C('#ffc4c0'), 0.5); return c; };
}
const earColor = (F) => { const a = C(F.panda || F.stripe ? F.stripe || F.a : F.a).lerp(C('#fff'), 0.05), p = C('#ffb7b9'); return (x, y, z, nx, ny, nz) => (nz > 0.25 && Math.hypot(x - earC[0], y - earC[1] - 0.03) < 0.088 ? p : a); };

let base = null;
const furCache = new Map();
function join(gs) { const P = [], N = [], K = [], I = []; for (const g of gs) { const b = P.length / 3; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); K.push(...g.attributes.color.array); for (const i of g.index.array) I.push(i + b); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); return g; }
function mirror(g) { const m = g.clone(), P = m.attributes.position, N = m.attributes.normal; for (let i = 0; i < P.count; i++) { P.setX(i, -P.getX(i)); N.setX(i, -N.getX(i)); } const I = Array.from(m.index.array); for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]]; m.setIndex(I); return m; }
export function prepHamster() {
  if (base) return base; base = {};
  base.body = sdfMesh(body, [-0.42, -0.04, -0.46], [0.42, 0.8, 0.44], 0.03);
  base.head = sdfMesh(headAll, [-0.5, -0.14, -0.42], [0.5, 0.66, 0.46], 0.028);
  base.ear = sdfMesh(ear, [0.06, 0.34, -0.12], [0.42, 0.7, 0.1], 0.0165);
  const pawC = (F) => (x, y, z) => (y < -0.145 ? '#ffc7bf' : F);
  base.arm = sdfMesh((x, y, z) => sMin(sCap(x, y, z, [0, 0, 0], [0, -0.15, 0.05], 0.075, 0.056), sSph(x, y, z, [0, -0.175, 0.062], 0.054), 0.03), [-0.12, -0.27, -0.12], [0.12, 0.12, 0.16], 0.021);
  base.foot = sdfMesh((x, y, z) => { let d = sEll(x, y, z, [0, 0.045, 0.02], [0.078, 0.045, 0.125]); for (const i of [-1, 0, 1]) d = sMin(d, sSph(x, y, z, [i * 0.043, 0.04, 0.125], 0.033), 0.02); return d; }, [-0.13, -0.03, -0.14], [0.13, 0.13, 0.2], 0.02, () => '#ffc0b8');
  base.pawC = pawC; return base;
}
function furGeo(k) {
  if (furCache.has(k)) return furCache.get(k); prepHamster(); const F = FURS[k];
  const e = recolor(base.ear, earColor(F)), h = join([recolor(base.head, headColor(F)), e, mirror(e)]), P = h.attributes.position, N = h.attributes.normal, puff = new Float32Array(P.count * 3), flop = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), s = Math.sign(x), q = Math.exp(-(((Math.abs(x) - 0.24) / 0.14) ** 2 + ((y - 0.1) / 0.14) ** 2 + ((z - 0.13) / 0.18) ** 2)); // 腮幫子鼓起來
    puff[i * 3] = s * q * 0.15; puff[i * 3 + 1] = q * -0.012; puff[i * 3 + 2] = q * 0.06;
    const t = smooth(0.46, 0.62, y) * (Math.abs(x) > 0.1 ? 1 : 0); flop[i * 3] = s * t * 0.07; flop[i * 3 + 1] = -t * 0.09; flop[i * 3 + 2] = -t * 0.06;
  }
  h.morphAttributes.position = [new THREE.Float32BufferAttribute(puff, 3), new THREE.Float32BufferAttribute(flop, 3)]; h.morphTargetsRelative = true; h.computeBoundingSphere();
  const armC = C(F.panda ? F.a : F.a), pk = C('#ffc7bf'); const r = { head: h, body: recolor(base.body, bodyColor(F)), arm: recolor(base.arm, (x, y) => mix(armC, pk, smooth(-0.13, -0.165, y))), foot: base.foot };
  furCache.set(k, r); return r;
}

// ── 五官（共用幾何）──
let faceG = null;
function face() {
  if (faceG) return faceG; const ez = surfZ(head, 0.152, 0.235), my = 0.142, mz = surfZ(head, 0, my) + 0.016, o = {};
  const g = (f) => { const k = new Kit(); f(k); return k.build({ shadow: false, receive: false }).children[0].geometry; };
  const at = (f) => (k) => { for (const s of [-1, 1]) f(k, s); };
  o.eyeP = [0.152, 0.235, ez]; const EB = '#1d1518';
  o.open = g(at((k, s) => { k.ball(0.062, { a: '#0d0a0c', b: '#3a2523' }, [s * 0.152, 0, 0], [0.9, 1.08, 0.62], null, 'gloss'); k.ball(0.019, '#ffffff', [s * 0.152 + 0.018, 0.027, 0.033], [1, 1.1, 0.5], null, 'gloss', 10); k.ball(0.009, '#e8dcff', [s * 0.152 - 0.02, -0.022, 0.034], [1, 1, 0.5], null, 'gloss', 8); }));
  const arc = (k, s, up, w = 0.048) => k.tube([[s * 0.152 - w, up ? -0.012 : 0.012, 0.004], [s * 0.152 - w * 0.5, up ? 0.018 : -0.014, 0.018], [s * 0.152 + w * 0.5, up ? 0.018 : -0.014, 0.018], [s * 0.152 + w, up ? -0.012 : 0.012, 0.004]], 0.0105, EB, null || [0, 0, 0], null, 'gloss', 10, 6);
  o.happy = g(at((k, s) => arc(k, s, true))); o.closed = g(at((k, s) => arc(k, s, false)));
  o.squint = g(at((k, s) => { k.tube([[s * 0.19, 0.034, 0.0], [s * 0.125, 0, 0.026], [s * 0.19, -0.034, 0.0]], 0.0105, EB, [0, 0, 0], null, 'gloss', 8, 6); }));
  o.star = g(at((k, s) => { k.ball(0.066, '#1a1216', [s * 0.152, 0, 0], [0.92, 1.1, 0.6], null, 'gloss'); k.extrude(starShape(0.034, 0.015), 0.006, '#ffe27a', [s * 0.152, 0.006, 0.043], null, 'gloss', 0.003); }));
  const m = (f) => g((k) => { k.ball(0.026, '#ff9aa2', [0, my + 0.046, mz + 0.012], [1.25, 0.85, 0.8], null, 'gloss', 12); f(k); });
  const w = (p, r = 0.0095) => (k) => k.tube(p, r, '#6b2f34', [0, my, mz + 0.012], null, 'gloss', 14, 6);
  o.smile = m((k) => { w([[-0.058, 0.008, -0.012], [-0.045, -0.008, -0.002], [-0.024, -0.013, 0.008], [-0.006, -0.003, 0.013], [0, 0.004, 0.014], [0.006, -0.003, 0.013], [0.024, -0.013, 0.008], [0.045, -0.008, -0.002], [0.058, 0.008, -0.012]])(k); k.box(0.026, 0.03, 0.012, 0.005, '#fffdf4', [0, my - 0.022, mz + 0.012], null, 'gloss'); });
  o.big = m((k) => { k.ball(0.05, '#8f2f3b', [0, my - 0.022, mz - 0.008], [1.1, 0.92, 0.45], null, 'gloss'); k.ball(0.031, '#ff8f97', [0, my - 0.043, mz + 0.002], [1.1, 0.6, 0.5], null, 'gloss', 10); k.box(0.03, 0.024, 0.014, 0.005, '#fffdf4', [0, my + 0.008, mz + 0.012], null, 'gloss'); });
  o.o = m((k) => k.ball(0.024, '#8f2f3b', [0, my - 0.016, mz - 0.002], [1, 1.2, 0.5], null, 'gloss', 10));
  o.frown = m(w([[-0.042, -0.026, -0.008], [-0.02, -0.006, 0.006], [0.02, -0.006, 0.006], [0.042, -0.026, -0.008]]));
  o.wavy = m(w([[-0.055, -0.014, -0.012], [-0.03, 0.002, 0.004], [-0.008, -0.02, 0.008], [0.016, 0.002, 0.008], [0.036, -0.018, 0], [0.055, -0.004, -0.012]]));
  o.chew = m(w([[-0.024, -0.012, 0.002], [0, -0.003, 0.01], [0.024, -0.012, 0.002]]));
  o.wh = g(at((k, s) => { for (const i of [0, 1, 2]) k.tube([[s * 0.16, 0.12 - i * 0.026, 0.3], [s * 0.3, 0.135 - i * 0.045, 0.31], [s * 0.42, 0.128 - i * 0.066, 0.26]], 0.0032, '#fffaf5', [0, 0, 0], null, 'satin', 6, 4); }));
  o.browA = g(at((k, s) => k.tube([[s * 0.11, 0.0, 0.0], [s * 0.15, 0.014, 0.002], [s * 0.19, 0.0, -0.014]], 0.0085, '#6b4a3c', [0, 0.34, surfZ(head, 0.15, 0.34) + 0.006], null, 'satin', 8, 5)));
  o.browS = g(at((k, s) => k.tube([[s * 0.1, 0.022, 0.002], [s * 0.15, 0.006, 0.002], [s * 0.195, -0.02, -0.018]], 0.0085, '#6b4a3c', [0, 0.345, surfZ(head, 0.15, 0.345) + 0.006], null, 'satin', 8, 5)));
  return (faceG = o);
}

// ── 衣服：沿著身體表面長出來 ──
const outfitCache = new Map();
const off = (d) => (x, y, z) => body(x, y, z) - d;
function shellG(region, t, col, step = 0.0135) { const o = off(t), f = (x, y, z) => sMax(o(x, y, z), region(x, y, z), 0.014); return sdfMesh(f, [-0.46, -0.02, -0.46], [0.46, 0.66, 0.46], step, col, 1.35); }
const OUTFITS = {
  apron: (c, c2) => { const front = (x, y, z) => Math.max(-(z + 0.03 - Math.max(0, Math.abs(x) - 0.2) * 0.2), y - 0.33 - 0.115 * (1 - smooth(0.125, 0.185, Math.abs(x))), 0.09 - y); return [shellG(front, 0.024, (x, y) => (y < 0.135 ? c2 : c)), shellG((x, y, z) => Math.max(Math.hypot(x, (y - 0.235) * 1.12) - 0.088, y - 0.285, -z), 0.036, () => c2), shellG((x, y, z) => Math.abs(y - 0.33) - 0.024, 0.018, () => c2)]; },
  sweater: (c, c2) => [shellG((x, y, z) => Math.max(0.15 - y, y - 0.56), 0.022, (x, y, z) => (y > 0.5 || y < 0.19 ? c2 : Math.sin(y * 74) > 0.55 ? c2 : c))],
  vest: (c, c2) => [shellG((x, y, z) => Math.max(0.17 - y, y - 0.54, z > 0 ? 0.06 + (0.5 - y) * 0.13 - Math.abs(x) : -1), 0.024, (x, y, z) => (z > 0 && Math.abs(x) < 0.115 ? c2 : c))],
  dress: (c, c2) => [sdfMesh((x, y, z) => sMax(sMin(off(0.022)(x, y, z), sMax(Math.hypot(x, z) - (0.42 - (y - 0.09) * 0.42) - 0.018 * Math.sin(Math.atan2(z, x) * 11) * smooth(0.36, 0.1, y), Math.max(0.09 - y, y - 0.36), 0.02), 0.05), Math.max(0.09 - y, y - 0.53), 0.02), [-0.5, 0.02, -0.5], [0.5, 0.62, 0.5], 0.028, (x, y, z) => (y < 0.13 || y > 0.48 ? c2 : Math.sin(x * 34) * Math.sin(y * 34 + 1) * Math.sin(z * 34) > 0.52 ? c2 : c))],
  suit: (c, c2) => [shellG((x, y, z) => Math.max(0.1 - y, y - 0.55), 0.024, (x, y, z) => (z > 0.1 && Math.abs(x) < 0.05 + (y - 0.3) * 0.32 && y > 0.3 ? '#fffdf8' : z > 0.2 && Math.abs(x) < 0.018 && Math.sin(y * 60) > 0.6 ? c2 : c))],
};
function outfitGeo(k, c, c2) { const key = k + c + c2; if (!outfitCache.has(key)) outfitCache.set(key, join(OUTFITS[k](c, c2))); return outfitCache.get(key); }

// ── 配件（帽子、圍巾、眼鏡……）y=0 是頭頂 ──
const HT = 0.553;
export const ACC = {
  chef: (k, c = '#fffdfa') => { k.at([0, HT - 0.055, -0.02], [-0.1, 0, 0], () => { k.cyl(0.2, 0.215, 0.13, '#c9b2e6', [0, 0, 0], null, 'clay', 0.02); k.cyl(0.196, 0.212, 0.1, c, [0, 0.05, 0]); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; k.ball(0.125, c, [Math.cos(a) * 0.15, 0.245, Math.sin(a) * 0.15], [1, 0.95, 1], null, 'clay', 12); } k.ball(0.19, c, [0, 0.27, 0], [1, 0.75, 1]); }); },
  beret: (k, c = '#c9566b') => k.at([0.05, HT - 0.02, -0.02], [-0.1, 0, -0.22], () => { k.ball(0.25, c, [0, 0.03, 0], [1, 0.36, 1]); k.cyl(0.014, 0.01, 0.07, c, [0, 0.1, 0]); }),
  bow: (k, c = '#f58fb0') => k.at([0.17, HT - 0.02, 0.1], [0, 0.3, -0.35], () => { for (const s of [-1, 1]) k.ball(0.085, c, [s * 0.085, 0, 0], [1, 0.75, 0.5], [0, 0, s * 0.3]); k.ball(0.04, c, [0, 0, 0.02]); }),
  flower: (k, c = '#ffd3e2') => k.at([0.19, HT - 0.05, 0.12], [0.5, 0.4, -0.4], () => { for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; k.ball(0.052, c, [Math.cos(a) * 0.058, Math.sin(a) * 0.058, 0], [1, 1, 0.5], null, 'clay', 10); } k.ball(0.036, '#ffd95c', [0, 0, 0.022], 1, null, 'clay', 10); }),
  crown: (k, c = '#ffcf4d') => k.at([0, HT - 0.02, -0.01], [-0.08, 0, 0], () => { k.lathe([[0.17, 0], [0.185, 0], [0.2, 0.09], [0.185, 0.09], [0.17, 0]], c, [0, 0, 0], null, 'metal'); for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; k.cyl(0.05, 0.004, 0.11, c, [Math.cos(a) * 0.19, 0.07, Math.sin(a) * 0.19], null, 'metal', 0.003, 8); k.ball(0.021, i % 2 ? '#e75a7c' : '#7fb6f0', [Math.cos(a) * 0.194, 0.19, Math.sin(a) * 0.194], 1, null, 'gloss', 10); } }),
  santa: (k) => k.at([0, HT - 0.05, -0.02], [-0.12, 0, 0], () => { k.torus(0.2, 0.05, '#fffdfa', [0, 0.02, 0], [Math.PI / 2, 0, 0]); k.add(new THREE.ConeGeometry(0.2, 0.36, 20, 4), '#dd4a4f', [0.03, 0.2, 0], [0, 0, -0.18]); k.ball(0.062, '#fffdfa', [0.1, 0.4, 0]); }),
  straw: (k, c = '#eccb85') => k.at([0, HT - 0.045, -0.02], [-0.1, 0, 0], () => { k.cyl(0.36, 0.35, 0.025, c, [0, 0, 0], null, 'wood'); k.ball(0.215, c, [0, 0.01, 0], [1, 0.75, 1], null, 'wood'); k.torus(0.212, 0.02, '#b38ad6', [0, 0.035, 0], [Math.PI / 2, 0, 0]); }),
  ninja: (k, c = '#4b4f7a') => { k.add(sdfMesh((x, y, z) => sMax(head(x, y, z) - 0.018, Math.abs(y - 0.39) - 0.045, 0.02), [-0.46, 0.28, -0.42], [0.46, 0.5, 0.42], 0.028), c); k.box(0.16, 0.06, 0.02, 0.01, '#c7ccd8', [0, 0.39, surfZ(head, 0, 0.39) + 0.024], [-0.32, 0, 0], 'metal'); for (const s of [-1, 1]) k.box(0.05, 0.17, 0.02, 0.01, c, [s * 0.05, 0.33, -0.34], [0.35, 0, s * 0.3]); },
  helmet: (k) => { k.ball(0.53, '#ffffff', [0, 0.23, 0.02], 1, null, 'glass', 28); k.torus(0.33, 0.05, '#fdfdff', [0, -0.12, 0], [Math.PI / 2, 0, 0], 'gloss'); k.torus(0.33, 0.02, '#8ec5ff', [0, -0.07, 0], [Math.PI / 2, 0, 0], 'gloss'); k.cyl(0.01, 0.01, 0.13, '#dddddd', [0.3, 0.63, 0], [0, 0, -0.4], 'metal'); k.ball(0.03, '#ff8a8a', [0.35, 0.75, 0], 1, null, 'gloss'); },
  glasses: (k, c = '#7a5540') => { const z = surfZ(head, 0.152, 0.235) + 0.05; for (const s of [-1, 1]) { k.torus(0.082, 0.0105, c, [s * 0.152, 0.235, z], [0, s * 0.25, 0], 'satin'); k.tube([[s * 0.23, 0.245, z - 0.02], [s * 0.35, 0.27, 0.08], [s * 0.36, 0.28, -0.05]], 0.009, c, [0, 0, 0], null, 'satin', 8, 5); } k.tube([[-0.07, 0.24, z + 0.008], [0, 0.255, z + 0.018], [0.07, 0.24, z + 0.008]], 0.009, c, [0, 0, 0], null, 'satin', 6, 5); },
  monocle: (k) => { const z = surfZ(head, 0.152, 0.235) + 0.05; k.torus(0.082, 0.012, '#f2c14e', [0.152, 0.235, z], [0, 0.25, 0], 'metal'); k.tube([[0.22, 0.2, z - 0.02], [0.27, 0.08, z - 0.03], [0.24, -0.06, z - 0.06]], 0.006, '#f2c14e', [0, 0, 0], null, 'metal', 10, 5); k.tube([[-0.09, 0.0, 0], [-0.045, 0.014, 0.01], [0, 0, 0.012], [0.045, 0.014, 0.01], [0.09, 0, 0]], 0.017, '#5a4238', [0, 0.132, surfZ(head, 0, 0.13) + 0.004], null, 'clay', 12, 6); },
  tophat: (k, c = '#4a3f5c') => k.at([0, HT - 0.03, -0.02], [-0.1, 0, 0.08], () => { k.cyl(0.29, 0.29, 0.03, c, [0, 0, 0]); k.cyl(0.18, 0.2, 0.24, c, [0, 0.02, 0]); k.cyl(0.186, 0.189, 0.05, '#b795e0', [0, 0.035, 0]); }),
  phones: (k, c = '#8fc7e8') => { k.torus(0.37, 0.024, c, [0, 0.24, 0], [0, 0, 0], 'gloss', Math.PI); for (const s of [-1, 1]) { k.cyl(0.095, 0.095, 0.07, c, [s * 0.36, 0.2, 0], [0, 0, -s * Math.PI / 2], 'gloss'); k.cyl(0.075, 0.075, 0.02, '#fff', [s * 0.43, 0.2, 0], [0, 0, -s * Math.PI / 2], 'gloss'); } },
  party: (k, c = '#f7a1c4') => k.at([0, HT - 0.03, 0], [-0.08, 0, 0.1], () => { k.cyl(0.14, 0.004, 0.3, { fn: (x, y) => (Math.sin(y * 60) > 0 ? c : '#fff6d8') }, [0, 0, 0], null, 'clay', 0.002, 20); k.ball(0.045, '#ffe27a', [0, 0.31, 0]); }),
  leaf: (k, c = '#8fcf74') => k.at([0, HT, 0], [0, 0, 0], () => { k.tube([[0, -0.02, 0], [0.01, 0.06, 0], [0, 0.1, 0]], 0.012, c, [0, 0, 0]); for (const s of [-1, 1]) k.ball(0.07, c, [s * 0.065, 0.13, 0], [1, 0.4, 0.7], [0, 0, s * 0.5], 'clay', 12); }),
};
const NECKS = {
  scarf: (k, c = '#c9a7ea') => { k.torus(0.262, 0.068, { fn: (x, y, z) => (Math.sin(Math.atan2(y, x) * 14) > 0.4 ? '#fff6ec' : c) }, [0, 0.5, 0.02], [Math.PI / 2, 0, 0]); k.box(0.1, 0.21, 0.045, 0.02, c, [0.12, 0.37, 0.3], [-0.2, 0, 0.12]); k.box(0.1, 0.03, 0.047, 0.01, '#fff6ec', [0.133, 0.29, 0.317], [-0.2, 0, 0.12]); },
  bowtie: (k, c = '#8b6cc0') => { for (const s of [-1, 1]) k.ball(0.07, c, [s * 0.068, 0.462, 0.315], [1, 0.72, 0.45], [0, 0, s * 0.2]); k.ball(0.033, c, [0, 0.462, 0.33]); },
  bandana: (k, c = '#ef7f7f') => { k.torus(0.255, 0.05, c, [0, 0.505, 0.02], [Math.PI / 2, 0, 0]); k.add(new THREE.ConeGeometry(0.15, 0.17, 4), c, [0, 0.41, 0.31], [Math.PI + 0.3, Math.PI / 4, 0], [1.2, 1, 0.35]); },
  bell: (k, c = '#ef8f9f') => { k.torus(0.262, 0.036, c, [0, 0.5, 0.02], [Math.PI / 2, 0, 0]); k.ball(0.052, '#ffd35c', [0, 0.445, 0.32], 1, null, 'metal'); },
  pearls: (k) => { for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; k.ball(0.031, '#fff7f0', [Math.cos(a) * 0.272, 0.5 - Math.max(0, Math.sin(a)) * 0.05, Math.sin(a) * 0.272 + 0.02], 1, null, 'gloss', 10); } },
};

const shellMats = {};
export const FurCfg = { layers: 0, set: new Set() };
export function setFur(n) { FurCfg.layers = n; FurCfg.set.forEach((h) => h._shells()); }

export class Hamster {
  constructor(d = {}) {
    this.def = d; const F = furGeo(d.fur || 'golden'), f = face(); this.g = new THREE.Group(); this.root = new THREE.Group(); this.g.add(this.root); this.scale = d.size || 1; this.chub = d.chub || 1;
    const M = (geo, mat = MAT.fur, sh = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = sh; m.receiveShadow = true; m.userData.shared = 1; return m; };
    this.body = M(F.body); this.head = new THREE.Group(); this.head.position.y = NECK; this.headM = M(F.head); this.headM.updateMorphTargets(); this.head.add(this.headM); this.torso = new THREE.Group(); this.torso.add(this.body, this.head); this.root.add(this.torso);
    this.arms = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.235, 0.44, 0.09); const a = M(F.arm); p.add(a); this.torso.add(p); p.s = s; return p; });
    this.feet = [-1, 1].map((s) => { const p = M(F.foot, MAT.satin, false); p.position.set(s * 0.15, 0, 0.13); this.root.add(p); p.s = s; return p; });
    this.eyes = {}; for (const e of ['open', 'happy', 'closed', 'squint', 'star']) { const m = M(f[e], MAT.gloss, false); m.position.set(0, f.eyeP[1], f.eyeP[2]); m.visible = e === 'open'; this.eyes[e] = m; this.head.add(m); }
    this.mouths = {}; for (const e of ['smile', 'big', 'o', 'frown', 'wavy', 'chew']) { const m = M(f[e], MAT.satin, false); m.visible = e === 'smile'; this.mouths[e] = m; this.head.add(m); }
    this.head.add(M(f.wh, MAT.satin, false)); this.brows = { A: M(f.browA, MAT.satin, false), S: M(f.browS, MAT.satin, false) }; this.brows.A.visible = this.brows.S.visible = false; this.head.add(this.brows.A, this.brows.S);
    if (d.outfit) { this.outfit = M(outfitGeo(d.outfit[0], d.outfit[1] || '#c9b2e6', d.outfit[2] || '#fff6ec'), MAT.clay); this.torso.add(this.outfit); }
    for (const [a, c] of d.acc || []) this.head.add(kit((k) => ACC[a](k, c)));
    if (d.neck) this.torso.add(kit((k) => NECKS[d.neck[0]](k, d.neck[1])));
    this.hand = new THREE.Group(); this.hand.position.set(0, -0.19, 0.09); this.arms[1].add(this.hand);
    this.t = rnd(0, 20); this.state = 'idle'; this.st = 0; this.blink = rnd(1, 4); this.puff = 0; this.puffT = 0; this.flop = 0; this.eye = 'open'; this.mouth = 'smile'; this.lookT = null; this.sit = 0; this.pose = { y: 0, tx: 0, tz: 0, sq: 1, hx: 0, hy: 0, hz: 0, aL: 0, aR: 0, bL: 0, bR: 0, fL: 0, fR: 0, uL: 0, uR: 0 }; this.talk = 0; this.moodT = 0; this.speed = 0;
    this.g.scale.setScalar(this.scale); FurCfg.set.add(this); this._shells();
  }
  _shells() {
    this.sh?.forEach((m) => m.removeFromParent()); this.sh = []; const n = FurCfg.layers; if (!n) return;
    for (let i = 1; i <= n; i++) { const mat = (shellMats[n + '_' + i] ||= furShellMat(i, n)); for (const [p, g] of [[this.head, this.headM.geometry], ...(this.outfit ? [] : [[this.torso, this.body.geometry]])]) { const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.userData.shared = 1; if (p === this.head) m.updateMorphTargets(); p.add(m); this.sh.push(m); } }
  }
  dispose() { FurCfg.set.delete(this); this.g.removeFromParent(); }
  set(s) { if (this.state !== s) { this.state = s; this.st = 0; } return this; }
  face(eye, mouth, brow = null, hold = 0) { this.eye = eye; this.mouth = mouth; this.brow = brow; this.moodT = hold; }
  say(sec = 1) { this.talk = sec; }
  lookAt(v) { this.lookT = v; }
  update(dt) {
    this.t += dt; this.st += dt; const t = this.t, s = this.state, T = { y: 0, tx: 0, tz: 0, sq: 1 + Math.sin(t * 2.4) * 0.012, hx: Math.sin(t * 0.9) * 0.04, hy: Math.sin(t * 0.53) * 0.14, hz: Math.sin(t * 0.7) * 0.05, aL: -0.35, aR: -0.35, bL: 0.32, bR: 0.32, fL: 0, fR: 0, uL: 0, uR: 0 }; let k = 9, eye = this.eye, mouth = this.mouth, sitT = 0;
    if (s === 'walk') { const p = t * 11 * (this.speed || 1); T.y = Math.abs(Math.sin(p)) * 0.055; T.tz = Math.sin(p) * 0.09; T.hz = -Math.sin(p) * 0.06; T.hx = 0.02; T.hy = 0; T.aL = Math.sin(p) * 0.75 - 0.2; T.aR = -Math.sin(p) * 0.75 - 0.2; T.fL = Math.sin(p) * 0.13; T.fR = -Math.sin(p) * 0.13; T.uL = Math.max(0, Math.cos(p)) * 0.075; T.uR = Math.max(0, -Math.cos(p)) * 0.075; T.tx = 0.07; k = 22; }
    else if (s === 'carry') { const p = t * 9 * (this.speed || 1), mv = this.moving ? 1 : 0; T.y = Math.abs(Math.sin(p)) * 0.035 * mv; T.tz = Math.sin(p) * 0.05 * mv; T.aL = T.aR = -1.45; T.bL = T.bR = -0.1; T.hy = 0; T.fL = Math.sin(p) * 0.11 * mv; T.fR = -T.fL; T.uL = Math.max(0, Math.cos(p)) * 0.06 * mv; T.uR = Math.max(0, -Math.cos(p)) * 0.06 * mv; k = 16; }
    else if (s === 'sit') { sitT = 1; T.hy = Math.sin(t * 0.6) * 0.32; T.fL = Math.sin(t * 3.1) * 0.03; T.fR = -T.fL; T.aL = T.aR = -0.75; T.bL = T.bR = 0.05; }
    else if (s === 'eat') { sitT = 1; const c = (t * 1.35) % 1; T.aR = -1.1 - Math.sin(clamp(c * 2) * Math.PI) * 0.95; T.bR = -0.25; T.aL = -0.95; T.bL = -0.1; T.hx = 0.13 - Math.sin(clamp(c * 2) * Math.PI) * 0.16; T.hy = 0; T.hz = Math.sin(t * 9) * 0.02; mouth = c < 0.42 && c > 0.12 ? 'big' : 'chew'; this.puffT = 0.55 + Math.sin(t * 15) * 0.22; }
    else if (s === 'chew') { sitT = 1; this.puffT = 0.95 + Math.sin(t * 13) * 0.2; T.hz = Math.sin(t * 6.5) * 0.045; T.hy = 0; mouth = 'chew'; T.aL = T.aR = -1.35; T.bL = T.bR = -0.35; }
    else if (s === 'joy') { sitT = this.sitHold ? 0.65 : 0; const p = t * 9; T.y = Math.abs(Math.sin(p)) * 0.17; T.sq = 1 + Math.sin(p * 2) * 0.07; T.aL = T.aR = -2.2 + Math.sin(p) * 0.25; T.bL = T.bR = 1.15 + Math.sin(p) * 0.2; T.hz = Math.sin(p) * 0.12; T.hx = -0.1; k = 18; }
    else if (s === 'bliss') { sitT = 1; T.hz = Math.sin(t * 1.9) * 0.16; T.hx = -0.13; T.hy = 0; T.aL = T.aR = -1.75; T.bL = T.bR = -0.45; T.tz = Math.sin(t * 1.9) * 0.05; this.puffT = 0.45; }
    else if (s === 'confused') { sitT = 1; T.hz = 0.32 * Math.sin(Math.min(1, this.st * 3) * 1.57) * (Math.sin(t * 0.8) > -0.4 ? 1 : -1); T.hx = 0.05; T.hy = 0; T.aR = -1.7; T.bR = -0.55; T.aL = -0.6; }
    else if (s === 'yuck') { sitT = 1; const q = Math.sin(t * 38) * 0.035; T.hx = 0.1; T.hy = Math.sin(t * 7) * 0.34; T.hz = q; T.aL = T.aR = -1.55; T.bL = T.bR = 0.55; T.sq = 0.96; k = 14; }
    else if (s === 'sniff') { sitT = 1; T.tx = 0.2; T.hx = 0.2 + Math.sin(t * 13) * 0.03; T.hy = Math.sin(t * 1.4) * 0.12; T.aL = T.aR = -0.95; mouth = 'smile'; }
    else if (s === 'wave') { sitT = this.sitHold || 0; T.aR = -2.1; T.bR = 1.25 + Math.sin(t * 12) * 0.4; T.hz = 0.11; T.hy = 0; }
    else if (s === 'cook') { T.aL = -1.15 + Math.sin(t * 8) * 0.12; T.aR = -1.15 + Math.sin(t * 8 + 2) * 0.26; T.bL = T.bR = -0.15; T.hx = 0.17; T.hy = 0; T.y = Math.abs(Math.sin(t * 4)) * 0.012; }
    else if (s === 'sleep') { sitT = 1; T.hx = 0.3 + Math.sin(t * 1.3) * 0.045; T.hy = 0.12; T.hz = 0.12; T.aL = T.aR = -0.95; T.bL = T.bR = -0.2; T.sq = 1 + Math.sin(t * 1.3) * 0.03; eye = 'closed'; mouth = 'chew'; }
    else if (s === 'think') { T.aR = -1.95; T.bR = -0.45; T.hz = 0.16; T.hx = -0.12; T.hy = Math.sin(t * 0.8) * 0.2; }
    if (!['eat', 'chew', 'bliss'].includes(s)) this.puffT = this.keepPuff || 0;
    if (this.lookT && !['yuck', 'eat', 'bliss'].includes(s)) { const v = this._v ||= new THREE.Vector3(); v.copy(this.lookT); this.torso.worldToLocal(v); v.y -= NECK + 0.25; T.hy = clamp(Math.atan2(v.x, v.z), -0.95, 0.95); T.hx = clamp(-Math.atan2(v.y, Math.hypot(v.x, v.z)), -0.45, 0.4) + (T.hx > 0.1 ? 0.06 : 0); }
    if (this.talk > 0) { this.talk -= dt; mouth = Math.sin(t * 19) > 0 ? 'big' : 'smile'; T.hx += Math.sin(t * 9) * 0.04; }
    const P = this.pose; for (const a in T) P[a] = damp(P[a], T[a], k, dt); this.sit = damp(this.sit, sitT, 9, dt);
    // 套用姿勢
    this.root.position.y = s === 'joy' ? P.y : 0; this.torso.position.y = (s === 'joy' ? 0 : P.y) - this.sit * 0.05; this.torso.rotation.set(P.tx, 0, P.tz); this.torso.scale.set(this.chub * (2 - P.sq), P.sq, this.chub * (2 - P.sq)); this.head.scale.set(1 / (this.chub * (2 - P.sq)), 1 / P.sq, 1 / (this.chub * (2 - P.sq))); this.head.rotation.set(P.hx, P.hy, P.hz, 'YXZ');
    this.arms[0].rotation.set(P.aL, 0, -P.bL); this.arms[1].rotation.set(P.aR, 0, P.bR);
    for (const f of this.feet) { const L = f.s < 0; f.position.z = 0.13 + (L ? P.fL : P.fR) + this.sit * 0.14; f.position.y = (L ? P.uL : P.uR) + this.sit * 0.03; f.rotation.x = -this.sit * 1.0; f.rotation.y = f.s * 0.14; }
    this.puff = damp(this.puff, this.puffT, 12, dt); this.flop = damp(this.flop, ['sad', 'yuck'].includes(this.state) || this.sad ? 0.9 : s === 'walk' ? 0.25 + Math.sin(t * 22) * 0.12 : Math.max(0, Math.sin(t * 0.9) * 8 - 7.2), 10, dt); for (const m of [this.headM, ...this.sh]) if (m.morphTargetInfluences) { m.morphTargetInfluences[0] = this.puff; m.morphTargetInfluences[1] = this.flop; }
    // 眨眼
    this.blink -= dt; if (this.blink < -0.13) this.blink = rnd(1.6, 5); const bl = this.blink < 0 && eye === 'open'; for (const e in this.eyes) this.eyes[e].visible = e === eye; this.eyes.open.scale.y = damp(this.eyes.open.scale.y, bl ? 0.08 : this.wide ? 1.18 : 1, 45, dt);
    for (const m in this.mouths) this.mouths[m].visible = m === mouth; this.brows.A.visible = this.brow === 'A'; this.brows.S.visible = this.brow === 'S'; if (this.moodT > 0) { this.moodT -= dt; if (this.moodT <= 0) this.face('open', 'smile'); }
  }
}
// 料理時畫面上的小手（握著工具）
export function paw(fur = 'golden', s = 1) { const F = FURS[fur] || FURS.golden; return kit((k) => k.at([0, 0, 0], null, s, () => { k.ball(0.075, '#ffc7bf', [0, 0, 0], [1, 0.85, 1.05], null, 'satin'); for (const i of [-1, 0, 1]) k.ball(0.03, '#ffc7bf', [i * 0.042, -0.01, 0.062], [1, 0.9, 1.1], null, 'satin', 10); k.tube([[0, 0.02, -0.03], [0, 0.045, -0.12], [0, 0.085, -0.26]], 0.066, F.a, [0, 0, 0], null, 'clay', 14, 22); k.ball(0.07, F.a, [0, 0.022, -0.035], 1, null, 'clay', 22); k.tube([[0, 0.062, -0.17], [0, 0.1, -0.3], [0, 0.17, -0.5], [0, 0.26, -0.72]], 0.084, '#e6dbf8', [0, 0, 0], null, 'clay', 16, 24); k.torus(0.08, 0.021, '#fffaf4', [0, 0.062, -0.165], [0.33, 0, 0], 'clay', undefined, 30); })); }
export { rboxGeo, heartShape };
