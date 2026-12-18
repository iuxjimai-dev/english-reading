// 階段 1：回朗讀頁的網址、會考返回、打怪範圍、課堂模式不寫朗讀紀錄、找不到範圍的提示、
// 會考存檔失敗提示、首頁入口少了也不壞、作業連結收起入口、今日複習後的魔王範圍文字。
// 全部用假試算表（page.route）和每個測試各自的瀏覽器 context（localStorage 互不影響），不碰真的學生資料和試算表。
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
const fmt = p => JSON.stringify(p);

(async () => {
  browser = await chromium.launch();

  for (const pg of ['vocab', 'battle']) {
    console.log('\n## ' + pg + '：回朗讀頁帶回冊別和課次');
    const notice = pg === 'vocab' ? '#vocabNotice' : '#battleNotice';
    { const { ctx, page, errs } = await open(pg + '.html?sheet=' + SID + '&tab=七上&lesson=L2');
      await page.waitForSelector('#setup:not([hidden])');
      let p = qp(await page.getAttribute('#backLink', 'href'));
      check(p.path === 'index.html' && p.tab === '七上' && p.lesson === 'L2' && p.sheet === SID, '單課 L2 → 回到七上 L2：' + fmt(p));
      check(await page.isHidden(notice), '範圍都找得到：不顯示提示');
      await page.click('.chip-l[data-lesson="L3"]');   // 加選 L3：仍回到出發的 L2
      p = qp(await page.getAttribute('#backLink', 'href'));
      check(p.lesson === 'L2', '加選其他課（出發課還在裡面）：仍回出發的 L2：' + fmt(p));
      await page.click('.chip-l[data-lesson="L2"]');   // 取消 L2：只剩 L3（標題是 L3）→ 回 L3
      p = qp(await page.getAttribute('#backLink', 'href'));
      check(p.lesson === 'L3' && (await page.textContent('#where')).includes('L3'), '改成只選 L3：回 L3（和標題一致）：' + fmt(p));
      if (pg === 'vocab') check(qp(await page.getAttribute('#battleLink', 'href')).lesson === 'L3', '只選 L3 時，去單字對戰也帶 L3（對戰返回同樣回 L3）');
      await page.click('.chip-l[data-lesson="L1"]');   // L1＋L3，出發課不在裡面 → 回第一課 L1
      p = qp(await page.getAttribute('#backLink', 'href'));
      check(p.lesson === 'L1', '選 L1＋L3（沒有出發課）：回第一課 L1：' + fmt(p));
      await page.click('.chip-l[data-lesson="__all__"]');
      p = qp(await page.getAttribute('#backLink', 'href'));
      check(p.tab === '七上' && p.lesson === 'L2', '改選全部：仍回出發的 L2：' + fmt(p));
      await page.click('.book[data-book="會考"]');
      p = qp(await page.getAttribute('#backLink', 'href'));
      check(p.tab === '七上' && p.lesson === 'L2', '切到會考單字本：回出發的七上 L2（不會帶 tab=會考）：' + fmt(p));
      await page.click('.book[data-book="八上"]');
      p = qp(await page.getAttribute('#backLink', 'href'));
      check(p.tab === '八上' && !p.lesson, '切到別冊（選全部）：回八上、不帶課次：' + fmt(p));
      check(errs.length === 0, '沒有程式錯誤 ' + errs.join(' / '));
      await ctx.close(); }
    { const { ctx, page } = await open(pg + '.html?sheet=' + SID + '&tab=七上&lesson=L3,L2');
      await page.waitForSelector('#setup:not([hidden])');
      const p = qp(await page.getAttribute('#backLink', 'href'));
      check(p.tab === '七上' && p.lesson === 'L3', '多課 L3,L2：回網址的第一課 L3：' + fmt(p));
      await ctx.close(); }
    { const { ctx, page } = await open(pg + '.html?sheet=' + SID + '&tab=七上');
      await page.waitForSelector('#setup:not([hidden])');
      let p = qp(await page.getAttribute('#backLink', 'href'));
      check(p.tab === '七上' && !p.lesson, '沒帶課次、選全部：回七上、不帶課次：' + fmt(p));
      if ((await page.getAttribute('.chip-l[data-lesson="__all__"]', 'aria-pressed')) !== 'true') await page.click('.chip-l[data-lesson="__all__"]');
      await page.click('.chip-l[data-lesson="L3"]'); await page.click('.chip-l[data-lesson="L2"]');
      p = qp(await page.getAttribute('#backLink', 'href'));
      check(p.lesson === 'L2', '沒有出發課、選 L3＋L2：回第一個有效課 L2：' + fmt(p));
      await ctx.close(); }
    { const { ctx, page, errs } = await open(pg + '.html?sheet=' + SID + '&tab=會考');
      await page.waitForSelector('#setup:not([hidden])');
      const p = qp(await page.getAttribute('#backLink', 'href'));
      check(p.path === 'index.html' && !p.tab && !p.lesson && p.sheet === SID, '直接開會考單字本：回首頁不帶 tab（不會出現「找不到會考」）：' + fmt(p));
      const r = await open('index.html' + new URL(await page.getAttribute('#backLink', 'href'), B).search);
      await r.page.waitForSelector('.card');
      const txt = await r.page.textContent('body');
      check(!txt.includes('找不到「會考」') && !/找不到.{0,3}會考/.test(txt), '回到首頁：沒有「找不到會考」的錯誤');
      check(errs.length === 0 && r.errs.length === 0, '沒有程式錯誤');
      await r.ctx.close(); await ctx.close(); }

    console.log('\n## ' + pg + '：網址的範圍找不到');
    { const { ctx, page } = await open(pg + '.html?sheet=' + SID + '&tab=七上&lesson=L9');
      await page.waitForSelector('#setup:not([hidden])');
      const t = await page.textContent(notice);
      check(await page.isVisible(notice) && t.includes('找不到「第 9 課」') && t.includes('全部'), '課次不存在：明確提示，說明目前選全部：' + t.trim());
      check(await page.isVisible('#setup') && !(await page.isVisible('#battle, #practice').catch(() => false)), '停在選課畫面，不會自動開始');
      await ctx.close(); }
    { const { ctx, page } = await open(pg + '.html?sheet=' + SID + '&tab=七上&lesson=L2,L9');
      await page.waitForSelector('#setup:not([hidden])');
      const t = await page.textContent(notice);
      check(t.includes('第 9 課') && t.includes('已經先選好找得到的課次') && (await page.getAttribute('.chip-l[data-lesson="L2"]', 'aria-pressed')) === 'true', '一課找得到、一課找不到：提示並選好 L2：' + t.trim());
      await ctx.close(); }
    { const { ctx, page } = await open(pg + '.html?sheet=' + SID + '&tab=九下&lesson=L1');
      await page.waitForSelector('#setup:not([hidden])');
      const t = await page.textContent(notice);
      check(t.includes('找不到「九下」'), '冊別不存在：明確提示：' + t.trim());
      await page.screenshot({ path: OUT + '/stage1-' + pg + '-notice.png' });
      await ctx.close(); }
  }

  console.log('\n## 首頁：打怪入口帶冊別和課次');
  { const { ctx, page, errs } = await open('index.html?sheet=' + SID + '&tab=八上&lesson=L6');
    await page.waitForSelector('.card');
    const href = await page.getAttribute('#monsterLink', 'href');
    const p = qp(href);
    check(href.startsWith('monster/') && p.tab === '八上' && p.lesson === 'L6' && p.sheet === SID, '#monsterLink 帶 sheet、tab、lesson：' + href);
    const bl = qp(await page.getAttribute('#battleLink', 'href')), vl = qp(await page.getAttribute('#vocabLink', 'href'));
    check(bl.lesson === 'L6' && vl.lesson === 'L6', '對戰、單字練習入口照舊帶 L6');
    await page.goto(new URL(href, page.url()).href);
    await page.waitForSelector('#pickBody .chip.on[data-lesson]', { timeout: 20000 });
    const on = await page.$$eval('#pickBody .chip.on[data-lesson]', e => e.map(x => x.getAttribute('data-lesson')));
    check(on.join() === 'L6', '打怪開起來選的是 L6（不是預設有提示的 L5）：' + on.join());
    check(errs.length === 0, '沒有程式錯誤 ' + errs.join(' / '));
    await ctx.close(); }
  { const { ctx, page, errs } = await open('monster/?sheet=' + SID);
    await page.waitForSelector('#pickBody .chip.on[data-lesson]', { timeout: 20000 });
    const on = await page.$$eval('#pickBody .chip.on[data-lesson]', e => e.map(x => x.getAttribute('data-lesson')));
    check(on.join() === 'L5', '打怪不帶課次：照原本規則選有記憶提示的 L5：' + on.join());
    check(errs.length === 0, '打怪沒有程式錯誤 ' + errs.join(' / '));
    await ctx.close(); }

  console.log('\n## 課堂模式：朗讀、句子重組不讀寫個人紀錄');
  const SEED_V2 = JSON.stringify({ best: { [SID + '|七上|L1_2']: 80 } });
  const SEED_ST = JSON.stringify({ chunk: {}, puzzle: { [SID + '|七上|L1_2']: 1 } });
  const seed = (a) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('enReadingPractice.v2', a.v2); localStorage.setItem('enReadingPractice.stars.v1', a.st); } };
  async function readAndPuzzle(page) {
    await page.click('.mode[data-mode="read"]');
    await page.evaluate(() => window.__say.push('I like apples'));
    await page.click('.card >> nth=0 >> .btn-speak'); await page.waitForSelector('.card >> nth=0 >> .score');
    const pct = (await page.textContent('.card >> nth=0 >> .pct')).trim();
    await page.click('.mode[data-mode="puzzle"]');
    for (const w of ['I', 'like', 'apples.']) await page.click(`.card >> nth=0 >> .pool .piece:text-is("${w}")`);
    await page.waitForSelector('.card >> nth=0 >> .zh-reveal');
    return pct;
  }
  { const { ctx, page, errs } = await open('index.html?sheet=' + SID + '&tab=七上&lesson=L1&class=1', { init: seed, initArg: { v2: SEED_V2, st: SEED_ST } });
    await page.waitForSelector('.card');
    await page.click('.mode[data-mode="read"]');
    const prog = (await page.textContent('#progressText')).trim();
    check(prog === '已通過 0 / 2', '課堂模式不讀個人進度（不顯示這台裝置學生的 80 分）：' + prog);
    const pct = await readAndPuzzle(page);
    check(pct === '100%', '課堂模式照樣可以朗讀、看到分數：' + pct);
    const ls = await page.evaluate(() => [localStorage.getItem('enReadingPractice.v2'), localStorage.getItem('enReadingPractice.stars.v1')]);
    check(ls[0] === SEED_V2, '朗讀紀錄 v2 完全沒變：' + ls[0]);
    check(ls[1] === SEED_ST, '星星 stars.v1 完全沒變：' + ls[1]);
    await page.reload(); await page.waitForSelector('.card');
    const ls2 = await page.evaluate(() => [localStorage.getItem('enReadingPractice.v2'), localStorage.getItem('enReadingPractice.stars.v1')]);
    check(ls2[0] === SEED_V2 && ls2[1] === SEED_ST, '重新整理後仍然沒變');
    check(errs.length === 0, '沒有程式錯誤 ' + errs.join(' / '));
    await ctx.close(); }
  { const { ctx, page, errs } = await open('index.html?sheet=' + SID + '&tab=七上&lesson=L1', { init: seed, initArg: { v2: SEED_V2, st: SEED_ST } });
    await page.waitForSelector('.card');
    await page.click('.mode[data-mode="read"]');
    check((await page.textContent('#progressText')).trim() === '已通過 1 / 2', '個人模式：讀得到原本的進度 1 / 2');
    await readAndPuzzle(page);
    const ls = await page.evaluate(() => [JSON.parse(localStorage.getItem('enReadingPractice.v2')), JSON.parse(localStorage.getItem('enReadingPractice.stars.v1'))]);
    check(ls[0].best[SID + '|七上|L1_1'] === 100 && ls[0].best[SID + '|七上|L1_2'] === 80, '個人模式：朗讀照常存檔、原本的分數保留');
    check(ls[1].puzzle[SID + '|七上|L1_1'] === 1 && ls[1].puzzle[SID + '|七上|L1_2'] === 1, '個人模式：句子重組星星照常存檔');
    check(errs.length === 0, '沒有程式錯誤');
    await ctx.close(); }

  console.log('\n## 會考單字本：存不進去要提示');
  const failSave = () => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === 'enReadingPractice.exam.v1' && window.__failSave !== false) throw new Error('QuotaExceededError'); return orig.apply(this, arguments); };
  };
  { const { ctx, page, errs } = await open('exam.html?sheet=' + SID, { init: failSave });
    await page.waitForSelector('#who:not([hidden])');
    await page.fill('#newName', '測試'); await page.click('#addBtn');
    await page.waitForSelector('#saveWarn:not([hidden])', { timeout: 5000 }).catch(() => {});
    const t = await page.textContent('#saveWarn').catch(() => '');
    check(await page.isVisible('#saveWarn') && t.includes('沒辦法儲存'), '存檔失敗：畫面下方提示：' + t.trim());
    check(await page.isVisible('#home'), '提示後仍可繼續使用（首頁正常）');
    await page.screenshot({ path: OUT + '/stage1-exam-savewarn.png' });
    await page.evaluate(() => { window.__failSave = false; });
    if (await page.isVisible('#a2hsOk')) await page.click('#a2hsOk');
    await page.click('#whoBtn'); await page.fill('#newName', '第二位'); await page.click('#addBtn');
    await page.waitForSelector('#home:not([hidden])');
    check(await page.isHidden('#saveWarn'), '之後存成功：提示自動收起');
    await page.evaluate(() => { window.__failSave = true; });
    await page.click('#whoBtn'); await page.fill('#newName', '第三位'); await page.click('#addBtn');
    await page.waitForSelector('#saveWarn:not([hidden])', { timeout: 5000 }).catch(() => {});
    check(await page.isVisible('#saveWarn'), '又存不進去：提示再出現');
    const okBox = await page.$eval('#saveWarnOk', e => e.getBoundingClientRect().height);
    check(okBox >= 44, '「知道了」按鈕夠大（' + Math.round(okBox) + 'px）');
    await page.click('#saveWarnOk');
    check(await page.isHidden('#saveWarn'), '按「知道了」關掉');
    await page.click('#whoBtn'); await page.fill('#newName', '第四位'); await page.click('#addBtn');
    await page.waitForTimeout(300);
    check(await page.isHidden('#saveWarn'), '關掉之後再存失敗也不再擋住畫面（這次打開網頁內）');
    check(errs.length === 0, '沒有程式錯誤 ' + errs.join(' / '));
    await ctx.close(); }
  { const { ctx, page } = await open('exam.html?sheet=' + SID);
    await page.waitForSelector('#who:not([hidden])');
    await page.fill('#newName', '測試'); await page.click('#addBtn');
    await page.waitForSelector('#home:not([hidden])');
    check(!(await page.$('#saveWarn')) || await page.isHidden('#saveWarn'), '存檔正常：不顯示提示');
    await ctx.close(); }

  console.log('\n## 首頁入口少了幾個也不會壞');
  { const strip = async route => {
      const r = await route.fetch(); let body = await r.text();
      body = body.replace(/<a id="battleLink"[^]*?<\/a>/, '').replace(/<a id="teacherLink"[^]*?<\/a>/, '').replace(/<a id="quizLink"[^]*?<\/a>/, '');
      return route.fulfill({ response: r, body });
    };
    const { ctx, page, errs } = await open('index.html?sheet=' + SID + '&tab=七上&lesson=L2', { routeIndex: strip });
    await page.waitForSelector('.card');
    check(!(await page.$('#battleLink')) && !(await page.$('#teacherLink')) && !(await page.$('#quizLink')), '測試頁拿掉了 #battleLink、#teacherLink、#quizLink');
    check(errs.length === 0, '沒有程式錯誤 ' + errs.join(' / '));
    check((await page.$$('.card')).length === 2, '句子照常載入（第 2 課 2 句）');
    const vl = qp(await page.getAttribute('#vocabLink', 'href')), ml = qp(await page.getAttribute('#monsterLink', 'href'));
    check(vl.lesson === 'L2' && ml.lesson === 'L2', '其他入口照常更新：' + fmt(vl) + ' ' + fmt(ml));
    await page.click('.lesson-tab >> text=/L1|第 1 課/').catch(() => {});
    check(errs.length === 0, '切換課次也沒有錯誤');
    await ctx.close(); }

  console.log('\n## 作業連結（網址有課次）：收起首頁入口，第一張句子卡在第一個畫面');
  for (const vp of [{ width: 360, height: 640 }, { width: 412, height: 800 }]) {
    const { ctx, page, errs } = await open('index.html?sheet=' + SID + '&tab=七上&lesson=L2', { viewport: vp });
    await page.waitForSelector('.card');
    const box = await page.$eval('.card', e => { const r = e.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; });
    check(await page.isHidden('#hub') && await page.isVisible('#hubShow'), vp.width + '×' + vp.height + '：入口收起，出現「回首頁：顯示全部練習」');
    check(box.top >= 0 && box.top < vp.height - 80, vp.width + '×' + vp.height + '：第一張句子卡在第一個畫面（上緣 ' + box.top + '、下緣 ' + box.bottom + '）');
    await page.screenshot({ path: OUT + '/stage1-assign-' + vp.width + 'x' + vp.height + '.png' });
    await page.click('#hubShow');
    check(await page.isVisible('#hub') && await page.isHidden('#hubShow') && await page.evaluate(() => scrollY) === 0, '按「顯示全部練習」：入口回來、捲回最上面');
    check(errs.length === 0, '沒有程式錯誤');
    await ctx.close();
  }
  { const { ctx, page } = await open('index.html?sheet=' + SID + '&tab=七上', { viewport: { width: 360, height: 640 } });
    await page.waitForSelector('.card');
    check(await page.isVisible('#hub') && await page.isHidden('#hubShow'), '沒帶課次：入口照常顯示（首頁不變）');
    await ctx.close(); }
  { const { ctx, page } = await open('index.html?sheet=' + SID + '&tab=七上&lesson=L9', { viewport: { width: 360, height: 640 } });
    await page.waitForSelector('.card');
    check(await page.isVisible('#hub'), '課次找不到：入口照常顯示（不收起）');
    await ctx.close(); }
  { const { ctx, page, errs } = await open('index.html?sheet=' + SID + '&tab=七上&lesson=L2', { viewport: { width: 1366, height: 768 }, desktop: true });
    await page.waitForSelector('.card');
    const top = await page.$eval('.card', e => e.getBoundingClientRect().top);
    check(top < 768 && errs.length === 0, '電腦 1366×768：第一張句子卡在畫面內（' + Math.round(top) + '）');
    await page.screenshot({ path: OUT + '/stage1-assign-1366.png' });
    await ctx.close(); }

  console.log('\n## 今日複習完：魔王按鈕寫清楚範圍');
  { const { ctx, page, errs } = await open('vocab.html?sheet=' + SID + '&tab=七上&lesson=L2', { noSR: true,
      init: () => localStorage.setItem('enReadingPractice.vocab.settings.v1', JSON.stringify({ mustOnly: false, sound: false })) });
    await page.waitForSelector('#setup:not([hidden])');
    await page.click('#reviewBtn');
    for (let k = 0; k < 200; k++) {
      const r = await page.evaluate(() => { const r = VocabPractice._run(); return r && { phase: r.phase, ans: r.q && r.q.answer, locked: r.locked }; });
      if (!r || r.phase === 'result') { if (await page.$('#toBoss')) break; if (await page.$('#nextGroup')) await page.click('#nextGroup'); }
      else if (r.phase === 'intro' && await page.isVisible('#nextBtn')) await page.click('#nextBtn');
      else if (r.phase === 'quiz' && !r.locked) {
        const opts = await page.$$('#qOpts .opt:not([disabled])');
        for (const b of opts) if ((await b.textContent()).trim() === r.ans) { await b.click(); break; }
      } else if (await page.isVisible('#skipBtn').catch(() => false)) await page.click('#skipBtn');
      await page.waitForTimeout(150);
    }
    const boss = await page.$('#toBoss');
    const t = boss ? (await boss.textContent()).trim() : '';
    check(t.includes('用「第 2 課」的單字去打魔王'), '今日複習完：按鈕寫「用「第 2 課」的單字去打魔王」：' + t);
    check(await page.isVisible('.boss-scope'), '下面說明今日複習和對戰的範圍不同');
    const p = boss ? qp(await boss.getAttribute('href')) : {};
    check(p.path === 'battle.html' && p.lesson === 'L2', '按鈕連到對戰第 2 課（範圍和文字一致）：' + fmt(p));
    await page.screenshot({ path: OUT + '/stage1-review-boss.png' });
    check(errs.length === 0, '沒有程式錯誤 ' + errs.join(' / '));
    await ctx.close(); }

  await browser.close();
  console.log(`\n通過 ${ok}，失敗 ${bad}`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log(`\n通過 ${ok}，失敗 ${bad + 1}`); process.exit(1); });
