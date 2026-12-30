// 材質：黏土、陶瓷、木頭、金屬、玻璃、絨毛、食物（會熟會焦）
import * as THREE from 'three';

export const U = { time: { value: 0 }, rim: { value: new THREE.Color('#ffe9f4') }, rimK: { value: 1 } };
const NOISE = /* glsl */`
float hk_h(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float hk_n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hk_h(i),hk_h(i+vec3(1,0,0)),f.x),mix(hk_h(i+vec3(0,1,0)),hk_h(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hk_h(i+vec3(0,0,1)),hk_h(i+vec3(1,0,1)),f.x),mix(hk_h(i+vec3(0,1,1)),hk_h(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;
const all = new Set();
let HQ = true;
export function setMatQuality(hq) { HQ = hq; all.forEach((m) => { if (hq) m.defines.HK_HQ = 1; else delete m.defines.HK_HQ; m.needsUpdate = true; }); }

// kind：clay / gloss / wood / metal / fur / food / foodWet
function patch(m, kind, { rim = 0.22, noise = 6, bump = 0.35, grain = 0 } = {}) {
  m.defines = { ...(m.defines || {}) }; if (HQ) m.defines.HK_HQ = 1;
  const isFood = kind.startsWith('food');
  m.userData.cook = { value: new THREE.Vector4(0, 0, 0, 0) }; // x 熟度 y 焦 z 醬汁量 w 濕亮
  m.userData.sauce = { value: new THREE.Color('#5a2b12') };
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = U.rim; s.uniforms.uRimK = U.rimK; s.uniforms.uTime = U.time;
    s.uniforms.uCook = m.userData.cook; s.uniforms.uSauce = m.userData.sauce;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vOP; ${isFood ? 'attribute vec3 color2; varying vec3 vC2; varying vec4 vCook; uniform vec4 uCook;\n#ifdef USE_INSTANCING\nattribute vec4 iCook;\n#endif' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      vOP = position; ${isFood ? 'vC2 = color2; vCook = uCook;\n#ifdef USE_INSTANCING\nvCook = iCook; vOP += vec3(instanceMatrix[3].xz*3.,0.).xzy;\n#endif' : ''}`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vOP; uniform vec3 uRim; uniform float uRimK; uniform float uTime; ${isFood ? 'varying vec3 vC2; varying vec4 vCook; uniform vec3 uSauce;' : ''} ${NOISE}`);
    let col = '';
    if (isFood) col = `
      { float d=vCook.x, c=vCook.y; float n=hk_n(vOP*22.); float n2=hk_n(vOP*7.+3.);
        vec3 b=diffuseColor.rgb; b=mix(b, vC2, smoothstep(0.05,.9,d+(n-.5)*.18));
        float br=smoothstep(1.0,1.75,d+(n2-.5)*.45+(n-.5)*.2); b=mix(b, b*vec3(.80,.50,.24), br*.85);
        b=mix(b, uSauce, clamp(vCook.z,0.,1.)*(.55+.35*n2));
        b=mix(b, vec3(.055,.038,.032)+.03*n, smoothstep(.12,.85,c+(n2-.5)*.5*step(.02,c)));
        diffuseColor.rgb=b; }`;
    else if (kind === 'wood') col = `
      { vec3 q=vOP*vec3(1.2,7.,7.); float w=hk_n(q*1.3+hk_n(vOP*2.)*2.); float r=sin((vOP.y*9.+vOP.z*11.+w*3.2)*2.2)*.5+.5;
        diffuseColor.rgb*=mix(.88,1.06,r*.55+w*.45); float g=dot(diffuseColor.rgb,vec3(.3,.59,.11)); diffuseColor.rgb=mix(vec3(g),diffuseColor.rgb,.76)*1.07; }`;
    else col = `
      #ifdef HK_HQ
      { float n=hk_n(vOP*${noise.toFixed(1)}); diffuseColor.rgb*=.955+.09*n; }
      #endif`;
    f = f.replace('#include <color_fragment>', `#include <color_fragment>\n${col}`);
    if (bump > 0) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      #ifdef HK_HQ
      { float hN=hk_n(vOP*${(noise * 5).toFixed(1)}); vec3 dp1=dFdx(vViewPosition), dp2=dFdy(vViewPosition); float h1=dFdx(hN), h2=dFdy(hN);
        vec3 r1=cross(dp2,normal), r2=cross(normal,dp1); float det=dot(dp1,r1); vec3 g=sign(det)*(h1*r1+h2*r2);
        normal=normalize(max(abs(det),1e-9)*normal+g*${(bump * 0.02).toFixed(4)}); }
      #endif`);
    if (isFood) f = f.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor=mix(roughnessFactor,.18,clamp(vCook.w+vCook.z*.6,0.,1.)); roughnessFactor=mix(roughnessFactor,.95,smoothstep(.3,1.,vCook.y));`);
    f = f.replace('#include <opaque_fragment>', `
      { float fr=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.); outgoingLight+=uRim*fr*${rim.toFixed(2)}*uRimK*(.35+.65*diffuseColor.rgb); }
      #include <opaque_fragment>`);
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => `hk-${kind}-${rim}-${noise}-${bump}-${m.defines.HK_HQ ? 1 : 0}`;
  all.add(m); return m;
}
const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
export const MAT = {
  clay: patch(std({ roughness: 0.82, envMapIntensity: 0.55 }), 'clay'),
  gloss: patch(std({ roughness: 0.24, envMapIntensity: 0.95 }), 'gloss', { rim: 0.12, bump: 0, noise: 3 }),
  satin: patch(std({ roughness: 0.5, envMapIntensity: 0.7 }), 'satin', { rim: 0.16, bump: 0.1 }),
  wood: patch(std({ roughness: 0.7, envMapIntensity: 0.5 }), 'wood', { rim: 0.1, bump: 0 }),
  metal: patch(std({ roughness: 0.28, metalness: 0.85, envMapIntensity: 1.25 }), 'metal', { rim: 0.05, bump: 0 }),
  fur: patch(std({ roughness: 0.95, envMapIntensity: 0.45 }), 'fur', { rim: 0.6, noise: 26, bump: 1.1 }),
  food: foodMat(), foodWet: foodMat(true),
  glass: new THREE.MeshStandardMaterial({ color: '#eaf6ff', transparent: true, opacity: 0.2, roughness: 0.06, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: true }),
};
export function foodMat(wet = false, o = {}) {
  const m = patch(std({ roughness: wet ? 0.3 : 0.66, envMapIntensity: wet ? 0.9 : 0.6, ...o }), wet ? 'foodWet' : 'food', { rim: 0.2, noise: 9, bump: 0.4 });
  m.userData.own = true; return m;
}
export const cloneFoodMat = (wet) => foodMat(wet);
export function freeMat(m) { all.delete(m); m.dispose(); }

