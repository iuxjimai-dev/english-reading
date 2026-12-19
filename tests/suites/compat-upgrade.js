// 階段 2a+：既有學習紀錄的升級、退回相容性（git archive 取出正式版 main、階段 2a、階段 2a+（bc09651），在同一個網址輪流上線）
// 用真實的八上句子、單字（tests/.realdata/），假的語音合成和語音辨識；每個情境用自己的瀏覽器 context。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let B = process.env.BASE || 'http://127.0.0.1:8799/'; const OUT = process.env.OUT || '.';
const REAL = process.env.REALDATA || path.join(__dirname, '..', '.realdata');
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const OTHER = 'OTHERsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ012345';
const KEY = 'enReadingPractice.daily.v1';
const toCsv = rows => rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
const read = n => fs.readFileSync(path.join(REAL, n), 'utf8');
const S9 = toCsv([['課次', '編號', '分類', '英文句子', '中文翻譯', '小提醒'], ['L1', '1', 'Reading', 'We will take the exam in May.', '我們五月考試。', '']]);
const W9 = toCsv([['課次', '編號', '單字', '詞性', '中文', '必背', '備註'], ['L1', '1', 'exam', 'n.', '考試', '✓', '']]);
const tabsFor = id => id === OTHER
  ? [['九上', '1', S9], ['九上單字', '2', W9], ['八上', '3', read('八上.csv')], ['八上單字', '4', read('八上單字.csv')]]
  : [['七上', '1', read('七上.csv')], ['七上單字', '2', read('七上單字.csv')], ['八上', '3', read('八上.csv')], ['八上單字', '4', read('八上單字.csv')]];
