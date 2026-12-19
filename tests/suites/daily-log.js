// 階段 2a+：每日學習紀錄的規則（daily-core.js 的 days、dayView、monthStats、commit），不開瀏覽器
'use strict';
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const D = require(path.join(ROOT, 'daily-core.js'));

let ok = 0, bad = 0;
function check(name, cond, info) {
  if (cond) { ok++; console.log('✔ ' + name); }
  else { bad++; console.log('✘ ' + name + (info !== undefined ? '　' + JSON.stringify(info).slice(0, 400) : '')); }
}
const S = 'SHEET', O = 'OTHER';
const sc = (book, l, sheet) => (sheet || S) + '|' + book + '|' + l;
const clone = x => JSON.parse(JSON.stringify(x));
function plan(date, n, w, round) {
  return { date, round: round || 1, sents: Array.from({ length: n }, (_, i) => 'L1_' + (i + 1)), words: Array.from({ length: w }, (_, i) => ({ k: 'w' + i + '|字' + i, s: 'L1_1' })), wd: {}, sd: {} };
}
function rec(p) { return { cur: 3, last: 'L1_3', round: 1, wseen: {}, sdone: {}, plan: p }; }
function memLS(init) {
  const m = { data: Object.assign({}, init || {}), fail: false };
  m.getItem = k => (k in m.data ? m.data[k] : null);
  m.setItem = (k, v) => { if (m.fail) throw new Error('QuotaExceededError'); m.data[k] = String(v); };
  return m;
}
function doAll(store, scope, r, today) {
  r.plan.words.forEach(x => D.markWordLog(store, scope, r, x.k, today));
  r.plan.sents.forEach(k => D.markSentLog(store, scope, r, k, 'sr', today));
}

console.log('\n## 1. 記錄：同一天不重複、完整完成的判定');
{ const store = { v: 1, lessons: {} }, s1 = sc('八上', 'L6'), r = rec(plan('2026-12-21', 3, 5));
  store.lessons[s1] = r;
  D.markWordLog(store, s1, r, 'w0|字0', '2026-12-21');
  D.markWordLog(store, s1, r, 'w0|字0', '2026-12-21');   // 重複
  let e = store.days['2026-12-21'][s1];
  check('完成 1 個字：記在當天、同一個字只記一次', e.w.length === 1 && e.s.length === 0, e);
  check('第一次記錄：since＝那一天', store.since === '2026-12-21');
  check('當天的計畫：記下排了幾個（wt 5、st 3），還沒完整完成', e.wt === 5 && e.st === 3 && !e.full, e);
  let v = D.dayView(store, S, '2026-12-21', '2026-12-21');
  check('狀態：部分完成', D.dayStatus(v) === 'part');
  doAll(store, s1, r, '2026-12-21');
  e = store.days['2026-12-21'][s1];
  check('全部完成：full、5 個字 3 句', e.full === 1 && e.w.length === 5 && e.s.length === 3, e);
  check('狀態：完整完成', D.dayStatus(D.dayView(store, S, '2026-12-21', '2026-12-21')) === 'full');
  check('沿用 2a 的完成紀錄（plan.wd／sd、wseen、sdone 照常寫）', Object.keys(r.plan.wd).length === 5 && r.plan.sd.L1_1 === 'sr' && r.sdone.L1_3 === '2026-12-21' && r.wseen['w4|字4'] === '2026-12-21');
  // 只有句子先念完
  const st2 = { v: 1, lessons: {} }, r2 = rec(plan('2026-12-21', 2, 3)); st2.lessons[s1] = r2;
  r2.plan.sents.forEach(k => D.markSentLog(st2, s1, r2, k, 'self', '2026-12-21'));
  check('句子念完、單字沒練：部分完成（不算完整完成）', D.dayStatus(D.dayView(st2, S, '2026-12-21', '2026-12-21')) === 'part' && !st2.days['2026-12-21'][s1].full);
  // 沒有單字的計畫：句子念完就是完整完成
  const st3 = { v: 1, lessons: {} }, r3 = rec(plan('2026-12-21', 2, 0)); st3.lessons[s1] = r3;
  r3.plan.sents.forEach(k => D.markSentLog(st3, s1, r3, k, 'sr', '2026-12-21'));
  check('當天沒有單字的計畫：句子都念完就是完整完成（和首頁「今天練完了」相同）', st3.days['2026-12-21'][s1].full === 1);
  check('只開網站（沒有呼叫記錄）：沒有 days', !({ v: 1, lessons: {} }).days);
}

