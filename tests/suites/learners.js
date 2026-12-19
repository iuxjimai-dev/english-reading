// 全站學習者（learner.js）：首頁學習者列、面板、各頁名字、個人冊課、封存、每次先問、多分頁、返回快取、
// 會考單字本對應、課堂模式、存檔失敗、XSS、版面。真實七上、八上資料＋假的會考單字分頁。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const H = require('../lib/site.js');
const { SID, KEY, toCsv, read, mocks, check, waitCard, readAll, lsAll, cardText } = H;
const B = () => H.base();
const OUT = H.OUT, REAL = H.REAL;
const LKEY = 'enReadingPractice.learners.v1', EKEY = 'enReadingPractice.exam.v1';
const EX = toCsv([['課次', '編號', '單字', '詞性', '中文', '必背', '備註', '例句', '例句翻譯']].concat(
  ['apple', 'bread', 'milk', 'rice', 'egg', 'cake', 'juice', 'tea', 'soup', 'meat'].map((w, i) => ['食物', String(i + 1), w, 'n.', '食物' + (i + 1), '✓', '', 'I like ' + w + '.', '我喜歡。']),
  ['cat', 'dog', 'bird', 'fish', 'duck', 'pig'].map((w, i) => ['動物', String(i + 1), w, 'n.', '動物' + (i + 1), '✓', '', 'A ' + w + '.', '一隻。'])));
