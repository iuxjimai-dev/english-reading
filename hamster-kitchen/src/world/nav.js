// 走路：把地板切成小格子，避開桌子櫃子，用 A* 找路
import { X0, X1, Z0, Z1, SPLIT, DOOR } from './house.js';
const S = 0.25, W = Math.ceil((X1 - X0) / S), H = Math.ceil((Z1 - Z0) / S);
// 固定的家具（x0, z0, x1, z1）
export const FIXED = [[X0, -4, -7.95, -2.45], [-8.05, -4, SPLIT, -2.75], [X0, -1.55, -8.95, 0.85], [-7.65, -0.02, -2.6, 1.12], [SPLIT - 0.38, -2.95, SPLIT + 0.38, 0.68], [6.95, -3.55, 7.75, -3.1]];
const R = 0.27;
export class Nav {
  constructor() { this.b = new Uint8Array(W * H); this.set([]); }
  // blocks：[x0,z0,x1,z1]；seats 不擋（坐下時才走進去）
  set(blocks) { this.b.fill(0); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = X0 + (i + 0.5) * S, z = Z0 + (j + 0.5) * S; if (x < X0 + 0.35 || x > X1 - 0.35 || z < Z0 + 0.55 || z > Z1 - 0.15) this.b[i + j * W] = 1; if (Math.abs(x - DOOR.x) < 0.45 && z < Z0 + 1.2) this.b[i + j * W] = 0; } for (const r of [...FIXED, ...blocks]) this.fill(r); }
  fill([x0, z0, x1, z1]) { for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = X0 + (i + 0.5) * S, z = Z0 + (j + 0.5) * S; if (x > x0 - R && x < x1 + R && z > z0 - R && z < z1 + R) this.b[i + j * W] = 1; } }
  id(x, z) { const i = Math.floor((x - X0) / S), j = Math.floor((z - Z0) / S); return i < 0 || j < 0 || i >= W || j >= H ? -1 : i + j * W; }
  pos(k) { return [X0 + ((k % W) + 0.5) * S, Z0 + (Math.floor(k / W) + 0.5) * S]; }
  free(x, z) { const k = this.id(x, z); return k >= 0 && !this.b[k]; }
  nearest(x, z, max = 14) { const k0 = this.id(Math.min(X1 - 0.1, Math.max(X0 + 0.1, x)), Math.min(Z1 - 0.1, Math.max(Z0 + 0.1, z))); if (k0 < 0) return -1; if (!this.b[k0]) return k0; const i0 = k0 % W, j0 = Math.floor(k0 / W); let best = -1, bd = 1e9; for (let r = 1; r <= max && best < 0; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const a = i0 + i, b = j0 + j; if (a < 0 || b < 0 || a >= W || b >= H) continue; const k = a + b * W, d = i * i + j * j; if (!this.b[k] && d < bd) { bd = d; best = k; } } return best; }
  path(x0, z0, x1, z1) {
    const s = this.nearest(x0, z0), g = this.nearest(x1, z1); if (s < 0 || g < 0) return null; if (s === g) return [this.free(x1, z1) ? [x1, z1] : this.pos(g)];
    const G = new Float32Array(W * H).fill(1e9), F = new Int32Array(W * H).fill(-1), gi = g % W, gj = Math.floor(g / W), hq = (k) => { const a = Math.abs((k % W) - gi), b = Math.abs(Math.floor(k / W) - gj); return Math.max(a, b) + 0.414 * Math.min(a, b); };
    const open = [[hq(s), s]]; G[s] = 0; const done = new Uint8Array(W * H);
    const push = (f, k) => { let i = open.length; open.push([f, k]); while (i) { const p = (i - 1) >> 1; if (open[p][0] <= open[i][0]) break; [open[p], open[i]] = [open[i], open[p]]; i = p; } }, pop = () => { const t = open[0], l = open.pop(); if (open.length) { open[0] = l; let i = 0; for (;;) { let m = i; const a = 2 * i + 1, b = a + 1; if (a < open.length && open[a][0] < open[m][0]) m = a; if (b < open.length && open[b][0] < open[m][0]) m = b; if (m === i) break; [open[m], open[i]] = [open[i], open[m]]; i = m; } } return t; };
    while (open.length) { const [, k] = pop(); if (done[k]) continue; if (k === g) break; done[k] = 1; const i = k % W, j = Math.floor(k / W); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { if (!a && !b) continue; const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= W || y >= H) continue; const n = x + y * W; if (this.b[n] || done[n]) continue; if (a && b && (this.b[i + a + j * W] || this.b[i + (j + b) * W])) continue; const c = G[k] + (a && b ? 1.414 : 1); if (c < G[n]) { G[n] = c; F[n] = k; push(c + hq(n), n); } } }
    if (F[g] < 0) return null; const P = []; for (let k = g; k !== s; k = F[k]) P.push(this.pos(k)); P.push([x0, z0]); P.reverse(); const out = [P[0]]; let i = 0; while (i < P.length - 1) { let j = P.length - 1; while (j > i + 1 && !this.line(P[i], P[j])) j--; out.push(P[j]); i = j; } out.shift(); if (this.free(x1, z1)) out[out.length - 1] = [x1, z1]; return out;
  }
  line(a, b) { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / 0.1); for (let i = 1; i < n; i++) { const t = i / n; if (!this.free(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false; } return true; }
}
