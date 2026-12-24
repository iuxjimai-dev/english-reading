// 對戰模擬（權威版本）。單人模式在瀏覽器裡跑，多人模式在伺服器（Durable Object）裡跑，程式完全相同。
import { STEP, SNAP_EVERY, BODY, VOICE, AMMO, TIERS, tierOf, LIFE, QUIZ, ULT, STORM, SCORE, OUT, SEAL, sealNeed, DIFFICULTY, HUES, FORMS, BOT_NAMES } from './config.js';
import { buildArena, raycast, groundAt, faceOf } from './arena.js';
import { stepMove, newBody, BTN, BODY_KEYS } from './physics.js';
import { Deck, publicView, checkTiles, letterCount } from './quiz.js';
import { makeRng } from './rng.js';
import { botThink } from './bots.js';

const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const letters = s => String(s).replace(/[^a-z]/gi, '').toUpperCase();
const freshStats = () => ({ ok: 0, no: 0, ms: 0, fast: 0, best: 0, redo: 0, elims: 0, deaths: 0, hushes: 0, assists: 0, dmg: 0, shots: 0, hits: 0, storms: 0, ults: 0 });

export class Match {
  constructor({ settings, items, seed = 1, countdown = 4, tutorial = false }) {
    this.set = settings; this.items = items; this.rng = makeRng(seed); this.seed = seed; this.tutorial = tutorial;
    this.A = buildArena(seed, items.filter(i => i.kind !== 'choice').map(i => i.en));
    this.players = []; this.byId = new Map(); this.shots = []; this.events = []; this.tick = 0; this.shotId = 1; this.qid = 1;
    this.phase = 'count'; this.count = countdown; this.time = 0; this.limit = tutorial ? 1e9 : settings.minutes * 60;
    this.pick = this.A.pickups.map(p => ({ ...p, off: 0 })); this.storm = null; this.stormAt = tutorial ? 1e9 : STORM.first; this.result = null; this.diff = DIFFICULTY[settings.difficulty]; this.allOut = 0; this.slow = 1;   // slow：單人答題時畫面放慢的倍率，只用來把「想了幾秒」換回真實時間
  }
  emit(t, o, to) { this.events.push({ t, ...o, ...(to === undefined ? {} : { to }) }); }
  flush() { const e = this.events; this.events = []; return e; }

  // ── 進出場 ──
  add({ id, name, bot = false, team, form, touch = false, speak = true, difficulty, past }) {
    const n = this.players.length ? Math.max(...this.players.map(p => p.n)) + 1 : 0;
    if (this.set.mode === 'team') { if (team !== 0 && team !== 1) { const c = [0, 0]; this.players.forEach(p => { if (!p.left) c[p.team]++; }); team = c[0] <= c[1] ? 0 : 1; } } else team = -1;
    const p = { id, n, name, bot, team, form: FORMS.some(f => f.id === form) ? form : FORMS[n % FORMS.length].id, hue: team >= 0 ? null : HUES[n % HUES.length], touch, speak, b: newBody(), yaw: 0, pitch: 0, spd: 1,
      hp: LIFE.hp, sh: 0, voice: VOICE.start, streak: 0, keep: 0, belt: [], cd: 0, ult: 0, lock: 0, wrongs: 0, since: 0, silent: 0, hush: 0, mute: 0, out: false, come: 0, dead: 0, protect: LIFE.protect, hurtT: 99, leak: 0, q: null, next: null, hint: 0, hurtBy: new Map(), seq: 0, inq: [], budget: 0, idle: 0, score: 0, st: freshStats(), left: false, wind: 0, tried: false, spoke: -999 };
    p.deck = new Deck(this.items, { types: this.set.types, safe: this.set.safe, boost: this.set.wrongBoost, rng: this.rng, past });
    if (bot) { p.ai = { d: DIFFICULTY[difficulty] || this.diff, t: 0, ans: this.rng.range(1, 3), path: null, goal: null, err: [0, 0], react: 0, burst: 0, rest: 0, seen: null, side: 1, sideT: 0, stuck: 0, btn: 0 }; p.speak = true; }
    this.place(p); this.players.push(p); this.byId.set(id, p); this.emit('roster', { list: this.roster() }); if (!bot) this.ask(p); return p;
  }
  addBots(n, difficulty) { const names = this.rng.shuffle(BOT_NAMES), used = new Set(this.players.map(p => p.name)); for (let i = 0; i < n; i++) { const nm = names.find(x => !used.has(x)) || 'Echo' + i; used.add(nm); this.add({ id: 'bot' + this.players.length + '-' + nm, name: nm, bot: true, difficulty }); } }
  remove(id) { const p = this.byId.get(id); if (!p) return; p.left = true; p.dead = 1e9; this.emit('roster', { list: this.roster() }); }
  rejoin(id, o = {}) { const p = this.byId.get(id); if (!p) return null; Object.assign(p, o); p.left = false; p.inq = []; if (p.out) p.dead = 1e8; else if (p.dead > 1e8) this.respawn(p); this.emit('roster', { list: this.roster() }); if (p.q) this.emit('q', { q: publicView(p.q, p.q.id) }, p.id); return p; }
  roster() { return this.players.filter(p => !p.left).map(p => ({ n: p.n, id: p.id, name: p.name, team: p.team, form: p.form, hue: p.hue, bot: p.bot })); }
  place(p) {
    let best = null, bs = -1;
    for (const s of this.A.spawns) { let d = 99; for (const o of this.players) if (o !== p && !o.dead && !o.left) { const q = Math.hypot(o.b.x - s.x, o.b.z - s.z) * (o.team >= 0 && o.team === p.team ? 3 : 1); if (q < d) d = q; } d += this.rng() * 5; if (d > bs) { bs = d; best = s; } }
    p.b = newBody(best.x, 0, best.z); p.yaw = faceOf(this.A, best.x, best.z); p.pitch = 0; p.tp = (p.tp || 0) + 1;
  }

