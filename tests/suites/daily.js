// 階段 2a：首頁改版＋今日英語練習（index.html 的今日卡片和念句子、vocab.html 的 daily=1）
// 用真實的八上句子、單字（tests/.realdata/），假的語音合成和語音辨識；每個情境用自己的瀏覽器 context。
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

(async () => {
  browser = await chromium.launch();
  if (!fs.existsSync(path.join(REAL, '八上.csv'))) { check(false, '需要真實資料：先跑 node tests/fetch-real-data.js'); console.log('\n通過 ' + ok + '，失敗 ' + bad); process.exit(1); }
  const base = 'index.html?sheet=' + SID + '&tab=八上&lesson=L6';

  console.log('\n## 1. 首頁：版面和入口');
  { const ctx = await newCtx({ viewport: { width: 360, height: 640 } });
    const page = await go(ctx, 'index.html?sheet=' + SID + '&tab=八上');
    await waitCard(page);
    const t = await cardText(page);
    check(/今日英語練習/.test(t) && /單字\s*0\s*\/\s*5/.test(t) && /句子\s*0\s*\/\s*3/.test(t) && /約 10 分鐘/.test(t), '今日卡片：' + t);
    const fits = await page.evaluate(() => ['#books', '#lessonSel', '#dailyCard', '#dailyGo'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [s, Math.round(r.bottom)]; }));
    check(fits.every(f => f[1] <= 640), '360×640 第一個畫面就看得到冊別、課次、今日卡片和主按鈕：' + JSON.stringify(fits));
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '沒有左右捲動');
    check(await store(page) === null, '只是打開首頁：不寫每日練習紀錄');
    check(await page.isHidden('#gamePanel'), '遊戲挑戰：一開始收起');
    await page.click('#gameBtn');
    check(await page.isVisible('#battleLink') && await page.isVisible('#monsterLink') && (await page.textContent('#gamePanel')).includes('兩個人搶答'), '按「遊戲挑戰」：出現單字對戰、答單字打怪和說明');
    const hrefs = await page.evaluate(() => ['#battleLink', '#monsterLink', '#vocabLink', '#reviewLink', '#examLink', '#classroomLink', '#teacherLink'].map(s => document.querySelector(s).getAttribute('href')));
    check(hrefs[0].includes('battle.html?sheet=' + SID + '&tab=') && hrefs[0].includes('lesson=L6') && hrefs[1].startsWith('monster/?') && hrefs[2].startsWith('vocab.html?') && hrefs[3].includes('review=1') && hrefs[4].startsWith('exam.html?sheet=') && hrefs[5] === 'classroom805.html' && hrefs[6].startsWith('teacher-zone.html?sheet='), '各入口網址：' + hrefs.join(' | '));
    check(await page.evaluate(() => !!document.querySelector('#moreBox #examLink') && !document.querySelector('#moreBox').open), '八上：會考單字本在收合的「延伸學習」裡');
    check(!(await page.textContent('#hub')).match(/⚔/), '首頁入口沒有 ⚔️ 表情符號');
    await page.selectOption('#lessonSel', 'L5');
    await page.waitForFunction(() => /第 5 課/.test(document.getElementById('dailyCard').innerText));
    check(new URL(page.url()).searchParams.get('lesson') === 'L5' && (await page.$$('#list .card')).length === 19, '用課次選單換到第 5 課：網址、今日卡片、句子都換了');
    await page.screenshot({ path: path.join(OUT, 'daily-home-360.png') });
    { const vp = await ctx.newPage(); await vp.goto(B + 'vocab.html?sheet=' + SID + '&tab=八上&lesson=L6&daily=1'); await vp.waitForSelector('#dailyGo');
      const gb = await vp.evaluate(() => Math.round(document.querySelector('#dailyGo').getBoundingClientRect().bottom));
      check(gb <= 640, '360×640 單字練習的今日練習：「開始練單字」在第一個畫面（下緣 ' + gb + 'px）');
      await vp.screenshot({ path: path.join(OUT, 'daily-vocab-gate-360.png') }); await vp.close(); }
    check(page.errs.length === 0, '沒有程式錯誤 ' + page.errs.join(' / '));
    await ctx.close(); }

  console.log('\n## 2. 今日練習：先學單字，再念句子（同一天、換日）');
  { const ctx = await newCtx();
    let page = await go(ctx, base + '&daily=1');
    await waitCard(page);
    check(await page.isVisible('#hub') && await page.isHidden('#hubShow') && (await page.$$('#notices > *')).length === 0, 'daily=1 的連結：留在首頁（不收起入口），沒有錯誤提示');
    await Promise.all([page.waitForURL(/vocab\.html/), page.click('#dailyGo')]);
    const s1 = await store(page), sc = SID + '|八上|L6';
    check(s1 && s1.lessons[sc] && s1.lessons[sc].plan.sents.join() === 'L6_1,L6_2,L6_3' && s1.lessons[sc].plan.words.length === 5, '按開始才存下今天的計畫：' + JSON.stringify(s1 && s1.lessons[sc] && s1.lessons[sc].plan));
    await page.waitForSelector('.daily-words li');
    check((await page.$$('.daily-words li')).length === 5 && await page.isVisible('#dailySkip'), '單字練習：開始畫面列出今天的 5 個單字，上方有「先念句子」');
    const res = await playWords(page);
    check(res === 'done', '學習流程跑完：' + res);
    check((page.spellSteps || []).length > 0 && page.spellSteps.every(s => s === 1), '今日練習的拼字只做第 1 步（補一個字母）：' + JSON.stringify(page.spellSteps));
    check(await page.isVisible('#toRead') && (await page.textContent('#toRead')).includes('下一步：開口念句子') && !(await page.$('#toBoss')), '結果：主按鈕是「下一步：開口念句子」，沒有打魔王');
    const s2 = await store(page);
    check(Object.keys(s2.lessons[sc].plan.wd).length === 5, '5 個單字都記成練過');
    await Promise.all([page.waitForURL(/index\.html/), page.click('#toRead')]);
    await page.waitForSelector('#dailyBar:not([hidden]) ');
    await page.waitForSelector('#list .card .daily-line');
    check(await page.isHidden('#hub') && await page.isHidden('#readStart') && (await page.$$('#list .card')).length === 3, '念句子：只顯示今天的 3 句，收起首頁入口和課次列');
    check((await page.$$('#notices > *')).length === 0, '從單字練習回到念句子：沒有「找不到這一課」之類的提示');
    const cards = await page.$$('#list .card');
    await page.evaluate(() => window.__srNext.push('hello'));            // 分數很低也算有開口念
    await (await cards[0].$('.btn-speak')).click();
    await page.waitForFunction(() => document.querySelectorAll('.daily-line.done').length === 1, null, { timeout: 5000 });
    check(true, '第 1 句：念得不好（分數低）也算已練習，不會擋住');
    await (await cards[1].$('.btn-listen')).click(); await page.waitForTimeout(300);
    check((await page.$$('.daily-line.done')).length === 1, '只按「聽示範」：不算完成');
    await (await cards[1].$('.btn-speak')).click();                      // 沒聽到聲音 → 出現「我已經念過了」
    await page.waitForFunction(() => { const b = document.querySelectorAll('.daily-self')[1]; return b && !b.hidden; }, null, { timeout: 5000 });
    await (await cards[1].$('.daily-self')).click();
    const third = await cards[2].$eval('.en', e => e.textContent);
    await page.evaluate(t => window.__srNext.push(t), third);
    await (await cards[2].$('.btn-speak')).click();
    await page.waitForFunction(() => document.querySelectorAll('.daily-line.done').length === 3, null, { timeout: 5000 });
    const sd = (await store(page)).lessons[sc].plan.sd;
    check(sd.L6_1 === 'sr' && sd.L6_2 === 'self' && sd.L6_3 === 'sr', '紀錄分得出「網站偵測到朗讀」和「自己確認」：' + JSON.stringify(sd));
    check((await page.textContent('#dailyEnd')).includes('今天練完了'), '三句都念了：最下面顯示「今天練完了」');
    await page.screenshot({ path: path.join(OUT, 'daily-read-412.png'), fullPage: true });
    await page.click('#dailyEnd [data-end="home"]');
    await waitCard(page);
    check((await cardText(page)).includes('今天練完了') && await page.isVisible('#hub') && !new URL(page.url()).searchParams.get('step'), '回首頁：卡片顯示「今天練完了」，網址拿掉 step');
    check(page.errs.length === 0, '沒有程式錯誤 ' + page.errs.join(' / '));
    await page.close();
    page = await go(ctx, base + '&daily=1');
    await waitCard(page);
    check((await cardText(page)).includes('今天練完了'), '同一天重新打開：還是今天練完了（同一份計畫）');
    await page.close();
    page = await go(ctx, base + '&daily=1', '2026-12-02');
    await waitCard(page);
    const t2 = await cardText(page);
    check(/句子\s*0\s*\/\s*3/.test(t2) && /開始今日練習/.test(t2), '隔天：新的計畫（' + t2 + '）');
    await page.click('#dailyReadAlt');
    await page.waitForSelector('#list .card .daily-line');
    const nums = await page.$$eval('#list .card .num', x => x.map(e => e.textContent));
    check(nums.join() === '第 4 句,第 5 句,第 6 句', '隔天接著念第 4～6 句：' + nums.join());
    await page.close(); await ctx.close(); }

  console.log('\n## 3. 先念句子、單字沒練不算完成、中途離開再回來');
  { const ctx = await newCtx({ noSR: true });
    let page = await go(ctx, base + '&daily=1');
    await waitCard(page);
    await page.click('#dailyReadAlt');
    await page.waitForSelector('#list .card .daily-line');
    check((await page.$$eval('.daily-self:not([hidden])', x => x.length)) === 3, '沒有語音辨識：每句都有「我已經念過了」');
    for (const b of await page.$$('.daily-self')) await b.click();
    check((await page.textContent('#dailyEnd')).includes('還有 5 個單字'), '句子念完、單字沒練：誠實顯示還有 5 個單字');
    await page.click('#dailyHome');
    await waitCard(page);
    const t = await cardText(page);
    check(/單字\s*0\s*\/\s*5/.test(t) && /句子\s*3\s*\/\s*3/.test(t) && t.includes('繼續練單字') && !t.includes('今天練完了'), '首頁：句子 3/3、單字 0/5，不算今天練完（' + t + '）');
    await Promise.all([page.waitForURL(/vocab\.html/), page.click('#dailyGo')]);
    const r = await playWords(page, 2);
    check(r === 'stopped', '練到一半（答對 2 題）');
    await Promise.all([page.waitForURL(/index\.html/), page.click('#quitBtn')]);
    await waitCard(page);
    const t3 = await cardText(page);
    // 選擇題答對 2 題：不用拼字的字答對就算練過；必背字要拼完才算，所以是 0～2 個（看抽到哪幾個字）
    check(/繼續練單字/.test(t3) && /單字\s*[0-2]\s*\/\s*5/.test(t3), '離開後回首頁：只算真的練完的字（沒練的、跳過的不算）：' + t3);
    check(page.errs.length === 0, '沒有程式錯誤 ' + page.errs.join(' / '));
    await ctx.close(); }

  console.log('\n## 4. 課堂模式、範例句子、存不進去、紀錄壞掉、一課練完');
  { const ctx = await newCtx();
    const page = await go(ctx, base + '&daily=1&step=read&class=1');
    await waitCard(page);
    const t = await cardText(page);
    check(t.includes('全班一起練習') && t.includes('課堂模式') && await page.isHidden('#dailyBar'), '課堂模式：卡片是「全班一起練習」，不進每日念句子：' + t);
    await page.click('#dailyCard a[href="#readStart"]');
    check(await store(page) === null, '課堂模式：不讀也不寫每日練習紀錄');
    await ctx.close(); }
  { const ctx = await newCtx({ fail: true });
    const page = await go(ctx, 'index.html?daily=1');
    await page.waitForSelector('#list .card');
    check(await page.isHidden('#dailyCard'), '讀不到試算表（範例句子）：不顯示今日練習');
    await ctx.close(); }
  { const ctx = await newCtx({ failSave: true, noSR: true });
    const page = await go(ctx, base + '&daily=1');
    await waitCard(page);
    await page.click('#dailyReadAlt');
    await page.waitForSelector('#list .card .daily-line');
    await (await page.$('.daily-self')).click();
    check((await page.textContent('#dailyEnd')).includes('沒辦法儲存') && (await page.$$('.daily-line.done')).length === 1, '存不進去：顯示提醒，這次照常可以練');
    check(page.errs.length === 0, '沒有程式錯誤 ' + page.errs.join(' / '));
    await ctx.close(); }
  { const ctx = await newCtx({ seed: { [KEY]: '{壞掉的紀錄', 'enReadingPractice.v2': '{"best":{"x":90}}' } });
    const page = await go(ctx, base + '&daily=1');
    await waitCard(page);
    check(/句子\s*0\s*\/\s*3/.test(await cardText(page)) && page.errs.length === 0, '紀錄壞掉：當成新的開始，不出錯');
    check(await page.evaluate(() => localStorage.getItem('enReadingPractice.v2')) === '{"best":{"x":90}}', '其他紀錄（朗讀進度）沒有被動到');
    await ctx.close(); }
  { const sc = SID + '|八上|L6';
    const seed = { v: 1, lessons: { [sc]: { cur: 14, last: 'L6_14', round: 1, wseen: {}, sdone: { L6_14: '2026-11-30' }, plan: { date: '2026-11-30', round: 1, sents: ['L6_14'], words: [], wd: {}, sd: { L6_14: 'sr' } } } } };
    const ctx = await newCtx({ seed: { [KEY]: JSON.stringify(seed) } });
    const page = await go(ctx, base + '&daily=1');
    await waitCard(page);
    const t = await cardText(page);
    check(t.includes('這一課練過一輪了') && t.includes('從頭再練一輪') && new URL(page.url()).searchParams.get('lesson') === 'L6', '一課練完：顯示「從頭再練一輪」，不自動換課：' + t);
    await page.click('#dailyGo');
    await page.waitForFunction(() => /開始今日練習/.test(document.getElementById('dailyCard').innerText));
    const p = (await store(page)).lessons[sc].plan;
    check(p.sents[0] === 'L6_1' && p.round === 2, '從頭再練一輪：第 2 輪從第 1 句開始');
    await ctx.close(); }

  console.log('\n## 5. 舊的作業連結、自己的試算表、九年級、長名稱、各種螢幕');
  { const ctx = await newCtx();
    const page = await go(ctx, base);
    await page.waitForSelector('#list .card');
    check(await page.isHidden('#hub') && await page.isVisible('#hubShow') && (await page.$$('#list .card')).length === 14, '舊的作業連結 ?tab=八上&lesson=L6：照舊收起入口、顯示整課 14 句');
    await page.click('#hubShow');
    check(await page.isVisible('#dailyCard'), '按「回首頁」：看得到今日練習');
    await ctx.close(); }
  { const ctx = await newCtx({ viewport: { width: 360, height: 640 } });
    const page = await go(ctx, 'index.html?sheet=' + OTHER + '&tab=九上&lesson=L1&daily=1');
    await waitCard(page);
    check(await page.evaluate(() => !!document.querySelector('#examSpot #examLink') && document.querySelector('#examLink').offsetParent !== null), '九上：會考單字本移到自由練習下面、直接看得到');
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '很長的試算表名稱：沒有左右捲動');
    await page.screenshot({ path: path.join(OUT, 'daily-grade9-360.png'), fullPage: true });
    await page.click('#dailyReadAlt').catch(() => {});
    await page.click('#dailyGo').catch(() => {});
    await page.waitForTimeout(400);
    const s = await store(page);
    check(s && Object.keys(s.lessons).every(k => k.startsWith(OTHER + '|')), '自己的試算表：紀錄依試算表分開存：' + JSON.stringify(s && Object.keys(s.lessons)));
    await page.goto(B + 'index.html?sheet=' + OTHER + '&tab=八上&lesson=L6');
    await page.waitForSelector('#list .card');
    await page.click('#hubShow');
    check(await page.evaluate(() => !!document.querySelector('#moreBox #examLink')), '換回八上：會考單字本回到延伸學習');
    await ctx.close(); }
  for (const vp of [{ width: 412, height: 915, n: 'android' }, { width: 768, height: 1024, n: 'tablet' }, { width: 1366, height: 768, n: 'desktop' }, { width: 1920, height: 1080, n: 'bigscreen' }]) {
    const ctx = await newCtx({ viewport: { width: vp.width, height: vp.height }, desktop: vp.width > 1000 });
    const page = await go(ctx, base + '&daily=1');
    await waitCard(page);
    const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, go: Math.round(document.querySelector('#dailyGo').getBoundingClientRect().bottom) }));
    check(r.sw <= r.iw && r.go <= vp.height, vp.width + '×' + vp.height + '：不會左右捲動，主按鈕在第一個畫面（' + JSON.stringify(r) + '）');
    await page.screenshot({ path: path.join(OUT, 'daily-home-' + vp.n + '.png') });
    await ctx.close();
  }

  console.log('\n## 6. 課本複習入口');
  { const ctx = await newCtx();
    const page = await go(ctx, 'vocab.html?sheet=' + SID + '&tab=八上&lesson=L6&review=1');
    await page.waitForSelector('#setup:not([hidden])');
    check(await page.isVisible('#vocabNotice') && (await page.textContent('#vocabNotice')).includes('今日複習') && await page.evaluate(() => document.getElementById('reviewBtn').classList.contains('pulse')), '「課本複習」打開單字練習並指到「今日複習」');
    await ctx.close(); }

  console.log('\n## 7. 教師專區');
  { const ctx = await newCtx({ viewport: { width: 360, height: 640 } });
    const page = await go(ctx, 'teacher-zone.html?sheet=' + SID);
    await page.waitForSelector('#linkForm:not([hidden])');
    const books = await page.$$eval('#tzBook option', o => o.map(x => x.value));
    check(books.join() === '七上,八上', '冊別選單：' + books.join());
    { const ip = await ctx.newPage(); await ip.goto(B + base); await ip.waitForSelector('#list .card');
      const tl = await ip.getAttribute('#teacherLink', 'href'); await ip.goto(B + tl); await ip.waitForSelector('#linkForm:not([hidden])');
      check(await ip.inputValue('#tzBook') === '八上' && await ip.inputValue('#tzLesson') === 'L6', '從首頁（八上 L6）進教師專區：預先選好八上 第 6 課'); await ip.close(); }
    await page.selectOption('#tzBook', '八上'); await page.selectOption('#tzLesson', 'L6');
    let u = new URL(await page.inputValue('#tzUrl'));
    check(u.pathname.endsWith('/') && u.searchParams.get('sheet') === SID && u.searchParams.get('tab') === '八上' && u.searchParams.get('lesson') === 'L6' && !u.searchParams.has('daily'), '朗讀作業連結（和以前一樣）：' + u.search);
    await page.check('input[name="tzType"][value="daily"]');
    u = new URL(await page.inputValue('#tzUrl'));
    check(u.searchParams.get('daily') === '1' && u.searchParams.get('lesson') === 'L6', '每日練習連結加 daily=1：' + u.search);
    check((await page.getAttribute('#tzQr', 'src') || '').startsWith('data:image/png') && (await page.getAttribute('#tzQrDl', 'download')).includes('每日練習'), '有 QR Code 可以下載（檔名寫每日練習）');
    check(await page.isVisible('#classToggle') && (await page.textContent('#tzClassState')).includes('一般模式'), '課堂模式：顯示目前狀態和開關');
    const tools = await page.evaluate(() => [document.querySelector('#quizLink').getAttribute('href'), document.querySelector('#sheetLink').getAttribute('href')]);
    check(tools[0] === 'quiz.html?sheet=' + SID && tools[1] === 'teacher.html?sheet=' + SID, '單字小考、用自己的試算表帶著同一份試算表（小考不加課堂模式）：' + tools.join(' | '));
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '360 寬不會左右捲動');
    await page.screenshot({ path: path.join(OUT, 'teacher-zone-360.png'), fullPage: true });
    const p2 = await ctx.newPage(); await p2.goto(u.toString().replace(/^https?:\/\/[^/]+\//, B)); await waitCard(p2);
    check(await p2.isVisible('#dailyGo'), '每日練習連結打開：看到這一課的今日練習');
    check(page.errs.length === 0, '沒有程式錯誤 ' + page.errs.join(' / '));
    await ctx.close(); }
  { const ctx = await newCtx();
    const page = await go(ctx, 'teacher-zone.html?class=1');
    await page.waitForSelector('#tzClassState b');
    check((await page.textContent('#tzClassState')).includes('課堂模式（開）') && await page.isVisible('#classBadge'), '網址 class=1：教師專區顯示課堂模式開著、右下角有標籤可以關');
    await ctx.close(); }

  await browser.close();
  console.log('\n通過 ' + ok + '，失敗 ' + bad);
  if (bad) process.exit(1);
})().catch(e => { console.log('✘ 例外：' + (e && e.stack || e)); console.log('\n通過 ' + ok + '，失敗 ' + (bad + 1)); process.exit(1); });
