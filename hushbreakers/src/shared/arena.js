// 唱片競技場：一張漂浮在暮色裡的巨大黑膠唱片。
// 掩體是「這次教材裡的單字」拼成的巨大字母，所以換題庫，場地也會跟著變。
// 這裡只有資料與碰撞，畫面在 client/render/stage.js。
import { LETTER_BOXES } from './letters.js';
import { makeRng } from './rng.js';

export const RADIUS = 25.4;        // 可以走的範圍
const rot = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];

export function pickArenaWords(words, rng) {
  const ok = [...new Set(words.map(w => String(w).toUpperCase()).filter(w => /^[A-Z]{4,5}$/.test(w)))];
  const list = rng.shuffle(ok).sort((a, b) => b.length - a.length).slice(0, 12), out = rng.shuffle(list).slice(0, 2);
  for (const f of ['VOICE', 'WORDS']) if (out.length < 2 && !out.includes(f)) out.push(f);
  return out;
}

export function buildArena(seed = 1, words = []) {
  const rng = makeRng(seed ^ 0x51ab), solids = [], letters = [], props = [];
  const box = (x, z, hx, hz, yaw, y0, y1, extra) => { const s = { k: 0, x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), yaw, y0, y1, R: Math.hypot(hx, hz), ...extra }; solids.push(s); return s; };
  const cyl = (x, z, r, y0, y1) => { const s = { k: 1, x, z, r, y0, y1, R: r }; solids.push(s); return s; };
  const ramp = (x, z, hx, hz, yaw, y0, y1) => { const s = { k: 2, x, z, hx, hz, c: Math.cos(yaw), s: Math.sin(yaw), yaw, y0, y1, R: Math.hypot(hx, hz) }; solids.push(s); return s; };

  // 中央唱片標籤（高台）與轉軸
  cyl(0, 0, 5.2, 0, 1.1); props.push({ t: 'dais', r: 5.2, h: 1.1 });
  cyl(0, 0, 0.85, 1.1, 4.3); props.push({ t: 'spindle', r: 0.85, y: 1.1, h: 3.2 });
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, d = 6.55; ramp(Math.sin(a) * d, Math.cos(a) * d, 1.55, 1.5, a - Math.PI / 2, 1.1, 0); props.push({ t: 'ramp', x: Math.sin(a) * d, z: Math.cos(a) * d, yaw: a - Math.PI / 2, hx: 1.55, hz: 1.5, h: 1.1 }); }

  // 東西兩側：巨大音箱平台＋鋼琴鍵階梯＋鼓面彈跳台
  const pads = [];
  for (const s of [1, -1]) {
    box(18.4 * s, 0, 3.1, 6.2, 0, 0, 2.4); props.push({ t: 'amp', x: 18.4 * s, z: 0, hx: 3.1, hz: 6.2, h: 2.4, side: s });
    for (let i = 0; i < 5; i++) { const h = 2.4 - (i + 1) * 0.4, z = s * (6.2 + 0.45 + i * 0.9); box(18.4 * s, z, 1.7, 0.45, 0, 0, h); props.push({ t: 'key', x: 18.4 * s, z, hx: 1.7, hz: 0.45, h, i }); }
    pads.push({ x: 18.4 * s, z: -s * 8.1, r: 1.15, v: 12.2 }, { x: 3.4 * s, z: 20.6 * s, r: 1.15, v: 13.5 });
    // 平台上的矮掩體（節拍器）
    box(18.9 * s, 2.6 * s, 0.7, 0.7, 0.5, 2.4, 4.1); props.push({ t: 'metro', x: 18.9 * s, y: 2.4, z: 2.6 * s, h: 1.7, yaw: 0.5 });
  }

  // 巨大字母：北邊、南邊各拼一個單字（從中央看是正的）
  const [w1, w2] = pickArenaWords(words, rng);
  const arc = (word, dir) => {
    const n = word.length, gap = n >= 5 ? 0.43 : 0.5;
    for (let i = 0; i < n; i++) {
      const a = (i - (n - 1) / 2) * gap, d = 14.2 + rng.range(-0.9, 0.9), S = rng.range(4.9, 5.7), ch = word[i];
      const x = Math.sin(a) * d * dir, z = -Math.cos(a) * d * dir, yaw = -a * 1 + (dir > 0 ? 0 : Math.PI) + rng.range(-0.16, 0.16);
      letters.push({ ch, x, y: 0, z, yaw, S, D: 1.15, flat: false, word: dir > 0 ? 0 : 1, i });
      for (const [x0, y0, x1, y1] of LETTER_BOXES[ch].b) { const [ox, oz] = rot((x0 + x1) / 2 * S, 0, yaw); box(x + ox, z + oz, (x1 - x0) / 2 * S, 0.575, yaw, y0 * S, y1 * S, { L: 1 }); }
    }
  };
  arc(w1, 1); arc(w2, -1);

  // 倒下的字母：矮掩體，可以跳上去
  const spare = (w1 + w2).split('');
  for (const [x, z, a] of [[10.6, -20.3, 0.5], [-10.6, 20.3, 0.5 + Math.PI], [-12.4, -19, -0.6], [12.4, 19, -0.6 + Math.PI]]) {
    const ch = spare.splice(rng.int(spare.length), 1)[0], S = 3.9, yaw = a + rng.range(-0.3, 0.3);
    letters.push({ ch, x, y: 0, z, yaw, S, D: 1.0, flat: true });
    for (const [x0, y0, x1, y1] of LETTER_BOXES[ch].b) { const lx = (x0 + x1) / 2 * S, lz = -((y0 + y1) / 2 - 0.5) * S, [ox, oz] = rot(lx, lz, yaw); box(x + ox, z + oz, (x1 - x0) / 2 * S, (y1 - y0) / 2 * S, yaw, 0, 1.0, { L: 1 }); }
  }

  // 鉛字塊
  const cubes = [[9.6, 4.9, 0.3, 1], [-9.6, -4.9, 0.3, 1], [9.4, -5.2, 0.9, 2], [-9.4, 5.2, 0.9, 2], [21.6, -12.2, 0.2, 1], [-21.6, 12.2, 0.2, 1], [0.6, 22.6, 0.1, 2], [-0.6, -22.6, 0.1, 2], [13.2, -11.6, 0.4, 1], [-13.2, 11.6, 0.4, 1]];
  for (const [x, z, yaw, n] of cubes) { const h = 0.8; box(x, z, h, h, yaw, 0, h * 2 * n); for (let i = 0; i < n; i++) props.push({ t: 'cube', x, z, y: i * h * 2, s: h * 2, yaw: yaw + i * 0.0, ch: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[rng.int(26)] }); }

  const beacons = [{ x: 0, z: -9.2 }, { x: 11.6, z: 0 }, { x: 0, z: 9.2 }, { x: -11.6, z: 0 }];
  const pickups = [ { k: 'page', x: 18.4, y: 2.4, z: -1.5 }, { k: 'page', x: -18.4, y: 2.4, z: 1.5 }, { k: 'chord', x: 5.5, y: 0, z: -18.6 }, { k: 'chord', x: -5.5, y: 0, z: 18.6 }, { k: 'page', x: 0, y: 1.1, z: 3.4 }, { k: 'chord', x: 0, y: 1.1, z: -3.4 } ];
  const A = { seed, radius: RADIUS, solids, letters, props, pads, beacons, pickups, words: [w1, w2], spawns: [] };
  for (let i = 0; i < 40 && A.spawns.length < 20; i++) { const a = i * 2.39996, r = 20.5 + (i % 3) * 1.4, x = Math.sin(a) * r, z = Math.cos(a) * r; if (Math.hypot(x, z) < RADIUS - 1 && clear(A, x, z, 0.9) && !pads.some(p => Math.hypot(p.x - x, p.z - z) < 2)) A.spawns.push({ x, z, yaw: Math.atan2(x, z) }); }
  A.nav = buildNav(A);
  return A;
}

