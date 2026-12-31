// 階段 2a+：我的學習紀錄（首頁入口、record.html、自動記錄）。輔助函式和 daily.js 相同（真實八上資料、假的語音）
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const B = process.env.BASE || 'http://127.0.0.1:8799/', OUT = process.env.OUT || '.';
const REAL = process.env.REALDATA || path.join(__dirname, '..', '.realdata');
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const OTHER = 'OTHERsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ012345';
const KEY = 'enReadingPractice.daily.v1';
const toCsv = rows => rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
const read = n => fs.readFileSync(path.join(REAL, n), 'utf8');
const S9 = toCsv([['課次', '編號', '分類', '英文句子', '中文翻譯', '小提醒'], ['L1', '1', 'Reading', 'We will take the exam in May.', '我們五月考試。', '']]);
const W9 = toCsv([['課次', '編號', '單字', '詞性', '中文', '必背', '備註'], ['L1', '1', 'exam', 'n.', '考試', '✓', '']]);
const tabsFor = id => id === OTHER
  ? [['九上', '1', S9], ['九上單字', '2', W9], ['八上', '3', read('八上.csv')], ['八上單字', '4', read('八上單字.csv')]]
  : [['七上', '1', read('七上.csv')], ['七上單字', '2', read('七上單字.csv')], ['八上', '3', read('八上.csv')], ['八上單字', '4', read('八上單字.csv')]];
