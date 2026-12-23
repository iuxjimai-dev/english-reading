// 開房間：規則設定、代碼與 QR、即時監看、開始／暫停／結束、請出、大螢幕觀戰
import qrcode from 'qrcode-generator';
import { esc, $, $$, toast, busy, wire, dialog, ask, copy, when, pct } from './ui.js';
import { tree, scopeName } from './bank.js';
import { MODES, WIN, DIFFICULTY, COMBAT_TYPES, SAFE_TYPES, TEAMS, cleanSettings } from '../shared/config.js';
import { checkPool } from '../shared/quiz.js';
import { scopeKey } from '../shared/bank.js';
const NAMES = { auto: ['系統代號', '自動給英文代號，不用輸入任何個人資料'], seat: ['座號', '學生輸入座號，報表看得出是誰'], free: ['自由輸入', '學生自己取名，可能出現不適當的名字'] };
const chips = (a, set, cur, multi) => `<div class="chips" role="group">${Object.entries(set).map(([k, v]) => `<button type="button" data-a="${a}" data-v="${esc(k)}" aria-pressed="${multi ? cur.includes(k) : cur === k}">${esc(v.name || v[0])}${v.note || v[1] ? `<small>${esc(v.note || v[1])}</small>` : ''}</button>`).join('')}</div>`;

// 規則設定（建立房間、換教材共用）
export function rulesForm(root, app, init, foot) {
  const s = { title: init.title || '', scopes: new Set(init.scopes || []), ...cleanSettings(init.settings || app.settings) };
  const pool = () => app.items.filter(i => !i.off && (!s.scopes.size || s.scopes.has(scopeKey(i))));
  const num = (k, name, lo, hi, step, note) => `<label class="f">${name}<input type="number" data-c="num" data-k="${k}" min="${lo}" max="${hi}" step="${step}" value="${s[k]}"><span class="sub">${note || ''}</span></label>`;
  function draw() {
    const T = tree(app.items.filter(i => !i.off)), W = WIN[s.win], n = pool().length, warn = checkPool(pool(), s.types), y = root.closest('dialog')?.scrollTop;
    root.innerHTML = `<label class="f">房間名稱<input type="text" data-i="title" maxlength="40" value="${esc(s.title)}" placeholder="例：805 第 6 課複習"></label>
<h3>教材範圍</h3><p class="sub">${s.scopes.size ? `已選 ${s.scopes.size} 個範圍，共 ${n} 題。` : `沒有選就是全部，共 ${n} 題。`}</p><div class="scopes">${T.map(g => `<div class="bar" style="margin-top:8px"><b style="min-width:4.5em">${esc(g.name)}</b><div class="chips">${g.kids.map(k => `<button type="button" data-a="scope" data-v="${esc(k.key)}" aria-pressed="${s.scopes.has(k.key)}">${esc(k.name)}（${k.n}）</button>`).join('')}</div></div>`).join('')}</div>
<h3>玩法</h3>${chips('mode', MODES, s.mode)}<h3>獲勝條件</h3>${chips('win', WIN, s.win)}<div class="g4" style="margin-top:12px">${W.def ? num('target', '目標' + (s.win === 'score' ? '分數' : s.win === 'elims' ? '次數' : '題數'), W.min, W.max, W.step) : ''}${num('minutes', '一場幾分鐘', 1, 10, 1)}${num('wrongBoost', '錯題加強', 1, 5, 1, '數字越大，答錯的字越常再出現')}${num('arenaMax', '每個場地幾人', 4, 16, 1, '超過會自動分場')}</div>
<h3>戰鬥中的題型</h3>${chips('type', COMBAT_TYPES, s.types, true)}<h3>倒下重組時的題型</h3>${chips('safe', SAFE_TYPES, s.safe, true)}
<h3>電腦對手</h3><div class="g2" style="grid-template-columns:200px minmax(0,1fr)">${num('fill', '補到幾人', 0, 12, 1, '0 表示不補電腦')}<div>${chips('diff', DIFFICULTY, s.difficulty)}</div></div><h3>學生名稱</h3>${chips('names', NAMES, s.names)}
<p class="bad" id="warn">${esc(warn)}</p><div class="bar">${foot}</div>`; const p = $('.b.p', root); if (p) p.disabled = !!warn; if (y) root.closest('dialog').scrollTop = y;
  }
  const one = k => b => { s[k] = b.dataset.v; if (k === 'win') s.target = WIN[s.win].def || 0; draw(); }, many = k => b => { const v = b.dataset.v; s[k] = s[k].includes(v) ? s[k].filter(x => x !== v) : [...s[k], v]; if (!s[k].length) { s[k] = [v]; toast('至少要留一種題型'); } draw(); };
  draw(); return { get: () => ({ title: s.title, scopes: [...s.scopes], settings: cleanSettings(s) }), acts: { title: b => { s.title = b.value; }, scope: b => { const v = b.dataset.v; s.scopes.has(v) ? s.scopes.delete(v) : s.scopes.add(v); draw(); }, mode: one('mode'), win: one('win'), diff: one('difficulty'), names: one('names'), type: many('types'), safe: many('safe'), num: b => { s[b.dataset.k] = Number(b.value); Object.assign(s, cleanSettings(s)); draw(); } } };
}

