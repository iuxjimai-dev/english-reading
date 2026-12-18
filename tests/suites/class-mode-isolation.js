// 課堂模式不讀、不寫學生個人紀錄（階段 1 實機驗收後補的完整檢查）
// 先放好所有個人紀錄，再用「這台裝置記住的課堂模式」和網址 ?class=1 兩種方式，
// 實際做朗讀、句子重組、單字學習、配對、單字對戰（打贏）、會考單字本，最後逐一比對個人紀錄一個位元組都沒變。
// 全部用假試算表和各自的瀏覽器 context，不碰真的學生資料和試算表。
const { chromium } = require('playwright');
const fs = require('fs');
const B = process.env.BASE || 'http://localhost:8768/', OUT = process.env.OUT || '.';
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const toCsv = rows => rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
const S7 = toCsv([['課次', '編號', '分類', '英文句子', '中文翻譯', '小提醒'],
  ['L1', '1', 'Dialogue', 'I like apples.', '我喜歡蘋果。', ''], ['L1', '2', 'Reading', 'Tom is my friend.', '湯姆是我的朋友。', ''],
  ['L2', '1', 'Dialogue', 'We go to school.', '我們去上學。', ''], ['L2', '2', 'Reading', 'The teacher is nice.', '老師人很好。', ''],
  ['L3', '1', 'Dialogue', 'She can swim.', '她會游泳。', '']]);
// 七上單字：全部不是必背（今日複習時不會出拼字題，流程短）
const W7 = toCsv([['課次', '編號', '單字', '詞性', '中文', '必背', '備註'],
  ['L1', '1', 'apple', 'n.', '蘋果', '', ''], ['', '2', 'friend', 'n.', '朋友', '', ''], ['', '3', 'like', 'v.', '喜歡', '', ''],
  ['L2', '1', 'school', 'n.', '學校', '', ''], ['', '2', 'teacher', 'n.', '老師', '', ''], ['', '3', 'nice', 'adj.', '好的', '', ''],
  ['L3', '1', 'swim', 'v.', '游泳', '', ''], ['', '2', 'water', 'n.', '水', '', ''], ['', '3', 'happy', 'adj.', '快樂的', '', '']]);
const S8 = toCsv([['課次', '編號', '分類', '英文句子', '中文翻譯', '小提醒'],
  ['L5', '1', 'Reading', 'The museum is near the park.', '博物館在公園附近。', ''], ['L6', '1', 'Reading', 'The box is under the desk.', '盒子在書桌下面。', '']]);
// 八上單字：有打怪用的「記憶提示」欄，只有 L5 有填（沒帶課次時打怪會選 L5）
const W8 = toCsv([['課次', '編號', '單字', '詞性', '中文', '必背', '備註', '記憶提示', '搭配詞', '搭配詞中文'],
  ['L5', '1', 'museum', 'n.', '博物館', '✓', '', '【聯想】去看展', '', ''], ['', '2', 'park', 'n.', '公園', '✓', '', '【聯想】散步', '', ''],
  ['', '3', 'near', 'prep.', '在附近', '✓', '', '', '', ''], ['', '4', 'bank', 'n.', '銀行', '✓', '', '', '', ''],
  ['L6', '1', 'box', 'n.', '盒子', '✓', '', '', '', ''], ['', '2', 'under', 'prep.', '在下面', '✓', '', '', '', ''],
  ['', '3', 'desk', 'n.', '書桌', '✓', '', '', '', ''], ['', '4', 'behind', 'prep.', '在後面', '✓', '', '', '', '']]);
const EX = toCsv([['課次', '編號', '單字', '詞性', '中文', '必背', '備註', '例句', '例句翻譯'],
  ['家庭', '1', 'father', 'n.', '爸爸', '✓', '', '', ''], ['', '2', 'mother', 'n.', '媽媽', '✓', '', '', ''], ['', '3', 'brother', 'n.', '哥哥', '✓', '', '', ''],
  ['', '4', 'sister', 'n.', '姊姊', '✓', '', '', ''], ['', '5', 'uncle', 'n.', '叔叔', '✓', '', '', ''], ['', '6', 'aunt', 'n.', '阿姨', '✓', '', '', '']]);