async function sheetRoute(route) {
  const u = decodeURIComponent(route.request().url()); const h = { 'access-control-allow-origin': '*' };
  const tabs = tabsFor(u.includes(OTHER) ? OTHER : SID);
  if (u.includes('/htmlview')) {
    const title = u.includes(OTHER) ? '王老師的超級長長長長長的英文句子試算表（九年級會考衝刺版）' : '測試';
    return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: `<html><head><title>${title} - Google 雲端硬碟</title></head><body><script>${tabs.map(t => `items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>` });
  }
  const gid = (u.match(/gid=(\d+)/) || [])[1]; const t = tabs.find(x => x[1] === gid) || tabs[0];
  return route.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: t[2] });
}
function mocks(opt) {
  window.__spoken = []; window.__srNext = []; window.__say = window.__srNext;
  const ss = window.speechSynthesis;
  if (ss) { ss.speak = u => { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 20); }; ss.cancel = () => {}; }
  if (opt.today) window.__DAILY_TODAY = opt.today;
  if (opt.noSR) { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; }
  else {
    class FakeSR {
      start() { setTimeout(() => {
        const t = window.__srNext.length ? window.__srNext.shift() : '';
        if (t) { const r = [{ transcript: t }]; r.isFinal = true; this.onresult && this.onresult({ results: [r] }); }
        else this.onerror && this.onerror({ error: 'no-speech' });
        setTimeout(() => this.onend && this.onend(), 20);
      }, 30); }
      stop() {} abort() {}
    }
    window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  }
  if (opt.failSave) {   // 每日練習的紀錄存不進去（空間不夠、私密瀏覽）
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === 'enReadingPractice.daily.v1') throw new Error('QuotaExceededError'); return orig.call(this, k, v); };
  }
  if (opt.seed) Object.keys(opt.seed).forEach(k => { if (!sessionStorage.getItem('seeded:' + k)) { localStorage.setItem(k, opt.seed[k]); sessionStorage.setItem('seeded:' + k, '1'); } });
}
let ok = 0, bad = 0;
function check(c, m) { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } }
let browser;
async function newCtx(o = {}) {
  const ctx = await browser.newContext(o.device || { viewport: o.viewport || { width: 412, height: 800 }, hasTouch: !o.desktop, isMobile: !o.desktop });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route(/\.mp3$/, r => r.fulfill({ status: 404, body: '' }));
  if (o.fail) await ctx.route('https://docs.google.com/**', r => r.abort());
  else await ctx.route('https://docs.google.com/**', sheetRoute);
  await ctx.addInitScript(mocks, { noSR: !!o.noSR, today: o.today || '2026-12-01', failSave: !!o.failSave, seed: o.seed || null });
  return ctx;
}
async function go(ctx, url, today) {
  const page = await ctx.newPage(); page.errs = [];
  page.on('pageerror', e => page.errs.push(e.message));
  if (today) await page.addInitScript(t => { window.__DAILY_TODAY = t; }, today);
  await page.goto(B + url);
  return page;
}
const store = page => page.evaluate(k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return 'BAD'; } }, KEY);
const cardText = page => page.$eval('#dailyCard', e => e.innerText.replace(/\s+/g, ' ').trim());
const runInfo = page => page.evaluate(() => { const r = VocabPractice._run(); return r && { mode: r.mode, phase: r.phase, i: r.i, daily: r.daily, q: r.q && { answer: r.q.answer }, sp: r.sp && { en: r.sp.w.en, blanks: r.sp.blanks, bank: r.sp.bank }, step: r.step, group: r.group && r.group.map(w => w.en) }; });
async function waitCard(page) { await page.waitForFunction(() => { const c = document.getElementById('dailyCard'); return c && !c.hidden && c.innerText.trim(); }, null, { timeout: 10000 }); }

// 單字練習的今日練習：從開始畫面一路練到結果（每個字都答對）；stopAfter＝選擇題答對幾題後離開
async function playWords(page, stopAfter) {
  await page.waitForSelector('#dailyGo', { timeout: 10000 });
  await page.click('#dailyGo');
  let answered = 0;
  for (let guard = 0; guard < 200; guard++) {
    if (await page.$('.group-result')) return 'done';
    const r = await runInfo(page);
    if (!r || r.mode !== 'learn') { await page.waitForTimeout(100); continue; }
    if (r.phase === 'intro') { await page.click('#nextBtn'); await page.waitForTimeout(30); continue; }
    if (r.phase === 'say') {
      const w = r.group[r.i]; await page.evaluate(w => window.__srNext.push(w), w); await page.click('#micBtn');
      await page.waitForFunction(([w, i]) => { const x = VocabPractice._run(); return x.phase !== 'say' || x.i !== i; }, [w, r.i], { timeout: 5000 }); continue;
    }
    if (r.phase === 'quiz' && r.q) {
      const opts = await page.$$('#qOpts .opt:not([disabled])');
      if (!opts.length) { await page.waitForTimeout(80); continue; }
      for (const b of opts) if ((await b.textContent()).trim() === r.q.answer) { await b.click(); break; }
      answered++;
      if (stopAfter && answered >= stopAfter) { await page.waitForTimeout(700); return 'stopped'; }
      await page.waitForFunction(a => { const x = VocabPractice._run(); return !x.q || x.q.answer !== a || x.phase !== 'quiz'; }, r.q.answer, { timeout: 5000 }).catch(() => {});
      continue;
    }
    if (r.phase === 'spell' && r.sp) {
      if (await page.$('#slots.right')) { await page.waitForTimeout(100); continue; }
      const used = new Set(), order = [];
      r.sp.blanks.forEach(p => { const t = r.sp.bank.findIndex((c, i) => !used.has(i) && c.toLowerCase() === r.sp.en[p].toLowerCase()); used.add(t); order.push(t); });
      page.spellSteps = (page.spellSteps || []).concat([r.step]);
      for (const t of order) await page.click(`#bank .tile[data-t="${t}"]`);
      await page.waitForFunction(en => { const x = VocabPractice._run(); return x.phase !== 'spell' || !x.sp || x.sp.w.en !== en || document.querySelector('.group-result'); }, r.sp.en, { timeout: 6000 }).catch(() => {});
      continue;
    }
    await page.waitForTimeout(80);
  }
  return 'timeout';
}