  // ── 出題與作答 ──
  ask(p, item) {
    if (p.bot || this.phase === 'end') return; const safe = p.dead > 0 && !p.out;
    let q = p.deck.next({ speak: p.speak, item, safe }) || p.deck.next({ speak: p.speak }); if (!q) return;
    q.id = this.qid++; q.age = 0; q.rm = []; q.redo = !!item; p.q = q; this.emit('q', { q: publicView(q, q.id) }, p.id);
    if (p.hint && q.o) this.useHint(p);
  }
  get now() { return this.tick * STEP; }
  useHint(p) { const q = p.q; if (!q || !q.o || q.o.length < 3) return; const bad = this.rng.shuffle([...q.o.keys()].filter(i => i !== q.a && !q.rm.includes(i))).slice(0, 2); if (!bad.length) return; p.hint = 0; q.rm.push(...bad); q.gift = true; this.emit('hint', { id: q.id, rm: q.rm, gift: 1 }, p.id); }
  // 題目收起來的時候（正在戰鬥）不計時、不給提示；第一次打開才開始算。只能收一次，不能用來重算時間
  view(id, qid, on) { const p = this.byId.get(id), q = p && p.q; if (!q || q.id !== qid || q.seen) return; if (on) { q.seen = true; if (q.fold) { q.fold = false; q.age = 0; } } else q.fold = true; }
  answer(id, qid, c) {                                    // c：選項編號，或字卡順序陣列
    const p = this.byId.get(id), q = p && p.q; if (!q || q.id !== qid || p.lock > 0 || this.phase === 'end') return false; if (q.fold) return false;
    const t = q.age; if (t < QUIZ.minTime) return false;
    let ok; if (q.o) { if (!Number.isInteger(c) || c < 0 || c >= q.o.length || q.rm.includes(c)) return false; ok = c === q.a; } else ok = checkTiles(q, c);
    p.deck.grade(q, ok, t * 1000); ok ? this.correct(p, q, t, c) : this.wrong(p, q, c); return true;
  }
  correct(p, q, t, c) {
    const fast = t < QUIZ.fast && !(q.rm.length && !q.gift), hinted = q.rm.length > 0 && !q.gift, was = tierOf(p.streak), redo = q.redo && p.wrongs > 0, st = p.st;
    st.ok++; st.ms += t * 1000; if (fast) st.fast++; if (redo) st.redo++;
    p.streak = redo ? Math.max(p.streak, p.keep) + 1 : p.streak + 1; p.keep = p.streak; st.best = Math.max(st.best, p.streak); p.wrongs = 0; p.since = 0; p.spoke = this.now; p.hush = 0; p.mute = 0;
    p.voice = Math.min(VOICE.max, p.voice + VOICE.correct + (fast ? VOICE.fast : 0)); const woke = p.silent > 0; if (woke) { p.silent = 0; p.voice = Math.max(p.voice, VOICE.revive); this.emit('voice', { n: p.n }); }
    p.sh = Math.min(LIFE.shield, p.sh + LIFE.shieldCorrect + (fast ? LIFE.shieldFast : 0));
    p.ult = Math.min(ULT.need, p.ult + ULT.correct + (p.streak >= 3 ? ULT.streakBonus : 0)); p.score += SCORE.correct;
    const word = q.en, L = letters(word) || 'ECHO', n = hinted ? AMMO.min : Math.min(AMMO.max, Math.max(AMMO.min, letterCount(word)));
    let load = ''; while (load.length < n) load += L; load = load.slice(0, Math.max(n, 1)); const full = p.belt.length >= AMMO.belt; if (!full) p.belt.push({ w: load, i: 0, en: word }); else p.ult = Math.min(ULT.need, p.ult + 5);
    p.last = word; const tier = tierOf(p.streak);
    if (p.team >= 0) for (const o of this.players) if (o !== p && o.team === p.team && !o.dead && !o.left && Math.hypot(o.b.x - p.b.x, o.b.z - p.b.z) < 11 && o.hp < LIFE.hp) { o.hp = Math.min(LIFE.hp, o.hp + 6); this.emit('harmony', { n: o.n, by: p.n }); }
    if (!p.bot) this.emit('ans', { ok: 1, id: q.id, c, a: q.a, en: word, zh: q.zh, full: q.full, sol: q.sol, tier, up: tier > was ? 1 : 0, fast: fast ? 1 : 0, redo: redo ? 1 : 0, streak: p.streak, over: full ? 1 : 0, n: p.belt.length, v: Math.round(p.voice) }, p.id);
    this.emit('pulse', { n: p.n, tier });
    if (p.dead > 0 && !p.left) { if (p.out) { p.come++; if (p.come >= OUT.comeback) { p.out = false; p.come = 0; p.hush = 0; this.respawn(p); this.emit('back', { n: p.n }); } } else if (p.deadFor >= LIFE.respawnMin) { this.respawn(p); p.sh += LIFE.puzzleShield; } else { p.dead = LIFE.respawnMin - p.deadFor; p.solved = true; p.q = null; return; } }
    this.ask(p);
  }
  wrong(p, q, c) {
    const i = Math.min(p.wrongs, 3); p.st.no++; if (!p.wrongs) p.keep = p.streak; p.wrongs++; p.streak = TIERS[Math.max(0, tierOf(p.streak) - 1)].at; if (p.wrongs > 1) p.keep = p.streak;
    p.lock = QUIZ.lock[i]; if (!p.dead) p.voice = Math.max(0, p.voice - VOICE.wrong[Math.min(i, 2)]);
    if (!p.bot) { this.emit('ans', { ok: 0, id: q.id, c, a: q.a, en: q.en, zh: q.zh, full: q.full, sol: q.sol, lock: p.lock, tier: tierOf(p.streak), streak: p.streak }, p.id); p.q = null; p.next = p.wrongs % 2 === 1 ? p.deck.byId.get(q.item) : null; }
  }

