// 遊戲主控：接收模擬結果（本機或伺服器）、預測自己的移動、畫出世界、播放聲音。
import * as THREE from 'three';
import { STEP, BODY, AMMO, TIERS, TEAMS, OUT, VOICE, WIN } from '../shared/config.js';
import { buildArena, groundAt, raycast, faceOf } from '../shared/arena.js';
import { stepMove, newBody, BODY_KEYS, BTN } from '../shared/physics.js';
import { Stage } from './render/stage.js';
import { Avatar, colorOf } from './render/avatars.js';
import { Fx } from './render/fx.js';
import { ViewModel } from './render/viewmodel.js';
import { addPulse, stepPulses } from './render/mat.js';
import { esc } from './ui/hud.js';
import { Guide } from './guide.js';
const SLOW = { easy: .38, normal: .6, hard: 1 }, THINK = 6;   // 單人答題時，世界放慢到幾倍；每一題最多放慢幾秒（不能靠不答題一直拖）
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), lerp = (a, b, k) => a + (b - a) * k;
export class Game {
  // cb：end(result)、bye(why)、lobby(msg)、lost()、start()
  constructor({ host, engine, input, hud, audio, speech, prefs, cb = {}, attract }) {
    Object.assign(this, { host, E: engine, I: input, H: hud, au: audio, sp: speech, prefs, cb, attract }); this.roster = new Map(); this.av = new Map(); this.snaps = []; this.ph = 'none'; this.acc = 0; this.seq = 0; this.pend = []; this.t = 0; this.later = []; this.shake = 0; this.kick = 0; this.hurt = 0; this.spread = 0; this.paused = false; this.err = new THREE.Vector3(); this.belt = []; this.deadCam = 0; this.run = 0; this.rt = 0; this.ts = 1; this.open = false; this.V = new THREE.Vector3();
    host.on = m => this.msg(m); if (input) this.bind();
  }
  start() { this.host.start(); }
  bind() {
    const I = this.I, H = this.H; I.cb.pick = (i, src) => { if (this.dead && this.q && this.q.slots) { if (src === 'key') H.type(String(i + 1)); return; } this.choose(i); }; H.cb.pick = i => this.choose(i); H.cb.load = () => { this.snooze = false; this.openQ(true); }; H.cb.fold = () => { this.snooze = true; this.closeQ(); }; H.cb.order = l => this.order(l); H.cb.say = () => this.say(); H.cb.tap = i => this.au.fx('key', { i });
    I.cb.flick = on => { if (on && !this.open) this.openQ(true); document.body.classList.toggle('flick', on && !!this.q && !!this.q.o); }; I.cb.key = e => { if (e.code === 'Tab') { this.tab = true; return true; } if (this.dead && this.q && this.q.slots && H.type(e.key)) return true; if (e.code === 'KeyE') { this.say(); return true; } if (e.code === 'KeyR') { if (!e.repeat) this.open ? this.belt.length && H.cb.fold() : H.cb.load(); return true; } return false; };
    this._up = e => { if (e.code === 'Tab') this.tab = false; }; document.addEventListener('keyup', this._up);
  }
  get dead() { return !!this.me && this.me.d !== 0; }
  world(m) {
    this.clear(); this.A = buildArena(m.seed, m.words); this.stage = new Stage(this.E.scene, this.A, this.E.sky, this.E.q); this.fx = new Fx(this.E.scene, this.E.q); this.set = m.settings; this.meId = m.me ?? this.host.meId; this.n = -9; this.held = false; this.b = newBody(0, 0, 14); this.pb = { ...this.b }; this.tp = -1; this.pick = this.A.pickups.map(() => 1);
    this.stage.onKey = i => this.au.fx('key', { i }); this.vm = this.meId ? new ViewModel(this.E.cam, this.fx.atlas, 0xff6b4a) : null; if (this.vm) this.vm.g.visible = false; this.H && this.H.reset(this.I && this.I.touch); if (this.n0) this.setRoster(this.n0); this.off = null; this.q = null; this.me = null; this.belt = []; this.snaps = []; this.pend = []; this.ph = 'count'; this.lastCount = 9; this.open = false; this.lockQ = !!(this.host.M && this.host.M.tutorial); this.nextQ = null; this.shut = 0; this.snooze = false; this.manual = false; this.foe = null; this.st = null; this.tgt = null; this.ts = 1; this.rt = 0; this.E.view(!!(this.I && this.I.touch && this.meId)); this.guide = this.H && this.meId && !(this.host.M && this.host.M.tutorial) ? new Guide(this, this.prefs, this.cb.save || (() => { })) : null; this.briefing = this.guide && (this.prefs.games || 0) < 3;
  }
  clear() { for (const a of this.av.values()) a.dispose(); this.av.clear(); if (this.vm) this.vm.dispose(); if (this.fx) { this.fx.reset(); this.E.scene.remove(this.fx.m); this.fx.m.geometry.dispose(); this.fx.m.material.dispose(); } if (this.stage) this.stage.dispose(); this.vm = this.fx = this.stage = null; }
  dispose() { this.gone = true; this.host.on = () => { }; this.host.leave(); this.clear(); if (this._up) document.removeEventListener('keyup', this._up); if (this.I) { this.I.setCursor(null); this.I.cb = {}; } if (this.H) { this.H.cb = {}; document.body.classList.remove('flick', 'storm', 'slow'); } this.E.view(false); this.sp && this.sp.stop(); }
  setRoster(list) { this.n0 = list; this.roster = new Map(list.map(r => [r.n, r])); const my = list.find(r => r.id === this.meId); if (my) { this.n = my.n; this.team = my.team; this.color = colorOf(my); this.vm && this.vm.color(this.color); } for (const [n, a] of this.av) if (!this.roster.has(n)) { a.dispose(); this.av.delete(n); } if (this.stage) for (const r of list) if (r.n !== this.n && !this.av.has(r.n)) this.av.set(r.n, new Avatar(this.E.scene, r, { shadow: this.E.q.dynShadow })); }

