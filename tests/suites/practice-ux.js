// 練習體驗：學習模式接著學、單字卡滑動、配對換字、鍵盤拼字、朗讀成績的「再聽一次／下一句」、會考單字本滑動、先抓好下一頁
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8768/';
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
let ok = 0, bad = 0; const check = (c, m) => { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } };
const csv = rows => rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
const LIST = 'trip 旅行,cash 現金,corner 轉角,market 市場,mistake 錯誤,railway 鐵路,vendor 小販,bridge 橋,temple 寺廟,station 車站,ticket 票,window 窗戶,garden 花園,doctor 醫生,kitchen 廚房,summer 夏天,weather 天氣,holiday 假日'.split(',').map(s => s.split(' '));
const WH = ['課次', '編號', '單字', '詞性', '中文', '必背', '備註'];
const WORDS = csv([WH, ...LIST.map((w, i) => ['L6', String(i + 1), w[0], 'n.', w[1], 'V', ''])]);
const EXAM = csv([WH.concat('例句', '例句翻譯'), ...LIST.map((w, i) => ['生活', String(i + 1), w[0], 'n.', w[1], 'V', '', '', ''])]);
const SENT = csv([['課次', '編號', '分類', '英文句子', '中文翻譯', '小提醒'], ['L6', '1', 'Dialogue', 'We took a trip to the market.', '我們去了市場。', ''], ['L6', '2', 'Dialogue', 'She paid the vendor in cash.', '她付現金給小販。', ''], ['L6', '3', 'Dialogue', 'The station is near the bridge.', '車站在橋附近。', '']]);
const TABS = { 八上: ['1', SENT], 八上單字: ['2', WORDS], 會考單字: ['3', EXAM] };
(async () => {
  const b = await chromium.launch({ channel: 'chromium' });
  async function open(url, o) {
    o = o || {};
    const c = await b.newContext({ viewport: { width: o.w || 412, height: o.h || 800 }, hasTouch: !o.desktop, isMobile: !o.desktop, reducedMotion: o.calm ? 'reduce' : 'no-preference' });
    await c.route('https://fonts.googleapis.com/**', r => r.abort()); await c.route(/\.mp3$/, r => r.fulfill({ status: 404, body: '' }));
    await c.route('https://docs.google.com/**', r => { const h = { 'access-control-allow-origin': '*' }, u = r.request().url();
      if (u.includes('/htmlview')) return r.fulfill({ status: 200, contentType: 'text/html', headers: h, body: '<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>' + Object.keys(TABS).map(k => `items.push({name: "${k}", pageUrl: "x", gid: "${TABS[k][0]}"});`).join('') + '</script></body></html>' });
      const g = (u.match(/gid=(\d+)/) || [])[1], t = Object.values(TABS).find(x => x[0] === g) || TABS.八上; return r.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: t[1] }); });
    await c.addInitScript(() => { window.__spoken = []; const s = window.speechSynthesis; s.speak = u => { if (String(u.text).trim()) window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 15); }; s.cancel = () => {};
      window.__say = []; class SR { start() { setTimeout(() => { const t = window.__say.shift(); if (t) { const r = [{ transcript: t }]; r.isFinal = true; this.onresult({ results: [r] }); } this.onend(); }, 20); } stop() {} abort() {} } window.SpeechRecognition = window.webkitSpeechRecognition = SR; });
    if (o.init) await c.addInitScript(o.init);
    const p = await c.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); await p.goto(B + url); return { c, p, errs };
  }
  const swipe = async (c, p, sel, dx, dy) => { const s = await c.newCDPSession(p), r = await p.locator(sel).boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2; const t = (type, k) => s.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx * k, y: y + (dy || 0) * k }] });
    await t('touchStart', 0); for (let k = 1; k <= 6; k++) await t('touchMove', k / 6); await t('touchEnd', 1); await p.waitForTimeout(120); };
  const V = 'vocab.html?sheet=' + SID + '&tab=八上&lesson=L6';

  console.log('\n## 學習模式：從還不熟的那一組接著學');
  { const { c, p, errs } = await open(V); await p.waitForSelector('#setup:not([hidden])');
    check(await p.isVisible('#groupRow') && (await p.$eval('#groupPick', e => e.value)) === '0' && (await p.$$('#groupPick option')).length === 4, '18 個字分成 4 組，第一次從第 1 組開始');
    check(await p.evaluate(() => getComputedStyle(document.querySelector('#stage')).backgroundColor) === 'rgba(0, 0, 0, 0)', '練習畫面沒有被對戰的樣式影響（背景透明）');
    await p.evaluate(() => { const S = VocabPractice._state; S.book.words.slice(0, 9).forEach(w => WordKit.Stars.add(S.sheetId, S.book.name, w, 1)); }); await p.reload(); await p.waitForSelector('#setup:not([hidden])');
    check((await p.$eval('#groupPick', e => e.value)) === '2' && (await p.textContent('#groupTip')).includes('從第 3 組接著學'), '學過前兩組：自動選第 3 組，' + (await p.textContent('#groupTip')));
    await p.click('[data-mode="learn"]'); await p.waitForSelector('#nextBtn'); check((await p.textContent('.big-word')).trim() === 'ticket' && (await p.textContent('#pTitle')).includes('第 3 / 4 組'), '從第 11 個字 ticket 開始');
    await p.click('#quitBtn'); await p.selectOption('#groupPick', '0'); await p.click('[data-mode="learn"]'); await p.waitForSelector('#nextBtn'); check((await p.textContent('.big-word')).trim() === 'trip', '也可以自己選第 1 組重練');
    await p.click('#quitBtn'); await p.evaluate(() => { const S = VocabPractice._state; S.book.words.forEach(w => WordKit.Stars.add(S.sheetId, S.book.name, w, 1)); }); await p.click('.chip-l[data-lesson="L6"]');
    check((await p.textContent('#groupTip')).includes('每一組都學過了'), '全部學過：' + (await p.textContent('#groupTip')));
    check(!errs.length, '沒有程式錯誤 ' + errs.join(' / ')); await c.close(); }
  { const { c, p } = await open(V + '&class=1'); await p.waitForSelector('#setup:not([hidden])'); check((await p.$eval('#groupPick', e => e.value)) === '0' && !(await p.textContent('#groupPick')).includes('熟練度'), '課堂模式：從第 1 組開始，不顯示個人熟練度'); await c.close(); }

  console.log('\n## 單字卡左右滑');
  { const { c, p, errs } = await open(V, { init: () => localStorage.setItem('enReadingPractice.vocab.settings.v1', JSON.stringify({ sound: false })) }); await p.waitForSelector('#setup:not([hidden])');
    await p.evaluate(() => { const S = VocabPractice._state; S.book.words.slice(0, 15).forEach(w => { WordKit.Stars.add(S.sheetId, S.book.name, w, 1); }); });
    await p.click('[data-mode="cards"]'); const R = () => p.evaluate(() => { const r = VocabPractice._run(); return { known: r.known, first: r.deck[0].en, left: r.deck.length, flip: r.flipped, head: r.deck.slice(0, 3).map(w => w.en).sort().join() }; });
    const r0 = await R(); check(r0.head === 'holiday,summer,weather', '還沒有星星的字先出現：' + r0.head);
    await swipe(c, p, '#flash', 40); check((await R()).first === r0.first && !(await R()).flip, '只滑一點點：不算，也不會翻面');
    await swipe(c, p, '#flash', 160); const r1 = await R(); check(r1.known === 1 && r1.left === 17, '往右滑＝會');
    await swipe(c, p, '#flash', -160); const r2 = await R(); check(r2.known === 1 && r2.left === 17 && r2.first !== r1.first, '往左滑＝還不會，過幾張再出現');
    await p.tap('#flash'); check((await R()).flip, '點一下照樣翻面'); check(!errs.length, '沒有程式錯誤 ' + errs.join(' / ')); await c.close(); }

  console.log('\n## 配對：再玩一次換其他的字');
  { const { c, p, errs } = await open(V); await p.waitForSelector('#setup:not([hidden])'); await p.click('[data-mode="match"]'); await p.waitForSelector('#mGrid');
    const tap = (i, k) => p.evaluate(([i, k]) => { const cs = VocabPractice._run().cards; document.querySelector('#mGrid .mcard[data-k="' + cs.findIndex(x => x.i === i && x.kind === k) + '"]').click(); }, [i, k]);
    const names = () => p.evaluate(() => VocabPractice._run().pairs.map(w => w.en)); const a = await names();
    await tap(0, 'en'); await tap(1, 'zh'); for (let i = 0; i < 6; i++) { await tap(i, 'en'); await tap(i, 'zh'); if (i === 2) check((await p.textContent('#mPop')).includes('連續 3 組'), '連續配對：' + (await p.textContent('#mPop'))); }
    await p.waitForSelector('.result-card'); check(await p.locator('.mark.again').count() === 2, '配錯過的 2 個字標「再看一眼」');
    await p.click('#again'); await p.waitForSelector('#mGrid'); const d = await names(); check(!d.some(x => a.includes(x)), '再玩一次：6 個字都換掉'); check(!errs.length, '沒有程式錯誤 ' + errs.join(' / ')); await c.close(); }

  console.log('\n## 電腦鍵盤拼字、減少動態效果');
  { const { c, p, errs } = await open(V, { desktop: true, w: 1366, h: 700, calm: true }); await p.waitForSelector('#setup:not([hidden])'); await p.click('[data-mode="learn"]'); for (let i = 0; i < 5; i++) await p.click('#nextBtn'); while (await p.$('#skipBtn')) await p.click('#skipBtn');
    for (let i = 0; i < 40 && await p.evaluate(() => VocabPractice._run().phase === 'quiz'); i++) { await p.evaluate(() => { const r = VocabPractice._run(); if (r.locked || r.phase !== 'quiz') return; [...document.querySelectorAll('.opt')].find(x => x.textContent === r.q.answer).click(); }); await p.waitForTimeout(250); }
    check(!(await p.$('.yay')), '「減少動態效果」：答對不跳動畫');
    const need = () => p.evaluate(() => { const s = VocabPractice._run().sp; return { step: VocabPractice._run().step, en: s.w.en, letters: s.blanks.map(i => s.w.en[i]) }; });
    const s1 = await need(); await p.keyboard.press(s1.letters[0]); await p.waitForFunction(() => VocabPractice._run().step === 2, null, { timeout: 5000 }); check(true, '直接打字母補上空格（' + s1.en + '）');
    const s2 = await need(); await p.keyboard.press(s2.letters[0]); check((await p.$$('.slot.filled')).length === 1, '打一個字母填一格'); await p.keyboard.press('Backspace'); check((await p.$$('.slot.filled')).length === 0, 'Backspace 拿掉上一個');
    check(!errs.length, '沒有程式錯誤 ' + errs.join(' / ')); await c.close(); }

  console.log('\n## 朗讀：沒念對的字再聽一次、下一句');
  { const { c, p, errs } = await open('?sheet=' + SID + '&tab=八上&lesson=L6', { h: 640, w: 360 }); await p.waitForSelector('.card');
    await p.setViewportSize({ width: 412, height: 640 });
    check(await p.evaluate(() => { const r = [...document.querySelectorAll('.toolbar > *')].map(e => e.getBoundingClientRect().top); return Math.max(...r) - Math.min(...r) < 12; }), '手機上設定排成一行'); await p.setViewportSize({ width: 360, height: 640 });
    await p.evaluate(() => window.__say.push('we took a to the market')); await p.locator('.btn-speak').first().click(); await p.waitForSelector('.miss-w'); await p.waitForTimeout(700);
    check((await p.$$eval('.miss-w', e => e.map(x => x.textContent))).join() === 'trip', '列出沒念到的字：trip');
    check(await p.evaluate(() => { const r = document.querySelector('.score').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), '成績自動捲到看得到的地方');
    await p.evaluate(() => { window.__spoken = []; }); await p.click('.miss-w'); await p.waitForTimeout(100); check((await p.evaluate(() => window.__spoken.join())).includes('trip'), '點一下就念 trip');
    await p.click('.btn-next'); await p.waitForTimeout(900); check(await p.evaluate(() => { const t = document.querySelectorAll('.card')[1].getBoundingClientRect().top; return t > 0 && t < innerHeight / 2; }), '「下一句」捲到第 2 句');
    await p.evaluate(() => window.__say.push('the station is near the bridge')); await p.locator('.btn-speak').nth(2).click(); await p.waitForSelector('.card >> nth=2 >> .score'); check(!(await p.locator('.card >> nth=2 >> .btn-next').count()) && !(await p.locator('.card >> nth=2 >> .miss-w').count()), '全對的最後一句：沒有「再聽一次」和「下一句」');
    check(!errs.length, '沒有程式錯誤 ' + errs.join(' / ')); await c.close(); }

  console.log('\n## 首頁先抓好下一頁');
  { const { c, p } = await open('?sheet=' + SID + '&tab=八上'); await p.waitForFunction(() => document.querySelector('link[data-next="battle.js"]'), null, { timeout: 9000 }); check(!(await p.$('link[data-next="monster/"]')), '閒下來時先抓單字練習、對戰的程式，不先抓打怪'); await p.click('#gameBtn'); check(!!(await p.$('link[data-next="monster/"]')), '打開遊戲挑戰才抓打怪'); await c.close(); }
  { const { c, p } = await open('?sheet=' + SID + '&tab=八上', { init: () => Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true }) }); await p.waitForTimeout(4500); check(!(await p.$('link[data-next]')), '手機開了節省數據：不先抓'); await c.close(); }

  console.log('\n## 會考單字本：單字卡左右滑');
  { const { c, p, errs } = await open('exam.html?sheet=' + SID); await p.waitForFunction(() => window.ExamApp && ExamApp._data.words && ExamApp._data.words.length, null, { timeout: 15000 });
    if (await p.isVisible('#newName')) { await p.fill('#newName', '小明'); await p.click('#addBtn'); }
    for (const s of ['#a2hsOk', '#a2hs button', '#screenNo']) if (await p.isVisible(s).catch(() => false)) await p.click(s);
    await p.click('#methodSeg button[data-v="cards"]'); await p.click('#goBtn'); for (let i = 0; i < 12 && !(await p.$('#flash')); i++) if (await p.$('#nextBtn')) await p.click('#nextBtn');
    const Q = () => p.evaluate(() => ({ done: ExamApp._run().doneN, n: ExamApp._run().queue.length, k: ExamApp._run().queue[0].w.en })); const q0 = await Q(); await swipe(c, p, '#flash', -160); const q1 = await Q(); check(q1.done === q0.done && q1.n === q0.n && q1.k !== q0.k, '往左滑＝還不熟，等一下再出現'); await swipe(c, p, '#flash', 160); check((await Q()).done === q0.done + 1, '往右滑＝會了');
    check(!errs.length, '沒有程式錯誤 ' + errs.join(' / ')); await c.close(); }
  await b.close();
  console.log('\n通過 ' + ok + '，失敗 ' + bad); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('測試中斷', e); console.log('\n通過 ' + ok + '，失敗 ' + (bad + 1)); process.exit(1); });
