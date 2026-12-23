// 題庫頁：分類、清單、匯入、編輯、題目預覽
import { picUrl } from '../shared/picurl.js';
import { esc, $, $$, toast, busy, wire, dialog, ask, save, say, dayTag } from './ui.js';
import { parseTable, guessColumns, rowsToItems, cleanItem, scopeKey, toCsv, FIELD_NAMES } from '../shared/bank.js';
import { canMake, makeQuestion } from '../shared/quiz.js';
import { COMBAT_TYPES, SAFE_TYPES } from '../shared/config.js';
import { DEMO_ITEMS } from '../data/demo-bank.js';
import { makeRng } from '../shared/rng.js';
const ALL = { ...COMBAT_TYPES, ...SAFE_TYPES };
const PAGE = 80, state = { scope: '', find: '', sel: new Set(), n: PAGE };

// ── 分類 ──
const order = s => s.replace(/[七八九]/g, c => '789'['七八九'.indexOf(c)]).replace(/上/, '1').replace(/下/, '2');
export const scopeName = k => { const [g, b, l, t] = k.split('¦'); return [b || g, l, t].filter(Boolean).join(' ') || '未分類'; };
export function tree(items) {                // [{ name:'八上', key:'八年級¦八上', n, kids:[{ key, name, n }] }]
  const top = new Map(); for (const i of items) { const k = scopeKey(i), [g, b, l, t] = k.split('¦'), pk = g + '¦' + b, o = top.get(pk) || { key: pk, name: b || g || '自訂主題', n: 0, kids: new Map() }; o.n++; const c = o.kids.get(k) || { key: k, name: [l, t].filter(Boolean).join(' ') || '未分課', n: 0 }; c.n++; o.kids.set(k, c); top.set(pk, o); }
  const none = o => /^(未分課|自訂主題)$/.test(o.name) ? 1 : 0, by = (a, b) => none(a) - none(b) || order(a.name).localeCompare(order(b.name), 'zh-Hant', { numeric: true }); return [...top.values()].sort(by).map(o => ({ ...o, kids: [...o.kids.values()].sort(by) }));
}
const inScope = (i, s) => { if (!s) return true; const k = scopeKey(i); return k === s || (s.split('¦').length === 2 && k.startsWith(s + '¦')); };
const typesOf = i => Object.keys(ALL).filter(t => canMake(i, t));