// ── 幾何查詢 ──
const lx = (s, x, z) => (x - s.x) * s.c - (z - s.z) * s.s;
const lz = (s, x, z) => (x - s.x) * s.s + (z - s.z) * s.c;
const rampH = (s, u) => s.y0 + (s.y1 - s.y0) * Math.min(1, Math.max(0, (u + s.hx) / (2 * s.hx)));

export function groundAt(A, x, z, y, pad = 0.2) {
  let g = 0; const lim = y + BODY_STEP;
  for (const s of A.solids) {
    const dx = x - s.x, dz = z - s.z, R = s.R + pad; if (dx * dx + dz * dz > R * R) continue;
    let top;
    if (s.k === 1) { if (dx * dx + dz * dz > (s.r + pad) ** 2) continue; top = s.y1; }
    else { const u = lx(s, x, z), v = lz(s, x, z); if (Math.abs(u) > s.hx + pad || Math.abs(v) > s.hz + pad) continue; top = s.k === 2 ? rampH(s, u) : s.y1; }
    if (top <= lim && top > g) g = top;
  }
  return g;
}
const BODY_STEP = 0.5;

function clear(A, x, z, r) { const p = { x, y: 0, z }; const q = { ...p }; pushOut(A, q, r, 1.75); return Math.hypot(q.x - x, q.z - z) < 0.01 && groundAt(A, x, z, 0.4) < 0.05; }