console.log('\n## 2. 跨午夜：任務所屬日期和實際完成日期');
{ const store = { v: 1, lessons: {} }, s1 = sc('八上', 'L6'), r = rec(plan('2026-12-21', 2, 2));
  store.lessons[s1] = r;
  D.markWordLog(store, s1, r, 'w0|字0', '2026-12-21');
  D.markWordLog(store, s1, r, 'w1|字1', '2026-12-21');
  D.markSentLog(store, s1, r, 'L1_1', 'sr', '2026-12-21');
  // 過了午夜，頁面還開著（同一份 12/21 的計畫），念完最後一句
  D.markSentLog(store, s1, r, 'L1_2', 'sr', '2026-12-22');
  const d21 = D.dayView(store, S, '2026-12-21', '2026-12-22'), d22 = D.dayView(store, S, '2026-12-22', '2026-12-22');
  check('12/21：維持部分完成（不會因為午夜後做完而補算完整）', D.dayStatus(d21) === 'part', d21);
  check('12/22：記下午夜後念的那一句＝有練習，但不算完整完成（不是 12/22 的任務）', D.dayStatus(d22) === 'part' && d22[s1].s.join() === 'L1_2' && !d22[s1].full, d22);
  check('12/22 的紀錄沒有 wt／st（不是當天的計畫）', !store.days['2026-12-22'][s1].wt && !store.days['2026-12-22'][s1].st);
  check('原本的計畫照 2a 規則記成完成（續練不受影響）', D.progress(r.plan).done);
  // 隔天新的計畫做完 → 12/22 完整完成
  const r2 = rec(plan('2026-12-22', 1, 1)); store.lessons[s1] = r2;
  doAll(store, s1, r2, '2026-12-22');
  check('12/22 新計畫全部做完：12/22 完整完成', D.dayStatus(D.dayView(store, S, '2026-12-22', '2026-12-22')) === 'full');
}

console.log('\n## 3. 同一天跨課、跨冊；練習量的算法');
{ const store = { v: 1, lessons: {} }, a = sc('八上', 'L6'), b = sc('八上', 'L5'), c = sc('七上', 'L1');
  const ra = rec(plan('2026-12-21', 2, 2)), rb = rec(plan('2026-12-21', 2, 2)), rc = rec(plan('2026-12-21', 3, 2));
  store.lessons[a] = ra; store.lessons[b] = rb; store.lessons[c] = rc;
  doAll(store, a, ra, '2026-12-21');                                  // L6 完整
  D.markWordLog(store, b, rb, 'w0|字0', '2026-12-21');               // L5：和 L6 同一個字
  D.markSentLog(store, b, rb, 'L1_1', 'sr', '2026-12-21');           // L5：句子 key 和 L6 相同，但是不同課
  D.markSentLog(store, c, rc, 'L1_1', 'sr', '2026-12-21');           // 七上
  const v = D.dayView(store, S, '2026-12-21', '2026-12-21'), cnt = D.dayCounts(v);
  check('一天練三課：狀態完整完成（至少一課完成）', D.dayStatus(v) === 'full');
  check('單字量：不同課的同一個字當天只算 1 次（w0、w1 → 2）', cnt.w === 2, cnt);
  check('句子量：不同課的句子分開算（L6 2 句＋L5 1 句＋七上 1 句＝4）', cnt.s === 4, cnt);
  const m = D.monthStats(store, S, '2026-12', '2026-12-21');
  check('月統計：同一天跨課跨冊，天數只算 1 天', m.learn === 1 && m.full === 1 && m.w === 2 && m.s === 4, m);
  // 隔天同一個字再練一次：每天各算一次
  const ra2 = rec(plan('2026-12-22', 1, 1)); store.lessons[a] = ra2;
  D.markWordLog(store, a, ra2, 'w0|字0', '2026-12-22');
  const m2 = D.monthStats(store, S, '2026-12', '2026-12-22');
  check('不同天練同一個字：每天各算一次（單字量 3）；12/22 部分完成', m2.learn === 2 && m2.full === 1 && m2.w === 3 && m2.days['2026-12-22'] === 'part', m2);
}

