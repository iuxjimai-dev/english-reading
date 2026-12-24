import * as THREE from '../vendor/three.module.min.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';

// 場地：一張巨大的書桌。所有障礙物都是與座標軸對齊的方塊，碰撞簡單又省效能。
export const HALF_X = 22, HALF_Z = 15;

export const ramp = new THREE.DataTexture(new Uint8Array([150, 205, 255]), 3, 1, THREE.RedFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
ramp.needsUpdate = true;
const mats = new Map();
export function toon(color) {
  if (!mats.has(color)) mats.set(color, new THREE.MeshToonMaterial({ color, gradientMap: ramp }));
  return mats.get(color);
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// 半邊的配置，另一半自動旋轉 180 度產生，雙方才公平。
// kind, x, z, 寬(x), 深(z), 高, 顏色, 底部高度
const HALF = [
  ['book', -16, -9, 5, 3.6, 0.4, 0xef5a4c],
  ['book', -16.4, -9.3, 4, 2.8, 0.4, 0x3b8fe0, 0.4],
  ['book', -16.8, -9.5, 3, 2, 0.4, 0xffc933, 0.8],
  ['eraser', -14.5, 4.5, 2.4, 5, 1.7, 0x3b8fe0],
  ['pencil', -8.5, -3, 0.9, 7, 0.9, 0xffb81f],
  ['block', -9, 8.5, 2, 2, 2, 0xef5a4c, 0, 'A'],
  ['block', -7, 8.5, 2, 2, 2, 0x59b85c, 0, 'B'],
  ['block', -8, 8.5, 2, 2, 2, 0xffc933, 2, 'C'],
  ['book', -4.2, 4, 3.6, 2.4, 1.1, 0x8a63c9],
  ['block', -9.5, -11, 1.6, 1.6, 1.6, 0x3b8fe0, 0, 'D'],
  ['eraser', -3, -10, 4.4, 1.8, 1.4, 0x59b85c],
  ['block', -3.4, -1.2, 1.6, 1.6, 2, 0xff8a3d, 0, 'E'],
];
const FLIP_LETTER = { A: 'F', B: 'G', C: 'H', D: 'J', E: 'K' };

// 把不會動的單色道具合成一個模型，一次畫完，手機比較順
function mergeStatic(scene, list, shadows) {
  const pos = [], nor = [], col = [], n = new THREE.Matrix3();
  for (const m of list) {
    m.updateWorldMatrix(true, false);
    const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(m.matrixWorld);
    const p = g.attributes.position.array, q = g.attributes.normal.array, c = m.material.color;
    for (let i = 0; i < p.length; i += 3) { pos.push(p[i], p[i + 1], p[i + 2]); nor.push(q[i], q[i + 1], q[i + 2]); col.push(c.r, c.g, c.b); }
    m.parent.remove(m); g.dispose(); m.geometry.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(out, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp }));
  mesh.castShadow = mesh.receiveShadow = shadows; scene.add(mesh);
}

export function buildWorld(scene, shadows) {
  const boxes = [];
  const add = (kind, x, z, w, d, h, color, y = 0, letter) => {
    boxes.push({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2 });
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const part = (pw, ph, pd, px, py, pz, mat, r = 0.06) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(pw, ph, pd, 2, Math.min(r, ph / 2.1)), mat);
      m.position.set(px, py, pz);
      m.castShadow = m.receiveShadow = shadows;
      g.add(m);
    };
    if (kind === 'book') {
      const c = Math.min(0.1, h * 0.2), M = toon(color);
      part(w, c, d, 0, c / 2, 0, M, 0.03);
      part(w, c, d, 0, h - c / 2, 0, M, 0.03);
      part(0.14, h, d, -w / 2 + 0.07, h / 2, 0, M, 0.04);
      part(w - 0.22, h - c * 2, d - 0.2, 0, h / 2, 0, toon(0xfff6dc), 0.01);
    } else if (kind === 'eraser') {
      const alongX = w > d;
      part(w - 0.04, h - 0.04, d, 0, h / 2, 0, toon(0xfffdf6), 0.2);
      part(alongX ? w * 0.62 : w, h, alongX ? d + 0.04 : d * 0.62, alongX ? -w * 0.17 : 0, h / 2, alongX ? 0 : -d * 0.17, toon(color), 0.05);
    } else if (kind === 'pencil') {
      part(w, h, d - 1.5, 0, h / 2, 0.1, toon(color), 0.12);
      part(w, h, 0.5, 0, h / 2, d / 2 - 0.25, toon(0xff8fa3), 0.15);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(h * 0.62, 0.85, 4), toon(0xf3d3a0));
      tip.rotation.set(-Math.PI / 2, Math.PI / 4, 0, 'XYZ');
      tip.position.set(0, h / 2, -d / 2 + 0.43);
      g.add(tip);
    } else if (kind === 'ruler') {
      const tex = canvasTex(1024, 128, (c, W, H) => {
        c.fillStyle = '#ffe48a'; c.fillRect(0, 0, W, H);
        c.fillStyle = '#6b5520'; c.font = 'bold 34px sans-serif'; c.textAlign = 'center';
        for (let i = 0; i <= 50; i++) {
          const X = 12 + i * 20;
          c.fillRect(X, 0, 3, i % 5 ? 24 : 44);
          if (i % 5 === 0) c.fillText(i / 5, X, 82);
        }
      });
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshToonMaterial({ map: tex, gradientMap: ramp }));
      m.position.y = h / 2;
      m.castShadow = m.receiveShadow = shadows;
      g.add(m);
    } else {
      const tex = canvasTex(128, 128, (c) => {
        c.fillStyle = '#' + new THREE.Color(color).getHexString(); c.fillRect(0, 0, 128, 128);
        c.fillStyle = '#fffdf3'; c.beginPath(); c.roundRect ? c.roundRect(16, 16, 96, 96, 14) : c.rect(16, 16, 96, 96); c.fill();
        c.fillStyle = '#' + new THREE.Color(color).getHexString();
        c.font = '900 78px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(letter, 64, 70);
      });
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshToonMaterial({ map: tex, gradientMap: ramp }));
      m.position.y = h / 2;
      m.castShadow = m.receiveShadow = shadows;
      g.add(m);
    }
    scene.add(g);
  };
  for (const [k, x, z, w, d, h, c, y, l] of HALF) {
    add(k, x, z, w, d, h, c, y, l);
    add(k, -x, -z, w, d, h, c, y, FLIP_LETTER[l]);
  }
  // 中央的尺橋：下面可以走，上面可以站
  add('book', 0, 5.2, 2.2, 2.2, 2.3, 0x3b8fe0);
  add('book', 0, -5.2, 2.2, 2.2, 2.3, 0xef5a4c);
  add('ruler', 0, 0, 1.6, 12.6, 0.16, 0, 2.3);
  // 邊界
  add('ruler', 0, -HALF_Z - 0.4, HALF_X * 2 + 1.6, 0.8, 0.4, 0);
  add('ruler', 0, HALF_Z + 0.4, HALF_X * 2 + 1.6, 0.8, 0.4, 0);
  add('ruler', -HALF_X - 0.4, 0, 0.8, HALF_Z * 2, 0.4, 0);
  add('ruler', HALF_X + 0.4, 0, 0.8, HALF_Z * 2, 0.4, 0);

  // 切割墊地板與桌面
  const matTex = canvasTex(1024, 704, (c, W, H) => {
    c.fillStyle = '#3fa57e'; c.fillRect(0, 0, W, H);
    const s = W / (HALF_X * 2);
    for (let i = 0; i <= 44; i++) {
      c.fillStyle = i % 4 ? '#55b48f' : '#8fd4b6';
      const t = i % 4 ? 1.5 : 3;
      c.fillRect(i * s - t / 2, 0, t, H); c.fillRect(0, i * s - t / 2, W, t);
    }
  });
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2), new THREE.MeshToonMaterial({ map: matTex, gradientMap: ramp }));
  mat.rotation.x = -Math.PI / 2; mat.position.y = 0; mat.receiveShadow = shadows;
  const desk = new THREE.Mesh(new THREE.BoxGeometry(120, 2, 90), toon(0xe0ac6b));
  desk.position.y = -1.06;
  scene.add(mat, desk);

  // 遠處擺設（只有裝飾）
  const deco = (geo, color, x, y, z, rx = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, toon(color)); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); scene.add(m);
  };
  deco(new THREE.CylinderGeometry(5, 4.6, 12, 24), 0xef5a4c, -32, 6, -26);
  [[-34, 0xffc933, .1], [-31, 0x3b8fe0, -.12], [-29.5, 0x59b85c, -.2]].forEach(([x, c, r]) => deco(new THREE.CylinderGeometry(.8, .8, 16, 6), c, x, 13, -26, 0, r));
  deco(new THREE.BoxGeometry(16, 5, 11), 0x3b8fe0, 30, 2.5, -27);
  deco(new THREE.BoxGeometry(14, 4, 10), 0xffc933, 31, 7, -27.5);
  deco(new THREE.BoxGeometry(12, 3, 9), 0xef5a4c, 30, 10.5, -27);
  deco(new THREE.CylinderGeometry(5, 5, 9, 24), 0xfffdf3, 30, 4.5, 28);
  deco(new THREE.TorusGeometry(2.8, .7, 10, 20), 0xfffdf3, 36, 4.5, 28);
  deco(new THREE.BoxGeometry(9, 9, 9), 0x59b85c, -32, 4.5, 26);

  // 有貼圖的（字母、尺、地板）保留，其他合併；遠處擺設不產生影子，另外合
  const near = [], far = [];
  scene.traverse((o) => { if (o.isMesh && !o.material.map && o !== desk) (o.parent === scene ? far : near).push(o); });
  mergeStatic(scene, near, shadows); mergeStatic(scene, far, false);
  scene.traverse((o) => { if (o.isMesh) { o.updateMatrixWorld(); o.matrixAutoUpdate = false; } });

  return new World(boxes);
}