// ── 絨毛：用好幾層透明殼做出短毛 ──
export function furShellMat(layer, layers) {
  const t = layer / layers;
  const m = std({ roughness: 1, envMapIntensity: 0.35 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = U.rim; s.uniforms.uTime = U.time;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP; uniform float uTime;')
      .replace('#include <begin_vertex>', `vec3 transformed=vec3(position); vOP=position;
        float len=${(0.034).toFixed(3)}*color_len(position);
        vec3 comb=normalize(normal+vec3(0.,-.55,-.12)); transformed+=mix(normal,comb,${t.toFixed(2)})*len*${t.toFixed(3)};`)
      .replace('void main() {', 'float color_len(vec3 p){ float ax=abs(p.x); if(p.z<.12||p.y>.42) return .8; float e=smoothstep(.07,.12,length(vec2(ax-.152,p.y-.235))); float m=smoothstep(.055,.15,length(vec2(p.x*.75,p.y-.105))); return mix(.02,1.,min(e,m)); }\nvoid main() {');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOP; uniform vec3 uRim; ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 q=vOP*118.; float n=hk_n(q); float n2=hk_n(vOP*26.); if(n < ${(0.3 + t * 0.44).toFixed(3)}+ (n2-.5)*.2) discard; diffuseColor.rgb*=${(0.86 + t * 0.2).toFixed(3)}; }`)
      .replace('#include <opaque_fragment>', `{ float fr=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.5); outgoingLight+=uRim*fr*.28*(.4+.6*diffuseColor.rgb); }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'hk-shell-' + layer + '-' + layers;
  return m;
}

// ── 液體表面：兩種顏色的漩渦，攪拌越久越均勻 ──
export function liquidMat({ a = '#ffd56b', b = '#fff8e8', rough = 0.18, opacity = 1 } = {}) {
  const u = { uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uMix: { value: 1 }, uRot: { value: 0 }, uWave: { value: 0 }, uBub: { value: 0 }, uTime: U.time, uLump: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ roughness: rough, envMapIntensity: 1, transparent: opacity < 1, opacity });
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vOP; uniform float uTime,uWave,uBub,uRot; ${NOISE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vOP=position; { float r=length(position.xz); transformed.y+=uWave*(sin(r*26.-uTime*7.)*.006 - (1.-smoothstep(0.,.3,r))*.03);
        transformed.y+=uBub*(hk_n(vec3(position.xz*16.,uTime*3.2))-.45)*.05; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vOP; uniform vec3 uA,uB; uniform float uMix,uRot,uTime,uBub,uLump; ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 p=vOP.xz; float r=length(p); float an=uRot*(1.6-r*2.2); mat2 M=mat2(cos(an),-sin(an),sin(an),cos(an)); p=M*p;
          float n=hk_n(vec3(p*9.,1.))*.6+hk_n(vec3(p*21.,4.))*.4; float k=smoothstep(.44,.56,n);
          vec3 c=mix(mix(uA,uB,k), mix(uA,uB,.42), smoothstep(0.,1.,uMix));
          float l=hk_n(vec3(p*38.,7.)); c=mix(c,vec3(1.),uLump*smoothstep(.62,.78,l)*.8);
          float bb=hk_n(vec3(vOP.xz*30.,uTime*2.4)); c+=uBub*smoothstep(.72,.86,bb)*.16; diffuseColor.rgb=c; }`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        { vec3 fx=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition))); if(!gl_FrontFacing) fx=-fx; if(dot(fx,normal)<0.) fx=-fx; normal=normalize(mix(normal,fx,.75)); }`);
  };
  m.customProgramCacheKey = () => 'hk-liquid';
  return m;
}
export { NOISE };