export function pushOut(A, p, r, h) {
  let hit = false;
  for (let it = 0; it < 2; it++) for (const s of A.solids) {
    const dx = p.x - s.x, dz = p.z - s.z, R = s.R + r; if (dx * dx + dz * dz > R * R) continue;
    if (p.y + h <= s.y0 || (s.k !== 2 && s.y1 <= p.y + BODY_STEP)) continue;
    if (s.k === 1) { const d = Math.hypot(dx, dz) || 1e-4, o = s.r + r - d; if (o > 0) { p.x += dx / d * o; p.z += dz / d * o; hit = true; } continue; }
    const u = lx(s, p.x, p.z), v = lz(s, p.x, p.z), cu = Math.min(s.hx, Math.max(-s.hx, u)), cv = Math.min(s.hz, Math.max(-s.hz, v));
    if (s.k === 2 && rampH(s, cu) <= p.y + BODY_STEP) continue;
    let du = u - cu, dv = v - cv; const d2 = du * du + dv * dv; let nu, nv;
    if (d2 > 1e-9) { const d = Math.sqrt(d2); if (d >= r) continue; nu = cu + du / d * r; nv = cv + dv / d * r; }
    else { const px = s.hx - Math.abs(u), pz = s.hz - Math.abs(v); if (px < pz) { nu = (u >= 0 ? 1 : -1) * (s.hx + r); nv = v; } else { nu = u; nv = (v >= 0 ? 1 : -1) * (s.hz + r); } }
    p.x = s.x + nu * s.c + nv * s.s; p.z = s.z - nu * s.s + nv * s.c; hit = true;
  }
  const d = Math.hypot(p.x, p.z); if (d > A.radius) { p.x *= A.radius / d; p.z *= A.radius / d; hit = true; }
  return hit;
}
export function ceilingAt(A, x, z, y, h) {           // 頭上最低的底面
  let c = Infinity;
  for (const s of A.solids) { if (s.y0 < y + h - 0.6) continue; const dx = x - s.x, dz = z - s.z; if (dx * dx + dz * dz > s.R * s.R) continue; if (s.k !== 1 && (Math.abs(lx(s, x, z)) > s.hx || Math.abs(lz(s, x, z)) > s.hz)) continue; if (s.y0 < c) c = s.y0; }
  return c;
}

