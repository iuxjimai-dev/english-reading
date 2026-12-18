// 階段 2a：每日練習的規則（daily-core.js），不開瀏覽器，用真實七上、八上資料測選句、選字、紀錄
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const REALDATA = process.env.REALDATA || path.join(ROOT, 'tests', '.realdata');
const D = require(path.join(ROOT, 'daily-core.js'));
global.CONFIG = global.CONFIG || {};
global.window = global;
global.localStorage = { getItem() { return null; }, setItem() {} };
global.SheetLoader = eval(fs.readFileSync(path.join(ROOT, 'sheet.js'), 'utf8') + ';SheetLoader');
const WK = eval(fs.readFileSync(path.join(ROOT, 'words.js'), 'utf8') + ';WordKit');

let ok = 0, bad = 0;
function check(name, cond, info) {
  if (cond) { ok++; console.log('✔ ' + name); }
  else { bad++; console.log('✘ ' + name + (info !== undefined ? '　' + JSON.stringify(info).slice(0, 400) : '')); }
}
const W = (en, extra) => Object.assign({ en, zh: en, must: false, note: '', lesson: 'L1' }, extra || {});

/* ---------- 1. 配對：詞形變化、片語、代名詞，以及不能錯配的字 ---------- */
const yes = [
  ['look for', 'I am looking for my bag.'], ['prepare', 'She is preparing dinner.'], ['shelf', 'Put them on the shelves.'],
  ['find one\'s feet', 'I am still finding my feet.'], ['on one\'s way to', 'She is on her way to school.'],
  ['show someone around', 'Let me show you around.'], ['shake hands', 'They shook hands.'], ['spend', 'We spent a lot.'],
  ['sandwich', 'Two sandwiches, please.'], ['study', 'He studies hard.'], ['stop', 'They stopped.'], ['make', 'She is making tea.'],
  ['be late for', 'Don\'t be late for school.'], ['be late for', 'He was late for class.'], ['be late for', 'I\'m late for school.'],
  ['p.m.', 'It is 7 p.m. now.'], ['o\'clock', 'At six o\'clock.'], ['parking space', 'No parking spaces here.'],
  ['child (children)', 'The children are happy.'], ['steal', 'He stole it.', { note: '過去式 stole' }], ['Excuse me', 'excuse me, where is it?'],
  ['a lot of', 'A lot of people came.'], ['look forward to/ look ahead', 'Look ahead!'], ['get to', 'How do I get to the station?']
];
yes.forEach(([en, s, ex]) => check('找得到：' + en + ' ← ' + s, D.inSentence(W(en, ex), s), D.findSpan(W(en, ex), s)));
const no = [
  ['day', 'See you on Thursday.'], ['art', 'Let\'s start now.'], ['eat', 'It is great.'], ['on foot', 'I play on football teams.'],
  ['a.m.', 'I am a man.'], ['it', 'This item is new.'], ['pay', 'The paper is here.'], ['ship', 'Their friendship is strong.'],
  ['car', 'Be careful.'], ['run', 'Bruno is here.'], ['look for', 'Look at the food for us.'], ['go past', 'I go to the pasta shop.'],
  ['bus', 'He is busy.'], ['old', 'Hold it.'], ['tour', 'Turn left at the tourist center.'] // tourist ≠ tour
];
no.forEach(([en, s]) => check('不會錯配：' + en + ' ✗ ' + s, !D.inSentence(W(en), s), D.findSpan(W(en), s)));

/* ---------- 2. 真實資料：每一課排完一輪 ---------- */
const TODAY0 = new Date(2026, 11, 1);
function dayStr(i) { const d = new Date(TODAY0); d.setDate(d.getDate() + i); return D.ymd(d); }
const books = {};
['七上', '八上'].forEach(b => {
  const rowsF = path.join(REALDATA, b + '.csv'), wordsF = path.join(REALDATA, b + '單字.csv');
  if (!fs.existsSync(rowsF) || !fs.existsSync(wordsF)) { check('有真實資料 ' + b + '（先跑 node tests/fetch-real-data.js）', false); return; }
  const t = SheetLoader.parseCSV(fs.readFileSync(rowsF, 'utf8'));
  const hi = t.findIndex(r => r.indexOf('英文句子') >= 0);
  const h = t[hi], ci = n => h.indexOf(n);
  const rows = t.slice(hi + 1).filter(r => r[ci('英文句子')]).map(r => ({ lesson: r[ci('課次')], id: r[ci('編號')], en: r[ci('英文句子')] }));
  books[b] = { rows, words: WK.parseWords(fs.readFileSync(wordsF, 'utf8')) };
});

