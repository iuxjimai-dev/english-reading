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

const C = { R: 0xef5a4c, B: 0x3b8fe0, Y: 0xffc933, G: 0x59b85c, V: 0x8a63c9, O: 0xff8a3d };
const cyl = (a, b, h, n = 24) => new THREE.CylinderGeometry(a, b, h, n), ball = (r) => new THREE.SphereGeometry(r, 18, 12);
// 切割墊那種格線地板
const grid = (base, thin, thick) => (c, W, H) => {
  c.fillStyle = base; c.fillRect(0, 0, W, H); const s = W / (HALF_X * 2);
  for (let i = 0; i <= 44; i++) { c.fillStyle = i % 4 ? thin : thick; const t = i % 4 ? 1.5 : 3; c.fillRect(i * s - t / 2, 0, t, H); c.fillRect(0, i * s - t / 2, W, t); }
};
// 三張地圖。half 是半邊的配置，另一半自動旋轉 180 度產生，雙方才公平；mid 是中間的橋。
// 每一項：種類, x, z, 寬(x), 深(z), 高, 顏色, 底部高度, 字母
export const MAPS = {
  desk: {
    name: '書桌', sky: ['#8fd0ee', '#c3e8f3', '#e2f3ee'], fog: 0xbfe6f2, hemi: [0xffffff, 0xcfe0c8, 1.7], sun: [0xfff2d8, 2], ground: 0xe0ac6b, mini: ['#3fa57e', '#24604a'], floor: grid('#3fa57e', '#55b48f', '#8fd4b6'),
    half: [
      ['book', -16, -9, 5, 3.6, 0.4, C.R], ['book', -16.4, -9.3, 4, 2.8, 0.4, C.B, 0.4], ['book', -16.8, -9.5, 3, 2, 0.4, C.Y, 0.8],
      ['eraser', -14.5, 4.5, 2.4, 5, 1.7, C.B], ['pencil', -8.5, -3, 0.9, 7, 0.9, 0xffb81f],
      ['block', -9, 8.5, 2, 2, 2, C.R, 0, 'A'], ['block', -7, 8.5, 2, 2, 2, C.G, 0, 'B'], ['block', -8, 8.5, 2, 2, 2, C.Y, 2, 'C'],
      ['book', -4.2, 4, 3.6, 2.4, 1.1, C.V], ['block', -9.5, -11, 1.6, 1.6, 1.6, C.B, 0, 'D'], ['eraser', -3, -10, 4.4, 1.8, 1.4, C.G], ['block', -3.4, -1.2, 1.6, 1.6, 2, C.O, 0, 'E'],
    ],
    mid: [['book', 0, 5.2, 2.2, 2.2, 2.3, C.B], ['book', 0, -5.2, 2.2, 2.2, 2.3, C.R], ['ruler', 0, 0, 1.6, 12.6, 0.16, 0, 2.3]], rim: 'ruler',
    deco(d) {
      d(cyl(5, 4.6, 12), C.R, -32, 6, -26);
      [[-34, C.Y, .1], [-31, C.B, -.12], [-29.5, C.G, -.2]].forEach(([x, c, z]) => d(cyl(.8, .8, 16, 6), c, x, 13, -26, 0, z));
      d(new THREE.BoxGeometry(16, 5, 11), C.B, 30, 2.5, -27); d(new THREE.BoxGeometry(14, 4, 10), C.Y, 31, 7, -27.5); d(new THREE.BoxGeometry(12, 3, 9), C.R, 30, 10.5, -27);
      d(cyl(5, 5, 9), 0xfffdf3, 30, 4.5, 28); d(new THREE.TorusGeometry(2.8, .7, 10, 20), 0xfffdf3, 36, 4.5, 28); d(new THREE.BoxGeometry(9, 9, 9), C.G, -32, 4.5, 26);
    },
  },
  lunch: {
    name: '便當', sky: ['#ffd9b0', '#ffeccf', '#fff7e6'], fog: 0xffeccf, hemi: [0xffffff, 0xf3dcc0, 1.75], sun: [0xfff0d0, 2], ground: 0xc98a52, mini: ['#e9c9a0', '#9a6a3c'],
    floor(c, W, H) { const s = W / 22; for (let j = 0; j * s < H; j++) for (let i = 0; i < 22; i++) { c.fillStyle = i % 2 && j % 2 ? '#f2ab9b' : i % 2 || j % 2 ? '#f9d3c6' : '#fff1e4'; c.fillRect(i * s, j * s, s + 1, s + 1); } },
    half: [
      ['rice', -13.6, -7.6, 2.8, 2, 2.4], ['rice', -13.6, 7.8, 2.8, 2, 2.4], ['egg', -12.6, 0, 1.8, 4, 1.3], ['sausage', -7.6, 4.6, 6, 1, 1, 0xe8604c], ['sausage', -7.6, 5.7, 6, 1, 1, 0xe8604c],
      ['broccoli', -8.4, -4.6, 1.8, 1.8, 2.2], ['broccoli', -6.4, -6.2, 1.8, 1.8, 2.2], ['milk', -16.6, 12, 2.6, 2.6, 4, C.B], ['pudding', -4.2, -0.9, 2, 2, 1.7],
      ['egg', -3.6, 10.6, 4, 1.8, 1.3], ['tomato', -9.8, 11.6, 2, 2, 1.4], ['egg', -16, -12, 3.6, 1.8, 1.3], ['rice', -4.4, -11.4, 2.6, 2, 2.2],
    ],
    mid: [['pudding', 0, 5.2, 2.2, 2.2, 2.3], ['pudding', 0, -5.2, 2.2, 2.2, 2.3], ['sticks', 0, 0, 1.6, 12.6, 0.2, 0xb5532f, 2.3]], rim: 'rim',
    deco(d) {
      d(ball(7), C.R, -32, 6.5, -26); d(cyl(.35, .45, 4, 8), 0x7a4a24, -32, 14.5, -26, 0, .2); d(new THREE.SphereGeometry(1.6, 12, 8), C.G, -29.8, 14.6, -26);
      d(cyl(4, 4, 15), 0x5cc0c9, 30, 7.5, -27); d(cyl(4.3, 4.3, 3), 0xfffdf3, 30, 16, -27); d(cyl(2, 2.4, 1.6), C.O, 30, 18, -27);
      d(cyl(7, 4.5, 6), 0xfffdf3, 31, 3, 27); d(cyl(6.3, 6.3, .5), 0xf2a65a, 31, 5.9, 27); d(new THREE.BoxGeometry(10, 5, 8), 0xf7d774, -31, 2.5, 26); d(new THREE.BoxGeometry(10.4, 1, 8.4), 0xc98a3c, -31, 5.4, 26);
    },
  },
  night: {
    name: '星空', sky: ['#141b45', '#2c3a78', '#56609f'], fog: 0x3a4785, hemi: [0xc9d4ff, 0x5a5f98, 1.75], sun: [0xffe9b8, 1.7], ground: 0x4a3f63, mini: ['#33407f', '#141b3d'], stars: true,
    floor(c, W, H) {
      grid('#3b4a92', '#4656a3', '#6474c4')(c, W, H); let n = 7; const q = () => (n = (n * 16807) % 2147483647) / 2147483647;
      for (let k = 0; k < 46; k++) { const x = q() * W, y = q() * H, z = 5 + q() * 9; c.fillStyle = k % 3 ? '#ffe58a' : '#a9c4ff'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - 1.57, l = i % 2 ? z * .45 : z; c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); } c.fill(); }
    },
    half: [
      ['clock', -11.4, -6.6, 2.4, 1.6, 2.8, C.R], ['book', -12.6, 3, 2.8, 5, 1, C.V], ['book', -12.6, 3.4, 2.4, 3.6, 0.9, 0x5cc0c9, 1], ['pencil', -7, 8, 0.9, 7, 0.9, C.O], ['eraser', -8.8, -1.4, 1.8, 4.2, 1.6, 0xff8fb8],
      ['block', -3.4, 3.6, 1.6, 1.6, 2, C.Y, 0, 'A'], ['block', -5, -6.6, 2, 2, 2, C.B, 0, 'B'], ['block', -3, -6.6, 2, 2, 2, C.G, 0, 'C'], ['block', -4, -6.6, 2, 2, 2, C.R, 2, 'D'],
      ['book', -16.2, 11, 5, 3.6, 0.4, C.B], ['book', -16.5, 11.3, 4, 2.8, 0.4, C.Y, 0.4], ['book', -16.8, 11.5, 3, 2, 0.4, C.R, 0.8], ['eraser', -16.2, -11.6, 4.4, 1.8, 1.4, C.G], ['clock', -4, 12, 2.4, 1.6, 2.8, 0x5cc0c9],
    ],
    mid: [['book', -5.2, 0, 2.2, 2.2, 2.3, C.V], ['book', 5.2, 0, 2.2, 2.2, 2.3, C.V], ['ruler', 0, 0, 12.6, 1.6, 0.16, 0, 2.3]], rim: 'ruler',
    deco(d) {
      d(cyl(5, 6, 1.6), C.R, -31, .8, -25); d(cyl(.6, .6, 17, 10), 0xc6d2dc, -31, 9, -25, 0, -.18); d(cyl(2.2, 5, 5), C.R, -26, 18, -23, .25, .5); d(ball(2.4), 0xfff3b0, -25, 16, -22.4);
      d(ball(6), 0xfff0b8, 34, 30, -44); d(new THREE.BoxGeometry(15, 4, 11), C.B, 30, 2, -27); d(new THREE.BoxGeometry(13, 4, 10), 0x5cc0c9, 31, 6, -27); d(cyl(5, 5, 9), 0xff8fb8, 30, 4.5, 27); d(new THREE.TorusGeometry(2.8, .7, 10, 20), 0xff8fb8, 36, 4.5, 27); d(new THREE.BoxGeometry(8, 8, 8), C.V, -31, 4, 26);
    },
  },
};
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

