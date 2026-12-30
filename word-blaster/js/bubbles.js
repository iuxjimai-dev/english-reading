import * as THREE from '../vendor/three.module.min.js';

// 對戰中的單字泡泡：橫式四顆、直式三顆，漂在玩家前方，打中正確的英文就有獎勵。
export const RULES = {
  first: 2, gap: 3.5,                        // 第一次出現、下一次出現的間隔秒數
  seconds: { easy: 14, normal: 11, hard: 9 },   // 沒打中的話，幾秒後被對手搶走
  heal: 30, teamHeal: 20, power: 6, powerTimes: 1.5,   // 答對：自己補能量、隊友補能量、威力加倍秒數、倍數
  open: 8,                                   // 對手平常有護盾，完全打不動；答對後護盾消失幾秒
  comboOpen: 0.5, comboMax: 4,               // 連續答對：每多一題，護盾多消失幾秒、最多加幾次
  slip: 1.3,                                 // 答對：對手滑倒秒數；答錯：我方全隊滑倒秒數
  wrongHurt: 15, lateHurt: 12, foeHeal: 12,  // 答錯、沒打中時我方全隊扣的能量（最少留 1）；沒打中時對手補的能量
  ultAt: 3, ultDamage: 30, ultSlip: 2,       // 每答對幾個放大招、大招扣的能量、滑倒秒數
  reviveHp: 70, reviveSafe: 2.5,             // 復活後的能量、保護秒數
};
const DIST = 7.5, R = 1.3;

export class Bubbles {
  constructor(scene) {
    this.on = false; this.t = 0; this.life = 0; this.yaw = 0;
    this.list = [0, 1, 2, 3].map(() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256;
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
      sp.renderOrder = 10; sp.visible = false; sp.scale.setScalar(R * 2); scene.add(sp);
      return { cv, tex, sp, w: null, pos: sp.position, hot: false };
    });
  }
  paint(b, hot) {
    b.hot = hot; const g = b.cv.getContext('2d'), words = b.text.split(' ');
    g.clearRect(0, 0, 256, 256);
    g.beginPath(); g.arc(128, 128, 118, 0, 7); g.fillStyle = hot ? '#fff3b8f5' : '#f4fcffeb'; g.fill();
    g.lineWidth = 10; g.strokeStyle = hot ? '#ef8a1d' : '#3b8fe0'; g.stroke();
    g.beginPath(); g.arc(128, 128, 98, 3.6, 4.4); g.lineWidth = 9; g.lineCap = 'round'; g.strokeStyle = '#ffffff'; g.stroke();
    const lines = words.length < 3 ? words : [words.slice(0, -1).join(' '), words.at(-1)];
    let size = b.text.length === 1 ? 132 : 68; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#24352e';
    do { size -= 2; g.font = `800 ${size}px system-ui,sans-serif`; } while (size > 20 && Math.max(...lines.map((l) => g.measureText(l).width)) > 214);
    lines.forEach((l, i) => g.fillText(l, 128, 130 + (i - (lines.length - 1) / 2) * size * 1.08));
    b.tex.needsUpdate = true;
  }
  show(word, options, seconds, yaw) {
    this.word = word; this.on = true; this.t = 0; this.aimT = 0; this.life = seconds; this.yaw = yaw;
    this.n = options.length;
    this.list.forEach((b, i) => { b.w = options[i] || null; b.text = b.w ? b.w.letter || b.w.say : ''; b.sp.visible = !!b.w; if (b.w) this.paint(b, false); });
  }
  // 觸控裝置只能用手指點泡泡（射擊打到不算）；電腦沒辦法點，準心要在泡泡上停一下才算作答，避免一直按著射擊時誤打到
  get ready() { return this.on && this.t > 0.5 && this.aimT > 0.15 ? this.aim : null; }
  hide() { this.on = false; this.aim = null; for (const b of this.list) b.sp.visible = false; }
  // 泡泡跟著玩家走；玩家轉開太多時會慢慢飄回眼前
  update(dt, p, yaw, camera, dir, zoom) {
    if (!this.on) return;
    this.t += dt;
    const off = Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw));
    const room = 0.62 + (this.n - 3) * 0.2;
    // 正在瞄準某顆泡泡時不動，免得它跟著視角一直跑
    if (!this.aim && Math.abs(off) > room) this.yaw += (off - Math.sign(off) * room) * Math.min(1, dt * 5);
    const gap = 0.385;
    let best = zoom ? 0.02 : 0, aim = null;
    this.list.forEach((b, i) => {
      if (!b.w) return;
      const a = this.yaw - (i - (this.n - 1) / 2) * gap;
      b.pos.set(p.pos.x - Math.sin(a) * DIST, p.pos.y + (camera.aspect > 1 ? 3.15 : 2.75) + Math.sin(this.t * 2 + i * 2) * 0.1, p.pos.z - Math.cos(a) * DIST);
      b.sp.scale.setScalar(R * 2 * Math.min(1, 0.2 + this.t * 5));
      // 準心對到哪一顆就選哪一顆，每顆的判定一樣大，不會偏袒正確答案
      if (this.tapOnly) return;
      const v = b.pos.clone().sub(camera.position), ang = v.angleTo(dir), lim = Math.atan(R * 1.12 / v.length());
      if (lim - ang > best) { best = lim - ang; aim = b; }
    });
    this.aimT = aim && aim === this.aim ? this.aimT + dt : 0;
    if (aim !== this.aim) { if (this.aim) this.paint(this.aim, false); if (aim) this.paint(aim, true); this.aim = aim; }
  }
}