Object.keys(books).forEach(b => {
  const { rows, words } = books[b];
  const lessons = rows.map(r => r.lesson).filter((x, i, a) => a.indexOf(x) === i);
  lessons.forEach(L => {
    const lr = rows.filter(r => r.lesson === L), lw = words.filter(w => w.lesson === L);
    const name = b + ' ' + L;
    const store = { v: 1, lessons: {} }, scope = D.scopeKey('S', b, L);
    const seenSent = [], issues = [];
    let lessonDoneDay = -1;
    for (let day = 0; day < 20; day++) {
      const r = D.ensure(store, scope, { rows: lr, words: lw, today: dayStr(day), stars: () => 0 });
      const p = r.plan;
      if (p.lessonDone) { lessonDoneDay = day; break; }
      if (p.sents.length < 1 || p.sents.length > 3) issues.push('句數 ' + p.sents.length);
      if (p.words.length > 5) issues.push('字數 ' + p.words.length);
      p.sents.forEach(k => { if (!lr.some(x => D.sentKey(x) === k)) issues.push('別課句子 ' + k); });
      p.words.forEach(x => {
        const w = lw.find(w => D.wordKey(w) === x.k);
        if (!w) issues.push('別課單字 ' + x.k);
        else if (x.s) { const s = lr.find(y => D.sentKey(y) === x.s); if (!D.inSentence(w, s.en) || p.sents.indexOf(x.s) < 0) issues.push('沒出現 ' + x.k); }
        else if (!w.must) issues.push('補的字不是必背 ' + x.k);
      });
      // 必背的（有出現在句子裡的）排在不是必背的前面
      const linked = p.words.filter(x => x.s).map(x => lw.find(w => D.wordKey(w) === x.k).must);
      if (linked.some((m, i) => m && linked.slice(0, i).some(z => !z))) issues.push('必背沒有排前面 ' + day);
      // 第 2 天只念 1 句，測沒念完的句子隔天先排
      const doneS = day === 1 ? p.sents.slice(0, 1) : p.sents;
      doneS.forEach(k => D.markSent(r.rec, k, 'sr', dayStr(day)));
      p.words.forEach(x => D.markWord(r.rec, x.k, dayStr(day)));
      if (day === 2) {
        const prev = seenSent[1];
        check(name + '：前一天沒念完的句子隔天先排', p.sents[0] === prev[1] && p.sents[1] === prev[2], { prev, now: p.sents });
      }
      seenSent.push(p.sents.slice());
    }
    check(name + '：每天 1～3 句、最多 5 個字、都是本課、單字真的在句子裡、必背先', !issues.length, issues);
    const all = [].concat.apply([], seenSent).filter((k, i, a) => a.indexOf(k) === i);
    check(name + '：全部 ' + lr.length + ' 句依課文順序都排到，然後停在本課（不自動換課）',
      lessonDoneDay > 0 && all.length === lr.length && all.every((k, i) => k === D.sentKey(lr[i])), { all, lessonDoneDay });
    // 一課完成後：再隔一天也還是「本課練完了」，不會跑到下一課
    const after = D.ensure(store, scope, { rows: lr, words: lw, today: dayStr(30) });
    check(name + '：練完後隔天仍是 lessonDone，沒有句子也不出錯', after.plan.lessonDone && after.plan.sents.length === 0 && D.progress(after.plan).lessonDone);
    const again = D.restart(store, scope, { rows: lr, words: lw, today: dayStr(30) });
    check(name + '：「從頭再練一輪」從第一句開始、第 2 輪', again.plan.sents[0] === D.sentKey(lr[0]) && again.plan.round === 2, again.plan);
  });
});

/* ---------- 3. 星星只影響排序、單字不夠不硬湊、沒有單字也能念 ---------- */
if (books['八上']) {
  const lr = books['八上'].rows.filter(r => r.lesson === 'L6'), lw = books['八上'].words.filter(w => w.lesson === 'L6');
  const s0 = { v: 1, lessons: {} }, s4 = { v: 1, lessons: {} };
  const p0 = D.ensure(s0, 'x', { rows: lr, words: lw, today: '2026-12-01', stars: () => 0 }).plan;
  const p4 = D.ensure(s4, 'x', { rows: lr, words: lw, today: '2026-12-01', stars: () => 4 }).plan;
  check('星星全滿（4 顆）時單字還是會排進來（星星不會永久排除）', p4.words.length === p0.words.length && p4.words.length > 0, { p0: p0.words, p4: p4.words });
  const starOf = w => (w.en === 'get to' ? 4 : 0);
  const pS = D.ensure({ v: 1, lessons: {} }, 'x', { rows: lr, words: lw, today: '2026-12-01', stars: starOf }).plan;
  const i0 = p0.words.findIndex(x => x.k.indexOf('get to|') === 0), i4 = pS.words.findIndex(x => x.k.indexOf('get to|') === 0);
  const musts = pS.words.filter(x => x.s && lw.find(w => D.wordKey(w) === x.k).must).length;
  check('星星多的字排到同一類的最後（get to 有 4 顆星，但仍然排進來）', i0 === 0 && i4 === musts - 1, { p0: p0.words, pS: pS.words });
}
{
  const rows = [{ lesson: 'L1', id: '1', en: 'Hello, everyone.' }, { lesson: 'L1', id: '2', en: 'Nice to see you.' }];
  const p = D.ensure({ v: 1, lessons: {} }, 'x', { rows, words: [W('apple', { zh: '蘋果' })], today: '2026-12-01' }).plan;
  check('只有 2 句的課：排 2 句', p.sents.length === 2, p);
  check('句子裡沒有本課單字、也沒有必背字：單字 0 個（可以直接念句子）', p.words.length === 0 && D.progress(p).wTotal === 0, p.words);
  const p2 = D.ensure({ v: 1, lessons: {} }, 'x', { rows, words: [W('apple', { must: true, zh: '蘋果' }), W('pear', { must: true, zh: '梨' }), W('kiwi', { must: true, zh: '奇異果' })], today: '2026-12-01' }).plan;
  check('單字不夠時只補 2 個必背字（不硬湊 5 個），標成本課其他重要單字', p2.words.length === 2 && p2.words.every(x => x.s === ''), p2.words);
  const long = [1, 2, 3, 4].map(i => ({ lesson: 'L1', id: '' + i, en: 'This is a very long sentence that has quite a lot of words in it, number ' + i + '.' }));
  const p3 = D.ensure({ v: 1, lessons: {} }, 'x', { rows: long, words: [], today: '2026-12-01' }).plan;
  check('句子很長時少排幾句（但至少 1 句）', p3.sents.length >= 1 && p3.sents.length < 3, p3.sents);
}