export function bankView(root, app) {
  const S = state, all = () => app.items, list = () => { const f = S.find.trim().toLowerCase(); return all().filter(i => inScope(i, S.scope) && (!f || [i.en, i.zh, i.ex, i.q, i.topic].some(x => x && x.toLowerCase().includes(f)))); };
  const pub = () => new Set(app.practice), keysIn = s => [...new Set(all().filter(i => inScope(i, s)).map(scopeKey))];
  function draw() {
    for (const id of S.sel) if (!all().some(i => i.id === id)) S.sel.delete(id); if (S.scope && !all().some(i => inScope(i, S.scope))) S.scope = '';
    if (!all().length) { root.innerHTML = `<div class="empty"><h2>題庫還是空的</h2><p class="sub">貼上單字表，或選一個 Excel、CSV 檔，就可以開始。</p><div class="bar"><button class="b p" data-a="import">匯入單字</button><button class="b" data-a="demo">先放入示範題庫（${DEMO_ITEMS.length} 題）</button></div></div>`; return; }
    const T = tree(all()), P = pub(); root.innerHTML = `<div class="bank"><nav class="tree" aria-label="分類"><button data-a="scope" data-k="" aria-current="${!S.scope}">全部題目<em>${all().length}</em></button>${T.map(g => `<button class="g" data-a="scope" data-k="${esc(g.key)}" aria-current="${S.scope === g.key}">${esc(g.name)}<em>${g.n}</em></button>${g.kids.map(k => `<button class="l" data-a="scope" data-k="${esc(k.key)}" aria-current="${S.scope === k.key}">${esc(k.name)}<em>${app.api.remote && P.has(k.key) ? '公開 ' : ''}${k.n}</em></button>`).join('')}`).join('')}</nav>
<section><div class="bar" style="margin-bottom:12px"><button class="b p" data-a="import">匯入單字</button><button class="b" data-a="add">新增一題</button><button class="b" data-a="preview">預覽題目</button><input type="search" data-i="find" placeholder="找單字或中文" aria-label="找單字或中文" value="${esc(S.find)}" style="flex:1;min-width:150px;width:auto"></div><div id="pub" class="bar" style="margin-bottom:12px"></div><div id="act"></div><div id="tbl"></div></section></div>`; paint();
  }
  function paint() {
    const l = list(), ks = keysIn(S.scope), P = pub(), on = ks.filter(k => P.has(k)).length; $('#pub', root).innerHTML = app.api.remote ? `<label><input type="checkbox" data-c="pub" ${on === ks.length && ks.length ? 'checked' : ''}> 開放「${esc(S.scope ? S.scope.split('¦').length === 2 ? S.scope.split('¦').filter(Boolean).pop() || '自訂主題' : scopeName(S.scope) : '全部題目')}」給學生單人練習</label><span class="sub">${on && on < ks.length ? `目前開放 ${on}/${ks.length} 個範圍。` : ''}多人房間不受這個設定影響。</span>` : '';
    const n = S.sel.size; $('#act', root).innerHTML = n ? `<div class="bar" style="margin-bottom:12px"><b>已選 ${n} 題</b><button class="b s" data-a="move">改分類</button><button class="b s" data-a="offs">停用</button><button class="b s" data-a="ons">啟用</button><button class="b s d" data-a="dels">刪除</button><button class="b s" data-a="none">取消選取</button></div>` : '';
    $('#tbl', root).innerHTML = l.length ? `<div class="tw"><table><thead><tr><th><input type="checkbox" data-c="all" aria-label="全選" ${l.every(i => S.sel.has(i.id)) ? 'checked' : ''}></th><th>英文</th><th>中文</th><th class="hide">例句</th><th class="hide">分類</th><th class="hide">可出題型</th><th></th></tr></thead><tbody>${l.slice(0, S.n).map(i => `<tr class="${i.off ? 'off' : ''}"><td><input type="checkbox" data-c="one" data-id="${i.id}" aria-label="選取 ${esc(i.en)}" ${S.sel.has(i.id) ? 'checked' : ''}></td><td class="en">${i.kind === 'choice' ? `${esc(i.q)}<br><span class="sub">正解 ${esc(i.en)}，誘答 ${esc(i.de.join('、'))}</span>` : `${esc(i.en)} <span class="sub">${esc(i.pos)}</span>`}</td><td>${esc(i.zh)}</td><td class="hide">${esc(i.ex)}${i.exZh ? `<br><span class="sub">${esc(i.exZh)}</span>` : ''}</td><td class="hide">${esc(scopeName(scopeKey(i)))}</td><td class="hide">${i.off ? '停用中' : typesOf(i).length + ' 種'}</td><td><div class="bar" style="flex-wrap:nowrap"><button class="b s" data-a="edit" data-id="${i.id}">編輯</button></div></td></tr>`).join('')}</tbody></table></div>${l.length > S.n ? `<p style="margin-top:12px"><button class="b" data-a="more">再顯示 ${Math.min(PAGE, l.length - S.n)} 題（還有 ${l.length - S.n} 題）</button></p>` : ''}<p style="margin-top:12px"><button class="b s" data-a="csv">把這 ${l.length} 題匯出成 CSV</button></p>` : `<div class="empty"><p>沒有符合的題目。</p></div>`;
  }
  const put = async (items, mode) => { const r = await app.api.post('t/items', { items, mode }); app.items = r.items; return r; }, sel = () => all().filter(i => S.sel.has(i.id));
  wire(root, {
    scope: b => { S.scope = b.dataset.k; S.n = PAGE; S.sel.clear(); draw(); }, find: b => { S.find = b.value; S.n = PAGE; paint(); }, more: () => { S.n += PAGE; paint(); }, none: () => { S.sel.clear(); paint(); },
    all: b => { list().forEach(i => b.checked ? S.sel.add(i.id) : S.sel.delete(i.id)); paint(); }, one: b => { b.checked ? S.sel.add(b.dataset.id) : S.sel.delete(b.dataset.id); paint(); },
    import: () => importDialog(app, S.scope, draw), demo: b => busy(b, async () => { const r = await put(DEMO_ITEMS.map(({ id, ...x }) => x)); toast(`放入 ${r.add} 題`); draw(); }),
    add: () => editDialog(app, null, S.scope, draw), edit: b => editDialog(app, all().find(i => i.id === b.dataset.id), '', draw), preview: () => previewDialog(app, list().filter(i => !i.off), draw),
    csv: () => save(`單字_${dayTag()}.csv`, toCsv(list()), 'text/csv'),
    pub: b => busy(b, async () => { const s = pub(); keysIn(S.scope).forEach(k => b.checked ? s.add(k) : s.delete(k)); const v = [...s]; await app.api.post('t/practice', { scopes: v }); app.practice = v; toast(b.checked ? '已開放給學生單人練習' : '已停止開放'); draw(); }),
    dels: b => busy(b, async () => { const n = S.sel.size; if (!await ask(`刪除 ${n} 題？`, '刪除前會自動留一個還原點，可以在「備份」頁救回來。', '刪除', true)) return; const r = await app.api.post('t/items/delete', { ids: [...S.sel] }); app.items = r.items; S.sel.clear(); toast(`已刪除 ${r.n} 題`); draw(); }),
    offs: b => busy(b, async () => { await put(sel().map(i => ({ ...i, off: true }))); toast('已停用，不會出現在遊戲裡'); draw(); }), ons: b => busy(b, async () => { await put(sel().map(i => ({ ...i, off: false }))); toast('已啟用'); draw(); }),
    move: () => { const d = dialog(`<form data-s="ok"><h2>改 ${S.sel.size} 題的分類</h2><p class="sub">留白的欄位維持原本的分類。</p>${scopeInputs(app, {})}<div class="bar" style="margin-top:18px;justify-content:flex-end"><button type="button" class="b" data-a="close">取消</button><button class="b p">改分類</button></div></form>`, { ok: f => busy($('.p', f), async () => { const v = Object.fromEntries(new FormData(f)), o = {}; for (const k of ['grade', 'book', 'lesson', 'topic']) if (v[k].trim()) o[k] = v[k].trim(); const r = await put(sel().map(i => ({ ...i, ...o }))); toast(`已更新 ${r.upd} 題`); S.sel.clear(); d.close2(); draw(); }) }, 'sm'); },
  }); draw();
}