console.log('\n## 4. 試算表隔離、跨月、未來日期');
{ const store = { v: 1, lessons: {} }, a = sc('八上', 'L6'), x = sc('九上', 'L1', O);
  const ra = rec(plan('2026-11-30', 1, 1)), rx = rec(plan('2026-11-30', 1, 1));
  store.lessons[a] = ra; store.lessons[x] = rx;
  doAll(store, a, ra, '2026-11-30'); doAll(store, x, rx, '2026-11-30');
  const ra2 = rec(plan('2026-12-01', 2, 1)); store.lessons[a] = ra2;
  D.markSentLog(store, a, ra2, 'L1_1', 'sr', '2026-12-01');
  const nov = D.monthStats(store, S, '2026-11', '2026-12-01'), dec = D.monthStats(store, S, '2026-12', '2026-12-01');
  check('11 月：1 天完整（不混入另一份試算表）', nov.learn === 1 && nov.full === 1 && nov.w === 1 && nov.s === 1, nov);
  check('12 月：1 天部分完成', dec.learn === 1 && dec.full === 0 && dec.days['2026-12-01'] === 'part', dec);
  const other = D.monthStats(store, O, '2026-11', '2026-12-01');
  check('另一份試算表：只看到自己的紀錄', other.learn === 1 && Object.keys(D.dayView(store, O, '2026-11-30', '2026-12-01')).join() === x, other);
  store.days['2026-12-05'] = { [a]: { w: ['z|z'], s: [], full: 1 } };   // 未來日期（被改過的紀錄或時鐘）
  const dec2 = D.monthStats(store, S, '2026-12', '2026-12-01');
  check('未來日期：不算進統計', dec2.learn === 1 && !dec2.days['2026-12-05'], dec2);
  check('2 月有 28 天、閏年 29 天', D.monthDays('2027-02') === 28 && D.monthDays('2028-02') === 29);
}

console.log('\n## 5. 從階段 2a 升級：今天的計畫看得到，過去不推算');
{ // 2a 的紀錄：沒有 days；今天的計畫做了一部分；另一課是昨天的計畫（有完成的字）
  const s1 = sc('八上', 'L6'), s2 = sc('八上', 'L5');
  const r1 = rec(plan('2026-12-21', 3, 2)); r1.plan.wd['w0|字0'] = 1; r1.plan.sd.L1_1 = 'sr';
  const r2 = rec(plan('2026-12-20', 2, 2)); r2.plan.wd['w0|字0'] = 1; r2.plan.wd['w1|字1'] = 1; r2.plan.sd.L1_1 = 'sr'; r2.plan.sd.L1_2 = 'sr';
  const old = { v: 1, lessons: { [s1]: r1, [s2]: r2 } }, before = clone(old);
  const vt = D.dayView(old, S, '2026-12-21', '2026-12-21');
  check('今天：用今天的計畫顯示（1 個字、1 句，部分完成）', D.dayStatus(vt) === 'part' && vt[s1].w.length === 1 && vt[s1].s.length === 1 && vt[s1].wt === 2 && vt[s1].st === 3, vt);
  check('昨天：2a 沒有每日歷史，不推算（雖然昨天的計畫全部完成）', D.dayStatus(D.dayView(old, S, '2026-12-20', '2026-12-21')) === 'none');
  check('只讀（dayView、monthStats）不改原本的紀錄', JSON.stringify(D.monthStats(old, S, '2026-12', '2026-12-21')) && JSON.stringify(old) === JSON.stringify(before));
  // 升級後第一次完成：把今天的計畫同步進 days
  D.markWordLog(old, s1, old.lessons[s1], 'w1|字1', '2026-12-21');
  const e = old.days['2026-12-21'][s1];
  check('升級當天再練一個字：今天的紀錄含升級前完成的項目（2 個字、1 句）', e.w.length === 2 && e.s.length === 1, e);
  check('since＝升級後第一次記錄的那天', old.since === '2026-12-21');
  check('lessons 的格式不變（只多 days、since）', Object.keys(old).sort().join() === 'days,lessons,since,v' && JSON.stringify(Object.keys(old.lessons[s2])) === JSON.stringify(Object.keys(before.lessons[s2])));
  check('退回 2a：舊程式只讀 lessons（DailyCore.load 一樣讀得到）', D.load(memLS({ [D.KEY]: JSON.stringify(old) })).lessons[s1].plan.wd['w1|字1'] === 1);
}