const tabs = [['七上', '1', S7], ['七上單字', '2', W7], ['八上', '3', S8], ['八上單字', '4', W8], ['會考單字', '5', EX]];
const html = `<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>${tabs.map(t => `items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>`;
async function sheetRoute(route) {
  const u = decodeURIComponent(route.request().url()); const h = { 'access-control-allow-origin': '*' };
  if (u.includes('/htmlview')) return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: html });
  const gid = (u.match(/gid=(\d+)/) || [])[1], nm = (u.match(/sheet=([^&]+)/) || [])[1];
  const t = tabs.find(x => x[1] === gid || x[0] === nm) || tabs[0];
  return route.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: t[2] });
}
let ok = 0, bad = 0; function check(c, m) { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } }
function mocks(opt) {
  window.__say = []; window.__spoken = [];
  const ss = window.speechSynthesis;
  if (ss) { ss.speak = u => { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 20); }; ss.cancel = () => {}; }
  if (opt && opt.noSR) { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; return; }
  class FakeSR {
    start() { const t = window.__say.shift(); setTimeout(() => {
      if (t) this.onresult && this.onresult({ results: [Object.assign([{ transcript: t }], { isFinal: true })] });
      else this.onerror && this.onerror({ error: 'no-speech' });
      setTimeout(() => this.onend && this.onend(), 20);
    }, 40); }
    stop() {} abort() {}
  }
  window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
}
let browser;
async function open(url, o = {}) {
  const ctx = await browser.newContext({ viewport: o.viewport || { width: 412, height: 800 }, hasTouch: !o.desktop, isMobile: !o.desktop });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://docs.google.com/**', sheetRoute);
  if (o.routeIndex) await ctx.route(/\/index\.html(\?|$)/, o.routeIndex);
  await ctx.addInitScript(mocks, { noSR: !!o.noSR });
  if (o.init) await ctx.addInitScript(o.init, o.initArg);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(B + url);
  return { ctx, page, errs };
}
const qp = href => { const u = new URL(href, B); return { tab: u.searchParams.get('tab'), lesson: u.searchParams.get('lesson'), sheet: u.searchParams.get('sheet'), path: u.pathname.split('/').pop() }; };
const P = 'enReadingPractice.';
const PERSONAL = ['v1', 'v2', 'stars.v1', 'battle.v1', 'battle.hidden.v1', 'wordStars.v1', 'vocab.v1', 'exam.v1', 'exam.device.v1', 'quiz.v1'].map(k => P + k);
const SEED = {
  [P + 'v1']: JSON.stringify({ best: { L1_1: 70 } }),
  [P + 'v2']: JSON.stringify({ best: { [SID + '|七上|L1_1']: 90, [SID + '|七上|L1_2']: 85 } }),
  [P + 'stars.v1']: JSON.stringify({ chunk: { [SID + '|七上|L1_1']: 1 }, puzzle: { [SID + '|七上|L1_2']: 1 } }),
  [P + 'battle.v1']: JSON.stringify({ best: { [SID + '|七上|L1|輕鬆']: { ms: 5000, combo: 3, correct: 3, total: 3, date: '2026-01-01' } } }),
  [P + 'battle.hidden.v1']: JSON.stringify({ books: { [SID + '|七上']: { unlocked: { L1: '2026-01-01' }, badges: { L1: '2026-01-02' } } }, heroes: {} }),
  [P + 'wordStars.v1']: JSON.stringify({ [SID + '|七上']: { 'apple|蘋果': { s: 3, t: 1 }, 'friend|朋友': { s: 2, t: 1 } } }),
  [P + 'vocab.v1']: JSON.stringify({ match: { best: { [SID + '|七上|L1|3組']: { ms: 12000, date: '2026-01-01' } } } }),
  [P + 'exam.v1']: JSON.stringify({ v: 1, cur: 's1', students: { s1: { name: '小明測試', created: '2026-01-01', last: '2026-01-01', set: { daily: 5, adv: false, spell: false, grade: 9, method: 'quiz' }, w: { 'father|n.': { b: 2, st: '', due: '2026-01-03', seen: '2026-01-01' } }, days: {}, stats: {}, weeks: {} } } }),
  [P + 'exam.device.v1']: JSON.stringify({ a2hs: 1 }),
  [P + 'quiz.v1']: JSON.stringify({ [SID + '|七上|801']: { plan: { items: [] }, date: '2026-01-01' } })
};
function seedAll(a) {
  if (sessionStorage.getItem('seeded')) return;
  sessionStorage.setItem('seeded', '1');
  for (const k in a.seed) localStorage.setItem(k, a.seed[k]);
  if (a.device) localStorage.setItem('enReadingPractice.classMode.v1', '1');
}
const snap = page => page.evaluate(keys => keys.map(k => localStorage.getItem(k)), PERSONAL);
async function samePersonal(page, where) {
  const now = await snap(page), changed = PERSONAL.filter((k, i) => now[i] !== SEED[k]);
  check(!changed.length, where + '：個人紀錄（10 個 key）完全沒變' + (changed.length ? '，變了：' + changed.join('、') : ''));
}

(async () => {
  browser = await chromium.launch();
  for (const how of ['device', 'url']) {
    const q = how === 'url' ? '&class=1' : '';
    console.log('\n## 課堂模式（' + (how === 'device' ? '這台裝置記住的開關' : '網址 ?class=1') + '）');
    const { ctx, page, errs } = await open('index.html?sheet=' + SID + '&tab=七上&lesson=L1' + q, { init: seedAll, initArg: { seed: SEED, device: how === 'device' } });
    await page.waitForSelector('.card');
    check(await page.isVisible('#classBadge'), '朗讀頁是課堂模式');

    // 朗讀＋句子重組
    await page.click('.mode[data-mode="read"]');
    check((await page.textContent('#progressText')).trim() === '已通過 0 / 2', '朗讀頁不讀個人進度（不顯示 90、85 分）');
    await page.evaluate(() => window.__say.push('I like apples'));
    await page.click('.card >> nth=0 >> .btn-speak'); await page.waitForSelector('.card >> nth=0 >> .score');
    check((await page.textContent('.card >> nth=0 >> .pct')).trim() === '100%', '朗讀照樣有分數');
    await page.click('.mode[data-mode="chunk"]');
    await page.click('.mode[data-mode="puzzle"]');
    for (const w of ['I', 'like', 'apples.']) await page.click(`.card >> nth=0 >> .pool .piece:text-is("${w}")`);
    await page.waitForSelector('.card >> nth=0 >> .zh-reveal');
    await samePersonal(page, '朗讀、分段跟讀、句子重組之後');

    // 單字練習：學習（選擇題）＋配對
    await page.goto(B + 'vocab.html?sheet=' + SID + '&tab=七上&lesson=L1' + q);
    await page.waitForSelector('#setup:not([hidden])');
    check((await page.$$('#lessonPick .chip-stars')).length === 0 && !(await page.isVisible('#reviewBtn')), '單字練習不顯示個人星星、今日複習');
    await page.click('.mode-card[data-mode="learn"]');
    await page.waitForFunction(() => VocabPractice._run() && VocabPractice._run().phase === 'intro');
    for (let i = 0; i < 3; i++) await page.click('#nextBtn');
    await page.waitForFunction(() => ['say', 'quiz'].includes(VocabPractice._run().phase));
    while ((await page.evaluate(() => VocabPractice._run().phase)) === 'say') await page.click('#skipBtn');
    for (let i = 0; i < 4; i++) {
      const ok = await page.waitForFunction(() => { const r = VocabPractice._run(); return r.phase !== 'quiz' || (!r.locked && document.querySelector('#qOpts .opt:not([disabled])')); }, null, { timeout: 8000 }).catch(() => null);
      const r = await page.evaluate(() => { const r = VocabPractice._run(); return { ph: r.phase, a: r.q && r.q.answer }; });
      if (!ok || r.ph !== 'quiz') break;
      const opts = await page.$$('#qOpts .opt');
      for (const b of opts) if ((await b.textContent()).trim() === r.a) { await b.click(); break; }
    }
    check(!(await page.$('.card-stars .star, .card-stars svg')), '學習卡上沒有個人星星');
    await page.waitForTimeout(600);
    await page.click('#quitBtn');
    await page.click('.mode-card[data-mode="match"]');
    await page.waitForSelector('#mGrid');
    const cards = await page.evaluate(() => VocabPractice._run().cards), pairs = await page.evaluate(() => VocabPractice._run().pairs.length);
    for (let i = 0; i < pairs; i++) { await page.click(`#mGrid .mcard[data-k="${cards.findIndex(c => c.kind === 'en' && c.i === i)}"]`); await page.click(`#mGrid .mcard[data-k="${cards.findIndex(c => c.kind === 'zh' && c.i === i)}"]`); }
    await page.waitForSelector('.result-card');
    const mt = await page.textContent('.result-card');
    check(mt.includes('本班紀錄') && !mt.includes('12'), '配對顯示本班紀錄，不讀個人的 12 秒');
    await samePersonal(page, '單字學習、配對之後');

    // 單字對戰：輕鬆、打贏
    await page.goto(B + 'battle.html?sheet=' + SID + '&tab=七上&lesson=L1' + q);
    await page.waitForSelector('#setup:not([hidden])');
    await page.click('.diff-btn[data-diff="easy"]');
    const bi = await page.textContent('#bestInfo');
    check(!bi.includes('5 秒') && !bi.includes('你的'), '對戰不顯示個人最快紀錄：' + bi.trim());
    check(!(await page.isVisible('#hiddenEntry')) && !(await page.isVisible('#badgeCard')), '對戰看不到個人解鎖的隱藏魔王、徽章');
    await page.click('#startBtn');
    for (let g = 0; g < 40 && !(await page.isVisible('#result')); g++) {
      await page.waitForFunction(() => document.querySelector('#result:not([hidden])') || (document.querySelector('#options .opt:not([disabled])') && BattleQuiz._q()), null, { timeout: 8000 }).catch(() => null);
      if (await page.isVisible('#result')) break;
      const qq = await page.evaluate(() => { const q = BattleQuiz._q(); return q && { a: q.answer, opts: q.options }; });
      if (!qq) continue;
      if (!qq.opts) { await page.keyboard.type(String(qq.a)); await page.keyboard.press('Enter').catch(() => {}); }
      else await page.click(`#options .opt[data-i="${qq.opts.findIndex(o => o.toLowerCase() === String(qq.a).toLowerCase())}"]`).catch(() => {});
      await page.waitForTimeout(1250);
    }
    await page.waitForSelector('#result:not([hidden])', { timeout: 10000 });
    const rt = (await page.textContent('#result')).replace(/\s+/g, ' ');
    check(rt.includes('勝利') && rt.includes('本班紀錄'), '打贏：顯示本班紀錄');
    const cls = await page.evaluate(() => JSON.parse(localStorage.getItem('enReadingPractice.class.v1') || '{}'));
    check(cls.battle && cls.battle.best[SID + '|七上|L1|輕鬆'], '本班紀錄寫在 class.v1');
    await samePersonal(page, '單字對戰打贏之後');

    // 會考單字本
    await page.goto(B + 'exam.html?sheet=' + SID + q);
    await page.waitForSelector('#home:not([hidden])');
    const ht = await page.textContent('body');
    check(!ht.includes('小明測試') && (await page.textContent('#where')).includes('課堂模式'), '會考單字本不讀個人學生（不顯示「小明測試」）');
    if (await page.isVisible('#goBtn')) {
      await page.click('#goBtn');
      check(await page.evaluate(() => !!(window.ExamApp && ExamApp._run())), '會考單字本開始練習（有在作答）');
      for (let i = 0; i < 8; i++) {
        await page.waitForTimeout(250);
        if (await page.isVisible('#nextBtn')) await page.click('#nextBtn').catch(() => {});
        else if (await page.$('#qOpts .opt:not([disabled])')) await page.click('#qOpts .opt:not([disabled]) >> nth=0').catch(() => {});
      }
    }
    await samePersonal(page, '會考單字本練習之後');

    // 重新整理、回朗讀頁再確認一次
    await page.goto(B + 'index.html?sheet=' + SID + '&tab=七上&lesson=L1' + q); await page.waitForSelector('.card');
    await samePersonal(page, '全部做完、回到朗讀頁');
    check(errs.length === 0, '沒有程式錯誤 ' + errs.join(' / '));
    await ctx.close();
  }

  console.log('\n## 對照：個人模式會寫入（確認上面的檢查真的有效）');
  { const { ctx, page } = await open('index.html?sheet=' + SID + '&tab=七上&lesson=L1', { init: seedAll, initArg: { seed: SEED, device: false } });
    await page.waitForSelector('.card');
    await page.click('.mode[data-mode="read"]');
    const pt = (await page.textContent('#progressText')).trim();
    check(pt !== '已通過 0 / 2', '個人模式讀得到個人進度（' + pt + '）');
    await page.evaluate(() => window.__say.push('I like apples'));
    await page.click('.card >> nth=0 >> .btn-speak'); await page.waitForSelector('.card >> nth=0 >> .score');
    await page.waitForTimeout(300);
    const v2 = JSON.parse(await page.evaluate(() => localStorage.getItem('enReadingPractice.v2')));
    check(v2.best[SID + '|七上|L1_1'] === 100, '個人模式：朗讀 100 分寫入 v2（同樣的流程，課堂模式才是沒寫）');
    await ctx.close(); }

  await browser.close();
  console.log(`\n通過 ${ok}，失敗 ${bad}`);
  process.exit(bad ? 1 : 0);
})();
