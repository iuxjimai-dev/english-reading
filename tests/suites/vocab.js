// 單字練習（vocab.html）＋熟練度＋課堂模式
const { chromium, devices } = require('playwright');
const fs = require('fs');
const B = process.env.BASE || 'http://localhost:8768/', SP = process.env.OUT;
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const toCsv = rows => rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
const SH = ['課次', '編號', '分類', '英文句子', '中文翻譯', '小提醒'];
const S7 = toCsv([SH, ['L1', '1', 'Dialogue', 'I eat an apple every day.', '我每天吃一顆蘋果。', ''], ['L1', '2', 'Reading', 'The students are happy.', '學生們很快樂。', '']]);
const W7 = toCsv([['課次', '編號', '單字', '詞性', '中文', '必背', '備註'],
  ['L1', '1', 'apple', 'n.', '蘋果', '✓', ''], ['', '2', 'banana', 'n.', '香蕉', '✓', ''], ['', '3', 'go', 'v.', '去', '✓', ''],
  ['', '4', 'teacher', 'n.', '老師', '✓', '認識字彙'], ['', '5', 'library', 'n.', '圖書館', '', ''],
  ['', '6', 'happy', 'adj.', '快樂的', '✓', ''], ['', '7', 'student', 'n.', '學生', '✓', ''],
  ['L2', '1', 'orange', 'n.', '柳橙', '✓', ''], ['', '2', 'window', 'n.', '窗戶', '', ''], ['', '3', 'water', 'n.', '水', '✓', '']]);
const S8 = fs.readFileSync(process.env.REALDATA + '/八上.csv', 'utf8'), W8 = fs.readFileSync(process.env.REALDATA + '/八上單字.csv', 'utf8');
let ok = 0, bad = 0; function check(c, m) { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } }
const tabs = [['七上', '1', S7], ['七上單字', '2', W7], ['八上', '3', S8], ['八上單字', '4', W8]];
const html = `<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>${tabs.map(t => `items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>`;
async function sheetRoute(route) {
  const u = decodeURIComponent(route.request().url()); const h = { 'access-control-allow-origin': '*' };
  if (u.includes('/htmlview')) return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: html });
  const gid = (u.match(/gid=(\d+)/) || [])[1], nm = (u.match(/sheet=([^&]+)/) || [])[1];
  const t = tabs.find(x => x[1] === gid || x[0] === nm) || tabs[0];
  return route.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: t[2] });
}
function initMocks(opt) {
  window.__spoken = [];
  const ss = window.speechSynthesis;
  ss.speak = u => { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 20); };
  ss.cancel = () => {};
  window.__srNext = [];
  if (opt && opt.noSR) { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; return; }
  class FakeSR {
    start() {
      window.__srStarts = (window.__srStarts || 0) + 1;
      setTimeout(() => {
        const t = window.__srNext.length ? window.__srNext.shift() : '';
        if (t) { const r = [{ transcript: t }]; r.isFinal = true; this.onresult && this.onresult({ results: [r] }); }
        this.onend && this.onend();
      }, 30);
    }
    stop() {} abort() {}
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
}
async function open(browser, url, o = {}) {
  const ctx = await browser.newContext(o.device ? { ...devices[o.device] } : { viewport: o.viewport || { width: 412, height: 800 }, hasTouch: true, isMobile: !o.desktop });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://docs.google.com/**', sheetRoute);
  await ctx.addInitScript(initMocks, { noSR: !!o.noSR });
  if (o.init) await ctx.addInitScript(o.init);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(B + url);
  return { ctx, page, errs };
}
const spoken = page => page.evaluate(() => window.__spoken.filter(t => t.trim()));
const runInfo = page => page.evaluate(() => { const r = VocabPractice._run(); return r && { mode: r.mode, phase: r.phase, i: r.i, gi: r.gi, q: r.q && { answer: r.q.answer, type: r.q.type, en: r.q.w.en }, sp: r.sp && { en: r.sp.w.en, blanks: r.sp.blanks, bank: r.sp.bank }, step: r.step, phases: r.phases }; });
const starsOf = page => page.evaluate(() => JSON.parse(localStorage.getItem('enReadingPractice.wordStars.v1') || '{}'));
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B06}\u{2194}-\u{21FF}\u{FE0F}]/u;
async function noEmoji(page) {
  return page.evaluate(src => {
    const re = new RegExp(src, 'u'); const out = [];
    document.querySelectorAll('body *').forEach(el => {
      if (el.closest('script,style')) return;
      for (const n of el.childNodes) if (n.nodeType === 3 && re.test(n.textContent)) out.push(n.textContent.trim());
      ['title', 'aria-label'].forEach(a => { const v = el.getAttribute(a); if (v && re.test(v)) out.push(v); });
    });
    if (re.test(document.title)) out.push(document.title);
    return out;
  }, EMOJI.source);
}
// 依畫面上的題目作答
async function solveQuiz(page, wrong) {
  const r = await runInfo(page);
  const opts = await page.$$('#qOpts .opt');
  for (const b of opts) {
    const t = (await b.textContent()).trim();
    if ((t === r.q.answer) !== !!wrong) { await b.click(); return r; }
  }
}
async function solveSpell(page, wrong) {
  const r = await runInfo(page);
  const used = new Set();
  const need = r.sp.blanks.map(p => r.sp.en[p]);
  if (wrong) need.reverse();
  let order = [];
  for (let k = 0; k < need.length; k++) {
    let t = r.sp.bank.findIndex((c, i) => !used.has(i) && c.toLowerCase() === need[k].toLowerCase());
    if (wrong && r.step === 1) t = r.sp.bank.findIndex((c, i) => c.toLowerCase() !== need[0].toLowerCase());
    used.add(t); order.push(t);
  }
  if (wrong && r.step !== 1) { // 確保真的拼錯：前兩個交換
    const letters = order.map(t => r.sp.bank[t].toLowerCase()).join(''); const right = r.sp.blanks.map(p => r.sp.en[p].toLowerCase()).join('');
    if (letters === right) order = [order[1], order[0], ...order.slice(2)];
  }
  for (const t of order) await page.click(`#bank .tile[data-t="${t}"]`);
  return r;
}
async function waitPhase(page, ph, extra) {
  await page.waitForFunction(([ph, extra]) => { const r = VocabPractice._run(); return r && r.phase === ph && (!extra || eval(extra)); }, [ph, extra || ''], { timeout: 10000 });
}

