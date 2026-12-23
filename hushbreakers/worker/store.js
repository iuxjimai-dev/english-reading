// 教師資料庫（Durable Object＋SQLite）：帳號、登入、題庫、設定、還原點、房間清單、賽後報表。
import { DurableObject } from 'cloudflare:workers';
import { cleanItem, itemKey, scopeKey } from '../src/shared/bank.js';
import { cleanSettings } from '../src/shared/config.js';
import { checkPool } from '../src/shared/quiz.js';
const enc = new TextEncoder(), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), sha = async s => hex(await crypto.subtle.digest('SHA-256', enc.encode(s))), rnd = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const ITER = 100000, AGE = 12 * 3600, MAX_ITEMS = 6000, SNAPS = 12, ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const same = (a, b) => { a = enc.encode(a); b = enc.encode(b); let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a[i] ^ (b[i % (b.length || 1)] || 0); return d === 0; };
async function derive(pass, salt) { const k = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: ITER }, k, 256)); }
const pack = async s => new Uint8Array(await new Response(new Blob([s]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()), unpack = async b => await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
export class Library extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.q = (s, ...a) => ctx.storage.sql.exec(s, ...a); this.lim = new Map(); ctx.blockConcurrencyWhile(async () => {
      this.q(`CREATE TABLE IF NOT EXISTS teachers(id TEXT PRIMARY KEY, name TEXT UNIQUE, salt TEXT, hash TEXT, at INTEGER);
CREATE TABLE IF NOT EXISTS sessions(h TEXT PRIMARY KEY, tid TEXT, exp INTEGER);
CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY, tid TEXT, k TEXT, data TEXT, at INTEGER); CREATE INDEX IF NOT EXISTS i1 ON items(tid);
CREATE TABLE IF NOT EXISTS conf(tid TEXT, k TEXT, v TEXT, PRIMARY KEY(tid, k));
CREATE TABLE IF NOT EXISTS snaps(id TEXT PRIMARY KEY, tid TEXT, at INTEGER, why TEXT, n INTEGER, data BLOB);
CREATE TABLE IF NOT EXISTS rooms(code TEXT PRIMARY KEY, tid TEXT, title TEXT, at INTEGER, open INTEGER);
CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY, tid TEXT, code TEXT, title TEXT, at INTEGER, brief TEXT, data TEXT);
CREATE TABLE IF NOT EXISTS fails(k TEXT PRIMARY KEY, n INTEGER, til INTEGER);`);
    });
  }
  // 簡單限流（每個來源在 sec 秒內最多 n 次）
  allow(k, n, sec) { const now = Date.now(), a = (this.lim.get(k) || []).filter(t => now - t < sec * 1000); if (a.length >= n) return false; a.push(now); this.lim.set(k, a); if (this.lim.size > 5000) this.lim.clear(); return true; }

  // ── 帳號 ──
  hasTeacher() { return this.q('SELECT 1 FROM teachers LIMIT 1').toArray().length > 0; }
  blocked(k) { const r = this.q('SELECT n, til FROM fails WHERE k = ?', k).toArray()[0]; return r && r.til > Date.now() ? Math.ceil((r.til - Date.now()) / 1000) : 0; }
  failed(k) { const r = this.q('SELECT n FROM fails WHERE k = ?', k).toArray()[0], n = (r ? r.n : 0) + 1, wait = n < 5 ? 0 : Math.min(900, 30 * 2 ** (n - 5)); this.q('INSERT OR REPLACE INTO fails VALUES(?, ?, ?)', k, n, Date.now() + wait * 1000); }
  clear(k) { this.q('DELETE FROM fails WHERE k = ?', k); }
  async session(id, name) { const token = rnd(32), now = Math.floor(Date.now() / 1000); this.q('DELETE FROM sessions WHERE exp < ?', now); this.q('INSERT INTO sessions VALUES(?, ?, ?)', await sha(token), id, now + AGE); return { name, token, age: AGE }; }
  async setup(key, name, pass, ip) {
    const k = 'setup|' + ip, b = this.blocked(k); if (b) return { status: 429, error: `試太多次了，請等 ${b} 秒。` }; if (!same(await sha(key), await sha(this.env.SETUP_KEY))) { this.failed(k); return { status: 403, error: '開通金鑰不正確。' }; }
    name = name.trim(); if (!/^[\w.\-\u4e00-\u9fff]{2,24}$/.test(name)) return { status: 400, error: '帳號請用 2 到 24 個中英文字、數字或 . _ -。' }; if (pass.length < 10 || pass.length > 200) return { status: 400, error: '密碼至少要 10 個字。' }; if (pass === key) return { status: 400, error: '密碼不要和開通金鑰一樣。' };
    const salt = rnd(16), hash = await derive(pass, salt), old = this.q('SELECT id FROM teachers WHERE name = ?', name).toArray()[0], id = old ? old.id : 't' + rnd(6); if (old) { this.q('UPDATE teachers SET salt = ?, hash = ? WHERE id = ?', salt, hash, id); this.q('DELETE FROM sessions WHERE tid = ?', id); } else this.q('INSERT INTO teachers VALUES(?, ?, ?, ?, ?)', id, name, salt, hash, Date.now());
    this.clear(k); this.clear('name|' + name); return this.session(id, name);
  }
  async login(name, pass, ip) {
    name = name.trim().slice(0, 40); const ks = ['ip|' + ip, 'name|' + name], b = Math.max(...ks.map(k => this.blocked(k))); if (b) return { status: 429, error: `試太多次了，請等 ${b} 秒。` };
    const t = this.q('SELECT * FROM teachers WHERE name = ?', name).toArray()[0], h = await derive(pass.slice(0, 200), t ? t.salt : 'none'); if (!t || !same(h, t.hash)) { ks.forEach(k => this.failed(k)); return { status: 401, error: '帳號或密碼不正確。' }; }
    ks.forEach(k => this.clear(k)); return this.session(t.id, t.name);
  }
  async who(token) { if (!/^[0-9a-f]{64}$/.test(token)) return null; const r = this.q('SELECT t.id, t.name FROM sessions s JOIN teachers t ON t.id = s.tid WHERE s.h = ? AND s.exp > ?', await sha(token), Math.floor(Date.now() / 1000)).toArray()[0]; return r ? { id: r.id, name: r.name } : null; }
  async logout(token) { if (token) this.q('DELETE FROM sessions WHERE h = ?', await sha(token)); }

  // ── 題庫 ──
  items(tid) { return this.q('SELECT data FROM items WHERE tid = ? ORDER BY at, rowid', tid).toArray().map(r => JSON.parse(r.data)); }
  conf(tid, k, d) { const r = this.q('SELECT v FROM conf WHERE tid = ? AND k = ?', tid, k).toArray()[0]; return r ? JSON.parse(r.v) : d; }
  setConf(tid, k, v) { this.q('INSERT OR REPLACE INTO conf VALUES(?, ?, ?)', tid, k, JSON.stringify(v)); this.pub = null; }
  async snap(tid, why) { const it = this.items(tid); if (!it.length) return; const z = await pack(JSON.stringify(it)); if (z.length > 1.9e6) return; this.q('INSERT INTO snaps VALUES(?, ?, ?, ?, ?, ?)', 's' + rnd(5), tid, Date.now(), why, it.length, z); this.q('DELETE FROM snaps WHERE tid = ? AND id NOT IN (SELECT id FROM snaps WHERE tid = ? ORDER BY at DESC LIMIT ?)', tid, tid, SNAPS); }
  put(tid, list, mode) {                    // 加入或更新；同課同字視為同一筆
    const now = Date.now(), have = new Map(), ids = new Set(); for (const r of this.q('SELECT id, k FROM items WHERE tid = ?', tid).toArray()) { have.set(r.k, r.id); ids.add(r.id); } let add = 0, upd = 0; const bad = [];
    this.ctx.storage.transactionSync(() => { list.forEach((o, i) => { const { item, error } = cleanItem(o && typeof o === 'object' ? o : {}); if (error) { bad.push({ i, error }); return; } const k = itemKey(item); let id = item.id && ids.has(item.id) ? item.id : have.get(k); if (!id) { if (ids.size >= MAX_ITEMS) { bad.push({ i, error: '題庫滿了' }); return; } id = 'w' + rnd(5); add++; } else { if (mode === 'skip') return; upd++; } item.id = id; ids.add(id); have.set(k, id); this.q('INSERT INTO items VALUES(?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET k = excluded.k, data = excluded.data', id, tid, k, JSON.stringify(item), now); }); }); this.pub = null; return { add, upd, bad };
  }
  async teacher(tid, m, q, b) {
    const list = v => Array.isArray(v) ? v : [];
    if (q === 'bank' && m === 'GET') return { items: this.items(tid), practice: this.conf(tid, 'practice', []), settings: cleanSettings(this.conf(tid, 'settings', {})) };
    if (q === 'items' && m === 'POST') { const l = list(b.items); if (!l.length) return { error: '沒有可以存的資料。' }; if (l.length > MAX_ITEMS) return { error: '一次最多 6000 筆。' }; if (l.length > 1) await this.snap(tid, '匯入前'); const r = this.put(tid, l, b.mode); return { ...r, items: this.items(tid) }; }
    if (q === 'items/delete' && m === 'POST') { const ids = list(b.ids).filter(x => typeof x === 'string').slice(0, MAX_ITEMS); if (ids.length > 1) await this.snap(tid, '刪除前'); let n = 0; this.ctx.storage.transactionSync(() => { for (const i of ids) n += this.q('DELETE FROM items WHERE id = ? AND tid = ?', i, tid).rowsWritten ? 1 : 0; }); this.pub = null; return { n, items: this.items(tid) }; }
    if (q === 'practice' && m === 'POST') { this.setConf(tid, 'practice', list(b.scopes).filter(x => typeof x === 'string').map(x => x.slice(0, 120)).slice(0, 200)); return { ok: 1 }; }
    if (q === 'settings' && m === 'POST') { this.setConf(tid, 'settings', cleanSettings(b)); return { ok: 1 }; }
    if (q === 'snaps' && m === 'GET') return { snaps: this.q('SELECT id, at, why, n FROM snaps WHERE tid = ? ORDER BY at DESC', tid).toArray() };
    if (q === 'restore' && m === 'POST') { let l = b.items; if (b.snap) { const r = this.q('SELECT data FROM snaps WHERE id = ? AND tid = ?', String(b.snap), tid).toArray()[0]; if (!r) return { error: '找不到這個還原點。' }; l = JSON.parse(await unpack(r.data)); } l = list(l); const good = l.filter(o => o && typeof o === 'object' && !cleanItem(o).error); if (!good.length) return { error: '備份檔裡沒有可以用的題目。' }; await this.snap(tid, '還原前'); if (b.replace) this.q('DELETE FROM items WHERE tid = ?', tid); const r = this.put(tid, good.slice(0, MAX_ITEMS)); return { ...r, items: this.items(tid) }; }
    if (q === 'reports' && m === 'GET') return { reports: this.q('SELECT id, code, title, at, brief FROM reports WHERE tid = ? ORDER BY at DESC LIMIT 60', tid).toArray().map(r => ({ ...r, brief: JSON.parse(r.brief) })) };
    const r = /^reports\/(\w+)(\/delete)?$/.exec(q); if (r) { if (r[2] && m === 'POST') { this.q('DELETE FROM reports WHERE id = ? AND tid = ?', r[1], tid); return { ok: 1 }; } const x = this.q('SELECT * FROM reports WHERE id = ? AND tid = ?', r[1], tid).toArray()[0]; return x ? { id: x.id, code: x.code, title: x.title, at: x.at, data: JSON.parse(x.data) } : { status: 404, error: '找不到這份報表。' }; }
    if (q === 'password' && m === 'POST') { const t = this.q('SELECT * FROM teachers WHERE id = ?', tid).toArray()[0]; if (this.blocked('pw|' + tid)) return { status: 429, error: '試太多次了，請等一下。' }; if (!same(await derive(String(b.old || '').slice(0, 200), t.salt), t.hash)) { this.failed('pw|' + tid); return { status: 403, error: '目前的密碼不正確。' }; } const n = String(b.pass || ''); if (n.length < 10 || n.length > 200) return { error: '密碼至少要 10 個字。' }; const s = rnd(16); this.q('UPDATE teachers SET salt = ?, hash = ? WHERE id = ?', s, await derive(n, s), tid); return { ok: 1 }; }
    return { status: 404, error: '沒有這個功能。' };
  }
  // 公開給單人練習的題目（老師在後台勾選的範圍）
  practice() { if (this.pub) return this.pub; const out = []; for (const t of this.q('SELECT id FROM teachers').toArray()) { const on = new Set(this.conf(t.id, 'practice', [])); if (on.size) for (const i of this.items(t.id)) if (!i.off && on.has(scopeKey(i))) out.push(i); } return this.pub = out.slice(0, 3000); }

  // ── 房間 ──
  roomSetup(tid, b) { const all = this.items(tid).filter(i => !i.off), on = new Set((Array.isArray(b.scopes) ? b.scopes : []).filter(x => typeof x === 'string')), items = on.size ? all.filter(i => on.has(scopeKey(i))) : all, settings = cleanSettings(b.settings || {}), e = checkPool(items, settings.types); if (e) return { error: e + '。' }; this.setConf(tid, 'settings', settings); return { settings, items: items.slice(0, 2000), title: String(b.title || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40) || '英語對戰' }; }
  newRoom(tid, b) { const s = this.roomSetup(tid, b); if (s.error) return s; if (this.rooms(tid).length >= 6) return { error: '同時最多開 6 個房間，請先關閉不用的房間。' }; let code; do { code = Array.from(crypto.getRandomValues(new Uint8Array(5)), x => ABC[x % ABC.length]).join(''); } while (this.q('SELECT 1 FROM rooms WHERE code = ?', code).toArray().length); this.q('INSERT INTO rooms VALUES(?, ?, ?, ?, 1)', code, tid, s.title, Date.now()); return { ...s, code, tid }; }
  rooms(tid) { this.q('UPDATE rooms SET open = 0 WHERE open = 1 AND at < ?', Date.now() - 6 * 3600e3); return this.q('SELECT code, title, at FROM rooms WHERE tid = ? AND open = 1 ORDER BY at DESC', tid).toArray(); }
  owns(tid, code) { return this.q('SELECT 1 FROM rooms WHERE code = ? AND tid = ? AND open = 1', code, tid).toArray().length > 0; }
  closeRoom(tid, code) { this.q('UPDATE rooms SET open = 0 WHERE code = ? AND tid = ?', code, tid); }
  saveReport(tid, code, title, data) { const h = data.players, ok = h.reduce((a, p) => a + p.ok, 0), no = h.reduce((a, p) => a + p.no, 0); this.q('INSERT INTO reports VALUES(?, ?, ?, ?, ?, ?, ?)', 'r' + rnd(5), tid, code, title, Date.now(), JSON.stringify({ n: h.length, ok, no }), JSON.stringify(data)); this.q('DELETE FROM reports WHERE tid = ? AND id NOT IN (SELECT id FROM reports WHERE tid = ? ORDER BY at DESC LIMIT 60)', tid, tid); }
}
