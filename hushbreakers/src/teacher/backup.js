// 備份、還原、還原點、帳號
import { esc, $, toast, busy, wire, ask, save, when, dayTag } from './ui.js';
import { toCsv } from '../shared/bank.js';
export function backupView(root, app) {
  root.innerHTML = `<h2>備份題庫</h2><p class="sub">JSON 檔可以完整還原；CSV 檔可以用 Excel 打開。</p><div class="bar" style="margin:12px 0 28px"><button class="b p" data-a="json" ${app.items.length ? '' : 'disabled'}>下載完整備份（${app.items.length} 題）</button><button class="b" data-a="csv" ${app.items.length ? '' : 'disabled'}>匯出 CSV</button></div>
<h2>從備份檔還原</h2><p class="sub">還原前會先自動留一個還原點。</p><div class="bar" style="margin:12px 0"><label><input type="radio" name="rm" value="merge" checked> 合併到現在的題庫</label><label><input type="radio" name="rm" value="replace"> 整個取代</label></div><input type="file" data-c="file" accept=".json,application/json" aria-label="選擇備份檔" style="margin-bottom:28px">
<h2>自動還原點</h2><p class="sub">匯入、批次刪除、還原之前，系統都會自動留一份${app.api.remote ? '，保留最近 12 份' : '，保留最近 5 份'}。</p><div id="sn" style="margin-top:12px"></div>`;
  const list = () => busy(null, async () => { const { snaps } = await app.api.get('t/snaps'), e = $('#sn', root); if (e) e.innerHTML = snaps.length ? `<div class="tw"><table><thead><tr><th>時間</th><th>原因</th><th class="n">題數</th><th></th></tr></thead><tbody>${snaps.map(s => `<tr><td>${when(s.at)}</td><td>${esc(s.why)}</td><td class="n">${s.n}</td><td><button class="b s" data-a="back" data-v="${s.id}">還原到這裡</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="sub">還沒有還原點。</p>'; });
  const ok = r => { app.items = r.items; toast(`還原完成，現在有 ${r.items.length} 題`); backupView(root, app); };
  wire(root, {
    json: () => save(`破寂者題庫_${dayTag()}.json`, JSON.stringify({ app: 'hushbreakers', version: 1, at: new Date().toISOString(), items: app.items }, null, 1), 'application/json'), csv: () => save(`破寂者題庫_${dayTag()}.csv`, toCsv(app.items), 'text/csv'),
    file: b => busy(b, async () => { const f = b.files[0]; if (!f) return; let j; try { j = JSON.parse(await f.text()); } catch { throw new Error('這不是備份檔。CSV 請到「題庫」用匯入。'); } const items = Array.isArray(j) ? j : j && j.items; if (!Array.isArray(items)) throw new Error('這不是備份檔。'); const replace = $('[name=rm]:checked', root).value === 'replace'; if (!await ask(replace ? '用備份取代整個題庫？' : '把備份合併進來？', `備份檔有 ${items.length} 題。`, '還原', replace)) { b.value = ''; return; } ok(await app.api.post('t/restore', { items: items.map(({ id, ...x }) => x), replace })); }),
    back: b => busy(b, async () => { if (await ask('還原到這個時間點？', '現在的題庫會先存成新的還原點，再換回當時的內容。', '還原')) ok(await app.api.post('t/restore', { snap: b.dataset.v, replace: true })); }),
  }); list();
}
export function accountView(root, app) {
  root.innerHTML = `<div style="max-width:460px"><h2>帳號</h2><p>目前登入：<b>${esc(app.user)}</b></p><form data-s="pw"><h3>改密碼</h3><label class="f">目前的密碼<input type="password" name="old" autocomplete="current-password" required></label><label class="f" style="margin-top:12px">新密碼（至少 10 個字）<input type="password" name="pass" autocomplete="new-password" minlength="10" required></label><p class="bad" role="alert"></p><button class="b p">改密碼</button></form><h3>忘記密碼，或要加另一位老師</h3><p>先登出，在登入頁按「用開通金鑰設定帳號」。輸入相同的帳號名稱就是重設密碼，輸入新的名稱就是新增老師。每位老師的題庫和房間各自分開。</p><p style="margin-top:20px"><button class="b" data-a="out">登出</button></p></div>`;
  wire(root, { pw: f => busy($('.p', f), async () => { const v = Object.fromEntries(new FormData(f)); try { await app.api.post('t/password', v); f.reset(); $('.bad', f).textContent = ''; toast('密碼已更新'); } catch (e) { $('.bad', f).textContent = e.message; } }), out: b => busy(b, async () => { await app.api.post('auth/logout'); location.reload(); }) });
}