const recStore = page => page.evaluate(k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return 'BAD'; } }, KEY);
const recSum = page => page.$eval('#recordSum', e => e.innerText.replace(/\s+/g, ' ').trim());
// 念句子：每一句都開口念（假的語音辨識回傳整句）
async function readAll(page, n, from) {
  await page.waitForSelector('#list .card .daily-line');
  const cards = await page.$$('#list .card');
  for (let i = from || 0; i < (n == null ? cards.length : n); i++) {
    const en = await cards[i].$eval('.en', e => e.textContent);
    await page.evaluate(t => window.__srNext.push(t), en);
    await (await cards[i].$('.btn-speak')).click();
    await page.waitForFunction(k => document.querySelectorAll('.daily-line.done').length >= k, i + 1, { timeout: 6000 });
  }
}
async function fullDay(ctx, url, today) {
  const page = await go(ctx, url + '&daily=1', today);
  await waitCard(page);
  await Promise.all([page.waitForURL(/vocab\.html/), page.click('#dailyGo')]);
  if (today) await page.evaluate(t => { window.__DAILY_TODAY = t; }, today);
  const r = await playWords(page);
  await Promise.all([page.waitForURL(/index\.html/), page.click('#toRead')]);
  await readAll(page);
  return { page, r };
}

// ===== 階段 2a+：既有學習紀錄的升級、退回相容性（正式版 main、階段 2a、階段 2a+ 在同一個網址輪流上線） =====
const http = require('http'), os = require('os'), { execSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const VER = path.join(OUT, 'versions');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
let root = ROOT;   // 目前「上線」的版本
function serve() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(root, p);
      if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
      fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404, { 'content-type': 'text/html' }); return res.end('not found'); }
        res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
        res.end(buf);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}
function exportVersion(name, ref) {
  const dir = path.join(VER, name);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  execSync('git -C "' + ROOT + '" archive ' + ref + ' | tar -x -C "' + dir + '"', { stdio: 'pipe' });
  return dir;
}
const EX = toCsv([['課次', '編號', '單字', '詞性', '中文', '必背', '備註', '例句', '例句翻譯'],
  ['食物', '1', 'apple', 'n.', '蘋果', '✓', '', 'I eat an apple.', '我吃蘋果。'], ['食物', '2', 'bread', 'n.', '麵包', '✓', '', 'I like bread.', '我喜歡麵包。'],
  ['食物', '3', 'milk', 'n.', '牛奶', '✓', '', 'Drink milk.', '喝牛奶。'], ['食物', '4', 'rice', 'n.', '米飯', '✓', '', 'Eat rice.', '吃飯。'],
  ['動物', '1', 'cat', 'n.', '貓', '✓', '', 'A cat.', '一隻貓。'], ['動物', '2', 'dog', 'n.', '狗', '✓', '', 'A dog.', '一隻狗。']]);