  // ── 收訊息 ──
  msg(m) {
    if (this.gone) return;
    if (m.t === 'start') { this.world(m); this.ended = false; this.cb.start && this.cb.start(m); return; } if (m.t === 'welcome') { this.meId = m.id; this.cb.welcome && this.cb.welcome(m); return; }
    if (m.t === 'bye') { this.cb.bye && this.cb.bye(m.why); return; } if (m.t === 'hold') { this.held = m.on; this.cb.hold && this.cb.hold(m.on); return; } if (m.t === 'lost') { this.cb.lost && this.cb.lost(); return; } if (m.t === 'lobby' || m.t === 'note') { this.cb[m.t] && this.cb[m.t](m); return; }
    if (m.t !== 's' || !this.stage) return; for (const e of m.ev || []) this.event(e); if (m.s) this.snap(m.s);
  }
  snap(s) {
    const st = s.k * STEP, o = st - this.t; this.off = this.off === null ? o : o > this.off ? o : this.off + (o - this.off) * .04; s.st = st; s.m = new Map(s.ps.map(p => [p[0], p])); this.snaps.push(s); while (this.snaps.length > 24) this.snaps.shift(); const was = this.ph; this.ph = s.ph; this.tm = s.tm; this.sm = s.sm; this.last = s; this.nd = s.nd;
    if (s.me) this.reconcile(s.me); if (was === 'count' && s.ph === 'count') { const c = Math.ceil(s.tm); this.brief(s.tm); if (c !== this.lastCount && c > 0 && c <= 3) { this.lastCount = c; if (this.H) { this.H.call(String(c), '', true); this.au.fx('count'); } } }
    if (this.H && this.meId) this.H.rank(s.ps, this.roster, this.n, { ...this.set, tut: this.host.M && this.host.M.tutorial }, s.nd, s.me ? s.me.ok : 0, s.me ? s.me.no : 0);
  }
  brief(tm) { if (!this.briefing || !this.H) return; const on = tm > 3, W = WIN[this.set.win]; if (on && !this.briefed) { this.briefed = true; const goal = W.def ? `先到 ${this.set.target} ${this.set.win === 'score' ? '分' : this.set.win === 'elims' ? '次擊散' : '題答對'}` : '時間到，分數最高'; this.H.brief(`<h2>怎麼贏？</h2><ol><li><b>答題</b><span>答對的單字<br>就是你的子彈</span></li><li><b>${this.I.touch && this.prefs.auto ? '對準' : '射擊'}</b><span>${this.I.touch && this.prefs.auto ? '準心對著對手<br>會自動發射' : '瞄準對手發射<br>把他打散'}</span></li><li><b>獲勝</b><span>${goal}<br>就贏了</span></li></ol>`); } if (!on) this.H.brief(null); }
  reconcile(m) {
    const was = this.me; this.me = m; this.belt = m.bl.map(w => [...w]); this.cd = m.cd; const old = { ...this.b }, b = this.b; BODY_KEYS.forEach((k, i) => { b[k] = m.b[i]; }); this.pend = this.pend.filter(i => i.seq > m.s);
    if (m.tp !== this.tp) { this.tp = m.tp; this.pend = []; this.pb = { ...b }; this.err.set(0, 0, 0); this.I.yaw = faceOf(this.A, b.x, b.z); this.I.pitch = 0; }
    else { for (const i of this.pend) this.sim(i, false); const dx = old.x - b.x, dy = old.y - b.y, dz = old.z - b.z, d = Math.hypot(dx, dy, dz); if (d > .002) { if (d < 4) { this.err.x += dx; this.err.y += dy; this.err.z += dz; } else this.err.set(0, 0, 0); this.pb.x -= dx; this.pb.y -= dy; this.pb.z -= dz; } }
    if (!this.dead && was && was.d !== 0) this.alive(); this.au.setState(this.tier, m.v / 100, m.si > 0);
  }
  get tier() { const s = this.me ? this.me.st : 0; let t = 0; TIERS.forEach((x, i) => { if (s >= x.at) t = i; }); return t; }
  alive() { this.deadCam = 0; this.shut = 0; this.H.dead(null); this.I.setCursor(null); document.getElementById('ghost').hidden = true; }
  // 一步操作：移動＋開火。live＝第一次執行（才有聲音和特效）
  sim(i, live) {
    const m = this.me; if (this.ph !== 'play' || !m || m.d !== 0) return; this.cd = Math.max(0, this.cd - STEP); const b = this.b, vy = b.vy, on = b.on, f = stepMove(this.A, b, i, STEP, { spd: m.sp * (m.w > 0 ? .35 : 1), dash: m.si <= 0 && m.v > 5 });
    if (live) { if (f & 1) { this.au.fx('dash'); this.kick = 12; } if (f & 2) { this.au.fx('pad'); this.stage.hitPad(b.x, b.z); this.kick = 8; } if (on && !b.on && b.vy > 5 && !(f & 2)) this.au.fx('jump'); if (!on && b.on && vy < -6) { this.au.fx('land'); this.dip = Math.min(.24, -vy * .014); } }
    if (i.btn & BTN.FIRE && this.cd <= 0 && m.si <= 0 && m.w <= 0) { if (!this.belt.length) { if (live && !(this.dryT > 0)) { this.dryT = .5; this.au.fx('dry'); } return; } const w = this.belt[0], c = w[0][w[1]++], T = TIERS[this.tier]; if (w[1] >= w[0].length) this.belt.shift(); this.cd = AMMO.interval / T.rate; if (live) this.shoot(i, c, T); }
  }
  shoot(i, c, T) {
    const cp = Math.cos(i.pitch), d = [-Math.sin(i.yaw) * cp, Math.sin(i.pitch), -Math.cos(i.yaw) * cp], p = [this.b.x, this.b.y + BODY.eye - .08, this.b.z], tg = this.aimed(.085, i); this.vm.tip(this.V); this.fx.shoot({ p, d, c, k: this.tier, g: tg ? tg.r.n : -1, r: T.turn, q: i.seq, i: -1 }, this.color, true, this.V); this.vm.fire(); this.spread = Math.min(1, this.spread + .35); this.shake = Math.max(this.shake, .12 + this.tier * .03); this.au.fx('shot', { k: this.tier, i: this.run++ });
  }
  aimed(cone, i = this.I) {
    const cp = Math.cos(i.pitch), dx = -Math.sin(i.yaw) * cp, dy = Math.sin(i.pitch), dz = -Math.cos(i.yaw) * cp, x = this.b.x, y = this.b.y + BODY.eye, z = this.b.z; let best = null, bs = Math.cos(cone); for (const a of this.av.values()) { if (!a.vis || (this.team >= 0 && a.r.team === this.team)) continue; const ex = a.p.x - x, ey = a.p.y + 1 - y, ez = a.p.z - z, d = Math.hypot(ex, ey, ez); if (d > 42 || d < .1) continue; const c = (ex * dx + ey * dy + ez * dz) / d, w = Math.cos(Math.max(cone, .75 / d)); if (c > Math.min(bs, w) && raycast(this.A, x, y, z, a.p.x, a.p.y + 1.1, a.p.z) >= 1) { bs = Math.max(bs, c); best = a; } } return best;
  }
  // ── 答題：沒子彈（或聲量快沒了）→ 題目出現；裝滿 → 收起來，把畫面還給戰場 ──
  openQ(manual = false) { if (this.open || this.lockQ || !this.H || this.ph === 'end') return; this.open = true; this.shut = 0; this.manual = manual; this.think = THINK; this.H.mode(true); if (this.q && !this.nextQ) this.seen(); if (!this.dead) this.au.fx('hint'); }
  closeQ() { if (!this.open || this.dead) return; this.open = false; this.manual = false; this.shut = 0; this.H.mode(false); }
  seen() { const q = this.q; if (!q || q.seen) return; q.seen = true; q.at = this.rt; this.think = THINK; this.host.view(q.id, true); if (q.say && this.prefs.speak) this.sp.say(q.say); }
  setQ(q) { this.q = q; this.nextQ = null; this.H.setQ(q); if (this.open) this.seen(); }
  gate(dt) {
    const m = this.me; if (!m || !this.H || this.ph === 'end') return; if (this.shut && this.rt >= this.shut) { this.closeQ(); return; } if (this.nextQ && !this.shut && this.rt >= this.nextQ.at) this.setQ(this.nextQ.q); if (this.dead) { if (!this.open) this.openQ(); return; } if (this.ph === 'count') { if (!this.briefing || this.tm < 3) this.openQ(); return; }
    if (this.snooze && (!this.belt.length || m.v < VOICE.fail || m.si > 0)) this.snooze = false;
    if (!this.open) { if (!this.snooze && !(this.shutAt > this.rt - .3) && (!this.belt.length || m.v < 42 || m.si > 0)) this.openQ(); }
    else if (!this.shut && !this.manual && !this.nextQ && m.l <= 0 && this.belt.length >= AMMO.belt && m.v >= VOICE.fade) this.closeQ();
    // 單人：答題時唱片慢下來。每題最多幾秒，想太久世界就恢復原速
    const can = this.host.local && this.prefs.slow && this.ph === 'play' && this.open && !this.shut, to = can && this.think > 0 ? this.host.M.tutorial ? .5 : SLOW[this.set.difficulty] : 1; if (can) this.think -= dt; this.ts += (to - this.ts) * Math.min(1, dt * 9); if (Math.abs(to - this.ts) < .02) this.ts = to; this.host.slow(this.ts);
  }
  choose(i) { if (!this.open) { this.H.cb.load(); return; } const q = this.q; if (!q || !q.o || this.nextQ || this.H.sent || i >= q.o.length || (q.rm && q.rm.includes(i)) || !this.me || this.paused) return; if (this.rt - q.at < .47) return; this.H.press(i); this.sentAt = this.rt; this.host.answer(q.id, i); }
  order(l) { if (!this.q) return; this.sentAt = this.rt; const q = this.q; this.later.push([this.t + Math.max(0, q.at + .48 - this.rt), () => this.host.answer(q.id, l)]); }
  say() { const q = this.q; if (q && q.say) this.sp.say(q.say); else if (this.lastWord) this.sp.say(this.lastWord); }
  near(p) { const c = this.E.cam.position, d = Math.hypot(p[0] - c.x, p[p.length - 1] - c.z); return Math.max(.08, Math.pow(Math.max(0, 1 - d / 46), 1.5)); }
  name(n) { const r = this.roster.get(n); return r ? r.name : '?'; }
  col(n) { const r = this.roster.get(n); return r ? colorOf(r) : 0xffffff; }
  posOf(n) { if (n === this.n) return this.b; const a = this.av.get(n); return a && a.vis ? a.p : null; }
  event(e) {
    const me = this.n, H = this.H, au = this.au, fx = this.fx; switch (e.t) {
      case 'roster': this.setRoster(e.list); break;
      case 'q': { const q = e.q; q.at = this.rt; if (!H) { this.q = q; break; } if (this.dead || q.slots) { this.deathPanel(); if (!this.open) this.openQ(); } if (!this.open || this.shut) this.host.view(q.id, false); if (this.good > this.rt && !q.slots) this.nextQ = { q, at: this.good }; else this.setQ(q); break; }
      case 'hint': if (this.nextQ && this.nextQ.q.id === e.id) this.nextQ.q.rm = e.rm; else H.hint(e.rm); if (e.gift) { au.fx('hint'); } break;
      case 'ans': this.answered(e); break;
      case 'pulse': { const p = this.posOf(e.n); if (p) addPulse(p.x, p.y + .1, p.z, this.col(e.n), e.n === me ? 1.1 : .55); break; }
      case 'voice': if (e.n === me) { H.call('聲音回來了'); au.fx('tier'); } break;
      case 'silent': if (e.n === me) { au.fx('warn'); H.flash(.3); } break;
      case 'harmony': if (e.n === me) H.feed(`${esc(this.name(e.by))} 的和聲為你補血`, false); break;
      case 'fire': if (e.n === me) { const s = fx.shots.get('m' + e.q + e.c); if (s) { s.id = e.i; s.g = e.g; s.r = e.r; } break; } this.later.push([this.t + this.host.delay / 1000, () => { const a = this.av.get(e.n); if (a) a.recoil = 1; fx.shoot(e, this.col(e.n), false); au.fx('shot', { k: e.k, i: e.i, v: this.near(e.p) * .55 }); }]); break;
      case 'wall': { const f = () => { fx.wall(e, 0xffd9a0); }; this.later.push([this.t + this.host.delay / 1000, f]); break; }
      case 'hit': this.hit(e); break;
      case 'elim': this.elim(e); break;
      case 'spawn': { const f = () => { const p = this.posOf(e.n); if (p) { fx.spawnIn(p.x, p.y, p.z, this.col(e.n)); if (e.n === me) { au.fx('spawn'); } } }; this.later.push([this.t + this.host.delay / 1000 + .06, f]); break; }
      case 'back': H && H.feed(`<b>${esc(this.name(e.n))}</b> 找回聲音，重返戰場`, e.n === me); if (e.n === me) H.call('重返戰場'); break;
      case 'ult': fx.charge(e.p[0], e.p[1], e.p[2], this.col(e.n), e.w); au.fx('charge', { v: e.n === me ? 1 : this.near(e.p) }); if (e.n === me) { H.call(e.w.toUpperCase(), 'HUSHBREAK', true); this.lastWord = e.w; if (this.prefs.speak) this.sp.say(e.w); } break;
      case 'boom': { fx.boom(e.p[0], e.p[1], e.p[2], this.col(e.n), e.w); const v = e.n === me ? 1 : this.near(e.p); au.fx('boom', { v }); this.shake = Math.max(this.shake, 1.2 * v); this.kick = Math.max(this.kick, 16 * v); if (e.n === me) H.flash(.5); break; }
      case 'storm': this.stage.stormStart(e); this.st = e; this.H && this.H.tip(''); if (H) { H.storm(e); H.call('字風暴', '搶先走進正確的光柱，直接充滿破寂能量'); au.fx('storm'); } break;
      case 'stormTry': if (e.mute) { if (e.n === me) { au.fx('no'); H.call('光柱沒有反應', '先答對一題，它才聽得見你'); } } else if (e.n === me) { au.fx(e.ok ? 'ok' : 'no', { streak: 8 }); H.call(e.ok ? e.first ? '搶到了' : '答對了' : '不是這一道', e.first ? '破寂能量全滿' : e.ok ? '能量＋30' : '聲量減少，看看哪一道會發光'); } else if (e.first && H) H.feed(`<b>${esc(this.name(e.n))}</b> 搶下字風暴`); break;
      case 'stormEnd': this.stage.stormEnd(e.a); this.st = null; if (H) { H.storm(null); H.feed(`字風暴的答案　<b>${esc(e.en)}</b>${esc(e.zh)}`); } break;
      case 'pick': { this.stage.picks[e.i].on = false; const k = this.A.pickups[e.i]; if (e.n === me) { au.fx('pick'); H.feed(k.k === 'chord' ? '和弦：補血 40' : '字典頁：拿掉兩個錯的選項', true); } break; }
      case 'pickOn': this.stage.picks[e.i].on = true; break;
      case 'dash': if (e.n !== me) { const p = this.posOf(e.n); if (p) { au.fx('dash', { v: this.near([p.x, 0, p.z]) * .6 }); fx.burst(p.x, p.y + .6, p.z, 8, this.col(e.n), { speed: 3, size: .16 }); } } break;
      case 'pad': if (e.n !== me) this.stage.hitPad(e.p[0], e.p[1]); break;
      case 'go': if (H) { if (!(this.host.M && this.host.M.tutorial)) H.call('打破寂靜'); au.fx('go'); } break;
      case 'end': this.finish(e.r); break;
    }
  }
  answered(e) {
    const H = this.H, au = this.au; H.answered(e); this.good = e.ok ? this.rt + .42 : 0; this.nextQ = null; if (e.ok && !this.dead && this.ph !== 'count' && e.n >= AMMO.belt && e.v >= VOICE.fade) { this.shut = this.shutAt = this.rt + .5; this.manual = false; } else if (!e.ok) this.think = THINK + e.lock; this.lastWord = e.full || e.en; if (e.ok) { au.fx('ok', { streak: e.streak }); H.spike(); if (e.up) { au.fx('tier'); H.call(TIERS[e.tier].name, ['', '字彈更痛、更快', '會追著對手轉彎', '字彈會爆開'][e.tier]); } else if (e.redo) H.call('重新點燃', '連對接回來了'); this.kick = 4; const p = this.b; if (this.prefs.speak && this.q && !this.q.say && !(this.q.o && this.q.type === 'choice')) this.sp.say(e.full && this.q.slots ? e.full : e.en); else if (this.q && this.q.type === 'choice' && this.prefs.speak) this.sp.say(e.full); this.fx.burst(p.x - Math.sin(this.I.yaw) * 1.2, p.y + 1.1, p.z - Math.cos(this.I.yaw) * 1.2, 10, this.color, { speed: 3, size: .12, life: .5 }); }
    else { au.fx('no'); if (this.prefs.speak) this.sp.say(e.full || e.en); }
    this.q = null; this.cb.answered && this.cb.answered(e);
  }
  hit(e) {
    const me = this.n, [x, y, z] = e.p, c = this.col(e.by); this.fx.hit(e, c); const a = this.av.get(e.v); if (a) a.flash = 1;
    if (e.by === me) { this.H.hitmark(); this.au.fx(e.s ? 'shield' : 'hit', { i: Math.min(8, this.chain = this.t - (this.chainT || 0) < .8 ? (this.chain || 0) + 1 : 0) }); this.chainT = this.t; }
    else if (e.v === me && e.d) { this.hurt = Math.min(1, this.hurt + e.d / 45); this.shake = Math.max(this.shake, .3 + e.d / 60); this.au.fx(e.s ? 'shield' : 'hurt'); if (e.f) this.H.dir(wrap(Math.atan2(-(e.f[0] - this.b.x), -(e.f[1] - this.b.z)) - this.I.yaw) * -1); }
  }
  elim(e) {
    const me = this.n, H = this.H, hush = e.by < 0; this.fx.shatter(e.p, this.col(e.v), e.w, hush); this.au.fx(hush ? 'down' : 'elim', { v: e.v === me || e.by === me ? 1 : this.near(e.p) * .5 }); if (!H) return; const V = esc(this.name(e.v)), B = esc(this.name(e.by)), W = e.w ? `<b>${esc(e.w.toUpperCase())}</b>` : '';
    H.feed(hush ? `${V} 被寂靜吞噬` : `${B} ${W} ${V}`, e.v === me || e.by === me);
    if (e.by === me) { H.hitmark(true); H.call((e.w || '').toUpperCase(), `擊散 ${this.name(e.v)}`, true); this.shake = Math.max(this.shake, .4); this.kick = 6; }
    if (e.v === me) { this.shut = 0; this.deadAt = { p: [...e.p], by: e.by, hush, out: e.out, w: e.w }; this.belt = []; this.deadCam = .001; this.au.fx('down'); this.H.storm(null); this.deathPanel(e); }
  }
  deathPanel(e) {
    const d = this.deadAt; if (!d) return; const out = d.out && !(this.me && this.me.d > 0 && !this.me.o); this.H.dead({ title: d.hush ? out ? '寂靜奪走了你的聲音' : '你被寂靜吞噬了' : `${esc(this.name(d.by))} 用 <b>${esc((d.w || '').toUpperCase())}</b> 擊散了你`, why: out ? `答對 ${OUT.comeback} 題，就能重返戰場` : d.hush ? '太久沒有答對。答對一題，馬上重組' : '答對一題，馬上重組，還多一層護盾' });
    if (this.I && !this.I.touch && this.I.locked) { const g = document.getElementById('ghost'); g.hidden = false; if (!this.I.cursor) this.I.setCursor(g); }
  }
  finish(r) { if (this.ended) return; this.ended = true; this.ph = 'end'; if (!this.H) { this.cb.end && this.cb.end(r); return; } const mine = r.players.find(p => p.n === this.n); this.au.fx(mine && mine.won ? 'win' : 'lose'); this.H.call(mine && mine.won ? '你讓世界重新有了聲音' : '時間到'); this.slow = 1; this.I.on = false; this.q = null; setTimeout(() => { if (!this.gone) this.cb.end && this.cb.end(r, mine); }, 2300); }