  // ── 戰鬥 ──
  alive(p) { return !p.dead && !p.left; }
  foe(a, b) { return a !== b && !(a.team >= 0 && a.team === b.team); }
  fire(p) {
    if (p.cd > 0 || p.silent > 0 || p.wind > 0 || !p.belt.length || this.phase !== 'play') return;
    const w = p.belt[0], ch = w.w[w.i++], tier = tierOf(p.streak), T = TIERS[tier]; if (w.i >= w.w.length) p.belt.shift(); p.cd = AMMO.interval / T.rate; p.protect = 0; p.st.shots++;
    const cp = Math.cos(p.pitch), dx = -Math.sin(p.yaw) * cp, dy = Math.sin(p.pitch), dz = -Math.cos(p.yaw) * cp, x = p.b.x, y = p.b.y + BODY.eye - .08, z = p.b.z;
    let tg = null, bs = Math.cos(p.touch ? .16 : .085);           // 輕微輔助瞄準：抵消網路延遲，手機也能打中
    if (!p.bot || p.ai.d.focus > .5) for (const o of this.players) if (this.foe(p, o) && this.alive(o)) { const ex = o.b.x - x, ey = o.b.y + 1 - y, ez = o.b.z - z, d = Math.hypot(ex, ey, ez); if (d > 45) continue; const c = (ex * dx + ey * dy + ez * dz) / d; if (c > bs && raycast(this.A, x, y, z, o.b.x, o.b.y + 1.1, o.b.z) >= 1) { bs = c; tg = o; } }
    const s = { id: this.shotId++, o: p, x, y, z, dx, dy, dz, t: AMMO.life, dmg: AMMO.dmg * T.dmg * (p.voice < VOICE.fade ? .75 : 1), tg, turn: p.bot ? .7 : T.turn * (p.touch ? 1.6 : 1), sp: T.splash, w: w.en, ch }; this.shots.push(s);
    this.emit('fire', { i: s.id, n: p.n, p: [r2(x), r2(y), r2(z)], d: [r3(dx), r3(dy), r3(dz)], c: ch, k: tier, g: tg ? tg.n : -1, r: r2(s.turn), q: p.seq });
  }
  stepShots(dt) {
    for (const s of this.shots) {
      s.t -= dt;
      if (s.tg && this.alive(s.tg)) { const ex = s.tg.b.x - s.x, ey = s.tg.b.y + 1 - s.y, ez = s.tg.b.z - s.z, d = Math.hypot(ex, ey, ez) || 1, k = Math.min(1, s.turn * dt * 60 / Math.max(6, d)); if ((ex * s.dx + ey * s.dy + ez * s.dz) / d > .6) { s.dx += (ex / d - s.dx) * k; s.dy += (ey / d - s.dy) * k; s.dz += (ez / d - s.dz) * k; const l = Math.hypot(s.dx, s.dy, s.dz); s.dx /= l; s.dy /= l; s.dz /= l; } }
      const L = AMMO.speed * dt, nx = s.x + s.dx * L, ny = s.y + s.dy * L, nz = s.z + s.dz * L, w = raycast(this.A, s.x, s.y, s.z, nx, ny, nz); let bt = w, v = null;
      for (const o of this.players) if (this.alive(o) && this.foe(s.o, o)) { const fx = s.x - o.b.x, fz = s.z - o.b.z, a = (s.dx * s.dx + s.dz * s.dz) * L * L, t = a > 1e-9 ? Math.min(1, Math.max(0, -(fx * s.dx + fz * s.dz) * L / a)) : 0; if (t > bt) continue; const qx = fx + s.dx * L * t, qz = fz + s.dz * L * t, qy = s.y + s.dy * L * t - o.b.y; if (qx * qx + qz * qz < AMMO.hitR ** 2 && qy > -.25 && qy < 2.15) { bt = t; v = o; } }
      const hx = s.x + (nx - s.x) * bt, hy = s.y + (ny - s.y) * bt, hz = s.z + (nz - s.z) * bt;
      if (v) { s.t = 0; s.o.st.hits++; this.hurt(v, s.dmg, s.o, s.w, [hx, hy, hz], s.id, s.ch); if (s.sp) this.splash(s, hx, hy, hz, v); }
      else if (w < 1) { s.t = 0; this.emit('wall', { i: s.id, p: [r2(hx), r2(hy), r2(hz)], c: s.ch, k: s.sp ? 1 : 0 }); if (s.sp) this.splash(s, hx, hy, hz, null); }
      else { s.x = nx; s.y = ny; s.z = nz; }
    }
    this.shots = this.shots.filter(s => s.t > 0);
  }
  splash(s, x, y, z, skip) { for (const o of this.players) if (o !== skip && this.alive(o) && this.foe(s.o, o)) { const d = Math.hypot(o.b.x - x, o.b.y + 1 - y, o.b.z - z); if (d < s.sp) this.hurt(o, s.dmg * .45 * (1 - d / s.sp * .5), s.o, s.w, [o.b.x, o.b.y + 1, o.b.z], 0, s.ch); } }
  hurt(v, dmg, by, word, at, shot = 0, ch = '') {
    if (!this.alive(v) || this.phase !== 'play') return; if (v.protect > 0 || v.ghost) { this.emit('hit', { v: v.n, by: by.n, i: shot, d: 0, p: at.map(r2), c: ch, s: 1 }); return; }
    const a = Math.min(v.sh, dmg), rest = dmg - a; v.sh -= a; v.hp -= rest; v.hurtT = 0; by.st.dmg += dmg; v.hurtBy.set(by.n, this.now); if (v.ai) v.ai.seen = { x: by.b.x, z: by.b.z, y: by.b.y, t: this.now, p: by };
    this.emit('hit', { v: v.n, by: by.n, i: shot, d: Math.round(dmg), p: at.map(r2), c: ch, s: rest <= 0 ? 1 : 0, f: [r2(by.b.x), r2(by.b.z)] });
    if (v.hp <= 0) this.fell(v, by, word);
  }
  fell(v, by, word) {
    v.hp = 0; v.st.deaths++; v.belt = []; v.solved = false; v.deadFor = 0; v.lock = 0; v.next = null; v.silent = 0; v.wind = 0; v.inq.length = 0; v.wrongs = 0;
    if (by) { by.st.elims++; by.score += SCORE.elim; for (const [n, t] of v.hurtBy) if (n !== by.n && this.now - t < 7) { const o = this.players.find(p => p.n === n); if (o) { o.st.assists++; o.score += SCORE.assist; } } v.dead = v.bot ? this.rng.range(3.5, 5.5) : LIFE.respawnMax; v.streak = TIERS[Math.max(0, tierOf(v.streak) - 1)].at; }
    else { v.st.hushes++; v.hush++; v.streak = 0; v.score = Math.max(0, v.score + SCORE.hush); v.dead = v.bot ? 5 : LIFE.respawnMax; }
    if (!v.bot && !this.tutorial && (v.hush >= OUT.hushes || v.mute > OUT.mute)) { v.out = true; v.come = 0; v.dead = 1e8; }
    v.keep = v.streak; v.hurtBy.clear(); this.emit('elim', { v: v.n, by: by ? by.n : -1, w: word || '', p: [r2(v.b.x), r2(v.b.y), r2(v.b.z)], out: v.out ? 1 : 0 }); this.ask(v);
  }
  respawn(p) {
    const hushed = p.hush > 0; this.place(p); p.dead = 0; p.hp = LIFE.hp; p.sh = Math.min(p.sh, 0) + (p.solved ? LIFE.puzzleShield : 0); p.voice = hushed ? VOICE.respawn : Math.max(VOICE.respawn, p.voice); p.protect = LIFE.protect; p.solved = false; p.inq.length = 0; p.since = 0; p.lock = 0; p.next = null;
    this.emit('spawn', { n: p.n }); if (!p.q || !p.q.o) this.ask(p);
  }
  castUlt(p) { if (p.ult < ULT.need || p.silent > 0 || !this.alive(p) || this.phase !== 'play' || p.wind > 0) return; p.ult = 0; p.wind = ULT.wind; p.protect = Math.max(p.protect, ULT.wind + .3); p.st.ults++; this.emit('ult', { n: p.n, w: p.last || 'BREAK', p: [r2(p.b.x), r2(p.b.y), r2(p.b.z)] }); }
  ultBoom(p) { p.sh = Math.min(LIFE.shield, p.sh + ULT.shield); this.emit('boom', { n: p.n, p: [r2(p.b.x), r2(p.b.y), r2(p.b.z)], w: p.last || 'BREAK' });
    for (const o of this.players) if (this.alive(o) && this.foe(p, o)) { const dx = o.b.x - p.b.x, dz = o.b.z - p.b.z, d = Math.hypot(dx, dz); if (d > ULT.radius || o.protect > 0) continue; const k = 1 - d / ULT.radius; o.voice = Math.max(0, o.voice - ULT.voice); o.b.vy = 7 + 3 * k; o.b.on = 0; o.b.vx += dx / (d || 1) * 12; o.b.vz += dz / (d || 1) * 12; o.b.dt = 0; this.hurt(o, ULT.dmgEdge + (ULT.dmg - ULT.dmgEdge) * k, p, p.last || '', [o.b.x, o.b.y + 1, o.b.z]); } }