console.log('\n## 6. 合併存檔：兩個分頁、存不進去、紀錄壞掉');
{ const s1 = sc('八上', 'L6'), s2 = sc('七上', 'L2');
  const base = { v: 1, lessons: { [s1]: rec(plan('2026-12-21', 3, 2)), [s2]: rec(plan('2026-12-20', 1, 1)) } };
  const ls = memLS({ [D.KEY]: JSON.stringify(base) });
  // 分頁 A（首頁念句子）、分頁 B（單字練習）同時打開，各自讀到同一份
  const A = D.load(ls), B = D.load(ls);
  D.markSentLog(A, s1, A.lessons[s1], 'L1_1', 'sr', '2026-12-21');
  let r = D.commit(ls, A, s1);
  check('分頁 A 存檔成功', r.ok);
  D.markWordLog(B, s1, B.lessons[s1], 'w0|字0', '2026-12-21');   // B 不知道 A 剛念的句子
  r = D.commit(ls, B, s1);
  const disk = D.load(ls);
  check('分頁 B 存檔：A 念的句子沒有被蓋掉（計畫取聯集）', disk.lessons[s1].plan.sd.L1_1 === 'sr' && disk.lessons[s1].plan.wd['w0|字0'] === 1, disk.lessons[s1].plan);
  check('分頁 B 存檔：當天紀錄也是聯集（1 字、1 句）', disk.days['2026-12-21'][s1].w.length === 1 && disk.days['2026-12-21'][s1].s.length === 1);
  check('commit 回傳合併後的紀錄（呼叫的地方改用它）', r.store.lessons[s1].plan.sd.L1_1 === 'sr');
  check('沒動到的其他課：用最新的', JSON.stringify(disk.lessons[s2]) === JSON.stringify(base.lessons[s2]));
  // 'self' 不會蓋掉 'sr'
  const C = D.load(ls); C.lessons[s1].plan.sd.L1_1 = 'self'; D.commit(ls, C, s1);
  check('同一句：「網站偵測到朗讀」不會被「自己確認」蓋掉', D.load(ls).lessons[s1].plan.sd.L1_1 === 'sr');
  // 另一個分頁已經換日（新計畫）：日期新的優先
  const Old = D.load(ls), New = D.load(ls);
  New.lessons[s1] = rec(plan('2026-12-22', 2, 1)); D.commit(ls, New, s1);
  D.markWordLog(Old, s1, Old.lessons[s1], 'w1|字1', '2026-12-22');   // 舊分頁還拿著 12/21 的計畫
  D.commit(ls, Old, s1);
  const d2 = D.load(ls);
  check('舊分頁存檔：不會把新的一天的計畫換回昨天的', d2.lessons[s1].plan.date === '2026-12-22');
  check('舊分頁午夜後練的字：還是記在 12/22 的紀錄裡', d2.days['2026-12-22'][s1].w.indexOf('w1|字1') >= 0);
  // 「從頭再練一輪」（同一天、round 較大）優先
  const R1 = D.load(ls), R2 = D.load(ls);
  R2.lessons[s1].round = 2; R2.lessons[s1].plan = Object.assign(plan('2026-12-22', 3, 1, 2)); D.commit(ls, R2, s1);
  R1.lessons[s1].plan.wd['w0|字0'] = 1; D.commit(ls, R1, s1);
  check('同一天換了一輪：新一輪的計畫優先', D.load(ls).lessons[s1].plan.round === 2);
  // 存不進去
  ls.fail = true;
  const F = D.load(ls); D.markWordLog(F, s1, F.lessons[s1], 'w0|字0', '2026-12-22');
  r = D.commit(ls, F, s1);
  check('存不進去：回 false、不丟例外、記憶體裡照常有紀錄', r.ok === false && r.store.days['2026-12-22'][s1].w.indexOf('w0|字0') >= 0);
  ls.fail = false;
  // 紀錄壞掉（不是 JSON）
  const bad1 = memLS({ [D.KEY]: '{壞掉' }), G = D.load(bad1);
  G.lessons[s1] = rec(plan('2026-12-22', 1, 1)); D.markWordLog(G, s1, G.lessons[s1], 'w0|字0', '2026-12-22');
  r = D.commit(bad1, G, s1);
  check('原本的紀錄壞掉：當成空的，照常存（不會丟例外）', r.ok && D.load(bad1).days['2026-12-22'][s1].w.length === 1);
  // 不認識的欄位保留
  const ext = memLS({ [D.KEY]: JSON.stringify({ v: 1, lessons: {}, future: { x: 1 } }) }), H = D.load(ext);
  H.lessons[s1] = rec(plan('2026-12-22', 1, 1)); D.commit(ext, H, s1);
  check('紀錄裡不認識的欄位（之後的版本加的）會保留', D.load(ext).future && D.load(ext).future.x === 1);
}