export function roomsView(root, app) {
  if (!app.api.remote) { root.innerHTML = `<div class="empty"><h2>單機試用不能開房間</h2><p class="sub">多人對戰需要伺服器。把專案部署到 Cloudflare（免費方案就可以）之後，這裡就能開房間、看學生即時狀態。部署步驟在 README。</p><p class="sub">你在這裡建的題庫，可以在同一個瀏覽器的「單人出擊」裡直接玩。</p></div>`; return; }
  if (app.room) return live(root, app, app.room);
  root.innerHTML = '<p class="sub">讀取中…</p>'; busy(null, async () => {
    const { rooms } = await app.api.get('t/rooms'); if (app.view !== 'rooms' || app.room) return; if (!app.items.length) { root.innerHTML = '<div class="empty"><h2>先準備單字，才能開房間</h2><div class="bar"><button class="b p" data-a="bank">到題庫匯入單字</button></div></div>'; wire(root, { bank: () => app.go('bank') }); return; }
    root.innerHTML = `${rooms.length ? `<h2>開著的房間</h2><div class="cards" style="margin-bottom:28px">${rooms.map(r => `<button data-a="open" data-v="${r.code}"><b>${esc(r.title)}</b>${r.code}　${r.live.phase === 'play' ? '對戰中' : r.live.phase === 'closed' ? '已關閉' : '等候中'}，${r.live.n} 人</button>`).join('')}</div>` : ''}<h2>開新房間</h2><div id="form"></div>`;
    const f = rulesForm($('#form', root), app, { settings: app.settings, scopes: app.lastScopes }, '<button class="b p" data-a="make">建立房間</button>');
    wire(root, { ...f.acts, open: b => { app.room = b.dataset.v; live(root, app, app.room); }, make: b => busy(b, async () => { const v = f.get(), r = await app.api.post('t/rooms', v); app.settings = v.settings; app.lastScopes = v.scopes; app.room = r.code; live(root, app, r.code); }) });
  });
}

