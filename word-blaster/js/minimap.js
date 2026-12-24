import { HALF_X, HALF_Z } from './world.js?v=10';

// 小地圖：固定方向，我方起點在左邊。
export class MiniMap {
  constructor(canvas, world) {
    this.g = canvas.getContext('2d'); this.W = canvas.width; this.H = canvas.height; this.next = 0;
    this.k = this.W / (HALF_X * 2); this.setWorld(world);
  }
  setWorld(world) {
    const [floor, wall] = world.map.mini;
    const bg = this.bg = document.createElement('canvas'); bg.width = this.W; bg.height = this.H;
    const b = bg.getContext('2d'); b.fillStyle = floor; b.fillRect(0, 0, this.W, this.H);
    for (const o of world.boxes) { b.fillStyle = o.y0 > 1.8 ? '#ffe48a90' : wall; b.fillRect(this.x(o.x0), this.y(o.z0), (o.x1 - o.x0) * this.k, (o.z1 - o.z0) * this.k); }
  }
  x(v) { return (v + HALF_X) * this.k; }
  y(v) { return (v + HALF_Z) * this.k; }
  draw(game) {
    const now = performance.now(); if (now < this.next) return; this.next = now + 60;
    const g = this.g; g.drawImage(this.bg, 0, 0);
    for (const f of game.fighters) {
      if (!f.alive || f.isPlayer || (f.team && f.spotted <= 0)) continue;
      g.fillStyle = f.team ? '#ff5a48' : '#5ab4ff'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath();
      // 對手用方形、隊友用圓形，不只靠顏色分辨
      if (f.boss) g.rect(this.x(f.pos.x) - 13, this.y(f.pos.z) - 13, 26, 26); else if (f.team) g.rect(this.x(f.pos.x) - 7, this.y(f.pos.z) - 7, 14, 14); else g.arc(this.x(f.pos.x), this.y(f.pos.z), 7, 0, 7);
      g.fill(); g.stroke();
    }
    const p = game.player; if (!p.alive) return;
    g.save(); g.translate(this.x(p.pos.x), this.y(p.pos.z)); g.rotate(-p.yaw);
    g.beginPath(); g.moveTo(0, -14); g.lineTo(9, 9); g.lineTo(0, 4); g.lineTo(-9, 9); g.closePath();
    g.fillStyle = '#ffc933'; g.strokeStyle = '#24352e'; g.lineWidth = 2.5; g.fill(); g.stroke(); g.restore();
  }
}