console.log('\n## 7. 被竄改的紀錄：不當機、不算錯');
{ const s1 = sc('八上', 'L6');
  const cases = [
    { v: 1, lessons: {}, days: 'x' },
    { v: 1, lessons: {}, days: [1, 2] },
    { v: 1, lessons: {}, days: { '2026-12-03': 'x', '2026-12-04': { [s1]: 5 }, 'abc': { [s1]: { w: ['a'] } } } },
    { v: 1, lessons: {}, days: { '2026-12-03': { [s1]: { w: [1, null, '<img src=x onerror=alert(1)>'], s: 'L1_1', full: 'yes', wt: 'many' } } } },
    { v: 1, lessons: { [s1]: { plan: { date: '2026-12-21', sents: 'x', words: null } } } },
    { v: 1, lessons: { [s1]: { plan: { date: '2026-12-21', sents: ['L1_1'], words: [null, 5, { k: 'a|甲' }], wd: 'x', sd: null } } } },
    { v: 1, lessons: {}, since: '<script>' }
  ];
  let fine = true, info = null;
  cases.forEach((c, i) => {
    try {
      const m = D.monthStats(c, S, '2026-12', '2026-12-21');
      D.dayView(c, S, '2026-12-21', '2026-12-21');
      if (typeof m.learn !== 'number' || typeof m.w !== 'number' || !(m.w >= 0)) { fine = false; info = [i, m]; }
      const ls = memLS({ [D.KEY]: JSON.stringify(c) }), st = D.load(ls);
      st.lessons[s1] = rec(plan('2026-12-21', 1, 1));
      D.markWordLog(st, s1, st.lessons[s1], 'w0|字0', '2026-12-21');
      if (!D.commit(ls, st, s1).ok) { fine = false; info = [i, 'commit']; }
    } catch (e) { fine = false; info = [i, e.message]; }
  });
  check('7 種被改壞的紀錄：統計、讀取、存檔都不會當機', fine, info);
  const c3 = cases[3], v = D.dayView(c3, S, '2026-12-03', '2026-12-21');
  check('非字串的項目丟掉、字串原樣保留（畫面負責跳脫）', v[s1].w.length === 1 && v[s1].w[0].indexOf('<img') === 0 && v[s1].s.length === 0, v);
  const c6 = cases[6]; const ls6 = memLS({ [D.KEY]: JSON.stringify(c6) }), st6 = D.load(ls6);
  st6.lessons[s1] = rec(plan('2026-12-21', 1, 1)); D.markWordLog(st6, s1, st6.lessons[s1], 'w0|字0', '2026-12-21');
  check('since 被改成不是日期：重新設成第一次記錄的那天', st6.since === '2026-12-21');
}

console.log('\n## 8. 一年的紀錄大小');
{ const store = { v: 1, lessons: {} };
  let d = '2026-01-01';
  const add = (s, n) => { const t = Date.parse(s + 'T00:00:00Z') + n * 864e5; return new Date(t).toISOString().slice(0, 10); };
  for (let i = 0; i < 365; i++) {
    ['L1', 'L2'].forEach(l => { const s = sc('八上', l), r = rec(plan(d, 3, 5)); store.lessons[s] = r; doAll(store, s, r, d); });
    d = add(d, 1);
  }
  const kb = Math.round(JSON.stringify(store).length / 1024);
  check('每天練兩課、整整一年：紀錄約 ' + kb + ' KB（手機放得下）', kb < 400, kb);
  const t0 = Date.now(); for (let i = 0; i < 12; i++) D.monthStats(store, S, '2026-' + String(i + 1).padStart(2, '0'), '2026-12-31');
  check('算 12 個月的統計：' + (Date.now() - t0) + ' 毫秒', Date.now() - t0 < 1500);
}

console.log('\n通過 ' + ok + '，失敗 ' + bad);
process.exit(bad ? 1 : 0);
