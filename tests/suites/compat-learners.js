// 全站學習者：既有學習紀錄的升級、退回相容性
// 正式版 main、階段 2a（2279ecd）、階段 2a+（bc09651）用 git archive 取出，和目前的新版在「同一個網址」輪流上線
// （同一個網域＝同一份 localStorage），用「長期使用的學生」的完整紀錄，加上兩份會考單字本紀錄。
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os'), http = require('http'), { execSync } = require('child_process');
const H = require('../lib/site.js');
const { SID, KEY, toCsv, read, mocks, check, go, cardText, waitCard, playWords, readAll, recSum, lsAll } = H;
const OUT = H.OUT, REAL = H.REAL;
const ROOT = path.resolve(__dirname, '..', '..');
const PART = process.env.COMPAT_PART || 'ABC';   // compat-release.js 用 D（分成兩組可以同時跑）
const VER = path.join(OUT, 'versions-learners-' + PART);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const LKEY = 'enReadingPractice.learners.v1', EKEY = 'enReadingPractice.exam.v1';
let root = ROOT, B0 = '';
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
const TABS = [['七上', '1', read('七上.csv')], ['七上單字', '2', read('七上單字.csv')], ['八上', '3', read('八上.csv')], ['八上單字', '4', read('八上單字.csv')], ['會考單字', '9', EX]];
async function compatRoute(route) {
  const u = decodeURIComponent(route.request().url()); const h = { 'access-control-allow-origin': '*' };
  if (u.includes('/htmlview')) return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: `<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>${TABS.map(t => `items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>` });
  const gid = (u.match(/gid=(\d+)/) || [])[1]; const t = TABS.find(x => x[1] === gid) || TABS[0];
  return route.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: t[2] });
}
async function persistCtx(dir) {
  const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route(/\.mp3$/, r => r.fulfill({ status: 404, body: '' }));
  await ctx.route('https://docs.google.com/**', compatRoute);
  await ctx.addInitScript(mocks, { noSR: false, today: '2026-12-01', failSave: false, seed: null });
  await ctx.addInitScript(() => { window.__EXAM_TODAY = window.__DAILY_TODAY || '2026-12-01'; });
  return ctx;
}
// 長期使用的學生：每一種既有紀錄都有；會考單字本有兩個學生（小明是目前的學生）
function seedData(L6words) {
  const st = {}; L6words.slice(0, 6).forEach((w, i) => { st[w.en.toLowerCase() + '|' + w.zh] = { s: 3, t: 1764460800000 + i }; });
  const stu = (name, extra) => Object.assign({ name, created: '2026-11-01', last: '2026-12-01', set: { daily: 5, adv: false, spell: true, grade: 8, focus: '', method: 'quiz' }, screenAsked: 1, w: {}, days: {}, stats: {}, weeks: {} }, extra);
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
    [EKEY]: JSON.stringify({ v: 1, cur: 'a', students: {
      a: stu('小明', { w: { 'apple|n.': { b: 3, st: '', due: '2026-12-05', seen: '2026-11-28', t: '2026-11-30' } }, days: { '2026-11-30': { rev: [], new: ['apple|n.'], rd: [], nd: ['apple|n.'], done: 1 } }, stats: { '2026-11-30': { n: 1, q: 4, c: 4, ck: 1 } } }),
      b: stu('小華', { last: '2026-11-20', w: { 'cat|n.': { b: 2, st: 'r', due: '2026-11-22', seen: '2026-11-19', x: 1 } }, days: { '2026-11-19': { rev: [], new: ['cat|n.'], rd: [], nd: ['cat|n.'], done: 1 } } }) } }),
    'enReadingPractice.exam.device.v1': JSON.stringify({ a2hs: 1 }),
    'enReadingPractice.quiz.v1': JSON.stringify({ [SID + '|八上|801']: { plan: { items: [{ k: 'L6#1', r: 0, n: 1 }], next: 'L6#2', wrapped: false, end: 'next', round: 1, nextRound: 1 }, date: '2026-11-30' } }),
    'enReadingPractice.quiz.settings.v1': JSON.stringify({ cls: '801', book: '八上', mode: 'en', end: 'next', order: 'rand' }),
    a722ButtonCap: '1', a722RunToggle: '0', a722Span: '2', a722Touch: '1'
  };
}
function contains(a, b, p, out) {
  p = p || ''; out = out || [];
  if (b && typeof b === 'object') {
    if (!a || typeof a !== 'object') { out.push(p); return out; }
    Object.keys(b).forEach(k => contains(a[k], b[k], p + '.' + k, out));
  } else if (a !== b) out.push(p + '=' + JSON.stringify(a) + '≠' + JSON.stringify(b));
  return out;
}
function intact(now, seed, skip) {
  const bad = [];
  Object.keys(seed).filter(k => !(skip || []).includes(k)).forEach(k => {
    if (!(k in now)) { bad.push(k + ' 不見了'); return; }
    let a, b; try { a = JSON.parse(now[k]); b = JSON.parse(seed[k]); } catch (e) { a = now[k]; b = seed[k]; }
    contains(a, b, k).forEach(x => bad.push(x));
  });
  return bad;
}
const pick = (o, re) => { const r = {}; Object.keys(o).filter(k => re.test(k)).forEach(k => { r[k] = o[k]; }); return r; };
async function dumpNow(ctx) { const q = await ctx.newPage(); await q.goto(B0 + 'seed'); const d = await lsAll(q); await q.close(); return d; }

// 會考單字本：新版第一次會問「哪一份是你的」；name 給了就選那一份，'new' 就建立新的
async function examEnter(p, name) {
  await p.waitForFunction(() => { const w = document.getElementById('who'), b = document.getElementById('whoBtn'); return (w && !w.hidden) || (b && !b.hidden); }, null, { timeout: 12000 });
  if (await p.$('#who:not([hidden]) .who-link') || (name === 'new' && await p.$('#who:not([hidden])'))) {
    if (name === 'new') await p.click('#addBtn');
    else { await p.click(`.who-link:has-text("${name}")`); await p.click('#cmOk'); }
    await p.waitForFunction(() => { const b = document.getElementById('whoBtn'); return b && !b.hidden; }, null, { timeout: 8000 });
  }
  return ((await p.textContent('#whoBtn')) || '').replace(/\s+/g, ' ').trim();
}
// 各功能讀出既有紀錄、顯示在畫面上的樣子
async function signature(ctx, examPick) {
  const sig = {}, errs = [];
  const open = async (url, wait) => { const p = await ctx.newPage(); p.on('pageerror', e => errs.push(url + '：' + e.message)); await p.goto(B0 + url); if (wait) await p.waitForFunction(wait, null, { timeout: 12000 }).catch(() => errs.push(url + '：等不到畫面')); return p; };
  let p = await open('index.html?sheet=' + SID + '&tab=八上&lesson=L6', () => /\d+\s*\/\s*\d+/.test((document.getElementById('progressText') || {}).textContent || ''));
  sig.reading = (await p.textContent('#progressText')).replace(/\s+/g, ' ').trim();
  await p.close();
  p = await open('vocab.html?sheet=' + SID + '&tab=八上', () => document.querySelectorAll('.chip-stars small').length > 0);
  sig.vocabStars = await p.$$eval('.chip-stars small', x => x.map(e => e.textContent).join(','));
  await p.close();
  p = await open('battle.html?sheet=' + SID + '&tab=八上&lesson=L6', () => document.getElementById('bestInfo'));
  await p.waitForTimeout(400);
  sig.battle = ((await p.textContent('#bestInfo')) || '').replace(/\s+/g, ' ').trim();
  sig.hidden = await p.evaluate(() => !!document.querySelector('.chip-mark'));
  await p.close();
  p = await open('exam.html?sheet=' + SID);
  sig.exam = await examEnter(p, examPick || '小明').catch(e => { errs.push('exam：' + e.message); return ''; });
  await p.close();
  return { sig, errs };
}
// 學習者面板的操作（新版）
async function openPanel(p) { await p.click('#learnerBar button'); await p.waitForSelector('#lrPanel'); }
async function addLearner(p, name) {
  await openPanel(p);
  await p.fill('#lrNew', name);
  await Promise.all([p.waitForNavigation(), p.click('.lr-addbtn')]);
  await waitCard(p);
}
async function switchTo(p, name) {
  await openPanel(p);
  const cur = await p.$(`.lr-pick[aria-current]:has-text("${name}")`);
  if (cur) { await p.click('.lr-x'); return; }
  await Promise.all([p.waitForNavigation(), p.click(`.lr-pick:has-text("${name}")`)]);
  await waitCard(p);
}
const learners = async ctx => { const d = await dumpNow(ctx); try { return JSON.parse(d[LKEY]); } catch (e) { return null; } };
const idOf = (L, name) => Object.keys(L.list).filter(k => L.list[k].name === name)[0];
const HOME = 'index.html?sheet=' + SID;
const L5 = 'index.html?sheet=' + SID + '&tab=八上&lesson=L5';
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

(async () => {
  const browser = await chromium.launch(); H.setBrowser(browser);
  if (!fs.existsSync(path.join(REAL, '八上.csv'))) { check(false, '需要真實資料：先跑 node tests/fetch-real-data.js'); process.exit(H.done() ? 1 : 0); }
  let MAIN, V2A, V2AP;
  try {
    const mainRef = process.env.OLD_REF || 'f706665';   // 2026-12-20 發布全站學習者之前的正式版（固定，不跟著 main 變）
    MAIN = exportVersion('main', mainRef);
    V2A = exportVersion('stage2a', process.env.STAGE2A_REF || '2279ecd');
    V2AP = exportVersion('stage2aplus', process.env.STAGE2AP_REF || 'bc09651');
    const sha = r => execSync('git -C "' + ROOT + '" rev-parse --short ' + r).toString().trim();
    console.log('版本：全站學習者之前的正式版＝' + sha(mainRef) + '、階段 2a＝' + sha(process.env.STAGE2A_REF || '2279ecd') + '、階段 2a+＝' + sha(process.env.STAGE2AP_REF || 'bc09651') + '、新版＝工作目錄');
  } catch (e) { check(false, '取不到舊版本：' + e.message); process.exit(H.done() ? 1 : 0); }
  const NEW = ROOT;
  const srv = await serve();
  B0 = 'http://127.0.0.1:' + srv.address().port + '/';
  H.setBase(B0);
  global.window = global; global.CONFIG = {}; global.localStorage = { getItem() { return null; }, setItem() {} };
  global.SheetLoader = eval(fs.readFileSync(path.join(ROOT, 'sheet.js'), 'utf8') + ';SheetLoader');
  const WK = eval(fs.readFileSync(path.join(ROOT, 'words.js'), 'utf8') + ';WordKit');
  const L6 = WK.parseWords(read('八上單字.csv')).filter(w => w.lesson === 'L6');
  const SEED = seedData(L6);
  const sc5 = SID + '|八上|L5';
  const ME_KEYS = /^(enReadingPractice\.(v1|v2|settings\.v1|stars\.v1|battle\.v1|battle\.hidden\.v1|wordStars\.v1|vocab\.v1|daily\.v1|prefs\.v1))$/;

  if (PART !== 'D')
  { console.log('\n## A. 正式版 → 新版（三位學習者）→ 退回 2a+ → 2a → 正式版（退回期間繼續練習）→ 再升級');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compat-lr-'));
    let ctx = await persistCtx(dir);
    root = MAIN;
    let p = await ctx.newPage(); await p.goto(B0 + 'seed'); await p.evaluate(s => { localStorage.clear(); Object.keys(s).forEach(k => localStorage.setItem(k, s[k])); }, SEED); await p.close();
    const m0 = await signature(ctx);
    check(m0.errs.length === 0 && /已通過 3 \/ \d+/.test(m0.sig.reading) && /連擊 5/.test(m0.sig.battle) && /小明/.test(m0.sig.exam) && /[1-9]/.test(m0.sig.vocabStars) && m0.sig.hidden, '正式版讀得到既有紀錄（基準）：' + JSON.stringify(m0.sig) + m0.errs.join(' / '));
    const atMain = await dumpNow(ctx);

    // 1. 升級到新版
    root = NEW;
    p = await go(ctx, HOME); await waitCard(p);
    let d = await lsAll(p);
    check(Object.keys(d).filter(k => !(k in atMain)).sort().join() === [LKEY, 'enReadingPractice.prefs.v1'].join(), '升級後第一次打開：只新增了學習者名單（和記住課次的 prefs），沒有搬移任何紀錄');
    check(Object.keys(atMain).every(k => d[k] === atMain[k] || k === 'enReadingPractice.settings.v1'), '升級後第一次打開：既有的 key 內容一個字都沒變（設定只更新上次的冊別）');
    check(intact(d, SEED).length === 0, '既有紀錄（' + Object.keys(SEED).length + ' 個 key）都在 ' + intact(d, SEED).join(' / '));
    check((await p.textContent('#learnerBar')).includes('我的學習') && (await p.textContent('#learnerBar')).includes('家裡有人一起用'), '首頁學習者列：「我的學習」＋「家裡有人一起用？」');
    await p.close();
    const u1 = await signature(ctx, '小明');
    check(u1.errs.length === 0, '升級後打開朗讀、單字練習、對戰、會考單字本都沒有程式錯誤 ' + u1.errs.join(' / '));
    ['reading', 'vocabStars', 'battle', 'hidden', 'exam'].forEach(k => check(u1.sig[k] === m0.sig[k], '升級後畫面和正式版一樣（' + k + '）：' + JSON.stringify(u1.sig[k])));
    let L = await learners(ctx);
    check(L.list.me.exam === 'a' && L.list.me.name === '小明', '會考單字本：學生選了「小明」→「我的學習」對應到小明那一份，名字改成小明');
    d = await dumpNow(ctx);
    check(intact(d, SEED).length === 0 && JSON.parse(d[EKEY]).students.b.name === '小華', '對應後：會考兩份紀錄都還在，小華沒被動到 ' + intact(d, SEED).join(' / '));

    // 2. 第二位學習者：從空白開始；會考單字本只列出還沒對應的小華，選「都不是」建立新的
    p = await go(ctx, HOME); await waitCard(p);
    await addLearner(p, '弟弟');
    const before2 = pick(await lsAll(p), ME_KEYS);   // 換成弟弟之後的「我的學習」紀錄（之後弟弟的練習都不能動到）
    check((await p.textContent('#learnerBar')).includes('弟弟') && (await p.textContent('#learnerBar')).includes('換人'), '新增「弟弟」後自動換成弟弟，首頁顯示「弟弟 在練習・換人」');
    await p.close();
    const s2 = await signature(ctx, 'new');
    check(s2.errs.length === 0 && /已通過 0 \//.test(s2.sig.reading) && !/[1-9]/.test(s2.sig.vocabStars) && !/連擊/.test(s2.sig.battle) && !s2.sig.hidden && /弟弟/.test(s2.sig.exam), '弟弟從空白開始：朗讀 0、沒有星星、沒有對戰紀錄、沒有隱藏魔王，會考建立新的：' + JSON.stringify(s2.sig));
    L = await learners(ctx);
    const did = idOf(L, '弟弟');
    d = await dumpNow(ctx);
    const exam2 = JSON.parse(d[EKEY]);
    check(L.list[did].exam && L.list[did].exam !== 'a' && L.list[did].exam !== 'b' && exam2.students[L.list[did].exam].name === '弟弟', '弟弟的會考紀錄是新的一份（沒有拿到小明、小華的）');
    check(exam2.cur === 'a', '會考紀錄的 cur 還是「我的學習」那一份（退回舊版時打開小明）');
    // 弟弟完整練一天
    const f = await fullDay(ctx, L5);
    check(f.r === 'done', '弟弟練完一天今日練習：' + f.r);
    await f.page.close();
    d = await dumpNow(ctx);
    const pre = 'enReadingPractice.u.' + did + '.';
    check(JSON.parse(d[pre + 'daily.v1']).days['2026-12-01'][sc5].full === 1 && d[pre + 'wordStars.v1'], '弟弟的每日紀錄、單字星星存在弟弟自己的 key');
    { const now2 = pick(d, ME_KEYS), diff = Object.keys(Object.assign({}, now2, before2)).filter(k => now2[k] !== before2[k]); check(diff.length === 0, '弟弟練習時：「我的學習」的所有個人紀錄一個字都沒變' + (diff.length ? '（變了：' + diff.map(k => k + ' ' + String(before2[k]).slice(0, 200) + ' → ' + String(now2[k]).slice(0, 200)).join(' / ') + '）' : '')); }
    check(!(KEY in d), '弟弟練習時：沒有建立「我的學習」的每日紀錄');

    // 3. 第三位學習者，念 1 句
    p = await go(ctx, HOME); await waitCard(p);
    await addLearner(p, '妹妹');
    await p.goto(B0 + L5 + '&daily=1&step=read'); await readAll(p, 1);
    await p.close();
    L = await learners(ctx);
    const mid = idOf(L, '妹妹');
    d = await dumpNow(ctx);
    const md = JSON.parse(d['enReadingPractice.u.' + mid + '.daily.v1']), dd = JSON.parse(d[pre + 'daily.v1']);
    check(md.days['2026-12-01'][sc5].s.length === 1 && !md.days['2026-12-01'][sc5].full && dd.days['2026-12-01'][sc5].full === 1, '三位學習者各自的每日紀錄：妹妹念 1 句、弟弟完整完成，互不影響');
    p = await go(ctx, 'record.html?sheet=' + SID); await p.waitForSelector('#recGrid .rc-d');
    check(/part/.test(await p.$eval('.rc-d[data-date="2026-12-01"]', e => e.className)) && (await p.textContent('#learnerTag')).includes('妹妹'), '學習紀錄頁：顯示妹妹的紀錄（12/1 有練習）和名字');
    await p.close();

    // 4. 改名、封存、還原、取消對應、重新對應
    p = await go(ctx, HOME); await waitCard(p);
    await switchTo(p, '弟弟');
    await openPanel(p);
    await p.click(`.lr-more[aria-label*="弟弟"]`); await p.fill('#lrRename', '哥哥'); await p.click('.lr-rename');
    await p.waitForSelector('.lr-msg');
    L = await learners(ctx);
    d = await dumpNow(ctx);
    check(L.list[did].name === '哥哥' && JSON.parse(d[pre + 'daily.v1']).days['2026-12-01'][sc5].full === 1, '改名「哥哥」：紀錄照樣在原本的 key（ID 沒變）');
    await p.click(`.lr-more[aria-label*="妹妹"]`); await p.click('.lr-archive'); await p.click('#cmOk');
    await p.waitForSelector('#lrArc');
    L = await learners(ctx);
    d = await dumpNow(ctx);
    check(L.list[mid].archived && d['enReadingPractice.u.' + mid + '.daily.v1'] && !(await p.$(`.lr-pick:has-text("妹妹")`)), '封存妹妹：不在清單、紀錄都還在');
    await p.click('#lrArc summary'); await p.click(`#lrArc .lr-restore`);
    await p.waitForSelector(`.lr-pick:has-text("妹妹")`);
    check(!(await learners(ctx)).list[mid].archived, '還原妹妹');
    await p.click('.lr-x');
    await switchTo(p, '小明');
    await openPanel(p);
    await p.click('#lrExam summary'); await p.click('#lrExam .lr-unlink'); await p.click('#cmOk');
    await p.waitForSelector('.lr-msg');
    L = await learners(ctx);
    d = await dumpNow(ctx);
    check(!L.list.me.exam && JSON.parse(d[EKEY]).students.a.name === '小明', '取消對應：小明的會考紀錄還在');
    await p.close();
    p = await go(ctx, 'exam.html?sheet=' + SID);
    await p.waitForSelector('.who-link b', { timeout: 15000 }).catch(() => {});   // 名單要等單字表讀完才出現
    const names = await p.$$eval('.who-link b', x => x.map(e => e.textContent).sort().join());
    check(names === '小明,小華', '重新打開會考單字本：列出還沒對應的小明、小華（' + names + '）');
    check((await examEnter(p, '小明')).includes('小明') && (await learners(ctx)).list.me.exam === 'a', '重新對應回小明');
    await p.close();
    const u2 = await signature(ctx);
    ['reading', 'vocabStars', 'battle', 'hidden', 'exam'].forEach(k => check(u2.sig[k] === m0.sig[k], '換回「我的學習（小明）」：畫面和正式版一樣（' + k + '）'));
    const atNew = await dumpNow(ctx);
    check(intact(atNew, SEED).length === 0, '新版操作完：既有紀錄都在 ' + intact(atNew, SEED).join(' / '));
    const others = pick(atNew, /^enReadingPractice\.u\./);

    // 5. 退回 2a+、2a、正式版，退回期間繼續練習（「我的學習」）
    for (const [name, dirV, day] of [['2a+', V2AP, '2026-12-02'], ['2a', V2A, '2026-12-03'], ['正式版', MAIN, null]]) {
      root = dirV;
      const b = await signature(ctx);
      check(b.errs.length === 0 && ['reading', 'battle', 'hidden', 'exam'].every(k => b.sig[k] === m0.sig[k]), '退回' + name + '：沒有程式錯誤，朗讀、對戰、隱藏魔王、會考單字本（小明）都和原本一樣 ' + JSON.stringify(b.sig) + b.errs.join(' / '));
      if (day) {
        p = await go(ctx, L5 + '&daily=1', day); await waitCard(p);
        await p.click('#dailyReadAlt'); await readAll(p, 1);
        await p.close();
      }
      d = await dumpNow(ctx);
      check(JSON.stringify(pick(d, /^enReadingPractice\.u\./)) === JSON.stringify(others) && d[LKEY] === atNew[LKEY], '退回' + name + '：其他學習者的紀錄、學習者名單都沒被動到（只是暫時看不到）');
      check(intact(d, SEED).length === 0, '退回' + name + '：既有紀錄都在 ' + intact(d, SEED).join(' / '));
    }
    d = await dumpNow(ctx);
    const meDaily = JSON.parse(d[KEY]);
    check(meDaily.lessons[sc5] && meDaily.lessons[sc5].plan.date === '2026-12-03' && meDaily.days['2026-12-02'][sc5].s.length === 1, '退回期間「我的學習」在 2a+、2a 都有練習（12/2、12/3）');

    // 6. 再升級到新版
    root = NEW;
    p = await go(ctx, HOME, '2026-12-03'); await waitCard(p);
    d = await lsAll(p);
    check(d[LKEY] === atNew[LKEY] && JSON.stringify(pick(d, /^enReadingPractice\.u\./)) === JSON.stringify(others), '再升級：學習者名單、哥哥和妹妹的紀錄都還在');
    check((await p.textContent('#learnerBar')).includes('小明'), '再升級：首頁還是「小明」（上次用的人）');
    await p.goto(B0 + 'record.html?sheet=' + SID); await p.waitForSelector('#recGrid .rc-d');
    const cls = await p.$$eval('.rc-d[data-date]', x => x.filter(e => /full|part/.test(e.className)).map(e => e.getAttribute('data-date')));
    check(cls.join() === '2026-12-02,2026-12-03', '再升級：「我的學習」退回期間練習的 12/2、12/3 都在學習紀錄裡（' + cls.join() + '）');
    await p.goto(B0 + HOME); await waitCard(p);
    await switchTo(p, '哥哥');
    await p.goto(B0 + 'record.html?sheet=' + SID); await p.waitForSelector('#recGrid .rc-d');
    check(/full/.test(await p.$eval('.rc-d[data-date="2026-12-01"]', e => e.className)), '再升級：哥哥 12/1 的完整完成還在');
    check(p.errs.length === 0, '沒有程式錯誤 ' + p.errs.join(' / '));
    await p.close();
    d = await dumpNow(ctx);
    check(intact(d, SEED).length === 0, '整個升級、退回、再升級：既有紀錄都在 ' + intact(d, SEED).join(' / '));
    // 關掉瀏覽器再打開
    await ctx.close();
    ctx = await persistCtx(dir);
    p = await go(ctx, HOME, '2026-12-03'); await waitCard(p);
    check((await p.textContent('#learnerBar')).includes('哥哥') && (await lsAll(p))[LKEY] === (await dumpNow(ctx))[LKEY], '關掉瀏覽器再打開：記得上次用的人（哥哥），名單沒變');
    await p.close();
    await ctx.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }

  if (PART !== 'D')
  { console.log('\n## B. 階段 2a（今天練到一半）→ 新版');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compat-lr-'));
    const ctx = await persistCtx(dir);
    root = V2A;
    let p = await ctx.newPage(); await p.goto(B0 + 'seed'); await p.evaluate(s => { localStorage.clear(); Object.keys(s).forEach(k => localStorage.setItem(k, s[k])); }, SEED); await p.close();
    p = await go(ctx, L5 + '&daily=1'); await waitCard(p);
    await Promise.all([p.waitForURL(/vocab\.html/), p.click('#dailyGo')]);
    await playWords(p);
    await Promise.all([p.waitForURL(/index\.html/), p.click('#toRead')]);
    await readAll(p, 1);
    await p.click('#dailyEnd [data-end="home"]'); await waitCard(p);
    const card = await cardText(p), at2a = await lsAll(p);
    await p.close();
    root = NEW;
    p = await go(ctx, L5 + '&daily=1'); await waitCard(p);
    check((await cardText(p)) === card, '升級：今日卡片和 2a 時完全一樣（' + card + '）');
    check((await recSum(p)).replace(/\s/g, '') === '本月有學習1天・完成每日任務0天', '升級：今天在 2a 練的算進學習紀錄');
    const d = await lsAll(p);
    check(Object.keys(at2a).every(k => d[k] === at2a[k] || k === 'enReadingPractice.settings.v1'), '升級：既有 key（含 2a 的每日紀錄）一個字都沒變');
    await p.click('#dailyGo'); await readAll(p, null, 1);
    const e = JSON.parse(await p.evaluate(k => localStorage.getItem(k), KEY)).days['2026-12-01'][sc5];
    check(e.full === 1 && e.w.length === 5, '升級後接著念完：今天完整完成（含 2a 練的 5 個字）');
    await p.goto(B0 + HOME); await waitCard(p);
    await addLearner(p, 'Amy');
    check(!(await p.evaluate(() => document.getElementById('dailyCard').innerText)).includes('練完'), '新增 Amy：今日卡片從頭開始（不是「我的學習」的進度）');
    check(p.errs.length === 0, '沒有程式錯誤 ' + p.errs.join(' / '));
    await p.close();
    await ctx.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }

  if (PART !== 'D')
  { console.log('\n## C. 階段 2a+（有學習日曆）→ 新版');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compat-lr-'));
    const ctx = await persistCtx(dir);
    root = V2AP;
    let p = await ctx.newPage(); await p.goto(B0 + 'seed'); await p.evaluate(s => { localStorage.clear(); Object.keys(s).forEach(k => localStorage.setItem(k, s[k])); }, SEED); await p.close();
    const f = await fullDay(ctx, L5);
    await f.page.close();
    p = await go(ctx, 'record.html?sheet=' + SID); await p.waitForSelector('#recGrid .rc-d');
    const stats = await p.$$eval('#recStats .rs b', x => x.map(e => e.textContent).join());
    const at = await lsAll(p);
    await p.close();
    root = NEW;
    p = await go(ctx, 'record.html?sheet=' + SID); await p.waitForSelector('#recGrid .rc-d');
    check((await p.$$eval('#recStats .rs b', x => x.map(e => e.textContent).join())) === stats && /full/.test(await p.$eval('.rc-d[data-date="2026-12-01"]', e => e.className)), '升級：學習紀錄頁的統計和日曆和 2a+ 一樣（' + stats + '）');
    const d = await lsAll(p);
    check(Object.keys(at).every(k => d[k] === at[k]), '升級：既有 key 一個字都沒變');
    check(await p.$eval('#learnerTag', e => e.hidden), '只有一位學習者：學習紀錄頁不顯示名字');
    await p.goto(B0 + HOME); await waitCard(p);
    await addLearner(p, 'Amy');
    await p.goto(B0 + 'record.html?sheet=' + SID); await p.waitForSelector('#recGrid .rc-d');
    check(!/full|part/.test(await p.$eval('.rc-d[data-date="2026-12-01"]', e => e.className)) && (await p.textContent('#recSince')).includes('還沒有紀錄'), 'Amy 的學習紀錄頁：空白（看不到「我的學習」的日曆）');
    await p.goto(B0 + HOME); await waitCard(p);
    await switchTo(p, '我的學習');
    await p.goto(B0 + 'record.html?sheet=' + SID); await p.waitForSelector('#recGrid .rc-d');
    check((await p.$$eval('#recStats .rs b', x => x.map(e => e.textContent).join())) === stats, '換回「我的學習」：日曆和統計照舊');
    check(p.errs.length === 0, '沒有程式錯誤 ' + p.errs.join(' / '));
    await p.close();
    await ctx.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }

  if (PART === 'D')
  { console.log('\n## D. 目前的正式版（有兩位學習者）→ 新版（打一場、配對一次）→ 退回目前的正式版');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'compat-lr-'));
    const ctx = await persistCtx(dir), REL = exportVersion('release', process.env.RELEASE_REF || 'eaddbc2');
    root = REL;
    let p = await ctx.newPage(); await p.goto(B0 + 'seed'); await p.evaluate(s => { localStorage.clear(); Object.keys(s).forEach(k => localStorage.setItem(k, s[k])); }, SEED); await p.close();
    p = await go(ctx, HOME); await waitCard(p); await addLearner(p, 'Amy'); await p.close();
    const f = await fullDay(ctx, L5); await f.page.goto(B0 + HOME); await waitCard(f.page); await switchTo(f.page, '我的學習'); await f.page.close();
    const s0 = await signature(ctx), before = await dumpNow(ctx), isAmy = k => /^enReadingPractice\.u\./.test(k);
    check(s0.errs.length === 0 && Object.keys(before).some(isAmy), '目前的正式版：我的學習、Amy 都有紀錄 ' + s0.errs.join(' / '));
    root = NEW;
    const s1 = await signature(ctx), d1 = await dumpNow(ctx);
    check(s1.errs.length === 0 && ['reading', 'vocabStars', 'battle', 'hidden', 'exam'].every(k => JSON.stringify(s1.sig[k]) === JSON.stringify(s0.sig[k])), '換成新版：每個畫面讀到的紀錄都一樣 ' + JSON.stringify(s1.sig) + s1.errs.join(' / '));
    const diff = (a, b) => Object.keys(Object.assign({}, a, b)).filter(k => a[k] !== b[k]);
    // 新版的對戰設定多一個背景音樂開關（music），其他設定不變
    const BS = 'enReadingPractice.battle.settings.v1', noMusic = o => { const x = JSON.parse(o); delete x.music; return JSON.stringify(x); };
    if (d1[BS] && noMusic(d1[BS]) === before[BS]) d1[BS] = before[BS];
    check(diff(before, d1).length === 0, '換成新版：只打開來看，' + Object.keys(before).length + ' 個 key 一個字都沒變、也沒有多出新的 key ' + diff(before, d1).map(k => k + '：' + before[k] + ' → ' + d1[k]).join(' / ').slice(0, 900));
    p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.goto(B0 + 'battle.html?sheet=' + SID + '&tab=八上&lesson=L6'); await p.waitForSelector('#setup:not([hidden])');
    await p.click('.diff-btn[data-diff="easy"]'); await p.click('#startBtn');
    for (let i = 0; i < 60 && await p.isHidden('#result'); i++) {
      await p.evaluate(() => { const q = BattleQuiz._q(), o = [...document.querySelectorAll('#options .opt')]; if (!q || !o.length || o.some(b => b.disabled)) return; const i = q.options.indexOf(q.answer); o.find(b => +b.dataset.i === i).click(); });
      await p.waitForTimeout(350);
    }
    check(await p.isVisible('#result'), '新版：打贏一場（輕鬆）');
    await p.goto(B0 + 'vocab.html?sheet=' + SID + '&tab=八上&lesson=L6'); await p.waitForSelector('#setup:not([hidden])'); await p.click('[data-mode="match"]'); await p.waitForSelector('#mGrid');
    await p.evaluate(() => { const n = VocabPractice._run().pairs.length; for (let i = 0; i < n; i++) ['en', 'zh'].forEach(k => { const c = VocabPractice._run().cards; document.querySelector('#mGrid .mcard[data-k="' + c.findIndex(x => x.i === i && x.kind === k) + '"]').click(); }); });
    await p.waitForSelector('.result-card'); check(p.errs.length === 0, '新版：配對完成，沒有程式錯誤 ' + p.errs.join(' / ')); await p.close();
    const d2 = await dumpNow(ctx), J = k => JSON.parse(d2[k]);
    check(Object.keys(d2).every(k => k in before), '新版沒有建立新的紀錄種類（key 和正式版一樣）');
    check(Object.keys(before).filter(isAmy).every(k => d2[k] === before[k]), '用「我的學習」玩，Amy 的紀錄一個字都沒變');
    const easy = J('enReadingPractice.battle.v1').best[SID + '|八上|L6|輕鬆'];
    check(easy && ['ms', 'combo', 'correct', 'total', 'date'].every(k => k in easy) && J('enReadingPractice.battle.v1').best[SID + '|八上|L6'].ms === 50000, '對戰紀錄格式不變，原本的「一般」紀錄還在');
    check(Object.values(J('enReadingPractice.wordStars.v1')[SID + '|八上']).every(x => x.s >= 0 && x.s <= 4 && x.t > 0), '單字星星格式不變（0～4 顆）');
    check(intact(d2, before, ['enReadingPractice.battle.settings.v1', 'enReadingPractice.vocab.settings.v1', 'enReadingPractice.settings.v1', 'enReadingPractice.wordStars.v1', 'enReadingPractice.vocab.v1', 'enReadingPractice.prefs.v1']).length === 0, '其他紀錄都在 ' + intact(d2, before).slice(0, 3).join(' / '));
    root = REL;
    const s2 = await signature(ctx);
    check(s2.errs.length === 0 && s2.sig.reading === s0.sig.reading && s2.sig.exam === s0.sig.exam && s2.sig.hidden && /輕鬆/.test(s2.sig.battle) && /50 秒/.test(s2.sig.battle), '退回正式版：讀得到原本的紀錄和新版打的紀錄（' + s2.sig.battle + '）' + s2.errs.join(' / '));
    p = await go(ctx, HOME); await waitCard(p); await switchTo(p, 'Amy'); await p.goto(B0 + L5); await waitCard(p).catch(() => {});
    check((await dumpNow(ctx))[Object.keys(before).filter(isAmy).find(k => /daily/.test(k))] === before[Object.keys(before).filter(isAmy).find(k => /daily/.test(k))], '退回正式版：Amy 的今日練習紀錄還在'); await p.close();
    await ctx.close(); fs.rmSync(dir, { recursive: true, force: true });
  }

  srv.close();
  await browser.close();
  process.exit(H.done() ? 1 : 0);
})().catch(e => { console.log('✘ 例外：' + e.stack); console.log('\n通過 ' + H.result().ok + '，失敗 ' + (H.result().bad + 1)); process.exit(1); });