async function sheetRoute(route) {
  const u = decodeURIComponent(route.request().url()); const h = { 'access-control-allow-origin': '*' };
  const tabs = tabsFor(u.includes(OTHER) ? OTHER : SID);
  if (u.includes('/htmlview')) {
    const title = u.includes(OTHER) ? '王老師的超級長長長長長的英文句子試算表（九年級會考衝刺版）' : '測試';
    return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: `<html><head><title>${title} - Google 雲端硬碟</title></head><body><script>${tabs.map(t => `items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>` });
  }
  const gid = (u.match(/gid=(\d+)/) || [])[1]; const t = tabs.find(x => x[1] === gid) || tabs[0];
  return route.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: t[2] });
}
function mocks(opt) {
  window.__spoken = []; window.__srNext = []; window.__say = window.__srNext;
  const ss = window.speechSynthesis;
  if (ss) { ss.speak = u => { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 20); }; ss.cancel = () => {}; }
  if (opt.today) window.__DAILY_TODAY = opt.today;
  if (opt.noSR) { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; }
  else {
    class FakeSR {
      start() { setTimeout(() => {
        const t = window.__srNext.length ? window.__srNext.shift() : '';
        if (t) { const r = [{ transcript: t }]; r.isFinal = true; this.onresult && this.onresult({ results: [r] }); }
        else this.onerror && this.onerror({ error: 'no-speech' });
        setTimeout(() => this.onend && this.onend(), 20);
      }, 30); }
      stop() {} abort() {}
    }
    window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  }
  if (opt.failSave) {   // 每日練習的紀錄存不進去（空間不夠、私密瀏覽）
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === 'enReadingPractice.daily.v1') throw new Error('QuotaExceededError'); return orig.call(this, k, v); };
  }
  if (opt.seed) Object.keys(opt.seed).forEach(k => { if (!sessionStorage.getItem('seeded:' + k)) { localStorage.setItem(k, opt.seed[k]); sessionStorage.setItem('seeded:' + k, '1'); } });
}
let ok = 0, bad = 0;
function check(c, m) { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } }
let browser;
async function newCtx(o = {}) {
  const ctx = await browser.newContext(o.device || { viewport: o.viewport || { width: 412, height: 800 }, hasTouch: !o.desktop, isMobile: !o.desktop });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route(/\.mp3$/, r => r.fulfill({ status: 404, body: '' }));
  await ctx.route('**/api/asr', r => r.abort());   // 假裝沒有 AI 幫忙聽：真的連得到測試站時，「我已經念過了」會被收起來
  if (o.fail) await ctx.route('https://docs.google.com/**', r => r.abort());
  else await ctx.route('https://docs.google.com/**', sheetRoute);
  await ctx.addInitScript(mocks, { noSR: !!o.noSR, today: o.today || '2026-12-01', failSave: !!o.failSave, seed: o.seed || null });
  return ctx;
}
async function go(ctx, url, today) {
  const page = await ctx.newPage(); page.errs = [];
  page.on('pageerror', e => page.errs.push(e.message));
  if (today) await page.addInitScript(t => { window.__DAILY_TODAY = t; }, today);
  await page.goto(B + url);
  return page;
}
const store = page => page.evaluate(k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return 'BAD'; } }, KEY);
const cardText = page => page.$eval('#dailyCard', e => e.innerText.replace(/\s+/g, ' ').trim());
const runInfo = page => page.evaluate(() => { const r = VocabPractice._run(); return r && { mode: r.mode, phase: r.phase, i: r.i, daily: r.daily, q: r.q && { answer: r.q.answer }, sp: r.sp && { en: r.sp.w.en, blanks: r.sp.blanks, bank: r.sp.bank }, step: r.step, group: r.group && r.group.map(w => w.en) }; });
async function waitCard(page) { await page.waitForFunction(() => { const c = document.getElementById('dailyCard'); return c && !c.hidden && c.innerText.trim(); }, null, { timeout: 10000 }); }

// 單字練習的今日練習：從開始畫面一路練到結果（每個字都答對）；stopAfter＝選擇題答對幾題後離開
async function playWords(page, stopAfter) {
  await page.waitForSelector('#dailyGo', { timeout: 10000 });
  await page.click('#dailyGo');
  let answered = 0;
  for (let guard = 0; guard < 200; guard++) {
    if (await page.$('.group-result')) return 'done';
    const r = await runInfo(page);
    if (!r || r.mode !== 'learn') { await page.waitForTimeout(100); continue; }
    if (r.phase === 'intro') { await page.click('#nextBtn'); await page.waitForTimeout(30); continue; }
    if (r.phase === 'say') {
      const w = r.group[r.i]; await page.evaluate(w => window.__srNext.push(w), w); await page.click('#micBtn');
      await page.waitForFunction(([w, i]) => { const x = VocabPractice._run(); return x.phase !== 'say' || x.i !== i; }, [w, r.i], { timeout: 5000 }); continue;
    }
    if (r.phase === 'quiz' && r.q) {
      const opts = await page.$$('#qOpts .opt:not([disabled])');
      if (!opts.length) { await page.waitForTimeout(80); continue; }
      for (const b of opts) if ((await b.textContent()).trim() === r.q.answer) { await b.click(); break; }
      answered++;
      if (stopAfter && answered >= stopAfter) { await page.waitForTimeout(700); return 'stopped'; }
      await page.waitForFunction(a => { const x = VocabPractice._run(); return !x.q || x.q.answer !== a || x.phase !== 'quiz'; }, r.q.answer, { timeout: 5000 }).catch(() => {});
      continue;
    }
    if (r.phase === 'spell' && r.sp) {
      if (await page.$('#slots.right')) { await page.waitForTimeout(100); continue; }
      const used = new Set(), order = [];
      r.sp.blanks.forEach(p => { const t = r.sp.bank.findIndex((c, i) => !used.has(i) && c.toLowerCase() === r.sp.en[p].toLowerCase()); used.add(t); order.push(t); });
      page.spellSteps = (page.spellSteps || []).concat([r.step]);
      for (const t of order) await page.click(`#bank .tile[data-t="${t}"]`);
      await page.waitForFunction(en => { const x = VocabPractice._run(); return x.phase !== 'spell' || !x.sp || x.sp.w.en !== en || document.querySelector('.group-result'); }, r.sp.en, { timeout: 6000 }).catch(() => {});
      continue;
    }
    await page.waitForTimeout(80);
  }
  return 'timeout';
}