  // ── 每一格 ──
  frame(dt) {
    if (this.gone || !this.stage) return; if ((this.paused && this.host.local) || this.held) { this.render(0); return; } const real = dt = Math.min(dt, .1); this.rt += real; if (this.H && this.meId) this.gate(real); dt *= this.ts; this.t += dt; this.acc += dt; let k = 0; while (this.acc >= STEP && k++ < 5) { this.acc -= STEP; this.step(); if (this.gone || !this.stage) return; } if (k > 5) this.acc = 0;
    for (let i = this.later.length - 1; i >= 0; i--) if (this.later[i][0] <= this.t) { const f = this.later[i][1]; this.later.splice(i, 1); f(); } if (this.H && this.H.sent && this.rt - this.sentAt > 1.6) this.H.unsent();
    this.assist(real); if (this.guide) this.guide.frame(real); this.render(dt, real);
  }
  step() {
    if (this.meId && this.me && this.ph !== 'end') { const auto = this.I.touch && this.prefs.auto && !this.dead && this.belt.length && this.aimed(.075), i = this.I.sample(!!auto); if (this.dead || this.paused) i.btn = 0; if (this.paused) i.mx = i.mz = 0; i.seq = ++this.seq; this.pb = { ...this.b }; this.pend.push(i); if (this.pend.length > 60) this.pend.shift(); this.sim(i, true); this.host.input([i]); }
    this.host.tick();
  }
  // 觸控的瞄準輔助：對手在前方時，鏡頭會慢慢轉過去；手指正在滑動時力道變小
  assist(dt) {
    const I = this.I; this.tgt = null; if (!I || !I.touch || !this.prefs.assist || this.dead || this.ph !== 'play' || !this.belt.length || this.open || this.paused) return; const b = this.b, moving = performance.now() - (I.lookAt || 0) < 140, max = moving ? .4 : .85; let best = null, bs = 1e9;
    for (const a of this.av.values()) { if (!a.vis || (this.team >= 0 && a.r.team === this.team)) continue; const dx = a.p.x - b.x, dz = a.p.z - b.z, d = Math.hypot(dx, dz), an = Math.abs(wrap(Math.atan2(-dx, -dz) - I.yaw)); if (d > 34 || an > max) continue; const c = an + d * .014 - (a === this.lastT ? .16 : 0); if (c < bs && raycast(this.A, b.x, b.y + BODY.eye, b.z, a.p.x, a.p.y + 1.1, a.p.z) >= 1) { bs = c; best = a; } }
    this.lastT = this.tgt = best; if (!best) return; const dx = best.p.x - b.x, dz = best.p.z - b.z, d = Math.hypot(dx, dz), y = wrap(Math.atan2(-dx, -dz) - I.yaw), p = Math.atan2(best.p.y + 1 - b.y - BODY.eye, d) - I.pitch, k = Math.min(1, dt * (moving ? 2.5 : 7)), lim = dt * (moving ? .9 : 2.8); I.yaw += Math.max(-lim, Math.min(lim, y * k)); I.pitch += Math.max(-lim, Math.min(lim, p * k));
  }
  // 畫面裡看不到對手時，用箭頭指出最近的那一個
  seek(dt) {
    this.seekT = (this.seekT || 0) - dt; if (this.seekT > 0) return; this.seekT = .1; const H = this.H, b = this.b; if (this.dead || this.ph !== 'play' || this.lockWay) { this.foe = null; H.way(null); return; } let near = null, nd = 1e9, seen = null, sd = 1e9; const half = Math.atan(Math.tan(this.E.cam.fov * Math.PI / 360) * this.E.cam.aspect) * .8;
    for (const a of this.av.values()) { if (!a.vis || (this.team >= 0 && a.r.team === this.team)) continue; const dx = a.p.x - b.x, dz = a.p.z - b.z, d = Math.hypot(dx, dz), an = wrap(Math.atan2(-dx, -dz) - this.I.yaw); if (d < nd) { nd = d; near = { d, an }; } if (Math.abs(an) < half && d < Math.min(38, sd) && raycast(this.A, b.x, b.y + BODY.eye, b.z, a.p.x, a.p.y + 1.3, a.p.z) >= 1) { seen = a; sd = d; } }
    this.foe = seen; if (seen || !near || this.open) { this.wayT = 0; H.way(null); return; } this.wayT = (this.wayT || 0) + .1; if (this.wayT < .5) return; this.waySide = Math.abs(near.an) > 2.6 && this.waySide ? this.waySide : near.an > 0 ? -1 : 1; H.way({ side: Math.abs(near.an) < .3 ? 0 : this.waySide, d: near.d });
  }
  mark(hot) {
    const f = this.tgt || this.foe, cam = this.E.cam; if (!f || !f.vis || this.dead || this.open || this.ph !== 'play') { this.H.mark(0, 0, 0); return; } cam.updateMatrixWorld(); const d = f.p.distanceTo(cam.position), v = this.V.set(f.p.x, f.p.y + .95, f.p.z).project(cam); if (v.z > 1 || Math.abs(v.x) > 1.1) { this.H.mark(0, 0, 0); return; }
    this.H.mark((v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight, 2.3 / (2 * d * Math.tan(cam.fov * Math.PI / 360)) * innerHeight, hot);
  }
  render(dt, real = dt) {
    const E = this.E, cam = E.cam, now = this.t; stepPulses(dt); this.au.frame(real); this.shake = Math.max(0, this.shake - dt * 2.4); this.kick = Math.max(0, this.kick - dt * 40); this.hurt = Math.max(0, this.hurt - dt * 1.7); this.spread = Math.max(0, this.spread - dt * 3.2); this.dryT = Math.max(0, (this.dryT || 0) - dt); this.dip = (this.dip || 0) * Math.exp(-dt * 9);
    // 其他玩家：依快照插值
    const feet = []; if (this.snaps.length) { const rt = (this.off ?? 0) + now - this.host.delay / 1000; let i = this.snaps.length - 1; while (i > 0 && this.snaps[i].st > rt) i--; const a = this.snaps[i], b = this.snaps[i + 1] || a, u = b === a ? 0 : Math.max(0, Math.min(1, (rt - a.st) / (b.st - a.st)));
      for (const [n, v] of this.av) { const p = a.m.get(n) || b.m.get(n), q = b.m.get(n) || p; if (!p) { v.g.visible = false; v.vis = false; continue; } const w = p[12] === q[12] ? u : 0, s = { x: lerp(p[1], q[1], w), y: lerp(p[2], q[2], w), z: lerp(p[3], q[3], w), yaw: p[4] + wrap(q[4] - p[4]) * w, pitch: lerp(p[5], q[5], w), hp: q[6], sh: q[7], voice: q[8], f: p[9] }; const fr = this.team >= 0 && v.r.team === this.team; v.set(s, dt, groundAt(this.A, s.x, s.z, s.y + .3), fr); if (v.vis) { if (s.f & 8) feet.push(v.p); const d = v.p.distanceTo(cam.position); v.scaleTag(cam, this.meId ? fr || d < 30 && raycast(this.A, cam.position.x, cam.position.y, cam.position.z, v.p.x, v.p.y + 1.5, v.p.z) >= 1 : d < 26); } } }
    // 鏡頭
    let sp = 0, m = this.me; if (this.meId && m) { const u = this.acc / STEP, b = this.b, pb = this.pb, c = Math.exp(-dt * 11); this.err.multiplyScalar(c); sp = b.on ? Math.hypot(b.vx, b.vz) : 0; const x = lerp(pb.x, b.x, u) + this.err.x, y = lerp(pb.y, b.y, u) + this.err.y, z = lerp(pb.z, b.z, u) + this.err.z; this.eyeY = this.eyeY === undefined || Math.abs(y - this.eyeY) > 1.2 || !b.on ? y : lerp(this.eyeY, y, Math.min(1, dt * 16)); this.bob = (this.bob || 0) + dt * sp * 1.35; const calm = this.prefs.calm ? 0 : 1;
      if (!this.dead) { cam.position.set(x, this.eyeY + BODY.eye - this.dip + Math.sin(this.bob) * .022 * calm * Math.min(1, sp / 6), z); const s = this.shake * this.shake * .035 * calm, r = () => (Math.random() - .5) * s; cam.rotation.set(this.I.pitch + r(), this.I.yaw + r(), r() - (this.lean = lerp(this.lean || 0, (b.vx * Math.cos(this.I.yaw) - b.vz * Math.sin(this.I.yaw)) * .0022 * calm, Math.min(1, dt * 8))), 'YXZ'); if (b.on) feet.push(b); this.dcY = null; }
      else { this.deadCam += dt; const d = this.deadAt || { p: [b.x, b.y, b.z] }, k = this.posOf(d.by), a = this.deadCam * .12 + (this.dcY ??= this.I.yaw), px = d.p[0] + Math.sin(a) * 5, pz = d.p[2] + Math.cos(a) * 5; this.V.set(px, d.p[1] + 3.6, pz); const L = Math.hypot(px, pz); if (L > 25) { this.V.x *= 25 / L; this.V.z *= 25 / L; } cam.position.lerp(this.V, Math.min(1, dt * 2.4)); cam.up.set(0, 1, 0); cam.lookAt(k ? k.x : d.p[0], (k ? k.y : d.p[1]) + 1, k ? k.z : d.p[2]); }
      this.E.sat = lerp(this.E.sat, this.dead ? .25 : m.si > 0 ? .04 : m.v >= 50 ? 1.04 : .3 + m.v / 50 * .7, Math.min(1, dt * 4)); const tg = !this.dead && this.aimed(.06); this.I.slow = this.I.touch && tg ? .55 : 1; const nxt = this.belt.length ? this.belt[0][0][this.belt[0][1]] : ''; this.vm.set(nxt); this.vm.update(dt, sp, this.I.dyaw / Math.max(real, .008) * .02, this.I.dpitch / Math.max(real, .008) * .02, m.v, cam, !this.dead && this.ph !== 'end' && !(this.open && this.I.touch), m.si > 0); this.I.dyaw = this.I.dpitch = 0;
      this.seek(real); this.mark(!!tg); this.H.frame(real, { slow: this.ts < .9, me: m, belt: this.belt, tier: this.tier, dcd: this.b.dcd, tm: this.tm, ph: this.ph, sm: this.sm, hurt: this.hurt, spread: this.spread + Math.min(.6, sp / 14), hot: !!tg, tut: this.host.M && this.host.M.tutorial }); this.H.board(this.last ? this.last.ps : [], this.roster, this.n, this.tab); if (m.si > 0 && !this.dead) { this.hb = (this.hb || 0) - dt; if (this.hb <= 0) { this.hb = 1; this.au.fx('heart'); } } }
    else if (this.attract || !this.meId) this.cinema(dt, cam);
    this.stage.update(dt, cam, feet, this.au.beat, this.tier / 3); this.fx.step(dt, n => this.posOf(n)); E.kick = this.prefs.calm ? 0 : this.kick; E.render(real);
  }
  // 標題畫面、觀戰：自動運鏡
  cinema(dt, cam) {
    const t = this.t * .055 + 2.2, w = this.attract && cam.aspect > 1.2 ? .3 : 0; let r = 20 + Math.sin(t * 1.7) * 3; const y = 9.4 + Math.sin(t * 2.3) * 1.5; const h = raycast(this.A, 0, 8, 0, Math.sin(t) * (r + 2), y, Math.cos(t) * (r + 2)); if (h < 1) r = Math.max(7, h * (r + 2) - 2); this.cr = this.cr === undefined ? r : lerp(this.cr, r, Math.min(1, dt * 1.4));
    cam.position.set(Math.sin(t) * this.cr, y, Math.cos(t) * this.cr); cam.up.set(0, 1, 0); cam.lookAt(0, 1.2, 0); cam.rotateY(w); this.E.sat = 1.02;
  }
}
