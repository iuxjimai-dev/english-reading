// 測試共用：檢查、連線、登入
import { DEMO_ITEMS } from '../src/data/demo-bank.js'; import { picOf } from '../src/shared/pics.js';
export const BASE = process.env.BASE || 'http://localhost:8787', KEY = process.env.SETUP_KEY || 'test-setup-key-123';
let ok = 0; const bad = []; export const check = (name, cond, info = '') => { if (cond) { ok++; if (process.env.V) console.log('  ✓', name); } else { bad.push(name); console.log('  ✗', name, typeof info === 'string' ? info : JSON.stringify(info)?.slice(0, 400)); } };
export const done = () => { console.log(`${bad.length ? '失敗' : '通過'} ${ok}/${ok + bad.length}`); process.exit(bad.length ? 1 : 0); };
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function until(f, ms = 8000, step = 40) { const t = Date.now(); for (;;) { const v = await f(); if (v) return v; if (Date.now() - t > ms) return null; await sleep(step); } }
export class Client {                       // 像瀏覽器一樣帶 Origin 與 cookie
  constructor(o = {}) { this.cookie = ''; this.origin = o.origin === undefined ? new URL(BASE).origin : o.origin; }
  async req(m, p, b, h = {}) { const r = await fetch(BASE + '/api/' + p, { method: m, headers: { ...(m === 'GET' ? {} : { 'content-type': 'application/json', ...(this.origin ? { origin: this.origin } : {}) }), ...(this.cookie ? { cookie: this.cookie } : {}), ...h }, body: m === 'GET' ? undefined : JSON.stringify(b ?? {}) }); const c = r.headers.get('set-cookie'); if (c) { this.set = c; this.cookie = c.split(';')[0]; } let j = null; try { j = await r.json(); } catch { } return { s: r.status, j }; }
  get(p) { return this.req('GET', p); } post(p, b, h) { return this.req('POST', p, b, h); }
}
export const uid = () => Math.random().toString(36).slice(2, 8);
export async function teacher(name = 'T' + uid(), items = DEMO_ITEMS) { const c = new Client(); const r = await c.post('auth/setup', { key: KEY, name, pass: 'correct horse ' + name }); if (r.s !== 200) throw new Error('開通失敗 ' + JSON.stringify(r)); if (items) await c.post('t/items', { items: items.map(({ id, ...x }) => x) }); return Object.assign(c, { name, pass: 'correct horse ' + name }); }
export class Player {                       // 一條真正獨立的 WebSocket 連線
  constructor(code, name = '', o = {}) { this.code = code; this.ev = []; this.name = name; this.o = o; this.seq = 0; this.auto = null; this.snaps = 0; this.acks = 0; this.bytes = 0; }
  open() { return new Promise((res, rej) => { const w = this.ws = new WebSocket(BASE.replace('http', 'ws') + `/api/rooms/${this.code}/ws`); w.onopen = () => this.send({ t: 'hello', name: this.name, form: 'fork', touch: 0, speak: 1, token: this.token || '', ...this.o }); w.onerror = () => { }; w.onclose = e => { this.closed = e.code; this.why = e.reason; clearInterval(this.auto); rej(new Error('closed ' + e.code + ' ' + e.reason)); }; w.onmessage = e => { this.bytes += e.data.length; const m = JSON.parse(e.data); if (m.t === 'welcome') { this.id = m.id; this.token = m.token; this.name = m.name; res(this); } if (m.t === 'start') { this.start = m; this.r = null; this.s = null; this.n = -1; } if (m.t === 'lobby') { this.lobby = m; if (this.o.spec) res(this); } if (m.t === 'hold') this.hold = m.on; if (m.t === 'bye') this.bye = m.why; if (m.t === 's') { for (const e of m.ev) { this.ev.push(e); if (e.t === 'roster') { this.roster = e.list; const me = e.list.find(p => p.id === this.id); if (me) this.n = me.n; } if (e.t === 'q') this.q = e.q; if (e.t === 'end') this.r = e.r; } if (m.s) { this.s = m.s; this.snaps++; } } }; setTimeout(() => rej(new Error('timeout')), 9000); }); }
  send(o) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  input(mx, mz, yaw = 0, btn = 0, n = 3, pitch = 0) { this.send({ t: 'i', l: [[this.seq + 1, n, mx, mz, yaw, pitch, btn]] }); this.seq += n; }
  pos(n = this.n) { const p = this.s && this.s.ps.find(p => p[0] === n); return p && [p[1], p[2], p[3]]; }
  // 依題庫查出正解（測試知道題庫；真正的學生端收不到答案）
  solve(items) { const q = this.q; if (!q || !q.o) return -1; for (let i = 0; i < q.o.length; i++) { const o = q.o[i]; for (const it of items) { if (it.kind === 'choice') { if (it.q === q.p && it.en === o) return i; continue; } if (q.type === 'en2zh' || q.type === 'listen') { if (it.en === q.say && it.zh === o) return i; } else if (q.type === 'zh2en') { if (it.zh === q.p && it.en === o) return i; } else if (q.type === 'listenEn') { if (it.en === q.say && it.en === o) return i; } else if (q.type === 'pic') { if (it.en === o && (it.img || picOf(it.en)) === q.img) return i; } else if (q.type === 'cloze') { if (it.ex && it.en.toLowerCase() === o.toLowerCase() && it.ex === q.p.replace('____', o)) return i; } } } return -1; }
  close() { clearInterval(this.auto); this.closing = true; try { this.ws.close(); } catch { } }
}
export { DEMO_ITEMS };
