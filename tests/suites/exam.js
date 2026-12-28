// 會考單字本（exam.html）＋ exam-core.js
const { chromium } = require('playwright');
const path = require('path');
const B = process.env.BASE || 'http://localhost:8768/';
const REPO = require('path').resolve(__dirname, '../..');
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const toCsv = rows => rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
let ok = 0, bad = 0; function check(c, m) { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } }

// ---------- 假資料 ----------
const TOPICS = {
  '家庭': 'father mother brother sister uncle aunt cousin baby child parent grandfather grandmother daughter son wife husband family nephew niece twin',
  '學校': 'school teacher student classroom desk chair pencil eraser ruler notebook library homework lesson exam science history music art math subject',
  '食物': 'apple banana orange bread rice noodle soup egg milk juice tea coffee cake cookie candy sugar salt butter cheese meat',
  '動物': 'dog cat bird fish horse cow pig sheep duck rabbit tiger lion monkey elephant bear snake frog mouse chicken whale'
};
const ZH = {};
const examRows = [['課次', '編號', '單字', '詞性', '中文', '必背', '備註', '例句', '例句翻譯']];
let n = 0;
Object.keys(TOPICS).forEach(t => TOPICS[t].split(' ').forEach((w, i) => {
  n++; ZH[w] = '中' + n;
  const ex = w === 'apple' ? ['I eat an apple every day.', '我每天吃一顆蘋果。'] : w === 'child' ? ['The child is happy.', ''] : ['', ''];
  examRows.push([i === 0 ? t : '', n, w, 'n.', ZH[w], i < 15 ? '✓' : '', '', ex[0], ex[1]]);
}));
examRows.push(['動物', 99, 'ghost', 'n.', '', '✓', '', '', '']);   // 沒有中文：不算
const EXAM = toCsv(examRows);
const W7 = toCsv([['課次', '編號', '單字', '詞性', '中文', '必背', '備註'],
  ['L1', '1', 'Apple', 'n.', '蘋果', '✓', ''], ['', '2', 'child (children)', 'n.', '小孩', '✓', ''], ['', '3', 'hello', 'int.', '哈囉', '✓', ''],
  ['L2', '1', 'tiger', 'n.', '老虎', '✓', ''], ['', '2', 'lion', 'n.', '獅子', '', ''], ['', '3', 'milk', 'n.', '牛奶', '✓', ''], ['', '4', 'egg', 'n.', '蛋', '✓', '']]);
const S7 = toCsv([['課次', '編號', '分類', '英文句子', '中文翻譯', '小提醒'], ['L1', '1', 'Dialogue', 'I like apples.', '我喜歡蘋果。', '']]);
const tabs = [['七上', '1', S7], ['七上單字', '2', W7], ['會考單字', '3', EXAM]];
const html = `<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>${tabs.map(t => `items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>`;
async function sheetRoute(route) {
  const u = decodeURIComponent(route.request().url()); const h = { 'access-control-allow-origin': '*' };
  if (u.includes('/htmlview')) return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: html });
  const gid = (u.match(/gid=(\d+)/) || [])[1], nm = (u.match(/sheet=([^&]+)/) || [])[1];
  const t = tabs.find(x => x[1] === gid || x[0] === nm) || tabs[0];
  return route.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: t[2] });
}
function initMocks() {
  window.__spoken = [];
  const ss = window.speechSynthesis;
  if (ss) { ss.speak = u => { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 20); }; ss.cancel = () => {}; }
  window.__EXAM_TODAY = localStorage.getItem('__fakeToday') || '2026-12-11';
  window.__persistCalls = 0;
  try { if (navigator.storage) navigator.storage.persist = () => { window.__persistCalls++; return Promise.resolve(true); }; } catch (e) {}
}
async function newCtx(browser, o = {}) {
  const ctx = await browser.newContext({ viewport: o.viewport || { width: 412, height: 800 }, hasTouch: true, isMobile: !o.desktop, userAgent: o.ua });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://docs.google.com/**', sheetRoute);
  await ctx.addInitScript(initMocks);
  // 全站學習者（階段 2c）：會考單字本用學習者的名字，不另外問名字。這裡先把「我的學習」叫做小明（只在還沒有名單時）
  await ctx.addInitScript(n => { const k = 'enReadingPractice.learners.v1'; if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ v: 1, last: 'me', ask: false, order: ['me'], list: { me: { name: n, created: '2026-12-01', exam: null } } })); }, o.learner || '小明');
  if (o.init) await ctx.addInitScript(o.init);
  return ctx;
}
async function openPage(ctx, url) {
  const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
  await page.goto(B + url);
  return page;
}
const URL0 = 'exam.html?sheet=' + SID;
const KEY = 'enReadingPractice.exam.v1';
const store = page => page.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), KEY);
// 這個分頁正在用的學生（全站學習者時，檔案裡的 cur 固定是「我的學習」那一份，所以看記憶體裡的）
const cur = page => page.evaluate(() => { const s = window.ExamApp && ExamApp._store(); return s && s.students[s.cur]; });
async function setDay(page, d) { await page.evaluate(d => localStorage.setItem('__fakeToday', d), d); await page.reload(); await page.waitForSelector('#home:not([hidden]), #who:not([hidden])'); }
const txt = async (page, s) => (await page.textContent(s)).replace(/\s+/g, ' ').trim();
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B06}\u{2194}-\u{21FF}\u{FE0F}]/u;
async function noEmoji(page) {
  return page.evaluate(src => {
    const re = new RegExp(src, 'u'); const out = [];
    document.querySelectorAll('body *').forEach(el => {
      if (el.closest('script,style')) return;
      for (const n of el.childNodes) if (n.nodeType === 3 && re.test(n.textContent)) out.push(n.textContent.trim());
      ['title', 'aria-label', 'placeholder'].forEach(a => { const v = el.getAttribute(a); if (v && re.test(v)) out.push(v); });
    });
    return out;
  }, EMOJI.source);
}
// 一路做到結果畫面。wrong：第一次要答錯（按還不熟）的英文
async function drive(page, wrong = []) {
  const missed = new Set();
  for (let step = 0; step < 400; step++) {
    const s = await page.evaluate(() => {
      const r = ExamApp._run(), vis = id => { const e = document.querySelector(id); return !!e && !e.hidden && e.offsetParent !== null; };
      return {
        result: !!document.querySelector('#stage .result-card'), next: vis('#nextBtn'), reveal: vis('#reveal'), got: vis('#gotIt'),
        quiz: !!document.querySelector('#qOpts') && r && !r.locked, slots: !!document.querySelector('#slots') && r && r.sp && !r.sp.locked,
        en: r && r.queue && r.queue[0] && r.queue[0].w.en, type: r && r.queue && r.queue[0] && r.queue[0].type, ans: r && r.q && r.q.answer, sp: r && r.sp && { en: r.sp.w.en, blanks: r.sp.blanks, bank: r.sp.bank }
      };
    });
    if (s.result) return true;
    const miss = s.en && wrong.includes(s.en) && !missed.has(s.en);
    if (s.next) await page.click('#nextBtn');
    else if (s.reveal) await page.click('#reveal');
    else if (s.got) { if (miss) missed.add(s.en); await page.click(miss ? '#notYet' : '#gotIt'); }
    else if (s.quiz) {
      if (s.type === 'listen') await page.waitForFunction(en => window.__spoken[window.__spoken.length - 1] === en, s.en, { timeout: 2000 }).catch(() => {});
      const opts = await page.$$eval('#qOpts .opt', b => b.map(x => x.textContent.trim()));
      const i = miss ? opts.findIndex(t => t !== s.ans) : opts.indexOf(s.ans);
      if (miss) missed.add(s.en);
      await page.click(`#qOpts .opt[data-i="${i}"]`);
    } else if (s.slots) {
      const used = new Set();
      for (const p of s.sp.blanks) { const t = s.sp.bank.findIndex((c, i) => !used.has(i) && c.toLowerCase() === s.sp.en[p].toLowerCase()); used.add(t); await page.click(`#bank .tile[data-t="${t}"]`); }
    }
    await page.waitForTimeout(40);
  }
  return false;
}

