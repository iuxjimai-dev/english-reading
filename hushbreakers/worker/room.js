// 一個房間（Durable Object）：真正的即時多人連線。所有判定（移動、命中、作答、勝負）都在這裡算，
// 學生的瀏覽器只送「按了什麼」和「選了哪個答案」，改程式碼也改不了結果。
import { DurableObject } from 'cloudflare:workers';
import { Match, SNAP_EVERY } from '../src/shared/sim.js';
import { STEP, NAME_A, NAME_B, FORMS, MODES, WIN } from '../src/shared/config.js';
const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, '0')).join(''), LIFE = 5 * 3600e3, EMPTY = 25 * 60e3, MAX_PLAYERS = 48;
const pick = a => a[crypto.getRandomValues(new Uint32Array(1))[0] % a.length];
export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.P = new Map(); this.A = []; this.watchers = new Map(); this.tickets = new Map(); this.phase = 'lobby'; this.hold = false; ctx.blockConcurrencyWhile(async () => { this.m = await ctx.storage.get('meta') || null; }); }
  // ── 給 Worker 呼叫（教師身分已驗證）──
  async init(x) { this.m = { code: x.code, tid: x.tid, title: x.title, settings: x.settings, items: x.items, at: Date.now(), round: 0 }; await this.save(); await this.ctx.storage.setAlarm(Date.now() + EMPTY); }
  save() { return this.ctx.storage.put('meta', this.m); }
  info() { if (!this.m) return null; return { title: this.m.title, names: this.m.settings.names, mode: MODES[this.m.settings.mode].name, playing: this.phase === 'play' }; }
  brief() { return this.m ? { n: this.live().length, phase: this.phase } : { n: 0, phase: 'closed' }; }
  live() { return [...this.P.values()].filter(p => p.ws); }
  watch() {
    if (!this.m) return { error: '房間已經關閉。' }; const find = p => { const M = p.arena >= 0 && this.A[p.arena]; return M && M.byId.get(p.id); };
    return { code: this.m.code, title: this.m.title, phase: this.phase, hold: this.hold, round: this.m.round, settings: this.m.settings, items: this.m.items.length, arenas: this.A.map((M, i) => ({ i, left: Math.max(0, Math.round(M.limit - M.time)), end: M.phase === 'end', seed: M.seed })), players: [...this.P.values()].map(p => { const q = find(p), s = q ? q.st : p.last; return { id: p.id, name: p.name, on: !!p.ws, arena: p.arena, team: q ? q.team : -1, score: q ? q.score : p.lastScore || 0, ok: s ? s.ok : 0, no: s ? s.no : 0, elims: s ? s.elims : 0, voice: q ? Math.round(q.voice) : null, out: q ? q.out : false }; }) };
  }
  async config(x) { if (!this.m) return { error: '房間已經關閉。' }; if (this.phase === 'play') return { error: '對戰中不能換教材或規則，請先結束這一場。' }; Object.assign(this.m, { settings: x.settings, items: x.items, title: x.title }); await this.save(); this.lobby(); return { ok: 1 }; }
  async act(a, id) {
    if (!this.m) return { error: '房間已經關閉。' };
    if (a === 'start') { if (this.phase === 'play') return { error: '已經在對戰了。' }; if (!this.live().length) return { error: '還沒有學生進來。' }; this.begin(); return { ok: 1 }; }
    if (a === 'end') { if (this.phase !== 'play') return { error: '現在沒有對戰。' }; for (const M of this.A) if (M.phase !== 'end') { M.finish('teacher'); } this.hold = false; this.pump(); return { ok: 1 }; }
    if (a === 'hold') { this.hold = !this.hold; this.all({ t: 'hold', on: this.hold }); return { ok: 1, hold: this.hold }; }
    if (a === 'kick') { const p = this.P.get(id); if (!p) return { error: '找不到這個人。' }; this.bye(p, '老師請你先離開房間。'); if (p.arena >= 0 && this.A[p.arena]) this.A[p.arena].remove(p.id); this.P.delete(id); this.lobby(); return { ok: 1 }; }
    if (a === 'watch') { const t = rnd(12); this.tickets.set(t, Date.now() + 60e3); return { ticket: t }; }
    return { error: '沒有這個操作。' };
  }
  async close(why) { for (const p of this.P.values()) this.bye(p, why); for (const w of this.watchers.keys()) try { w.close(4004, 'closed'); } catch { } this.watchers.clear(); this.stop(); this.P.clear(); this.A = []; this.m = null; await this.ctx.storage.deleteAll(); }
  async alarm() { if (!this.m) return; if (Date.now() - this.m.at > LIFE || !this.live().length) { const { tid, code } = this.m; await this.close('房間時間到了，已經關閉。'); await this.env.LIBRARY.get(this.env.LIBRARY.idFromName('main')).closeRoom(tid, code); } else await this.ctx.storage.setAlarm(Date.now() + EMPTY); }

  // ── 連線 ──
  async fetch() {
    const [c, s] = Object.values(new WebSocketPair()); s.accept(); if (!this.m) { s.close(4004, '找不到這個房間，可能已經結束了。'); return new Response(null, { status: 101, webSocket: c }); }
    let me = null, tok = 80, last = Date.now(); const t0 = setTimeout(() => { if (!me) try { s.close(4003, '連線逾時。'); } catch { } }, 8000);
    s.addEventListener('message', e => {
      const now = Date.now(); tok = Math.min(80, tok + (now - last) * .04); last = now; if (--tok < 0) { s.close(4003, '訊息太多，已中斷連線。'); return; }        // 平均每秒 40 則以內
      if (typeof e.data !== 'string' || e.data.length > 6000) return; let m; try { m = JSON.parse(e.data); } catch { return; } if (!m || typeof m !== 'object') return;
      if (!me) { if (m.t === 'hello') { clearTimeout(t0); me = m.spec ? this.spectate(s, m) : this.hello(s, m); } return; } if (me === 'w') { if (m.t === 'p') this.send(s, { t: 'p' }); if (m.t === 'w' && this.A[m.a]) { this.watchers.set(s, m.a); this.show(s); } return; } if (me.ws !== s) return;
      if (m.t === 'p') this.send(s, { t: 'p' }); else if (m.t === 'i') this.input(me, m.l); else if (m.t === 'a') { const M = this.A[me.arena]; if (M && !this.hold && Number.isInteger(m.q)) M.answer(me.id, m.q, Array.isArray(m.c) ? m.c.slice(0, 20) : m.c); } else if (m.t === 'v') { const M = this.A[me.arena]; if (M && Number.isInteger(m.q)) M.view(me.id, m.q, !!m.on); } else if (m.t === 'leave') { this.drop(me, s); this.P.delete(me.id); this.lobby(); }
    });
    const gone = () => { clearTimeout(t0); this.watchers.delete(s); if (me && me !== 'w' && me.ws === s) this.drop(me, s); }; s.addEventListener('close', gone); s.addEventListener('error', gone); return new Response(null, { status: 101, webSocket: c });
  }
  send(s, o) { try { s.send(typeof o === 'string' ? o : JSON.stringify(o)); } catch { } }
  all(o) { const j = JSON.stringify(o); for (const p of this.live()) this.send(p.ws, j); for (const w of this.watchers.keys()) this.send(w, j); }
  bye(p, why) { if (!p.ws) return; this.send(p.ws, { t: 'bye', why }); try { p.ws.close(4004, 'bye'); } catch { } p.ws = null; }
  nameFor(v, me) {
    v = String(v || '').normalize('NFKC').replace(/[\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff<>&"']/g, '').replace(/\s+/g, ' ').trim(); const mode = this.m.settings.names, used = n => [...this.P.values()].some(p => p !== me && p.name === n);
    if (mode === 'seat') { if (!/^\d{1,2}$/.test(v)) return { error: '請輸入座號。' }; const n = Number(v) + ' 號'; return used(n) ? { error: `${n}已經有人用了，請確認座號。` } : { name: n }; }
    if (mode === 'auto') { const [a, b] = v.split(' '); if (!NAME_A.includes(a) || !NAME_B.includes(b) || v !== a + ' ' + b) v = ''; for (let i = 0; !v || used(v); i++) v = pick(NAME_A) + ' ' + pick(NAME_B) + (i > 30 ? ' ' + i : ''); return { name: v }; }
    v = [...v].slice(0, 12).join('') || pick(NAME_B); let n = v; for (let i = 2; used(n); i++) n = v + ' ' + i; return { name: n };
  }
  hello(s, m) {
    let p = typeof m.token === 'string' && m.token.length === 32 ? [...this.P.values()].find(x => x.token === m.token) : null;
    if (!p) { if (this.P.size >= MAX_PLAYERS) { for (const x of this.P.values()) if (!x.ws && !(this.phase === 'play' && x.arena >= 0)) { this.P.delete(x.id); break; } } if (this.P.size >= MAX_PLAYERS) { s.close(4003, '房間滿了。'); return null; } const n = this.nameFor(m.name, null); if (n.error) { s.close(4003, n.error); return null; } p = { id: 'p' + rnd(4), token: rnd(16), name: n.name, form: 'bell', arena: -1, past: {} }; this.P.set(p.id, p); }
    else if (p.ws) { this.send(p.ws, { t: 'bye', why: '你在另一個分頁打開了這個房間。' }); try { p.ws.close(4004, 'moved'); } catch { } }
    p.ws = s; p.form = FORMS.some(f => f.id === m.form) ? m.form : p.form; p.touch = !!m.touch; p.speak = !!m.speak; this.send(s, { t: 'welcome', id: p.id, token: p.token, name: p.name });
    if (this.phase === 'play' && !this.enter(p)) this.lobby(); else if (this.phase !== 'play') this.lobby(); if (this.hold) this.send(s, { t: 'hold', on: true }); return p;
  }
  spectate(s, m) { const x = this.tickets.get(m.token); this.tickets.delete(m.token); if (!x || x < Date.now()) { s.close(4003, '觀戰連結過期了，請從教師後台重新打開。'); return null; } const t = rnd(12); this.tickets.set(t, Date.now() + LIFE); this.watchers.set(s, 0); this.send(s, { t: 'welcome', id: null, token: t }); this.lobby(); if (this.phase === 'play') this.show(s); return 'w'; }
  show(w) { const M = this.A[this.watchers.get(w)] || this.A[0]; if (!M) return; this.send(w, { ...this.startMsg(M), arenas: this.A.length, arena: this.A.indexOf(M) }); this.send(w, this.rosterMsg(M)); if (M.storm) this.send(w, this.stormMsg(M)); }
  stormMsg(M) { const s = M.storm; return { t: 's', ev: [{ t: 'storm', p: s.q.p, s: s.q.s, o: s.q.o, oz: s.q.oz, time: s.t }], s: null }; }
  drop(p, s) { p.ws = null; const M = this.A[p.arena]; if (M && M.phase !== 'end') M.remove(p.id); if (this.phase !== 'play') { this.P.delete(p.id); this.lobby(); } try { s.close(1000); } catch { } }
  lobby() {
    if (!this.m) return; const S = this.m.settings, W = WIN[S.win], info = `${this.m.title}，${MODES[S.mode].name}，${S.minutes} 分鐘，${W.name}${W.def ? ' ' + S.target : ''}`, words = this.m.items.filter(i => i.kind !== 'choice').slice(0, 24).map(i => ({ en: i.en, zh: i.zh })), l = this.live();
    for (const p of l) this.send(p.ws, { t: 'lobby', playing: this.phase === 'play', info, words, list: l.map(x => ({ name: x.name, me: x === p })) }); for (const w of this.watchers.keys()) this.send(w, { t: 'lobby', playing: this.phase === 'play', info, words, list: l.map(x => ({ name: x.name })) });
  }

  // ── 對戰 ──
  words() { return this.m.items.filter(i => i.kind !== 'choice').map(i => i.en); }
  startMsg(M) { return { t: 'start', seed: M.seed, words: this.words(), settings: this.m.settings }; }
  rosterMsg(M) { return { t: 's', ev: [{ t: 'roster', list: M.roster() }], s: null }; }
  begin() {
    const S = this.m.settings, ps = this.live(); for (let i = ps.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [ps[i], ps[j]] = [ps[j], ps[i]]; } const n = Math.ceil(ps.length / S.arenaMax); this.A = []; this.hold = false; this.phase = 'play'; this.m.round++; this.save();
    for (let i = 0; i < n; i++) this.A.push(new Match({ settings: S, items: this.m.items, seed: crypto.getRandomValues(new Uint32Array(1))[0] >>> 1, countdown: 5 })); for (const p of this.P.values()) p.arena = -1; ps.forEach((p, i) => this.seat(p, i % n)); for (const M of this.A) { const k = Math.max(0, S.fill - M.players.length) + (S.mode === 'team' && (Math.max(S.fill, M.players.length)) % 2 ? 1 : 0); if (k) M.addBots(k, S.difficulty); else if (M.players.length < 2) M.addBots(1, S.difficulty); M.flush(); }
    ps.forEach(p => this.welcome(p)); for (const w of this.watchers.keys()) { this.watchers.set(w, 0); this.show(w); } this.last = Date.now(); this.acc = 0; this.stop(); this.timer = setInterval(() => this.loop(), 33);
  }
  seat(p, i) { const M = this.A[i]; p.arena = i; M.add({ id: p.id, name: p.name, form: p.form, touch: p.touch, speak: p.speak, past: p.past }); }
  welcome(p) { const M = this.A[p.arena], q = M.byId.get(p.id); this.send(p.ws, this.startMsg(M)); this.send(p.ws, this.rosterMsg(M)); if (q && q.q) { M.emit('q', { q: this.view(q) }, p.id); } if (M.storm) this.send(p.ws, this.stormMsg(M)); }
  view(p) { const q = p.q; return { id: q.id, type: q.type, p: q.p, s: q.s, say: q.say, img: q.img, o: q.o, oz: q.oz, slots: q.slots, tiles: q.tiles, words: q.words, n: 0, rm: q.rm }; }
  enter(p) {                                  // 對戰中途加入或斷線重連
    if (p.arena >= 0 && this.A[p.arena] && this.A[p.arena].byId.has(p.id)) { const M = this.A[p.arena]; if (M.phase === 'end') return false; const q = M.byId.get(p.id); q.lastSeq = 0; q.seq = 0; M.rejoin(p.id, { touch: p.touch, speak: p.speak }); this.welcome(p); return true; }
    let i = -1, b = 99; this.A.forEach((M, k) => { const n = M.players.filter(x => !x.bot && !x.left).length; if (M.phase !== 'end' && M.limit - M.time > 20 && n < Math.min(16, this.m.settings.arenaMax + 2) && n < b) { b = n; i = k; } }); if (i < 0) return false;
    const M = this.A[i], bots = M.players.filter(x => x.bot && !x.left), q = bots.length > 1 ? bots.sort((x, y) => x.score - y.score)[0] : null, team = q ? q.team : undefined; if (q) M.remove(q.id); p.arena = i; M.add({ id: p.id, name: p.name, form: p.form, touch: p.touch, speak: p.speak, past: p.past, team }); this.welcome(p); return true;
  }
  input(p, l) { const M = this.A[p.arena]; if (!M || !Array.isArray(l) || l.length > 40) return; const out = []; for (const r of l) { if (!Array.isArray(r)) return; const [q, n, ...v] = r; if (!Number.isInteger(q) || !Number.isInteger(n) || n < 1 || n > 40) return; for (let k = 0; k < n && out.length < 60; k++) out.push([q + k, ...v]); } M.input(p.id, out); }
  stop() { clearInterval(this.timer); this.timer = null; }
  loop() {
    const now = Date.now(), dt = Math.min(.25, (now - this.last) / 1000); this.last = now; if (this.hold) return; this.acc += dt; let k = 0;
    while (this.acc >= STEP && k++ < 8) { this.acc -= STEP; for (const M of this.A) if (M.phase !== 'end') { M.step(); if (M.tick % SNAP_EVERY === 0) this.pumpOne(M, true); } } if (k > 8) this.acc = 0; for (const M of this.A) if (M.events.length) this.pumpOne(M, false); if (this.A.every(M => M.phase === 'end')) this.finish();
  }
  pump() { for (const M of this.A) this.pumpOne(M, true); if (this.phase === 'play' && this.A.every(M => M.phase === 'end')) this.finish(); }
  pumpOne(M, snap) {                          // 共同部分只轉一次文字，每個人再加上自己的
    const ev = M.flush(), pub = [], priv = new Map(); for (const e of ev) { if (e.t === 'end') { const r = { ...e.r, players: e.r.players.map(p => ({ ...p, words: [] })) }; for (const p of e.r.players) priv.set(p.id, [...(priv.get(p.id) || []), { t: 'end', r: { ...r, players: r.players.map(x => x.id === p.id ? { ...x, words: p.words } : x) } }]); this.endFor = r; continue; } if (e.to === undefined) pub.push(e); else priv.set(e.to, [...(priv.get(e.to) || []), e]); }
    const base = pub.map(e => JSON.stringify(e)).join(','), ai = this.A.indexOf(M), S = snap ? M.snap(null, null) : null, ps = snap ? JSON.stringify(M.snapPlayers()) : '', head = snap ? JSON.stringify({ ...S, ps: undefined, me: undefined }).slice(0, -1) : '';
    const msg = (extra, me) => `{"t":"s","ev":[${base}${base && extra ? ',' : ''}${extra}],"s":${snap ? `${head},"ps":${ps},"me":${me}}` : 'null'}}`;
    for (const p of this.P.values()) if (p.ws && p.arena === ai) { const x = priv.get(p.id), q = M.byId.get(p.id); if (!snap && !base && !x) continue; this.send(p.ws, msg(x ? x.map(e => JSON.stringify(e)).join(',') : '', q && snap ? JSON.stringify(M.snapMe(q)) : 'null')); }
    if (this.watchers.size && (snap || base || this.endFor)) { let t = ''; for (const [w, i] of this.watchers) if (i === ai) this.send(w, t ||= msg(this.endFor ? JSON.stringify({ t: 'end', r: this.endFor }) : '', 'null')); } this.endFor = null;
  }
  finish() {
    if (this.phase !== 'play') return; this.stop(); this.phase = 'lobby'; const players = [], words = new Map();
    for (const M of this.A) for (const r of M.result.players) if (!r.bot) { const p = this.P.get(r.id); if (p) { p.last = r.st; p.lastScore = r.score; for (const w of r.words) p.past[w.id] = w.lv === 0 ? 2 : w.lv === 2 ? -1 : 0; } players.push({ name: r.name, arena: this.A.indexOf(M), team: r.team, won: r.won, sealed: r.sealed, score: r.score, ok: r.st.ok, no: r.st.no, ms: r.st.ms, best: r.st.best, elims: r.st.elims, deaths: r.st.deaths, hushes: r.st.hushes, redo: r.st.redo, need: r.words.filter(w => w.lv === 0).map(w => w.en).slice(0, 40) }); for (const w of r.words) { const o = words.get(w.id) || { en: w.en, zh: w.zh, r: 0, w: 0, n: 0 }; o.r += w.r; o.w += w.w; if (w.lv === 0) o.n++; words.set(w.id, o); } }
    const S = this.m.settings, data = { round: this.m.round, mode: S.mode, win: S.win, target: S.target, minutes: S.minutes, difficulty: S.difficulty, names: S.names, time: Math.max(...this.A.map(M => M.result.time)), teams: S.mode === 'team' ? this.A.map(M => M.result.teams) : null, players, words: [...words.values()].sort((a, b) => b.w - a.w || b.n - a.n).slice(0, 400) };
    if (players.some(p => p.ok + p.no)) this.ctx.waitUntil(this.env.LIBRARY.get(this.env.LIBRARY.idFromName('main')).saveReport(this.m.tid, this.m.code, this.m.title, data)); for (const p of [...this.P.values()]) if (!p.ws) this.P.delete(p.id); this.lobby();
  }
}