// ===== 階段 2a+：我的學習紀錄（首頁入口、record.html、自動記錄） =====
const recStore = page => page.evaluate(k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return 'BAD'; } }, KEY);
const recSum = page => page.$eval('#recordSum', e => e.innerText.replace(/\s+/g, ' ').trim());
// 念句子：每一句都開口念（假的語音辨識回傳整句）
async function readAll(page, n, from) {
  await page.waitForSelector('#list .card .daily-line');
  const cards = await page.$$('#list .card');
  for (let i = from || 0; i < (n == null ? cards.length : n); i++) {
    const en = await cards[i].$eval('.en', e => e.textContent);
    await page.evaluate(t => window.__srNext.push(t), en);
    await (await cards[i].$('.btn-speak')).click();
    await page.waitForFunction(k => document.querySelectorAll('.daily-line.done').length >= k, i + 1, { timeout: 6000 });
  }
}
async function fullDay(ctx, url, today) {
  const page = await go(ctx, url + '&daily=1', today);
  await waitCard(page);
  await Promise.all([page.waitForURL(/vocab\.html/), page.click('#dailyGo')]);
  if (today) await page.evaluate(t => { window.__DAILY_TODAY = t; }, today);
  const r = await playWords(page);
  await Promise.all([page.waitForURL(/index\.html/), page.click('#toRead')]);
  await readAll(page);
  return { page, r };
}
const OTHERS = {   // 其他功能的紀錄：2a+ 不可以動到
  'enReadingPractice.stars.v1': JSON.stringify({ chunk: { [SID + '|八上|L5_1']: 1 }, puzzle: { [SID + '|八上|L5_2']: 1 } }),
  'enReadingPractice.battle.hidden.v1': JSON.stringify({ books: { [SID + '|八上']: { unlocked: { L5: '2026-11-30' } } } }),
  'enReadingPractice.exam.v1': JSON.stringify({ v: 1, cur: 'a', students: { a: { name: '小明', w: {}, days: { '2026-11-30': { done: 1 } }, stats: {}, weeks: {} } } }),
  'enReadingPractice.battle.v1': JSON.stringify({ best: { [SID + '|八上|L6']: { ms: 50000, combo: 5, correct: 10, total: 10, date: '2026-11-30' } } })
};