// 圓形的食物和鬧鐘
const ROUND = {
  sausage: (w, h, d, c) => [[new THREE.CapsuleGeometry(h / 2, Math.max(w, d) - h, 6, 16), c, 0, h / 2, 0, w > d ? 0 : Math.PI / 2, w > d ? Math.PI / 2 : 0], ...[-0.25, 0, 0.25].map((k) => [new THREE.BoxGeometry(w > d ? 0.12 : h * 0.6, 0.08, w > d ? h * 0.6 : 0.12), 0x9c3527, w > d ? k * w : 0, h * 0.98, w > d ? 0 : k * d])],
  broccoli: (w, h) => [[cyl(w * 0.24, w * 0.3, h * 0.55, 10), 0xb7dc8a, 0, h * 0.27, 0], [ball(w * 0.42), 0x3f9a4a, 0, h * 0.76, 0], ...[0, 1, 2, 3, 4].map((i) => [ball(w * 0.27), i % 2 ? 0x4cab55 : 0x3f9a4a, Math.cos(i * 1.257) * w * 0.3, h * 0.62, Math.sin(i * 1.257) * w * 0.3])],
  pudding: (w, h) => [[cyl(w * 0.42, w * 0.53, h * 0.8, 28), 0xffdf7a, 0, h * 0.4, 0], [cyl(w * 0.4, w * 0.44, h * 0.2, 28), 0x9a5427, 0, h * 0.9, 0]],
  tomato: (w, h) => [[new THREE.SphereGeometry(w * 0.52, 20, 14).scale(1, h / w / 1.04, 1), 0xf0503f, 0, h * 0.5, 0], ...[0, 1, 2, 3, 4].map((i) => [new THREE.BoxGeometry(0.16, 0.06, 0.6).translate(0, 0, 0.26).rotateY(i * 1.257), 0x3f9a4a, 0, h * 0.99, 0])],
  clock: (w, h, d, c) => [[new RoundedBoxGeometry(w, h * 0.8, d, 3, 0.35), c, 0, h * 0.46, 0], ...[-1, 1].flatMap((k) => [[cyl(w * 0.33, w * 0.33, 0.06, 28), 0xfffdf3, 0, h * 0.48, k * d / 2, Math.PI / 2], [new THREE.BoxGeometry(0.1, h * 0.24, 0.05), 0x24352e, 0, h * 0.58, k * (d / 2 + 0.05)], [new THREE.BoxGeometry(w * 0.2, 0.1, 0.05), 0x24352e, w * 0.09, h * 0.48, k * (d / 2 + 0.05)], [ball(w * 0.15), 0xffc933, k * w * 0.27, h * 0.9, 0]]), [cyl(0.07, 0.07, 0.3, 8), 0xffc933, 0, h * 0.94, 0]],
};
export function buildWorld(parent, shadows, id = 'desk') {
  const M = MAPS[id] || MAPS.desk, scene = new THREE.Group(); parent.add(scene);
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
    } else if (kind === 'rice') {   // 飯糰
      part(w, h * 0.62, d, 0, h * 0.31, 0, toon(0xfffdf6), 0.35); part(w * 0.66, h * 0.62, d * 0.94, 0, h * 0.68, 0, toon(0xfffdf6), 0.4);
      part(w * 0.46, h * 0.5, d + 0.05, 0, h * 0.25, 0, toon(0x2f4038), 0.05);
    } else if (kind === 'egg') {   // 玉子燒
      const X = w > d; part(w, h, d, 0, h / 2, 0, toon(0xffd65c), 0.22);
      for (const k of [-0.3, 0, 0.3]) part(X ? 0.1 : w + 0.03, h + 0.03, X ? d + 0.03 : 0.1, X ? k * w : 0, h / 2, X ? 0 : k * d, toon(0xf0a83c), 0.04);
    } else if (kind === 'milk') {   // 牛奶盒
      part(w, h * 0.72, d, 0, h * 0.36, 0, toon(0xfffdf6), 0.06); part(w + 0.04, h * 0.2, d + 0.04, 0, h * 0.2, 0, toon(color), 0.05);
      const top = new THREE.Mesh(cyl(w * 0.2, w * 0.72, h * 0.2, 4), toon(color)); top.rotation.y = Math.PI / 4; top.position.y = h * 0.82; top.castShadow = shadows; g.add(top); part(w * 0.94, h * 0.1, 0.16, 0, h * 0.95, 0, toon(0xfffdf6), 0.04);
    } else if (kind === 'sticks') {   // 筷子橋
      const L = Math.max(w, d), X = w > d; for (const k of [-0.27, 0.27]) part(X ? L : 0.74, h, X ? 0.74 : L, X ? 0 : k * 1.6, h / 2, X ? k * 1.6 : 0, toon(color), 0.08);
      for (const k of [-0.42, 0.42]) for (const q of [-0.27, 0.27]) part(X ? 0.3 : 0.77, h + 0.03, X ? 0.77 : 0.3, X ? k * L : q * 1.6, h / 2, X ? q * 1.6 : k * L, toon(0xffc933), 0.05);
    } else if (kind === 'rim') part(w, h, d, 0, h / 2, 0, toon(0xd9483b), 0.12);
    else if (ROUND[kind]) {
      for (const [geo, c, x1, y1, z1, rx = 0, rz = 0] of ROUND[kind](w, h, d, color)) { const m = new THREE.Mesh(geo, toon(c)); m.position.set(x1, y1, z1); m.rotation.set(rx, 0, rz); m.castShadow = m.receiveShadow = shadows; g.add(m); }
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
  for (const [k, x, z, w, d, h, c, y, l] of M.half) {
    add(k, x, z, w, d, h, c, y, l);
    add(k, -x, -z, w, d, h, c, y, FLIP_LETTER[l]);
  }
  // 中央的橋：下面可以走，上面可以站
  for (const m of M.mid) add(...m);
  // 邊界
  add(M.rim, 0, -HALF_Z - 0.4, HALF_X * 2 + 1.6, 0.8, 0.4, 0);
  add(M.rim, 0, HALF_Z + 0.4, HALF_X * 2 + 1.6, 0.8, 0.4, 0);
  add(M.rim, -HALF_X - 0.4, 0, 0.8, HALF_Z * 2, 0.4, 0);
  add(M.rim, HALF_X + 0.4, 0, 0.8, HALF_Z * 2, 0.4, 0);

  // 地板與桌面
  const matTex = canvasTex(1024, 704, M.floor);
  const mat = new THREE.Mesh(new THREE.PlaneGeometry(HALF_X * 2, HALF_Z * 2), new THREE.MeshToonMaterial({ map: matTex, gradientMap: ramp }));
  mat.rotation.x = -Math.PI / 2; mat.position.y = 0; mat.receiveShadow = shadows;
  const desk = new THREE.Mesh(new THREE.BoxGeometry(120, 2, 90), toon(M.ground));
  desk.position.y = -1.06;
  scene.add(mat, desk);

  // 遠處擺設（只有裝飾）
  const deco = (geo, color, x, y, z, rx = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, toon(color)); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); scene.add(m);
  };
  M.deco(deco);
  let stars = null;
  if (M.stars) {
    const p = []; for (let i = 0; i < 260; i++) { const a = Math.random() * 6.283, e = 0.12 + Math.random() * 1.2; p.push(Math.cos(a) * Math.cos(e) * 110, Math.sin(e) * 110, Math.sin(a) * Math.cos(e) * 110); }
    stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)), new THREE.PointsMaterial({ color: 0xfff6cf, size: 3, sizeAttenuation: false, fog: false })); stars.frustumCulled = false;
  }

  // 有貼圖的（字母、尺、地板）保留，其他合併；遠處擺設不產生影子，另外合
  const near = [], far = [];
  scene.traverse((o) => { if (o.isMesh && !o.material.map && o !== desk) (o.parent === scene ? far : near).push(o); });
  mergeStatic(scene, near, shadows); mergeStatic(scene, far, false);
  if (stars) scene.add(stars);
  scene.traverse((o) => { o.updateMatrixWorld(); o.matrixAutoUpdate = false; });

  const world = new World(boxes); world.id = id; world.map = M;
  // 換地圖時把舊的模型和貼圖都釋放掉
  world.dispose = () => { parent.remove(scene); const keep = new Set(mats.values()); scene.traverse((o) => { o.geometry?.dispose(); if (o.material && !keep.has(o.material)) { o.material.map?.dispose(); o.material.dispose(); } }); };
  return world;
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
