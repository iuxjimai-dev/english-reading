// 第一人稱的手：黃銅音叉，下一顆字彈就浮在兩根叉中間。
import * as THREE from 'three';
import { Builder, M4 } from './mat.js';
import { fork, playerMaterial } from './avatars.js';
import { cellOf } from './atlas.js';
export class ViewModel {
  constructor(cam, atlas, color) {
    this.g = new THREE.Group(); cam.add(this.g); const B = new Builder(); B.add(new THREE.SphereGeometry(.095, 20, 16), { color: 0xf6ead2, matrix: M4(.012, -.19, .025, 0, 1.02, .98, .95) }); B.add(new THREE.CapsuleGeometry(.03, .075, 6, 12), { color: 0xf6ead2, matrix: M4(-.055, -.125, .05, 0, 1, 1, 1, -.35, -.5) }); for (let i = 0; i < 3; i++) B.add(new THREE.SphereGeometry(.034, 12, 10), { color: 0xf6ead2, matrix: M4(-.075, -.17 - i * .042, -.02, 0, 1, .82, 1.5) }); B.add(new THREE.LatheGeometry([[.07, 0], [.1, .03], [.125, .16], [.17, .42]].map(q => new THREE.Vector2(...q)), 22), { color: new THREE.Color(1, 0, 1), matrix: M4(.03, -.255, .055, 0, 1, 1, 1, 2.35, -.28) }); B.add(new THREE.TorusGeometry(.088, .02, 10, 24), { color: 0xd99a3e, metal: 1, matrix: M4(.032, -.262, .062, 0, 1, 1, 1, .78, -.1) }); fork(B, .62, M4(0, .0, 0));
    this.mat = playerMaterial(color); this.m = new THREE.Mesh(B.geometry(), this.mat); this.m.frustumCulled = false; this.g.add(this.m); this.g.scale.setScalar(.54);
    this.letter = new THREE.Mesh(new THREE.PlaneGeometry(.3, .3), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: atlas }, k: { value: 0 }, c: { value: new THREE.Color(color) }, a: { value: 1 } }, vertexShader: 'varying vec2 u;uniform float k;void main(){u=(vec2(mod(k,8.),3.-floor(k/8.))+uv)/vec2(8.,4.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D t;uniform vec3 c;uniform float a;varying vec2 u;void main(){float q=texture2D(t,u).a;gl_FragColor=vec4(mix(c*1.25,vec3(1.05),q*q*.45)*q*a,1.);}' })); this.letter.renderOrder = 12; this.g.add(this.letter);
    this.t = 0; this.kick = 0; this.sw = new THREE.Vector2(); this.pop = 0; this.ch = ''; this.low = 0;
  }
  color(c) { this.mat.userData.uH.value.set(c); this.letter.material.uniforms.c.value.set(c); }
  fire() { this.kick = 1; }
  set(ch) { if (ch !== this.ch) { this.ch = ch; this.pop = 1; if (ch) this.letter.material.uniforms.k.value = cellOf(ch); } }
  tip(v) { this.letter.getWorldPosition(v); return v; }
  update(dt, speed, dyaw, dpitch, voice, cam, alive, silent) {
    const aspect = cam.aspect, z = Math.tan(cam.fov * Math.PI / 360) / .754, near = !!cam.view && cam.view.enabled;
    this.t += dt * (1.5 + speed * 1.25); this.kick = Math.max(0, this.kick - dt * 6.5); this.pop = Math.max(0, this.pop - dt * 6); this.sw.x += (dyaw * 2.2 - this.sw.x) * Math.min(1, 9 * dt); this.sw.y += (dpitch * 2.2 - this.sw.y) * Math.min(1, 9 * dt); this.low += (((alive ? 0 : 1) + (silent ? .35 : 0)) - this.low) * Math.min(1, 7 * dt);
    const x = Math.min(.47, .15 + aspect * .15), b = speed * .0024; this.g.scale.setScalar(.54 * z * (near ? .74 : 1)); this.g.position.set(x + Math.sin(this.t) * b + this.sw.x * .05, -.262 + Math.abs(Math.cos(this.t)) * b - this.low * .5 - this.sw.y * .04, -.56 + this.kick * .07); this.g.position.x *= z * (near ? 1.02 : 1); this.g.position.y *= z * (near ? 1.2 : 1); this.g.rotation.set(-.12 + this.kick * .28 + this.sw.y * .2, .18 + this.sw.x * .25, -.1 + this.sw.x * .15);
    this.mat.userData.uV.value = Math.min(1, .15 + voice / 55); const s = this.ch ? (1 + this.pop * .7) * (1 + Math.sin(performance.now() * .006) * .05) : 0; this.letter.scale.setScalar(Math.max(.001, s)); this.letter.position.set(0, .275, .0); this.letter.material.uniforms.a.value = silent ? .15 : 1; this.g.visible = this.low < .98;
  }
  dispose() { this.g.parent && this.g.parent.remove(this.g); this.mat.dispose(); this.m.geometry.dispose(); this.letter.material.dispose(); }
}