(async () => {
  browser = await chromium.launch();
  if (!fs.existsSync(path.join(REAL, '八上.csv'))) { check(false, '需要真實資料：先跑 node tests/fetch-real-data.js'); console.log('\n通過 ' + ok + '，失敗 ' + bad); process.exit(1); }
  const base = 'index.html?sheet=' + SID + '&tab=八上&lesson=L6';
  const sc = SID + '|八上|L6';

  console.log('\n## 1. 首頁入口：位置、內容、只開網站不打卡');
  { const ctx = await newCtx({ viewport: { width: 360, height: 640 } });
    const page = await go(ctx, base.replace('&lesson=L6', '') );
    await waitCard(page);
    check(await page.isVisible('#recordLink'), '首頁有「我的學習紀錄」');
    const pos = await page.evaluate(() => { const c = document.getElementById('dailyCard').getBoundingClientRect(), r = document.getElementById('recordLink').getBoundingClientRect(), f = document.querySelector('.hub-free').getBoundingClientRect(); return { c: c.bottom, r: r.top, rb: r.bottom, f: f.top, h: r.height }; });
    check(pos.r >= pos.c && pos.rb <= pos.f, '入口在今日卡片下面、自由練習上面：' + JSON.stringify(pos));
    check(pos.h >= 44, '入口夠大好點（高 ' + Math.round(pos.h) + 'px）');
    const main = await page.evaluate(() => { const a = getComputedStyle(document.getElementById('dailyGo')), b = getComputedStyle(document.getElementById('recordLink')); return [a.backgroundColor, b.backgroundColor, a.fontSize, getComputedStyle(document.querySelector('#recordLink b')).fontSize]; });
    check(main[0] !== main[1] && parseFloat(main[2]) > parseFloat(main[3]), '入口比主按鈕低調（顏色、字級不同）：' + main.join(' / '));
    check((await recSum(page)).includes('這個月還沒有紀錄'), '還沒練：' + await recSum(page));
    const href = await page.getAttribute('#recordLink', 'href');
    check(href.startsWith('record.html?sheet=' + SID + '&tab=') && !(await page.$('#moreBox #recordLink2')), '入口網址帶試算表、冊別、課次（延伸學習不再重複放入口）：' + href);
    check(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(await page.textContent('#recordLink')), '入口沒有表情符號');
    // 只開網站、打開遊戲、自由單字練習：都不打卡
    const b = await ctx.newPage(); await b.goto(B + 'battle.html?sheet=' + SID + '&tab=八上&lesson=L6'); await b.waitForTimeout(1500); await b.close();
    const v = await ctx.newPage(); await v.goto(B + 'vocab.html?sheet=' + SID + '&tab=八上&lesson=L6'); await v.waitForTimeout(1500); await v.close();
    check(await recStore(page) === null, '只開首頁、對戰、自由單字練習：不寫任何每日紀錄');
    await page.screenshot({ path: path.join(OUT, 'record-home-360.png') });
    check(page.errs.length === 0, '沒有程式錯誤 ' + page.errs.join(' / '));
    await ctx.close(); }

  console.log('\n## 2. 完整做完一天：自動記錄、首頁和紀錄頁顯示');
  { const ctx = await newCtx({ seed: OTHERS });
    const { page, r } = await fullDay(ctx, base);
    check(r === 'done', '單字練完：' + r);
    const s = await recStore(page), e = s.days && s.days['2026-12-01'] && s.days['2026-12-01'][sc];
    check(e && e.w.length === 5 && e.s.length === 3 && e.wt === 5 && e.st === 3 && e.full === 1, '當天紀錄：5 個字、3 句、完整完成：' + JSON.stringify(e));
    check(s.since === '2026-12-01', '紀錄開始日＝第一次完成的那天');
    check(s.lessons[sc].plan.sents.join() === 'L6_1,L6_2,L6_3' && Object.keys(s.lessons[sc].plan.wd).length === 5, '2a 的計畫和完成紀錄照舊');
    const others = await page.evaluate(keys => keys.map(k => localStorage.getItem(k)), Object.keys(OTHERS));
    check(others.every((v, i) => v === OTHERS[Object.keys(OTHERS)[i]]), '分段跟讀和句子重組星星、隱藏魔王、會考單字本、對戰紀錄：一個字都沒變');
    const stars = await page.evaluate(() => JSON.parse(localStorage.getItem('enReadingPractice.wordStars.v1') || '{}'));
    check(Object.keys(stars['TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456' + '|八上'] || {}).length >= 5, '單字星星照 2a 規則增加（今日練習的字）');
    await page.click('#dailyEnd [data-end="home"]');
    await waitCard(page);
    check((await recSum(page)).replace(/\s/g, '') === '本月有學習1天・完成每日任務1天', '回首頁：入口直接顯示「' + await recSum(page) + '」');
    await Promise.all([page.waitForURL(/record\.html/), page.click('#recordLink')]);
    await page.waitForSelector('#recGrid .rc-d');
    check((await page.textContent('#recToday')).includes('今天完成每日任務了'), '紀錄頁：今天完成每日任務了');
    check(await page.$eval('.rc-d[data-date="2026-12-01"]', e => e.className).then(c => /full/.test(c) && /today/.test(c)), '月曆：12/1 是「完成每日任務」');
    const stats = await page.$$eval('#recStats .rs b', x => x.map(e => +e.textContent));
    check(stats.join() === '1,1,5,3', '本月統計：有學習 1 天、完成 1 天、單字 5、句子 3（' + stats.join() + '）');
    check(await page.$eval('.rc-d[data-date="2026-12-02"]', e => e.disabled && /future/.test(e.className)), '未來日期：淡化、不能點');
    await page.click('.rc-d[data-date="2026-12-01"]');
    await page.waitForSelector('#recDay:not([hidden])');
    const dt = await page.textContent('#recDay');
    check(/八上 第 6 課/.test(dt) && /完成 5 個/.test(dt) && /念完 3 句/.test(dt) && /第 1、2、3 句/.test(dt) && (await page.$$('#recDay .rd-words li')).length === 5, '點 12/1：看得到課次、5 個單字、第 1～3 句');
    await page.screenshot({ path: path.join(OUT, 'record-page-412.png'), fullPage: true });
    const before = JSON.stringify(await recStore(page));
    for (let i = 0; i < 3; i++) await page.reload();
    await page.waitForSelector('#recGrid .rc-d');
    check(JSON.stringify(await recStore(page)) === before, '紀錄頁反覆重新整理：不寫入、不改紀錄');
    await Promise.all([page.waitForURL(/index\.html/), page.click('#recBack')]);
    await waitCard(page);
    check(await page.isVisible('#hub') && !new URL(page.url()).searchParams.get('home') && new URL(page.url()).searchParams.get('lesson') === 'L6', '紀錄頁的「首頁」：回到首頁（入口打開、同一冊同一課）');
    // 同一天再練一次：天數、練習量不重複
    await page.click('#dailyGo'); await page.waitForSelector('#list .card .daily-line');
    await readAll(page);
    const s2 = await recStore(page);
    check(s2.days['2026-12-01'][sc].s.length === 3 && s2.days['2026-12-01'][sc].w.length === 5, '同一天再念一次今天的句子：不重複計算');
    check(page.errs.length === 0, '沒有程式錯誤 ' + page.errs.join(' / '));
    await ctx.close(); }

  console.log('\n## 3. 部分完成、跨日、跨課');
  { const ctx = await newCtx();
    let page = await go(ctx, base + '&daily=1&step=read');
    await readAll(page, 1);   // 只念 1 句就離開
    await page.close();
    page = await go(ctx, base);
    await waitCard(page);
    const sum1 = (await recSum(page)).replace(/\s/g, '');
    const s1 = await recStore(page), e1 = s1.days['2026-12-01'][sc];
    check(sum1 === '本月有學習1天・完成每日任務0天' && !e1.full, '只練了一部分：有學習 1 天、完成 0 天（' + sum1 + '）');
    await page.close();
    // 12/2：念完新的句子（單字不練）＋另一課練完整
    const r2 = await fullDay(ctx, 'index.html?sheet=' + SID + '&tab=八上&lesson=L5', '2026-12-02');
    page = r2.page;
    await page.close();
    page = await go(ctx, base + '&daily=1', '2026-12-02');
    await waitCard(page);
    await page.click('#dailyReadAlt');
    await readAll(page, 1);
    await page.close();
    page = await go(ctx, 'record.html?sheet=' + SID + '&tab=八上&lesson=L6', '2026-12-02');
    await page.waitForSelector('#recGrid .rc-d');
    const cls = await page.$$eval('.rc-d[data-date]', x => x.filter(e => /full|part/.test(e.className)).map(e => e.getAttribute('data-date') + ':' + (/full/.test(e.className) ? 'full' : 'part')));
    check(cls.join() === '2026-12-01:part,2026-12-02:full', '月曆：12/1 部分完成、12/2 完整完成（' + cls.join() + '）');
    const st = await page.$$eval('#recStats .rs b', x => x.map(e => +e.textContent));
    check(st[0] === 2 && st[1] === 1, '同一天練兩課：天數只算 1 天（有學習 2、完成 1：' + st.join() + '）');
    await page.click('.rc-d[data-date="2026-12-02"]');
    const dt = await page.textContent('#recDay');
    check(/第 5 課/.test(dt) && /第 6 課/.test(dt) && /完成每日任務/.test(dt), '點 12/2：兩課分開列出');
    const tt = await page.textContent('#recToday');
    check(/第 5 課/.test(tt) && /第 6 課/.test(tt), '今天的進度：兩課都列出');
    await page.screenshot({ path: path.join(OUT, 'record-two-days-412.png'), fullPage: true });
    check(page.errs.length === 0, '沒有程式錯誤 ' + page.errs.join(' / '));
    await ctx.close(); }

  console.log('\n## 4. 跨午夜：昨天的任務午夜後做完，不算今天完整完成');
  { const ctx = await newCtx();
    const page = await go(ctx, base + '&daily=1&step=read', '2026-12-01');
    await page.waitForSelector('#list .card .daily-line');
    await readAll(page, 2);
    await page.evaluate(() => { window.__DAILY_TODAY = '2026-12-02'; });   // 頁面開著過了午夜
    await readAll(page, 3, 2);   // 只念第 3 句
    const s = await recStore(page);
    const d1 = s.days['2026-12-01'][sc], d2 = s.days['2026-12-02'] && s.days['2026-12-02'][sc];
    check(d1.s.length === 2 && !d1.full, '12/1：午夜前念的 2 句，部分完成：' + JSON.stringify(d1));
    check(d2 && d2.s.join() === 'L6_3' && !d2.full, '12/2：午夜後念的第 3 句算有練習，不算完整完成：' + JSON.stringify(d2));
    check(s.lessons[sc].plan.date === '2026-12-01' && Object.keys(s.lessons[sc].plan.sd).length === 3, '原本的計畫照 2a 規則記成句子都念完（續練不受影響）');
    const p2 = await go(ctx, base + '&daily=1', '2026-12-02');
    await waitCard(p2);
    const t = await cardText(p2);
    check(/句子\s*0\s*\/\s*3/.test(t), '12/2 打開首頁：新的一天的計畫（' + t + '）');
    check(page.errs.length === 0 && p2.errs.length === 0, '沒有程式錯誤');
    await ctx.close(); }

  console.log('\n## 5. 兩個分頁同時練、快速連點');
  { const ctx = await newCtx({ noSR: true });
    const A = await go(ctx, base + '&daily=1&step=read');
    await A.waitForSelector('#list .card .daily-line');
    const Bp = await go(ctx, 'vocab.html?sheet=' + SID + '&tab=八上&lesson=L6&daily=1');
    await Bp.waitForSelector('#dailyGo');
    const selfBtn = await (await A.$$('#list .card'))[0].$('.daily-self');
    for (let i = 0; i < 6; i++) await selfBtn.click({ force: true }).catch(() => {});   // 快速連點「我已經念過了」
    await A.waitForFunction(() => document.querySelectorAll('.daily-line.done').length === 1);
    await playWords(Bp);   // 另一個分頁（打開時還不知道 A 念了句子）把單字練完
    const s = await recStore(A);
    check(s.lessons[sc].plan.sd.L6_1 === 'self' && Object.keys(s.lessons[sc].plan.wd).length === 5, '兩個分頁各存一次：句子和單字都在（沒有互相蓋掉）：' + JSON.stringify(s.lessons[sc].plan.sd) + JSON.stringify(s.lessons[sc].plan.wd));
    check(s.days['2026-12-01'][sc].s.length === 1 && s.days['2026-12-01'][sc].w.length === 5, '連點 6 次「我已經念過了」：只記 1 句；兩個分頁的紀錄合併');
    await (await (await A.$$('#list .card'))[1].$('.daily-self')).click();
    const s2 = await recStore(A);
    check(Object.keys(s2.lessons[sc].plan.wd).length === 5 && s2.days['2026-12-01'][sc].w.length === 5, 'A 再存一次：B 練的單字還在');
    check(A.errs.length === 0 && Bp.errs.length === 0, '沒有程式錯誤 ' + A.errs.concat(Bp.errs).join(' / '));
    await ctx.close(); }

  console.log('\n## 6. 課堂模式、範例資料、存不進去');
  { const seed = { [KEY]: JSON.stringify({ v: 1, since: '2026-11-20', lessons: {}, days: { '2026-11-30': { [sc]: { w: ['vendor|小販'], s: ['L6_1'], full: 1 } } } }) };
    const ctx = await newCtx({ seed });
    const page = await go(ctx, base + '&class=1');
    await waitCard(page);
    check(await page.isHidden('#recordLink'), '課堂模式：首頁不顯示我的學習紀錄');
    const r = await go(ctx, 'record.html?sheet=' + SID + '&class=1');
    await r.waitForSelector('.rec-class');
    check(!(await r.$('#recGrid')) && !(await r.textContent('body')).includes('小販'), '課堂模式打開紀錄頁：不顯示個人紀錄');
    check(JSON.stringify(await recStore(r)) === seed[KEY], '課堂模式：每日紀錄一個字都沒變');
    await ctx.close();
    const c2 = await newCtx({ fail: true });
    const p2 = await go(c2, 'index.html?sheet=' + SID + '&tab=八上&lesson=L6');
    await p2.waitForTimeout(2500);
    check(await p2.isHidden('#dailyCard') && await recStore(p2) === null, '讀不到試算表（範例句子）：沒有今日卡片，不寫紀錄');
    await c2.close();
    const c3 = await newCtx({ failSave: true });
    const { page: p3, r: r3 } = await fullDay(c3, base);
    const endT = await p3.textContent('#dailyEnd');
    check(r3 === 'done' && endT.includes('今天的句子念完了') && endT.includes('沒辦法儲存'), '存不進去：照常練完（換頁後單字進度存不住，和 2a 相同），顯示「沒辦法儲存」提醒');
    check(p3.errs.length === 0, '存不進去：沒有程式錯誤 ' + p3.errs.join(' / '));
    await c3.close(); }

  console.log('\n## 7. 切換試算表、月份切換、竄改網址和紀錄');
  { const evil = '<img src=x onerror="window.__xss=1">';
    const seed = { [KEY]: JSON.stringify({ v: 1, since: '2026-10-15', lessons: {}, days: {
      '2026-10-20': { [sc]: { w: ['a|甲'], s: ['L6_1'], wt: 1, st: 1, full: 1 } },
      '2026-11-03': { [sc]: { w: [evil + '|' + evil], s: [], wt: 5, st: 3 } },
      '2026-11-04': { [OTHER + '|九上|L1']: { w: ['exam|考試'], s: ['L1_1'], wt: 1, st: 1, full: 1 } },
      'garbage': 5, '2026-11-05': 'x'
    } }) };
    const ctx = await newCtx({ seed });
    let page = await go(ctx, 'record.html?sheet=' + SID);
    await page.waitForSelector('#recGrid .rc-d');
    check(await page.$eval('#recPrev', b => !b.disabled) && await page.$eval('#recNext', b => b.disabled), '這個月：可以往前、不能往後');
    await page.click('#recPrev');
    check((await page.textContent('#recTitle')).includes('11 月'), '上個月：11 月');
    const nov = await page.$$eval('.rc-d[data-date]', x => x.filter(e => /full|part/.test(e.className)).map(e => e.getAttribute('data-date')));
    check(nov.join() === '2026-11-03', '11 月只看到這份試算表的紀錄（另一份試算表的 11/4 不混進來）：' + nov.join());
    await page.click('.rc-d[data-date="2026-11-03"]');
    await page.waitForTimeout(200);
    check(!(await page.evaluate(() => window.__xss)) && (await page.textContent('#recDay')).includes('<img'), '紀錄被塞了 HTML：當成文字顯示，不會執行');
    await page.click('#recPrev');
    check(await page.$eval('#recPrev', b => b.disabled) && (await page.textContent('#recTitle')).includes('10 月'), '10 月（紀錄開始的月份）：不能再往前');
    const oct = await page.$$eval('#recStats .rs b', x => x.map(e => +e.textContent));
    check(oct.join() === '1,1,1,1', '10 月統計：' + oct.join());
    check((await page.textContent('#recSince')).includes('2026 年 10 月 15 日'), '標示紀錄開始日期');
    await page.close();
    page = await go(ctx, 'record.html?sheet=' + OTHER + '&month=2026-11');
    await page.waitForSelector('#recGrid .rc-d');
    const o = await page.$$eval('.rc-d[data-date]', x => x.filter(e => /full|part/.test(e.className)).map(e => e.getAttribute('data-date')));
    check(o.join() === '2026-11-04', '換成另一份試算表：只看到那一份的紀錄（' + o.join() + '）');
    await page.close();
    for (const q of ['?sheet=%3Cscript%3Ewindow.__xss%3D1%3C%2Fscript%3E', '?month=abc', '?month=2099-01', '?tab=%3Cb%3E&lesson=%22%3E%3Cimg%20src%3Dx%20onerror%3Dwindow.__xss%3D1%3E']) {
      page = await go(ctx, 'record.html' + q);
      await page.waitForTimeout(400);
      const okp = !(await page.evaluate(() => window.__xss)) && page.errs.length === 0;
      const title = await page.$('#recTitle') ? await page.textContent('#recTitle') : '';
      check(okp && !/2099/.test(title), '竄改網址 ' + decodeURIComponent(q) + '：不執行、不當機（' + (title || (await page.textContent('main')).slice(0, 30).trim()) + '）');
      await page.close();
    }
    page = await go(ctx, base);
    await waitCard(page);
    check(page.errs.length === 0 && (await recSum(page)).includes('還沒有紀錄'), '紀錄有壞掉的日期：首頁照常，本月沒有紀錄');
    await ctx.close(); }

  console.log('\n## 8. 各種螢幕、舊裝置、表情符號');
  { const seed = { [KEY]: JSON.stringify({ v: 1, since: '2026-11-01', lessons: {}, days: { '2026-12-01': { [sc]: { w: ['vendor|小販'], s: ['L6_1'], wt: 5, st: 3 } } } }) };
    for (const vp of [{ width: 320, height: 568 }, { width: 360, height: 640 }, { width: 412, height: 915 }, { width: 768, height: 1024 }, { width: 1920, height: 1080 }]) {
      const ctx = await newCtx({ viewport: vp, seed, desktop: vp.width > 1000 });
      const page = await go(ctx, 'record.html?sheet=' + SID);
      await page.waitForSelector('#recGrid .rc-d');
      const m = await page.evaluate(() => {
        const d = [...document.querySelectorAll('.rc-d[data-date]')].map(e => e.getBoundingClientRect());
        const font = parseFloat(getComputedStyle(document.querySelector('.rc-d')).fontSize);
        return { sw: document.documentElement.scrollWidth, w: innerWidth, minW: Math.min(...d.map(r => r.width)), minH: Math.min(...d.map(r => r.height)), font, statFont: parseFloat(getComputedStyle(document.querySelector('.rs b')).fontSize), arrows: [...document.querySelectorAll('.rec-arrow')].map(b => b.getBoundingClientRect().height) };
      });
      check(m.sw <= m.w && m.minW >= (vp.width < 350 ? 33 : 36) && m.minH >= 44 && m.font >= 15 && m.statFont >= 24 && m.arrows.every(h => h >= 44), vp.width + '×' + vp.height + '：不左右捲動、日期格 ' + Math.round(m.minW) + '×' + Math.round(m.minH) + 'px、日期字 ' + m.font + 'px、統計數字 ' + m.statFont + 'px');
      if (vp.width === 360) {
        const grid = await page.$eval('#recStats', e => Math.round(e.getBoundingClientRect().bottom));
        await page.screenshot({ path: path.join(OUT, 'record-360.png') });
        await page.screenshot({ path: path.join(OUT, 'record-360-full.png'), fullPage: true });
        check(true, '360×640：統計在 ' + grid + 'px（捲一下就看到，不縮小字）');
      }
      if (vp.width === 1920) await page.screenshot({ path: path.join(OUT, 'record-1920.png') });
      const txt = await page.evaluate(() => document.body.innerText + [...document.querySelectorAll('[aria-label],[title]')].map(e => (e.getAttribute('aria-label') || '') + (e.title || '')).join(''));
      check(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}]/u.test(txt), vp.width + '：畫面沒有表情符號');
      check(page.errs.length === 0, '沒有程式錯誤 ' + page.errs.join(' / '));
      await ctx.close();
    }
    // 舊瀏覽器：沒有 flex gap 也排得好（record.css 不用 flex gap；grid 有 grid-gap）
    const css = fs.readFileSync(path.join(__dirname, '..', '..', 'record.css'), 'utf8');
    const flexGap = css.split('}').filter(r => /display:\s*(inline-)?flex/.test(r) && /[^-]gap:/.test(r));
    check(!flexGap.length && !/\binset:|\bmin\(|\bclamp\(/.test(css), 'record.css 沒用舊裝置不支援的 flex gap、inset、min()、clamp()');
  }

  console.log('\n通過 ' + ok + '，失敗 ' + bad);
  await browser.close();
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('✘ 例外：' + e.stack); console.log('\n通過 ' + ok + '，失敗 ' + (bad + 1)); process.exit(1); });