/* ---------- 4. 紀錄：同一天沿用、換日、教材改了、分開存、壞掉的紀錄、存不進去 ---------- */
{
  const rows = [1, 2, 3, 4, 5, 6, 7].map(i => ({ lesson: 'L1', id: '' + i, en: 'I like apples number ' + i + '.' }));
  const words = [W('apple', { must: true, zh: '蘋果' }), W('like', { zh: '喜歡' })];
  const store = { v: 1, lessons: {} };
  const a = D.ensure(store, 'S|七上|L1', { rows, words, today: '2026-12-01' });
  D.markWord(a.rec, a.plan.words[0].k, '2026-12-01');
  const b = D.ensure(store, 'S|七上|L1', { rows, words, today: '2026-12-01' });
  check('同一天重新打開：沿用同一份計畫、保留完成狀況', !b.created && b.plan === a.plan && D.progress(b.plan).wDone === 1);
  const iso = D.ensure(store, 'S|八上|L1', { rows, words, today: '2026-12-01' });
  check('不同冊別（或不同試算表）分開存', iso.created && D.progress(iso.plan).wDone === 0 && Object.keys(store.lessons).length === 2);
  const c = D.ensure(store, 'S|七上|L1', { rows, words, today: '2026-12-02' });
  check('換日：排新的計畫，沒念的句子先放回來', c.created && c.plan.sents[0] === 'L1_1', c.plan.sents);
  // 教材改了：今天的句子被刪掉一句
  const rows2 = rows.filter(r => r.id !== '2');
  const d = D.ensure(store, 'S|七上|L1', { rows: rows2, words, today: '2026-12-02' });
  check('教材刪掉一句：今天的計畫拿掉那一句，不會出錯', !d.created && d.plan.sents.indexOf('L1_2') < 0 && d.plan.sents.length === 2, d.plan.sents);
  const e = D.ensure(store, 'S|七上|L1', { rows: [{ lesson: 'L1', id: '9', en: 'New one.' }], words: [], today: '2026-12-02' });
  check('教材全改：重新排', e.created && e.plan.sents[0] === 'L1_9', e.plan);
  const rec = store.lessons['S|七上|L1'];
  D.markSent(rec, 'L1_9', 'sr'); D.markSent(rec, 'L1_9', 'self');
  check('語音辨識偵測到的朗讀不會被「自己確認」蓋掉', rec.plan.sd.L1_9 === 'sr');
  const ls = { v: null, getItem() { return this.v; }, setItem(k, v) { this.v = v; } };
  ls.v = '{壞掉'; const s1 = D.load(ls);
  check('紀錄壞掉：當成空的，不會出錯', s1.v === 1 && Object.keys(s1.lessons).length === 0);
  ls.v = JSON.stringify({ v: 1, lessons: { x: { plan: { sents: 'abc' } } } });
  const s2 = D.load(ls); const r2 = D.ensure(s2, 'x', { rows, words, today: '2026-12-01' });
  check('單課紀錄格式不對：重新排', r2.created && r2.plan.sents.length === 3);
  const full = { getItem() { return null; }, setItem() { throw new Error('QuotaExceededError'); } };
  check('存不進去（空間不夠、私密瀏覽）回 false、不丟錯', D.save(full, s2) === false);
  check('存進去的 key 是 enReadingPractice.daily.v1', D.KEY === 'enReadingPractice.daily.v1');
  const pr = D.progress({ sents: ['a', 'b'], words: [{ k: 'x' }], wd: {}, sd: { a: 'sr', b: 'self' } });
  check('句子都念了、單字還沒：sentencesDone 但不是 done（誠實顯示）', pr.sentencesDone && !pr.done && pr.wLeft === 1);
}

console.log('\n通過 ' + ok + '，失敗 ' + bad);
if (bad) process.exit(1);