(async () => {
  const browser = await chromium.launch();

  console.log('\n## 選課畫面');
  { const { ctx, page, errs } = await open(browser, 'vocab.html?sheet=' + SID + '&tab=七上&lesson=L1');
    await page.waitForSelector('#setup:not([hidden])');
    const books = await page.$$eval('#bookPick .book', b => b.map(x => x.textContent.trim()));
    check(books.join() === '七上,八上', '冊別：' + books.join('、'));
    const sel = await page.$$eval('#lessonPick .chip-l[aria-pressed="true"]', b => b.map(x => x.getAttribute('data-lesson')));
    check(sel.join() === 'L1', '網址 lesson=L1 會選好第 1 課');
    check((await page.textContent('#wordCount')).includes('7 個單字'), '單字數：' + (await page.textContent('#wordCount')).trim());
    check(await page.$$eval('#lessonPick .chip-stars', x => x.length) === 3, '每個課次按鈕（含全部）都有平均熟練度星星');
    await page.check('#mustOnly'); check((await page.textContent('#wordCount')).includes('6 個單字'), '只練必背：6 個單字'); await page.uncheck('#mustOnly');
    check((await page.getAttribute('#battleLink', 'href')).includes('battle.html?sheet=' + SID + '&tab=') && (await page.getAttribute('#battleLink', 'href')).includes('lesson=L1'), '標題列「單字對戰」帶著同一課：' + await page.getAttribute('#battleLink', 'href'));
    check(!(await page.isVisible('#classBadge')), '個人模式沒有「課堂模式」標籤');
    const em = await noEmoji(page); check(em.length === 0, '選課畫面沒有表情符號' + (em.length ? '：' + em.join(' ') : ''));
    check(errs.length === 0, '沒有程式錯誤' + (errs.length ? '：' + errs.join(' / ') : ''));
    const ex = await page.evaluate(() => { const s = VocabPractice._state; const w = s.book.words; return ['apple', 'student', 'happy', 'banana'].map(e => { const x = VocabPractice.exampleFor(w.find(y => y.en === e)); return x ? x.en : null; }); });
    check(ex[0] === 'I eat an apple every day.' && ex[1] === 'The students are happy.' && ex[2] === 'The students are happy.' && ex[3] === null, '例句：apple、student（複數也算）、happy 找得到，banana 沒有例句');
    await ctx.close(); }

  console.log('\n## 學習模式（含語音辨識）');
  { const { ctx, page, errs } = await open(browser, 'vocab.html?sheet=' + SID + '&tab=七上&lesson=L1');
    await page.waitForSelector('#setup:not([hidden])');
    await page.click('.mode-card[data-mode="learn"]');
    await waitPhase(page, 'intro');
    const ri = await runInfo(page);
    check(ri.phases.join() === 'intro,say,quiz,spell', '第一組的階段：' + ri.phases.join(' → '));
    check(await page.evaluate(() => document.documentElement.classList.contains('in-practice') && document.body.classList.contains('in-practice')), '練習畫面釘住（html、body 加 in-practice）');
    await page.waitForFunction(() => window.__spoken.filter(t => t === 'apple').length >= 2, null, { timeout: 5000 }).catch(() => {});
    check((await spoken(page)).filter(t => t === 'apple').length === 2, '認識：自動念兩次 apple');
    check((await page.textContent('.big-word')).trim() === 'apple' && (await page.textContent('.learn-card')).includes('蘋果') && (await page.textContent('.learn-card')).includes('n.'), '認識卡片：英文、詞性、中文');
    check(await page.isVisible('#exBtn') && (await page.textContent('#exBtn mark')) === 'apple', '有課文例句，單字有標出來');
    await page.click('#exBtn'); await page.waitForFunction(() => window.__spoken.includes('I eat an apple every day.'));
    check(true, '點例句會念整句');
    await page.click('#replay'); await page.waitForTimeout(250);
    check((await spoken(page)).filter(t => t === 'apple').length >= 3, '「再聽一次」會再念');
    for (let i = 0; i < 4; i++) { await page.click('#nextBtn'); await page.waitForTimeout(80); }
    check((await page.textContent('.big-word')).trim() === 'library', '認識第 5 個：library');
    check((await page.textContent('#nextBtn')).includes('開始練習'), '最後一個的按鈕是「我認識了，開始練習」');
    const teacherNote = await page.evaluate(() => VocabPractice._state.book.words.find(w => w.en === 'teacher').note);
    await page.click('#nextBtn');
    await waitPhase(page, 'say');
    check((await page.textContent('.big-word')).trim() === 'apple', '跟著念：從 apple 開始');
    // 先念錯一次
    await page.evaluate(() => { window.__srNext.push('zebra'); });
    await page.click('#micBtn');
    await page.waitForFunction(() => document.querySelector('#sayFb').className.includes('retry'));
    const fb = await page.evaluate(() => { const e = document.querySelector('#sayFb'); return { t: e.textContent, c: getComputedStyle(e).color }; });
    check(fb.t.includes('再試一次') && !/rgb\(2[0-9]{2}, [0-6]?[0-9], /.test(fb.c), '念錯：溫和提示「再試一次」，不是紅字（' + fb.c + '）');
    await page.evaluate(() => { window.__srNext.push('apple'); });
    await page.click('#micBtn');
    await page.waitForFunction(() => document.querySelector('.big-word') && document.querySelector('.big-word').textContent.trim() === 'banana', null, { timeout: 5000 });
    check(true, '念對了自動換下一個（banana）');
    // banana、go 念對；teacher 跳過；library 念對
    for (const w of ['banana', 'go']) { await page.evaluate(w => window.__srNext.push(w), w); await page.click('#micBtn'); await page.waitForFunction(w => { const r = VocabPractice._run(); return r.phase !== 'say' || r.group[r.i].en !== w; }, w); }
    await page.click('#skipBtn');
    await page.evaluate(() => window.__srNext.push('library')); await page.click('#micBtn');
    await waitPhase(page, 'quiz');
    check(true, '跟著念完成，進入選擇題');
    // 選擇題：第一題故意答錯
    let r = await runInfo(page);
    const firstWrong = r.q.en;
    const typesSeen = new Set([r.q.type]);
    await solveQuiz(page, true);
    await page.waitForSelector('#qReveal:not([hidden])');
    const rev = await page.evaluate(() => { const e = document.querySelector('#qReveal'); const m = document.querySelector('.opt.miss'); return { t: e.textContent, c: getComputedStyle(e).color, mb: m && getComputedStyle(m).borderStyle }; });
    check(rev.t.includes('正確答案是') && rev.t.includes(firstWrong), '答錯：顯示正確答案（' + firstWrong + '）');
    check(!/rgb\(2[0-9]{2}, [0-6]?[0-9], [0-6]?[0-9]\)/.test(rev.c) && rev.mb === 'dashed', '答錯不用紅字，選錯的選項只是虛線框');
    await page.waitForFunction(w => window.__spoken.filter(t => t === w).length > 0, firstWrong);
    check(true, '答錯會念出正確答案');
    let guard = 0, askedAgain = false;
    while (guard++ < 20) {
      await page.waitForFunction(() => { const r = VocabPractice._run(); return r.phase !== 'quiz' || (!r.locked && document.querySelector('#qOpts .opt:not([disabled])')); }, null, { timeout: 8000 });
      r = await runInfo(page); if (r.phase !== 'quiz') break;
      typesSeen.add(r.q.type);
      if (r.q.en === firstWrong) askedAgain = true;
      await solveQuiz(page, false);
    }
    check(askedAgain, '答錯的字在同一組裡再考一次');
    check(typesSeen.has('listen') && typesSeen.has('zh2en'), '選擇題有「聽發音選中文」和「看中文選英文」');
    await waitPhase(page, 'spell');
    r = await runInfo(page);
    const spellWords = await page.evaluate(() => VocabPractice._run().spellList.map(w => w.en));
    check(spellWords.join() === 'apple,banana', '拼字只出必背、不是認識字彙、拼得出來的字：' + spellWords.join('、') + '（teacher 備註「' + teacherNote + '」、go 太短、library 不是必背）');
    check(r.step === 1 && r.sp.blanks.length === 1 && r.sp.bank.length === 4, '拼字第 1 步：少一個字母，4 個字母選');
    await solveSpell(page, true);
    await page.waitForSelector('#spReveal:not([hidden])');
    check((await page.textContent('#spReveal')).includes('正確拼法是'), '拼錯：顯示正確拼法');
    await page.waitForFunction(() => document.querySelector('#spReveal') && document.querySelector('#spReveal').hidden, null, { timeout: 6000 });
    r = await runInfo(page); check(r.step === 1, '拼錯後同一步重來');
    await solveSpell(page, false);
    await page.waitForFunction(() => VocabPractice._run().step === 2, null, { timeout: 6000 });
    await page.screenshot({ path: SP + '/voc-spell.png' });
    r = await runInfo(page);
    const letters = r.sp.en.replace(/[^a-z]/gi, '').length;
    check(r.sp.blanks.length === Math.max(2, Math.ceil(letters / 2)) && r.sp.bank.length === r.sp.blanks.length, '第 2 步：少一半的字母（' + r.sp.blanks.length + ' / ' + letters + '）');
    await solveSpell(page, false);
    await page.waitForFunction(() => VocabPractice._run().step === 3, null, { timeout: 6000 });
    r = await runInfo(page);
    check(r.sp.blanks.length === letters && r.sp.bank.length === letters && r.sp.bank.join('') !== r.sp.en, '第 3 步：全部字母打亂重組（' + r.sp.bank.join('') + '）');
    await solveSpell(page, false);
    await page.waitForFunction(() => VocabPractice._run().sp && VocabPractice._run().sp.w.en === 'banana', null, { timeout: 6000 }).catch(async e => { console.log(JSON.stringify(await runInfo(page)), await page.textContent('#stage')); throw e; });
    for (let s = 0; s < 3; s++) { await solveSpell(page, false); await page.waitForTimeout(50); await page.waitForFunction(s => { const r = VocabPractice._run(); return !r.sp || r.sp.w.en !== 'banana' || r.step > s + 1 || r.phase !== 'spell'; }, s, { timeout: 6000 }); }
    await page.waitForSelector('.group-result', { timeout: 6000 });
    await page.screenshot({ path: SP + '/voc-group.png' });
    const gr = await page.evaluate(() => [...document.querySelectorAll('.group-result li')].map(li => li.textContent.replace(/\s+/g, ' ').trim()));
    check(gr.length === 5, '第 1 組結果列出 5 個單字');
    check(gr.find(x => x.includes(firstWrong)).includes('再練練') && gr.filter(x => x.includes('一次就對')).length >= 3, '答錯過的字標「再練練」，其他「一次就對」');
    check(await page.isVisible('#nextGroup') && (await page.textContent('#nextGroup')).includes('第 2 / 2 組'), '有「下一組（第 2 / 2 組）」');
    const st = await starsOf(page), bk = st[SID + '|七上'] || {};
    check(bk['apple|蘋果'] && bk['apple|蘋果'].s === 0, 'apple 的星星：' + (bk['apple|蘋果'] || {}).s + '（選擇題' + (firstWrong === 'apple' ? '答錯 -1' : ' +1') + '、拼字拼錯一次 -1，之後拼對不加）');
    check(bk['banana|香蕉'] && bk['banana|香蕉'].s === (firstWrong === 'banana' ? 1 : 2), 'banana 的星星：' + (bk['banana|香蕉'] || {}).s + '（選擇題 +1、拼字 +1）');
    const fwKey = Object.keys(bk).find(k => k.startsWith(firstWrong + '|'));
    check(bk['go|去'] && bk['go|去'].s === (firstWrong === 'go' ? 0 : 1), '只考選擇題的 go：' + (bk['go|去'] || {}).s + ' 顆');
    check(firstWrong === 'apple' || firstWrong === 'banana' || (bk[fwKey] && bk[fwKey].s === 0), '答錯過的 ' + firstWrong + '：' + (bk[fwKey] || {}).s + ' 顆（答錯扣一顆，之後答對不加）');
    // 第 2 組
    await page.click('#nextGroup');
    await waitPhase(page, 'intro');
    check((await page.textContent('.big-word')).trim() === 'happy', '第 2 組從 happy 開始');
    await page.click('#nextBtn'); await page.click('#nextBtn');
    await waitPhase(page, 'say');
    for (const w of ['happy', 'student']) { await page.evaluate(w => window.__srNext.push(w), w); await page.click('#micBtn'); await page.waitForFunction(w => { const r = VocabPractice._run(); return r.phase !== 'say' || r.group[r.i].en !== w; }, w, { timeout: 5000 }); }
    guard = 0;
    while (guard++ < 10) {
      await page.waitForFunction(() => { const r = VocabPractice._run(); return r.phase !== 'quiz' || (!r.locked && document.querySelector('#qOpts .opt:not([disabled])')); }, null, { timeout: 8000 });
      r = await runInfo(page); if (r.phase !== 'quiz') break;
      await solveQuiz(page, false);
    }
    guard = 0;
    while (guard++ < 10) {
      await page.waitForFunction(() => document.querySelector('.group-result') || (VocabPractice._run().sp && !VocabPractice._run().sp.locked && document.querySelector('#bank .tile')), null, { timeout: 8000 });
      if (await page.$('.group-result')) break;
      await solveSpell(page, false);
      await page.waitForTimeout(100);
      await page.waitForFunction(() => document.querySelector('.group-result') || !VocabPractice._run().sp.locked, null, { timeout: 8000 });
    }
    await page.waitForSelector('.group-result');
    check((await page.textContent('.group-result h2')).includes('都學完了'), '最後一組完成：「這次的單字都學完了！」');
    const boss = await page.getAttribute('#toBoss', 'href');
    check(boss.startsWith('battle.html?') && boss.includes('sheet=' + SID) && boss.includes('tab=%E4%B8%83%E4%B8%8A') && boss.includes('lesson=L1') && !boss.includes('class='), '「去打魔王！」開同一冊同一課的對戰：' + decodeURIComponent(boss));
    const em = await noEmoji(page); check(em.length === 0, '學習模式畫面沒有表情符號' + (em.length ? '：' + em.join(' ') : ''));
    await page.click('#toSetup');
    await page.waitForSelector('#setup:not([hidden])');
    const chip = await page.textContent('#lessonPick .chip-l[data-lesson="L1"] .chip-stars small');
    check(parseFloat(chip) > 0, '回到選課：第 1 課平均熟練度 ' + chip);
    check(!(await page.evaluate(() => document.body.classList.contains('in-practice'))), '回到選課就不再釘住');
    check(errs.length === 0, '沒有程式錯誤' + (errs.length ? '：' + errs.join(' / ') : ''));
    await ctx.close(); }

  console.log('\n## 沒有語音辨識的瀏覽器');
  { const { ctx, page, errs } = await open(browser, 'vocab.html?sheet=' + SID + '&tab=七上&lesson=L2', { noSR: true });
    await page.waitForSelector('#setup:not([hidden])');
    await page.click('.mode-card[data-mode="learn"]');
    await waitPhase(page, 'intro');
    const r = await runInfo(page);
    check(!r.phases.includes('say') && !(await page.textContent('#pSub')).includes('跟著念'), '自動跳過「跟著念」：' + r.phases.join(' → '));
    for (let i = 0; i < 3; i++) await page.click('#nextBtn');
    await waitPhase(page, 'quiz');
    check(true, '認識完直接進選擇題');
    check(errs.length === 0, '沒有程式錯誤');
    await ctx.close(); }

  console.log('\n## 今日複習');
  { const now = Date.now();
    const { ctx, page } = await open(browser, 'vocab.html?sheet=' + SID + '&tab=七上', { init: (a) => {
      const k = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456|七上';
      if (!localStorage.getItem('enReadingPractice.wordStars.v1')) localStorage.setItem('enReadingPractice.wordStars.v1', JSON.stringify({ [k]: {
        'apple|蘋果': { s: 4, t: 1 }, 'banana|香蕉': { s: 4, t: 2 }, 'go|去': { s: 3, t: 3 }, 'teacher|老師': { s: 1, t: 50 }, 'library|圖書館': { s: 1, t: 10 },
        'happy|快樂的': { s: 2, t: 4 }, 'student|學生': { s: 4, t: 5 }, 'orange|柳橙': { s: 0, t: 99 }, 'window|窗戶': { s: 3, t: 1 }, 'water|水': { s: 2, t: 1 } } })); } });
    await page.waitForSelector('#setup:not([hidden])');
    check(await page.isVisible('#reviewBtn') && (await page.textContent('#reviewBtn')).includes('10'), '有「今日複習」按鈕：' + (await page.textContent('#reviewBtn')).replace(/\s+/g, ' ').trim());
    const avg = await page.textContent('#lessonPick .chip-l[data-lesson="L1"] .chip-stars small');
    check(avg === '2.7', '第 1 課平均熟練度 2.7（(4+4+3+1+1+2+4)/7）：' + avg);
    await page.click('#reviewBtn');
    await waitPhase(page, 'intro');
    const order = await page.evaluate(() => VocabPractice._run().words.map(w => w.en));
    check(order.slice(0, 4).join() === 'orange,library,teacher,water', '星星最少、最久沒練的排前面：' + order.join('、'));
    check(order.length === 10 && (await page.textContent('#pTitle')).includes('今日複習'), '複習 10 個，標題是「今日複習」');
    await ctx.close(); }

  console.log('\n## 單字卡');
  { const { ctx, page, errs } = await open(browser, 'vocab.html?sheet=' + SID + '&tab=七上&lesson=L2');
    await page.waitForSelector('#setup:not([hidden])');
    await page.click('.mode-card[data-mode="cards"]');
    await page.waitForSelector('#flash');
    let w = await page.evaluate(() => VocabPractice._run().deck[0]);
    check((await page.textContent('#flash .front')).trim() === w.en, '正面是英文：' + w.en);
    await page.waitForFunction(e => window.__spoken.includes(e), w.en); check(true, '正面出現就念發音');
    check(!(await page.isVisible('#flash .back')), '背面先不顯示');
    await page.click('#flash');
    check(await page.isVisible('#flash .back') && (await page.textContent('#flash .back')).includes(w.zh), '點卡片翻面：看到中文 ' + w.zh);
    await page.click('#notYet');
    let deck = await page.evaluate(() => VocabPractice._run().deck.map(x => x.en));
    check(deck.includes(w.en) && deck[0] !== w.en, '「還不會」的卡片過幾張再出現：' + deck.join('、'));
    check((await page.textContent('#pSub')).includes('0'), '進度：已經會 0 / 3');
    let n = 0;
    while (await page.$('#gotIt') && n++ < 10) { await page.click('#flash'); await page.click('#gotIt'); }
    check(n === 3, '全部選「會」才結束（3 張卡片都按了「會」：' + n + ' 次）');
    await page.waitForSelector('.result-card');
    check((await page.textContent('.result-card h2')).includes('全部都會了'), '結束畫面：全部都會了');
    await page.click('#toSetup');
    await page.check('#zhFirst');
    await page.click('.mode-card[data-mode="cards"]');
    await page.waitForSelector('#flash');
    w = await page.evaluate(() => VocabPractice._run().deck[0]);
    const before = (await spoken(page)).length;
    check((await page.textContent('#flash .front')).includes(w.zh) && !(await page.textContent('#flash .front')).includes(w.en), '「先看中文」：正面是中文');
    await page.waitForTimeout(200);
    check((await spoken(page)).length === before, '先看中文時正面不念英文');
    await page.click('#flash'); await page.waitForFunction(e => window.__spoken.includes(e), w.en);
    check(true, '翻面才念英文');
    const sv = await page.evaluate(() => JSON.parse(localStorage.getItem('enReadingPractice.vocab.settings.v1')).zhFirst);
    check(sv === true, '「先看中文」會記住');
    check(errs.length === 0, '沒有程式錯誤');
    await ctx.close(); }

  console.log('\n## 配對遊戲');
  { const { ctx, page, errs } = await open(browser, 'vocab.html?sheet=' + SID + '&tab=八上&lesson=L5');
    await page.waitForSelector('#setup:not([hidden])');
    await page.click('.mode-card[data-mode="match"]');
    await page.waitForSelector('#mGrid');
    const cards = await page.$$eval('#mGrid .mcard', b => b.map(x => ({ k: x.getAttribute('data-k'), t: x.textContent.trim(), en: x.classList.contains('en') })));
    check(cards.length === 12 && cards.filter(c => c.en).length === 6, '6 張英文、6 張中文');
    const run = await page.evaluate(() => VocabPractice._run().cards);
    const close = await page.evaluate(() => { const p = VocabPractice._run().pairs; let n = 0; for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) if (WordKit.closeness(p[i], p[j]) >= 2) n++; return n; });
    check(close === 0, '配對的單字彼此不會太像');
    const en0 = run.findIndex(c => c.kind === 'en');
    await page.click(`#mGrid .mcard[data-k="${en0}"]`);
    await page.waitForFunction(t => window.__spoken.includes(t), run[en0].text);
    check(await page.$eval(`#mGrid .mcard[data-k="${en0}"]`, x => x.classList.contains('sel')), '點英文卡：選起來並念發音');
    const wrongZh = run.findIndex(c => c.kind === 'zh' && c.i !== run[en0].i);
    await page.click(`#mGrid .mcard[data-k="${wrongZh}"]`);
    check((await page.evaluate(() => VocabPractice._run().penalty)) === 1000 && (await page.textContent('#mPop')).includes('+1 秒'), '配錯：加 1 秒，顯示「+1 秒」');
    for (let i = 0; i < 6; i++) {
      const a = run.findIndex(c => c.kind === 'en' && c.i === i), b = run.findIndex(c => c.kind === 'zh' && c.i === i);
      await page.click(`#mGrid .mcard[data-k="${b}"]`); await page.click(`#mGrid .mcard[data-k="${a}"]`);
      if (i === 0) check(await page.$eval(`#mGrid .mcard[data-k="${a}"]`, x => x.classList.contains('gone')), '配對成功的兩張會消失');
    }
    await page.waitForSelector('.result-card');
    const txt = (await page.textContent('.result-card')).replace(/\s+/g, ' ');
    check(txt.includes('配對完成') && txt.includes('新紀錄') && txt.includes('你的最快紀錄'), '完成：顯示用時和「新紀錄！你的最快紀錄」');
    const rec = await page.evaluate(() => JSON.parse(localStorage.getItem('enReadingPractice.vocab.v1')));
    const key = SID + '|八上|L5';
    check(rec.match.best[key] && rec.match.best[key].ms >= 1000, '紀錄存在個人的 enReadingPractice.vocab.v1：' + key + ' = ' + (rec.match.best[key] || {}).ms + 'ms');
    check(!(await page.evaluate(() => localStorage.getItem('enReadingPractice.class.v1'))), '個人模式不會寫入本班紀錄');
    const st = await starsOf(page); check(!st[SID + '|八上'], '配對遊戲不改熟練度');
    await page.click('#toSetup');
    check((await page.textContent('#matchBest')).includes('配對遊戲你的最快紀錄'), '選課畫面顯示配對遊戲的最快紀錄');
    const em = await noEmoji(page); check(em.length === 0, '沒有表情符號');
    check(errs.length === 0, '沒有程式錯誤' + (errs.length ? '：' + errs.join(' / ') : ''));
    await ctx.close(); }

  console.log('\n## 單字對戰答對也加星');
  { const { ctx, page, errs } = await open(browser, 'battle.html?sheet=' + SID + '&tab=七上&lesson=L2', { device: 'Pixel 7' });
    await page.waitForSelector('#setup:not([hidden])');
    check((await page.getAttribute('#vocabLink', 'href')).startsWith('vocab.html?sheet=' + SID) && (await page.getAttribute('#vocabLink', 'href')).includes('lesson=L2'), '對戰頁標題列有「單字練習」，帶著同一課：' + decodeURIComponent(await page.getAttribute('#vocabLink', 'href')));
    await page.click('.diff-btn[data-diff="easy"]');
    await page.click('#startBtn');
    let answered = 0; const words = {};
    for (let i = 0; i < 3; i++) {
      await page.waitForFunction(() => document.querySelector('#options .opt:not([disabled])') && BattleQuiz._q(), null, { timeout: 8000 });
      const q = await page.evaluate(() => { const q = BattleQuiz._q(); return { a: q.answer, opts: q.options }; });
      const idx = q.opts.findIndex(o => o.toLowerCase() === String(q.a).toLowerCase());
      await page.click(`#options .opt[data-i="${idx}"]`); answered++; words[await page.evaluate(() => BattleQuiz._q().w.en)] = 1;
      await page.waitForTimeout(1300);
    }
    const st = await starsOf(page), bk = st[SID + '|七上'] || {};
    const total = Object.values(bk).reduce((s, x) => s + x.s, 0);
    check(total === Object.keys(words).length, '對戰答對 ' + answered + ' 題、' + Object.keys(words).length + ' 個字：一個字一場最多加一顆星，共 ' + total + ' 顆');
    check(!(await page.isVisible('#vocabLink')), '對戰中隱藏「單字練習」按鈕（不占空間）');
    check(errs.length === 0, '沒有程式錯誤');
    await ctx.close(); }

  console.log('\n## 課堂模式（?class=1）');
  { const { ctx, page, errs } = await open(browser, 'vocab.html?sheet=' + SID + '&tab=七上&lesson=L2&class=1');
    await page.waitForSelector('#setup:not([hidden])');
    check(await page.isVisible('#classBadge') && (await page.textContent('#classBadge')).includes('課堂模式'), '角落有「課堂模式」標籤');
    check(!(await page.isVisible('#reviewBtn')) && (await page.$$('#lessonPick .chip-stars')).length === 0 && await page.isVisible('#classNote'), '不顯示熟練度和今日複習，說明不記錄個人熟練度');
    for (const id of ['#backLink', '#battleLink']) check((await page.getAttribute(id, 'href')).includes('class=1'), id + ' 帶著 class=1：' + decodeURIComponent(await page.getAttribute(id, 'href')));
    await page.click('.mode-card[data-mode="learn"]');
    await waitPhase(page, 'intro');
    for (let i = 0; i < 3; i++) await page.click('#nextBtn');
    await waitPhase(page, 'say'); await page.click('#skipBtn'); await page.click('#skipBtn'); await page.click('#skipBtn');
    await waitPhase(page, 'quiz');
    for (let i = 0; i < 3; i++) {
      await page.waitForFunction(() => { const r = VocabPractice._run(); return r.phase !== 'quiz' || (!r.locked && document.querySelector('#qOpts .opt:not([disabled])')); }, null, { timeout: 8000 });
      if ((await runInfo(page)).phase !== 'quiz') break;
      await solveQuiz(page, false);
    }
    await page.waitForTimeout(800);
    check(!(await page.evaluate(() => localStorage.getItem('enReadingPractice.wordStars.v1'))), '課堂模式答對不累積熟練度');
    await page.click('#quitBtn');
    await page.click('.mode-card[data-mode="match"]');
    await page.waitForSelector('#mGrid');
    const run = await page.evaluate(() => VocabPractice._run().cards);
    const pairs = await page.evaluate(() => VocabPractice._run().pairs.length);
    for (let i = 0; i < pairs; i++) { await page.click(`#mGrid .mcard[data-k="${run.findIndex(c => c.kind === 'en' && c.i === i)}"]`); await page.click(`#mGrid .mcard[data-k="${run.findIndex(c => c.kind === 'zh' && c.i === i)}"]`); }
    await page.waitForSelector('.result-card');
    check((await page.textContent('.result-card')).includes('本班紀錄'), '配對遊戲顯示「本班紀錄」');
    const cs = await page.evaluate(() => JSON.parse(localStorage.getItem('enReadingPractice.class.v1')));
    check(cs && cs.match && Object.keys(cs.match.best).length === 1 && !(await page.evaluate(() => localStorage.getItem('enReadingPractice.vocab.v1'))), '紀錄存在 enReadingPractice.class.v1，不會寫到個人紀錄');
    check(errs.length === 0, '沒有程式錯誤');
    await ctx.close(); }
  { const { ctx, page, errs } = await open(browser, 'battle.html?sheet=' + SID + '&tab=七上&lesson=L2&class=1', { device: 'Pixel 7', init: () => {
      localStorage.setItem('enReadingPractice.battle.v1', JSON.stringify({ best: { 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456|七上|L2|輕鬆': { ms: 1000, combo: 3, correct: 3, total: 3, date: '2026-01-01' } } }));
      localStorage.setItem('enReadingPractice.battle.settings.v1', JSON.stringify({ easy: true })); } });
    await page.waitForSelector('#setup:not([hidden])');
    check(await page.isVisible('#classBadge'), '對戰頁也有「課堂模式」標籤');
    check((await page.textContent('#bestInfo')).includes('的本班紀錄，打倒魔王'), '個人紀錄不會變成本班紀錄：' + (await page.textContent('#bestInfo')));
    check((await page.getAttribute('#backLink', 'href')).includes('class=1') && (await page.getAttribute('#vocabLink', 'href')).includes('class=1'), '回朗讀練習、單字練習的連結都帶 class=1');
    await page.click('#startBtn');
    let guard = 0;
    while (guard++ < 40 && !(await page.isVisible('#result'))) {
      const ready = await page.waitForFunction(() => document.querySelector('#result:not([hidden])') || (document.querySelector('#options .opt:not([disabled])') && BattleQuiz._q()), null, { timeout: 8000 }).catch(() => null);
      if (await page.isVisible('#result')) break;
      const q = await page.evaluate(() => { const q = BattleQuiz._q(); return q && { a: q.answer, opts: q.options }; });
      if (!q) continue;
      const idx = q.opts.findIndex(o => o.toLowerCase() === String(q.a).toLowerCase());
      await page.click(`#options .opt[data-i="${idx}"]`).catch(() => {});
      await page.waitForTimeout(1250);
    }
    await page.waitForSelector('#result:not([hidden])', { timeout: 10000 });
    const t = (await page.textContent('#result')).replace(/\s+/g, ' ');
    check(t.includes('勝利') && t.includes('新紀錄！本班紀錄'), '打贏：顯示「新紀錄！本班紀錄」');
    const cs = await page.evaluate(() => JSON.parse(localStorage.getItem('enReadingPractice.class.v1')));
    const pb = await page.evaluate(() => JSON.parse(localStorage.getItem('enReadingPractice.battle.v1')));
    check(cs.battle && cs.battle.best[SID + '|七上|L2|輕鬆'] && pb.best[SID + '|七上|L2|輕鬆'].ms === 1000, '本班紀錄存在 class.v1，個人紀錄沒被改');
    check(!(await page.evaluate(() => localStorage.getItem('enReadingPractice.wordStars.v1'))), '課堂模式的對戰不累積熟練度');
    check(errs.length === 0, '沒有程式錯誤');
    await ctx.close(); }
  { const { ctx, page, errs } = await open(browser, 'index.html?sheet=' + SID + '&tab=七上&class=1', { device: 'Pixel 7' });
    await page.waitForSelector('#books .book');
    await page.waitForTimeout(300);
    check(await page.isVisible('#classBadge'), '朗讀頁也有「課堂模式」標籤');
    const b = await page.getAttribute('#battleLink', 'href'), v = await page.getAttribute('#vocabLink', 'href');
    check(b.includes('class=1') && v.includes('class=1') && v.startsWith('vocab.html?sheet=' + SID), '朗讀頁的單字對戰、單字練習入口帶 class=1：' + decodeURIComponent(v));
    await page.click('#books .book:nth-child(2)'); await page.waitForTimeout(300);
    check(page.url().includes('class=1'), '切換冊別後網址仍有 class=1');
    check(errs.length === 0, '沒有程式錯誤');
    await ctx.close(); }
  { const { ctx, page } = await open(browser, 'index.html?sheet=' + SID + '&tab=七上', { device: 'Pixel 7' });
    await page.waitForSelector('#books .book'); await page.waitForTimeout(300);
    const v = await page.getAttribute('#vocabLink', 'href');
    check(!(await page.isVisible('#classBadge')) && !v.includes('class') && v.includes('tab='), '個人模式：沒有標籤，連結不帶 class：' + decodeURIComponent(v));
    await ctx.close(); }

  console.log('\n## 釘住、版面');
  for (const vp of [[360, 640], [412, 700], [390, 664], [960, 470], [1366, 768], [1920, 1080]]) {
    const { ctx, page, errs } = await open(browser, 'vocab.html?sheet=' + SID + '&tab=八上&lesson=L5', { viewport: { width: vp[0], height: vp[1] }, desktop: vp[0] > 900 });
    await page.waitForSelector('#setup:not([hidden])');
    await page.click('.mode-card[data-mode="match"]'); await page.waitForSelector('#mGrid');
    const m = await page.evaluate(() => { const g = [...document.querySelectorAll('.mcard')].map(x => x.getBoundingClientRect()); const st = document.querySelector('#stage'); return { bottom: Math.max(...g.map(r => r.bottom)), h: innerHeight, minH: Math.min(...g.map(r => r.height)), sh: document.documentElement.scrollHeight, stageScroll: st.scrollHeight - st.clientHeight }; });
    check(m.sh <= vp[1] + 1 && m.minH >= 44, `${vp.join('×')} 配對：頁面不超過一個螢幕，卡片高 ${Math.round(m.minH)}px，${m.stageScroll > 0 ? '卡片區可捲動 ' + m.stageScroll + 'px' : '12 張全部看得到'}`);
    await page.screenshot({ path: `${SP}/voc-match-${vp.join('x')}.png` });
    await page.click('#quitBtn');
    await page.click('.mode-card[data-mode="learn"]'); await waitPhase(page, 'intro');
    for (let i = 0; i < 5; i++) await page.click('#nextBtn');
    await waitPhase(page, 'say'); for (let i = 0; i < 5; i++) await page.click('#skipBtn');
    await waitPhase(page, 'quiz');
    await page.waitForSelector('#qOpts .opt');
    const q = await page.evaluate(() => { const o = [...document.querySelectorAll('#qOpts .opt')].map(x => x.getBoundingClientRect()); const q = document.querySelector('#quitBtn').getBoundingClientRect(); return { bottom: Math.max(...o.map(r => r.bottom)), minH: Math.min(...o.map(r => r.height)), quit: q.bottom <= innerHeight && q.top >= 0, sh: document.documentElement.scrollHeight, h: innerHeight }; });
    check(q.bottom <= vp[1] && q.minH >= 44 && q.quit && q.sh <= vp[1] + 1, `${vp.join('×')} 選擇題：4 個選項（最矮 ${Math.round(q.minH)}px）和離開都在畫面內`);
    await page.screenshot({ path: `${SP}/voc-quiz-${vp.join('x')}.png` });
    if (vp[0] === 360) {
      // 頁面被捲動會被拉回；非捲動區塊的滑動被擋下
      const pin = await page.evaluate(async () => {
        const d = document.createElement('div'); d.style.height = '3000px'; d.style.width = '10px'; document.documentElement.appendChild(d);
        window.scrollTo(0, 100); await new Promise(r => setTimeout(r, 100));
        const y = window.scrollY; d.remove();
        const t = new Touch({ identifier: 1, target: document.querySelector('.p-top'), clientX: 100, clientY: 100 });
        const ev = new TouchEvent('touchmove', { cancelable: true, bubbles: true, touches: [t], targetTouches: [t], changedTouches: [t] });
        document.querySelector('.p-top').dispatchEvent(ev);
        const t2 = new Touch({ identifier: 2, target: document.querySelector('#stage .opt'), clientX: 100, clientY: 400 });
        const ev2 = new TouchEvent('touchmove', { cancelable: true, bubbles: true, touches: [t2], targetTouches: [t2], changedTouches: [t2] });
        document.querySelector('#stage .opt').dispatchEvent(ev2);
        return { y, blocked: ev.defaultPrevented, stageFree: !ev2.defaultPrevented, pos: getComputedStyle(document.body).position };
      });
      check(pin.y === 0 && pin.pos === 'fixed', '練習中頁面被捲動會拉回 0（body position: fixed）');
      check(pin.blocked && pin.stageFree, '標題區的滑動被擋下，題目區（可捲動）不擋');
      await page.click('#quitBtn');
      await page.click('.mode-card[data-mode="learn"]'); await waitPhase(page, 'intro');
      await page.screenshot({ path: `${SP}/voc-intro-360.png` });
      const ic = await page.evaluate(() => { const r = document.querySelector('#nextBtn').getBoundingClientRect(); const st = document.querySelector('#stage'); return { vis: r.bottom <= innerHeight || st.scrollHeight > st.clientHeight }; });
      check(ic.vis, '360×640 認識卡片：按鈕看得到或可以捲到');
      await page.click('#quitBtn');
      await page.click('.mode-card[data-mode="cards"]'); await page.waitForSelector('#flash');
      const fc = await page.evaluate(() => { const a = document.querySelector('#gotIt').getBoundingClientRect(); return a.bottom <= innerHeight; });
      check(fc, '360×640 單字卡：「會」按鈕在畫面內');
      await page.screenshot({ path: `${SP}/voc-cards-360.png` });
    }
    check(errs.length === 0, `${vp.join('×')} 沒有程式錯誤` + (errs.length ? '：' + errs.join(' / ') : ''));
    await ctx.close();
  }
  { const { ctx, page } = await open(browser, 'vocab.html?sheet=' + SID + '&tab=七上', { viewport: { width: 412, height: 800 } });
    await page.waitForSelector('#setup:not([hidden])');
    await page.screenshot({ path: `${SP}/voc-setup.png`, fullPage: true });
    const zoom = await page.evaluate(() => [document.documentElement.classList.contains('no-zoom'), getComputedStyle(document.body).touchAction]);
    check(zoom[0] && zoom[1].includes('pan'), '單字練習頁禁止兩指縮放（no-zoom，touch-action ' + zoom[1] + '）');
    const scroll = await page.evaluate(async () => { window.scrollTo(0, 200); await new Promise(r => setTimeout(r, 100)); return window.scrollY; });
    check(scroll > 0, '選課畫面可以正常捲動（不釘住）');
    await ctx.close(); }

  console.log('\n## 讀不到試算表：用範例單字');
  { const ctx = await browser.newContext({ ...devices['Pixel 7'] });
    await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
    await ctx.route('https://docs.google.com/**', r => r.abort());
    await ctx.addInitScript(initMocks, {});
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(B + 'vocab.html');
    await page.waitForSelector('#setup:not([hidden])');
    check(await page.isVisible('#vocabNotice') && (await page.textContent('#bookPick')).includes('範例'), '顯示提示，改用範例單字');
    await page.click('.mode-card[data-mode="cards"]'); await page.waitForSelector('#flash');
    check(true, '範例單字也能練單字卡');
    check(errs.length === 0, '沒有程式錯誤' + (errs.length ? '：' + errs.join(' / ') : ''));
    await ctx.close(); }

  await browser.close();
  console.log(`\n通過 ${ok}，失敗 ${bad}`);
  process.exit(bad ? 1 : 0);
})();