async function compatRoute(route) {
  const u = decodeURIComponent(route.request().url()); const h = { 'access-control-allow-origin': '*' };
  const tabs = tabsFor(SID).concat([['會考單字', '9', EX]]);
  if (u.includes('/htmlview')) return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: `<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>${tabs.map(t => `items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>` });
  const gid = (u.match(/gid=(\d+)/) || [])[1]; const t = tabs.find(x => x[1] === gid) || tabs[0];
  return route.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: t[2] });
}
async function persistCtx(dir) {
  const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route(/\.mp3$/, r => r.fulfill({ status: 404, body: '' }));
  await ctx.route('https://docs.google.com/**', compatRoute);
  await ctx.addInitScript(mocks, { noSR: false, today: '2026-12-01', failSave: false, seed: null });
  await ctx.addInitScript(() => { window.__EXAM_TODAY = '2026-12-01'; });
  return ctx;
}
// 模擬的「長期使用的學生」：每一種既有紀錄都有
function seedData(L6words) {
  const st = {}; L6words.slice(0, 6).forEach((w, i) => { st[w.en.toLowerCase() + '|' + w.zh] = { s: 3, t: 1764460800000 + i }; });
  return {
    'enReadingPractice.v1': JSON.stringify({ best: { L1_1: 70 } }),
    'enReadingPractice.v2': JSON.stringify({ best: { [SID + '|八上|L6_1']: 95, [SID + '|八上|L6_2']: 80, [SID + '|八上|L6_3']: 65, [SID + '|七上|L1_1']: 90 } }),
    'enReadingPractice.settings.v1': JSON.stringify({ hideZh: false, speed: 'normal', mode: 'read', lastTab: { [SID]: '八上' } }),
    'enReadingPractice.stars.v1': JSON.stringify({ chunk: { [SID + '|八上|L6_4']: 1 }, puzzle: { [SID + '|八上|L6_5']: 1 } }),
    'enReadingPractice.battle.v1': JSON.stringify({ best: { [SID + '|八上|L6']: { ms: 50000, combo: 5, correct: 10, total: 10, date: '2026-11-30' } } }),
    'enReadingPractice.battle.settings.v1': JSON.stringify({ hero: 'knight', sound: true, difficulty: 'normal', easy: false, mustOnly: false, mode: 'solo', lastBook: { [SID]: '八上' } }),
    'enReadingPractice.battle.hidden.v1': JSON.stringify({ books: { [SID + '|八上']: { unlocked: { L6: '2026-11-30' }, badges: { L6: '2026-11-30' } } }, heroes: {} }),
    'enReadingPractice.wordStars.v1': JSON.stringify({ [SID + '|八上']: st }),
    'enReadingPractice.vocab.v1': JSON.stringify({ match: { best: { [SID + '|八上|L6']: { ms: 30000, date: '2026-11-30' } } } }),
    'enReadingPractice.vocab.settings.v1': JSON.stringify({ mustOnly: false, zhFirst: false, sound: true, lastBook: { [SID]: '八上' } }),
    'enReadingPractice.class.v1': JSON.stringify({ battle: { best: { [SID + '|八上|L6']: { ms: 60000, combo: 3, correct: 10, total: 10, date: '2026-11-29' } } }, match: { best: {} }, hidden: {} }),
    'enReadingPractice.exam.v1': JSON.stringify({ v: 1, cur: 'a', students: { a: { name: '小明', created: '2026-11-01', last: '2026-12-01', set: { daily: 5, adv: false, spell: true, grade: 8, focus: '', method: 'quiz' }, screenAsked: 1,
      w: { 'apple|n.': { b: 3, st: '', due: '2026-12-05', seen: '2026-11-28', t: '2026-11-30' } }, days: { '2026-11-30': { rev: [], new: ['apple|n.'], rd: [], nd: ['apple|n.'], done: 1 } }, stats: { '2026-11-30': { n: 1, q: 4, c: 4, ck: 1 } }, weeks: {} } } }),
    'enReadingPractice.exam.device.v1': JSON.stringify({ a2hs: 1 }),
    'enReadingPractice.quiz.v1': JSON.stringify({ [SID + '|八上|801']: { plan: { items: [{ k: 'L6#1', r: 0, n: 1 }], next: 'L6#2', wrapped: false, end: 'next', round: 1, nextRound: 1 }, date: '2026-11-30' } }),
    'enReadingPractice.quiz.settings.v1': JSON.stringify({ cls: '801', book: '八上', mode: 'en', end: 'next', order: 'rand' }),
    a722ButtonCap: '1', a722RunToggle: '0', a722Span: '2', a722Touch: '1'
  };
}
// b 的每一個值都還在 a 裡（a 可以多，不能少、不能改）
function contains(a, b, p, out) {
  p = p || ''; out = out || [];
  if (b && typeof b === 'object') {
    if (!a || typeof a !== 'object') { out.push(p); return out; }
    Object.keys(b).forEach(k => contains(a[k], b[k], p + '.' + k, out));
  } else if (a !== b) out.push(p + '=' + JSON.stringify(a) + '≠' + JSON.stringify(b));
  return out;
}
const dump = page => page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
function intact(now, seed, skip) {
  const bad = [];
  Object.keys(seed).filter(k => !(skip || []).includes(k)).forEach(k => {
    if (!(k in now)) { bad.push(k + ' 不見了'); return; }
    let a, b; try { a = JSON.parse(now[k]); b = JSON.parse(seed[k]); } catch (e) { a = now[k]; b = seed[k]; }
    contains(a, b, k).forEach(x => bad.push(x));
  });
  return bad;
}
// 各功能讀出既有紀錄、顯示在畫面上的樣子
async function signature(ctx, ver) {
  const sig = {}, errs = [];
  const open = async (url, wait) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(url + '：' + e.message)); await p.goto(B + url); if (wait) await p.waitForFunction(wait, null, { timeout: 12000 }).catch(() => errs.push(url + '：等不到畫面')); return p; };
  let p = await open('index.html?sheet=' + SID + '&tab=八上&lesson=L6', () => /\d+\s*\/\s*\d+/.test((document.getElementById('progressText') || {}).textContent || ''));
  sig.reading = (await p.textContent('#progressText')).replace(/\s+/g, ' ').trim();
  await p.close();
  p = await open('vocab.html?sheet=' + SID + '&tab=八上', () => document.querySelectorAll('.chip-stars small').length > 0);
  sig.vocabStars = await p.$$eval('.chip-stars small', x => x.map(e => e.textContent).join(','));
  await p.close();
  p = await open('battle.html?sheet=' + SID + '&tab=八上&lesson=L6', () => /連擊/.test((document.getElementById('bestInfo') || {}).textContent || ''));
  sig.battle = ((await p.textContent('#bestInfo')) || '').replace(/\s+/g, ' ').trim();
  sig.hidden = await p.evaluate(() => !!document.querySelector('.chip-mark'));
  await p.close();
  p = await open('exam.html?sheet=' + SID, () => { const b = document.getElementById('whoBtn'); return b && !b.hidden && /小明/.test(b.textContent); });
  sig.exam = ((await p.textContent('#whoBtn')) || '').replace(/\s+/g, ' ').trim();
  await p.close();
  return { sig, errs };
}

(async () => {
  browser = await chromium.launch();
  if (!fs.existsSync(path.join(REAL, '八上.csv'))) { check(false, '需要真實資料：先跑 node tests/fetch-real-data.js'); console.log('\n通過 ' + ok + '，失敗 ' + bad); process.exit(1); }
  let MAIN, V2A;
  try {
    const mainRef = (() => { try { execSync('git -C "' + ROOT + '" rev-parse --verify -q origin/main', { stdio: 'pipe' }); return 'origin/main'; } catch (e) { return 'main'; } })();
    MAIN = exportVersion('main', mainRef);
    V2A = exportVersion('stage2a', process.env.STAGE2A_REF || '2279ecd');
    const sha = r => execSync('git -C "' + ROOT + '" rev-parse --short ' + r).toString().trim();
    console.log('版本：正式版 main＝' + sha(mainRef) + '、階段 2a＝' + sha(process.env.STAGE2A_REF || '2279ecd') + '、階段 2a+＝' + sha(process.env.STAGE2AP_REF || 'bc09651'));
  } catch (e) { check(false, '取不到舊版本（需要 git 和 main、2279ecd）：' + e.message); console.log('\n通過 ' + ok + '，失敗 ' + bad); process.exit(1); }
  // 這組測試固定比較「正式版、2a、2a+」三個已完成的版本（2a+ 用 git 取出 bc09651，不受之後的開發影響）；
  // 全站學習者版本的升級、退回在 compat-learners.js。
  let PLUS;
  try { PLUS = exportVersion('stage2aplus', process.env.STAGE2AP_REF || 'bc09651'); }
  catch (e) { check(false, '取不到階段 2a+（bc09651）：' + e.message); console.log('\n通過 ' + ok + '，失敗 ' + bad); process.exit(1); }
  const srv = await serve();
  const B0 = 'http://127.0.0.1:' + srv.address().port + '/';
  B = B0;   // go()／signature 用同一個網址（同一個網域＝同一份 localStorage）
  // 八上 L6 的真實單字（給單字星星用）
  global.window = global; global.CONFIG = {}; global.localStorage = { getItem() { return null; }, setItem() {} };
  global.SheetLoader = eval(fs.readFileSync(path.join(ROOT, 'sheet.js'), 'utf8') + ';SheetLoader');
  const WK = eval(fs.readFileSync(path.join(ROOT, 'words.js'), 'utf8') + ';WordKit');
  const L6 = WK.parseWords(read('八上單字.csv')).filter(w => w.lesson === 'L6');
  const SEED = seedData(L6);
  const sc5 = SID + '|八上|L5', sc6 = SID + '|八上|L6';
  const L5 = 'index.html?sheet=' + SID + '&tab=八上&lesson=L5';

  console.log('\n## A. 正式版 → 2a+ → 重開瀏覽器 → 退回 2a → 退回正式版 → 再升級 2a+');
  { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compat-'));
    let ctx = await persistCtx(dir);
    root = MAIN;
    let p = await ctx.newPage(); await p.goto(B0 + 'seed'); await p.evaluate(s => { localStorage.clear(); Object.keys(s).forEach(k => localStorage.setItem(k, s[k])); }, SEED); await p.close();
    const m0 = await signature(ctx, 'main');
    check(m0.errs.length === 0 && /已通過 3 \/ \d+/.test(m0.sig.reading) && /連擊 5/.test(m0.sig.battle) && /小明/.test(m0.sig.exam) && /[1-9]/.test(m0.sig.vocabStars) && m0.sig.hidden, '正式版讀得到既有紀錄（基準）：' + JSON.stringify(m0.sig) + m0.errs.join(' / '));
    const afterMain = await (async () => { const q = await ctx.newPage(); await q.goto(B0 + 'seed'); const d = await dump(q); await q.close(); return d; })();
    // 1. 升級到 2a+
    root = PLUS;
    const u1 = await signature(ctx, 'plus');
    check(u1.errs.length === 0, '升級到 2a+：打開朗讀、單字練習、對戰、會考單字本都沒有程式錯誤 ' + u1.errs.join(' / '));
    ['reading', 'vocabStars', 'battle', 'hidden', 'exam'].forEach(k => check(u1.sig[k] === m0.sig[k], '升級後畫面和正式版一樣（' + k + '）：' + JSON.stringify(u1.sig[k])));
    p = await go(ctx, 'record.html?sheet=' + SID);
    await p.waitForSelector('#recGrid .rc-d');
    let d = await dump(p);
    check(intact(d, SEED).length === 0, '升級後：所有既有紀錄（' + Object.keys(SEED).length + ' 個 key）沒有被刪除、覆蓋或重設 ' + intact(d, SEED).join(' / '));
    check(!(KEY in d), '只是打開各頁和學習紀錄頁：不建立每日紀錄');
    check(Object.keys(d).sort().join() === Object.keys(afterMain).sort().join(), '升級後 localStorage 的 key 和正式版時完全相同（沒有多、沒有少）');
    check((await p.textContent('#recSince')).includes('還沒有紀錄'), '學習紀錄頁：還沒有紀錄（不推算以前的練習）');
    await p.close();
    // 2. 在 2a+ 完整練一天（第 5 課，和既有紀錄的第 6 課分開）
    const f = await fullDay(ctx, L5);
    check(f.r === 'done', '2a+ 練完一天：' + f.r);
    await f.page.close();
    p = await go(ctx, 'record.html?sheet=' + SID);
    await p.waitForSelector('#recGrid .rc-d');
    d = await dump(p);
    const daily1 = d[KEY];
    check(JSON.parse(daily1).days['2026-12-01'][sc5].full === 1, '2a+：12/1 記成完整完成');
    check(intact(d, SEED, ['enReadingPractice.wordStars.v1']).length === 0 && intact(d, SEED).length === 0, '練完之後：既有紀錄都還在（單字星星只會增加）' + intact(d, SEED).join(' / '));
    await p.close();
    // 3. 重新整理、關掉瀏覽器再打開
    await ctx.close();
    ctx = await persistCtx(dir);
    p = await go(ctx, 'record.html?sheet=' + SID);
    await p.waitForSelector('#recGrid .rc-d');
    check(/full/.test(await p.$eval('.rc-d[data-date="2026-12-01"]', e => e.className)) && (await p.$$eval('#recStats .rs b', x => x.map(e => e.textContent))).slice(0, 2).join() === '1,1', '關掉瀏覽器再打開：學習紀錄還在（12/1 完整完成）');
    await p.reload(); await p.waitForSelector('#recGrid .rc-d');
    d = await dump(p);
    check(d[KEY] === daily1 && intact(d, SEED).length === 0, '重新整理、重開瀏覽器：所有紀錄一個字都沒變');
    await p.close();
    const r1 = await signature(ctx, 'plus');
    check(r1.errs.length === 0 && r1.sig.reading === m0.sig.reading && r1.sig.battle === m0.sig.battle && r1.sig.exam === m0.sig.exam, '重開瀏覽器後：朗讀進度、對戰紀錄、會考單字本照常顯示');
    // 4. 退回階段 2a
    root = V2A;
    p = await go(ctx, L5 + '&daily=1');
    await waitCard(p);
    check((await cardText(p)).includes('今天練完了') && p.errs.length === 0, '退回 2a：首頁今日卡片照樣讀得到（今天練完了），沒有程式錯誤');
    check(!(await p.$('#recordLink')), '退回 2a：沒有學習紀錄入口（舊版）');
    await p.close();
    const b1 = await signature(ctx, '2a');
    check(b1.errs.length === 0 && b1.sig.reading === m0.sig.reading && b1.sig.battle === m0.sig.battle && b1.sig.exam === m0.sig.exam && b1.sig.vocabStars !== '', '退回 2a：其他功能照常讀得到紀錄');
    // 2a 隔天練習（2a 會存整份每日紀錄）：days 要留著
    p = await go(ctx, L5 + '&daily=1', '2026-12-02');
    await waitCard(p);
    await p.click('#dailyReadAlt');
    await readAll(p, 1);
    d = await dump(p);
    const dj = JSON.parse(d[KEY]);
    check(dj.days && dj.days['2026-12-01'][sc5].full === 1 && dj.since === '2026-12-01', '退回 2a 再練習：2a 存檔時沒有刪掉 2a+ 的 days、since');
    check(dj.lessons[sc5].plan.date === '2026-12-02', '2a 照常排 12/2 的計畫');
    await p.close();
    // 5. 退回正式版
    root = MAIN;
    const before = (await (async () => { const q = await ctx.newPage(); await q.goto(B0 + 'seed'); const x = await dump(q); await q.close(); return x; })())[KEY];
    const m1 = await signature(ctx, 'main');
    check(m1.errs.length === 0 && ['reading', 'battle', 'hidden', 'exam'].every(k => m1.sig[k] === m0.sig[k]), '退回正式版：沒有程式錯誤，朗讀、對戰、會考單字本顯示和原本相同');
    p = await go(ctx, 'index.html?sheet=' + SID + '&tab=八上&lesson=L5');
    await p.waitForTimeout(1500);
    d = await dump(p);
    check(p.errs.length === 0 && d[KEY] === before, '正式版不認識每日紀錄：不會動它');
    check(intact(d, SEED).length === 0, '退回正式版：既有紀錄都在 ' + intact(d, SEED).join(' / '));
    await p.close();
    // 6. 再升級到 2a+
    root = PLUS;
    p = await go(ctx, 'record.html?sheet=' + SID, '2026-12-02');
    await p.waitForSelector('#recGrid .rc-d');
    const cls = await p.$$eval('.rc-d[data-date]', x => x.filter(e => /full|part/.test(e.className)).map(e => e.getAttribute('data-date') + ':' + (/full/.test(e.className) ? 'full' : 'part')));
    check(cls.join() === '2026-12-01:full,2026-12-02:part', '再升級：12/1 完整完成還在；12/2 在 2a 念的句子用今天的計畫顯示為有練習（' + cls.join() + '）');
    await p.close();
    p = await go(ctx, L5 + '&daily=1&step=read', '2026-12-02');
    await readAll(p, null, 1);
    d = await dump(p);
    const dj2 = JSON.parse(d[KEY]);
    check(dj2.days['2026-12-02'][sc5].s.length === 3 && dj2.days['2026-12-02'][sc5].s.includes(dj2.lessons[sc5].plan.sents[0]), '再升級後繼續念：2a 時念的那一句也算進 12/2（今天的計畫）');
    check(intact(d, SEED).length === 0, '整個升級、退回、再升級：既有紀錄都在 ' + intact(d, SEED).join(' / '));
    await p.close();
    await ctx.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }

  console.log('\n## B. 階段 2a（練到一半）→ 2a+ 同一天接著練');
  { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compat-'));
    const ctx = await persistCtx(dir);
    root = V2A;
    let p = await ctx.newPage(); await p.goto(B0 + 'seed'); await p.evaluate(s => { localStorage.clear(); Object.keys(s).forEach(k => localStorage.setItem(k, s[k])); }, SEED); await p.close();
    p = await go(ctx, L5 + '&daily=1');
    await waitCard(p);
    await Promise.all([p.waitForURL(/vocab\.html/), p.click('#dailyGo')]);
    const r = await playWords(p);
    await Promise.all([p.waitForURL(/index\.html/), p.click('#toRead')]);
    await readAll(p, 1);
    let d = await dump(p);
    const old = JSON.parse(d[KEY]);
    check(r === 'done' && !old.days && Object.keys(old.lessons[sc5].plan.wd).length === 5, '2a：練完單字、念 1 句（2a 沒有 days）');
    const card2a = await cardText(await (async () => { await p.click('#dailyEnd [data-end="home"]'); await waitCard(p); return p; })());
    await p.close();
    root = PLUS;
    p = await go(ctx, L5 + '&daily=1');
    await waitCard(p);
    check((await cardText(p)) === card2a, '升級到 2a+：首頁今日卡片和 2a 時完全一樣（' + card2a + '）');
    check((await recSum(p)).replace(/\s/g, '') === '本月有學習1天・完成每日任務0天', '入口：升級前今天練的算進今天（有學習 1 天）');
    d = await dump(p);
    check(d[KEY] === JSON.stringify(old), '只是打開首頁：每日紀錄一個字都沒變');
    await p.click('#dailyGo');
    await readAll(p, null, 1);
    d = await dump(p);
    const nw = JSON.parse(d[KEY]), e = nw.days['2026-12-01'][sc5];
    check(e.full === 1 && e.w.length === 5 && e.s.length === 3, '在 2a+ 念完剩下的句子：今天完整完成，含升級前練的 5 個字和 1 句：' + JSON.stringify(e));
    const ol = old.lessons[sc5], nl = nw.lessons[sc5];
    check(nl.cur === ol.cur && nl.last === ol.last && nl.round === ol.round && contains(nl.wseen, ol.wseen).length === 0 && nl.plan.sents.join() === ol.plan.sents.join() && contains(nl.plan.wd, ol.plan.wd).length === 0, '2a 的續練紀錄（cur、last、round、wseen、計畫）沒有被改掉');
    check(intact(d, SEED).length === 0, '既有紀錄都在 ' + intact(d, SEED).join(' / '));
    check(p.errs.length === 0, '沒有程式錯誤 ' + p.errs.join(' / '));
    await p.close();
    await ctx.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }

  srv.close();
  console.log('\n通過 ' + ok + '，失敗 ' + bad);
  await browser.close();
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('✘ 例外：' + e.stack); console.log('\n通過 ' + ok + '，失敗 ' + (bad + 1)); process.exit(1); });
