// 字母圖集：子彈、粒子、特效共用一張貼圖
import * as THREE from 'three';
export const CELLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').concat(['dot', 'spark', 'ring', 'note', 'soft', 'chip']);
export const cellOf = c => { const i = CELLS.indexOf(c); return i < 0 ? 26 : i; };
export function makeAtlas(font = '"Alfa Slab One", Georgia, serif') {
  const S = 128, W = 8, H = 4, cv = document.createElement('canvas'); cv.width = S * W; cv.height = S * H; const g = cv.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  CELLS.forEach((c, i) => { const x = (i % W + .5) * S, y = (Math.floor(i / W) + .5) * S; g.save(); g.translate(x, y); g.fillStyle = '#fff'; g.strokeStyle = '#fff';
    if (c.length === 1) { g.font = `86px ${font}`; g.shadowColor = 'rgba(255,255,255,.75)'; g.shadowBlur = 14; const m = g.measureText(c), k = Math.min(1, 92 / m.width); g.scale(k, 1); g.fillText(c, 0, 5); g.shadowBlur = 0; g.fillText(c, 0, 5); }
    else if (c === 'dot') { const r = g.createRadialGradient(0, 0, 0, 0, 0, 60); r.addColorStop(0, '#fff'); r.addColorStop(.25, 'rgba(255,255,255,.75)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-64, -64, 128, 128); }
    else if (c === 'soft') { const r = g.createRadialGradient(0, 0, 0, 0, 0, 62); r.addColorStop(0, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-64, -64, 128, 128); }
    else if (c === 'spark') { const r = g.createRadialGradient(0, 0, 0, 0, 0, 60); r.addColorStop(0, '#fff'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.beginPath(); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, q = k % 2 ? 8 : 60; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); }
    else if (c === 'ring') { g.lineWidth = 5; g.shadowColor = '#fff'; g.shadowBlur = 10; g.beginPath(); g.arc(0, 0, 48, 0, 7); g.stroke(); }
    else if (c === 'note') { g.lineWidth = 7; g.beginPath(); g.ellipse(-14, 32, 18, 13, -.4, 0, 7); g.fill(); g.beginPath(); g.moveTo(2, 30); g.lineTo(2, -44); g.quadraticCurveTo(34, -26, 22, 2); g.stroke(); }
    else if (c === 'chip') { g.beginPath(); g.moveTo(-26, 18); g.lineTo(-6, -30); g.lineTo(28, -8); g.lineTo(8, 26); g.fill(); }
    g.restore(); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
}