const TABS = [['七上', '1', read('七上.csv')], ['七上單字', '2', read('七上單字.csv')], ['八上', '3', read('八上.csv')], ['八上單字', '4', read('八上單字.csv')], ['會考單字', '9', EX]];
async function route(r) {
  const u = decodeURIComponent(r.request().url()); const h = { 'access-control-allow-origin': '*' };
  if (u.includes('/htmlview')) return r.fulfill({ status: 200, contentType: 'text/html', headers: h, body: `<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>${TABS.map(t => `items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>` });
  const gid = (u.match(/gid=(\d+)/) || [])[1]; const t = TABS.find(x => x[1] === gid) || TABS[0];
  return r.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: t[2] });
}
let browser;
async function ctxOf(o = {}) {
  const ctx = await browser.newContext({ viewport: o.viewport || { width: 412, height: 800 }, hasTouch: true, isMobile: true });
  await ctx.route('https://fonts.googleapis.com/**', x => x.abort());
  await ctx.route(/\.mp3$/, x => x.fulfill({ status: 404, body: '' }));
  await ctx.route('https://docs.google.com/**', route);
  await ctx.addInitScript(mocks, { noSR: false, today: o.today || '2026-12-01', failSave: false, seed: o.seed || null });
  await ctx.addInitScript(t => { window.__EXAM_TODAY = t; }, o.today || '2026-12-01');
  if (o.failKey) await ctx.addInitScript(k => { const orig = Storage.prototype.setItem; Storage.prototype.setItem = function (a, b) { if (a === k) throw new Error('QuotaExceededError'); return orig.call(this, a, b); }; }, o.failKey);
  return ctx;
}
async function open(ctx, url) {
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(url + '：' + e.message));
  await p.goto(B() + url);
  return p;
}
const HOME = 'index.html?sheet=' + SID;
const barText = p => p.$eval('#learnerBar', e => e.hidden ? '' : e.innerText.replace(/\s+/g, ' ').trim());
async function openPanel(p) { await p.click('#learnerBar button'); await p.waitForSelector('#lrPanel'); }
async function addVia(p, name) {
  await openPanel(p);
  await p.fill('#lrNew', name);
  await Promise.all([p.waitForNavigation(), p.click('.lr-addbtn')]);
  await waitCard(p);
}
async function pick(p, name) {
  await openPanel(p);
  await Promise.all([p.waitForNavigation(), p.click(`.lr-pick:has-text("${name}")`)]);
  await waitCard(p);
}
const LL = async p => JSON.parse(await p.evaluate(k => localStorage.getItem(k), LKEY));
const idOf = (L, n) => Object.keys(L.list).filter(k => L.list[k].name === n)[0];
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}]/u;
async function shot(p, n) { await p.screenshot({ path: path.join(OUT, 'lr-' + n + '.png') }); }

(async () => {
  browser = await chromium.launch(); H.setBrowser(browser);
  if (!fs.existsSync(path.join(REAL, '八上.csv'))) { check(false, '需要真實資料：先跑 node tests/fetch-real-data.js'); process.exit(H.done() ? 1 : 0); }

  console.log('\n## 一位學習者：首頁簡單、360×640 第一個畫面');
  { const ctx = await ctxOf({ viewport: { width: 360, height: 640 } });
    const p = await open(ctx, HOME); await waitCard(p);
    const t = await barText(p);
    check(t === '我的學習 家裡有人一起用？', '學習者列：' + t);
    const r = await p.evaluate(() => { const g = id => document.getElementById(id).getBoundingClientRect(); return { bar: g('learnerBar').bottom, go: g('dailyGo').bottom, h: innerHeight }; });
    check(r.go <= r.h, '360×640：學習者列加上去之後，今日卡片的主按鈕仍在第一個畫面（' + Math.round(r.go) + ' ≤ ' + r.h + '）');
    check(await p.$eval('#dailyBar #learnerTag', e => e.hidden), '一位學習者：念句子頁的名字標籤不顯示');
    await shot(p, 'home-single-360');
    await openPanel(p);
    await shot(p, 'panel-360');
    const txt = await p.$eval('#lrPanel', e => e.innerText);
    check(!EMOJI.test(txt), '面板沒有表情符號');
    for (const s of ['紀錄只存在這台裝置', '不要用真實姓名', '不是正式成績']) check(txt.includes(s) || (await p.$eval('#lrAbout', e => e.textContent)).includes(s), '面板有提醒：' + s);
    const about = await p.$eval('#lrAbout', e => e.textContent);
    check(/LINE/.test(about) && /換手機|清除/.test(about) && /切換/.test(about), '說明含 LINE 內建瀏覽器、換裝置或清除資料、其他人可以切換');
    // 錯誤訊息
    const err = async v => { await p.fill('#lrNew', v); await p.click('.lr-addbtn'); return p.textContent('#lrAddErr'); };
    check(/暱稱/.test(await err('   ')), '空白名字：' + await p.textContent('#lrAddErr'));
    check(/12/.test(await err('一二三四五六七八九十一二三')), '13 個字：' + await p.textContent('#lrAddErr'));
    check(/已經有/.test(await err('我的學習')), '和「我的學習」同名：' + await p.textContent('#lrAddErr'));
    check(await p.evaluate(k => localStorage.getItem(k), LKEY) !== null && (await LL(p)).order.length === 1, '加不成功時名單沒變');
    // 作業連結（收起入口）：不顯示學習者列
    await p.goto(B() + HOME + '&tab=八上&lesson=L6'); await p.waitForSelector('#list .card');
    check(!(await p.isVisible('#learnerBar')), '一位學習者、作業連結收起入口時：學習者列不顯示（保持簡單）');
    check(p.errs.length === 0, '沒有程式錯誤 ' + p.errs.join(' / '));
    await ctx.close();
  }

  console.log('\n## 新增、改名、XSS、上限、各頁名字、個人冊課和課次');
  { const ctx = await ctxOf();
    let p = await open(ctx, HOME + '&tab=八上&lesson=L6'); await p.waitForSelector('#list .card');
    await p.goto(B() + HOME); await waitCard(p);
    check(await p.$eval('#lessonSel', e => e.value) === 'L6' && (await p.textContent('#books [aria-pressed="true"], #books .active')).includes('八上'), '「我的學習」：記得八上 L6');
    const xss = '<img src=x onerror=window.__x=1>'.slice(0, 12);
    await addVia(p, '<b>壞</b>');
    check(!(await p.$('#learnerBar b b')) && (await barText(p)).includes('<b>壞</b>'), '名字有 HTML 也只當文字顯示：' + await barText(p));
    check(await p.$eval('#lessonSel', e => e.value) !== 'L6' || !(await p.textContent('#books [aria-pressed="true"], #books .active')).includes('八上'), '新學習者從預設冊課開始，不是「我的學習」的八上 L6');
    await p.goto(B() + HOME + '&tab=七上&lesson=L5'); await p.waitForSelector('#list .card');
    { const v = await p.$eval('#lessonSel', e => e.value), t = await p.evaluate(() => location.search); check(v === 'L5', '舊作業連結照網址打開七上 L5（' + v + t + '）'); }
    await p.goto(B() + HOME); await waitCard(p);
    check(await p.$eval('#lessonSel', e => e.value) === 'L5', '（' + await p.$eval('#lessonSel', e => e.value) + '）新學習者再回首頁：記得自己的七上 L5');
    await openPanel(p);
    await p.click('.lr-more[aria-label*="<b>壞</b>"]'); await p.fill('#lrRename', xss); await p.click('.lr-rename');
    await p.waitForSelector('.lr-msg');
    check(await p.evaluate(() => window.__x) === undefined && (await barText(p)).includes(xss), '改名成 HTML：不執行、照字顯示');
    await p.click('.lr-x');
    await pick(p, '我的學習');
    check(await p.$eval('#lessonSel', e => e.value) === 'L6' && (await barText(p)).startsWith('我的學習'), '換回「我的學習」：回到八上 L6');
    // 各頁顯示名字
    for (const [u, sel] of [['vocab.html?sheet=' + SID + '&tab=八上', 'h1 #learnerTag'], ['battle.html?sheet=' + SID + '&tab=八上', 'h1 #learnerTag'], ['record.html?sheet=' + SID, '#learnerTag'], ['exam.html?sheet=' + SID, '#whoBtn']]) {
      const q = await open(ctx, u);
      await q.waitForTimeout(1200);
      const t = await q.$eval(sel, e => e.hidden ? '(hidden)' : e.textContent.trim()).catch(() => '(none)');
      check(t.includes('我的學習'), u.split('?')[0] + ' 顯示目前學習者：' + t);
      check(q.errs.length === 0, u.split('?')[0] + ' 沒有程式錯誤 ' + q.errs.join(' / '));
      await q.close();
    }
    // 上限 6 位
    for (const n of ['A2', 'A3', 'A4', 'A5']) await addVia(p, n);
    await openPanel(p);
    await p.fill('#lrNew', 'A7'); await p.click('.lr-addbtn');
    check(/6/.test(await p.textContent('#lrAddErr')) && (await LL(p)).order.length === 6, '最多 6 位：第 7 位加不進去（' + await p.textContent('#lrAddErr') + '）');
    // 封存：目前的人不能封存
    const curName = 'A5';
    await p.click(`.lr-more[aria-label*="${curName}"]`);
    check(!(await p.$('.lr-archive')) && (await p.textContent('.lr-edit')).includes('先切換'), '這個分頁正在用的人不能封存');
    await p.click(`.lr-more[aria-label*="我的學習"]`);
    check(!(await p.$('.lr-archive')) && (await p.textContent('.lr-edit')).includes('不能封存'), '「我的學習」不能封存');
    await p.click('.lr-more[aria-label*="A2"]'); await p.click('.lr-archive'); await p.click('#cmOk');
    await p.waitForSelector('#lrArc');
    check(!(await p.$('.lr-pick:has-text("A2")')), '封存 A2：不在清單');
    await p.fill('#lrNew', 'A7'); await Promise.all([p.waitForNavigation(), p.click('.lr-addbtn')]);
    await waitCard(p);
    await openPanel(p);
    await p.click('#lrArc summary'); await p.click('#lrArc .lr-restore');
    check(/6/.test(await p.textContent('#lrArc .lr-err')), '已經 6 位時不能還原（先封存別人）：' + await p.textContent('#lrArc .lr-err'));
    await shot(p, 'panel-full');
    check(p.errs.length === 0, '沒有程式錯誤 ' + p.errs.join(' / '));
    await ctx.close();
  }

  console.log('\n## 多分頁：不同學習者同時練習、同時新增、封存別人正在用的人、返回快取');
  { const ctx = await ctxOf();
    const a = await open(ctx, HOME); await waitCard(a);
    await addVia(a, '弟弟');
    await pick(a, '我的學習');
    const b = await open(ctx, HOME); await waitCard(b);
    check((await barText(b)).startsWith('我的學習'), '新分頁：用上次的人（我的學習）');
    await pick(b, '弟弟');
    await a.reload(); await waitCard(a);
    check((await barText(a)).startsWith('我的學習') && (await barText(b)).startsWith('弟弟'), '分頁 A 重新整理還是「我的學習」，分頁 B 是弟弟（各分頁記自己的）');
    // 兩個分頁各念一句今日練習
    await a.goto(B() + HOME + '&tab=八上&lesson=L5&daily=1&step=read'); await readAll(a, 1);
    await b.goto(B() + HOME + '&tab=八上&lesson=L5&daily=1&step=read'); await readAll(b, 2);
    const L = await LL(a), did = idOf(L, '弟弟');
    const d = await lsAll(a);
    const me = JSON.parse(d[KEY]).days['2026-12-01'][SID + '|八上|L5'].s.length, bro = JSON.parse(d['enReadingPractice.u.' + did + '.daily.v1']).days['2026-12-01'][SID + '|八上|L5'].s.length;
    check(me === 1 && bro === 2, '兩個分頁同時練：我的學習 1 句、弟弟 2 句，各自存（' + me + '、' + bro + '）');
    // 兩個分頁幾乎同時新增
    await a.goto(B() + HOME); await waitCard(a); await b.goto(B() + HOME); await waitCard(b);
    await openPanel(a); await openPanel(b);
    await a.fill('#lrNew', '妹妹'); await b.fill('#lrNew', '表哥');
    await Promise.all([a.waitForNavigation(), b.waitForNavigation(), a.click('.lr-addbtn'), b.click('.lr-addbtn')]);
    await waitCard(a); await waitCard(b);
    const L2 = await LL(a);
    check(idOf(L2, '妹妹') && idOf(L2, '表哥') && L2.order.length === 4 && (await barText(a)).startsWith('妹妹') && (await barText(b)).startsWith('表哥'), '兩個分頁同時新增：兩位都在名單、各自是新增的人（' + L2.order.map(k => L2.list[k].name).join('、') + '）');
    // 分頁 B（表哥）練習中，分頁 A 封存表哥
    await pick(a, '我的學習');
    await openPanel(a); await a.click('.lr-more[aria-label*="表哥"]'); await a.click('.lr-archive'); await a.click('#cmOk'); await a.waitForSelector('#lrArc');
    await b.reload();
    await b.waitForSelector('#lrPanel.forced');
    check((await b.textContent('#lrPanel')).includes('已經封存') && !(await b.$('.lr-x')), '另一個分頁的人被封存：那個分頁重新打開時要選人（不能關掉）');
    await Promise.all([b.waitForNavigation(), b.click('.lr-pick:has-text("妹妹")')]);
    await waitCard(b);
    check((await barText(b)).startsWith('妹妹'), '選了妹妹之後照常使用');
    // 返回快取：記憶體裡的頁面是舊的人，分頁的人已經換了 → 重新載入
    await b.evaluate(id => sessionStorage.setItem('enReadingPractice.learner.tab', id), 'me');
    await Promise.all([b.waitForNavigation(), b.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })))]);
    await waitCard(b);
    check((await barText(b)).startsWith('我的學習'), '返回快取（上一頁還原舊畫面）時學習者不一樣：自動重新載入成這個分頁現在的人');
    // 練習中不顯示換人
    await b.goto(B() + HOME + '&tab=八上&lesson=L5&daily=1&step=read'); await b.waitForSelector('#list .card .daily-line');
    check(!(await b.isVisible('#learnerBar')) && !(await b.$('#learnerTag button')), '念句子時：沒有換人的按鈕（不能練到一半換人）');
    check(a.errs.length + b.errs.length === 0, '沒有程式錯誤 ' + a.errs.concat(b.errs).join(' / '));
    await ctx.close();
  }

  console.log('\n## 每次先問是誰');
  { const ctx = await ctxOf();
    const a = await open(ctx, HOME); await waitCard(a);
    await addVia(a, '弟弟');
    await openPanel(a); await a.click('#lrAbout summary'); await a.check('#lrAsk');
    check((await LL(a)).ask === true, '打開「每次先問」');
    const b = await open(ctx, 'vocab.html?sheet=' + SID + '&tab=八上');
    await b.waitForSelector('#lrPanel.forced');
    check((await b.textContent('#lrTitle')).includes('今天是誰') && !(await b.$('.lr-x')) && !(await b.$('#lrExam')), '新分頁先跳出「今天是誰在練習？」，沒有關閉和管理功能');
    await shot(b, 'ask');
    await Promise.all([b.waitForNavigation(), b.click('.lr-pick:has-text("我的學習")')]);
    await b.waitForSelector('h1 #learnerTag');
    check(!(await b.$('#lrPanel')) && (await b.textContent('h1 #learnerTag')).includes('我的學習'), '選了之後進到單字練習，標題顯示名字');
    await b.reload(); await b.waitForTimeout(800);
    check(!(await b.$('#lrPanel')), '同一個分頁重新整理不再問');
    check(a.errs.length + b.errs.length === 0, '沒有程式錯誤 ' + a.errs.concat(b.errs).join(' / '));
    await ctx.close();
  }

  console.log('\n## 會考單字本');
  { const seed = { [EKEY]: JSON.stringify({ v: 1, cur: 'a', students: {
      a: { name: '小明', created: '2026-11-01', last: '2026-11-30', set: { daily: 5, adv: false, spell: true, grade: 8, focus: '', method: 'quiz' }, screenAsked: 1, w: { 'apple|n.': { b: 1, st: 'r', due: '2026-12-01', seen: '2026-11-30', x: 1 } }, days: { '2026-11-30': { rev: [], new: ['apple|n.'], rd: [], nd: ['apple|n.'], done: 1 } }, stats: {}, weeks: {} },
      b: { name: '小華', created: '2026-11-01', last: '2026-11-20', set: { daily: 5, adv: false, spell: true, grade: 8, focus: '', method: 'quiz' }, screenAsked: 1, w: {}, days: {}, stats: {}, weeks: {} } } }), 'enReadingPractice.exam.device.v1': '{"a2hs":1}' };
    const ctx = await ctxOf();
    let p = await open(ctx, 'seed.txt');
    await p.evaluate(s => Object.keys(s).forEach(k => localStorage.setItem(k, s[k])), seed);
    await p.goto(B() + 'exam.html?sheet=' + SID);
    await p.waitForSelector('#who:not([hidden]) .who-link');
    const rows = await p.$$eval('.who-link', x => x.map(e => e.innerText.replace(/\s+/g, ' ')));
    check(rows.length === 2 && rows[0].includes('最後使用') && rows[0].includes('學過'), '第一次打開：列出兩份會考紀錄和辨識資訊（' + rows.join(' | ') + '）');
    check((await p.textContent('#addBtn')).includes('都不是'), '有「都不是，幫我建立新的」');
    await shot(p, 'exam-link');
    await p.click('.who-link:has-text("小明")'); await p.click('#cmOk');
    await p.waitForSelector('#whoBtn:not([hidden])');
    let L = await LL(p);
    check(L.list.me.exam === 'a' && L.list.me.name === '小明', '選了小明：我的學習對應小明，名字改成小明');
    await p.reload(); await p.waitForSelector('#whoBtn:not([hidden])');
    check(!(await p.isVisible('#who')), '之後直接用（不再問）');
    // 換另一個學習者（會考單字本裡面換人）
    await p.click('#whoBtn'); await p.waitForSelector('#lrPanel');
    await p.fill('#lrNew', '弟弟');
    await Promise.all([p.waitForNavigation(), p.click('.lr-addbtn')]);
    check(/exam\.html/.test(p.url()), '在會考單字本裡新增、換人：還是留在會考單字本');
    await p.waitForSelector('#who:not([hidden]) .who-link');
    const left = await p.$$eval('.who-link b', x => x.map(e => e.textContent).join());
    check(left === '小華', '弟弟：只列出還沒對應的小華（' + left + '）');
    await p.click('#addBtn'); await p.waitForSelector('#whoBtn:not([hidden])');
    L = await LL(p);
    const did = idOf(L, '弟弟'), dx = L.list[did].exam;
    let ex = JSON.parse(await p.evaluate(k => localStorage.getItem(k), EKEY));
    check(dx && ex.students[dx].name === '弟弟' && Object.keys(ex.students).length === 3 && ex.cur === 'a', '「都不是」：建立弟弟的新紀錄，小明、小華都還在，cur 還是小明');
    // 對戰的特別範圍讀目前學習者的會考紀錄
    const bt = await open(ctx, 'battle.html?sheet=' + SID + '&tab=會考');
    await bt.waitForSelector('.chip-special');
    const sp = await bt.$$eval('.chip-special', x => x.map(e => e.textContent).join());
    check(/錯題本（0）/.test(sp), '對戰（這個分頁是新分頁＝上次的人弟弟）：錯題本 0 個（' + sp + '）');
    await bt.close();
    // 新分頁是上次的人（弟弟）→ 換回小明
    p = await open(ctx, HOME); await waitCard(p);
    await pick(p, '小明');
    const bt2 = await open(ctx, 'battle.html?sheet=' + SID + '&tab=會考');
    await bt2.waitForSelector('.chip-special');
    const sp2 = await bt2.$$eval('.chip-special', x => x.map(e => e.textContent).join());
    check(/錯題本（1）/.test(sp2), '換回小明：對戰的錯題本是小明的 1 個字（' + sp2 + '）');
    await bt2.close();
    // 兩個分頁同一位學生：合併存檔＋提醒
    const e1 = await open(ctx, 'exam.html?sheet=' + SID); await e1.waitForSelector('#whoBtn:not([hidden])');
    const e2 = await open(ctx, 'exam.html?sheet=' + SID); await e2.waitForSelector('#whoBtn:not([hidden])');
    await e1.evaluate(() => { const s = ExamApp._store(); s.students[s.cur].w['bread|n.'] = { b: 2, st: '', due: '2026-12-03', seen: '2026-12-01' }; ExamApp._save(); });
    await e2.waitForSelector('#examNotice:not([hidden])', { timeout: 3000 }).catch(() => {});
    check((await e2.textContent('#examNotice')).includes('另一個分頁'), '另一個分頁改了同一位學生：顯示「只留一個分頁練習」的提醒');
    await e2.evaluate(() => { const s = ExamApp._store(); s.students[s.cur].w['milk|n.'] = { b: 1, st: '', due: '2026-12-02', seen: '2026-12-01' }; ExamApp._save(); });
    ex = JSON.parse(await e2.evaluate(k => localStorage.getItem(k), EKEY));
    check(ex.students.a.w['bread|n.'] && ex.students.a.w['milk|n.'] && ex.students.a.w['apple|n.'] && ex.students[dx], '兩個分頁各學一個字：合併存檔，兩個字都在，其他學生沒被蓋掉');
    // 取消對應時另一個分頁還開著
    await openPanel(p); await p.click('#lrExam summary'); await p.click('#lrExam .lr-unlink'); await p.click('#cmOk'); await p.waitForSelector('.lr-msg');
    await e1.evaluate(() => { const s = ExamApp._store(); s.students[s.cur].w['rice|n.'] = { b: 1, st: '', due: '2026-12-02', seen: '2026-12-01' }; ExamApp._save(); });
    ex = JSON.parse(await e1.evaluate(k => localStorage.getItem(k), EKEY));
    check(ex.students.a && ex.students.a.w['rice|n.'] && ex.students.a.w['bread|n.'], '取消對應時另一個分頁還在練：紀錄照樣存進小明那一份，沒有不見');
    check(!(await LL(p)).list.me.exam, '取消對應後名單沒有對應');
    await e1.close(); await e2.close();
    // 重新對應，然後刪除（設定頁兩次確認）
    const e3 = await open(ctx, 'exam.html?sheet=' + SID);
    await e3.waitForSelector('.who-link'); await e3.click('.who-link:has-text("小明")'); await e3.click('#cmOk');
    await e3.waitForSelector('#whoBtn:not([hidden])');
    await e3.evaluate(() => ExamApp._go('settings'));
    await e3.waitForSelector('#sDelMine', { state: 'visible' });
    await e3.click('#sDelMine');
    const m1 = await e3.textContent('#cmDialog'); await e3.click('#cmOk');
    const m2 = await e3.textContent('#cmDialog');
    check(/不能復原/.test(m1) && /再確認一次/.test(m2), '刪除要確認兩次，說明會不見什麼、不能復原');
    await Promise.all([e3.waitForNavigation(), e3.click('#cmOk')]);
    await e3.waitForSelector('#who:not([hidden]), #whoBtn:not([hidden])');
    ex = JSON.parse(await e3.evaluate(k => localStorage.getItem(k), EKEY));
    L = await LL(e3);
    check(!ex.students.a && ex.students.b && ex.students[dx] && !L.list.me.exam && L.list[did].exam === dx, '刪除小明的：只刪那一份、解除對應；小華和弟弟的都在');
    // 面板：已對應的紀錄沒有刪除按鈕
    const h2 = await open(ctx, HOME); await waitCard(h2); await openPanel(h2); await h2.click('#lrExam summary');
    const exRows = await h2.$$eval('#lrExam .lr-exam', x => x.map(e => ({ t: e.innerText, del: !!e.querySelector('.lr-delx') })));
    check(exRows.find(r => r.t.includes('弟弟')).del === false && exRows.find(r => r.t.includes('小華')).del === true, '學習者面板：已經對應的紀錄（弟弟）沒有刪除按鈕，沒對應的（小華）才有');
    check([p, e3, h2].every(x => x.errs.length === 0), '沒有程式錯誤 ' + [p, e3, h2].map(x => x.errs.join(' / ')).join(''));
    await ctx.close();
  }

  console.log('\n## 第一次用會考單字本（這台裝置沒有會考紀錄）：直接建立');
  { const ctx = await ctxOf();
    const p = await open(ctx, 'exam.html?sheet=' + SID);
    await p.waitForSelector('#whoBtn:not([hidden])');
    const L = await LL(p), ex = JSON.parse(await p.evaluate(k => localStorage.getItem(k), EKEY));
    check(L.list.me.exam && ex.students[L.list.me.exam].name === '我的學習' && !(await p.isVisible('#who')), '沒有任何會考紀錄：不用問名字，直接用學習者建立並對應');
    check(p.errs.length === 0, '沒有程式錯誤 ' + p.errs.join(' / '));
    await ctx.close();
  }

  console.log('\n## 課堂模式、教師專區、小考：不碰學習者和個人紀錄');
  { const ctx = await ctxOf();
    for (const u of ['index.html?sheet=' + SID + '&class=1', 'vocab.html?sheet=' + SID + '&tab=八上&class=1', 'battle.html?sheet=' + SID + '&tab=八上&class=1', 'exam.html?sheet=' + SID + '&class=1', 'record.html?sheet=' + SID + '&class=1', 'teacher-zone.html', 'quiz.html']) {
      const p = await open(ctx, u); await p.waitForTimeout(1500);
      const vis = await p.evaluate(() => [...document.querySelectorAll('#learnerBar, #learnerTag, #lrPanel')].some(e => !e.hidden && e.offsetParent !== null));
      const keys = Object.keys(await lsAll(p)).filter(k => /learner|\.u\.|prefs/.test(k));
      check(!vis && keys.length === 0 && p.errs.length === 0, u.split('?')[0] + (u.includes('class=1') ? '（課堂模式）' : '') + '：沒有學習者列、沒寫學習者資料、沒有程式錯誤 ' + keys.join() + p.errs.join(' / '));
      await p.close();
    }
    await ctx.close();
  }

  console.log('\n## 存檔失敗、名單壞掉');
  { const ctx = await ctxOf({ failKey: LKEY });
    const p = await open(ctx, HOME); await waitCard(p);
    await openPanel(p);
    await p.fill('#lrNew', '弟弟'); await p.click('.lr-addbtn');
    check(/沒有存進去/.test(await p.textContent('#lrAddErr')) && (await barText(p)).startsWith('我的學習'), '名單存不進去：顯示沒辦法儲存，還是「我的學習」（' + await p.textContent('#lrAddErr') + '）');
    check(p.errs.length === 0, '沒有程式錯誤 ' + p.errs.join(' / '));
    await ctx.close();
  }
  { const ctx = await ctxOf({ seed: { [LKEY]: '{壞掉', 'enReadingPractice.u.lab12cd.daily.v1': JSON.stringify({ v: 1, lessons: {}, days: { '2026-11-30': {} } }), [KEY]: JSON.stringify({ v: 1, lessons: {} }) } });
    const p = await open(ctx, HOME); await waitCard(p);
    check((await barText(p)).includes('要處理'), '名單壞掉：學習者列顯示「學習者名單要處理」');
    let d = await lsAll(p);
    check(d[LKEY] === '{壞掉' && d['enReadingPractice.learners.bak.v1'] === '{壞掉', '只是打開：壞掉的名單原樣保留（沒被蓋掉），另外備份一份');
    await openPanel(p);
    check((await p.textContent('#lrRecover')).includes('紀錄 12cd'), '找回學習者：列出還有紀錄但名單沒有的人');
    await p.click('.lr-recover'); await p.waitForSelector('.lr-msg');
    d = await lsAll(p);
    check(d['enReadingPractice.learners.bak.v1'] === '{壞掉' && JSON.parse(d[LKEY]).list.lab12cd && d['enReadingPractice.u.lab12cd.daily.v1'], '找回：備份還在，名單重建並加回那位學習者，紀錄沒動');
    await shot(p, 'recover');
    check(p.errs.length === 0, '沒有程式錯誤 ' + p.errs.join(' / '));
    await ctx.close();
  }

  console.log('\n## 版面：學習者多的時候、各種螢幕');
  { const ctx = await ctxOf({ viewport: { width: 360, height: 640 } });
    const p = await open(ctx, HOME); await waitCard(p);
    await addVia(p, '一二三四五六七八九十一二');
    const r = await p.evaluate(() => { const b = document.querySelector('#learnerBar button').getBoundingClientRect(), g = document.getElementById('dailyGo').getBoundingClientRect(); return { w: b.right, go: g.bottom, h: innerHeight, sw: document.documentElement.scrollWidth }; });
    check(r.w <= 360 && r.sw <= 360 && r.go <= r.h, '360×640、12 個字的名字：學習者列不超出畫面、今日主按鈕還在第一個畫面（' + JSON.stringify(r) + '）');
    await shot(p, 'home-many-360');
    await openPanel(p);
    const pw = await p.evaluate(() => { const s = document.querySelector('.lr-sheet'); return { sw: s.scrollWidth, cw: s.clientWidth }; });
    check(pw.sw <= pw.cw, '面板沒有橫向捲動');
    for (const vp of [{ width: 320, height: 568 }, { width: 1920, height: 1080 }]) {
      await p.setViewportSize(vp); await p.waitForTimeout(200);
      const ok = await p.evaluate(() => { const s = document.querySelector('.lr-sheet').getBoundingClientRect(); return s.left >= 0 && s.right <= innerWidth && s.top >= 0; });
      check(ok, vp.width + '×' + vp.height + '：面板在畫面內');
      await shot(p, 'panel-' + vp.width);
    }
    check(p.errs.length === 0, '沒有程式錯誤 ' + p.errs.join(' / '));
    await ctx.close();
  }

  await browser.close();
  process.exit(H.done() ? 1 : 0);
})().catch(e => { console.log('✘ 例外：' + e.stack); console.log('\n通過 ' + H.result().ok + '，失敗 ' + (H.result().bad + 1)); process.exit(1); });
