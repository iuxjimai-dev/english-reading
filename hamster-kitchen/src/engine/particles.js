// 粒子：蒸氣、煙、火花、愛心、星星、水珠、粉末、泡泡（全部共用一個 Points，省效能）
import * as THREE from 'three';
import { rnd } from '../core/util.js';
const N = 700;
function atlas() { // 8 格圖案畫在一張圖上
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d');

  c.height = 256; const at = (i, f) => { x.save(); x.translate((i % 4) * 128 + 64, Math.floor(i / 4) * 128 + 64); f(); x.restore(); };
  at(0, () => { const g = x.createRadialGradient(0, 0, 0, 0, 0, 60); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.5, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-64, -64, 128, 128); });
  at(1, () => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, 42); x.bezierCurveTo(-70, -6, -44, -52, 0, -22); x.bezierCurveTo(44, -52, 70, -6, 0, 42); x.fill(); });
  at(2, () => { x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, r = i % 2 ? 14 : 54; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.fill(); });
  at(3, () => { x.fillStyle = '#fff'; x.beginPath(); x.arc(0, 0, 30, 0, 7); x.fill(); });
  at(4, () => { x.strokeStyle = '#fff'; x.lineWidth = 6; x.beginPath(); x.arc(0, 0, 40, 0, 7); x.stroke(); x.fillStyle = 'rgba(255,255,255,.2)'; x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(-14, -14, 7, 0, 7); x.fill(); });
  at(5, () => { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(-8, 0, 34, 18, 0.6, 0, 7); x.fill(); });
  at(6, () => { x.fillStyle = '#fff'; x.beginPath(); x.ellipse(0, 26, 16, 12, -0.3, 0, 7); x.fill(); x.fillRect(11, -36, 6, 62); x.beginPath(); x.moveTo(14, -38); x.quadraticCurveTo(44, -24, 30, 4); x.quadraticCurveTo(32, -14, 14, -18); x.fill(); });
  at(7, () => { x.fillStyle = '#fff'; x.fillRect(-22, -14, 44, 28); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const K = { steam: 0, heart: 1, spark: 2, dot: 3, bubble: 4, petal: 5, note: 6, confetti: 7 };
export class Particles {
  constructor(scene) {
    const g = (this.g = new THREE.BufferGeometry()); this.P = new Float32Array(N * 3); this.C = new Float32Array(N * 4); this.S = new Float32Array(N * 3); this.L = []; this.head = 0; this.k = 1;
    for (let i = 0; i < N; i++) this.L.push({ life: 0 });
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.C, 4)); g.setAttribute('sz', new THREE.BufferAttribute(this.S, 3));
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: atlas() }, h: { value: 800 } }, vertexShader: 'attribute vec4 col; attribute vec3 sz; varying vec4 vC; varying vec2 vS; uniform float h; void main(){ vC=col; vS=sz.yz; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=sz.x*h*projectionMatrix[1][1]/-p.z*.5; }', fragmentShader: 'uniform sampler2D t; varying vec4 vC; varying vec2 vS; void main(){ vec2 u=gl_PointCoord-.5; float a=vS.y; u=mat2(cos(a),-sin(a),sin(a),cos(a))*u+.5; if(u.x<0.||u.y<0.||u.x>1.||u.y>1.) discard; float i=vS.x; vec4 c=texture2D(t,vec2((mod(i,4.)+u.x)/4.,1.-(floor(i/4.)+u.y)/2.)); gl_FragColor=vec4(vC.rgb,vC.a*c.a); if(gl_FragColor.a<.01) discard;\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    this.pts = new THREE.Points(g, this.m); this.pts.frustumCulled = false; this.pts.renderOrder = 20; scene.add(this.pts); this.c = new THREE.Color();
  }
  emit(kind, pos, o = {}) {
    if (o.p != null ? Math.random() > o.p * this.k : this.k < 1 && Math.random() > this.k && !o.must) return;
    const q = this.L[this.head], i = this.head; this.head = (this.head + 1) % N; const s = o.spread ?? 0.05;
    Object.assign(q, { life: o.life ?? 1, max: o.life ?? 1, vx: (o.v?.[0] ?? 0) + rnd(-1, 1) * (o.jit ?? 0.1), vy: (o.v?.[1] ?? 0.4) + rnd(-1, 1) * (o.jit ?? 0.1), vz: (o.v?.[2] ?? 0) + rnd(-1, 1) * (o.jit ?? 0.1), g: o.g ?? 0, s0: o.size ?? 0.12, s1: o.size2 ?? o.size ?? 0.12, a: o.alpha ?? 1, sp: o.spin ?? 0, r: o.rot ?? rnd(-0.4, 0.4), k: K[kind], floor: o.floor });
    this.P[i * 3] = pos.x + rnd(-s, s); this.P[i * 3 + 1] = pos.y + rnd(-s, s) * (o.sy ?? 0.4); this.P[i * 3 + 2] = pos.z + rnd(-s, s); this.c.set(o.color ?? '#ffffff'); this.C[i * 4] = this.c.r; this.C[i * 4 + 1] = this.c.g; this.C[i * 4 + 2] = this.c.b;
  }
  burst(kind, pos, n, o) { for (let i = 0; i < n; i++) this.emit(kind, pos, typeof o === 'function' ? o(i) : o); }
  update(dt, h) {
    this.m.uniforms.h.value = h;
    for (let i = 0; i < N; i++) { const q = this.L[i]; if (q.life <= 0) { if (this.S[i * 3]) this.S[i * 3] = 0; continue; } q.life -= dt; q.vy -= q.g * dt; const j = i * 3; this.P[j] += q.vx * dt; this.P[j + 1] += q.vy * dt; this.P[j + 2] += q.vz * dt; if (q.floor != null && this.P[j + 1] < q.floor) { this.P[j + 1] = q.floor; q.vx *= 0.8; q.vz *= 0.8; q.vy = 0; } q.r += q.sp * dt; const t = Math.max(0, q.life / q.max); this.S[j] = q.life > 0 ? q.s1 + (q.s0 - q.s1) * t : 0; this.S[j + 1] = q.k; this.S[j + 2] = q.r; this.C[i * 4 + 3] = q.a * Math.min(1, t * 3) * Math.min(1, (1 - t) * 8); }
    this.g.attributes.position.needsUpdate = this.g.attributes.col.needsUpdate = this.g.attributes.sz.needsUpdate = true;
  }
}
