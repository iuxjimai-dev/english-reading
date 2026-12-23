// 教師後台進入點：決定要用伺服器還是單機試用、登入、分頁
import '../client/ui/fonts.css';
import './teacher.css';
import { esc, $, busy, wire, framed } from './ui.js';
import { RemoteApi, LocalApi } from './api.js';
import { bankView } from './bank.js';
import { roomsView } from './room.js';
import { reportsView } from './report.js';
import { backupView, accountView } from './backup.js';
const app = window.TB = { api: null, user: '', items: [], practice: [], settings: {}, view: '', room: '', lastScopes: [] }, VIEWS = { bank: ['題庫', bankView], rooms: ['開房間', roomsView], reports: ['報表', reportsView], backup: ['備份', backupView], account: ['帳號', accountView] };

async function boot() {
  const r = new RemoteApi(); let st = null; try { st = await r.get('auth/state'); } catch { }
  if (!st) { app.api = new LocalApi(); return enter(); } app.api = r; r.onout = () => { if (app.user) { app.user = ''; login('登入時間到了，請重新登入。'); } }; if (st.user) { app.user = st.user; return enter(); } st.ready ? login() : setup(st.key);
}
function login(msg = '') {
  document.body.innerHTML = `<main><form class="login" data-s="go"><h2>教師後台</h2><p class="sub">破寂者 HUSHBREAKERS</p><label class="f">帳號<input type="text" name="name" autocomplete="username" required autofocus></label><label class="f">密碼<input type="password" name="pass" autocomplete="current-password" required></label><p class="bad" role="alert">${esc(msg)}</p><div class="bar"><button class="b p">登入</button><button type="button" class="b" data-a="key">用開通金鑰設定帳號</button></div><p class="sub" style="margin-top:16px">學生請回 <a href="./">遊戲首頁</a></p></form></main>`;
  wire(document.body, { key: () => setup(true), go: f => busy($('.p', f), async () => { try { const r = await app.api.post('auth/login', Object.fromEntries(new FormData(f))); app.user = r.user; await enter(); } catch (e) { $('.bad', f).textContent = e.message; } }) });
}
function setup(key) {
  document.body.innerHTML = `<main><form class="login" data-s="go"><h2>設定教師帳號</h2>${key ? '' : '<p class="bad">伺服器還沒有設定開通金鑰。請先在 Cloudflare 後台幫這個 Worker 加一個名稱為 SETUP_KEY 的 Secret（至少 12 個字），再重新整理。</p>'}<label class="f">開通金鑰<input type="password" name="key" autocomplete="off" required><span class="sub">部署時你自己設定的 SETUP_KEY，只有你知道。</span></label><label class="f">帳號<input type="text" name="name" autocomplete="username" required minlength="2" maxlength="24"></label><label class="f">密碼（至少 10 個字）<input type="password" name="pass" autocomplete="new-password" required minlength="10"></label><p class="bad" role="alert"></p><div class="bar"><button class="b p">建立帳號</button><button type="button" class="b" data-a="back">已經有帳號</button></div></form></main>`;
  wire(document.body, { back: () => login(), go: f => busy($('.p', f), async () => { try { const r = await app.api.post('auth/setup', Object.fromEntries(new FormData(f))); app.user = r.user; await enter(); } catch (e) { $('.bad', f).textContent = e.message; } }) });
}
async function enter() {
  const b = await app.api.get('t/bank'); Object.assign(app, { items: b.items, practice: b.practice, settings: b.settings }); const R = app.api.remote;
  document.body.innerHTML = `<header><h1>破寂者<span>教師後台</span></h1><nav aria-label="功能">${Object.entries(VIEWS).filter(([k]) => R || k !== 'account').map(([k, v]) => `<button data-a="${k}">${v[0]}</button>`).join('')}</nav><a href="./index.html"${framed() ? '' : ' target="_blank" rel="noopener"'}>打開遊戲</a></header>${R ? '' : '<p class="trial"><b>單機試用。</b>這個網址沒有連上伺服器，所以沒有登入，題庫只存在這個瀏覽器，也不能開多人房間。</p>'}<main id="view"></main>`;
  app.go = k => { app.view = k; document.querySelectorAll('header nav button').forEach(x => x.toggleAttribute('aria-current', false)); const c = $(`header [data-a=${k}]`); c && c.setAttribute('aria-current', 'page'); const v = $('#view'), n = v.cloneNode(false); v.replaceWith(n); try { sessionStorage.setItem('hb.t.view', k); } catch { } VIEWS[k][1](n, app); };
  wire($('header'), Object.fromEntries(Object.keys(VIEWS).map(k => [k, () => { app.room = ''; app.go(k); }]))); document.body.onclick = document.body.onsubmit = null; let v = 'bank'; try { v = sessionStorage.getItem('hb.t.view') || v; } catch { } app.go(VIEWS[v] && (R || v !== 'account') ? v : 'bank');
}
boot().catch(e => { document.body.innerHTML = `<main><div class="empty"><h2>後台打不開</h2><p>${esc(e.message)}</p><p>請重新整理試試看。</p></div></main>`; });
