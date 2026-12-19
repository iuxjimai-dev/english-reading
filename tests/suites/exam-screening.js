// 會考單字本：快速篩選
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8768/';
const REPO = require('path').resolve(__dirname, '../..');
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const toCsv = rows => rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
let ok = 0, bad = 0; function check(c, m) { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } }

// 主題：食物 14 字（12 必背、2 進階，課本有 3 個）、動物 6 字、學校 12 字
const T = {
  食物: 'rice noodle bread soup salad pie cake candy juice tea cookie butter | caviar truffle',
  動物: 'dog cat bird fish duck pig',
  學校: 'desk chair book pen ruler eraser bag map clock board teacher class'
};
const rows = [['課次', '編號', '單字', '詞性', '中文', '必背', '備註', '例句', '例句翻譯']], ZH = {};
let n = 0;
Object.keys(T).forEach(t => { let adv = false, first = true; T[t].split(' ').forEach(w => {
  if (w === '|') { adv = true; return; }
  n++; ZH[w] = '中文' + n; rows.push([first ? t : '', n, w, 'n.', ZH[w], adv ? '' : '✓', '', '', '']); first = false;
}); });
const EXAM = toCsv(rows);
const W7 = toCsv([['課次', '編號', '單字', '詞性', '中文', '必背', '備註'], ['L1', '1', 'cake', 'n.', '蛋糕', '✓', ''], ['', '2', 'Juice', 'n.', '果汁', '✓', ''], ['', '3', 'butter', 'n.', '奶油', '✓', '']]);
const tabs = [['七上單字', '2', W7], ['會考單字', '3', EXAM]];
const html = `<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>${tabs.map(t => `items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>`;
async function sheetRoute(route) {
  const u = decodeURIComponent(route.request().url()); const h = { 'access-control-allow-origin': '*' };
  if (u.includes('/htmlview')) return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: html });
  const gid = (u.match(/gid=(\d+)/) || [])[1], nm = (u.match(/sheet=([^&]+)/) || [])[1];
  const t = tabs.find(x => x[1] === gid || x[0] === nm) || tabs[1];
  return route.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: t[2] });
}
function initMocks() {
  window.__spoken = [];
  const ss = window.speechSynthesis;
  if (ss) { ss.speak = u => { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 20); }; ss.cancel = () => {}; }
  window.__EXAM_TODAY = localStorage.getItem('__fakeToday') || '2026-12-11';
  try { if (navigator.storage) navigator.storage.persist = () => Promise.resolve(true); } catch (e) {}
}
const KEY = 'enReadingPractice.exam.v1';
async function newCtx(browser, o = {}) {
  const ctx = await browser.newContext({ viewport: o.viewport || { width: 412, height: 800 }, hasTouch: true, isMobile: true });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://docs.google.com/**', sheetRoute);
  await ctx.addInitScript(() => { if (!localStorage.getItem('__dev')) { localStorage.setItem('enReadingPractice.exam.device.v1', '{"a2hs":1}'); localStorage.setItem('__dev', '1'); } });
  if (o.store) await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem('__seeded')) { localStorage.setItem(k, v); localStorage.setItem('__seeded', '1'); } }, [KEY, o.store]);
  // 全站學習者（階段 2c）：會考單字本用學習者的名字、對應的紀錄。放了舊紀錄時，「我的學習」對應那份紀錄目前的學生（只在還沒有名單時）
  await ctx.addInitScript(([v, n]) => { const k = 'enReadingPractice.learners.v1'; if (localStorage.getItem(k)) return; let exam = null, name = n; try { const s = JSON.parse(v); if (s && s.cur && s.students[s.cur]) { exam = s.cur; name = s.students[s.cur].name; } } catch (e) { /* 沒有舊紀錄 */ } localStorage.setItem(k, JSON.stringify({ v: 1, last: 'me', ask: false, order: ['me'], list: { me: { name: name, created: '2026-12-01', exam: exam } } })); }, [o.store || '', o.learner || '小明']);
  await ctx.addInitScript(initMocks);
  return ctx;
}
async function openPage(ctx, url) {
  const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
  await page.goto(B + (url || 'exam.html?sheet=' + SID));
  return page;
}
const store = page => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), KEY);
// 這個分頁正在用的學生（全站學習者時，檔案裡的 cur 固定是「我的學習」那一份，所以看記憶體裡的）
const cur = page => page.evaluate(() => { const s = window.ExamApp && ExamApp._store(); return s && s.students[s.cur]; });
const txt = async (page, s) => (await page.textContent(s)).replace(/\s+/g, ' ').trim();
const vis = (page, s) => page.isVisible(s);
// 篩選作答：wrongSet 裡的字答錯
async function answerScreen(page, wrongSet = new Set()) {
  const seen = [];
  for (let i = 0; i < 300; i++) {
    if (await page.$('#stage .result-card')) return seen;
    const r = await page.evaluate(() => { const r = ExamApp._run(); return r && r.q && !r.locked ? { en: r.q.item.w.en, ans: r.q.answer, type: r.q.item.type } : null; });
    if (r) {
      seen.push(r);
      const opts = await page.$$eval('#qOpts .opt', b => b.map(x => x.textContent.trim()));
      const idx = wrongSet.has(r.en) ? opts.findIndex(t => t !== r.ans) : opts.indexOf(r.ans);
      await page.click(`#qOpts .opt[data-i="${idx}"]`);
    }
    await page.waitForTimeout(80);
  }
  return seen;
}

