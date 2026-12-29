// 用「距離場」捏黏土：很多球融合在一起，邊界滑順，再轉成網格（surface nets）
import * as THREE from 'three';
export const sSph = (x, y, z, c, r) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
export const sEll = (x, y, z, c, r) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k0 = Math.hypot(a, b, d), k1 = Math.hypot(a / r[0], b / r[1], d / r[2]); return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1; };
export const sCap = (x, y, z, a, b, r1, r2 = r1) => { const ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], pa = [x - a[0], y - a[1], z - a[2]]; const h = Math.max(0, Math.min(1, (pa[0] * ba[0] + pa[1] * ba[1] + pa[2] * ba[2]) / (ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2))); return Math.hypot(pa[0] - ba[0] * h, pa[1] - ba[1] * h, pa[2] - ba[2] * h) - (r1 + (r2 - r1) * h); };
export const sMin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const sMax = (a, b, k) => -sMin(-a, -b, k);

export function sdfMesh(f, lo, hi, step, colorFn, skip = 0) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / step) + 1), N = n[0] * n[1] * n[2], F = new Float32Array(N), id = (i, j, k) => i + n[0] * (j + n[1] * k);
  if (!skip) { for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) F[id(i, j, k)] = f(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step); }
  else { const B = 4, R = B * step * 0.5 * 1.7321 * skip; // 離表面很遠的方塊整塊跳過，細的格子才不會太慢
    for (let k = 0; k < n[2]; k += B) for (let j = 0; j < n[1]; j += B) for (let i = 0; i < n[0]; i += B) { const m = (B - 1) / 2, c = f(lo[0] + (i + m) * step, lo[1] + (j + m) * step, lo[2] + (k + m) * step), far = Math.abs(c) > R; for (let w = k; w < Math.min(k + B, n[2]); w++) for (let v = j; v < Math.min(j + B, n[1]); v++) for (let u = i; u < Math.min(i + B, n[0]); u++) F[id(u, v, w)] = far ? c : f(lo[0] + u * step, lo[1] + v * step, lo[2] + w * step); } }
  const vi = new Int32Array(N).fill(-1), P = [], I = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0, sx = 0, sy = 0, sz = 0; const g = [];
    for (let q = 0; q < 8; q++) g.push(F[id(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))]);
    for (let a = 0; a < 8; a++) for (let b = 1; b < 8; b <<= 1) { const e = a | b; if (e === a) continue; if (g[a] < 0 !== g[e] < 0) { const t = g[a] / (g[a] - g[e]); sx += (a & 1) + (b === 1 ? t : 0); sy += ((a >> 1) & 1) + (b === 2 ? t : 0); sz += (a >> 2) + (b === 4 ? t : 0); c++; } }
    if (c) { vi[id(i, j, k)] = P.length / 3; P.push(lo[0] + (i + sx / c) * step, lo[1] + (j + sy / c) * step, lo[2] + (k + sz / c) * step); }
  }
  const quad = (a, b, c, d, fl) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; fl ? I.push(a, b, c, a, c, d) : I.push(a, c, b, a, d, c); };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const a = F[id(i, j, k)] < 0;
    if (a !== F[id(i + 1, j, k)] < 0) quad(vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i, j - 1, k)], a);
    if (a !== F[id(i, j + 1, k)] < 0) quad(vi[id(i - 1, j, k - 1)], vi[id(i - 1, j, k)], vi[id(i, j, k)], vi[id(i, j, k - 1)], a);
    if (a !== F[id(i, j, k + 1)] < 0) quad(vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i, j, k)], vi[id(i - 1, j, k)], a);
  }
  const Nn = [], C = [], e = step * 0.6, col = new THREE.Color();
  for (let i = 0; i < P.length; i += 3) {
    let [x, y, z] = [P[i], P[i + 1], P[i + 2]];
    let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), L = Math.hypot(gx, gy, gz) || 1; gx /= L; gy /= L; gz /= L;
    const d = f(x, y, z); P[i] = x - gx * d * 0.9; P[i + 1] = y - gy * d * 0.9; P[i + 2] = z - gz * d * 0.9; Nn.push(gx, gy, gz);
    const c = colorFn ? colorFn(P[i], P[i + 1], P[i + 2], gx, gy, gz) : '#ffffff'; if (c.isColor) col.copy(c); else col.set(c); C.push(col.r, col.g, col.b);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
export function recolor(geo, colorFn) { const g = geo.clone(), P = g.attributes.position, N = g.attributes.normal, C = new Float32Array(P.count * 3), c = new THREE.Color(); for (let i = 0; i < P.count; i++) { const r = colorFn(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)); r.isColor ? c.copy(r) : c.set(r); C.set([c.r, c.g, c.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(C, 3)); return g; }
