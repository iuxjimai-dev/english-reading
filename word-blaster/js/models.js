import * as THREE from '../vendor/three.module.min.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { ramp } from './world.js?v=10';

// 把很多小零件合成一個模型，每個零件有自己的顏色。零件越少次繪製，手機越順。
const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
export function merged(parts, shadow = false) {
  const pos = [], nor = [], col = [], c = new THREE.Color(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const [geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0] of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    c.set(color);
    const p = g.attributes.position;
    pos.push(...p.array); nor.push(...g.attributes.normal.array);
    for (let i = 0; i < p.count; i++) col.push(c.r, c.g, c.b);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.Mesh(out, mat);
  mesh.castShadow = shadow;
  return mesh;
}
export const box = (w, h, d, r = 0.05) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
const cyl = (a, b, h, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
const ball = (r) => new THREE.SphereGeometry(r, 12, 9);
const arc = (r, t, a) => new THREE.TorusGeometry(r, t, 8, 12, a);
const O = 0xff8a3d, Y = 0xffc933, B = 0x3b8fe0, R = 0xef5a4c, G = 0x59b85c, K = 0x34424e, P = 0xfffdf3, C = 0x7fe0ff, BR = 0xb9713a;
const HP = Math.PI / 2;

// 槍口一律朝 -Z
const GUNS = {
  bubble: () => [[box(.15, .17, .46), O, 0, .1, -.16], [box(.12, .24, .13), Y, 0, -.06, .02], [box(.13, .2, .15), C, 0, .26, -.1], [new THREE.TorusGeometry(.1, .035, 8, 16), Y, 0, .1, -.42]],
  banana: () => [[arc(.34, .085, 2), 0xffd93b, 0, -.2, -.2, 0, HP, 0], [ball(.06), BR, 0, .13, -.27], [box(.11, .24, .13), G, 0, -.05, .02], [cyl(.07, .07, .16), K, 0, .1, -.48, HP]],
  sword: () => [[box(.13, .13, 1.15), 0x9fe86b, 0, .02, -.78], [box(.05, .15, 1), P, 0, .02, -.76], [box(.44, .12, .1), Y, 0, .02, -.17], [cyl(.055, .055, .3), R, 0, .02, 0, HP], [ball(.08), Y, 0, .02, .17]],
  dog: () => [[box(.2, .2, .3), 0xf0b878, 0, .12, -.12], [box(.13, .11, .14), P, 0, .08, -.32], [ball(.04), K, 0, .13, -.4], [box(.06, .18, .12), BR, -.13, .14, -.08], [box(.06, .18, .12), BR, .13, .14, -.08], [ball(.025), K, -.055, .19, -.275], [ball(.025), K, .055, .19, -.275], [box(.12, .24, .13), BR, 0, -.06, .02], [cyl(.03, .02, .14), BR, 0, .26, .06, .6]],
  scatter: () => [[cyl(.09, .13, .55), 0xff7bac, 0, .1, -.32, HP], [ball(.17), C, 0, .26, -.02], [ball(.06), R, .05, .31, -.08], [ball(.06), Y, -.06, .3, .02], [box(.14, .16, .3), Y, 0, .06, .06], [box(.12, .24, .13), B, 0, -.08, .1], [cyl(.15, .11, .1), P, 0, .1, -.6, HP]],
  water: () => [[box(.16, .2, .62), B, 0, .1, -.18], [cyl(.13, .13, .36), C, 0, .3, -.06, HP], [ball(.06), O, 0, .3, .16], [cyl(.045, .045, .24), O, 0, .12, -.58, HP], [box(.12, .24, .13), O, 0, -.07, .04], [box(.11, .18, .11), Y, 0, -.05, -.32]],
  sniper: () => [[box(.12, .16, .7), G, 0, .08, -.1], [cyl(.04, .04, .7), K, 0, .11, -.75, HP], [cyl(.06, .06, .12), O, 0, .11, -1.1, HP], [cyl(.065, .065, .36), K, 0, .25, -.14, HP], [cyl(.085, .065, .09), C, 0, .25, -.36, HP], [box(.1, .2, .3), Y, 0, .02, .36], [box(.1, .22, .12), Y, 0, -.08, .06]],
  pie: () => [[cyl(.2, .17, .7, 18), R, 0, .16, -.2, HP], [cyl(.23, .23, .08, 18), P, 0, .16, -.54, HP], [cyl(.19, .19, .08, 18), BR, 0, .16, -.58, HP], [ball(.13), P, 0, .16, -.6], [box(.12, .24, .13), Y, 0, -.08, .06], [box(.1, .16, .1), Y, 0, -.05, -.32]],
};
const guns = {};
export function gunMesh(id) {
  guns[id] ??= merged(GUNS[id]()).geometry;
  const m = new THREE.Mesh(guns[id], mat); return m;
}

// 有造型的子彈；其他武器用彩色圓球
const sphere = new THREE.SphereGeometry(1, 12, 9);
const SHOTS = {
  bossx: () => [[box(.2, .95, .2), 0xef3b3b, 0, 0, 0, 0, 0, .785], [box(.2, .95, .2), 0xef3b3b, 0, 0, 0, 0, 0, -.785]],
  banana: () => [[arc(.24, .075, 2.4), 0xffd93b], [ball(.05), BR, .24, 0, 0]],
  dog: () => [[cyl(.06, .06, .34), P, 0, 0, 0, HP], ...[-1, 1].flatMap((z) => [[ball(.09), P, .07, 0, z * .18], [ball(.09), P, -.07, 0, z * .18]])],
  pie: () => [[cyl(.34, .24, .14, 16), BR], [cyl(.29, .29, .1, 16), P, 0, .07, 0], [ball(.09), R, 0, .16, 0]],
};
const looks = {};
export function shotLook(w) {
  return looks[w.id] ??= SHOTS[w.id]
    ? { geo: merged(SHOTS[w.id]()).geometry, mat, scale: 1.15, spin: true }
    : { geo: sphere, mat: new THREE.MeshPhongMaterial({ color: w.color, transparent: true, opacity: 0.88, shininess: 140 }), scale: w.radius };
}

// 斜放、裁掉空白，再放大到剛好填滿圖示
function trim(src, angle) {
  const W = src.width, H = src.height, a = document.createElement('canvas'), g = a.getContext('2d', { willReadFrequently: true });
  a.width = a.height = W;
  g.translate(W / 2, W / 2); g.rotate(angle); g.drawImage(src, -W / 2, -H / 2);
  const d = g.getImageData(0, 0, W, W).data; let x0 = W, y0 = W, x1 = 0, y1 = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 20) { const x = (i >> 2) % W, y = ((i >> 2) / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const o = document.createElement('canvas'); o.width = 196; o.height = 140;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, k = Math.min(188 / w, 132 / h);
  if (w > 0) o.getContext('2d').drawImage(a, x0, y0, w, h, 98 - w * k / 2, 70 - h * k / 2, w * k, h * k);
  return o.toDataURL('image/png');
}

// 圖示：直接拿遊戲裡的模型拍照，圖示和實物一定一樣。用完要呼叫 end，並重新設定畫面大小
export function snapper(renderer) {
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1.4, 0.1, 20), old = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio();
  s.add(new THREE.HemisphereLight(0xffffff, 0xd8e0d8, 1.9));
  const l = new THREE.DirectionalLight(0xffffff, 2); s.add(l);
  renderer.setPixelRatio(1); renderer.setSize(392, 280, false); renderer.setClearColor(0, 0);
  return {
    scene: s,
    shoot(m, dir, ball, angle = 0) {
      s.add(m); if (!ball) m.geometry.computeBoundingSphere();
      const { center, radius } = ball || m.geometry.boundingSphere, d = new THREE.Vector3(...dir).normalize();
      l.position.set(d.x * 4 + 1, 5, d.z * 3 + (d.z < -0.6 ? 0 : 2)); cam.position.copy(center).addScaledVector(d, radius / Math.sin(0.21) * (ball ? 1 : 0.92)); cam.lookAt(center);
      renderer.render(s, cam); s.remove(m); return trim(renderer.domElement, angle);
    },
    end() { renderer.setPixelRatio(ratio); renderer.setSize(old.x, old.y, false); },
  };
}
export function makeIcons(renderer, list) {
  const s = snapper(renderer), out = {};
  for (const w of list) out[w.id] = s.shoot(gunMesh(w.id), [2.4, 1.1, -1], null, w.id === 'sword' || w.id === 'sniper' ? -0.5 : 0);
  return out;
}