  // ── 字風暴：場上四道光柱，走進正確的那一道 ──
  stepStorm(dt) {
    const S = this.storm;
    if (!S) { this.stormAt -= dt; if (this.stormAt <= 0) { const human = this.players.find(p => !p.bot && !p.left), d = (human || this.players[0]).deck; let q = null; for (let i = 0; i < 12; i++) { q = d.next({ speak: false }); if (q && q.o && q.o.length === 4 && !q.img && q.type !== 'choice') break; q = null; } this.stormAt = STORM.every; if (!q) return; this.storm = { q, t: STORM.time, first: null, a: q.a }; this.players.forEach(p => { p.tried = false; if (p.ai) p.ai.storm = this.rng() < p.ai.d.storm ? (this.rng() < p.ai.d.acc ? q.a : this.rng.int(4)) : -1; if (p.ai) p.ai.stormT = this.rng.range(...[p.ai.d.react + .8, p.ai.d.react * 3 + 2]); }); this.emit('storm', { p: q.p, s: q.s, o: q.o, oz: q.oz, time: STORM.time }); } return; }
    S.t -= dt;
    for (const p of this.players) if (this.alive(p) && !p.tried && p.silent <= 0) for (let i = 0; i < 4; i++) { const b = this.A.beacons[i]; if ((p.b.x - b.x) ** 2 + (p.b.z - b.z) ** 2 < STORM.r ** 2 && p.b.y < 2.2) { if (this.now - p.spoke > STORM.spoke) { if (p.tried !== null) { p.tried = null; this.emit('stormTry', { n: p.n, b: i, ok: 0, mute: 1 }); } break; } p.tried = true; const ok = i === S.a, first = ok && !S.first; if (first) { S.first = p; S.t = Math.min(S.t, STORM.after); }
      if (ok) { p.st.ok++; p.st.storms += first ? 1 : 0; p.since = 0; p.hush = 0; p.mute = 0; p.score += first ? SCORE.storm : SCORE.stormLate; if (first) p.ult = ULT.need; else p.ult = Math.min(ULT.need, p.ult + 30); p.voice = Math.min(100, p.voice + VOICE.correct); p.sh = Math.min(LIFE.shield, p.sh + 20); p.last = S.q.en; if (p.belt.length < AMMO.belt) p.belt.push({ w: (letters(S.q.en) + letters(S.q.en)).slice(0, Math.min(AMMO.max, Math.max(AMMO.min, letters(S.q.en).length))), i: 0, en: S.q.en }); this.emit('pulse', { n: p.n, tier: 3 }); }
      else { p.st.no++; p.voice = Math.max(0, p.voice - STORM.wrongVoice); } p.deck.grade(S.q, ok); this.emit('stormTry', { n: p.n, b: i, ok: ok ? 1 : 0, first: first ? 1 : 0 }); break; } }
    if (S.t <= 0) { this.emit('stormEnd', { a: S.a, en: S.q.en, zh: S.q.zh, by: S.first ? S.first.n : -1 }); this.storm = null; }
  }

