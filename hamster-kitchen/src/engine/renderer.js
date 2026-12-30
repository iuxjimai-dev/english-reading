// 畫面輸出：燈光、陰影、景深（微縮模型感）、柔光、畫質分級、自動降畫質
import * as THREE from 'three';
import { U, setMatQuality } from './materials.js';
import { clamp, lerp, damp } from '../core/util.js';

export const QUALITY = {
  low: { dpr: 1, shadow: 1024, post: false, msaa: 0, hq: false, fur: 0, parts: 0.5 },
  mid: { dpr: 1.35, shadow: 1024, post: true, msaa: 2, hq: false, fur: 0, parts: 0.8 },
  high: { dpr: 1.75, shadow: 2048, post: true, msaa: 4, hq: true, fur: 7, parts: 1 },
};

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.r.shadowMap.enabled = true; this.r.shadowMap.type = THREE.PCFShadowMap; this.r.toneMapping = THREE.NeutralToneMapping; this.r.toneMappingExposure = 1.0;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(32, 1, 0.1, 120);
    this.pos = new THREE.Vector3(0, 9, 14); this.look = new THREE.Vector3(0, 1, 0); this.fov = 32;
    this.tpos = this.pos.clone(); this.tlook = this.look.clone(); this.tfov = 32; this.camK = 4.5; this.shake = 0;
    // 光
    this.sun = new THREE.DirectionalLight('#fff0dc', 1.95); this.sun.castShadow = true; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.022; this.sun.shadow.radius = 3.2;
    this.hemi = new THREE.HemisphereLight('#efe8ff', '#dcb894', 0.66); this.scene.add(this.sun, this.sun.target, this.hemi);
    this.fill = new THREE.DirectionalLight('#d9c8ff', 0.32); this.fill.position.set(-8, 6, 9); this.scene.add(this.fill);
    this.lamp = new THREE.PointLight('#ffc98a', 0, 14, 1.4); this.lamp.position.set(5, 3.6, 0.5); this.scene.add(this.lamp);
    this.lamp2 = new THREE.PointLight('#ffc98a', 0, 13, 1.4); this.lamp2.position.set(-5, 3.6, 0); this.scene.add(this.lamp2);
    this.sunOff = new THREE.Vector3(-5.5, 11, 7.5); this.focusR = 13; this.focusC = new THREE.Vector3();
    this._env(); this._post(); this.frame = 0; this.dof = 1; this.dofC = 0.5; this.sat = 1; this.warm = 0; this.fade = 0;
    this.setQuality('high');
    addEventListener('resize', () => this.resize());
  }
  _env() { // 反射用的小環境：柔和天空＋幾扇發光的窗
    const s = new THREE.Scene(), g = new THREE.SphereGeometry(10, 24, 16), P = g.attributes.position, c = [], a = new THREE.Color('#fff3ea'), b = new THREE.Color('#cdb9e6'), d = new THREE.Color('#d8b08c'), t = new THREE.Color();
    for (let i = 0; i < P.count; i++) { const y = P.getY(i) / 10; y > 0 ? t.copy(a).lerp(b, y) : t.copy(a).lerp(d, -y); c.push(t.r, t.g, t.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); s.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const w = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 4.2) });
    [[-6, 4, 4, 3, 3], [5, 5, 4, 2.4, 2.4], [0, 8, 0, 4, 4], [2, 3, -7, 3, 2]].forEach(([x, y, z, W, H]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), w); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); });
    const pm = new THREE.PMREMGenerator(this.r); this.scene.environment = pm.fromScene(s, 0.03).texture; this.scene.environmentIntensity = 0.42; pm.dispose();
  }
  _post() {
    const quad = new THREE.PlaneGeometry(2, 2), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc = new THREE.Scene(), mesh = new THREE.Mesh(quad); mesh.frustumCulled = false; sc.add(mesh);
    const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
    const blur = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: vs, fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 d; vec3 px(vec2 u){ vec3 c=texture2D(t,u).rgb; return abs(c.r)+abs(c.g)+abs(c.b)<1e4?clamp(c,0.,4.):vec3(.8); } void main(){ vec3 c=px(vUv)*.227; for(int i=1;i<5;i++){ float w=i==1?.1945:i==2?.1216:i==3?.054:.0162; float o=float(i)*1.35; c+=px(vUv+d*o)*w; c+=px(vUv-d*o)*w; } gl_FragColor=vec4(c,1.); }` });
    const comp = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, b: { value: null }, dof: { value: 1 }, dc: { value: 0.5 }, asp: { value: 1.5 }, sat: { value: 1 }, warm: { value: 0 }, fade: { value: 0 } }, vertexShader: vs, fragmentShader: `
      varying vec2 vUv; uniform sampler2D t,b; uniform float dof,dc,asp,sat,warm,fade;
      void main(){ vec3 s=texture2D(t,vUv).rgb, l=texture2D(b,vUv).rgb; if(!(abs(s.r)+abs(s.g)+abs(s.b)<1e4)) s=l; s=max(s,0.); // 邊緣偶爾會算出負的或壞掉的顏色，不要讓發光把它放大
        float m=smoothstep(.2,.56,abs(vUv.y-dc))*dof; m=max(m, smoothstep(.62,1.,length((vUv-.5)*vec2(1.25,1.)))*.55*dof);
        vec3 c=mix(s,l,clamp(m,0.,.92)); c+=max(l-.86,0.)*.38; c=mix(c,l,.05);
        float g=dot(c,vec3(.3,.59,.11)); c=mix(vec3(g),c,sat*.94); c*=mix(vec3(1.),vec3(1.08,1.,.88),warm);
        float v=length((vUv-.5)*vec2(1.06,1.)); c*=1.-.2*smoothstep(.45,.9,v); c=mix(c,c*c*(3.-2.*min(c,vec3(1.))),.12);
        gl_FragColor=vec4(c*(1.-fade),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.pp = { sc, cam, mesh, blur, comp };
  }
  setQuality(k) {
    this.qName = k; const q = (this.q = QUALITY[k]); setMatQuality(q.hq); this.sun.shadow.mapSize.set(q.shadow, q.shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.dprK = 1; this.resize(true); this.onQuality?.(q);
  }
  resize(force) {
    const w = innerWidth, h = innerHeight; if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, this.q.dpr) * this.dprK; this.w = w; this.h = h;
    this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); this.canvas.style.width = '100%'; this.canvas.style.height = '100%'; this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    if (this.rt) { this.rt.dispose(); this.b1.dispose(); this.b2.dispose(); this.rt = null; }
    if (this.q.post) {
      const W = Math.round(w * dpr), H = Math.round(h * dpr), o = { type: THREE.HalfFloatType };
      this.rt = new THREE.WebGLRenderTarget(W, H, { ...o, samples: this.q.msaa }); this.b1 = new THREE.WebGLRenderTarget(W >> 2, H >> 2, { ...o, depthBuffer: false }); this.b2 = this.b1.clone();
    }
    this.onResize?.();
  }
  // 鏡頭：給位置和看的地方，會慢慢滑過去
  to(pos, look, { fov = 32, k = 4.5, snap = false } = {}) { this.tpos.set(...pos); this.tlook.set(...look); this.tfov = fov; this.camK = k; if (snap) { this.pos.copy(this.tpos); this.look.copy(this.tlook); this.fov = fov; } }
  // 用「停好以後」的鏡頭，算出 3D 的點會在畫面哪裡（離中心幾像素）
  plan(list) { const c = (this.pc ||= new THREE.PerspectiveCamera()), v = new THREE.Vector3(); c.fov = this.tfov; c.aspect = innerWidth / innerHeight; c.near = 0.05; c.position.copy(this.tpos); c.lookAt(this.tlook); c.updateProjectionMatrix(); c.updateMatrixWorld(); return list.map((p) => { v.copy(p).project(c); return { x: (v.x * innerWidth) / 2, y: (-v.y * innerHeight) / 2 }; }); }
  focus(c, r) { this.focusC.copy(c); this.focusR = r; }
  updateCam(dt) {
    const k = this.camK; for (const a of ['x', 'y', 'z']) { this.pos[a] = damp(this.pos[a], this.tpos[a], k, dt); this.look[a] = damp(this.look[a], this.tlook[a], k, dt); }
    // 直向或很窄的畫面：把視角放寬，東西才不會被切掉
    const vp = (this.vp ||= [0, 0, 0]); for (let i = 0; i < 3; i++) vp[i] = damp(vp[i], this.vpT?.[i] || 0, k, dt); const F = (this.fitC ||= [1, 0, 0, 0]), T = this.fitT, P = this.peek; F[3] = damp(F[3], T ? 1 : 0, k, dt); if (T && this.fitS) { this.fitS = 0; if (F[3] < 0.05) { F[0] = T.s; F[1] = T.x; F[2] = T.y; } } F[0] = damp(F[0], T ? T.s * (P?.k || 1) : 1, k, dt); F[1] = damp(F[1], T ? T.x + (P?.x || 0) : 0, k * 1.4, dt); F[2] = damp(F[2], T ? T.y + (P?.y || 0) : 0, k * 1.4, dt); const asp = this.cam.aspect, wide = asp < 1.25 ? lerp(1, 1.75, clamp((1.25 - asp) / 0.7) * (1 - F[3])) : 1; this.fov = damp(this.fov, Math.min(75, this.tfov * wide), k, dt); const H = innerHeight, fit = 1 + (H / Math.max(80, H - vp[0] - vp[1]) - 1) * vp[2]; this.cam.fov = (Math.atan((Math.tan((this.fov * Math.PI) / 360) * fit) / F[0]) * 360) / Math.PI; this.cam.setViewOffset(innerWidth, H, -F[1], (vp[1] - vp[0]) / 2 - F[2], innerWidth, H);
    this.cam.position.copy(this.pos); if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 2); this.cam.position.x += Math.sin(this.frame * 1.7) * this.shake * 0.03; this.cam.position.y += Math.cos(this.frame * 2.3) * this.shake * 0.02; }
    this.cam.lookAt(this.look); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld();
    const s = this.sun, c = this.focusC, R = this.focusR; s.target.position.copy(c); s.position.copy(c).add(this.sunOff.clone().multiplyScalar(Math.max(1, R / 9)));
    const sc = s.shadow.camera; if (sc.right !== R) { sc.left = -R; sc.right = R; sc.top = R; sc.bottom = -R; sc.near = 1; sc.far = 40 + R; sc.updateProjectionMatrix(); }
  }
  render() {
    this.frame++; const r = this.r; r.shadowMap.autoUpdate = this.qName === 'high' || this.frame % 2 === 0;
    if (!this.rt) { r.setRenderTarget(null); r.render(this.scene, this.cam); return; }
    r.setRenderTarget(this.rt); r.render(this.scene, this.cam); this.stats = { calls: r.info.render.calls, tris: r.info.render.triangles };
    const { sc, cam, mesh, blur, comp } = this.pp; mesh.material = blur;
    blur.uniforms.t.value = this.rt.texture; blur.uniforms.d.value.set(1.6 / this.b1.width, 0); r.setRenderTarget(this.b1); r.render(sc, cam);
    blur.uniforms.t.value = this.b1.texture; blur.uniforms.d.value.set(0, 1.6 / this.b1.height); r.setRenderTarget(this.b2); r.render(sc, cam);
    const u = comp.uniforms; u.t.value = this.rt.texture; u.b.value = this.b2.texture; u.dof.value = this.dof; u.dc.value = this.dofC; u.sat.value = this.sat; u.warm.value = this.warm; u.fade.value = this.fade; mesh.material = comp; r.setRenderTarget(null); r.render(sc, cam);
  }
  // 太慢就自動降低解析度，再不行就降一級畫質
  autoTune(ms) {
    if (!this.auto) return; this._a = (this._a ?? ms) * 0.95 + ms * 0.05; this._n = (this._n || 0) + 1; if (this._n < 90) return;
    if (this._a > 30 && this.dprK > 0.72) { this.dprK -= 0.12; this.resize(true); this._n = 0; } else if (this._a > 34 && this.qName !== 'low') { this.setQuality(this.qName === 'high' ? 'mid' : 'low'); this._n = 0; this._a = null; } 
  }
  // 小圖示：把模型拍成透明背景的圖片
  thumb(obj, { size = 128, dir = [0.55, 0.62, 1], pad = 1.12, y = 0, bg = null, lit = 1 } = {}) {
    if (!this.tRT || this.tRT.width !== size) { this.tRT?.dispose(); this.tRT = new THREE.WebGLRenderTarget(size, size, { samples: 4 }); this.tRT.texture.colorSpace = THREE.SRGBColorSpace; }
    if (!this.tSc) { this.tSc = new THREE.Scene(); this.tSc.environment = this.scene.environment; this.tSc.environmentIntensity = 0.75; const k = new THREE.DirectionalLight('#fff2e2', 2.6); k.position.set(-3, 6, 5); const hm = new THREE.HemisphereLight('#f6efff', '#f0d6c0', 1.7); this.tL = [k, hm]; this.tSc.add(k, hm); this.tCam = new THREE.PerspectiveCamera(22, 1, 0.01, 100); }
    const s = this.tSc; s.environmentIntensity = 0.75 * lit; this.tL[0].intensity = 2.6 * lit; this.tL[1].intensity = 1.7 * lit; s.add(obj); obj.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(obj), c = bb.getCenter(new THREE.Vector3()), sp = bb.getBoundingSphere(new THREE.Sphere()).radius;
    const d = new THREE.Vector3(...dir).normalize().multiplyScalar((sp * pad) / Math.sin((22 * Math.PI) / 360)); this.tCam.position.copy(c).add(d); this.tCam.lookAt(c.x, c.y + y, c.z); this.tCam.updateMatrixWorld();
    const r = this.r, pc = r.getClearColor(new THREE.Color()), pa = r.getClearAlpha(), sh = r.shadowMap.enabled; r.shadowMap.enabled = false; r.setClearColor(bg || 0x000000, bg ? 1 : 0); r.setRenderTarget(this.tRT); r.clear(); r.render(s, this.tCam);
    const buf = new Uint8Array(size * size * 4); r.readRenderTargetPixels(this.tRT, 0, 0, size, size, buf); r.setRenderTarget(null); r.setClearColor(pc, pa); r.shadowMap.enabled = sh; s.remove(obj);
    const L = (this.lift ||= Uint8Array.from({ length: 256 }, (_, i) => 255 * (1 - (1 - i / 255) ** 1.35))); // 光打弱一點再把中間調拉亮，白盤子才看得出立體
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const x = cv.getContext('2d'), im = x.createImageData(size, size);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const a = ((size - 1 - j) * size + i) * 4, b = (j * size + i) * 4, al = buf[a + 3] || 0, k = al ? 255 / al : 0; im.data[b] = L[Math.min(255, buf[a] * k) | 0]; im.data[b + 1] = L[Math.min(255, buf[a + 1] * k) | 0]; im.data[b + 2] = L[Math.min(255, buf[a + 2] * k) | 0]; im.data[b + 3] = al; }
    x.putImageData(im, 0, 0); return cv;
  }
}
export { U };
