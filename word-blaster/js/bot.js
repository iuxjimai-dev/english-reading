// 電腦對手。只負責「想做什麼」，移動和射擊規則和玩家共用。
export const DIFFICULTY = {
  easy:   { react: 1.0,  err: 0.12,  turn: 2.6, speed: 0.62, lead: 0,   burst: [2, 3], rest: [0.9, 1.6], jump: 0.05 },
  normal: { react: 0.5,  err: 0.06,  turn: 5,   speed: 0.85, lead: 0.6, burst: [3, 5], rest: [0.4, 0.9], jump: 0.18 },
  hard:   { react: 0.22, err: 0.028, turn: 9,   speed: 1,    lead: 0.95, burst: [5, 9], rest: [0.15, 0.4], jump: 0.35 },
};
const rnd = (a, b) => a + Math.random() * (b - a);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Bot {
  constructor(f, diff) { this.f = f; this.d = DIFFICULTY[diff]; this.reset(); }
  reset() {
    this.think = Math.random() * 0.2; this.goalT = 0; this.path = []; this.seen = 0; this.shots = 0; this.rest = 0.5;
    this.ex = 0; this.ey = 0; this.errT = 0; this.stuck = 0; this.target = null; this.visible = false;
  }
  update(dt, game) {
    const f = this.f, d = this.d, w = game.world;
    this.think -= dt; this.goalT -= dt; this.errT -= dt; this.rest -= dt;
    if (this.think <= 0) {
      this.think = 0.18;
      let best = null, score = Infinity;
      for (const o of game.fighters) {
        if (o.team === f.team || !o.alive) continue;
        const see = w.clear(f.eye(), o.eye()) || w.clear(f.eye(), o.chest());
        const s = o.pos.distanceTo(f.pos) + (see ? 0 : 40);
        if (s < score) { score = s; best = o; this.visible = see; }
      }
      if (best !== this.target) this.seen = 0;
      this.target = best;
    }
    const t = this.target;
    f.want.x = f.want.z = 0; f.want.fire = false;
    if (!t || !t.alive) return;
    this.seen = this.visible ? this.seen + dt : 0;

    // 移動：看不到就去找，看得到就找個距離適中的位置持續走動
    if (this.goalT <= 0) {
      const sword = f.weapon.melee;
      if (!this.visible || sword) {
        // 看不到對手時分散找，不要全隊擠在同一條路
        const near = sword || Math.hypot(t.pos.x - f.pos.x, t.pos.z - f.pos.z) < 9;
        this.path = w.path(f.pos, near ? t.pos : { x: t.pos.x + rnd(-6, 6), z: t.pos.z + rnd(-6, 6) });
        this.goalT = sword ? 0.25 : rnd(0.7, 1.4);
        if (sword && Math.random() < d.jump * 0.3) f.want.jump = true;
      }
      else {
        let bs = -Infinity, goal = null;
        for (let i = 0; i < 10; i++) {
          const a = Math.random() * 7, r = rnd(2.5, 6), p = { x: f.pos.x + Math.cos(a) * r, z: f.pos.z + Math.sin(a) * r };
          const c = w.cell(p.x, p.z); if (w.blocked[c]) continue;
          const q = w.center(c), dist = Math.hypot(q.x - t.pos.x, q.z - t.pos.z);
          const los = w.clear({ x: q.x, y: 1.4, z: q.z }, t.chest());
          if (game.fighters.some((o) => o !== f && o.alive && o.team === f.team && Math.hypot(o.pos.x - q.x, o.pos.z - q.z) < 1.8)) continue;
          const s = -Math.abs(dist - f.weapon.pref) + (los ? 4 : 0) + Math.random() * 3;
          if (s > bs) { bs = s; goal = q; }
        }
        this.path = goal ? w.path(f.pos, goal) : [];
        this.goalT = rnd(0.8, 1.7);
        if (Math.random() < d.jump) f.want.jump = true;
      }
    }
    while (this.path.length && Math.hypot(this.path[0].x - f.pos.x, this.path[0].z - f.pos.z) < 0.45) this.path.shift();
    if (this.path.length) {
      const dx = this.path[0].x - f.pos.x, dz = this.path[0].z - f.pos.z, l = Math.hypot(dx, dz) || 1;
      f.want.x = dx / l * d.speed; f.want.z = dz / l * d.speed;
      this.stuck = Math.hypot(f.vel.x, f.vel.z) < 0.6 ? this.stuck + dt : 0;
      if (this.stuck > 0.4) { f.want.jump = true; this.goalT = 0; this.stuck = 0; }
    }

    // 看到地上的紅圈就往外跑，來不及就跳（不是每次都躲得掉）
    if (game.boss) for (const h of game.hazards.list) {
      if (!h.on || h.rest) continue; const dx = f.pos.x - h.x, dz = f.pos.z - h.z, l = Math.hypot(dx, dz) || 0.1; if (l > h.r + 0.4) continue;
      if (!h.dodge.has(f)) h.dodge.set(f, Math.random() < 0.6); if (!h.dodge.get(f)) continue;
      f.want.x = dx / l; f.want.z = dz / l; if (h.warn - h.t < 0.22) f.want.jump = true;
    }

    // 瞄準：誤差會慢慢漂移，轉身速度有上限
    if (this.errT <= 0) { this.errT = rnd(0.25, 0.6); this.ex = rnd(-d.err, d.err); this.ey = rnd(-d.err, d.err) * 0.6; }
    let yaw, pitch = 0;
    if (this.visible) {
      const e = f.eye(), c = t.chest(), time = c.distanceTo(e) / f.weapon.speed * d.lead;
      const dx = c.x + t.vel.x * time - e.x, dz = c.z + t.vel.z * time - e.z;
      yaw = Math.atan2(-dx, -dz) + this.ex; pitch = (f.weapon.gravity ? 0.5 * Math.asin(Math.min(1, f.weapon.gravity * Math.hypot(dx, dz) / f.weapon.speed ** 2)) : 0) + Math.atan2(c.y - e.y, Math.hypot(dx, dz)) + this.ey;
    } else yaw = this.path.length ? Math.atan2(-f.want.x, -f.want.z) : f.yaw;
    const diff = wrap(yaw - f.yaw), m = d.turn * dt;
    f.yaw = wrap(f.yaw + Math.max(-m, Math.min(m, diff)));
    f.pitch += (pitch - f.pitch) * Math.min(1, dt * d.turn);

    if (this.visible && this.seen > d.react && Math.abs(diff) < 0.2 && this.rest <= 0 && t.pos.distanceTo(f.pos) < (f.weapon.melee ? f.weapon.melee + t.r - f.r : f.weapon.range * 0.95)) {
      if (this.shots <= 0) this.shots = Math.max(1, Math.round(rnd(...d.burst) * f.weapon.burst));
      f.want.fire = true;
    }
  }
  fired() { if (--this.shots <= 0) this.rest = rnd(...this.d.rest) + (this.f.weapon.interval > 0.8 ? this.d.react * 0.6 : 0); }
}
