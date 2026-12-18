// 單字對戰：難度、隱藏魔王、徽章、新角色
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8768/', SP = process.env.OUT;
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const toCsv = rows => rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
const S7 = toCsv([['課次', '編號', '分類', '英文句子', '中文翻譯', '小提醒'], ['L1', '1', 'Dialogue', 'I eat an apple every day.', '我每天吃一顆蘋果。', '']]);
const W7 = toCsv([['課次', '編號', '單字', '詞性', '中文', '必背', '備註'],
  ['L1', '1', 'apple', 'n.', '蘋果', '✓', ''], ['', '2', 'banana', 'n.', '香蕉', '✓', ''], ['', '3', 'water', 'n.', '水', '', ''],
  ['', '4', 'happy', 'adj.', '快樂的', '✓', ''], ['', '5', 'orange', 'n.', '柳橙', '✓', ''], ['', '6', 'window', 'n.', '窗戶', '', ''],
  ['L2', '1', 'teacher', 'n.', '老師', '✓', ''], ['', '2', 'student', 'n.', '學生', '✓', ''], ['', '3', 'pencil', 'n.', '鉛筆', '', ''], ['', '4', 'school', 'n.', '學校', '✓', '']]);
const tabs = [['七上', '1', S7], ['七上單字', '2', W7]];
const html = `<html><head><title>測試</title></head><body><script>${tabs.map(t => `items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>`;
let ok = 0, bad = 0; function check(c, m) { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } }
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{FE0F}]/u;
const HK = 'enReadingPractice.battle.hidden.v1', BK = 'enReadingPractice.battle.v1', SK = 'enReadingPractice.battle.settings.v1', CK = 'enReadingPractice.class.v1';
const url = (l, extra) => B + 'battle.html?sheet=' + SID + '&tab=七上&lesson=' + l + (extra || '');

async function mkCtx(browser, vp) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: true });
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
async function waitQ(page) {
  await page.waitForFunction(() => { const g = BattleQuiz._g(); return g && (g.over || (g.q && !g.locked && document.querySelectorAll('.opt:not([disabled])').length)); }, null, { timeout: 15000 });
}
async function answerQ(page, right) {
  await waitQ(page);
  const idx = await page.evaluate(right => {
    const g = BattleQuiz._g(); if (g.over) return -1;
    const q = g.q, n = s => s.trim().toLowerCase(), i = q.options.findIndex(o => n(o) === n(q.answer));
    return right ? i : (i + 1) % q.options.length;
  }, right);
  if (idx < 0) return false;
  await page.click(`.opt[data-i="${idx}"]`);
  return true;
}
async function win(page, log) {
  for (let i = 0; i < 60; i++) {
    await waitQ(page);
    if (log) log.push(await page.evaluate(() => { const g = BattleQuiz._g(); return { type: g.q.type, combo: g.combo, total: g.timer ? g.timer.total : 0 }; }));
    if (!(await answerQ(page, true))) break;
    await page.waitForTimeout(30);
    if (await page.evaluate(() => BattleQuiz._g().over)) break;
  }
  await page.waitForSelector('#result:not([hidden])', { timeout: 8000 });
}
async function open(page, l, extra) { await page.goto(url(l, extra)); await page.waitForSelector('#setup:not([hidden])'); }
const ls = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), k);
async function noEmoji(page, where) {
  const found = await page.evaluate(src => {
    const re = new RegExp(src, 'u'), out = [];
    document.querySelectorAll('body *').forEach(el => {
      if (el.closest('[hidden]')) return;
      for (const n of el.childNodes) if (n.nodeType === 3 && re.test(n.textContent)) out.push(n.textContent.trim());
      ['title', 'aria-label'].forEach(a => { const v = el.getAttribute(a); if (v && re.test(v)) out.push(v); });
      ['::before', '::after'].forEach(p => { const c = getComputedStyle(el, p).content; if (c && c !== 'none' && re.test(c)) out.push(c); });
    });
    return out;
  }, EMOJI.source);
  check(!found.length, where + '沒有表情符號' + (found.length ? '：' + found.slice(0, 3).join(' / ') : ''));
}

(async () => {
  const browser = await chromium.launch();
  const ctx = await mkCtx(browser, { width: 412, height: 700 });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));

  console.log('\n## 難度選擇');
  await page.goto(B + 'battle.html?sheet=' + SID); await page.waitForSelector('#setup:not([hidden])');
  await page.evaluate(k => localStorage.setItem(k, JSON.stringify({ easy: true })), SK);
  await open(page, 'L1');
  check(!(await page.$('#easyMode')), '原本的「輕鬆模式」勾選拿掉了');
  const diffs = await page.$$eval('.diff-btn', bs => bs.map(b => b.textContent.trim()));
  check(JSON.stringify(diffs) === JSON.stringify(['輕鬆不計時', '一般10 秒', '挑戰6 秒', '極限4 秒']), '四個難度按鈕（秒數來自 config.js）：' + diffs.join('｜'));
  check(await page.getAttribute('.diff-btn[data-diff="easy"]', 'aria-pressed') === 'true', '舊設定 easy:true 會搬成「輕鬆」');
  await page.goto(B + 'battle.html?sheet=' + SID); await page.waitForSelector('#setup:not([hidden])');
  await page.evaluate(k => localStorage.removeItem(k), SK);
  await open(page, 'L1');
  check(await page.getAttribute('.diff-btn[data-diff="normal"]', 'aria-pressed') === 'true', '沒有設定時預設「一般」');
  await page.click('.diff-btn[data-diff="hard"]');
  check((await ls(page, SK)).difficulty === 'hard' && (await page.textContent('#diffNote')).includes('6 秒'), '選「挑戰」會記住，說明：' + (await page.textContent('#diffNote')).trim());
  await page.reload(); await page.waitForSelector('#setup:not([hidden])');
  check(await page.getAttribute('.diff-btn[data-diff="hard"]', 'aria-pressed') === 'true', '重新整理後還是「挑戰」');

  console.log('\n## 每個難度的秒數');
  for (const [d, ms] of [['easy', 0], ['normal', 10000], ['hard', 6000], ['extreme', 4000]]) {
    await open(page, 'L1');
    await page.click(`.diff-btn[data-diff="${d}"]`);
    await page.click('#startBtn'); await waitQ(page);
    const r = await page.evaluate(() => { const g = BattleQuiz._g(); return { total: g.timer ? g.timer.total : 0, hidden: document.querySelector('#timerBar').hidden, type: g.q.type }; });
    check(r.total === ms && r.hidden === (ms === 0), `${d}：第 1 題 ${r.total / 1000} 秒（${r.type}），計時條${r.hidden ? '隱藏' : '顯示'}`);
  }
  const sp = await page.evaluate(() => {
    const f = BattleQuiz.speedSeconds;
    return [f('hard', 0), f('hard', 2), f('hard', 3), f('hard', 6), f('hard', 21), f('hard', 40), f('extreme', 3), f('extreme', 6), f('extreme', 9), f('extreme', 30), f('normal', 12), f('easy', 12)];
  });
  check(JSON.stringify(sp) === JSON.stringify([6, 6, 5.5, 5, 2.5, 2.5, 3.5, 3, 2.5, 2.5, 10, 0]), '加速規則（挑戰、極限每 3 連擊 -0.5 秒，最少 2.5 秒；一般、輕鬆不變）：' + sp.join(','));

  console.log('\n## 挑戰：實際加速、答錯恢復');
  await open(page, 'L1'); await page.click('.diff-btn[data-diff="hard"]'); await page.click('#startBtn');
  for (let i = 0; i < 3; i++) await answerQ(page, true);
  await waitQ(page);
  let st = await page.evaluate(() => { const g = BattleQuiz._g(); return { combo: g.combo, sec: g.sec, total: g.timer.total, type: g.q.type, pop: !!document.querySelector('.pop.speed') }; });
  check(st.combo === 3 && st.sec === 5.5 && st.total === (st.type === 'listen' ? 8500 : 5500), `連擊 3：每題 ${st.sec} 秒（${st.type}，計時 ${st.total}）`);
  check(st.pop, '加速時顯示「加速！」');
  await answerQ(page, false); await waitQ(page);
  st = await page.evaluate(() => { const g = BattleQuiz._g(); return { combo: g.combo, sec: g.sec, total: g.timer.total, type: g.q.type, hp: g.heroHp }; });
  check(st.combo === 0 && st.sec === 6, `答錯後恢復 ${st.sec} 秒`);
  check(st.hp === 160 - 7, '一般魔王答錯扣 7 滴血');

  console.log('\n## 一般、輕鬆的玩法不變');
  await open(page, 'L1'); await page.click('.diff-btn[data-diff="normal"]'); await page.click('#startBtn');
  await waitQ(page);
  let t0 = Date.now(); await answerQ(page, false);
  await page.waitForFunction(() => !BattleQuiz._g().locked, null, { timeout: 5000 });
  const normalShow = Date.now() - t0;
  check(normalShow >= 1450 && normalShow < 2300, '一般：答錯後正確答案顯示約 1.5 秒（' + normalShow + 'ms）');
  const ndist = await page.evaluate(() => {
    const g = BattleQuiz._g(), w = g.words.find(x => x.en === 'banana'), save = [g.combo, g.qIndex], cnt = {};
    g.combo = 0; g.qIndex = 1;
    for (let i = 0; i < 500; i++) { const t = BattleQuiz._pickType(w); cnt[t] = (cnt[t] || 0) + 1; }
    g.combo = 3; g.qIndex = 6;
    for (let i = 0; i < 1100; i++) { const t = BattleQuiz._pickType(w); cnt['b' + t] = (cnt['b' + t] || 0) + 1; }
    g.combo = save[0]; g.qIndex = save[1];
    return cnt;
  });
  check(ndist.en2zh === 500 && Math.abs(ndist.bspell / 1100 - 0.3) < 0.06, '一般的出題比例照舊（第 1 題只有看英文選中文；連擊 3 時拼字約 3/10）：' + JSON.stringify(ndist));
  const nlog = [];
  for (let i = 0; i < 6; i++) { await waitQ(page); if (await page.evaluate(() => BattleQuiz._g().over)) break; nlog.push(await page.evaluate(() => { const g = BattleQuiz._g(); return [g.q.type, g.timer.total, g.combo, g.qIndex]; })); await answerQ(page, true); }
  check(nlog.every(x => x[1] === (x[0] === 'listen' ? 13000 : 10000)), '一般：連擊也一直是 10 秒（聽發音 13 秒）：' + nlog.map(x => x[1] / 1000).join(','));
  check(nlog.every(x => (x[3] > 2 || x[0] === 'en2zh') && (x[0] !== 'spell' || x[2] >= 3)), '一般：前 2 題看英文選中文、連擊 3 才有拼字');
  const bmx = await page.evaluate(() => BattleQuiz._g().bossMax);
  check(bmx === 72, '一般魔王血量照舊（6 個字 × 12 = 72）');

  console.log('\n## 紀錄依難度分開；一般以上打倒 L1 魔王 → 隱藏魔王出現');
  await page.evaluate(([a, b]) => { localStorage.removeItem(a); localStorage.removeItem(b); }, [BK, HK]);
  await open(page, 'L1'); await page.click('.diff-btn[data-diff="easy"]'); await page.click('#startBtn');
  await win(page);
  let res = await page.textContent('#result');
  check(res.includes('（輕鬆）') && res.includes('驚喜') && !(await page.$('#toHidden')), '輕鬆打贏：記「輕鬆」紀錄，提示用一般以上，不會出現隱藏魔王');
  check(!(await ls(page, HK)), '輕鬆打贏不會解鎖');
  await page.click('#toSetup');
  await page.click('.diff-btn[data-diff="hard"]'); await page.click('#startBtn');
  await win(page);
  res = await page.textContent('#result');
  check(res.includes('？？？出現了') && await page.isVisible('#toHidden'), '挑戰打贏：結果畫面「？？？出現了！」和「挑戰隱藏魔王」');
  let best = await ls(page, BK), hid = await ls(page, HK);
  check(best.best[SID + '|七上|L1|輕鬆'] && best.best[SID + '|七上|L1|挑戰'] && !best.best[SID + '|七上|L1'], '紀錄分開存：' + Object.keys(best.best).map(k => k.replace(SID + '|', '')).join('、'));
  check(hid && hid.books[SID + '|七上'] && hid.books[SID + '|七上'].unlocked.L1, '解鎖存在 ' + HK + '（試算表＋冊別）');
  await page.click('#toSetup');
  check((await page.textContent('#bestInfo')).includes('（挑戰）') && (await page.textContent('#bestInfo')).includes('其他難度：輕鬆'), '選課畫面：' + (await page.textContent('#bestInfo')).trim());
  await page.click('.diff-btn[data-diff="extreme"]');
  check((await page.textContent('#bestInfo')).includes('還沒有「極限」的紀錄'), '換「極限」：' + (await page.textContent('#bestInfo')).trim());
  check(await page.isVisible('#hiddenEntry') && (await page.textContent('#hiddenEntry')).includes('？？？已出現'), '選課畫面出現「？？？已出現」入口');
  check(await page.$('.chip-l[data-lesson="L1"] .ic-mystery') && !(await page.$('.chip-l[data-lesson="L2"] .chip-mark')), 'L1 課次按鈕有「？」記號，L2 沒有');
  check(!(await page.textContent('#hiddenEntry')).match(/字典龍|墨水魔|鬧鐘|水晶|夜梟|幽靈/), '還沒打倒前不透露名字（只有剪影）');
  check(await page.isVisible('#badgeCard') && (await page.textContent('#badgeCount')).trim() === '0 / 2', '徽章欄出現：0 / 2');
  await page.click('.chip-l[data-lesson="L2"]');   // 複選 → 沒有入口
  check(!(await page.isVisible('#hiddenEntry')), '選多課時沒有隱藏魔王入口');
  await page.click('.chip-l[data-lesson="L1"]');   // 只剩 L2
  check(!(await page.isVisible('#hiddenEntry')), 'L2 還沒解鎖，沒有入口');
  await page.click('.chip-l[data-lesson="L2"]');
  await page.click('.chip-l[data-lesson="L1"]');
  check(await page.isVisible('#hiddenEntry'), '再選回 L1 有入口');
  await page.screenshot({ path: SP + '/hd-setup-412.png', fullPage: true });
  await noEmoji(page, '選課畫面（有隱藏魔王入口）');

  console.log('\n## 隱藏魔王對戰');
  await page.check('#mustOnly');
  await page.click('.diff-btn[data-diff="normal"]');
  await page.click('#hiddenBtn'); await waitQ(page);
  let hg = await page.evaluate(() => { const g = BattleQuiz._g(); return { hidden: g.hidden, n: g.words.length, bossMax: g.bossMax, name: g.boss.name, cls: document.querySelector('#bossSprite').className, arena: document.querySelector('#arena').className, total: g.timer.total, type: g.q.type }; });
  check(hg.hidden && hg.n === 6, '題目用 L1 全部 6 個字（勾了只練必背也一樣）');
  check(hg.bossMax === Math.round(Math.max(50, Math.min(120, 6 * 12)) * 1.5), '隱藏魔王血量 ×1.5：' + hg.bossMax);
  check(hg.cls.includes('hidden-boss') && hg.arena.includes('hidden-fight'), '隱藏魔王有發光效果、深色戰場');
  check(hg.total === (hg.type === 'listen' ? 13000 : 10000), '難度照樣可以選（一般 10 秒，' + hg.type + ' ' + hg.total + '）');
  const dist = await page.evaluate(() => {
    const g = BattleQuiz._g(), w = g.words.find(x => x.en === 'banana'), save = [g.combo, g.qIndex], cnt = {};
    g.combo = 0; g.qIndex = 1;
    for (let i = 0; i < 3000; i++) { const t = BattleQuiz._pickType(w); cnt[t] = (cnt[t] || 0) + 1; }
    g.combo = save[0]; g.qIndex = save[1];
    return cnt;
  });
  const sr = (dist.spell || 0) / 3000;
  check(sr > 0.36 && sr < 0.48 && dist.zh2en && dist.listen, '隱藏魔王第 1 題、連擊 0 就會出拼字題，比例約 5/12：' + JSON.stringify(dist));
  await page.screenshot({ path: SP + '/hd-battle-412.png' });
  await noEmoji(page, '隱藏魔王對戰畫面');
  t0 = Date.now(); await answerQ(page, false);
  await page.waitForFunction(() => !BattleQuiz._g().locked, null, { timeout: 5000 });
  const hiddenShow = Date.now() - t0;
  hg = await page.evaluate(() => BattleQuiz._g().heroHp);
  check(hg === 150, '隱藏魔王答錯扣 10 滴血');
  check(hiddenShow >= 950 && hiddenShow < 1400, '隱藏魔王：正確答案只顯示約 1 秒（' + hiddenShow + 'ms）');
  const hlog = [];
  await win(page, hlog);
  const early = hlog.filter(x => x.combo < 3 && x.type === 'spell').length, spells = hlog.filter(x => x.type === 'spell').length;
  console.log(`    （這場共 ${hlog.length} 題，拼字 ${spells} 題，其中連擊未滿 3 的 ${early} 題）`);
  res = await page.textContent('#result');
  check(res.includes('獲得「第 1 課」的徽章') && res.includes('（一般・隱藏魔王）'), '打倒隱藏魔王：獲得徽章、隱藏魔王紀錄');
  hid = await ls(page, HK); best = await ls(page, BK);
  check(hid.books[SID + '|七上'].badges.L1 && best.best[SID + '|七上|L1|隱藏'], '徽章和紀錄（key 加「|隱藏」）都存好了');
  await page.screenshot({ path: SP + '/hd-result-412.png', fullPage: true });
  await page.click('#toSetup');
  const ht = await page.textContent('#hiddenEntry');
  check(/字典龍|墨水魔|鬧鐘|水晶|夜梟|幽靈/.test(ht) && ht.includes('已經拿到徽章'), '打倒後入口顯示魔王名字和「已經拿到徽章」');
  check(await page.$('.chip-l[data-lesson="L1"] .ic-badge') && (await page.textContent('#badgeCount')).trim() === '1 / 2', '課次按鈕有徽章、徽章欄 1 / 2');
  check(await page.$('.hero-card.locked[disabled]') && (await page.textContent('#heroPick')).includes('收集一冊全部徽章'), '新角色還沒解鎖（剪影、不能選）');

  console.log('\n## 收集一冊全部徽章 → 新角色');
  await page.evaluate(([k, sid]) => { const h = JSON.parse(localStorage.getItem(k)); h.books[sid + '|七上'].unlocked.L2 = '2026-01-01'; localStorage.setItem(k, JSON.stringify(h)); }, [HK, SID]);
  await open(page, 'L2');
  await page.click('.diff-btn[data-diff="easy"]');
  await page.click('#hiddenBtn');
  await win(page);
  res = await page.textContent('#result');
  check(res.includes('獲得「第 2 課」的徽章') && res.includes('星光守護者'), '輕鬆也可以打隱藏魔王；收集完：「新角色「星光守護者」加入了」');
  hid = await ls(page, HK);
  check(hid.heroes.guardian && hid.heroes.guardian.book === '七上', '新角色解鎖存好了');
  await page.screenshot({ path: SP + '/hd-hero-412.png', fullPage: true });
  await page.click('#toSetup');
  check(!(await page.$('.hero-card.locked')) && await page.$('.hero-card[data-hero="guardian"]'), '角色選單出現「星光守護者」');
  check((await page.textContent('#badgeNote')).includes('全部收集完成'), '徽章欄：' + (await page.textContent('#badgeNote')).trim());
  await page.click('.hero-card[data-hero="guardian"]');
  await page.click('#startBtn'); await waitQ(page);
  check((await page.textContent('#heroName')) === '星光守護者', '可以用新角色對戰');
  await answerQ(page, true); await page.waitForTimeout(150);
  await noEmoji(page, '新角色對戰');

  console.log('\n## 六種隱藏魔王都不一樣');
  const bosses = await page.evaluate(() => { const ls = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7']; return ls.map(l => BattleQuiz.hiddenBossFor(ls, l)).map(b => ({ name: b.name, svg: b.svg })); });
  check(new Set(bosses.slice(0, 6).map(b => b.name)).size === 6, '前 6 課的隱藏魔王名字都不同：' + bosses.map(b => b.name).join('、'));
  check(new Set(bosses.map(b => b.svg)).size === 7, '7 課的造型或配色都不同');
  check(bosses.every(b => !EMOJI.test(b.svg) && b.svg.startsWith('<svg')), '都是 SVG，沒有表情符號');

  console.log('\n## 課堂模式：解鎖和紀錄跟個人分開');
  const personal = JSON.stringify(await ls(page, HK));
  await open(page, 'L1', '&class=1');
  check(!(await page.isVisible('#hiddenEntry')) && !(await page.isVisible('#badgeCard')), '課堂模式看不到個人解鎖的隱藏魔王和徽章');
  check(!(await page.$('.hero-card[data-hero="guardian"]')), '課堂模式沒有個人解鎖的新角色');
  await page.click('.diff-btn[data-diff="extreme"]'); await page.click('#startBtn'); await win(page);
  check((await page.textContent('#result')).includes('？？？出現了') && (await page.textContent('#result')).includes('本班紀錄（極限）'), '課堂模式極限打贏：本班紀錄（極限）＋隱藏魔王出現');
  const cd = await ls(page, CK);
  check(cd.hidden && cd.hidden.books[SID + '|七上'].unlocked.L1 && cd.battle.best[SID + '|七上|L1|必背|極限'], '本班的解鎖、紀錄存在 class.v1');
  check(JSON.stringify(await ls(page, HK)) === personal, '個人的解鎖資料沒有被動到');
  await page.click('#toHidden'); await waitQ(page);
  check(await page.evaluate(() => BattleQuiz._g().hidden), '結果畫面的「挑戰隱藏魔王」直接開打');
  await page.close();

  console.log('\n## 版面（選課、隱藏魔王對戰、結果）');
  for (const vp of [{ width: 360, height: 640 }, { width: 412, height: 700 }, { width: 1920, height: 1080 }]) {
    const c2 = await mkCtx(browser, vp), p = await c2.newPage();
    await p.goto(B + 'battle.html?sheet=' + SID);
    await p.evaluate(([k, sid]) => localStorage.setItem(k, JSON.stringify({ books: { [sid + '|七上']: { unlocked: { L1: 'x', L2: 'x' }, badges: { L2: 'x' } } }, heroes: {} })), [HK, SID]);
    await open(p, 'L1');
    await p.click('.diff-btn[data-diff="extreme"]');
    const lay = await p.evaluate(() => {
      const W = document.documentElement.clientWidth, r = s => document.querySelector(s).getBoundingClientRect();
      const btns = [...document.querySelectorAll('.diff-btn')].map(b => b.getBoundingClientRect());
      return { over: document.documentElement.scrollWidth > W, btnsIn: btns.every(b => b.left >= 0 && b.right <= W && b.width >= 60 && b.height >= 44), hb: r('#hiddenBtn'), W,
        hero5: document.querySelectorAll('.hero-card').length };
    });
    check(!lay.over && lay.btnsIn && lay.hb.right <= lay.W && lay.hb.height >= 44 && lay.hero5 === 5, `${vp.width}×${vp.height} 選課：沒有橫向捲動、難度按鈕和隱藏魔王按鈕完整`);
    await p.screenshot({ path: `${SP}/hd-setup-${vp.width}.png`, fullPage: true });
    await p.click('#hiddenBtn'); await waitQ(p); await p.waitForTimeout(200);
    const bl = await p.evaluate(() => {
      const H = window.innerHeight, W = window.innerWidth, inV = s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= 0 && r.bottom <= H + 1 && r.left >= 0 && r.right <= W + 1 && r.height > 0; };
      const bt = document.querySelector('#battle');
      return { opts: [...document.querySelectorAll('.opt')].every(o => { const r = o.getBoundingClientRect(); return r.bottom <= H + 1 && r.top >= 0; }), timer: inV('#timerBar'), quit: inV('#quitBtn'), boss: inV('#bossSprite svg'), fit: bt.scrollHeight <= bt.clientHeight + 1 };
    });
    check(bl.opts && bl.timer && bl.quit && bl.boss && bl.fit, `${vp.width}×${vp.height} 隱藏魔王對戰：選項、計時條、離開、魔王都在畫面內 ` + JSON.stringify(bl));
    await p.screenshot({ path: `${SP}/hd-battle-${vp.width}.png` });
    // 加速提示也在畫面內
    await win(p);
    const rl = await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    check(rl, `${vp.width}×${vp.height} 結果畫面沒有橫向捲動`);
    await p.screenshot({ path: `${SP}/hd-result-${vp.width}.png`, fullPage: true });
    await c2.close();
  }

  console.log('\n## 舊機種：不支援 flex gap、拿掉新語法');
  {
    const c3 = await mkCtx(browser, { width: 360, height: 640 });
    await c3.route('**/battle.css', async route => {
      const r = await route.fetch(); let css = await r.text();
      css = css.replace(/[^;{}]*clamp\([^;{}]*;/g, '').replace(/[^;{}]*env\([^;{}]*;/g, '').replace(/(^|[;{\s])gap:[^;{}]*;/g, '$1');
      route.fulfill({ response: r, body: css });
    });
    const p = await c3.newPage();
    await p.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.documentElement.classList.add('no-flexgap')));
    await p.goto(B + 'battle.html?sheet=' + SID);
    await p.evaluate(([k, sid]) => localStorage.setItem(k, JSON.stringify({ books: { [sid + '|七上']: { unlocked: { L1: 'x' }, badges: { L1: 'x' } } }, heroes: {} })), [HK, SID]);
    await open(p, 'L1');
    const o = await p.evaluate(() => {
      const W = document.documentElement.clientWidth, btns = [...document.querySelectorAll('.diff-btn')].map(b => b.getBoundingClientRect());
      const slots = [...document.querySelectorAll('.badge-slot')].map(s => getComputedStyle(s).marginRight);
      const hi = document.querySelector('.hidden-img').getBoundingClientRect(), ht = document.querySelector('.hidden-text').getBoundingClientRect();
      return { W, over: document.documentElement.scrollWidth > W, btns: btns.every(b => b.width >= 60 && b.right <= W), slots, sep: ht.left - hi.right };
    });
    check(!o.over && o.btns && o.slots.every(m => m === '8px') && o.sep >= 8, '舊寫法：難度按鈕、徽章、隱藏魔王入口排得好 ' + JSON.stringify({ slots: o.slots, sep: o.sep }));
    await p.screenshot({ path: SP + '/hd-old-360.png', fullPage: true });
    await c3.close();
  }

  check(!errs.length, '沒有 JavaScript 錯誤' + (errs.length ? '：' + errs.join(' | ') : ''));
  console.log(`\n通過 ${ok}，失敗 ${bad}`);
  await browser.close();
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
