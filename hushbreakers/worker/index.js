// 入口：靜態檔案由 Cloudflare 直接送出；/api/* 進到這裡。
// 所有教師操作都先由 Library（後端）驗證登入與擁有權，學生端拿到網址也做不了任何事。
import { Library } from './store.js';
import { Room } from './room.js';
export { Library, Room };
const json = (o, status = 200, h = {}) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...h } });
const fail = (status, error) => json({ error }, status);
const CODE = /^[A-HJ-NP-Z2-9]{5}$/;
const cookie = (req, k) => { for (const p of (req.headers.get('cookie') || '').split(/;\s*/)) if (p.startsWith(k + '=')) return p.slice(k.length + 1); return ''; };
export default {
  async fetch(req, env) {
    const url = new URL(req.url); if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { return await api(req, env, url); } catch (e) { console.error(e && e.stack || e); return fail(500, '伺服器出了一點問題，請再試一次。'); }
  },
};
async function api(req, env, url) {
  const p = url.pathname.slice(5).replace(/\/+$/, ''), m = req.method, lib = env.LIBRARY.get(env.LIBRARY.idFromName('main')), room = c => env.ROOMS.get(env.ROOMS.idFromName(c)), ip = req.headers.get('cf-connecting-ip') || 'local';
  if (p === 'ping' && m === 'GET') return json({ ok: 1, practice: await lib.practice() });

  // ── 學生：查房間、連線 ──
  const r = /^rooms\/([^/]+)(\/ws)?$/.exec(p);
  if (r) {
    const code = decodeURIComponent(r[1]).toUpperCase(); if (!CODE.test(code)) return fail(404, '找不到這個房間，請檢查代碼。');
    if (r[2]) { if (req.headers.get('upgrade') !== 'websocket') return fail(426, '需要 WebSocket 連線。'); const o = req.headers.get('origin'); if (o && new URL(o).host !== url.host) return fail(403, '來源不允許。'); return room(code).fetch(req); }
    if (m !== 'GET') return fail(405, '不支援的操作。'); if (!await lib.allow('look|' + ip, 90, 60)) return fail(429, '試太多次了，請等一分鐘。'); const i = await room(code).info(); return i ? json(i) : fail(404, '找不到這個房間，可能已經結束了。');
  }

  // ── 以下會改資料：一定要來自同一個網站，擋跨站偽造 ──
  let body = {}; if (m !== 'GET') { const o = req.headers.get('origin'); if (!o || new URL(o).host !== url.host) return fail(403, '來源不允許。'); if (!/^application\/json/.test(req.headers.get('content-type') || '')) return fail(415, '格式不正確。'); if (Number(req.headers.get('content-length') || 0) > 4e6) return fail(413, '資料太大了。'); const t = await req.text(); if (t.length > 4e6) return fail(413, '資料太大了。'); try { body = JSON.parse(t || '{}'); } catch { return fail(400, '格式不正確。'); } if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, '格式不正確。'); }
  const secure = url.protocol === 'https:' ? '; Secure' : '', set = (v, age) => ({ 'set-cookie': `hb_s=${v}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${age}${secure}` }), tok = cookie(req, 'hb_s');
  if (p === 'auth/state' && m === 'GET') { const u = await lib.who(tok); return json({ ready: await lib.hasTeacher(), key: !!env.SETUP_KEY, user: u && u.name }); }
  if (p === 'auth/setup' && m === 'POST') { if (!env.SETUP_KEY || env.SETUP_KEY.length < 12) return fail(503, '伺服器還沒設定開通金鑰（SETUP_KEY，至少 12 個字）。'); const x = await lib.setup(String(body.key || ''), String(body.name || ''), String(body.pass || ''), ip); return x.error ? fail(x.status, x.error) : json({ user: x.name }, 200, set(x.token, x.age)); }
  if (p === 'auth/login' && m === 'POST') { const x = await lib.login(String(body.name || ''), String(body.pass || ''), ip); return x.error ? fail(x.status, x.error) : json({ user: x.name }, 200, set(x.token, x.age)); }
  if (p === 'auth/logout' && m === 'POST') { await lib.logout(tok); return json({ ok: 1 }, 200, set('', 0)); }

  if (p.startsWith('t/')) {
    const u = await lib.who(tok); if (!u) return fail(401, '請先登入。'); const q = p.slice(2);
    const c = /^rooms\/([A-Z0-9]{5})(?:\/(\w+))?$/.exec(q);
    if (q === 'rooms' && m === 'POST') { const x = await lib.newRoom(u.id, body); if (x.error) return fail(400, x.error); await room(x.code).init(x); return json({ code: x.code }); }
    if (q === 'rooms' && m === 'GET') { const l = await lib.rooms(u.id); return json({ rooms: await Promise.all(l.map(async x => ({ ...x, live: await room(x.code).brief() }))) }); }
    if (c) {
      if (!CODE.test(c[1]) || !await lib.owns(u.id, c[1])) return fail(404, '找不到這個房間。'); const R = room(c[1]);
      if (!c[2] && m === 'GET') return json(await R.watch());
      if (c[2] === 'config' && m === 'POST') { const x = await lib.roomSetup(u.id, body); if (x.error) return fail(400, x.error); return json(await R.config(x)); }
      if (c[2] === 'close' && m === 'POST') { await R.close('老師關閉了房間。'); await lib.closeRoom(u.id, c[1]); return json({ ok: 1 }); }
      if (c[2] === 'act' && m === 'POST') { const x = await R.act(String(body.a || ''), String(body.id || '')); return x.error ? fail(400, x.error) : json(x); }
      return fail(404, '沒有這個功能。');
    }
    const x = await lib.teacher(u.id, m, q, body); return x.error ? fail(x.status || 400, x.error) : json(x);
  }
  return fail(404, '沒有這個功能。');
}
