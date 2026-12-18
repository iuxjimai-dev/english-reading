// 單字對戰：雙人搶答
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8768/', SP = process.env.OUT;
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const toCsv = rows => rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
const S7 = toCsv([['課次', '編號', '分類', '英文句子', '中文翻譯', '小提醒'], ['L1', '1', 'Dialogue', 'I eat an apple every day.', '我每天吃一顆蘋果。', '']]);
const W7 = toCsv([['課次', '編號', '單字', '詞性', '中文', '必背', '備註'],
  ['L1', '1', 'apple', 'n.', '蘋果', '✓', ''], ['', '2', 'banana', 'n.', '香蕉', '✓', ''], ['', '3', 'water', 'n.', '水', '✓', ''],
  ['', '4', 'happy', 'adj.', '快樂的', '✓', ''], ['', '5', 'orange', 'n.', '柳橙', '✓', ''], ['', '6', 'window', 'n.', '窗戶', '✓', ''],
  ['', '7', 'teacher', 'n.', '老師', '✓', ''], ['', '8', 'student', 'n.', '學生', '✓', ''], ['', '9', 'pencil', 'n.', '鉛筆', '✓', ''], ['', '10', 'school', 'n.', '學校', '✓', '']]);
const tabs = [['七上', '1', S7], ['七上單字', '2', W7]];
const html = `<html><head><title>測試</title></head><body><script>${tabs.map(t => `items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>`;
let ok = 0, bad = 0; function check(c, m) { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } }
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{FE0F}]/u;
const URL = B + 'battle.html?sheet=' + SID + '&tab=七上&lesson=L1';

async function mkCtx(browser, vp, opts) {
  const ctx = await browser.newContext(Object.assign({ viewport: vp, hasTouch: true }, opts || {}));
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://docs.google.com/**', route => {
    const u = decodeURIComponent(route.request().url()), h = { 'access-control-allow-origin': '*' };
    if (u.includes('/htmlview')) return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: html });
    const gid = (u.match(/gid=(\d+)/) || [])[1]; const t = tabs.find(x => x[1] === gid) || tabs[0];
    return route.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: t[2] });
  });
  await ctx.addInitScript(() => { const ss = window.speechSynthesis; ss.speak = u => setTimeout(() => u.onend && u.onend(), 20); ss.cancel = () => {}; });
  return ctx;
}
const waitQ = page => page.waitForFunction(() => { const d = BattleQuiz._dg(); return d && (d.over || (d.q && !d.resolved && document.querySelectorAll('#dOpts0 .dopt').length)); }, null, { timeout: 15000 });
const qIdx = page => page.evaluate(() => BattleQuiz._dg().qIndex);
// 第 p 方正確／錯誤選項的「畫面位置」（0～3）
async function slot(page, p, right) {
  return page.evaluate(([p, right]) => {
    const d = BattleQuiz._dg(), q = d.q, n = s => s.trim().toLowerCase();
    const btns = [...document.querySelectorAll('#dOpts' + p + ' .dopt')];
    const k = btns.findIndex(b => (n(q.options[+b.dataset.i]) === n(q.answer)) === right && !b.disabled);
    return k;
  }, [p, right]);
}
async function center(page, sel) { const r = await page.$eval(sel, e => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }); return r; }
async function tapBoth(cdp, a, b) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y, id: 1 }, { x: b.x, y: b.y, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function tap(cdp, a) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function noEmoji(page, where) {
  const found = await page.evaluate(src => {
    const re = new RegExp(src, 'u'), out = [];
    document.querySelectorAll('body *').forEach(el => {
      if (el.closest('[hidden]')) return;
      for (const n of el.childNodes) if (n.nodeType === 3 && re.test(n.textContent)) out.push(n.textContent.trim());
      ['title', 'aria-label', 'placeholder'].forEach(a => { const v = el.getAttribute(a); if (v && re.test(v)) out.push(v); });
      ['::before', '::after'].forEach(p => { const c = getComputedStyle(el, p).content; if (c && c !== 'none' && re.test(c)) out.push(c); });
    });
    return out;
  }, EMOJI.source);
  check(!found.length, where + '沒有表情符號' + (found.length ? '：' + found.slice(0, 3).join(' / ') : ''));
}
async function layout(page, label) {
  const r = await page.evaluate(() => {
    const W = window.innerWidth, H = window.innerHeight, d = document.querySelector('#duel');
    const opts = [...document.querySelectorAll('.dopt')].map(o => o.getBoundingClientRect());
    const inV = r => r.top >= -1 && r.bottom <= H + 1 && r.left >= -1 && r.right <= W + 1 && r.height > 0;
    const q = document.querySelector('.duel-q').getBoundingClientRect(), f = document.querySelector('#duelField').getBoundingClientRect();
    const s0 = document.querySelector('#dSide0').getBoundingClientRect(), s1 = document.querySelector('#dSide1').getBoundingClientRect();
    return { n: opts.length, allIn: opts.every(inV), minH: Math.min(...opts.map(o => o.height)), minW: Math.min(...opts.map(o => o.width)), qIn: inV(q), quit: inV(document.querySelector('#dQuit').getBoundingClientRect()),
      fit: d.scrollHeight <= d.clientHeight + 1, fieldW: f.width / W, red: s0.right <= W / 2 + 8, blue: s1.left >= W / 2 - 8, qCenter: Math.abs((q.left + q.right) / 2 - W / 2) < 4,
      hp: inV(document.querySelector('#dHp0').parentNode.getBoundingClientRect()) && inV(document.querySelector('#dHp1').parentNode.getBoundingClientRect()),
      tight: d.getAttribute('data-tight') || '0', scrollY: window.scrollY };
  });
  check(r.n === 8 && r.allIn && r.minH >= 44 && r.qIn && r.quit && r.hp && r.fit && r.fieldW > 0.9 && r.red && r.blue && r.qCenter,
    `${label}：8 個選項都在畫面內（最小 ${Math.round(r.minW)}×${Math.round(r.minH)}）、題目在正中間、紅左藍右、用到整個寬度（${Math.round(r.fieldW * 100)}%）、不用捲動（精簡 ${r.tight}）`);
  return r;
}

(async () => {
  const browser = await chromium.launch({ channel: 'chromium' });
  const ctx = await mkCtx(browser, { width: 1180, height: 820 });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  const cdp = await ctx.newCDPSession(page);
  await page.goto(URL); await page.waitForSelector('#setup:not([hidden])');
  await page.evaluate(() => { localStorage.setItem('enReadingPractice.wordStars.v1', '{"x":1}'); localStorage.setItem('enReadingPractice.battle.v1', '{"best":{}}'); });
  const before = await page.evaluate(() => [localStorage.getItem('enReadingPractice.wordStars.v1'), localStorage.getItem('enReadingPractice.battle.v1')]);

  console.log('\n## 選課畫面：模式、暱稱、角色、讓分');
  check(await page.isVisible('.mode-btn[data-mode="solo"][aria-pressed="true"]') && await page.isVisible('#heroPick') && !(await page.isVisible('#duelStartBtn')), '預設「單人打魔王」');
  await page.click('.mode-btn[data-mode="duel"]');
  check(!(await page.isVisible('#heroPick')) && !(await page.isVisible('#startBtn')) && await page.isVisible('#duelStartBtn') && await page.isVisible('#diffPick'), '切到「雙人搶答」：顯示兩位玩家、難度照樣可選，單人的角色和魔王藏起來');
  check((await page.getAttribute('#redName', 'placeholder')) === '紅方' && (await page.getAttribute('#blueName', 'placeholder')) === '藍方', '暱稱可以不填（預設紅方、藍方）');
  check((await page.$$('#redHeroes .mini-hero')).length === 4 && await page.getAttribute('#redHeroes [data-hero="knight"]', 'aria-pressed') === 'true' && await page.getAttribute('#blueHeroes [data-hero="mage"]', 'aria-pressed') === 'true', '兩人各自選角色（預設騎士、法師）');
  check(await page.getAttribute('.handi-btn[data-h="none"]', 'aria-pressed') === 'true', '預設不讓分：' + (await page.$$eval('.handi-btn', b => b.map(x => x.textContent).join('／'))));
  await page.fill('#redName', '小明');
  await page.click('#blueHeroes [data-hero="ninja"]');
  await page.click('.diff-btn[data-diff="easy"]');
  await page.reload(); await page.waitForSelector('#setup:not([hidden])');
  check(await page.isVisible('#duelStartBtn') && (await page.inputValue('#redName')) === '小明' && await page.getAttribute('#blueHeroes [data-hero="ninja"]', 'aria-pressed') === 'true', '模式、暱稱、角色會記住');
  await page.screenshot({ path: SP + '/du-setup-1180.png', fullPage: true });
  await noEmoji(page, '雙人選課畫面');

  console.log('\n## 對戰畫面');
  await page.click('#duelStartBtn'); await waitQ(page);
  let st = await page.evaluate(() => {
    const d = BattleQuiz._dg(), t = s => [...document.querySelectorAll(s)].map(b => b.querySelector('span').textContent);
    return { r: t('#dOpts0 .dopt'), b: t('#dOpts1 .dopt'), kr: [...document.querySelectorAll('#dOpts0 kbd')].map(k => k.textContent).join(''), kb: [...document.querySelectorAll('#dOpts1 kbd')].map(k => k.textContent).join(''),
      qs: document.querySelectorAll('#duel .question').length, n0: document.querySelector('#dName0').textContent, n1: document.querySelector('#dName1').textContent, hp: d.p.map(p => p.max), timer: !!d.timer, timerHidden: document.querySelector('#dTimer').hidden };
  });
  check(st.r.length === 4 && JSON.stringify([...st.r].sort()) === JSON.stringify([...st.b].sort()) && st.r.join() !== st.b.join(), '兩邊選項一樣、順序不一樣：' + st.r.join('、') + '｜' + st.b.join('、'));
  check(st.qs === 1, '題目只顯示一次');
  check(st.kr === '1234' && st.kb === '7890', '選項標示按鍵：紅方 1234、藍方 7890');
  check(st.n0 === '紅方・小明' && st.n1 === '藍方', '名字：' + st.n0 + '、' + st.n1);
  check(st.hp[0] === 100 && st.hp[1] === 100, '不讓分：兩邊都 100 滴血');
  check(!st.timer && st.timerHidden, '輕鬆：不計時');
  await layout(page, '1180×820 平板');
  await page.screenshot({ path: SP + '/du-battle-1180.png' });
  await noEmoji(page, '雙人對戰畫面');

  console.log('\n## 兩人同時按（多指觸控）');
  let i0 = await qIdx(page);
  let a = await center(page, `#dOpts0 .dopt:nth-child(${(await slot(page, 0, true)) + 1})`), b = await center(page, `#dOpts1 .dopt:nth-child(${(await slot(page, 1, true)) + 1})`);
  await tapBoth(cdp, a, b);
  await page.waitForTimeout(100);
  st = await page.evaluate(() => { const d = BattleQuiz._dg(); return { got: [...document.querySelectorAll('.duel-side.got')].map(s => s.id), c: d.p.map(p => p.correct), res: d.resolved }; });
  check(st.res && st.got.length === 1 && st.c[0] + st.c[1] === 1, '同時按對：只有一方搶到（' + st.got.join() + '）');
  await page.waitForFunction(i => BattleQuiz._dg().qIndex > i, i0, { timeout: 5000 });
  st = await page.evaluate(() => BattleQuiz._dg().p.map(p => p.hp));
  const winnerP = st[0] === 100 ? 0 : 1;
  check(st[winnerP] === 100 && st[1 - winnerP] === 92, '先答對的出招，對方扣 8 滴血：' + st.join(' / '));

  i0 = await qIdx(page); await waitQ(page);
  a = await center(page, `#dOpts0 .dopt:nth-child(${(await slot(page, 0, false)) + 1})`);
  b = await center(page, `#dOpts1 .dopt:nth-child(${(await slot(page, 1, true)) + 1})`);
  await tapBoth(cdp, a, b); await page.waitForTimeout(80);
  st = await page.evaluate(() => { const d = BattleQuiz._dg(); return { c: d.p.map(p => p.correct), wrong: d.p[0].wrongQ, got: document.querySelector('#dSide1').classList.contains('got') }; });
  check(st.wrong && st.got, '同時按：紅方按錯、藍方按對 → 藍方搶到');
  await page.waitForFunction(i => BattleQuiz._dg().qIndex > i, i0, { timeout: 5000 });

  console.log('\n## 答錯鎖住 1 秒');
  await waitQ(page); i0 = await qIdx(page);
  const hp0 = await page.evaluate(() => BattleQuiz._dg().p.map(p => p.hp).join());
  await tap(cdp, await center(page, `#dOpts0 .dopt:nth-child(${(await slot(page, 0, false)) + 1})`));
  await page.waitForTimeout(60);
  st = await page.evaluate(() => { const s = document.querySelector('#dSide0'); return { locked: s.classList.contains('locked'), shake: s.classList.contains('shake'), dis: document.querySelectorAll('#dOpts0 .dopt:disabled').length }; });
  check(st.locked && st.shake && st.dis === 1, '紅方答錯：選項鎖住、輕輕抖動，按錯的那個不能再按');
  await tap(cdp, await center(page, `#dOpts0 .dopt:nth-child(${(await slot(page, 0, true)) + 1})`));
  await page.waitForTimeout(60);
  check(!(await page.evaluate(() => BattleQuiz._dg().resolved)), '鎖住的 1 秒內按正確答案也沒用');
  await page.waitForTimeout(1000);
  check(!(await page.evaluate(() => document.querySelector('#dSide0').classList.contains('locked'))), '1 秒後解鎖');
  // 藍方也答錯 → 換下一題、不扣血
  await tap(cdp, await center(page, `#dOpts1 .dopt:nth-child(${(await slot(page, 1, false)) + 1})`));
  await page.waitForTimeout(80);
  st = await page.evaluate(() => ({ res: BattleQuiz._dg().resolved, rev: document.querySelector('#dReveal').textContent, hidden: document.querySelector('#dReveal').hidden }));
  check(st.res && !st.hidden && st.rev.includes('兩邊都答錯'), '兩人都答錯：顯示正確答案「' + st.rev.trim() + '」');
  await page.waitForFunction(i => BattleQuiz._dg().qIndex > i, i0, { timeout: 6000 });
  check((await page.evaluate(() => BattleQuiz._dg().p.map(p => p.hp).join())) === hp0, '兩人都答錯：直接換下一題，雙方都不扣血');

  console.log('\n## 鍵盤');
  await waitQ(page); i0 = await qIdx(page);
  let k = await slot(page, 1, true);
  const c1 = await page.evaluate(() => BattleQuiz._dg().p[1].correct);
  await page.keyboard.press(['7', '8', '9', '0'][k]);
  check((await page.evaluate(() => BattleQuiz._dg().p[1].correct)) === c1 + 1, '藍方按 ' + ['7', '8', '9', '0'][k] + ' 答對');
  await page.waitForFunction(i => BattleQuiz._dg().qIndex > i, i0, { timeout: 5000 });
  await waitQ(page);
  const k0 = await slot(page, 0, false);
  await page.keyboard.press(String(k0 + 1));
  check(await page.evaluate(() => BattleQuiz._dg().p[0].wrongQ), '紅方按 ' + (k0 + 1) + ' 答錯會鎖住');

  console.log('\n## 題型（不出拼字）');
  const types = await page.evaluate(async () => {
    const seen = {};
    for (let i = 0; i < 40; i++) { seen[BattleQuiz._dg().q.type] = 1; }
    return seen;
  });
  // 打完一整場，記錄每一題題型
  const tlog = new Set();
  for (let n = 0; n < 60; n++) {
    await waitQ(page);
    if (await page.evaluate(() => BattleQuiz._dg().over)) break;
    tlog.add(await page.evaluate(() => BattleQuiz._dg().q.type));
    await page.waitForFunction(() => Date.now() >= BattleQuiz._dg().p[0].lockUntil);
    const s = await slot(page, 0, true); await page.keyboard.press(String(s + 1));
    await page.waitForFunction(() => { const d = BattleQuiz._dg(); return d.over || d.resolved; });
  }
  check(![...tlog].includes('spell') && [...tlog].every(t => ['en2zh', 'zh2en', 'listen'].includes(t)), '只有看英文選中文、看中文選英文、聽發音：' + [...tlog].join('、'));

  console.log('\n## 勝利畫面');
  await page.waitForSelector('#result:not([hidden])', { timeout: 8000 });
  const res = await page.textContent('#result');
  check(res.includes('小明') && res.includes('獲勝') && await page.$('.duel-winner.red .hero-img svg'), '顯示贏家暱稱和角色');
  check(/小明 答對\s*\d+ 題/.test(res) && /藍方 答對\s*\d+ 題/.test(res), '顯示雙方答對題數');
  check(await page.isVisible('#duelAgain') && await page.isVisible('#duelSwap'), '有「再戰一場」「交換位置再戰」');
  await page.screenshot({ path: SP + '/du-result-1180.png', fullPage: true });
  await noEmoji(page, '勝利畫面');
  const after = await page.evaluate(() => [localStorage.getItem('enReadingPractice.wordStars.v1'), localStorage.getItem('enReadingPractice.battle.v1')]);
  check(JSON.stringify(after) === JSON.stringify(before), '不累積熟練度星星、不記錄最佳紀錄');
  await page.click('#duelSwap'); await waitQ(page);
  st = await page.evaluate(() => { const d = BattleQuiz._dg(); return [d.p[0].name, d.p[0].hero.name, d.p[1].name, d.p[1].hero.name]; });
  check(st.join() === '紅方,鉛筆忍者,小明,粉筆騎士', '交換位置再戰（沒填暱稱的那位換到左邊就叫紅方）：' + st.join('、'));
  await page.click('#dQuit'); await page.click('#dQuit');
  check(await page.isVisible('#setup') && (await page.inputValue('#blueName')) === '小明', '離開（按兩次）回到選課，暱稱已交換');

  console.log('\n## 讓分、計時');
  await page.click('.handi-btn[data-h="blue"]');
  await page.click('.diff-btn[data-diff="extreme"]');
  await page.click('#duelStartBtn'); await waitQ(page);
  st = await page.evaluate(() => { const d = BattleQuiz._dg(); return { hp: d.p.map(p => p.max), total: d.timer && d.timer.total, type: d.q.type }; });
  check(st.hp[0] === 100 && st.hp[1] === 130, '藍方血量 +30%：' + st.hp.join(' / '));
  check(st.total === (st.type === 'listen' ? 7000 : 4000), '秒數照難度（極限 4 秒）：' + st.total);
  i0 = await qIdx(page);
  const hpb = await page.evaluate(() => BattleQuiz._dg().p.map(p => p.hp).join());
  await page.waitForFunction(i => BattleQuiz._dg().resolved, i0, { timeout: 9000 });
  check((await page.textContent('#dReveal')).includes('時間到'), '時間到：顯示正確答案');
  await page.waitForFunction(i => BattleQuiz._dg().qIndex > i, i0, { timeout: 6000 });
  check((await page.evaluate(() => BattleQuiz._dg().p.map(p => p.hp).join())) === hpb, '時間到：換下一題，雙方都不扣血');

  console.log('\n## 釘住');
  await page.evaluate(() => { const d = document.createElement('div'); d.style.height = '3000px'; d.id = 'tall'; document.documentElement.appendChild(d); window.scrollTo(0, 100); });
  await page.waitForTimeout(200);
  check((await page.evaluate(() => window.scrollY)) === 0 && await page.evaluate(() => document.body.classList.contains('in-battle')), '對戰中頁面被捲動會拉回 0');
  await page.evaluate(() => document.getElementById('tall').remove());
  const tm = await page.evaluate(() => { const ev = new TouchEvent('touchmove', { cancelable: true, bubbles: true, touches: [] }); document.querySelector('#dOpts0').dispatchEvent(ev); return ev.defaultPrevented; });
  check(tm, '手指滑動不會移動頁面');
  check(await page.evaluate(() => document.documentElement.classList.contains('no-zoom')), '防止縮放照舊（no-zoom）');
  await page.close(); await ctx.close();

  console.log('\n## 版面');
  for (const vp of [{ width: 740, height: 360 }, { width: 1180, height: 820 }, { width: 1920, height: 1080 }, { width: 640, height: 360 }]) {
    const c2 = await mkCtx(browser, vp), p = await c2.newPage();
    await p.goto(URL); await p.waitForSelector('#setup:not([hidden])');
    await p.evaluate(() => localStorage.setItem('enReadingPractice.battle.settings.v1', JSON.stringify({ mode: 'duel', difficulty: 'normal', fsHintOff: true })));
    await p.reload(); await p.waitForSelector('#setup:not([hidden])');
    await p.click('#duelStartBtn'); await waitQ(p); await p.waitForTimeout(300);
    await layout(p, `${vp.width}×${vp.height}`);
    await p.screenshot({ path: `${SP}/du-battle-${vp.width}x${vp.height}.png` });
    // 長一點的選項（聽發音、看中文選英文）也排得下
    for (let n = 0; n < 6; n++) {
      const t = await p.evaluate(() => BattleQuiz._dg().q.type);
      if (t === 'listen') { await layout(p, `${vp.width}×${vp.height} 聽發音`); break; }
      const i = await qIdx(p); const s = await slot(p, 0, true); await p.keyboard.press(String(s + 1));
      await p.waitForFunction(i => BattleQuiz._dg().qIndex > i, i, { timeout: 5000 }); await waitQ(p);
    }
    await c2.close();
  }
  {
    const c3 = await mkCtx(browser, { width: 360, height: 740 }), p = await c3.newPage();
    await p.goto(URL); await p.waitForSelector('#setup:not([hidden])');
    await p.evaluate(() => localStorage.setItem('enReadingPractice.battle.settings.v1', JSON.stringify({ mode: 'duel', difficulty: 'normal', fsHintOff: true })));
    await p.reload(); await p.waitForSelector('#setup:not([hidden])');
    check(await p.isVisible('.duel-tips'), '手機直放的選課畫面有「手機請橫放」說明');
    await p.screenshot({ path: SP + '/du-setup-360.png', fullPage: true });
    await p.click('#duelStartBtn'); await waitQ(p);
    const l1 = await p.evaluate(() => BattleQuiz._dg().timer.left); await p.waitForTimeout(600);
    const l2 = await p.evaluate(() => BattleQuiz._dg().timer.left);
    check(await p.isVisible('#rotateHint') && (await p.textContent('#rotateHint')).includes('請把手機橫放來雙人對戰') && l1 === l2, '手機直放：提示「請把手機橫放來雙人對戰」，計時暫停');
    await p.screenshot({ path: SP + '/du-portrait-360.png' });
    await p.setViewportSize({ width: 740, height: 360 }); await p.waitForTimeout(400);
    const l3 = await p.evaluate(() => BattleQuiz._dg().timer.left);
    check(!(await p.isVisible('#rotateHint')) && l3 < l2, '轉成橫放：提示消失、繼續計時');
    await layout(p, '直放轉橫放後');
    await c3.close();
  }

  console.log('\n## 舊機種：不支援 flex gap、拿掉新語法');
  {
    const c4 = await mkCtx(browser, { width: 740, height: 360 });
    await c4.route('**/battle.css', async route => {
      const r = await route.fetch(); let css = await r.text();
      css = css.replace(/[^;{}]*clamp\([^;{}]*;/g, '').replace(/[^;{}]*env\([^;{}]*;/g, '').replace(/(^|[;{\s])gap:[^;{}]*;/g, '$1');
      route.fulfill({ response: r, body: css });
    });
    const p = await c4.newPage();
    await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.documentElement.classList.add('no-flexgap')));
    await p.goto(URL); await p.waitForSelector('#setup:not([hidden])');
    await p.evaluate(() => localStorage.setItem('enReadingPractice.battle.settings.v1', JSON.stringify({ mode: 'duel', fsHintOff: true })));
    await p.reload(); await p.waitForSelector('#setup:not([hidden])');
    await p.click('#duelStartBtn'); await waitQ(p); await p.waitForTimeout(200);
    const r = await layout(p, '舊寫法 740×360');
    const sep = await p.evaluate(() => { const a = [...document.querySelectorAll('#dOpts0 .dopt')].map(o => o.getBoundingClientRect()); return a[1].left - a[0].right; });
    check(sep >= 6, '選項之間還有間隔（grid-gap）：' + sep);
    await p.screenshot({ path: SP + '/du-old-740.png' });
    await c4.close();
  }

  check(!errs.length, '沒有 JavaScript 錯誤' + (errs.length ? '：' + errs.join(' | ') : ''));
  console.log(`\n通過 ${ok}，失敗 ${bad}`);
  await browser.close();
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