  // ── 主迴圈 ──
  input(id, list) { const p = this.byId.get(id); if (!p || p.left || !Array.isArray(list)) return; for (const [seq, mx, mz, yaw, pitch, btn] of list) { if (!Number.isInteger(seq) || seq <= p.lastSeq || p.inq.length > 40) continue; const ok = [mx, mz, yaw, pitch].every(Number.isFinite); if (!ok) continue; p.lastSeq = seq; p.inq.push({ seq, mx: Math.max(-1, Math.min(1, mx)), mz: Math.max(-1, Math.min(1, mz)), yaw, pitch: Math.max(-1.5, Math.min(1.5, pitch)), btn: btn & 15 }); } }
  applyInput(p, i) {
    if (!i.ghost) { p.yaw = i.yaw; p.pitch = i.pitch; if (i.seq !== undefined) p.seq = i.seq; }
    if (p.dead || this.phase === 'count') return;
    p.cd = Math.max(0, p.cd - STEP); if (p.wind > 0) { p.wind -= STEP; if (p.wind <= 0) this.ultBoom(p); }
    const f = stepMove(this.A, p.b, i, STEP, { spd: p.spd * (p.wind > 0 ? .35 : 1), dash: p.silent <= 0 && p.voice > 5 }); if (f & 1) this.emit('dash', { n: p.n }); if (f & 2) this.emit('pad', { n: p.n, p: [r2(p.b.x), r2(p.b.z)] });
    if (i.btn & BTN.ULT) this.castUlt(p); if (i.btn & BTN.FIRE) this.fire(p);
  }
  step() {
    const dt = STEP; this.tick++; if (this.phase === 'end') return;
    if (this.phase === 'count') { this.count -= dt; if (this.count <= 0) { this.phase = 'play'; this.emit('go', {}); } } else this.time += dt;
    const play = this.phase === 'play';
    for (const p of this.players) {
      if (p.left) continue;
      if (p.bot) { const i = botThink(this, p, dt); if (i) this.applyInput(p, i); }
      else { // 每步 1 個輸入；延遲累積時最多追 3 個，總量有上限（擋加速外掛）
        p.budget = Math.min(12, p.budget + 1); let n = p.inq.length > 6 ? 3 : p.inq.length > 3 ? 2 : 1, did = 0; while (n-- > 0 && p.inq.length && p.budget >= 1) { this.applyInput(p, p.inq.shift()); p.budget--; did++; }
        if (did) p.idle = 0; else if (++p.idle > 8) this.applyInput(p, { mx: 0, mz: 0, yaw: p.yaw, pitch: p.pitch, btn: 0, ghost: 1 }); }
      if (p.q && !p.q.fold) p.q.age += dt / this.slow;
      if (p.lock > 0) { p.lock -= dt; if (p.lock <= 0) { p.lock = 0; if (!p.bot && !p.q) { this.ask(p, p.next); p.next = null; } } }
      if (!play) continue; p.mute += dt;
      if (p.dead) { p.deadFor = (p.deadFor || 0) + dt; if (p.dead < 1e7) { p.dead -= dt; if (p.dead <= 0) { p.dead = 0; this.respawn(p); } } continue; }
      this.stepLife(p, dt);
    }
    if (play) { this.stepShots(dt); this.stepStorm(dt); this.stepPickups(dt); this.judge(dt); }
  }
  stepLife(p, dt) {
    p.protect = Math.max(0, p.protect - dt); p.hurtT += dt; p.since += dt;
    const q = p.q; if (q && q.o && !p.lock && !q.fold) { const t = q.age; if (t > (q.rm.length ? QUIZ.hint2At : QUIZ.hintAt) && q.o.length - q.rm.length > 2) { const bad = [...q.o.keys()].filter(i => i !== q.a && !q.rm.includes(i)); q.rm.push(this.rng.pick(bad)); this.emit('hint', { id: q.id, rm: q.rm }, p.id); } }
    if (!p.free) p.voice = Math.max(0, p.voice - VOICE.drain * (p.since > VOICE.idleAfter ? VOICE.idleMul : 1) * dt * (this.drainMul || 1));
    if (p.voice < VOICE.fade) p.sh = Math.max(0, p.sh - 5 * dt);
    if (p.voice < VOICE.fail && p.belt.length) { p.leak += dt; if (p.leak > 2.5) { p.leak = 0; const w = p.belt[0]; if (++w.i >= w.w.length) p.belt.shift(); } }
    if (p.voice > LIFE.regenVoice && p.hurtT > LIFE.regenDelay && p.hp < LIFE.hp) p.hp = Math.min(LIFE.hp, p.hp + LIFE.regen * dt);
    if (p.voice <= 0) { if (p.silent <= 0) { p.silent = VOICE.silentTime; p.sh = 0; this.emit('silent', { n: p.n }); } p.silent -= dt; if (p.silent <= 0) { p.silent = 0; this.fell(p, null, ''); return; } }
    p.spd = p.silent > 0 ? .5 : p.voice < VOICE.fail ? .8 : 1;
  }
  stepPickups(dt) { this.pick.forEach((k, i) => { if (k.off > 0) { k.off -= dt; if (k.off <= 0) this.emit('pickOn', { i }); return; } for (const p of this.players) if (this.alive(p) && Math.abs(p.b.y - k.y) < 1.4 && (p.b.x - k.x) ** 2 + (p.b.z - k.z) ** 2 < 1.3) { if (k.k === 'chord' && p.hp >= LIFE.hp) continue; if (k.k === 'chord') p.hp = Math.min(LIFE.hp, p.hp + 40); else { if (p.bot || p.hint) continue; p.hint = 1; this.useHint(p); } k.off = 16; this.emit('pick', { i, n: p.n }); break; } }); }

