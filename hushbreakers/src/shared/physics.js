// 移動規則：伺服器結算與瀏覽器預測用同一份，手感一致又不能作弊。
import { BODY } from './config.js';
import { groundAt, pushOut, ceilingAt } from './arena.js';
export const BTN = { JUMP: 1, FIRE: 2, DASH: 4, ULT: 8 };

export function newBody(x = 0, y = 0, z = 0) { return { x, y, z, vx: 0, vy: 0, vz: 0, on: 1, dt: 0, dcd: 0, pb: 0 }; }
export const BODY_KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'on', 'dt', 'dcd', 'pb'];

// p：身體狀態；i：{ mx, mz, yaw, btn }；m：{ spd 速度倍率, dash 可否衝刺 }
export function stepMove(A, p, i, dt, m) {
  const s = Math.sin(i.yaw), c = Math.cos(i.yaw), len = Math.hypot(i.mx, i.mz), k = len > 1 ? 1 / len : 1;
  const mx = i.mx * k, mz = i.mz * k, wx = mx * c - mz * s, wz = -mx * s - mz * c;   // mz 正＝往前（-z）
  const sp = BODY.speed * m.spd; let dashed = 0, pad = 0;
  p.dcd = Math.max(0, p.dcd - dt);
  if ((i.btn & BTN.DASH) && !(p.pb & BTN.DASH) && p.dcd <= 0 && m.dash) { const l = Math.hypot(wx, wz), dx = l > .1 ? wx / l : -s, dz = l > .1 ? wz / l : -c; p.vx = dx * BODY.dashV; p.vz = dz * BODY.dashV; p.dt = BODY.dashT; p.dcd = BODY.dashCd; if (p.vy < 0) p.vy = 0; dashed = 1; }
  if (p.dt > 0) { p.dt -= dt; if (p.dt <= 0) { p.vx *= .45; p.vz *= .45; } }
  else { const f = Math.min(1, (p.on ? 13 : 3.2) * dt); p.vx += (wx * sp - p.vx) * f; p.vz += (wz * sp - p.vz) * f; }
  if ((i.btn & BTN.JUMP) && p.on) { p.vy = BODY.jump; p.on = 0; }
  p.pb = i.btn;
  p.vy -= BODY.gravity * dt * (p.dt > 0 ? .3 : 1);
  const steps = Math.hypot(p.vx, p.vz) * dt > .5 ? 2 : 1, was = p.on;
  for (let q = 0; q < steps; q++) { p.x += p.vx * dt / steps; p.z += p.vz * dt / steps; pushOut(A, p, BODY.r, BODY.h); }
  const y0 = p.y; p.y += p.vy * dt;
  if (p.vy > 0) { const ce = ceilingAt(A, p.x, p.z, y0, BODY.h); if (p.y + BODY.h > ce) { p.y = Math.max(y0, ce - BODY.h); p.vy = 0; } }
  const g = groundAt(A, p.x, p.z, Math.max(p.y, Math.min(y0, p.y + .5)));
  if (p.y <= g || (was && p.vy <= 0 && p.y - g < .45)) { p.y = g; if (p.vy < 0) p.vy = 0; p.on = 1; } else p.on = 0;
  if (p.on) for (const d of A.pads) if ((p.x - d.x) ** 2 + (p.z - d.z) ** 2 < d.r * d.r && p.y < .3) { p.vy = d.v; p.on = 0; pad = 1; }
  return dashed | pad << 1;
}
