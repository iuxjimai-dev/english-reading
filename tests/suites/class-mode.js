// 課堂模式開關
const { chromium, devices } = require('playwright');
const fs = require('fs');
const B = process.env.BASE || 'http://localhost:8768/', SP = process.env.OUT;
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const toCsv = rows => rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
const S7 = toCsv([['課次', '編號', '分類', '英文句子', '中文翻譯', '小提醒'], ['L1', '1', 'Dialogue', 'I eat an apple every day.', '我每天吃一顆蘋果。', '']]);
const W7 = toCsv([['課次', '編號', '單字', '詞性', '中文', '必背', '備註'], ['L1', '1', 'apple', 'n.', '蘋果', '✓', ''], ['', '2', 'banana', 'n.', '香蕉', '✓', ''], ['', '3', 'water', 'n.', '水', '', ''], ['', '4', 'happy', 'adj.', '快樂的', '✓', '']]);
const tabs = [['七上', '1', S7], ['七上單字', '2', W7]];
const html = `<html><head><title>測試</title></head><body><script>${tabs.map(t => `items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>`;
let ok = 0, bad = 0; function check(c, m) { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } }
const KEYS = ['enReadingPractice.battle.v1', 'enReadingPractice.class.v1', 'enReadingPractice.wordStars.v1', 'enReadingPractice.vocab.v1', 'enReadingPractice.v2'];
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{FE0F}]/u;
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['Pixel 7'] });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://docs.google.com/**', route => {
    const u = decodeURIComponent(route.request().url()), h = { 'access-control-allow-origin': '*' };
    if (u.includes('/htmlview')) return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: html });
    const gid = (u.match(/gid=(\d+)/) || [])[1]; const t = tabs.find(x => x[1] === gid) || tabs[0];
    return route.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: t[2] });
  });
  await ctx.addInitScript(() => { const ss = window.speechSynthesis; ss.speak = u => setTimeout(() => u.onend && u.onend(), 20); ss.cancel = () => {}; });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  let nativeDialogs = 0; page.on('dialog', d => { nativeDialogs++; d.dismiss(); });
  await page.goto(B + 'index.html?sheet=' + SID);
  // 先放好個人紀錄和本班紀錄
  const seed = {
    'enReadingPractice.battle.v1': JSON.stringify({ best: { [SID + '|七上|L1']: { ms: 5000, combo: 3, correct: 3, total: 3, date: '2026-01-01' } } }),
    'enReadingPractice.class.v1': JSON.stringify({ battle: { best: { [SID + '|七上|L1']: { ms: 4000, combo: 5, correct: 5, total: 5, date: '2026-01-02' } } }, match: { best: { [SID + '|七上|全部|4組']: { ms: 9000, date: '2026-01-02' } } } }),
    'enReadingPractice.wordStars.v1': JSON.stringify({ [SID + '|七上']: { 'apple|蘋果': { s: 3, t: 1 } } }),
    'enReadingPractice.vocab.v1': JSON.stringify({ match: { best: { [SID + '|七上|全部|4組']: { ms: 12000, date: '2026-01-01' } } } }),
    'enReadingPractice.v2': JSON.stringify({ best: { [SID + '|七上|L1_1']: 90 } })
  };
  await page.evaluate(s => { for (const k in s) localStorage.setItem(k, s[k]); }, seed);
  const snap = () => page.evaluate(keys => keys.map(k => localStorage.getItem(k)), KEYS);
  const before = await snap();
  await page.reload(); await page.waitForSelector('#books .book');

  console.log('\n## 朗讀頁：頁尾的開關');
  check(await page.isVisible('#classToggle') && (await page.textContent('#classToggle')).includes('課堂模式：關'), '頁尾有「課堂模式：關」按鈕');
  check(!(await page.isVisible('#classBadge')), '個人模式沒有小標籤');
  await page.click('#classToggle');
  await page.waitForSelector('#cmDialog');
  const msg = (await page.textContent('#cmMsg')).trim();
  check(msg === '這台裝置要切換成課堂模式嗎？課堂模式適合教室大螢幕：不記錄個人熟練度，紀錄是本班共用的。', '頁面內的確認框：' + msg);
  check(nativeDialogs === 0, '沒有用瀏覽器的 alert／confirm');
  await page.click('#cmCancel');
  check(!(await page.$('#cmDialog')) && !(await page.evaluate(() => localStorage.getItem('enReadingPractice.classMode.v1'))), '按「取消」：不切換');
  await page.click('#classToggle'); await page.waitForSelector('#cmDialog'); await page.keyboard.press('Escape');
  check(!(await page.$('#cmDialog')), '按 Esc 也會關掉確認框');
  await page.click('#classToggle'); await page.waitForSelector('#cmDialog');
  await Promise.all([page.waitForNavigation(), page.click('#cmOk')]);
  await page.waitForSelector('#books .book');
  check(await page.isVisible('#classBadge') && (await page.textContent('#classToggle')).includes('課堂模式：開'), '確定後：變成課堂模式（小標籤、按鈕顯示「開」）');
  check(await page.evaluate(() => localStorage.getItem('enReadingPractice.classMode.v1')) === '1', '這台裝置記住課堂模式');
  check(!page.url().includes('class='), '網址不用加 class=1：' + page.url().replace(B, ''));
  check(JSON.stringify(await snap()) === JSON.stringify(before), '切換後個人紀錄、本班紀錄、星星都還在');

  console.log('\n## 直接打開網址也是課堂模式');
  await page.goto(B + 'battle.html?sheet=' + SID + '&tab=七上&lesson=L1'); await page.waitForSelector('#setup:not([hidden])');
  check(await page.isVisible('#classBadge') && (await page.textContent('#bestInfo')).includes('本班紀錄'), '單字對戰：課堂模式，顯示本班紀錄：' + (await page.textContent('#bestInfo')).trim());
  check(await page.isVisible('#classToggle') && (await page.textContent('#classToggle')).includes('開'), '單字對戰選課畫面有開關');
  check(!(await page.getAttribute('#vocabLink', 'href')).includes('class='), '用開關開的課堂模式，連結不用帶 class=1');
  // 對戰中標籤不能點
  await page.click('#startBtn'); await page.waitForTimeout(300);
  check(await page.$eval('#classBadge', e => getComputedStyle(e).pointerEvents) === 'none', '對戰中的小標籤不能點（避免誤觸）');
  await page.goto(B + 'vocab.html?sheet=' + SID + '&tab=七上'); await page.waitForSelector('#setup:not([hidden])');
  check(await page.isVisible('#classBadge') && await page.isVisible('#classNote') && (await page.$$('.chip-stars')).length === 0, '單字練習：課堂模式（不顯示星星）');
  check(await page.isVisible('#classToggle'), '單字練習選課畫面有開關');

  console.log('\n## 點小標籤關閉課堂模式');
  await page.click('#classBadge'); await page.waitForSelector('#cmDialog');
  const offTxt = (await page.textContent('#cmDialog')).replace(/\s+/g, ' ');
  check(offTxt.includes('關閉課堂模式') && offTxt.includes('個人模式'), '確認框：' + offTxt.trim());
  const em = await page.evaluate(src => new RegExp(src, 'u').test(document.querySelector('#cmDialog').textContent), EMOJI.source);
  check(!em, '確認框沒有表情符號');
  await page.screenshot({ path: SP + '/cm-dialog.png' });
  await Promise.all([page.waitForNavigation(), page.click('#cmOk')]);
  await page.waitForSelector('#setup:not([hidden])');
  check(!(await page.isVisible('#classBadge')) && (await page.$$('.chip-stars')).length > 0 && !(await page.evaluate(() => localStorage.getItem('enReadingPractice.classMode.v1'))), '關閉後恢復個人模式（顯示星星、裝置設定清掉）');
  check(JSON.stringify(await snap()) === JSON.stringify(before), '關閉後紀錄都還在');
  await page.goto(B + 'battle.html?sheet=' + SID + '&tab=七上&lesson=L1'); await page.waitForSelector('#setup:not([hidden])');
  check((await page.textContent('#bestInfo')).includes('你的最快紀錄') && (await page.textContent('#bestInfo')).includes('5 秒'), '個人紀錄還是原來的 5 秒：' + (await page.textContent('#bestInfo')).trim());

  console.log('\n## 網址 ?class=1、?class=0');
  await page.goto(B + 'vocab.html?sheet=' + SID + '&class=1'); await page.waitForSelector('#setup:not([hidden])');
  check(await page.isVisible('#classBadge') && !(await page.evaluate(() => localStorage.getItem('enReadingPractice.classMode.v1'))), '?class=1：課堂模式，但不會改這台裝置的設定');
  check((await page.getAttribute('#battleLink', 'href')).includes('class=1'), '?class=1 開的：連結照樣帶 class=1');
  await page.click('#classBadge'); await page.waitForSelector('#cmDialog');
  await Promise.all([page.waitForNavigation(), page.click('#cmOk')]);
  await page.waitForSelector('#setup:not([hidden])');
  check(!page.url().includes('class=') && !(await page.isVisible('#classBadge')), '?class=1 開的也能點標籤關閉（網址的 class=1 拿掉）');
  await page.evaluate(() => localStorage.setItem('enReadingPractice.classMode.v1', '1'));
  await page.goto(B + 'index.html?sheet=' + SID + '&class=0'); await page.waitForSelector('#books .book');
  check(!(await page.isVisible('#classBadge')) && !(await page.evaluate(() => localStorage.getItem('enReadingPractice.classMode.v1'))), '?class=0：強制關閉，並清掉這台裝置記住的課堂模式');
  await page.goto(B + 'battle.html?sheet=' + SID); await page.waitForSelector('#setup:not([hidden])');
  check(!(await page.isVisible('#classBadge')), '之後不帶參數打開也是個人模式');
  check(JSON.stringify(await snap()) === JSON.stringify(before), '整個過程紀錄都沒被清掉');
  check(nativeDialogs === 0 && errs.length === 0, '沒有 alert、沒有程式錯誤' + (errs.length ? '：' + errs.join(' / ') : ''));

  // 截圖：各頁的開關
  await page.screenshot({ path: SP + '/cm-battle-setup.png', fullPage: true });
  await browser.close();
  console.log(`\n通過 ${ok}，失敗 ${bad}`);
  process.exit(bad ? 1 : 0);
})();