// 線段與方塊相交，回傳 0~1 的位置，沒碰到回傳 Infinity
export function segBox(a, b, x0, y0, z0, x1, y1, z1) {
  let t0 = 0, t1 = 1;
  const test = (p, d, lo, hi) => {
    if (Math.abs(d) < 1e-9) return p >= lo && p <= hi;
    let u = (lo - p) / d, v = (hi - p) / d;
    if (u > v) [u, v] = [v, u];
    if (u > t0) t0 = u;
    if (v < t1) t1 = v;
    return t0 <= t1;
  };
  return test(a.x, b.x - a.x, x0, x1) && test(a.y, b.y - a.y, y0, y1) && test(a.z, b.z - a.z, z0, z1) ? t0 : Infinity;
}

class World {
  constructor(boxes) {
    this.boxes = boxes;
    this.nx = HALF_X * 2; this.nz = HALF_Z * 2;
    // 導航格：1 公尺一格，保留角色半徑的空間
    this.blocked = new Uint8Array(this.nx * this.nz);
    const pad = 0.42;
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const x = i - HALF_X + 0.5, z = j - HALF_Z + 0.5;
      for (const b of boxes) {
        if (b.y0 > 1.8 || b.y1 < 0.45) continue;
        if (x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad) { this.blocked[j * this.nx + i] = 1; break; }
      }
    }
  }
  // pad 讓子彈有體積
  hit(a, b, pad = 0) {
    let t = Infinity;
    for (const k of this.boxes) t = Math.min(t, segBox(a, b, k.x0 - pad, k.y0 - pad, k.z0 - pad, k.x1 + pad, k.y1 + pad, k.z1 + pad));
    return t;
  }
  clear(a, b) { return this.hit(a, b) === Infinity; }
  cell(x, z) {
    const i = Math.max(0, Math.min(this.nx - 1, Math.floor(x + HALF_X)));
    const j = Math.max(0, Math.min(this.nz - 1, Math.floor(z + HALF_Z)));
    return j * this.nx + i;
  }
  center(c) { return { x: (c % this.nx) - HALF_X + 0.5, z: Math.floor(c / this.nx) - HALF_Z + 0.5 }; }

  // 廣度優先搜尋；到不了目標時走到最接近的地方
  path(from, to) {
    const { nx, nz, blocked } = this;
    const s = this.cell(from.x, from.z), g = this.cell(to.x, to.z);
    if (s === g) return [];
    const prev = new Int32Array(nx * nz).fill(-1);
    const q = [s]; prev[s] = s;
    let best = s, bestD = Infinity;
    const gx = g % nx, gz = (g / nx) | 0;
    for (let h = 0; h < q.length; h++) {
      const c = q[h], i = c % nx, j = (c / nx) | 0;
      const d = Math.hypot(i - gx, j - gz);
      if (d < bestD) { bestD = d; best = c; }
      if (c === g) break;
      const open = (a, b) => a >= 0 && b >= 0 && a < nx && b < nz && (!blocked[b * nx + a] || !!blocked[c]);
      for (const [dx, dz] of DIRS) {
        const a = i + dx, b = j + dz;
        if (!open(a, b)) continue;
        if (dx && dz && !(open(a, j) && open(i, b))) continue;
        const n = b * nx + a;
        if (prev[n] < 0) { prev[n] = c; q.push(n); }
      }
    }
    const out = [];
    for (let c = best; c !== s; c = prev[c]) out.push(this.center(c));
    return out.reverse();
  }
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
