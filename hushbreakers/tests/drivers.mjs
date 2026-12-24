// 無頭測試用的「假玩家」：用正常的輸入介面（和真人一樣）操作
import { Match } from '../src/shared/sim.js';
import { cleanSettings, STEP, BODY, AMMO, LIFE } from '../src/shared/config.js';
import { raycast, navNode, navPos, findPath } from '../src/shared/arena.js';
import { DEMO_ITEMS } from '../src/data/demo-bank.js';
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// aim：'god' 完美瞄準＋貼近走位；answer：null 不答、(rng,q)=>[秒數, 選項]
export function play({ settings = {}, seed = 1, answer = null, ghost = false, aim = true, items = DEMO_ITEMS, until, inspect, aimErr = .02, dodge = true, cycle = false }) {
  const set = cleanSettings({ bots: 5, ...settings }), M = new Match({ settings: set, items, seed }), me = M.add({ id: 'me', name: 'Me', team: 0 }); M.addBots(set.bots, set.difficulty); me.ghost = ghost; me.lastSeq = 0;
  let load = true, qv = 0, seq = 0, yaw = 0, pitch = 0, plan = null, path = null, pi = 0, side = 1; const R = M.rng, log = { silentAt: null, hushAt: [], outAt: null, shots0: 0 };
  for (let k = 0; k < 30 * 60 * 12 && M.phase !== 'end'; k++) {
    const b = me.b; let mx = 0, mz = 0, btn = 0;
    if (!me.dead && M.phase === 'play' && aim) {
      let tg = null, bd = 1e9; for (const o of M.players) if (o !== me && M.foe(me, o) && M.alive(o)) { const d = Math.hypot(o.b.x - b.x, o.b.z - b.z); if (d < bd && d < 34 && raycast(M.A, b.x, b.y + 1.5, b.z, o.b.x, o.b.y + 1.2, o.b.z) >= 1) { bd = d; tg = o; } }
      let wx = 0, wz = 0;
      if (tg) { const l = bd / AMMO.speed, x = tg.b.x + tg.b.vx * l - b.x, z = tg.b.z + tg.b.vz * l - b.z; yaw += wrap(Math.atan2(-x, -z) + R.gauss() * aimErr - yaw) * .5; pitch = Math.atan2(tg.b.y + 1 - b.y - BODY.eye, Math.hypot(x, z)); if (k % 25 === 0) side = R() < .5 ? -1 : 1; if (dodge) { wx = -z / bd * side; wz = x / bd * side; if (me.hurtT < .1) btn |= 4; } if (Math.abs(wrap(Math.atan2(-x, -z) - yaw)) < .1) btn |= 2; if (bd < 9) btn |= 8; }
      else { if (!path || pi >= path.length || k % 150 === 0) { const o = R.pick(M.players.filter(o => o !== me && M.alive(o))); path = o ? findPath(M.A, navNode(M.A, b.x, b.z), navNode(M.A, o.b.x, o.b.z)) : null; pi = 1; } if (path && pi < path.length) { const [x, z, h] = navPos(M.A, path[pi]); wx = x - b.x; wz = z - b.z; if (Math.hypot(wx, wz) < .9) pi++; if (h - b.y > .55) btn |= 1; yaw += wrap(Math.atan2(-wx, -wz) - yaw) * .3; } }
      const l = Math.hypot(wx, wz) || 1, s = Math.sin(yaw), c = Math.cos(yaw); wx /= l; wz /= l; mx = wx * c - wz * s; mz = -(wx * s + wz * c);
    }
    M.input('me', [[++seq, mx, mz, yaw, pitch, btn]]);
    // cycle：照畫面的節奏玩——沒子彈（或聲量低）才答題，裝滿就收起來專心打
    if (cycle) { if (me.dead || !me.belt.length || me.voice < 42) load = true; else if (me.belt.length >= AMMO.belt && me.voice >= 50) load = false; if (me.q && (qv !== me.q.id || load)) { M.view('me', me.q.id, load); if (qv !== me.q.id) plan = null; qv = me.q.id; } if (!load) plan = null; }
    if (answer && me.q && me.lock <= 0 && (!cycle || load)) { if (!plan || plan.id !== me.q.id) { const [t, c] = answer(R, me.q, me); plan = { id: me.q.id, at: M.now + t, c }; } if (M.now >= plan.at) { M.answer('me', plan.id, plan.c); } }
    M.step(); for (const e of M.flush()) { if (e.t === 'silent' && e.n === me.n && log.silentAt === null) log.silentAt = M.time; if (e.t === 'elim' && e.v === me.n && e.by === -1) { log.hushAt.push(M.time); if (e.out) log.outAt ??= M.time; } }
    if (inspect) inspect(M, me, k); if (until && until(M, me)) break;
  }
  return { M, me, r: M.result, mine: M.result && M.result.players.find(p => p.id === 'me'), log };
}
export const right = q => q.o ? q.a : (() => { const need = [], used = new Set(); const parts = q.words ? q.sol.split(' ') : q.sol.split(''); q.slots.forEach((s, i) => { if (s === null) { const j = q.tiles.findIndex((t, k) => !used.has(k) && t === parts[i]); used.add(j); need.push(j); } }); return need; })();
export const student = (mean, acc, sd = .8) => (R, q) => { const t = Math.max(.7, mean + R.gauss() * sd) * (q.o ? 1 : 1.8); return R() < acc ? [t, right(q)] : [t, q.o ? (q.a + 1 + R.int(q.o.length - 1)) % q.o.length : []]; };
export const guesser = (R, q) => [QT, q.o ? R.pick([...q.o.keys()].filter(i => !q.rm.includes(i))) : R.shuffle([...q.tiles.keys()]).slice(0, q.slots.filter(s => s === null).length)]; const QT = .5;