// 線段 a→b 碰到場地的位置（0～1，沒碰到回 1）
export function raycast(A, ax, ay, az, bx, by, bz) {
  let best = 1; const dx = bx - ax, dy = by - ay, dz = bz - az, L2 = dx * dx + dz * dz;
  if (by < 0 && ay > 0) best = ay / (ay - by);
  for (const s of A.solids) {
    const px = s.x - ax, pz = s.z - az; let t = L2 > 1e-9 ? (px * dx + pz * dz) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px - dx * t, ez = pz - dz * t; if (ex * ex + ez * ez > s.R * s.R) continue;
    let t0 = 0, t1 = best;
    if (s.k === 1) {
      const fx = -px, fz = -pz, b = fx * dx + fz * dz, c = fx * fx + fz * fz - s.r * s.r;
      if (L2 < 1e-9) { if (c > 0) continue; } else { const D = b * b - L2 * c; if (D < 0) continue; const q = Math.sqrt(D); t0 = Math.max(t0, (-b - q) / L2); t1 = Math.min(t1, (-b + q) / L2); if (t0 > t1) continue; }
    } else {
      const ou = -(px * s.c - pz * s.s), ov = -(px * s.s + pz * s.c), du = dx * s.c - dz * s.s, dv = dx * s.s + dz * s.c;
      let bad = false;
      for (const [o, d, h] of [[ou, du, s.hx], [ov, dv, s.hz]]) { if (Math.abs(d) < 1e-9) { if (Math.abs(o) > h) { bad = true; break; } } else { let a = (-h - o) / d, b = (h - o) / d; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) { bad = true; break; } } }
      if (bad) continue;
      if (s.k === 2) { for (let i = 0; i <= 5; i++) { const q = t0 + (t1 - t0) * i / 5; if (ay + dy * q < rampH(s, ou + du * q)) { if (q < best) best = q; break; } } continue; }
    }
    if (Math.abs(dy) < 1e-9) { if (ay < s.y0 || ay > s.y1) continue; } else { let a = (s.y0 - ay) / dy, b = (s.y1 - ay) / dy; if (a > b) { const q = a; a = b; b = q; } t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) continue; }
    if (t0 < best) best = Math.max(0, t0);
  }
  return best;
}