const scopeInputs = (app, v) => { const u = k => [...new Set(app.items.map(i => i[k]).filter(Boolean))].slice(0, 60), dl = (k, base) => `<datalist id="dl-${k}">${[...new Set([...base, ...u(k)])].map(x => `<option value="${esc(x)}">`).join('')}</datalist>`, f = (k, ph) => `<label class="f">${FIELD_NAMES[k]}<input type="text" name="${k}" list="dl-${k}" value="${esc(v[k] || '')}" placeholder="${ph}" autocomplete="off"></label>`; return `<div class="g4">${f('grade', '例：八年級')}${f('book', '例：八上')}${f('lesson', '例：L6')}${f('topic', '可不填')}</div>${dl('grade', ['七年級', '八年級', '九年級'])}${dl('book', ['七上', '七下', '八上', '八下', '九上', '九下'])}${dl('lesson', ['L1', 'L2', 'L3', 'L4', 'L5', 'L6'])}${dl('topic', [])}`; };
const fromScope = s => { const [grade = '', book = '', lesson = '', topic = ''] = (s || '').split('¦'); return { grade, book, lesson, topic }; };

// ── 匯入 ──
const COLS = ['', 'en', 'zh', 'pos', 'ex', 'exZh', 'grade', 'book', 'lesson', 'topic', 'img', 'q', 'w1', 'w2', 'w3', 'de', 'dz'], CN = { ...FIELD_NAMES, '': '不匯入', w1: '誘答 1', w2: '誘答 2', w3: '誘答 3' };
export function importDialog(app, scope, done) {
  let tab = 'paste', rows = [], cols = null, sheets = null, si = 0, out = [], text = '', tick = 0; const def = fromScope(scope);
  const d = dialog(`<h2>匯入單字</h2><div class="tabs" role="tablist"><button role="tab" data-a="tab" data-v="paste">貼上文字</button><button role="tab" data-a="tab" data-v="file">選擇檔案</button></div><div id="src"></div><h3>放進哪一課</h3><p class="sub">表格裡已經有冊別、課次欄位的話，以表格為準。</p><form id="def" data-i="def">${scopeInputs(app, def)}</form><div id="res"></div>`, {
    tab: b => { tab = b.dataset.v; src(); }, text: b => { text = b.value; clearTimeout(tick); tick = setTimeout(() => { load(parseTable(text)); }, 120); }, def: () => { calc(); },
    file: b => busy(null, async () => { const f = b.files[0]; if (!f) return; if (f.size > 12e6) throw new Error('檔案太大了，請分成小一點的檔案。'); if (/\.xlsx$/i.test(f.name)) { const { readXlsx } = await import('./xlsx.js'); try { sheets = readXlsx(await f.arrayBuffer()); } catch { throw new Error('讀不懂這個 Excel 檔，請在 Excel 另存成 .xlsx 或 CSV 再試。'); } if (!sheets.length) throw new Error('這個 Excel 檔沒有資料。'); si = 0; load(sheets[0].rows); } else if (/\.xls$/i.test(f.name)) throw new Error('舊版 .xls 讀不到，請在 Excel 選「另存新檔」存成 .xlsx。'); else { sheets = null; load(parseTable(await readText(f))); } }),
    sheet: b => { si = +b.value; load(sheets[si].rows); }, col: b => { cols.map[+b.dataset.n] = b.value; calc(); }, head: b => { cols.header = b.checked ? 0 : -1; calc(); },
    go: b => busy(b, async () => { const good = out.filter(o => o.item).map(o => o.item), r = await app.api.post('t/items', { items: good, mode: $('[name=dup]:checked', d).value }); app.items = r.items; toast(`新增 ${r.add} 題，更新 ${r.upd} 題`); d.close2(); done(); }),
  });
  function src() { $$('.tabs button', d).forEach(b => b.setAttribute('aria-selected', b.dataset.v === tab)); $('#src', d).innerHTML = tab === 'paste' ? `<label class="f">從 Excel、Google 試算表複製後貼上，或一行一個單字<textarea rows="7" data-i="text" spellcheck="false" placeholder="apple&#9;蘋果&#10;borrow&#9;v.&#9;借入&#9;Can I borrow your pen?&#10;look for 尋找"></textarea></label>` : `<label class="f">Excel（.xlsx）、CSV 或 TSV<input type="file" data-c="file" accept=".xlsx,.xls,.csv,.tsv,.txt" style="padding:10px;border:1.5px dashed #bfae84;border-radius:9px;width:100%"></label>`; if (tab === 'paste') $('textarea', d).value = text; }
  function load(r) { rows = r.slice(0, 6001); cols = rows.length ? guessColumns(rows) : null; calc(); }
  function calc() {
    const box = $('#res', d); if (!rows.length) { box.innerHTML = ''; return; } const v = Object.fromEntries(new FormData($('#def', d))); out = rowsToItems(rows, cols, v); const good = out.filter(o => o.item), bad = out.filter(o => o.error), seen = new Set(), n = Math.max(...rows.slice(0, 200).map(r => r.length)); while (cols.map.length < n) cols.map.push('');
    for (const o of good) { const k = scopeKey(o.item) + o.item.en.toLowerCase() + (o.item.q || ''); o.dup = seen.has(k); seen.add(k); }
    box.innerHTML = `${sheets && tab === 'file' && sheets.length > 1 ? `<h3>工作表</h3><select data-c="sheet" aria-label="工作表">${sheets.map((s, i) => `<option value="${i}" ${i === si ? 'selected' : ''}>${esc(s.name)}（${s.rows.length} 列）</option>`).join('')}</select>` : ''}<h3>確認欄位</h3><label><input type="checkbox" data-c="head" ${cols.header >= 0 ? 'checked' : ''}> 第一列是標題</label><div class="tw" style="margin:8px 0;max-height:300px;overflow:auto"><table><thead><tr><th></th>${cols.map.map((k, i) => `<th><select data-c="col" data-n="${i}" aria-label="第 ${i + 1} 欄" style="min-width:108px;min-height:38px;padding:4px 8px">${COLS.map(c => `<option value="${c}" ${c === k ? 'selected' : ''}>${esc(CN[c])}</option>`).join('')}</select></th>`).join('')}<th>結果</th></tr></thead><tbody>${out.slice(0, 60).map(o => { const r = rows[o.row - 1]; return `<tr class="${o.error ? 'err' : ''}"><td class="n">${o.row}</td>${cols.map.map((_, i) => `<td>${esc((r[i] || '').slice(0, 70))}</td>`).join('')}<td>${o.error ? esc(o.error) : `${esc(o.item.en)}＝${esc(o.item.zh)}${o.dup ? '（重複）' : ''}`}</td></tr>`; }).join('')}</tbody></table></div>${out.length > 60 ? `<p class="sub">只列出前 60 列，全部 ${out.length} 列都會匯入。</p>` : ''}
${bad.length ? `<p><b>${bad.length} 列不會匯入：</b>${esc(bad.slice(0, 5).map(o => `第 ${o.row} 列${o.error}`).join('；'))}${bad.length > 5 ? '…' : ''}</p>` : ''}<h3>同一課已經有的單字</h3><div class="bar"><label><input type="radio" name="dup" value="update" checked> 用新的資料更新</label><label><input type="radio" name="dup" value="skip"> 保留原本的</label></div><div class="bar" style="margin-top:18px;justify-content:flex-end"><button class="b" data-a="close">取消</button><button class="b p" data-a="go" ${good.length ? '' : 'disabled'}>匯入 ${good.length} 題</button></div>`;
  }
  src();
}
async function readText(f) { const b = await f.arrayBuffer(), u = new Uint8Array(b); if (u[0] === 0xff && u[1] === 0xfe) return new TextDecoder('utf-16le').decode(b); if (u[0] === 0xfe && u[1] === 0xff) return new TextDecoder('utf-16be').decode(b); try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return new TextDecoder('big5').decode(b); } }   // 台灣版 Excel 存的 CSV 常是 Big5

