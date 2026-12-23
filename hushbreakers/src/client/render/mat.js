// 共用材質：一個材質畫完整個場地（顏色、金屬感、自發光寫在頂點上），
// 再加上「共鳴波紋」：有人答對時，光圈會掃過整個世界。
import * as THREE from 'three';
export const PULSES = 6;
export const shared = {
  uTime: { value: 0 }, uBeat: { value: 0 }, uLevel: { value: 0 },
  uPulse: { value: Array.from({ length: PULSES }, () => new THREE.Vector4(0, 0, 0, -1)) },
  uPulseC: { value: Array.from({ length: PULSES }, () => new THREE.Color(0, 0, 0)) },
};
let pi = 0;
export function addPulse(x, y, z, color, power = 1) { const i = pi++ % PULSES; shared.uPulse.value[i].set(x, y, z, 0); shared.uPulseC.value[i].set(color).multiplyScalar(power); }
export function stepPulses(dt) { for (const p of shared.uPulse.value) if (p.w >= 0) { p.w += dt; if (p.w > 2.6) p.w = -1; } }

const HEAD_V = `varying vec3 vWP; attribute float aM; attribute float aE; varying float vM; varying float vE;`;
const HEAD_F = `varying vec3 vWP; varying float vM; varying float vE; uniform float uTime, uBeat, uLevel; uniform vec4 uPulse[${PULSES}]; uniform vec3 uPulseC[${PULSES}];
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 pulseGlow(vec3 w){vec3 g=vec3(0.);for(int i=0;i<${PULSES};i++){float a=uPulse[i].w;if(a<0.)continue;float d=distance(w,uPulse[i].xyz);float r=a*17.;float e=exp(-pow((d-r)/(.55+a*.6),2.))+.18*exp(-max(r-d,0.)*.35)*step(d,r);g+=uPulseC[i]*e*pow(max(0.,1.-a/2.6),1.6);}return g;}`;

export function worldMaterial(opt = {}, extra = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: 0, ...opt });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, extra.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + HEAD_V).replace('#include <begin_vertex>', `#include <begin_vertex>\nvM=aM;vE=aE;vec4 wpq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwpq=instanceMatrix*wpq;\n#endif\nvWP=(modelMatrix*wpq).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD_F + (extra.head || ''))
      .replace('#include <color_fragment>', `#include <color_fragment>\n${extra.color || `float gr=vn(vWP*2.3)*.6+vn(vWP*9.)*.4;diffuseColor.rgb*=.86+.22*gr;float ao=smoothstep(-.1,1.5,vWP.y);diffuseColor.rgb*=mix(.55,1.,ao);`}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=mix(roughness,.27,vM);\n${extra.rough || ''}`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor=mix(metalness,.95,vM);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vE*(1.+uBeat*.6);totalEmissiveRadiance+=pulseGlow(vWP)*(.35+.65*diffuseColor.rgb);\n${extra.emis || ''}`);
  };
  m.customProgramCacheKey = () => 'world' + (extra.key || '');
  return m;
}

// 把很多小零件合併成一個網格
export class Builder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.met = []; this.emi = []; this._c = new THREE.Color(); }
  add(geo, { color = 0xffffff, metal = 0, emis = 0, matrix, tint } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); if (matrix) g.applyMatrix4(matrix); const p = g.attributes.position, n = g.attributes.normal; this._c.set(color);
    for (let i = 0; i < p.count; i++) { this.pos.push(p.getX(i), p.getY(i), p.getZ(i)); this.nor.push(n.getX(i), n.getY(i), n.getZ(i)); let c = this._c, m = metal, e = emis; if (tint) { const t = tint(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), g, i); if (t) { if (t.color !== undefined) c = t.color; if (t.metal !== undefined) m = t.metal; if (t.emis !== undefined) e = t.emis; } } this.col.push(c.r, c.g, c.b); this.met.push(m); this.emi.push(e); }
    g.dispose(); return this;
  }
  geometry() { const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); f('position', this.pos, 3); f('normal', this.nor, 3); f('color', this.col, 3); f('aM', this.met, 1); f('aE', this.emi, 1); return g; }
}
export const M4 = (x, y, z, yaw = 0, sx = 1, sy = sx, sz = sx, pitch = 0, roll = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), new THREE.Vector3(sx, sy, sz));

// 色調：ACES 風格＋「聲量」控制的彩度。toneMappingExposure 借來當彩度（1＝全彩、0＝寂靜的灰）
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/, `vec3 CustomToneMapping( vec3 color ) { float sat=toneMappingExposure; color*=.92; color=clamp((color*(2.35*color+.03))/(color*(2.25*color+.62)+.12),0.,1.); float l=dot(color,vec3(.2126,.7152,.0722)); return clamp(mix(vec3(l)*vec3(.9,.98,1.06),color,sat),0.,1.); }`);
if (!THREE.ShaderChunk.tonemapping_pars_fragment.includes('float sat=toneMappingExposure')) console.warn('tone mapping patch failed');
