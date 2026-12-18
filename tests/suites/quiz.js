// 單字小考小幫手
const { chromium } = require('playwright');
const fs = require('fs');
const B = process.env.BASE || 'http://localhost:8768/', SP = process.env.OUT;
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const A8 = fs.readFileSync(process.env.REALDATA + '/八上附錄.csv', 'utf8'), A7 = fs.readFileSync(process.env.REALDATA + '/七上附錄.csv', 'utf8');
const W8 = '"課次","編號","單字","詞性","中文","必背","備註"\n"L1","1","zzzword","n.","不該出現","",""';
const S8 = '"課次","編號","分類","英文句子","中文翻譯","小提醒"\n"L1","1","Dialogue","It is sunny today.","今天晴天。",""';
const tabs = [['八上', '10', S8], ['八上附錄', '11', A8], ['七上附錄', '12', A7], ['八上單字', '13', W8]];
const html = `<html><head><title>測試</title></head><body><script>${tabs.map(t => `items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>`;
let ok = 0, bad = 0; function check(c, m) { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } }
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{FE0F}]/u;
const Q = (p) => B + 'quiz.html?sheet=' + SID + '&' + p;

async function mkCtx(browser, vp, fast, opts, order) {
  const ctx = await browser.newContext(Object.assign({ viewport: vp, hasTouch: true }, opts || {}));
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://docs.google.com/**', route => {
    const u = decodeURIComponent(route.request().url()), h = { 'access-control-allow-origin': '*' };
    if (u.includes('/htmlview')) return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: html });
    const gid = (u.match(/gid=(\d+)/) || [])[1]; const t = tabs.find(x => x[1] === gid) || tabs[0];
    return route.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: t[2] });
  });
  if (fast) await ctx.route('**/config.js', async route => {
    const r = await route.fetch(); let b = await r.text();
    b = b.replace(/QUIZ_GAP_SECONDS: [\d.]+/, 'QUIZ_GAP_SECONDS: 0.15').replace(/QUIZ_ANSWER_SECONDS: [\d.]+/, 'QUIZ_ANSWER_SECONDS: ' + fast);
    return route.fulfill({ response: r, body: b });
  });
  if (order !== 'none') await ctx.addInitScript(o => {
    const k = 'enReadingPractice.quiz.settings.v1';
    if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ order: o }));
  }, order || 'seq');
  await ctx.addInitScript(() => {
    window.__said = [];
    const ss = window.speechSynthesis;
    ss.speak = u => { window.__said.push({ t: u.text, r: u.rate, v: u.volume }); setTimeout(() => u.onend && u.onend(), 30); };
    ss.cancel = () => {};
  });
  return ctx;
}
async function noEmoji(page, where) {
  const found = await page.evaluate(src => {
    const re = new RegExp(src, 'u'), out = [];
    document.querySelectorAll('body *').forEach(el => {
      if (el.closest('[hidden]')) return;
      for (const n of el.childNodes) if (n.nodeType === 3 && re.test(n.textContent)) out.push(n.textContent.trim());
      ['title', 'aria-label'].forEach(a => { const v = el.getAttribute(a); if (v && re.test(v)) out.push(v); });
    });
    return out;
  }, EMOJI.source);
  check(!found.length, where + '沒有表情符號' + (found.length ? '：' + found.slice(0, 3).join(' / ') : ''));
}
const txt = (page, s) => page.$eval(s, e => e.textContent.trim());
const said = page => page.evaluate(() => window.__said.filter(x => x.v !== 0).map(x => x.t));
async function home(page, url) { await page.goto(url); await page.waitForSelector('#home:not([hidden])', { timeout: 15000 }); }
async function runAll(page) {
  await page.click('#startBtn');
  await page.waitForSelector('#done:not([hidden])', { timeout: 60000 });
}

(async () => {
  const browser = await chromium.launch();
  try {
    /* ---------- 1. 首頁、範圍、◀ ▶ ---------- */
    console.log('首頁範圍');
    let ctx = await mkCtx(browser, { width: 412, height: 800 }, 0.6);
    let page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await home(page, Q('class=809&book=八上&mode=en&end=next'));
    check(await txt(page, '#todayRange') === '第 1 課 1～5', '第一次打開：第 1 課 1～5（' + await txt(page, '#todayRange') + '）');
    check((await txt(page, '#where')).includes('809'), '標題列顯示班級');
    check(await page.$eval('#prevBtn', b => b.disabled), '一開始 ◀ 不能按');
    const words = await page.evaluate(() => QuizHelper._state.words.length);
    check(words === 233, '只讀八上附錄（233 個字，不混入八上單字）：' + words);
    await page.click('#nextBtn');
    check(await txt(page, '#todayRange') === '第 1 課 6～10', '▶ → 6～10');
    await page.click('#prevBtn');
    check(await txt(page, '#todayRange') === '第 1 課 1～5', '◀ → 1～5');
    for (let i = 0; i < 7; i++) await page.click('#nextBtn');
    check(await txt(page, '#todayRange') === '第 1 課 36～38、第 2 課 1～2', 'next：跨課 第 1 課 36～38、第 2 課 1～2（' + await txt(page, '#todayRange') + '）');
    await page.click('#nextBtn');
    check(await txt(page, '#todayRange') === '第 2 課 3～7', '再 ▶ → 第 2 課 3～7');
    await page.click('#prevBtn');
    check(await txt(page, '#todayRange') === '第 1 課 36～38、第 2 課 1～2', '◀ 回來');
    await page.click('#backToPlan');
    check(await txt(page, '#todayRange') === '第 1 課 1～5', '回到原本的進度');
    await noEmoji(page, '首頁');

    /* ---------- 2. 考試流程（聽英文） ---------- */
    console.log('考試流程');
    await page.click('#nextBtn');   // 6～10（含 autumn / fall 念法、feel / felt）
    await page.evaluate(() => window.__said = []);
    await page.click('#startBtn');
    check(await page.evaluate(() => document.body.classList.contains('in-quiz')), '考試中畫面釘住');
    const unlock = await page.evaluate(() => window.__said.some(x => x.v === 0));
    check(unlock, '按開始時先送出音量 0 的喚醒語音');
    await page.waitForFunction(() => window.__said.filter(x => x.v !== 0).length >= 3, null, { timeout: 10000 });
    const s1 = await said(page);
    check(s1.slice(0, 3).every(t => t === 'cloudy'), '第 1 題（第 6 個字 cloudy）念 3 次：' + s1.slice(0, 3).join('/'));
    const rate = await page.evaluate(() => window.__said.find(x => x.v !== 0).r);
    check(Math.abs(rate - 0.75) < 0.01, '語速 0.75');
    check(await txt(page, '#rNo') === '第 1 題', '畫面只顯示「第 1 題」');
    check(!(await page.$eval('#run', e => e.innerText)).includes('cloudy'), '畫面上看不到單字');
    check((await txt(page, '#rPos')) === 'adj.', '顯示詞性 adj.');
    // 倒數中暫停
    await page.waitForFunction(() => QuizHelper._R() && QuizHelper._R().phase === 'count', null, { timeout: 8000 });
    await page.click('#pauseBtn');
    const l1 = await page.evaluate(() => QuizHelper._R().left);
    await page.waitForTimeout(1000);
    const l2 = await page.evaluate(() => QuizHelper._R().left);
    check(l1 === l2 && (await txt(page, '#rStatus')).includes('已暫停'), '暫停後倒數不動');
    check((await txt(page, '#pauseBtn')).includes('繼續'), '暫停鈕變成「繼續」');
    await page.click('#pauseBtn');
    // 再念一次
    await page.evaluate(() => window.__said = []);
    await page.click('#againBtn');
    await page.waitForFunction(() => QuizHelper._R().phase === 'count', null, { timeout: 5000 });
    check((await said(page)).join() === 'cloudy', '再念一次：念 1 次後重新倒數');
    // 自動換題
    await page.waitForFunction(() => QuizHelper._R().qi === 1, null, { timeout: 5000 });
    check(true, '倒數結束自動換下一題');
    await page.waitForFunction(() => window.__said.filter(x => x.v !== 0).length >= 4, null, { timeout: 8000 });
    // 下一題 (q2 → q3)
    await page.click('#skipBtn');
    check(await page.evaluate(() => QuizHelper._R().qi) === 2, '按「下一題」換題');
    await page.waitForFunction(() => window.__said.slice(-1)[0].t === 'cloudy' || window.__said.some(x => x.t === 'autumn, fall') || true);
    await page.waitForSelector('#done:not([hidden])', { timeout: 30000 });
    const all = await said(page);
        check(!(await page.evaluate(() => document.body.classList.contains('in-quiz'))), '考完不再釘住');
    // 對答案：先確認
    await page.click('#showAnsBtn');
    check(await page.$eval('#qConfirm', e => !e.hidden), '對答案前先出現確認框');
    await page.click('#qConfirmNo');
    check(await page.$eval('#answers', e => e.hidden), '按「還沒」不顯示答案');
    await page.click('#showAnsBtn'); await page.click('#qConfirmYes');
    await page.waitForSelector('#answers:not([hidden])');
    const rows = await page.$$eval('#ansBody tr', t => t.map(r => [...r.cells].map(c => c.textContent.trim())));
    check(rows.length === 5 && rows[0][1] === 'cloudy' && rows[0][3] === 'adj.', '答案表 5 列：' + rows.map(r => r[1]).join(', '));
    check((await txt(page, '#scoreHint')).includes('英文、中文各 10 分'), '配分提示');
    check(await txt(page, '#nextRange') === '第 1 課 11～15', '下次考：第 1 課 11～15');
    await page.evaluate(() => window.__said = []);
    await page.click('#ansBody tr:nth-child(1) .q-say');
    await page.waitForTimeout(150);
    check((await said(page)).join() === 'cloudy', '答案表喇叭念單字');
    await page.click('#peekBtn');
    const peek = await page.$$eval('#peekList li b', b => b.map(x => x.textContent));
    check(peek.length === 5 && peek[0] === 'autumn / fall', '看下次的字：' + peek.join(', '));
    await noEmoji(page, '答案頁');
    await page.reload(); await page.waitForSelector('#home:not([hidden])');
    check(await txt(page, '#todayRange') === '第 1 課 11～15', '重新打開：今天考 = 上次顯示的下次考');

    /* ---------- 3. 中途離開不算 ---------- */
    console.log('中途離開');
    await page.click('#startBtn');
    await page.evaluate(() => window.__said = []);
    await page.waitForFunction(() => window.__said.filter(x => x.v !== 0).length >= 1, null, { timeout: 8000 });
    const sa = await said(page);
    check(sa[0] === 'autumn, fall', '有念法時念「念法」：' + sa[0]);
    await page.click('#quitBtn');
    check(!(await page.$eval('#run', e => e.hidden)), '按一次「結束」只是提醒');
    await page.click('#quitBtn');
    await page.waitForSelector('#home:not([hidden])');
    await page.reload(); await page.waitForSelector('#home:not([hidden])');
    check(await txt(page, '#todayRange') === '第 1 課 11～15', '中途結束，進度不變');
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('enReadingPractice.quiz.v1')));
    check(stored && stored[SID_ + '|八上|809'] !== undefined || Object.keys(stored).some(k => k.endsWith('|八上|809')), '進度存在 enReadingPractice.quiz.v1，key 含 八上|809');

    /* ---------- 4. 自己選範圍、隨機複習、從頭 ---------- */
    console.log('更多選項');
    await page.click('#moreBtn');
    await page.selectOption('#mLesson', '2');   // L3
    await page.selectOption('#mFrom', { label: '4' });
    await page.selectOption('#mTo', { label: '6' });
    await page.click('#mApply');
    check(await txt(page, '#todayRange') === '第 3 課 4～6', '自己選：第 3 課 4～6');
    await page.click('#rLessons button[data-li="0"]'); await page.click('#rLessons button[data-li="1"]');
    await page.click('#rApply');
    const rr = await txt(page, '#todayRange');
    check(rr.startsWith('隨機複習 第 1 課、第 2 課'), '隨機複習：' + rr);
    check(await page.$eval('#nextBtn', b => b.disabled), '隨機複習時 ▶ 不能按');
    await runAll(page);
    await page.click('#showAnsBtn'); await page.click('#qConfirmYes');
    check(await txt(page, '#nextRange') === '第 1 課 11～15' && (await txt(page, '#nextNote')).includes('進度沒有改變'), '隨機複習完：下次考仍是 11～15');
    await page.click('#homeBtn');
    check(await txt(page, '#todayRange') === '第 1 課 11～15', '回到首頁是原本進度');
    await page.click('#moreBtn').catch(() => {});
    if (await page.$eval('#morePanel', e => e.hidden)) await page.click('#moreBtn');
    await page.click('#resetBtn'); await page.click('#qConfirmYes');
    check(await txt(page, '#todayRange') === '第 1 課 1～5', '從頭開始');
    check(!errs.length, '沒有 JS 錯誤' + (errs.length ? '：' + errs.join(' | ') : ''));
    await ctx.close();

    /* ---------- 5. fill 模式 ---------- */
    console.log('fill 模式');
    ctx = await mkCtx(browser, { width: 360, height: 740 }, 0.3);
    page = await ctx.newPage();
    await home(page, Q('class=701&book=八上&mode=en&end=fill'));
    for (let i = 0; i < 7; i++) await page.click('#nextBtn');
    check(await txt(page, '#todayRange') === '第 1 課 36～38、第 1 課複習 2 個', 'fill：第 1 課 36～38、第 1 課複習 2 個（' + await txt(page, '#todayRange') + '）');
    await page.click('#nextBtn');
    check(await txt(page, '#todayRange') === '第 2 課 1～5', 'fill：▶ → 第 2 課 1～5');
    await page.click('#prevBtn');
    check((await txt(page, '#todayRange')).startsWith('第 1 課 36～38'), 'fill：◀ 回到第 1 課最後一段');
    for (let i = 0; i < 6; i++) await page.click('#prevBtn');
    check(await txt(page, '#todayRange') === '第 1 課 6～10', 'fill：◀ 六次 → 6～10');
    // 第 1 課 31～35 考完 → 下次 36～38＋複習
    for (let i = 0; i < 5; i++) await page.click('#nextBtn');
    check(await txt(page, '#todayRange') === '第 1 課 31～35', '31～35');
    await runAll(page);
    await page.click('#showAnsBtn'); await page.click('#qConfirmYes');
    const nx = await txt(page, '#nextRange');
    check(nx === '第 1 課 36～38、第 1 課複習 2 個', '下次考（fill）：' + nx);
    await page.click('#peekBtn');
    const pk = await page.$$eval('#peekList li', l => l.length);
    const pkHint = await page.$eval('#peekList', e => e.innerText);
    check(pk === 3 && pkHint.includes('2 個是第 1 課的複習'), '看下次的字：只列 3 個新字，複習只說個數');
    const planKeys = await page.evaluate(() => JSON.parse(localStorage.getItem('enReadingPractice.quiz.v1')));
    const pl = Object.values(planKeys)[0].plan.items;
    await page.reload(); await page.waitForSelector('#home:not([hidden])');
    const pl2 = await page.evaluate(() => QuizHelper._state.plan.items.map(x => QuizHelper._state.words[x.i].key));
    check(JSON.stringify(pl.map(x => x.k)) === JSON.stringify(pl2), '重新打開：複習抽到的字和上次記下的一樣');
    await page.evaluate(() => window.__said = []);
    await runAll(page);
    const s5 = await said(page);
    check(s5.length === 15, 'fill 考 5 題，每題念 3 次（' + s5.length + '）');
    await page.click('#showAnsBtn'); await page.click('#qConfirmYes');
    check(await txt(page, '#nextRange') === '第 2 課 1～5', '考完 fill 那次 → 下次從第 2 課 1 開始');
    // 版面：直放手機
    await page.click('#homeBtn');
    await page.click('#startBtn');
    await page.waitForFunction(() => QuizHelper._R() && QuizHelper._R().qi === 0);
    const lay = await page.evaluate(() => {
      const ids = ['againBtn', 'pauseBtn', 'skipBtn', 'quitBtn', 'rNo', 'rPos', 'rTimer'];
      return { h: innerHeight, w: innerWidth, sh: document.documentElement.scrollHeight, out: ids.filter(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.top < 0 || r.height === 0; }), minBtn: Math.min(...['againBtn', 'pauseBtn', 'skipBtn'].map(id => document.getElementById(id).getBoundingClientRect().height)) };
    });
    check(!lay.out.length && lay.minBtn >= 48, '360×740 考試畫面：全部在畫面內、按鈕 ≥48px ' + JSON.stringify(lay));
    await page.screenshot({ path: SP + '/qz-run-360.png' });
    await noEmoji(page, '考試畫面');
    await ctx.close();

    /* ---------- 6. 看中文 ---------- */
    console.log('看中文');
    ctx = await mkCtx(browser, { width: 1920, height: 1080 }, 0.4);
    page = await ctx.newPage();
    await home(page, Q('class=901&book=七上&mode=zh&end=next'));
    check(await txt(page, '#todayRange') === 'Get Ready 1～4、第 1 課 1', '七上：Get Ready 在第 1 課前面（' + await txt(page, '#todayRange') + '）');
    await page.screenshot({ path: SP + '/qz-home-1920.png' });
    await page.evaluate(() => window.__said = []);
    await page.click('#startBtn');
    await page.waitForFunction(() => QuizHelper._R() && QuizHelper._R().qi === 0);
    check(await page.$eval('#rZh', e => !e.hidden && e.textContent.length > 0), '看中文：顯示中文 ' + await txt(page, '#rZh'));
    check(await page.$eval('#againBtn', e => e.hidden), '看中文：沒有「再念一次」');
    const fs1920 = await page.$eval('#rZh', e => parseFloat(getComputedStyle(e).fontSize));
    check(fs1920 >= 80, '1920×1080 中文字夠大：' + fs1920 + 'px');
    await page.screenshot({ path: SP + '/qz-run-1920.png' });
    await page.waitForSelector('#done:not([hidden])', { timeout: 20000 });
    check((await said(page)).length === 0, '看中文：沒有念任何字');
    await page.click('#showAnsBtn'); await page.click('#qConfirmYes');
    check((await txt(page, '#scoreHint')).includes('英文每題 20 分'), '看中文配分：英文每題 20 分');
    await page.screenshot({ path: SP + '/qz-ans-1920.png', fullPage: true });
    await ctx.close();

    /* ---------- 7. 沒有班級：選班級；找不到冊別 ---------- */
    console.log('選班級');
    ctx = await mkCtx(browser, { width: 412, height: 700 });
    page = await ctx.newPage();
    await page.goto(Q('x=1')); await page.waitForSelector('#pick:not([hidden])');
    check(await page.$eval('#pClass', e => e.value) === '809', '預設班級 809');
    check(await page.$eval('#pBook button[aria-pressed="true"]', e => e.textContent.includes('八上')), '預設八上');
    const books = await page.$$eval('#pBook button', b => b.map(x => x.textContent));
    check(books.length === 2, '冊別只有有附錄的：' + books.join(','));
    await page.screenshot({ path: SP + '/qz-pick-412.png', fullPage: true });
    await page.fill('#pClass', '705'); await page.click('#pMode button[data-v="zh"]'); await page.click('#pEnd button[data-v="fill"]');
    await page.click('#pGo'); await page.waitForSelector('#home:not([hidden])');
    const u = new URL(page.url());
    check(u.searchParams.get('class') === '705' && u.searchParams.get('mode') === 'zh' && u.searchParams.get('end') === 'fill' && u.searchParams.get('sheet') === SID, '確定後網址：' + u.search);
    await page.screenshot({ path: SP + '/qz-home-412.png', fullPage: true });
    await page.goto(Q('class=809&book=九下')); await page.waitForSelector('#pick:not([hidden])');
    check((await txt(page, '#quizNotice')).includes('九下附錄'), '找不到冊別時提示');
    await ctx.close();

    /* ---------- 8. 首頁入口、老師專區 ---------- */
    console.log('入口');
    ctx = await mkCtx(browser, { width: 412, height: 800 });
    page = await ctx.newPage();
    await page.goto(B + 'index.html?sheet=' + SID);
    await page.waitForTimeout(1500);
    console.log('   battleLink', await page.$eval('#battleLink', a => a.getAttribute('href')));
    // 階段 2a：單字小考入口從首頁搬到教師專區（首頁頁尾 #teacherLink → teacher-zone.html）
    const tz = await page.$eval('#teacherLink', a => a.getAttribute('href'));
    check(tz.startsWith('teacher-zone.html?sheet=' + SID), '首頁頁尾的教師專區連結（帶著試算表、冊別、課次）：' + tz);
    await page.screenshot({ path: SP + '/qz-index.png' });
    await page.goto(B + tz);
    await page.waitForSelector('#quizLink');
    const href = await page.$eval('#quizLink', a => a.getAttribute('href'));
    check(href === 'quiz.html?sheet=' + SID, '教師專區的單字小考連結（只帶試算表）：' + href);
    await page.goto(B + 'teacher.html');
    const tu = await page.$eval('#quizUrl', e => e.value);
    check(/quiz\.html\?class=809&book=%E5%85%AB%E4%B8%8A&mode=en&end=next$/.test(tu), '老師專區預設網址：' + decodeURIComponent(tu));
    await page.fill('#qzClass', '702'); await page.selectOption('#qzMode', 'zh'); await page.selectOption('#qzEnd', 'fill'); await page.selectOption('#qzBook', '七上');
    const tu2 = decodeURIComponent(await page.$eval('#quizUrl', e => e.value));
    check(tu2.endsWith('quiz.html?class=702&book=七上&mode=zh&end=fill'), '改設定後網址：' + tu2);
    await page.$eval('#quizSection', e => e.scrollIntoView());
    await page.screenshot({ path: SP + '/qz-teacher.png' });
    await ctx.close();

    /* ---------- 9. 一課剩不到 5 個字：三種設定 ---------- */
    console.log('剩不到 5 個字');
    const cases = [
      ['next', '33', '37', '第 1 課 38、第 2 課 1～4', '第 2 課 5～9'],
      ['next', '31', '35', '第 1 課 36～38、第 2 課 1～2', '第 2 課 3～7'],
      ['fill', '33', '37', '第 1 課 38、第 1 課複習 4 個', '第 2 課 1～5'],
      ['fill', '31', '35', '第 1 課 36～38、第 1 課複習 2 個', '第 2 課 1～5'],
      ['loop', '33', '37', '第 1 課 38、第 1 課（第 2 輪）1～4', '第 1 課（第 2 輪）5～9'],
      ['loop', '31', '35', '第 1 課 36～38、第 1 課（第 2 輪）1～2', '第 1 課（第 2 輪）3～7']
    ];
    for (const [end, a, b, want, after] of cases) {
      ctx = await mkCtx(browser, { width: 412, height: 800 }, 0.2);
      page = await ctx.newPage();
      const e2 = []; page.on('pageerror', e => e2.push(e.message));
      await home(page, Q('class=8' + end + '&book=八上&mode=en&end=' + end));
      await page.click('#moreBtn');
      await page.selectOption('#mLesson', '0');
      await page.selectOption('#mFrom', { label: a }); await page.selectOption('#mTo', { label: b });
      await page.click('#mApply');
      await runAll(page);
      await page.click('#showAnsBtn'); await page.click('#qConfirmYes');
      const nr = await txt(page, '#nextRange');
      check(nr === want, `${end}・剩 ${38 - +b} 個：下次考 ${nr}`);
      await page.reload(); await page.waitForSelector('#home:not([hidden])');
      check(await txt(page, '#todayRange') === want, `${end}・重新打開範圍一樣`);
      if (end === 'loop') {
        check(await txt(page, '#loopNote') === '第 1 課第 1 輪', 'loop：進度說明 ' + await txt(page, '#loopNote'));
        const items = await page.evaluate(() => QuizHelper._state.plan.items.map(x => QuizHelper._state.words[x.i].key));
        check(items.length === 5 && items.every(k => k.startsWith('L1#')), 'loop：5 個字都在第 1 課 ' + items.join(','));
      }
      await runAll(page);
      await page.click('#showAnsBtn'); await page.click('#qConfirmYes');
      const nr2 = await txt(page, '#nextRange');
      check(nr2 === after, `${end}・再下一次：${nr2}`);
      if (end === 'loop') {
        await page.click('#homeBtn');
        check(await txt(page, '#loopNote') === '第 1 課第 2 輪', 'loop：第 2 輪 ' + await txt(page, '#loopNote'));
        check(!(await page.$eval('#nextLessonBtn', e => e.hidden)), 'loop：有「換到下一課」');
        await page.click('#prevBtn');
        check(await txt(page, '#todayRange') === want, 'loop：◀ 回到上一段 ' + await txt(page, '#todayRange'));
        await page.click('#nextBtn'); await page.click('#nextBtn');
        check(await txt(page, '#todayRange') === (b === '37' ? '第 1 課（第 2 輪）10～14' : '第 1 課（第 2 輪）8～12'), 'loop：▶ 繼續在本課 ' + await txt(page, '#todayRange'));
        await page.click('#nextLessonBtn');
        check(await txt(page, '#todayRange') === '第 2 課 1～5' && await txt(page, '#loopNote') === '第 2 課第 1 輪', 'loop：換到下一課 → 第 2 課 1～5、第 1 輪');
        await page.screenshot({ path: SP + '/qz-loop-412.png', fullPage: true });
      }
      check(!e2.length, end + ' 沒有 JS 錯誤' + (e2.length ? '：' + e2.join(' | ') : ''));
      await ctx.close();
    }
    // 短的課（Get Ready 只有 4 個字）用 loop
    ctx = await mkCtx(browser, { width: 412, height: 800 }, 0.2);
    page = await ctx.newPage();
    await home(page, Q('class=7loop&book=七上&mode=en&end=loop'));
    check(await txt(page, '#todayRange') === 'Get Ready 1～4', 'loop：4 個字的課只考 4 個 ' + await txt(page, '#todayRange'));
    await page.click('#nextBtn');
    check(await txt(page, '#todayRange') === 'Get Ready（第 2 輪）1～4', 'loop：短的課下一輪 ' + await txt(page, '#todayRange'));
    await ctx.close();

    /* ---------- 10. 播放順序 ---------- */
    console.log('播放順序');
    ctx = await mkCtx(browser, { width: 412, height: 800 }, 0.4, null, 'none');
    page = await ctx.newPage();
    await home(page, Q('class=8rand&book=八上&mode=en&end=next'));
    check(await page.$eval('#orderSeg button[data-v="rand"]', b => b.getAttribute('aria-pressed') === 'true'), '預設「隨機」');
    await page.click('#orderSeg button[data-v="seq"]');
    await page.reload(); await page.waitForSelector('#home:not([hidden])');
    check(await page.$eval('#orderSeg button[data-v="seq"]', b => b.getAttribute('aria-pressed') === 'true'), '記住「依序」');
    await page.click('#orderSeg button[data-v="rand"]');
    await page.evaluate(() => window.__said = []);
    await page.click('#startBtn');
    // 第 2 題念完後按「上一題」、再念一次
    await page.waitForFunction(() => QuizHelper._R() && QuizHelper._R().qi === 1 && QuizHelper._R().phase === 'count', null, { timeout: 15000 });
    const q1 = await page.evaluate(() => { const R = QuizHelper._R(); return QuizHelper._state.words[R.seq[0].i].en; });
    await page.evaluate(() => window.__said = []);
    await page.click('#backBtn');
    await page.waitForFunction(() => window.__said.filter(x => x.v !== 0).length >= 1);
    check(await txt(page, '#rNo') === '第 1 題' && (await said(page))[0] === q1, '上一題：回到第 1 題、念同一個字 ' + q1);
    await page.waitForFunction(() => QuizHelper._R().phase === 'count', null, { timeout: 8000 });
    await page.click('#againBtn');
    await page.waitForFunction(() => QuizHelper._R().phase === 'count', null, { timeout: 8000 });
    check((await said(page)).slice(-1)[0] === q1, '再念一次：還是同一個字');
    await page.evaluate(() => window.__said = []);
    // 從第 1 題重新念到結束，記錄每題念的字
    await page.waitForSelector('#done:not([hidden])', { timeout: 60000 });
    const sl = await said(page);
    const playedSeq = [q1, sl[0], sl[3], sl[6], sl[9]];
    check(sl.length === 12, '第 2～5 題各念 3 次（' + sl.length + '）');
    await page.click('#showAnsBtn'); await page.click('#qConfirmYes');
    const ans = await page.$$eval('#ansBody tr', t => t.map(r => [r.cells[0].textContent.trim(), r.cells[1].textContent.trim()]));
    check(JSON.stringify(ans.map(r => r[1])) === JSON.stringify(playedSeq), '對答案順序＝念的順序：' + playedSeq.join(', '));
    check(ans.map(r => r[0]).join() === '第 1 題,第 2 題,第 3 題,第 4 題,第 5 題', '答案標上第 1 題～第 5 題');
    const orig = ['season', 'weather', 'rainy', 'wet', 'sunny'];
    check(ans.length === 5 && ans.map(r => r[1]).slice().sort().join() === orig.slice().sort().join(), '隨機只打亂這 5 個字');
    check(ans.map(r => r[1]).join() !== orig.join(), '隨機順序和原本不同');
    check((await txt(page, '#orderHint')).includes('隨機'), '答案頁說明是隨機順序');
    check(await txt(page, '#nextRange') === '第 1 課 6～10', '隨機不影響進度：下次 6～10');
    await page.screenshot({ path: SP + '/qz-ans-rand-412.png', fullPage: true });
    // 看中文＋隨機
    await page.goto(Q('class=8randzh&book=八上&mode=zh&end=next')); await page.waitForSelector('#home:not([hidden])');
    await page.click('#startBtn');
    const shown = [];
    for (let k = 0; k < 5; k++) {
      await page.waitForFunction(k => QuizHelper._R() && QuizHelper._R().qi === k, k, { timeout: 8000 });
      shown.push(await txt(page, '#rZh'));
    }
    await page.waitForSelector('#done:not([hidden])', { timeout: 10000 });
    await page.click('#showAnsBtn'); await page.click('#qConfirmYes');
    const zhs = await page.$$eval('#ansBody tr', t => t.map(r => r.cells[2].textContent.trim()));
    check(JSON.stringify(zhs) === JSON.stringify(shown), '看中文＋隨機：答案順序＝顯示順序');
    await ctx.close();
  } catch (e) { bad++; console.log('例外', e); }
  await browser.close();
  console.log(`\n通過 ${ok}，失敗 ${bad}`);
})();
const SID_ = SID;