// ── 編輯 ──
export function editDialog(app, item, scope, done) {
  const it = item ? structuredClone(item) : { kind: 'word', en: '', zh: '', pos: '', ex: '', exZh: '', de: [], dz: [], block: [], q: '', img: '', ...fromScope(scope) }; let roll = 1; const j = a => (a || []).join(' / ');
  const d = dialog('', {
    kind: b => { read(); it.kind = b.dataset.v; draw(); }, i: () => { read(); prev(); }, roll: () => { roll++; prev(); }, say: () => say($('[name=en]', d).value), blk: b => { const t = b.dataset.v; it.block = it.block.includes(t) ? it.block.filter(x => x !== t) : [...it.block, t]; prev(); },
    keep: b => { const v = JSON.parse(b.dataset.v); if (b.dataset.f === 'zh') it.dz = v; else it.de = v; $(`[name=${b.dataset.f === 'zh' ? 'dz' : 'de'}]`, d).value = j(v); toast('以後就用這組選項'); prev(); },
    ok: f => busy($('.p', f), async () => { read(); const { item: c, error } = cleanItem(it); if (error) throw new Error(error + '。'); const r = await app.api.post('t/items', { items: [c] }); if (r.bad.length) throw new Error(r.bad[0].error); app.items = r.items; toast(item ? '已儲存' : '已新增'); d.close2(); done(); }),
    del: b => busy(b, async () => { if (!await ask(`刪除「${it.en}」？`, '刪掉後要重新新增才會回來。', '刪除', true)) return; const r = await app.api.post('t/items/delete', { ids: [it.id] }); app.items = r.items; d.close2(); toast('已刪除'); done(); }),
  });
  const list = s => s.split(/[\/；;、|]/).map(x => x.trim()).filter(Boolean);
  function read() { const f = $('form', d); if (!f) return; const v = Object.fromEntries(new FormData(f)); for (const k of ['en', 'zh', 'pos', 'ex', 'exZh', 'grade', 'book', 'lesson', 'topic', 'q', 'img']) if (k in v) it[k] = v[k]; if ('de' in v) it.de = list(v.de); if ('dz' in v) it.dz = list(v.dz); it.off = !v.on; if (it.kind === 'word') it.q = ''; }
  function draw() {
    const c = it.kind === 'choice', t = (k, n, ph = '') => `<label class="f">${n}<input type="text" name="${k}" value="${esc(Array.isArray(it[k]) ? j(it[k]) : k === 'img' && /^[0-9a-f-]{4,}$/.test(it.img) ? String.fromCodePoint(...it.img.split('-').map(x => parseInt(x, 16))) : it[k])}" placeholder="${esc(ph)}" autocomplete="off" spellcheck="false"></label>`;
    $('.in', d).innerHTML = `<form data-s="ok" data-i="i"><h2>${item ? '編輯題目' : '新增一題'}</h2>${item ? '' : `<div class="chips" style="margin-bottom:12px"><button type="button" data-a="kind" data-v="word" aria-pressed="${!c}">單字或片語</button><button type="button" data-a="kind" data-v="choice" aria-pressed="${c}">句型判斷題</button></div>`}
${c ? `<div style="display:grid;gap:12px">${t('q', '題目（空格用四個底線）', 'She ____ to school every day.')}<div class="g2">${t('en', '正確答案', 'goes')}${t('de', '錯誤選項（用 / 分開，最多 3 個）', 'go / going / gone')}</div>${t('zh', '說明（答錯時顯示，可不填）', '主詞是第三人稱單數')}</div>` : `<div style="display:grid;gap:12px"><div class="g2">${t('en', '英文')}${t('zh', '中文')}</div><div class="g2">${t('ex', '例句（填空、重組題會用到）')}${t('exZh', '例句翻譯')}</div><div class="g2">${t('pos', '詞性', 'n.')}${t('img', '看圖題的圖（貼表情符號，可不填）', '常見單字會自動配圖')}</div><div class="g2">${t('dz', '自訂中文錯誤選項（可不填）', '不填就自動產生')}${t('de', '自訂英文錯誤選項（可不填）', '不填就自動產生')}</div></div>`}
<h3>分類</h3>${scopeInputs(app, it)}<p style="margin-top:12px"><label><input type="checkbox" name="on" ${it.off ? '' : 'checked'}> 在遊戲裡使用這一題</label></p><h3 class="bar" style="justify-content:space-between">遊戲裡會這樣出題<button type="button" class="b s" data-a="roll">換一組選項</button></h3><div class="pv" id="pv"></div>
<div class="bar" style="margin-top:20px;justify-content:flex-end">${item ? '<button type="button" class="b d" data-a="del" style="margin-right:auto">刪除</button>' : ''}<button type="button" class="b" data-a="close">取消</button><button class="b p">儲存</button></div></form>`; prev();
  }
  function prev() { const { item: c, error } = cleanItem(it); $('#pv', d).innerHTML = error ? `<p class="sub">填好${it.kind === 'choice' ? '題目、答案和錯誤選項' : '英文和中文'}後，這裡會顯示題目。</p>` : cards({ ...c, id: it.id || 'new' }, app.items, roll, true); }
  draw();
}