  // ── 勝負 ──
  need() { return sealNeed(this.time); }
  sealed(p) { const n = p.st.ok + p.st.no; return !p.out && p.st.ok >= this.need() && (n < SEAL.accFrom || p.st.ok / n >= SEAL.acc); }
  metric(p) { return this.set.win === 'elims' ? p.st.elims : this.set.win === 'words' ? p.st.ok : p.score; }
  board() {
    if (this.set.mode === 'team') return [0, 1].map(t => { const m = this.players.filter(p => p.team === t); return { team: t, v: m.reduce((a, p) => a + this.metric(p), 0), seal: m.length > 0 && m.reduce((a, p) => a + p.st.ok, 0) >= this.need() * m.filter(p => !p.left).length * .5 }; });
    return this.players.filter(p => !p.left || p.st.ok).map(p => ({ n: p.n, v: this.metric(p), seal: this.sealed(p) }));
  }
  judge(dt) {
    if (this.tutorial) return; const B = this.board(), hit = this.set.win !== 'time' && B.some(b => b.v >= this.set.target && b.seal);
    const humans = this.players.filter(p => !p.bot && !p.left); this.allOut = humans.length && humans.every(p => p.out) ? this.allOut + dt : 0;
    if (hit || this.time >= this.limit || this.allOut > OUT.soloWait) this.finish(hit ? 'target' : this.allOut > OUT.soloWait ? 'hush' : 'time');
  }
  finish(why) {
    if (this.phase === 'end') return; const B = this.board().filter(b => b.seal && b.v > 0).sort((a, b) => b.v - a.v), top = B.length && why !== 'hush' ? B.filter(b => b.v === B[0].v) : [];
    const win = p => this.sealed(p) && top.some(b => this.set.mode === 'team' ? b.team === p.team && top.length === 1 : b.n === p.n);
    this.phase = 'end'; const need = this.need();
    this.result = { why, need, time: Math.round(this.time), mode: this.set.mode, win: this.set.win, teams: this.set.mode === 'team' ? this.board().map(b => ({ team: b.team, v: b.v, won: top.length === 1 && top[0].team === b.team })) : null,
      players: this.players.filter(p => !p.left || p.st.ok || p.st.no).map(p => ({ n: p.n, id: p.id, name: p.name, bot: p.bot, team: p.team, form: p.form, hue: p.hue, score: p.score, v: this.metric(p), won: win(p), sealed: this.sealed(p), out: p.out, st: { ...p.st, ms: Math.round(p.st.ms / Math.max(1, p.st.ok)) }, words: p.bot ? [] : p.deck.report() })).sort((a, b) => b.won - a.won || b.v - a.v) };
    this.emit('end', { r: this.result });
  }

