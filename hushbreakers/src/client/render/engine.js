// 繪圖引擎：畫質分級、後製（光暈）、動態解析度
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { bakeSky } from './sky.js';
export const QUALITY = {
  low:  { name: '流暢', pr: 1,    shadow: 0,    dynShadow: false, bloom: false, fx: .5, dust: 0, sky: 512 },
  mid:  { name: '標準', pr: 1.5,  shadow: 1024, dynShadow: false, bloom: false, fx: .8, dust: 30, sky: 640 },
  high: { name: '精緻', pr: 2,    shadow: 2048, dynShadow: true,  bloom: true,  fx: 1,  dust: 60, sky: 1024 },
};
// 自動化測試用（沒有顯示卡的環境）
export const TINY = { ...QUALITY.low, name: 'tiny', pr: .3, fx: .3, sky: 64, skip: 8 };
export function autoQuality() { const touch = matchMedia('(pointer: coarse)').matches, mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4; let gpu = ''; try { const g = document.createElement('canvas').getContext('webgl'), e = g.getExtension('WEBGL_debug_renderer_info'); gpu = e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; g.getExtension('WEBGL_lose_context')?.loseContext(); } catch { } if (/swiftshader|llvmpipe|software/i.test(gpu)) return 'low'; if (touch) return mem >= 6 && cores >= 8 ? 'mid' : 'low'; return /intel/i.test(gpu) && !/iris|arc/i.test(gpu) ? 'mid' : cores >= 6 ? 'high' : 'mid'; }
export class Engine {
  constructor(canvas, quality) {
    this.canvas = canvas; this.qn = quality; this.q = QUALITY[quality] || TINY; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: !this.q.bloom, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = THREE.CustomToneMapping; r.shadowMap.enabled = !!this.q.shadow; r.shadowMap.type = THREE.PCFShadowMap; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(78, 1, .06, 420); this.scene.add(this.cam); this.sky = bakeSky(r, this.q.sky); this.sat = 1; this.scale = 1; this.acc = []; this.fov = 78;
    if (this.q.bloom) { const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.comp = new EffectComposer(r, rt); this.comp.addPass(new RenderPass(this.scene, this.cam)); this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .24, .5, 1.02); this.comp.addPass(this.bloom); this.comp.addPass(new OutputPass()); }
    this.resize(); addEventListener('resize', this._rs = () => this.resize());
  }
  resize() { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, this.q.pr) * this.scale; this.r.setPixelRatio(pr); this.r.setSize(w, h, false); if (this.comp) { this.comp.setPixelRatio(pr); this.comp.setSize(w, h); } this.cam.aspect = w / h; const a = w / h; this.base = this.near ? a < 1 ? 86 : Math.max(44, Math.min(68, Math.atan(1.12 / a) * 114.6)) : a > 2 ? 66 : a < 1 ? 92 : 74; if (this.near) this.cam.setViewOffset(w, h, 0, h * .07, w, h); else this.cam.clearViewOffset(); this.cam.updateProjectionMatrix(); }
  // 手機對戰：鏡頭拉近一點（橫的手機很寬，不拉近對手會太小），準心往上移，讓出下方給題目
  view(near) { if (!!this.near === near) return; this.near = near; this.resize(); }
  render(dt) {
    if (this.q.skip && (this.sk = (this.sk || 0) + 1) % this.q.skip) return;
    const f = this.fov * 0 + this.base + (this.kick || 0); if (Math.abs(f - this.cam.fov) > .05) { this.cam.fov = f; this.cam.updateProjectionMatrix(); }
    this.r.toneMappingExposure = this.sat; if (this.comp) this.comp.render(); else this.r.render(this.scene, this.cam);
    // 太慢就自動降解析度（每 1.5 秒檢查一次）
    if (dt > 0 && dt < .25) { this.acc.push(dt); if (this.acc.length >= 90) { const a = this.acc.sort((x, y) => x - y)[60]; this.acc = []; const s = this.scale; if (a > 1 / 40 && s > .55) this.scale = Math.max(.55, s * .85); else if (a < 1 / 58 && s < 1) this.scale = Math.min(1, s * 1.08); if (s !== this.scale) this.resize(); this.fps = 1 / a; } }
  }
}
