// 權限：不登入、換帳號、偽造來源都碰不到教師資料；登入限流；題庫增修刪、備份還原
import { BASE, KEY, Client, teacher, check, done, uid, DEMO_ITEMS } from './lib.mjs';
const anon = new Client(), A = await teacher(), B = await teacher();
check('不同教師可以各自開通', A.name !== B.name);
check('登入 cookie 是 HttpOnly＋SameSite=Strict', /HttpOnly/.test(A.set) && /SameSite=Strict/.test(A.set) && /Path=\/api/.test(A.set), A.set);
// 未登入
for (const [m, p] of [['GET', 't/bank'], ['POST', 't/items'], ['POST', 't/items/delete'], ['POST', 't/practice'], ['POST', 't/settings'], ['GET', 't/snaps'], ['POST', 't/restore'], ['GET', 't/reports'], ['POST', 't/rooms'], ['GET', 't/rooms'], ['POST', 't/rooms/ABCDE/act'], ['POST', 't/rooms/ABCDE/close'], ['POST', 't/rooms/ABCDE/config'], ['GET', 't/rooms/ABCDE'], ['POST', 't/password']]) { const r = await anon.req(m, p, { items: [{ en: 'hack', zh: '駭' }], a: 'start' }); check(`沒登入不能 ${m} ${p}`, r.s === 401, r); }
const forged = new Client(); forged.cookie = 'hb_s=' + 'a'.repeat(64); check('亂編的登入碼無效', (await forged.get('t/bank')).s === 401);
// 來源與格式
const evil = new Client({ origin: 'https://evil.example' }); evil.cookie = A.cookie; check('別的網站不能借用登入狀態', (await evil.post('t/items', { items: [{ en: 'x', zh: 'y' }] })).s === 403); const no = new Client({ origin: '' }); no.cookie = A.cookie; check('沒有來源的寫入被擋', (await no.post('t/items', { items: [] })).s === 403);
check('不是 JSON 被擋', (await A.post('t/items', {}, { 'content-type': 'text/plain' })).s === 415);
// 開通金鑰、密碼
check('開通金鑰錯誤不能開帳號', (await new Client().post('auth/setup', { key: 'wrong-key-000', name: 'X' + uid(), pass: '0123456789ab' })).s === 403); check('密碼太短不收', (await new Client().post('auth/setup', { key: KEY, name: 'X' + uid(), pass: 'short' })).s === 400);
const L = new Client(); check('正確密碼可以登入', (await L.post('auth/login', { name: A.name, pass: A.pass })).s === 200); check('登入後看得到自己的題庫', (await L.get('t/bank')).j.items.length === DEMO_ITEMS.length);
await L.post('auth/logout'); check('登出後 cookie 失效', (await L.get('t/bank')).s === 401); const st = await anon.get('auth/state'); check('狀態不洩漏帳號名稱', st.j.ready === true && !st.j.user && !JSON.stringify(st.j).includes(A.name), st.j);
// 題庫
let b = (await A.get('t/bank')).j; const one = b.items.find(i => i.en === 'dream'); check('題庫有八上 L6', one && one.lesson === 'L6', one);
let r = await A.post('t/items', { items: [{ ...one, zh: '夢想；夢', de: ['cream'] }] }); check('修改一筆', r.j.upd === 1 && r.j.add === 0 && r.j.items.find(i => i.id === one.id).zh === '夢想；夢', r.j && { u: r.j.upd, a: r.j.add });
r = await A.post('t/items', { items: [{ en: 'kiwi', zh: '奇異果', lesson: '第 6 課', book: '八上' }, { en: '', zh: '空' }, { en: '<script>', zh: 'x' }] }); check('新增並回報錯誤列', r.j.add === 2 && r.j.bad.length === 1 && r.j.items.find(i => i.en === 'kiwi').lesson === 'L6', { a: r.j.add, bad: r.j.bad }); const kiwi = r.j.items.find(i => i.en === 'kiwi');
check('同課同字再匯入＝更新不重複', (await A.post('t/items', { items: [{ en: 'Kiwi', zh: '奇異果', lesson: 'L6', book: '八上' }] })).j.add === 0);
check('不能刪別人的題目', (await B.post('t/items/delete', { ids: [kiwi.id] })).j.n === 0 && (await A.get('t/bank')).j.items.some(i => i.id === kiwi.id)); await B.post('t/items', { items: [{ id: kiwi.id, en: 'stolen', zh: '偷' }] }); check('不能用別人的編號覆蓋', (await A.get('t/bank')).j.items.find(i => i.id === kiwi.id).en === 'Kiwi');
check('刪除一筆', (await A.post('t/items/delete', { ids: [kiwi.id] })).j.n === 1);
// 還原點與備份
const n0 = (await A.get('t/bank')).j.items.length; await A.post('t/items/delete', { ids: (await A.get('t/bank')).j.items.map(i => i.id) }); check('全部刪除', (await A.get('t/bank')).j.items.length === 0); const sn = (await A.get('t/snaps')).j.snaps; check('刪除前自動留還原點', sn[0].n === n0 && sn[0].why === '刪除前', sn[0]); check('別人不能用我的還原點', (await B.post('t/restore', { snap: sn[0].id })).s === 400); r = await A.post('t/restore', { snap: sn[0].id, replace: true }); check('一鍵還原', r.j.items && r.j.items.length === n0, r.j && r.j.error);
r = await A.post('t/restore', { items: [{ en: 'one', zh: '一' }, { bad: 1 }, null], replace: true }); check('從備份檔取代', r.j.items.length === 1 && r.j.items[0].en === 'one'); check('壞的備份檔不會清空題庫', (await A.post('t/restore', { items: [null, {}], replace: true })).s === 400 && (await A.get('t/bank')).j.items.length === 1);
// 公開練習
check('沒公布就看不到題庫', !(await anon.get('ping')).j.practice.some(i => i.en === 'one')); await A.post('t/items', { items: [{ en: 'pub', zh: '公開', book: '測', lesson: 'L' + 9 }] }); const pi = (await A.get('t/bank')).j.items.find(i => i.en === 'pub'); await A.post('t/practice', { scopes: [[pi.grade, pi.book, pi.lesson, pi.topic].join('¦')] }); const pr = (await anon.get('ping')).j.practice; check('只公開勾選的範圍', pr.some(i => i.en === 'pub') && !pr.some(i => i.en === 'one'), pr.length); await A.post('t/practice', { scopes: [] });
// 房間
r = await B.post('t/rooms', { title: '測試房', settings: { bots: 3 }, scopes: [] }); const code = r.j.code; check('建立房間得到代碼', /^[A-HJ-NP-Z2-9]{5}$/.test(code), r.j); const info = (await anon.get('rooms/' + code)).j; check('學生查得到房間、看不到題庫', info.title === '測試房' && !('items' in info), info);
for (const [m, p, x] of [['GET', '', null], ['POST', '/act', { a: 'start' }], ['POST', '/close', {}], ['POST', '/config', {}]]) check(`別的老師不能操作我的房間 ${m}${p}`, (await A.req(m, 't/rooms/' + code + p, x)).s === 404);
check('學生的登入碼不能當教師用', (await anon.post('t/rooms/' + code + '/act', { a: 'end' })).s === 401); check('範圍沒有單字不能開房', (await B.post('t/rooms', { scopes: ['沒有¦¦¦'] })).s === 400); check('不存在的房間 404', (await anon.get('rooms/ZZZZ9')).s === 404); await B.post('t/rooms/' + code + '/close'); check('關閉後代碼失效', (await anon.get('rooms/' + code)).s === 404);
// 改密碼
check('舊密碼錯誤不能改密碼', (await B.post('t/password', { old: 'nope', pass: 'new password 123' })).s === 403); check('可以改密碼', (await B.post('t/password', { old: B.pass, pass: 'new password 123' })).s === 200 && (await new Client().post('auth/login', { name: B.name, pass: 'new password 123' })).s === 200);
// 猜密碼會被鎖（放最後，因為同一個來源會一起被鎖）
let last; for (let i = 0; i < 7; i++) last = await new Client().post('auth/login', { name: B.name, pass: 'guess' + i }); check('連續猜錯會被鎖', last.s === 429, last); check('鎖住時正確密碼也要等', (await new Client().post('auth/login', { name: B.name, pass: 'new password 123' })).s === 429);
const pg = await fetch(BASE + '/teacher'); check('教師頁有防嵌入標頭', (pg.headers.get('x-frame-options') || '') === 'DENY' && /default-src 'self'/.test(pg.headers.get('content-security-policy') || ''), [...pg.headers]);
done();
