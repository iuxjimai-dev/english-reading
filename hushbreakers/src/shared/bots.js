// 電腦對手。它們遵守和玩家一樣的規則：不「答題」就沒有字彈、聲量也會流失。
// 強弱只由「對手強度」決定，和英文題目難度無關。
import { VOICE, AMMO, ULT, QUIZ, BODY } from './config.js';
import { raycast, navNode, navPos, findPath, groundAt } from './arena.js';
import { BTN } from './physics.js';
const wrap = a => { while (a > Math.PI) a -= 6.2831853; while (a < -Math.PI) a += 6.2831853; return a; };

export function botThink(M, p, dt) {
  const a = p.ai, d = a.d, R = M.rng;
  if (a.dummy) return { mx: 0, mz: 0, yaw: p.yaw, pitch: 0, btn: 0 };
  // 1) 答題（用同一套獎懲）
  if (!p.dead) { a.ans -= dt; if (a.ans <= 0 && p.lock <= 0) { a.ans = Math.max(1.2, d.answer[0] + R.gauss() * d.answer[1]) * (p.belt.length >= AMMO.belt ? 1.5 : 1); const it = R.pick(M.items), q = { en: it.kind === 'choice' ? it.en : it.en, zh: it.zh, item: it.id, rm: [], redo: false }; if (R() < d.acc) M.correct(p, q, a.ans, 0); else M.wrong(p, q, 0); } }
  if (p.dead) return null;
  if (M.phase === 'count') return { mx: 0, mz: 0, yaw: p.yaw, pitch: 0, btn: 0 };
  const b = p.b, eye = b.y + BODY.eye;
  // 2) 觀察與決策
  a.t -= dt;
  if (a.t <= 0) {
    a.t = .13 + R() * .06; let best = null, bs = -1e9;
    for (const o of M.players) if (M.foe(p, o) && M.alive(o) && !o.ghostly) { const dist = Math.hypot(o.b.x - b.x, o.b.z - b.z); if (dist > d.sight + (o.voice < VOICE.fail ? 12 : 0)) continue; if (raycast(M.A, b.x, eye, b.z, o.b.x, o.b.y + 1.2, o.b.z) < 1) continue; const s = -dist + (a.tg === o ? 5 : 0) + (100 - o.hp - o.sh) * .12 * d.focus + (o.silent > 0 ? 6 * d.focus : 0) - (o.protect > 0 ? 15 : 0); if (s > bs) { bs = s; best = o; } }
    if (best !== a.tg) { a.tg = best; a.react = d.react * R.range(.7, 1.3); }
    if (best) a.seen = { x: best.b.x, y: best.b.y, z: best.b.z, t: M.now, p: best };
    a.err[0] += (R.gauss() * d.aimErr * 1.4 - a.err[0]) * .35; a.err[1] += (R.gauss() * d.aimErr * .7 - a.err[1]) * .35;
    const goal = decide(M, p); if (goal !== a.goalKey || !a.path || a.stuck > .7) { a.goalKey = goal; const to = typeof goal === 'number' ? goal : navNode(M.A, 0, 7); a.path = findPath(M.A, navNode(M.A, b.x, b.z), to); a.pi = 1; if (a.stuck > .7) { a.jump = 1; a.stuck = 0; } }
  }
  // 3) 移動
  let wx = 0, wz = 0, btn = 0; const tg = a.tg;
  if (a.path && a.pi < a.path.length) { const [x, z, h] = navPos(M.A, a.path[a.pi]); wx = x - b.x; wz = z - b.z; const l = Math.hypot(wx, wz); if (l < .85) a.pi++; else { wx /= l; wz /= l; } if (h - b.y > .55 && b.on && l < 1.6) btn |= BTN.JUMP; }
  const armed = p.belt.length > 0 && p.silent <= 0; a.sideT -= dt; if (a.sideT <= 0) { a.sideT = R.range(.5, 1.5); a.side = R() < .5 ? -1 : 1; }
  if (tg && !a.rush) { const ex = tg.b.x - b.x, ez = tg.b.z - b.z, l = Math.hypot(ex, ez) || 1, want = armed ? 10 : 16, f = l > want + 3 ? .7 : l < want - 3 ? -.8 : 0; if (armed || !a.path || a.pi >= a.path.length) { wx = ex / l * f - ez / l * a.side * d.strafe; wz = ez / l * f + ex / l * a.side * d.strafe; } }
  const moved = Math.hypot(b.x - (a.lx ?? b.x), b.z - (a.lz ?? b.z)); a.lx = b.x; a.lz = b.z; if (Math.hypot(wx, wz) > .3 && moved < .04) a.stuck += dt; else a.stuck = Math.max(0, a.stuck - dt * .5);
  if (a.jump || (tg && b.on && R() < d.jump * dt * 1.5)) { btn |= BTN.JUMP; a.jump = 0; }
  if (p.hurtT < .2 && d.dash && b.dcd <= 0 && R() < d.dash * .25) btn |= BTN.DASH;
  // 4) 瞄準與開火
  let yaw = p.yaw, pitch = p.pitch, ty, tp;
  if (tg) { const dist = Math.hypot(tg.b.x - b.x, tg.b.z - b.z), lead = dist / AMMO.speed * Math.min(1, d.strafe + .1), x = tg.b.x + tg.b.vx * lead - b.x, z = tg.b.z + tg.b.vz * lead - b.z; ty = Math.atan2(-x, -z) + a.err[0]; tp = Math.atan2(tg.b.y + 1 - eye, Math.hypot(x, z)) + a.err[1]; }
  else { ty = Math.hypot(wx, wz) > .1 ? Math.atan2(-wx, -wz) : yaw; tp = 0; }
  const dy = wrap(ty - yaw), dp = tp - pitch, k = d.turn * dt; yaw += Math.max(-k, Math.min(k, dy * Math.min(1, 9 * dt) + Math.sign(dy) * Math.min(Math.abs(dy), k * .3))); pitch += Math.max(-k, Math.min(k, dp * Math.min(1, 9 * dt)));
  a.react -= dt; a.rest -= dt;
  if (tg && armed && a.react <= 0 && a.rest <= 0 && Math.abs(wrap(ty - yaw)) < .14 && Math.abs(tp - pitch) < .16) { btn |= BTN.FIRE; if (p.cd <= 0) { a.burst--; if (a.burst <= 0) { a.burst = R.range(...d.burst) | 0; a.rest = R.range(...d.rest); } } }
  if (p.ult >= ULT.need && p.silent <= 0) { let n = 0; for (const o of M.players) if (M.foe(p, o) && M.alive(o) && Math.hypot(o.b.x - b.x, o.b.z - b.z) < ULT.radius * .75) n++; if (n && R() < d.ultWait * dt * (n > 1 ? 3 : .8)) btn |= BTN.ULT; }
  // 世界方向 → 身體方向
  const s = Math.sin(yaw), c = Math.cos(yaw); return { mx: wx * c - wz * s, mz: -(wx * s + wz * c), yaw, pitch, btn };
}
function decide(M, p) {
  const a = p.ai, d = a.d, R = M.rng, b = p.b, keep = () => { if (a.roam && M.now < a.roamT && Math.hypot(b.x - a.rx, b.z - a.rz) > 2) return a.roam; };
  a.rush = false;
  if (M.storm && !p.tried && a.storm >= 0) { a.stormT -= .16; if (a.stormT <= 0) { a.rush = true; const k = M.A.beacons[a.storm]; return navNode(M.A, k.x, k.z); } }
  if (p.hp < 42 && d.retreat > 0 && a.hurtRoll !== p.st.deaths) { const k = M.pick.map((k, i) => ({ k, l: Math.hypot(k.x - b.x, k.z - b.z) })).filter(x => x.k.k === 'chord' && x.k.off <= 0).sort((x, y) => x.l - y.l)[0]; if (k && k.l < 22 && R() < d.retreat) { a.rush = p.belt.length === 0; return navNode(M.A, k.k.x, k.k.z); } }
  if (!p.belt.length && d.retreat > 0 && a.tg) { if (a.cover && M.now < a.coverT) return a.cover; for (let i = 0; i < 8; i++) { const an = R() * 6.28, r = R.range(4, 9), x = b.x + Math.sin(an) * r, z = b.z + Math.cos(an) * r, n = navNode(M.A, x, z); if (n < 0) continue; const [nx, nz, h] = navPos(M.A, n); if (raycast(M.A, a.tg.b.x, a.tg.b.y + 1.5, a.tg.b.z, nx, h + 1.2, nz) < 1) { a.cover = n; a.coverT = M.now + 2.5; return n; } } }
  if (a.seen && M.now - a.seen.t < 6 && (p.belt.length || !d.retreat)) return navNode(M.A, a.seen.x, a.seen.z);
  const k = keep(); if (k) return k;
  let x, z; if (R() < .55) { const foes = M.players.filter(o => M.foe(p, o) && M.alive(o)); const o = foes.length && foes.sort((u, v) => Math.hypot(u.b.x - b.x, u.b.z - b.z) - Math.hypot(v.b.x - b.x, v.b.z - b.z))[R.int(Math.min(3, foes.length))]; if (o) { x = o.b.x + R.range(-4, 4); z = o.b.z + R.range(-4, 4); } }
  if (x === undefined) { const an = R() * 6.28, r = Math.sqrt(R()) * 22; x = Math.sin(an) * r; z = Math.cos(an) * r; }
  a.roam = navNode(M.A, x, z); a.roamT = M.now + 7; if (a.roam < 0) a.roam = 0; else { const [nx, nz] = navPos(M.A, a.roam); a.rx = nx; a.rz = nz; } return a.roam;
}