(async () => {
  // ================= Node =================
  global.CONFIG = require('vm').runInNewContext(require('fs').readFileSync(REPO + '/config.js', 'utf8') + ';CONFIG');
  const E = require(REPO + '/exam-core.js');
  const K = { parseWords: null };
  // 簡易 parse：跟畫面一樣的欄位
  const words = rows.slice(1).map(r => ({ en: r[2], pos: r[3], zh: r[4], must: !!r[5], lesson: '' }));
  let lesson = ''; rows.slice(1).forEach((r, i) => { if (r[0]) lesson = r[0]; words[i].lesson = lesson; });
  const tb = E.textbookSet([[{ en: 'cake' }, { en: 'Juice' }, { en: 'butter' }]]);
  const key = w => E.wordKey({ en: w, pos: 'n.' });
  const T0 = '2026-12-11';
  const fresh = adv => E.newStudent ? Object.assign(E.newStudent('測'), {}) : null;
  const mk = adv => { const st0 = { students: {} }; const id = E.addStudent ? null : null; const s = { name: '測', created: T0, last: '', set: { daily: 5, adv: false, spell: false, grade: 0, focus: '', method: 'quiz' }, w: {}, days: {}, stats: {}, weeks: {} }; s.set.adv = !!adv; return s; };

  console.log('\n## 抽題範圍');
  let s = mk(false);
  check(E.SCREEN_N === 10 && E.SCREEN_PASS === 9, '設定：10 題、答對 9 題');
  let L = E.topicLeft(s, words, '食物', tb);
  check(L.n === 12 && L.tb.length === 3, '基本字範圍：食物 12 個（課本字 3 個），不含進階字');
  let pk = E.screenPick(s, words, '食物', tb);
  check(pk.keys.length === 10 && pk.rest.length === 2, '抽 10 題，剩 2 個沒抽到');
  check(!pk.keys.concat(pk.rest).some(k => /caviar|truffle/.test(k)), '沒有進階字（caviar、truffle）');
  check(pk.keys.slice(0, 3).sort().join() === [key('butter'), key('cake'), key('juice')].sort().join(), '課本出現過的字優先抽（前 3 題：' + pk.keys.slice(0, 3).join('、') + '）');
  let s2 = mk(true);
  let pk2 = E.screenPick(s2, words, '食物', tb);
  check(pk2.keys.length + pk2.rest.length === 14 && pk2.keys.concat(pk2.rest).some(k => /caviar/.test(k)), '開了進階：範圍 14 個、含進階字');
  let pk3 = E.screenPick(s, words, '動物', tb);
  check(pk3.keys.length === 6 && !pk3.rest.length, '主題不足 10 個：6 個全部出');
  // 隨機：不同次順序不同（排除課本字）
  const orders = new Set(); for (let i = 0; i < 20; i++) orders.add(E.screenPick(s, words, '學校', tb).keys.join());
  check(orders.size > 1, '非課本字隨機抽');

  console.log('\n## 9 題門檻');
  check(E.screenPassed(9, 10) && E.screenPassed(10, 10) && !E.screenPassed(8, 10), '10 題：答對 9、10 過，8 不過');
  check(E.screenPassed(6, 6) && !E.screenPassed(5, 6) && !E.screenPassed(0, 0), '不足 10 題：全對才過（6/6 過、5/6 不過）');

  console.log('\n## 過關：剩下的字一併放入第 3 盒；答錯放錯題本');
  s = mk(false);
  pk = E.screenPick(s, words, '食物', tb);
  let res = {}; pk.keys.forEach((k, i) => { res[k] = i !== 9; if (res[k]) E.screenPass(s, k, T0); else E.screenMiss(s, k, T0); });
  let out = E.screenFinish(s, res, pk.rest, T0);
  check(out.right === 9 && out.total === 10 && out.pass && out.added === 2, '答對 9/10 → 過關、另外 2 個一起放入');
  check(pk.rest.every(k => s.w[k].b === 3 && s.w[k].due === '2026-12-18' && s.w[k].sc), '剩下的字：第 3 盒、7 天後（12/18）複習');
  check(pk.keys.slice(0, 9).every(k => s.w[k].b === 3 && E.status(s.w[k]) === 'learning'), '答對的字：第 3 盒，算已學過（不是熟記、不是已學會）');
  const miss = s.w[pk.keys[9]];
  check(miss.b === 1 && miss.st === 'r' && miss.x === 1 && miss.due === '2026-12-12' && E.bookKeys(s).includes(pk.keys[9]), '答錯的字：第 1 盒、錯題本、明天複習');
  check(E.statDay(s, T0).n === 0 && E.statDay(s, T0).sc === 11, '新學字數 0、快速篩選通過 11（答錯的不算通過）');
  check(E.topicLeft(s, words, '食物', tb).n === 0, '整個主題都學過了：不能再抽');
  // 不過關
  s = mk(false);
  pk = E.screenPick(s, words, '學校', tb); res = {};
  pk.keys.forEach((k, i) => { res[k] = i >= 2; if (res[k]) E.screenPass(s, k, T0); else E.screenMiss(s, k, T0); });
  out = E.screenFinish(s, res, pk.rest, T0);
  check(!out.pass && out.right === 8 && out.added === 0 && pk.rest.every(k => !s.w[k]), '答對 8/10 → 沒過，剩下 2 個照正常進度（沒放入）');
  // 重測
  pk = E.screenPick(s, words, '學校', tb);
  check(pk.keys.length === 2 && pk.keys.every(k => !s.w[k]), '重測：只抽還沒學的 2 個，已學過的不會再抽到');
  // 不足 10 題全對
  s = mk(false); pk = E.screenPick(s, words, '動物', tb); res = {}; pk.keys.forEach(k => { res[k] = true; E.screenPass(s, k, T0); });
  out = E.screenFinish(s, res, pk.rest, T0);
  check(out.pass && out.total === 6, '動物 6/6 全對 → 過關');

  console.log('\n## 「這個我會」與新字數');
  s = mk(false);
  let d = E.ensureDay(s, words, T0, tb);
  check(d.new.length === 5, '今天新字 5 個：' + d.new.join(' '));
  const k0 = d.new[0];
  E.learn(s, k0, T0);
  check(E.statDay(s, T0).n === 1, '學新字出現：新學字數 1');
  E.screenPass(s, k0, T0);
  check(E.statDay(s, T0).n === 0 && E.statDay(s, T0).sc === 1 && s.w[k0].b === 3, '「這個我會」答對：新學字數扣回 0、篩選 1、第 3 盒');
  const before = d.new.slice();
  const nk = E.swapNew(s, words, T0, tb, k0);
  check(nk && d.new.length === 5 && d.new.indexOf(k0) < 0 && d.new[0] === nk && before.indexOf(nk) < 0, '換一個新字（' + nk + '），今天新字數不變');
  // 已經學過的字再 screenPass 不會扣新字數
  const k1 = d.new[1]; E.learn(s, k1, T0); E.grade(s, k1, true, T0); const nBefore = E.statDay(s, T0).n; E.screenPass(s, k1, T0);
  check(E.statDay(s, T0).n === nBefore, '已經作答過的字不扣新學字數');
  // 篩選後整理今天新字
  s = mk(false); d = E.ensureDay(s, words, T0, tb);
  const firstNew = d.new.slice(); firstNew.forEach(k => E.screenPass(s, k, T0));
  E.screenCleanDay(s, words, T0, tb);
  check(d.new.length === 5 && d.new.every(k => !s.w[k]), '今天的新字被篩掉了：換成其他還沒學的字');

  console.log('\n## 只做快速篩選不算打卡');
  s = mk(false); d = E.ensureDay(s, words, T0, tb);
  // 範圍內全部篩掉：今天沒有新字、也沒有複習
  words.forEach(w => { if (w.must) E.screenPass(s, E.wordKey(w), T0); });
  E.screenCleanDay(s, words, T0, tb);
  check(d.new.length === 0 && d.rev.length === 0 && d.sc === 1, '今日任務被篩選拿光（新字 0、複習 0）');
  check(E.checkDone(d) === false && !d.done, '只做快速篩選：不算打卡');
  // 「這個我會」把最後一個字拿掉也一樣
  s = mk(false); d = E.ensureDay(s, words, T0, tb);
  const keep = d.new.slice();
  words.forEach(w => { const k = E.wordKey(w); if (w.must && keep.indexOf(k) < 0) s.w[k] = { b: 2, st: '', due: '2026-12-20', seen: '2026-12-01' }; });
  keep.forEach(k => { E.learn(s, k, T0); E.screenPass(s, k, T0); E.swapNew(s, words, T0, tb, k); });
  check(d.new.length === 0 && E.checkDone(d) === false, '新字全部按「這個我會」拿掉：不算打卡');
  // 有真的做今日任務就算
  s = mk(false); d = E.ensureDay(s, words, T0, tb);
  const k5 = d.new.slice(); E.screenPass(s, k5[0], T0); E.swapNew(s, words, T0, tb, k5[0]);
  d.new.forEach(k => E.addDone(d.nd, k));
  check(E.checkDone(d) === true, '其他新字學完：照常打卡');
  // 題數分開算
  s = mk(false); E.screenTally(s, T0); E.screenTally(s, T0); E.tally(s, T0, true);
  const ms2 = E.monthStats(s, '2026-12');
  check(ms2.sq === 2 && ms2.q === 1 && ms2.c === 1 && ms2.acc === 100, '快速篩選題數（2）不算進練習題數（1）和答對率');

  console.log('\n## 月成績單、會考倒數');
  s = mk(false);
  E.statDay(s, '2026-12-03').n = 4; E.statDay(s, '2026-12-03').sc = 20; E.statDay(s, '2026-11-20').sc = 5;
  const ms = E.monthStats(s, '2026-12');
  check(ms.n === 4 && ms.sc === 20 && E.monthStats(s, '2026-11').sc === 5, '月統計：新學字數 4、快速篩選通過 20 分開計算');
  s = mk(false); s.set.grade = 9;
  const sg0 = E.suggest(s, words, T0);
  pk = E.screenPick(s, words, '學校', tb); pk.keys.concat(pk.rest).forEach(k => E.screenPass(s, k, T0));
  const sg1 = E.suggest(s, words, T0);
  check(sg0 && sg1 && sg1.remain === sg0.remain - 12 && sg1.perDay <= sg0.perDay, '會考倒數用扣掉篩選後的剩餘字數：' + sg0.remain + ' → ' + sg1.remain + '，每天 ' + sg0.perDay + ' → ' + sg1.perDay);

  // ================= 畫面 =================
  const browser = await chromium.launch();
  {
    console.log('\n## 第一次使用的提示 → 從簡單的主題開始');
    const ctx = await newCtx(browser);
    const page = await openPage(ctx);
    await page.waitForSelector('#home:not([hidden])');
    check(await vis(page, '#screenAsk'), '第一次打開（用學習者的名字建立）後出現提示');
    check((await txt(page, '#screenAsk')).includes('你可能已經會很多字了！') && (await txt(page, '#screenAsk')).includes('要不要先花幾分鐘測一下？') && (await txt(page, '#screenYes')) === '好，從簡單的主題開始' && (await txt(page, '#screenNo')) === '先跳過', '提示文字和兩個按鈕');
    await page.click('#screenYes');
    await page.waitForSelector('#qOpts');
    let r = await page.evaluate(() => { const r = ExamApp._run(); return { kind: r.kind, n: r.totalN, title: document.querySelector('#pTitle').textContent, sub: document.querySelector('#pSub').textContent, types: r.queue.map(x => x.type) }; });
    check(r.kind === 'screen' && r.title === '快速篩選・食物' && r.n === 10 && r.sub === '第 1 / 10 題', '從第一個主題開始：快速篩選・食物，第 1 / 10 題');
    check(r.types.every(t => t === 'en2zh') && await page.$('.prompt .word'), '題型都是看英文選中文');
    check(!(await page.$('.timer, #timer')), '不計時');
    const first3 = await page.evaluate(() => ExamApp._run().words.slice(0, 3).map(w => w.en.toLowerCase()).sort().join());
    check(first3 === 'butter,cake,juice', '課本字先出（' + first3 + '）');
    const seen = await answerScreen(page, new Set());
    check(seen.length === 10, '答了 10 題（' + seen.length + '）'); if (seen.length !== 10) console.log(seen, await txt(page, '#stage'));
    check((await txt(page, '#stage')).includes('這個主題你大概都會了！之後複習時再確認') && (await txt(page, '#stage')).includes('另外 2 個'), '全對：顯示鼓勵和另外 2 個一起放入');
    let st = await cur(page);
    check(Object.keys(st.w).length === 12 && Object.values(st.w).every(x => x.b === 3 && x.sc), '食物 12 個都在第 3 盒');
    check(st.screenAsked === 1, '記住已經問過');
    check(await vis(page, '#scNext') && (await txt(page, '#scNext')).includes('動物'), '「測下一個主題（動物）」');
    await page.click('#scNext');
    await page.waitForSelector('#qOpts');
    check(await page.evaluate(() => ExamApp._run().totalN) === 6, '動物不足 10 個：6 題全出');
    await answerScreen(page, new Set(['dog']));
    check((await txt(page, '#stage')).includes('答對 5 / 6') && !(await txt(page, '#stage')).includes('大概都會了'), '動物 5/6：沒過關');
    st = await cur(page);
    check(st.w['dog|n.'].st === 'r' && st.w['dog|n.'].b === 1, 'dog 放進錯題本、第 1 盒');
    await page.click('#toHome');
    await page.waitForSelector('#home:not([hidden])');
    check(!(await vis(page, '#screenAsk')), '回到首頁：不再出現提示');
    const day = await page.evaluate(() => ExamApp._day());
    check(day.new.every(k => /desk|chair|book|pen|ruler|eraser|bag|map|clock|board|teacher|class|caviar|truffle/.test(k)) && day.new.length === 5, '今天的新字換成還沒篩過的字：' + day.new.join(' '));
    check((await txt(page, '#bookBox')).includes('1 個字'), '錯題本 1 個字');
    // 進度頁的主題按鈕
    await page.click('#examNav [data-go="progress"]');
    const btns = await page.$$eval('.tp-screen', l => l.map(b => b.textContent.replace(/\s+/g, ' ').trim()));
    check(btns.length === 1 && btns[0].includes('我可能都會了，測一下') && btns[0].includes('還沒學 12 個'), '只有還有沒學字的主題有按鈕（學校，還沒學 12 個）：' + btns.join(' | '));
    await page.click('.tp-screen');
    await page.waitForSelector('#qOpts');
    const sc = await page.evaluate(() => ExamApp._run().words.map(w => w.en));
    await answerScreen(page, new Set(sc.slice(0, 3)));
    check((await txt(page, '#stage')).includes('答對 7 / 10') && await vis(page, '#scAgain') && (await txt(page, '#scAgain')).includes('還沒學 2 個') && !(await page.$('#scNext')), '學校 7/10：可以再測剩下的 2 個（從主題列表進來沒有「下一個主題」）');
    await page.click('#scAgain'); await page.waitForSelector('#qOpts');
    const again = await page.evaluate(() => ExamApp._run().words.map(w => w.en));
    check(again.length === 2 && again.every(w => !sc.includes(w)), '重測只抽沒學過的 2 個：' + again.join('、'));
    await answerScreen(page);
    st = await cur(page);
    const sd = st.stats['2026-12-11'];
    check(sd.n === 0 && sd.sc === 12 + 5 + 7 + 2 && sd.sq === 28 && !sd.q && !sd.c, '今天：新學字數 0、快速篩選測了 ' + sd.sq + ' 題、通過 ' + sd.sc + ' 個，練習題數 0');
    check(!(await page.evaluate(() => ExamApp._day().done)) && !st.stats['2026-12-11'].ck, '只做快速篩選：今天還沒打卡');
    // 月成績單
    await page.click('#toHome'); await page.waitForSelector('#home:not([hidden])');
    await page.setViewportSize({ width: 360, height: 640 });
    await page.click('#reportBtn');
    const R = Object.fromEntries(await page.$$eval('#rpTable tbody tr', l => l.map(r => [...r.children].map(c => c.textContent.replace(/\s+/g, ' ').trim())).map(r => [r[0], r.slice(1)])));
    check(R['新學字數'][0] === '0個' && R['快速篩選'][0] === '測了 28 題通過 26 個字', '月成績單：新學字數 0、快速篩選「' + R['快速篩選'][0] + '」');
    check(R['快速篩選'][1] === '—', '上月沒有紀錄：—');
    check(R['練習題數'][0] === '0題' && R['答對率'][0] === '—', '練習題數、答對率不算快速篩選的題目（' + R['練習題數'][0] + '、' + R['答對率'][0] + '）');
    check(R['打卡天數'][0] === '0天', '只做快速篩選：沒有打卡');
    check(await page.$eval('#rpTable tr.rp-sc', r => r.firstElementChild.textContent) === '快速篩選', '另外一列「快速篩選」');
    check(!(await page.$('#rpTable tr.rp-sc .rp-up')), '快速篩選那列沒有進步箭頭');
    const fit = await page.evaluate(() => document.querySelector('.rp-card').getBoundingClientRect().bottom);
    check(fit <= 640, '360×640 放得下（底部 ' + Math.round(fit) + 'px）');
    await page.screenshot({ path: require('path').join(process.env.OUT || '.', 'sc-report-360.png') });
    check(!page.errs.length, '沒有程式錯誤 ' + page.errs.join(' | '));
    await ctx.close();
  }
  {
    console.log('\n## 先跳過');
    const ctx = await newCtx(browser);
    const page = await openPage(ctx);
    await page.waitForSelector('#screenAsk:not([hidden])');
    await page.setViewportSize({ width: 360, height: 640 });
    await page.screenshot({ path: require('path').join(process.env.OUT || '.', 'sc-ask-360.png') });
    await page.click('#screenNo');
    check(!(await vis(page, '#screenAsk')) && (await cur(page)).screenAsked === 1, '按「先跳過」：提示不見，記住了');
    await page.reload(); await page.waitForSelector('#home:not([hidden])');
    check(!(await vis(page, '#screenAsk')), '重新打開也不再出現');
    await page.click('#examNav [data-go="progress"]');
    check((await page.$$('.tp-screen')).length === 3, '進度頁三個主題都能測');
    await page.screenshot({ path: require('path').join(process.env.OUT || '.', 'sc-progress-360.png'), fullPage: true });
    console.log('\n## 學新字：「這個我會」');
    await page.click('#examNav [data-go="home"]');
    await page.click('#goBtn');
    await page.waitForSelector('#knowBtn');
    const w0 = await page.evaluate(() => ExamApp._run().group[0].en);
    const day0 = (await page.evaluate(() => ExamApp._day().new.slice()));
    await page.screenshot({ path: require('path').join(process.env.OUT || '.', 'sc-intro-360.png') });
    await page.click('#knowBtn');
    await page.waitForSelector('#qOpts');
    check((await txt(page, '.prompt .word')) === w0, '先出一題看英文選中文：' + w0);
    let opts = await page.$$eval('#qOpts .opt', b => b.map(x => x.textContent.trim()));
    const zh0 = ZH[w0];
    await page.click(`#qOpts .opt[data-i="${opts.indexOf(zh0)}"]`);
    await page.waitForFunction(w => document.querySelector('.big-word') && document.querySelector('.big-word').textContent !== w, w0);
    let st = await cur(page), day = await page.evaluate(() => ExamApp._day());
    const w1 = await page.evaluate(() => ExamApp._run().group[0].en);
    check(st.w[w0 + '|n.'].b === 3 && st.w[w0 + '|n.'].sc === 1, '答對：' + w0 + ' 放進第 3 盒');
    check(w1 !== w0 && day.new.length === day0.length && day.new.indexOf(w0 + '|n.') < 0 && day0.indexOf(w1 + '|n.') < 0, '換下一個新字（' + w1 + '），今天新字還是 ' + day.new.length + ' 個');
    check(st.stats['2026-12-11'].n === 1 && st.stats['2026-12-11'].sc === 1, '不算進今天的新字數（新學 1 = 新出現的 ' + w1 + '）');
    // 答錯
    await page.click('#knowBtn'); await page.waitForSelector('#qOpts');
    opts = await page.$$eval('#qOpts .opt', b => b.map(x => x.textContent.trim()));
    await page.click(`#qOpts .opt[data-i="${opts.findIndex(t => t !== ZH[w1])}"]`);
    await page.waitForSelector('#knowBack');
    check((await txt(page, '#qReveal')).includes('沒關係') && !(await page.$('#qReveal .bad, .red')), '答錯：溫和地顯示答案');
    await page.click('#knowBack');
    await page.waitForSelector('.big-word');
    st = await cur(page);
    check((await txt(page, '.big-word')) === w1 && !(await page.$('#knowBtn')) && st.w[w1 + '|n.'].b === 1 && st.w[w1 + '|n.'].st === '', '答錯：繼續學這個字（第 1 盒、不進錯題本、不再顯示「這個我會」）');
    // 繼續學完
    for (let i = 0; i < 60 && !(await page.$('#stage .result-card')); i++) {
      if (await vis(page, '#nextBtn')) await page.click('#nextBtn');
      else {
        const r = await page.evaluate(() => { const r = ExamApp._run(); return r && r.q && !r.locked ? r.q.answer : null; });
        if (r) { const o = await page.$$eval('#qOpts .opt', b => b.map(x => x.textContent.trim())); await page.click(`#qOpts .opt[data-i="${o.indexOf(r)}"]`); }
      }
      await page.waitForTimeout(120);
    }
    st = await cur(page);
    check(st.stats['2026-12-11'].n === 5 && st.stats['2026-12-11'].sc === 1, '學完：新學字數 5、快速篩選 1');
    check(st.stats['2026-12-11'].sq === 2 && st.stats['2026-12-11'].q === 5, '「這個我會」2 題算快速篩選，練習題數只算學新字的 5 題');
    check(st.stats['2026-12-11'].ck === 1, '完成今日任務：打卡');
    check(await page.evaluate(() => ExamApp._day().done), '新字學完：打卡成功');
    check(!page.errs.length, '沒有程式錯誤 ' + page.errs.join(' | '));
    await ctx.close();
  }
  {
    console.log('\n## 最後一個字按「這個我會」、沒有可換的新字');
    const ctx = await newCtx(browser);
    const page = await openPage(ctx);
    await page.waitForSelector('#screenAsk:not([hidden])'); await page.click('#screenNo');
    // 只剩 5 個新字：把其他的都標成學過
    await page.evaluate(() => { const s = ExamApp._store(); const st = s.students[s.cur], d = ExamApp._day(); Object.keys(ExamApp._data.byKey).forEach(k => { if (d.new.indexOf(k) < 0) st.w[k] = { b: 2, st: '', due: '2026-12-20', seen: '2026-12-01' }; }); });
    await page.click('#goBtn'); await page.waitForSelector('#knowBtn');
    for (let i = 0; i < 4; i++) await page.click('#nextBtn');
    const w4 = await page.evaluate(() => ExamApp._run().group[4].en);
    await page.click('#knowBtn'); await page.waitForSelector('#qOpts');
    const o = await page.$$eval('#qOpts .opt', b => b.map(x => x.textContent.trim()));
    await page.click(`#qOpts .opt[data-i="${o.indexOf(ZH[w4])}"]`);
    await page.waitForFunction(() => ExamApp._run().queue);
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => ({ n: ExamApp._run().totalN, day: ExamApp._day().new.length }));
    check(!(await page.evaluate(() => ExamApp._day().done)), '還沒學完前 4 個：不算打卡');
    check(r.n === 4 && r.day === 4, '沒有可換的字：直接開始練前面 4 個（今天新字 4 個）' + JSON.stringify(r));
    check(!page.errs.length, '沒有程式錯誤 ' + page.errs.join(' | '));
    await ctx.close();
  }
  {
    console.log('\n## 月成績單：本月、上月並排');
    const st = { name: '小美', created: '2026-10-01', last: '2026-12-11', screenAsked: 1, set: { daily: 5, adv: false, spell: false, grade: 0, focus: '', method: 'quiz' }, w: {}, days: {},
      stats: { '2026-12-02': { n: 5, q: 40, c: 30, ck: 1, m: 0, sc: 85, sq: 120 }, '2026-11-15': { n: 10, q: 20, c: 20, ck: 1, m: 0, sc: 30, sq: 50 } }, weeks: {} };
    const ctx = await newCtx(browser, { viewport: { width: 360, height: 640 }, store: JSON.stringify({ v: 1, cur: 's1', students: { s1: st } }) });
    const page = await openPage(ctx);
    await page.waitForSelector('#home:not([hidden])');
    await page.click('#reportBtn');
    const R = Object.fromEntries(await page.$$eval('#rpTable tbody tr', l => l.map(r => [...r.children].map(c => c.textContent.replace(/\s+/g, ' ').trim())).map(r => [r[0], r.slice(1)])));
    check(R['快速篩選'][0] === '測了 120 題通過 85 個字' && R['快速篩選'][1] === '測了 50 題通過 30 個字', '本月、上月並排：' + R['快速篩選'].join(' / '));
    check(R['練習題數'][0] === '40題' && R['答對率'][0] === '75%' && R['答對率'][1] === '100%', '練習題數 40、答對率 75% / 100%（不含篩選）');
    check(!(await page.$('#rpTable tr.rp-sc .rp-up')), '快速篩選比上月多，也沒有進步箭頭');
    const fit = await page.evaluate(() => document.querySelector('.rp-card').getBoundingClientRect().bottom);
    check(fit <= 640, '360×640 放得下（底部 ' + Math.round(fit) + 'px）');
    await page.screenshot({ path: require('path').join(process.env.OUT || '.', 'sc-report2-360.png') });
    await ctx.close();
  }
  {
    console.log('\n## 課堂模式');
    const ctx = await newCtx(browser);
    const page = await openPage(ctx, 'exam.html?sheet=' + SID + '&class=1');
    await page.waitForSelector('#home:not([hidden])');
    check(!(await vis(page, '#screenAsk')), '課堂模式不顯示第一次提示');
    await page.click('#examNav [data-go="progress"]'); await page.click('.tp-screen'); await page.waitForSelector('#qOpts');
    await answerScreen(page);
    check(!(await page.evaluate(k => localStorage.getItem(k), KEY)), '課堂模式測完不寫入紀錄');
    check(!page.errs.length, '沒有程式錯誤 ' + page.errs.join(' | '));
    await ctx.close();
  }
  await browser.close();
  console.log('\n通過 ' + ok + '，失敗 ' + bad);
  process.exit(bad ? 1 : 0);
})();