  // ── 快照 ──
  snapPlayers() { return this.players.filter(p => !p.left).map(p => [p.n, r2(p.b.x), r2(p.b.y), r2(p.b.z), r2(p.yaw % 6.2831853), r2(p.pitch), Math.ceil(p.hp), Math.round(p.sh), Math.round(p.voice), (p.dead ? 1 : 0) | (p.silent > 0 ? 2 : 0) | (p.protect > 0 ? 4 : 0) | (p.b.on ? 8 : 0) | (p.out ? 16 : 0) | (p.wind > 0 ? 32 : 0) | (p.belt.length ? 64 : 0), tierOf(p.streak), p.score, p.tp, p.st.elims, p.st.ok]); }
  snapMe(p) { return { s: p.seq, b: BODY_KEYS.map(k => r3(p.b[k])), tp: p.tp, hp: r2(p.hp), sh: r2(p.sh), v: r2(p.voice), st: p.streak, u: Math.round(p.ult), l: r2(p.lock), si: r2(p.silent), d: p.dead > 1e6 ? -1 : r2(p.dead), df: r2(p.deadFor || 0), o: p.out ? 1 : 0, cm: p.come, bl: p.belt.map(w => [w.w, w.i, w.en]), sp: p.spd, w: r2(p.wind), h: p.hint, ok: p.st.ok, no: p.st.no, cd: r2(p.cd), pr: r2(p.protect) }; }
  snap(ps, p) { return { k: this.tick, ph: this.phase, tm: r2(this.phase === 'count' ? this.count : this.limit - this.time), el: r2(this.time), ps, me: p ? this.snapMe(p) : null, nd: this.need(), sm: this.storm ? r2(this.storm.t) : 0 }; }
}
export { SNAP_EVERY };