// 一個字在每種題型長什麼樣子
function cards(it, pool, seed, edit) {
  const types = it.kind === 'choice' ? ['choice'] : Object.keys(ALL).filter(t => t !== 'choice'), P = [...pool.filter(x => x.id !== it.id && !x.off), it], near = P.filter(x => x.kind !== 'choice');
  return types.map((t, n) => { const off = (it.block || []).includes(t), q = off ? null : makeQuestion(it, t, near, makeRng(seed * 97 + n)), why = off ? '你停用了這種題型。' : { cloze: '例句裡找不到這個字（或沒有例句），不出填空。', pic: '沒有合適的圖。', order: '例句要 4 到 8 個字才能重組。', miss: '只適合 3 到 12 個字母的單字。', build: '只適合 3 到 12 個字母的單字。' }[t] || '題庫裡的字還不夠出選項。';
    const btn = edit && it.kind !== 'choice' ? `<button type="button" class="b s" data-a="blk" data-v="${t}">${off ? '啟用' : '停用'}</button>` : ''; if (!q) return `<div class="no"><h4>${ALL[t].name}${btn}</h4><p class="sub">${why}</p></div>`;
    const head = q.img ? `<img src="${picUrl(q.img)}" alt="">` : /^listen/.test(t) ? '聽發音' : esc(q.p), wrong = q.o ? q.o.filter((_, i) => i !== q.a) : [];
    const body = q.o ? q.o.map((o, i) => `<span class="${i === q.a ? 'a' : ''}">${esc(o)}</span>`).join('') : q.words ? q.tiles.map(w => `<span>${esc(w)}</span>`).join('') : `<span style="grid-column:1/-1">${q.slots.map(c => c === null ? '＿' : esc(c)).join(' ')}</span><span style="grid-column:1/-1">${q.tiles.map(esc).join('　')}</span>`;
    return `<div><h4>${ALL[t].name}${btn}</h4><div class="q">${head}</div><div class="o">${body}</div>${edit && q.o && it.kind !== 'choice' && ['en2zh', 'zh2en'].includes(t) ? `<p style="margin-top:8px"><button type="button" class="b s" data-a="keep" data-f="${t === 'en2zh' ? 'zh' : 'en'}" data-v="${esc(JSON.stringify(wrong))}">固定用這組選項</button></p>` : ''}</div>`; }).join('');
}
export function previewDialog(app, items, done) {
  let i = 0, seed = 1; if (!items.length) { toast('這個範圍沒有題目'); return; }
  const d = dialog('', { prev: () => { i = (i + items.length - 1) % items.length; draw(); }, next: () => { i = (i + 1) % items.length; draw(); }, roll: () => { seed++; draw(); }, say: () => say(items[i].en), edit: () => { d.close2(); editDialog(app, app.items.find(x => x.id === items[i].id), '', done); } });
  function draw() { const it = items[i]; $('.in', d).innerHTML = `<div class="bar" style="justify-content:space-between"><h2 style="margin:0">${esc(it.kind === 'choice' ? '句型判斷題' : it.en)} <span class="sub">${esc(it.kind === 'choice' ? '' : it.zh)}</span></h2><span class="sub">第 ${i + 1} 題，共 ${items.length} 題</span></div><div class="bar" style="margin:12px 0"><button class="b" data-a="prev">上一題</button><button class="b" data-a="next">下一題</button><button class="b" data-a="roll">換一組選項</button>${it.kind === 'choice' ? '' : '<button class="b" data-a="say">聽發音</button>'}<button class="b" data-a="edit">編輯這一題</button><button class="b" data-a="close" style="margin-left:auto">關閉</button></div><div class="pv">${cards(it, app.items, seed, false)}</div>`; }
  draw();
}