// ── AI 走路用的格子圖 ──
const CELL = 1.5;
function buildNav(A) {
  const n = Math.ceil(A.radius / CELL), W = n * 2 + 1, h = new Float32Array(W * W).fill(-1), edges = new Array(W * W);
  const at = (i, j) => (j + n) * W + i + n;
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const x = i * CELL, z = j * CELL; if (Math.hypot(x, z) > A.radius - 0.6) continue;
    for (const y of [0, 1.1, 2.0, 2.4]) { const g = groundAt(A, x, z, y, 0); const q = { x, y: g, z }; pushOut(A, q, 0.4, 1.7); if (Math.hypot(q.x - x, q.z - z) < 0.12 && g <= 2.5) { h[at(i, j)] = g; if (g >= y - 0.5) break; } }
  }
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const a = at(i, j); if (h[a] < 0) continue; const e = [];
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      if (Math.abs(i + di) > n || Math.abs(j + dj) > n) continue; const b = at(i + di, j + dj); if (h[b] < 0) continue;
      const mx = (i + di / 2) * CELL, mz = (j + dj / 2) * CELL, dh = h[b] - h[a]; if (dh > 1.0) continue;
      let ok = true, y = h[a];
      for (let k = 1; k <= 4 && ok; k++) { const x = (i + di * k / 4) * CELL, z = (j + dj * k / 4) * CELL, g = groundAt(A, x, z, y, 0), q = { x, y: g, z }; pushOut(A, q, 0.38, 1.7); if (Math.hypot(q.x - x, q.z - z) > 0.22) ok = false; y = g; }
      if (ok && Math.abs(y - h[b]) < 0.45) e.push([b, Math.hypot(di, dj) * CELL + Math.abs(dh) * 0.5]);
    }
    edges[a] = e;
  }
  return { n, W, h, edges, cell: CELL };
}
export function navNode(A, x, z) { const N = A.nav, i0 = Math.round(x / N.cell), j0 = Math.round(z / N.cell); let best = -1, bd = 1e9; for (let r = 0; r <= 2 && best < 0; r++) for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) { if (Math.abs(i) > N.n || Math.abs(j) > N.n) continue; const k = (j + N.n) * N.W + i + N.n; if (N.h[k] < 0 || !N.edges[k].length) continue; const d = (i * N.cell - x) ** 2 + (j * N.cell - z) ** 2; if (d < bd) { bd = d; best = k; } } return best; }
export const navPos = (A, k) => { const N = A.nav; return [(k % N.W - N.n) * N.cell, (Math.floor(k / N.W) - N.n) * N.cell, N.h[k]]; };
export function findPath(A, from, to) {
  const N = A.nav; if (from < 0 || to < 0) return null; if (from === to) return [to];
  const g = new Map([[from, 0]]), prev = new Map(), open = [[0, from]], [tx, tz] = navPos(A, to), done = new Set();
  while (open.length) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
    const [, k] = open.splice(bi, 1)[0]; if (k === to) { const p = [k]; let c = k; while (prev.has(c)) { c = prev.get(c); p.push(c); } return p.reverse(); }
    if (done.has(k)) continue; done.add(k); const gk = g.get(k);
    for (const [b, w] of N.edges[k]) { const ng = gk + w; if (ng < (g.get(b) ?? 1e9)) { g.set(b, ng); prev.set(b, k); const [x, z] = navPos(A, b); open.push([ng + Math.hypot(x - tx, z - tz), b]); } }
  }
  return null;
}
// 在玩家前方找一個看得見、中間沒有東西擋住的位置（新手訓練的木偶用）。從正前方往兩邊找，找不到就回傳 null。
export function clearSpot(A, b, yaw, R = [9, 7.5, 10.5, 6, 12, 4.5, 14]) {
  const see = (x, y, z, s) => raycast(A, b.x + s * Math.cos(yaw), b.y + 1.5, b.z - s * Math.sin(yaw), x, y, z) >= .999; let best = null;
  for (let k = 0; k < 25; k++) { const a = yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .26; for (const r of R) { const x = b.x - Math.sin(a) * r, z = b.z - Math.cos(a) * r, n = navNode(A, x, z); if (n < 0) continue; const [px, pz, h] = navPos(A, n); if (Math.hypot(px, pz) > A.radius - 1 || Math.abs(h - b.y) > 1.2) continue; const mid = see(px, h + 1, pz, 0); if (!mid || !see(px, h + 1.5, pz, 0)) continue; const p = { x: px, y: h, z: pz, d: Math.hypot(px - b.x, pz - b.z) }; if (p.d < 3.5) continue; if (see(px, h + 1, pz, .5) && see(px, h + 1, pz, -.5)) return p; best ||= p; } }
  return best;
}
// 出生時面向哪裡：越靠近場中央、前方越空曠越好（不要一睜眼就是一面牆）。瀏覽器和伺服器算出來一樣。
export function faceOf(A, x, z) {
  const to = Math.atan2(x, z); let best = to, bs = -1e9; const y = groundAt(A, x, z, .6) + 1.5, far = (a, r) => raycast(A, x, y, z, x - Math.sin(a) * r, y - .3, z - Math.cos(a) * r) * r;
  for (let k = 0; k < 35; k++) { const d = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .18, a = to + d, s = Math.min(far(a, 18), far(a - .3, 13) + 3, far(a + .3, 13) + 3, far(a - .55, 7) + 8, far(a + .55, 7) + 8) - Math.abs(d) * 3.2; if (s > bs + .01) { bs = s; best = a; } }
  return best;
}