function live(root, app, code) {
  const url = new URL('./', location.href); url.search = '?room=' + code; url.hash = ''; const q = qrcode(0, 'M'); q.addData(url.href); q.make(); let last = null, stop = false;
  root.innerHTML = `<div class="room"><aside><div class="code"><p>房間代碼</p><b>${code}</b><img src="${q.createDataURL(6, 12)}" alt="加入房間的 QR Code"><p>${esc(url.host + url.pathname)}</p></div><div class="bar" style="margin-top:12px"><button class="b" data-a="link">複製連結</button><button class="b" data-a="big">放大代碼</button><button class="b" data-a="watch">大螢幕觀戰</button></div></aside><section><button class="b s" data-a="back">回房間列表</button><div id="live"><p class="sub" style="margin-top:12px">讀取中…</p></div></section></div>`;
  const act = (a, o = {}) => app.api.post(`t/rooms/${code}/act`, { a, ...o }), leave = () => { stop = true; app.room = ''; roomsView(root, app); };
  wire(root, {
    back: leave, link: async () => { if (!await copy(url.href)) dialog(`<h2>加入連結</h2><input type="text" readonly value="${esc(url.href)}"><div class="bar" style="margin-top:14px"><button class="b" data-a="close">關閉</button></div>`, {}, 'sm'); },
    big: () => dialog(`<div class="code"><p style="font-size:22px">${esc(url.host + url.pathname)}</p><b style="font-size:min(20vw,190px)">${code}</b><img style="width:min(46vh,420px);height:auto" src="${q.createDataURL(10, 20)}" alt="QR Code"></div><div class="bar" style="margin-top:14px;justify-content:flex-end"><button class="b" data-a="close">關閉</button></div>`),
    watch: b => busy(b, async () => { const w = window.open('', '_blank'); const { ticket } = await act('watch'); const u = new URL('./', location.href); u.search = '?watch=' + code; u.hash = ticket; if (w) w.location = u.href; else location.href = u.href; }),
    start: b => busy(b, async () => { await act('start'); await poll(true); }), end: b => busy(b, async () => { if (await ask('結束這一場？', '馬上結算，學生會看到結果並回到等候室。', '結束')) { await act('end'); await poll(true); } }), hold: b => busy(b, async () => { await act('hold'); await poll(true); }),
    kick: b => busy(b, async () => { if (await ask(`請「${b.dataset.n}」離開？`, '對方之後還是可以用代碼再進來。', '請出')) { await act('kick', { id: b.dataset.v }); await poll(true); } }),
    close: b => busy(b, async () => { if (!await ask('關閉房間？', '代碼會失效，所有人都會離開。賽後報表會保留。', '關閉房間', true)) return; await app.api.post(`t/rooms/${code}/close`); toast('房間已關閉'); leave(); }),
    rules: () => { const d = dialog('<h2>換教材和規則</h2><div id="rf"></div>'), f = rulesForm($('#rf', d), app, { title: last.title, settings: last.settings, scopes: app.lastScopes }, '<button class="b" type="button" data-a="close" style="margin-left:auto">取消</button><button class="b p" type="button" data-a="ok">套用</button>'); wire(d, { ...f.acts, close: () => d.close2(), ok: b => busy(b, async () => { const v = f.get(); await app.api.post(`t/rooms/${code}/config`, v); app.settings = v.settings; app.lastScopes = v.scopes; d.close2(); toast('已套用，下一場開始生效'); await poll(true); }) }); },
  });
  async function poll(once) {
    if (stop || app.view !== 'rooms' || app.room !== code) return; try { if (!document.hidden || once) { last = await app.api.get('t/rooms/' + code); if (last.error) { toast(last.error); leave(); return; } if (!stop && app.view === 'rooms') paint(); } } catch (e) { const l = $('#live', root); if (l && !last) l.innerHTML = `<p class="bad">${esc(e.message)}</p>`; if (/找不到/.test(e.message)) { toast('房間已經關閉了'); leave(); return; } } if (!once) setTimeout(poll, last && last.phase === 'play' ? 2000 : 2500);
  }
  function paint() {
    const r = last, play = r.phase === 'play', P = r.players, on = P.filter(p => p.on).length, ok = P.reduce((a, p) => a + p.ok, 0), no = P.reduce((a, p) => a + p.no, 0), S = r.settings, W = WIN[S.win], left = play && r.arenas.length ? Math.max(...r.arenas.map(a => a.left)) : 0, quiet = play ? P.filter(p => p.on && p.arena >= 0 && (p.voice === 0 || p.out)).length : 0;
    $('#live', root).innerHTML = `<h2 style="margin-top:14px">${esc(r.title)}</h2><p class="sub">${MODES[S.mode].name}，${S.minutes} 分鐘，${W.name}${W.def ? ' ' + S.target : ''}，電腦${DIFFICULTY[S.difficulty].name}，題庫 ${r.items} 題</p>
<div class="bar" style="margin:14px 0">${play ? `<button class="b" data-a="hold">${r.hold ? '繼續' : '全班暫停'}</button><button class="b p" data-a="end">結束這一場</button>` : `<button class="b p" data-a="start" ${on ? '' : 'disabled'}>開始${r.round ? '下一場' : ''}</button><button class="b" data-a="rules">換教材和規則</button>`}<button class="b d" data-a="close" style="margin-left:auto">關閉房間</button></div>
<div class="nums"><div><b>${on}</b>在房間裡</div>${play ? `<div><b>${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</b>${r.hold ? '暫停中' : '剩餘時間'}</div>` : ''}<div><b>${ok}</b>${play ? '這一場' : '上一場'}答對</div><div><b>${pct(ok, ok + no)}</b>正確率</div>${play ? `<div><b>${quiet}</b>失聲或出局，可能需要幫忙</div>` : ''}</div>
${P.length ? `<div class="tw"><table><thead><tr><th>學生</th>${r.arenas.length > 1 ? '<th>場地</th>' : ''}${S.mode === 'team' ? '<th>隊伍</th>' : ''}<th class="n">分數</th><th class="n">答對</th><th class="n">答錯</th><th class="n">擊散</th><th>聲量</th><th></th></tr></thead><tbody>${[...P].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, 'zh-Hant', { numeric: true })).map(p => `<tr><td><b>${esc(p.name)}</b>${p.on ? '' : ' <span class="off">離線</span>'}${p.out ? ' <span class="off">出局，答對 2 題可重返</span>' : ''}</td>${r.arenas.length > 1 ? `<td>${p.arena >= 0 ? p.arena + 1 : '—'}</td>` : ''}${S.mode === 'team' ? `<td>${p.team >= 0 ? TEAMS[p.team].name : '—'}</td>` : ''}<td class="n">${p.score}</td><td class="n">${p.ok}</td><td class="n">${p.no}</td><td class="n">${p.elims}</td><td>${p.voice === null ? '' : `<div class="meter" title="${p.voice}"><i style="width:${p.voice}%"></i></div>`}</td><td><button class="b s" data-a="kick" data-v="${p.id}" data-n="${esc(p.name)}">請出</button></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty"><p>還沒有學生進來。請學生掃 QR Code，或到上面的網址按「加入房間」輸入代碼。</p></div>`}`;
  }
  poll(); 
}