(async () => {
  // ================= Node：規則本身 =================
  console.log('\n## exam-core（Node）');
  global.CONFIG = require('vm').runInNewContext(require('fs').readFileSync(REPO + '/config.js', 'utf8') + ';CONFIG');
  const E = require(REPO + '/exam-core.js');
  {
    const stu = E.current((() => { const s = E.emptyStore(); E.addStudent(s, 'A', '2026-12-01'); return s; })());
    const k = 'x|n.'; const t0 = '2026-12-01';
    E.learn(stu, k, t0);
    check(stu.w[k].b === 1 && stu.w[k].due === '2026-12-02', '學過：第 1 盒，明天複習');
    const seq = []; let d = t0;
    for (let i = 0; i < 6; i++) { d = stu.w[k].due; E.grade(stu, k, true, d); seq.push(stu.w[k].b + ':' + E.diffDays(d, stu.w[k].due)); }
    check(seq.join(' ') === '2:2 3:4 4:7 5:15 6:30 6:30', '答對一路升盒，間隔 1→2→4→7→15→30 天：' + seq.join(' '));
    check(stu.w[k].m === 1 && E.starsOf(stu.w[k]) === 4, '第 6 盒再答對＝真正熟記（4 顆星）');
    check(stu.w[k].st === 'k' && E.status(stu.w[k]) === 'known', '第 4 盒以上算已學會');
    E.grade(stu, k, false, '2027-03-01');
    check(stu.w[k].b === 1 && stu.w[k].st === 'r' && stu.w[k].due === '2027-03-02' && !stu.w[k].m, '答錯：回第 1 盒、需複習、明天再來');
    E.mark(stu, k, 'known', '2027-03-01');
    check(stu.w[k].b === 3 && stu.w[k].st === 'k' && stu.w[k].due === '2027-03-08', '自己標已學會：第 3 盒，7 天後複習');
    E.grade(stu, k, false, '2027-03-08');
    check(E.status(stu.w[k]) === 'review', '標已學會的字答錯會變回需複習');
    E.mark(stu, k, 'review', '2027-03-08'); check(stu.w[k].st === 'r' && stu.w[k].due === '2027-03-08', '標需複習：今天就排複習');
    E.mark(stu, k, 'none', '2027-03-08'); check(E.status(stu.w[k]) === 'learning', '兩個都不選：回到學習中');
    // 課本比對
    const tb = E.textbookSet([[{ en: 'Apple' }, { en: 'child (children)' }, { en: 'year(s) old' }, { en: 'autumn / fall' }]]);
    check(E.inTextbook({ en: 'apple' }, tb) && E.inTextbook({ en: 'child' }, tb) && E.inTextbook({ en: 'fall' }, tb) && E.inTextbook({ en: 'year old' }, tb) && !E.inTextbook({ en: 'children' }, tb) && !E.inTextbook({ en: 'banana' }, tb),
      '課本比對：大小寫、括號、斜線都忽略（Apple、child (children)、autumn / fall、year(s) old）');
    // 每天新字不重複＋積太多先暫停
    const words = []; for (let i = 0; i < 200; i++) words.push({ en: 'w' + String.fromCharCode(97 + i % 26) + i, pos: 'n.', zh: 'z' + i, lesson: 'T' + Math.floor(i / 50), must: i < 150 });
    const s2 = E.current((() => { const s = E.emptyStore(); E.addStudent(s, 'B', '2026-12-01'); return s; })());
    s2.set.daily = 20;
    let day = '2026-12-01', allNew = [], maxRev = 0, paused = false;
    for (let i = 0; i < 12; i++) {
      const d = E.ensureDay(s2, words, day, {});
      d.new.forEach(kk => { E.learn(s2, kk, day); allNew.push(kk); });
      maxRev = Math.max(maxRev, d.rev.length); if (d.pause) paused = true;
      d.rev.forEach(kk => E.grade(s2, kk, i % 3 !== 0, day));   // 每三天全部答錯一次，製造積壓
      day = E.addDays(day, 1);
    }
    check(allNew.length === new Set(allNew).size, '連續 12 天，新字沒有重複（' + allNew.length + ' 個）');
    check(allNew.every(kk => words.find(w => E.wordKey(w) === kk).must), '預設只學基本字（必背）');
    check(maxRev <= 30, '每天複習最多 30 個（最多 ' + maxRev + '）');
    const s3 = E.current((() => { const s = E.emptyStore(); E.addStudent(s, 'C', '2026-12-01'); return s; })());
    words.slice(0, 40).forEach((w, i) => { s3.w[E.wordKey(w)] = { b: 2, st: '', due: E.addDays('2026-12-01', -(i % 5)), seen: '2026-11-20' }; });
    s3.last = '2026-11-30';
    const d3 = E.ensureDay(s3, words, '2026-12-01', {});
    check(d3.pause && d3.rev.length === 30 && d3.new.length === 0, '待複習 40 個（>30）：今天複習 30 個、暫停新字');
    check(E.diffDays(s3.w[d3.rev[0]].due, '2026-12-01') === 4 && E.diffDays(s3.w[d3.rev[29]].due, '2026-12-01') <= 1, '到期最久的先複習');
    // 換日、打卡、連續
    const s4 = E.current((() => { const s = E.emptyStore(); E.addStudent(s, 'D', '2026-12-01'); return s; })());
    ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05', '2026-12-06'].forEach(dd => { s4.days[dd] = { rev: [], new: [], rd: [], nd: [], done: true }; });
    s4.days['2026-12-07'] = { rev: ['a'], new: [], rd: [], nd: [], done: false };
    check(E.streak(s4, '2026-12-07') === 2 && E.longest(s4) === 3, '連續打卡：今天還沒做完＝算到昨天 2 天；最長 3 天');
    check(!E.broken(s4, '2026-12-07') && E.broken(s4, '2026-12-09'), '昨天沒打卡才算中斷');
    s4.last = '2026-12-07';
    const d9 = E.ensureDay(s4, words, '2026-12-10', {});
    check(d9.missed === 2 && d9.comeback, '隔了 2 天沒來：回來模式');
    const g9 = { set: { grade: 9, adv: false }, w: {} };
    check(E.examDate(9, '2026-12-11') === '2027-05-15' && E.examDate(8, '2026-12-11') === '2028-05-13' && E.examDate(7, '2026-12-11') === '2029-05-19', '每一屆的會考日期：九年級 2027-05-15、八年級 2028-05-13、七年級 2029-05-19');
    check(E.examDate(9, '2027-07-31') === '2027-05-15' && E.examDate(9, '2027-08-01') === '2028-05-13', '8 月起算新學年（2027 年 8 月的九年級考 2028）');
    check(E.examDate(7, '2028-09-01') === '2031-05-15', '沒列到的年份用 5 月 15 日估算');
    let sg = E.suggest(g9, words, '2027-03-31');
    check(sg.target === '2027-04-15' && sg.tleft === 15 && sg.left === 45 && sg.phase === 'learn' && sg.perDay === 10, '用背完目標日算：150 字、離目標日（會考前 30 天，4/15）15 天 → 每天 10 個（不是用離會考的 45 天）');
    sg = E.suggest(g9, words, '2027-04-15');
    check(sg.phase === 'final' && sg.perDay === 0 && sg.left === 30, '目標日當天起：總複習階段，不再建議新字數');
    const g9r = { set: { grade: 9, adv: false }, w: { 'a|n.': { b: 1, st: 'r' }, 'b|n.': { b: 1, st: 'r' }, 'c|n.': { b: 3, st: 'k' } } };
    check(E.suggest(g9r, words, '2027-05-01').review === 2, '總複習階段算出需複習的字數（2 個）');
    check(E.suggest(g9, words, '2027-05-15').phase === 'over', '會考當天以後：會考加油');
    check(E.suggest(g9, words.concat([{ en: 'nozh', pos: 'n.', zh: '', lesson: 'T0', must: true }]).filter(w => w.zh), '2027-03-31').remain === 150, '只算有中文的字');
  }

  const browser = await chromium.launch();

  // ================= 第一次打開 =================
  console.log('\n## 第一次打開：用學習者的名字直接建立、加入主畫面教學');
  const ctx = await newCtx(browser);
  let page = await openPage(ctx, URL0);
  await page.waitForSelector('#home:not([hidden])');
  check(await page.isHidden('#who'), '這支手機沒有會考紀錄：不另外問名字，用學習者「小明」直接建立（全站學習者）');
  check(await page.isHidden('#inappBar'), '一般瀏覽器沒有內建瀏覽器提醒');
  { const L = await page.evaluate(() => JSON.parse(localStorage.getItem('enReadingPractice.learners.v1'))), S0 = await store(page);
    check(L.list.me.exam && S0.students[L.list.me.exam].name === '小明' && S0.cur === L.list.me.exam, '建立的紀錄對應給「我的學習（小明）」'); }
  check(await page.isVisible('#a2hs'), '第一次使用：出現「加入主畫面」教學');
  check((await txt(page, '#a2hs')).includes('分享') && (await txt(page, '#a2hs')).includes('加入主畫面') && (await txt(page, '#a2hs')).includes('加到主畫面'), '教學有 iPhone（分享→加入主畫面）和安卓（選單→加到主畫面）');
  await page.click('#a2hsOk');
  check(await page.isHidden('#a2hs'), '按「知道了」關掉');
  check(await page.evaluate(() => window.__persistCalls) === 1, '有呼叫 navigator.storage.persist()');
  check((await txt(page, '#whoName')) === '小明' && await page.isVisible('#whoBtn'), '上方顯示目前的學生：小明');
  check((await txt(page, '#dayTitle')) === '第 1 天・12月11日週五', '標題：' + await txt(page, '#dayTitle'));
  check((await txt(page, '#planLine')) === '今天：複習 0 個・新字 5 個・已完成 0/5', '今日任務：' + await txt(page, '#planLine'));
  let st = await cur(page);
  const day1 = st.days['2026-12-11'].new.map(k => k.split('|')[0]);
  check(day1.join() === 'child,apple,egg,milk,tiger', '新字先學課本出現過的（照試算表順序）：' + day1.join('、'));
  check(await page.evaluate(() => ExamApp._data.words.length) === 80, '沒有中文的字不算（80 個）');
  check(await page.$$eval('#methodSeg button[aria-pressed="true"]', b => b.map(x => x.dataset.v).join()) === 'quiz', '預設練習方式：小測驗');
  check((await txt(page, '#homeStats')).includes('60還沒學'), '總進度：還沒學 60（基本 1200 範圍）');

  // ================= 第 1 天：學新字 → 打卡 =================
  console.log('\n## 第 1 天：學新字（小測驗）→ 打卡');
  await page.click('#goBtn');
  await page.waitForSelector('.learn-card.intro');
  check(await page.evaluate(() => document.body.classList.contains('in-practice')), '練習畫面釘住');
  await page.waitForFunction(() => window.__spoken.filter(t => t === 'child').length >= 2, null, { timeout: 4000 }).catch(() => {});
  check(await page.evaluate(() => window.__spoken.filter(t => t === 'child').length) === 2, '新字自動念兩次');
  check((await txt(page, '.learn-card')).includes('The child is happy.'), '有例句就顯示例句');
  check(!(await page.$('#exBtn .ex-zh')), '例句翻譯空白就不顯示');
  await page.click('#nextBtn');
  await page.waitForFunction(() => document.querySelector('.big-word').textContent === 'apple');
  check((await txt(page, '#exBtn')).includes('我每天吃一顆蘋果。'), 'apple 的例句和翻譯');
  check((await cur(page)).w['child|n.'].b === 1, '看過就算學過（child 進第 1 盒）');
  const ok1 = await drive(page, ['egg']);
  check(ok1, '一組做完到結果畫面');
  check((await txt(page, '#stage')).includes('打卡成功') && (await txt(page, '#stage')).includes('連續打卡 1 天'), '完成今天任務：打卡成功、連續 1 天');
  const qTypes = await page.evaluate(() => window.__spoken.length);
  const spk = await page.evaluate(() => window.__spoken.filter(t => t.trim()));
  check(['child','apple','egg','milk','tiger'].every(w => spk.includes(w)), '小測驗有念英文（' + spk.length + '）：' + spk.join(','));
  st = await cur(page);
  check(st.days['2026-12-11'].done && st.days['2026-12-11'].nd.length === 5, '今天紀錄：完成');
  check(st.w['egg|n.'].b === 1 && st.w['apple|n.'].b === 1, '學新字不改盒子（明天第一次複習）');
  await page.click('#toHome');
  await page.waitForSelector('#home:not([hidden])');
  check((await txt(page, '#planLine')).includes('已完成 5/5') && (await txt(page, '#goBtn')).includes('完成'), '首頁：已完成 5/5');
  check(await page.isVisible('#nightBtn') && (await txt(page, '#nightBtn')).includes('0/5'), '新字學完出現「睡前再看一次 0/5」');
  check(await page.$eval('#calendar .cal-d[data-date="2026-12-11"]', e => e.classList.contains('on')), '月曆 11 日有打卡記號');
  check((await txt(page, '#streakN')) === '1' && (await txt(page, '#bestN')) === '1', '連續 1 天、最長 1 天');
  check(await page.isVisible('#moreNewBtn'), '做完可以「再學 5 個新字」');

  console.log('\n## 睡前再看一次');
  await page.click('#nightBtn');
  await page.waitForSelector('#flash');
  check((await txt(page, '#pSub')).includes('0 / 5'), '睡前：閃卡、進度 0 / 5');
  await page.click('#gotIt'); await page.click('#gotIt');
  check((await txt(page, '#pSub')).includes('2 / 5'), '看了 2 張：2 / 5');
  await page.click('#quitBtn');
  await page.waitForSelector('#home:not([hidden])');
  check((await txt(page, '#nightBtn')).includes('2/5'), '先休息回首頁：睡前 2/5');
  check((await cur(page)).w['apple|n.'].b === 1, '睡前複習不改盒子');

  // ================= 第 2 天 =================
  console.log('\n## 第 2 天：複習（自測）＋新字（閃卡）');
  await setDay(page, '2026-12-12');
  check(await page.isHidden('#a2hs'), '加入主畫面教學只出現一次');
  check((await txt(page, '#dayTitle')) === '第 2 天・12月12日週六', '標題：' + await txt(page, '#dayTitle'));
  check((await txt(page, '#planLine')) === '今天：複習 5 個・新字 5 個・已完成 0/10', '今日任務：' + await txt(page, '#planLine'));
  st = await cur(page);
  const day2 = st.days['2026-12-12'].new.map(k => k.split('|')[0]);
  check(day2.join() === 'lion,father,mother,brother,sister', '第 2 天新字：' + day2.join('、'));
  check(!day2.some(w => day1.includes(w)), '和第 1 天沒有重複');
  check((await txt(page, '#goBtn')).includes('開始複習'), '先複習再學新字');
  await page.click('#methodSeg [data-v="self"]');
  await page.click('#goBtn');
  await page.waitForSelector('#reveal');
  // 複習的順序每次打亂：看第一個出現的字是哪一個（要是第 1 天學過的字）
  const firstRev = (await page.textContent('.big-word')).trim();
  check(await page.isHidden('#selfAns') && day1.includes(firstRev), '自測：只顯示英文，中文藏起來（第一個是 ' + firstRev + '）');
  await page.waitForFunction((w) => window.__spoken.includes(w), firstRev);
  check(true, '自測自動念英文');
  await page.click('#reveal');
  check(await page.isVisible('#selfAns') && (await txt(page, '#selfAns')).includes(ZH[firstRev]), '點一下才看到中文和例句');
  await page.click('#notYet');
  await drive(page, []);
  check((await txt(page, '#stage')).includes('接著學新字'), '複習完：可以接著學新字');
  st = await cur(page);
  const kFirst = Object.keys(st.w).find(k => k.split('|')[0] === firstRev);
  const kOther = Object.keys(st.w).find(k => day1.includes(k.split('|')[0]) && k !== kFirst);
  check(st.w[kFirst].b === 1 && st.w[kFirst].st === 'r' && st.w[kFirst].due === '2026-12-13', '自測「還不熟」：回第 1 盒、需複習');
  check(st.w[kOther].b === 2 && st.w[kOther].due === '2026-12-14', '自測「我答對了」：第 2 盒、2 天後');
  await page.click('#toNew');
  await page.waitForSelector('.learn-card.intro');
  // 閃卡（設定成 cards）
  await page.evaluate(() => { ExamApp._run().method = 'cards'; });
  const ok2 = await drive(page, ['father']);
  check(ok2 && (await txt(page, '#stage')).includes('連續打卡 2 天'), '第 2 天打卡：連續 2 天');

  console.log('\n## 換日：中斷、回來');
  await setDay(page, '2026-12-14');
  check((await txt(page, '#welcome')).includes('歡迎回來！今天再開始一次'), '中斷一天：' + await txt(page, '#welcome'));
  check((await txt(page, '#streakN')) === '0' && (await txt(page, '#bestN')) === '2', '連續歸零、最長紀錄 2');
  await setDay(page, '2026-12-20');
  st = await cur(page);
  check((await txt(page, '#welcome')).includes('已經 5 天沒來囉，今天先複習 5 個就好'), '好幾天沒來：' + await txt(page, '#welcome'));
  check(st.days['2026-12-20'].rev.length === 5 && st.days['2026-12-20'].new.length === 0, '回來那天：只複習 5 個、沒有新字');
  await drive(page).catch(() => {});

  // ================= 單字表 =================
  console.log('\n## 單字表：已學會／需複習');
  await page.click('#examNav [data-go="list"]');
  check((await txt(page, '#lCount')).startsWith('共 60 個字'), '單字表（基本字）：' + await txt(page, '#lCount'));
  const row = '#wordList li[data-k="banana|n."]';
  await page.click(row + ' [data-mark="known"]');
  st = await cur(page);
  check(st.w['banana|n.'].b === 3 && st.w['banana|n.'].st === 'k' && st.w['banana|n.'].due === '2026-12-27', '標已學會：第 3 盒、7 天後複習');
  await page.click(row + ' [data-mark="review"]');
  check(await page.$eval(row + ' [data-mark="review"]', b => b.getAttribute('aria-pressed')) === 'true' && await page.$eval(row + ' [data-mark="known"]', b => b.getAttribute('aria-pressed')) === 'false', '已學會、需複習互斥');
  await page.click(row + ' [data-mark="review"]');
  check(await page.$$eval(row + ' [aria-pressed="true"]', b => b.length) === 0, '可以兩個都不選');
  await page.click(row + ' [data-mark="review"]');
  await page.click('#lFilter [data-v="review"]');
  const revList = await page.$$eval('#wordList li[data-k]', l => l.map(x => x.dataset.k.split('|')[0]));
  check(revList.includes('banana') && revList.includes(firstRev), '篩選需複習：' + revList.join('、'));
  await page.selectOption('#lTopic', '食物');
  const food = await page.evaluate(() => ExamApp._data.words.filter(w => w.lesson === '食物').map(w => w.en));
  const wantFood = ['banana', firstRev].filter((w, i, a) => food.includes(w) && a.indexOf(w) === i).sort().join();
  const gotFood = (await page.$$eval('#wordList li[data-k]', l => l.map(x => x.dataset.k.split('|')[0]))).sort().join();
  check(gotFood === wantFood, '主題＋需複習：' + gotFood);

  // ================= 進度 =================
  console.log('\n## 進度頁');
  await page.click('#examNav [data-go="progress"]');
  check(/\d+已學會.*\d+學習中.*\d+還沒學/.test(await txt(page, '#progStats')), '已學會／學習中／還沒學：' + await txt(page, '#progStats'));
  check((await txt(page, '#tbLine')).startsWith('課本學過的字：已學會 0/6'), await txt(page, '#tbLine'));
  check(await page.$$eval('#weekBox .wk', x => x.length) === 7, '未來 7 天複習數');
  check(await page.$$eval('#topicBars .tp', x => x.length) === 4, '每個主題一條進度條');

  // ================= 設定 =================
  console.log('\n## 設定：每日新字、進階、會考倒數');
  await page.click('#examNav [data-go="settings"]');
  check(await page.$$eval('#sDaily button', b => b.map(x => x.dataset.v).join()) === '5,10,15,20', '每天新字 5/10/15/20');
  await page.click('#sGrade [data-v="9"]');
  check(/距離會考還有 146 天・建議 4 月 15 日 前背完 ?每天背 1 個字，就能在目標日前把基本 1200 字背完/.test(await txt(page, '#sSuggest')), await txt(page, '#sSuggest'));
  check((await txt(page, '#sSuggest')).includes('會考日期：2027-05-15'), '設定顯示會考日期');
  await page.click('#examNav [data-go="home"]');
  check((await txt(page, '#suggestLine')).startsWith('距離會考還有 146 天・建議 4 月 15 日 前背完'), '首頁同時顯示會考和背完目標日：' + await txt(page, '#suggestLine'));
  await page.evaluate(() => { window.__EXAM_TODAY = '2027-04-20'; });
  await page.click('#examNav [data-go="settings"]'); await page.click('#examNav [data-go="home"]');
  const fin = await txt(page, '#suggestLine');
  check(fin.includes('距離會考還有 25 天') && fin.includes('進入總複習階段') && !fin.includes('每天背'), '過了目標日：' + fin);
  if (fin.includes('看錯題本')) { await page.click('#suggestLine .go-review'); check(await page.isVisible('#list') && await page.$eval('#lFilter [data-v="review"]', b => b.getAttribute('aria-pressed')) === 'true', '「看需複習的字」打開單字表的需複習'); }
  await page.evaluate(() => { window.__EXAM_TODAY = '2026-12-20'; });
  await page.click('#examNav [data-go="settings"]');
  await page.check('#sAdv');
  await page.click('#examNav [data-go="list"]');
  await page.selectOption('#lTopic', ''); await page.click('#lFilter [data-v="all"]');
  check((await txt(page, '#lCount')).startsWith('共 80 個字'), '加學進階：80 個字');
  await page.click('#examNav [data-go="settings"]'); await page.uncheck('#sAdv');
  await page.click('#sDaily [data-v="10"]');
  check((await cur(page)).set.daily === 10, '改成每天 10 個');

  // ================= 多位學生 =================
  console.log('\n## 一支手機多位學生');
  const before = JSON.stringify((await cur(page)).w);
  await page.click('#whoBtn');
  await page.waitForSelector('#lrPanel');
  check((await txt(page, '#lrPanel')).includes('小明'), '按上方的名字：打開學習者面板，有小明');
  await page.fill('#lrNew', '小華');
  await Promise.all([page.waitForNavigation(), page.click('.lr-addbtn')]);
  await page.waitForSelector('#home:not([hidden])');
  check((await txt(page, '#whoName')) === '小華' && (await txt(page, '#dayTitle')).startsWith('第 1 天'), '小華從第 1 天開始');
  st = await cur(page);
  check(Object.keys(st.w).length === 0 && st.days['2026-12-20'].new.map(k => k.split('|')[0]).join() === 'child,apple,egg,milk,tiger', '小華的進度是空的、新字從頭開始');
  const huaId = await page.evaluate(() => ExamApp._store().cur);
  // 小華刪除自己的會考紀錄（設定最下面，要確認兩次）
  await page.click('#examNav [data-go="settings"]');
  await page.click('#sDelMine');
  check(await page.isVisible('#cmDialog') && (await txt(page, '#cmDialog')).includes('小華') && (await txt(page, '#cmDialog')).includes('不能復原'), '刪除要先確認，說明不能復原');
  await page.click('#cmDialog .cm-cancel');
  check(Object.keys((await store(page)).students).length === 2, '按取消：沒刪');
  await page.click('#sDelMine'); await page.click('#cmDialog .cm-ok');
  check((await txt(page, '#cmDialog')).includes('再確認一次'), '要確認第二次');
  await Promise.all([page.waitForNavigation(), page.click('#cmDialog .cm-ok')]);
  await page.waitForSelector('#home:not([hidden])');
  { const S1 = await store(page);
    check(!S1.students[huaId] && Object.keys(S1.students).some(k => S1.students[k].name === '小明' && JSON.stringify(S1.students[k].w) === before), '確定後只刪掉小華那一份，小明的紀錄還在；小華重新打開時從新的一份開始'); }
  await page.click('#whoBtn'); await page.waitForSelector('#lrPanel');
  await Promise.all([page.waitForNavigation(), page.click('.lr-pick:has-text("小明")')]);
  await page.waitForSelector('#home:not([hidden])');
  check(JSON.stringify((await cur(page)).w) === before && (await txt(page, '#whoName')) === '小明', '換回小明：進度不變');
  check(page.errs.length === 0, '沒有程式錯誤' + (page.errs.length ? '：' + page.errs.join(' / ') : ''));
  const em = await noEmoji(page); check(em.length === 0, '沒有表情符號' + (em.length ? '：' + em.join(' ') : ''));

  // ================= 積壓 =================
  console.log('\n## 待複習超過 30 個');
  await page.evaluate(k => {
    const s = JSON.parse(localStorage.getItem(k)); const u = s.students[s.cur];
    const ws = ExamApp._data.words.filter(w => w.must).slice(0, 40);
    ws.forEach((w, i) => { u.w[w.en.toLowerCase() + '|n.'] = { b: 2, st: '', due: '2026-12-2' + (i % 4), seen: '2026-12-01' }; });
    u.last = '2026-12-24'; localStorage.setItem(k, JSON.stringify(s));
  }, KEY);
  await setDay(page, '2026-12-25');
  check((await txt(page, '#planLine')).startsWith('今天：複習 30 個・新字 0 個'), '最多複習 30 個、新字暫停：' + await txt(page, '#planLine'));
  check(await page.isVisible('#pauseMsg') && (await txt(page, '#pauseMsg')).includes('先把之前的字救回來，新字明天再學'), await txt(page, '#pauseMsg'));
  check((await page.$$eval('.ex-msg, .ex-soft', e => e.map(x => getComputedStyle(x).color))).every(c => c !== 'rgb(208, 52, 44)'), '提示不用紅字');

  // 版面
  console.log('\n## 版面 360×640、1920×1080');
  for (const vp of [{ width: 360, height: 640 }, { width: 1920, height: 1080 }]) {
    await page.setViewportSize(vp);
    for (const scr of ['home', 'progress', 'list', 'settings']) {
      await page.click(`#examNav [data-go="${scr}"]`);
      const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(ov <= 0, `${vp.width}×${vp.height} ${scr}：沒有橫向捲動（${ov}）`);
      if (scr === 'home' || scr === 'list') await page.screenshot({ path: (process.env.OUT || ".") + `/ex-${scr}-${vp.width}.png`, fullPage: false });
    }
    await page.click('#examNav [data-go="home"]');
    await page.click('#methodSeg [data-v="quiz"]');
    await page.click('#goBtn');
    await page.waitForSelector('#qOpts');
    const box = await page.evaluate(() => { const b = document.querySelector('#qOpts .opt:last-child').getBoundingClientRect(); return { bottom: b.bottom, h: innerHeight, sy: scrollY }; });
    check(box.bottom <= box.h && box.sy === 0, `${vp.width}×${vp.height} 小測驗：選項在畫面內`);
    await page.screenshot({ path: (process.env.OUT || ".") + `/ex-quiz-${vp.width}.png` });
    await page.click('#quitBtn');
  }
  await page.setViewportSize({ width: 412, height: 800 });
  check(page.errs.length === 0, '沒有程式錯誤' + (page.errs.length ? '：' + page.errs.join(' / ') : ''));

  // ================= 單字對戰、單字練習 =================
  console.log('\n## 單字對戰、單字練習的入口與範圍');
  { await page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); const u = s.students[s.cur]; u.days['2026-12-25'] = { rev: ['apple|n.', 'egg|n.'], new: ['cat|n.'], rd: [], nd: [], done: false }; localStorage.setItem(k, JSON.stringify(s)); }, KEY);
    const bp = await openPage(ctx, 'battle.html?sheet=' + SID + '&tab=會考');
    await bp.waitForSelector('#setup:not([hidden])');
    await bp.evaluate(() => { window.__EXAM_TODAY = '2026-12-25'; });
    const books = await bp.$$eval('#bookPick .book', b => b.map(x => x.textContent.trim()));
    check(books.includes('會考單字本') && books.some(b => b.startsWith('七上')), '對戰冊別：' + books.join('、'));
    const chips = await bp.$$eval('#lessonPick .chip-special', b => b.map(x => x.textContent.trim()));
    check(chips.length === 2 && chips[0].includes('今天學的字') && chips[1].includes('錯題本'), '對戰範圍：' + chips.join('、'));
    const lessons = await bp.$$eval('#lessonPick .chip-l:not(.chip-special)', b => b.map(x => x.textContent.trim()));
    check(lessons.slice(1, 5).join() === '家庭,學校,食物,動物' || lessons.join().includes('家庭,學校,食物,動物'), '主題照試算表順序：' + lessons.join('、'));
    check((await bp.getAttribute('#examLink', 'href')).includes('exam.html'), '對戰頁有會考單字本入口');
    await bp.click('#bookPick .book:has-text("七上")');
    check(await bp.$$eval('#lessonPick .chip-special', b => b.length) === 0, '七上沒有特別範圍');
    check(bp.errs.length === 0, '對戰頁沒有程式錯誤' + (bp.errs.length ? '：' + bp.errs.join(' / ') : ''));
    await bp.close();
    const vp = await openPage(ctx, 'vocab.html?sheet=' + SID + '&tab=會考');
    await vp.waitForSelector('#setup:not([hidden])');
    const vb = await vp.$$eval('#bookPick .book', b => b.map(x => x.textContent.trim()));
    check(vb.includes('會考單字本'), '單字練習冊別：' + vb.join('、'));
    check((await vp.getAttribute('#examLink', 'href')).includes('exam.html'), '單字練習有會考單字本入口');
    check(vp.errs.length === 0, '單字練習沒有程式錯誤');
    await vp.close();
    const ip = await openPage(ctx, 'index.html?sheet=' + SID);
    // 階段 2a：首頁的會考單字本在收合的「延伸學習」裡（九年級才放在外面），等連結帶上試算表就好
    await ip.waitForFunction(sid => { const a = document.querySelector('#examLink'); return a && (a.getAttribute('href') || '').includes(sid); }, SID, { timeout: 10000 });
    check((await ip.getAttribute('#examLink', 'href')).includes('exam.html?sheet=' + SID), '首頁有會考單字本入口：' + await ip.getAttribute('#examLink', 'href'));
    await ip.close();
  }
  await ctx.close();

  // ================= App 內建瀏覽器 =================
  console.log('\n## App 內建瀏覽器提醒');
  { const c = await newCtx(browser, { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/400.0]', init: () => localStorage.setItem('enReadingPractice.exam.device.v1', '{"a2hs":1}') });
    const p = await openPage(c, URL0);
    await p.waitForSelector('#home:not([hidden])');
    check(await p.isVisible('#inappBar') && (await txt(p, '#inappBar')).includes('請點右上角，用 Chrome 或 Safari 打開，學習紀錄才不會不見'), 'FB 內建瀏覽器：上方提醒');
    await p.click('#inappClose');
    check(await p.isHidden('#inappBar'), '可以關掉');
    await p.reload(); await p.waitForSelector('#home:not([hidden])');
    check(await p.isVisible('#inappBar'), '再打開又會出現');
    await c.close();
    const c2 = await newCtx(browser, { ua: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 Instagram 300.0' });
    const p2 = await openPage(c2, URL0); await p2.waitForSelector('#home:not([hidden])');
    check(await p2.isVisible('#inappBar'), 'Instagram 也有提醒');
    await c2.close(); }

  // 主畫面打開：不顯示教學
  { const c = await newCtx(browser, { init: () => { const m = window.matchMedia; window.matchMedia = q => q.includes('standalone') ? { matches: true, addListener() {}, addEventListener() {} } : m.call(window, q); } });
    const p = await openPage(c, URL0); await p.waitForSelector('#home:not([hidden])');
    check(await p.isHidden('#a2hs'), '從主畫面打開（standalone）：不顯示加入主畫面教學');
    await p.click('#examNav [data-go="settings"]'); await p.click('#a2hsBtn');
    check(await p.isVisible('#a2hs'), '設定裡也能打開教學');
    await c.close(); }

  // ================= 課堂模式 =================
  console.log('\n## 課堂模式：不問名字、不記錄');
  { const c = await newCtx(browser);
    const p = await openPage(c, URL0 + '&class=1');
    await p.waitForSelector('#home:not([hidden])');
    check(await p.isHidden('#who') && await p.isHidden('#whoBtn') && await p.isHidden('#a2hs'), '直接到今天，不問名字、不跳教學');
    check((await txt(p, '#where')).includes('課堂模式'), '標題顯示課堂模式');
    await p.click('#goBtn'); await drive(p);
    check((await txt(p, '#stage')).includes('打卡成功'), '可以照常練習');
    await p.click('#toHome');
    check(await p.evaluate(k => localStorage.getItem(k), KEY) === null, '沒有寫入 exam.v1');
    check(await p.evaluate(() => window.__persistCalls) === 0, '沒有要求持久儲存');
    await p.click('#examNav [data-go="settings"]');
    check(await p.isHidden('#stuCard'), '設定沒有學生卡片');
    check(p.errs.length === 0, '沒有程式錯誤' + (p.errs.length ? '：' + p.errs.join(' / ') : ''));
    await c.close(); }

  // ================= 沒有會考單字分頁 =================
  { const c = await newCtx(browser);
    await c.route('https://docs.google.com/**', async route => {
      const u = decodeURIComponent(route.request().url()); const h = { 'access-control-allow-origin': '*' };
      if (u.includes('/htmlview')) return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: html.replace(/items.push\(\{name: "會考單字"[^)]*\);/, '') });
      return sheetRoute(route);
    });
    const p = await openPage(c, URL0);
    await p.waitForSelector('#examNotice:not([hidden])');
    check((await txt(p, '#examNotice')).includes('會考單字'), '沒有「會考單字」分頁：提示老師');
    await c.close(); }

  await browser.close();
  console.log(`\n通過 ${ok}，失敗 ${bad}`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
