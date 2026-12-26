// 會考單字本：例句填空、錯題本、每週挑戰、答錯說明、月成績單、美式發音
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8768/';
const REPO = require('path').resolve(__dirname, '../..');
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const toCsv = rows => rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
let ok = 0, bad = 0; function check(c, m) { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } }

// ---------- 假資料：動作（動詞）、食物（名詞）、副詞 ----------
const V = [
  ['play', '玩', '', 'He played soccer yesterday.', '他昨天踢足球。'],
  ['stop', '停止', '', 'The bus stopped at the corner.', '公車在轉角停下來。'],
  ['make', '做', '過去式 made', 'I am making a cake.', '我正在做蛋糕。'],
  ['study', '讀書', '', 'She studies English every day.', '她每天讀英文。'],
  ['steal', '偷', '過去式 stole，過去分詞 stolen', 'Someone stole my bike.', '有人偷了我的腳踏車。'],
  ['go', '去', '', 'He went home.', '他回家了。'],
  ['be (am, is, are)', '是', '', 'She is my best friend.', '她是我最好的朋友。'],
  ['cook', '煮', '', 'Mom cooks dinner.', '媽媽煮晚餐。'],
  ['jump', '跳', '', '', ''], ['dance', '跳舞', '', '', ''], ['clean', '打掃', '', '', ''], ['walk', '走路', '', '', ''],
  ['wash', '洗', '', '', ''], ['watch', '觀看', '', '', ''], ['visit', '拜訪', '', '', ''], ['carry', '搬運', '', '', ''],
  ['sing', '唱歌', '', '', ''], ['begin', '開始', '', '', '']
];
const N = [
  ['apple', '蘋果', '', 'I eat an apple every day.', '我每天吃一顆蘋果。'],
  ['ice cream', '冰淇淋', '', 'I like ice cream very much.', '我非常喜歡冰淇淋。'],
  ['box', '盒子', '', 'There are two boxes on the desk.', '桌上有兩個盒子。'],
  ['banana', '香蕉', '', '', ''], ['egg', '蛋', '', '', ''], ['cup', '杯子', '', '', ''], ['dish', '盤子', '', '', ''],
  ['bus', '公車', '', '', ''], ['city', '城市', '', '', ''], ['child (children)', '小孩', '', 'The children are happy.', '孩子們很快樂。']
];
const A = [['a lot', '很多；非常', '', 'Thank you a lot.', '非常謝謝你。'], ['fast', '快地', '', '', ''], ['early', '早', '', '', ''], ['slowly', '慢慢地', '', '', '']];
const rows = [['課次', '編號', '單字', '詞性', '中文', '必背', '備註', '例句', '例句翻譯']];
let n = 0;
[['動作', 'v.', V], ['物品', 'n.', N], ['副詞', 'adv.', A]].forEach(([t, pos, list]) => list.forEach((x, i) => { n++; rows.push([i ? '' : t, n, x[0], pos, x[1], '✓', x[2], x[3], x[4]]); }));
const EXAM = toCsv(rows);
const tabs = [['會考單字', '3', EXAM]];
const html = `<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>${tabs.map(t => `items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>`;
async function sheetRoute(route) {
  const u = decodeURIComponent(route.request().url()); const h = { 'access-control-allow-origin': '*' };
  if (u.includes('/htmlview')) return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: html });
  return route.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: tabs[0][2] });
}
function initMocks() {
  window.__spoken = []; window.__voices = [];
  const ss = window.speechSynthesis;
  if (ss) {
    ss.speak = u => { window.__spoken.push(u.text); window.__voices.push(u.voice ? u.voice.lang : u.lang); setTimeout(() => u.onend && u.onend(), 20); };
    ss.cancel = () => {};
    if (localStorage.getItem('__mockVoices')) { window.SpeechSynthesisUtterance = function (t) { this.text = t; }; ss.getVoices = () => [
      { name: 'Daniel', lang: 'en-GB', voiceURI: 'gb-daniel' }, { name: 'Google UK English Female', lang: 'en-GB', voiceURI: 'gb-google' },
      { name: 'Samantha', lang: 'en-US', voiceURI: 'us-sam' }, { name: 'Karen', lang: 'en-AU', voiceURI: 'au-karen' }]; }
  }
  window.__EXAM_TODAY = localStorage.getItem('__fakeToday') || '2026-12-11';
  try { if (navigator.storage) navigator.storage.persist = () => Promise.resolve(true); } catch (e) {}
}
const KEY = 'enReadingPractice.exam.v1';
// 學生紀錄：stu 物件（w、days、stats、weeks）
function seedStore(students, cur) { return JSON.stringify({ v: 1, cur: cur || Object.keys(students)[0], students }); }
function stuObj(name, extra) {
  return Object.assign({ name, created: '2026-10-01', last: '', set: { daily: 5, adv: false, spell: false, grade: 0, focus: '', method: 'quiz' }, w: {}, days: {}, stats: {}, weeks: {} }, extra || {});
}
async function newCtx(browser, o = {}) {
  const ctx = await browser.newContext({ viewport: o.viewport || { width: 412, height: 800 }, hasTouch: true, isMobile: true });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://docs.google.com/**', sheetRoute);
  if (o.init) await ctx.addInitScript(o.init);
  if (o.store) await ctx.addInitScript(([k, v, d]) => { if (!localStorage.getItem('__seeded')) { localStorage.setItem(k, v); localStorage.setItem('__seeded', '1'); localStorage.setItem('enReadingPractice.exam.device.v1', '{"a2hs":1}'); if (d) localStorage.setItem('__fakeToday', d); } }, [KEY, o.store, o.today || '']);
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
async function setDay(page, d) { await page.evaluate(d => localStorage.setItem('__fakeToday', d), d); await page.reload(); await page.waitForSelector('#home:not([hidden])'); }
async function state(page) {
  return page.evaluate(() => {
    const r = ExamApp._run(), vis = id => { const e = document.querySelector(id); return !!e && !e.hidden && e.offsetParent !== null; };
    return { result: !!document.querySelector('#stage .result-card'), next: vis('#nextBtn'), reveal: vis('#reveal'), got: vis('#gotIt'),
      quiz: !!document.querySelector('#qOpts') && r && !r.locked, cloze: !!document.querySelector('#czSent'),
      en: r && r.queue && r.queue[0] && r.queue[0].w.en, type: r && r.queue && r.queue[0] && r.queue[0].type, ans: r && r.q && r.q.answer, retry: r && r.retryPhase };
  });
}
// 一路作答到結果畫面。wrong：要答錯的英文（每個字只錯第一次）；onCloze：遇到填空題時呼叫
async function drive(page, wrong = [], onQ) {
  const missed = new Set();
  for (let step = 0; step < 500; step++) {
    const s = await state(page);
    if (s.result) return true;
    if (s.next) await page.click('#nextBtn');
    else if (s.reveal) await page.click('#reveal');
    else if (s.got) { const m = wrong.includes(s.en) && !missed.has(s.en); if (m) missed.add(s.en); await page.click(m ? '#notYet' : '#gotIt'); }
    else if (s.quiz) {
      if (onQ) await onQ(s);
      const opts = await page.$$eval('#qOpts .opt', b => b.map(x => x.textContent.trim()));
      const m = wrong.includes(s.en) && !missed.has(s.en);
      if (m) missed.add(s.en);
      const i = m ? opts.findIndex(t => t !== s.ans) : opts.indexOf(s.ans);
      await page.click(`#qOpts .opt[data-i="${i}"]`);
    }
    await page.waitForTimeout(40);
  }
  return false;
}

(async () => {
  // ================= Node =================
  global.CONFIG = require('vm').runInNewContext(require('fs').readFileSync(REPO + '/config.js', 'utf8') + ';CONFIG');
  const E = require(REPO + '/exam-core.js');
  console.log('\n## 例句填空：在例句裡找目標字');
  const f = (en, ex, note, pos) => { const r = E.clozeFind({ en, ex, note, pos: pos || 'v.' }); return r ? r.text + (r.cat ? ':' + r.cat : '') : null; };
  check(f('apple', 'I eat an apple every day.', '', 'n.') === 'apple', '原形：apple');
  check(f('Apple', 'Apple pie is good.', '', 'n.') === 'Apple', '句首大寫也找得到，答案用句子裡的寫法：Apple');
  check(f('play', 'He played soccer.') === 'played:ed' && f('cook', 'Mom cooks dinner.') === 'cooks:s' && f('box', 'Two boxes.', '', 'n.') === 'boxes:s', '規則變化：-ed、-s、-es（played、cooks、boxes）');
  check(f('study', 'She studies hard.') === 'studies:s' && f('carry', 'He carried it.') === 'carried:ed', '-ies、-ied（studies、carried）');
  check(f('dance', 'They danced.') === 'danced:ed' && f('make', 'I am making a cake.') === 'making:ing' && f('stop', 'The bus stopped.') === 'stopped:ed' && f('run', 'He is running.') === 'running:ing',
    '-d、去 e 加 ing、重複字尾（danced、making、stopped、running）');
  check(f('lie', 'The cat is lying there.') === 'lying:ing', 'ie → ying（lying）');
  check(f('be (am, is, are…)', 'She is my best friend.') === 'is:irr', '括號裡的變化形：be (am, is, are…) → is');
  check(f('child (children)', 'The children are happy.', '', 'n.') === 'children:s', '括號裡的複數：children');
  check(f('steal', 'Someone stole my bike.', '過去式 stole，過去分詞 stolen') === 'stole:ed', '備註的不規則形：過去式 stole');
  check(f('ice cream', 'I like ice cream very much.', '', 'n.') === 'ice cream' && f('a lot', 'Thank you a lot.', '', 'adv.') === 'a lot', '多字單字：ice cream、a lot');
  check(f('get up', 'He gets up early.') === 'gets up:s', '動詞片語變第一個字：gets up');
  check(f('go', 'He went home.') === null, '找不到（went 沒有寫在備註）：不出');
  check(f('look forward to sth', 'I look forward to it.') === null && f('be good at…', 'He is good at math.') === null, '有 sth、… 的片語太複雜：不出');
  check(f('cat', 'I like my category.', '', 'n.') === null, '只算完整的字（category 不算 cat）');
  check(f('play', '') === null, '沒有例句：不出');

  console.log('\n## 字尾變化的拼字規則');
  const inf = (w, c) => E.inflectWord(w, c);
  const table = [['play', 'plays', 'played', 'playing'], ['stop', 'stops', 'stopped', 'stopping'], ['study', 'studies', 'studied', 'studying'], ['make', 'makes', null, 'making'],
    ['watch', 'watches', 'watched', 'watching'], ['visit', 'visits', 'visited', 'visiting'], ['die', 'dies', 'died', 'dying'], ['see', 'sees', null, 'seeing'],
    ['open', 'opens', 'opened', 'opening'], ['travel', 'travels', 'traveled', 'traveling'], ['begin', 'begins', null, 'beginning'], ['prefer', 'prefers', 'preferred', 'preferring'], ['control', 'controls', 'controlled', 'controlling'], ['go', null, null, 'going'], ['have', null, null, null]];
  table.push(['quiz', 'quizzes', 'quizzed', 'quizzing']);
  const badInf = table.filter(([w, s, ed, ing]) => inf(w, 's') !== s || inf(w, 'ed') !== ed || inf(w, 'ing') !== ing).map(x => x[0] + '→' + ['s', 'ed', 'ing'].map(c => inf(x[0], c)).join(','));
  check(!badInf.length, '14 個字的 -s／-ed／-ing 都正確（不規則、拼法不確定的不加）' + (badInf.length ? '：' + badInf.join(' ') : ''));
  check(JSON.stringify(E.noteForms('does（第三人稱單數）；did（過去式）；done（過去分詞）')) === '[]' && !E.noteForms('would 是 will 的過去式；Would you like').length && E.noteForms('過去式 laid，過去分詞 laid；不要和 lie（躺）搞混').map(x => x.form).join() === 'laid,laid',
    '備註只讀關鍵字後面緊接的英文（「did（過去式）」「過去式；Would you…」不會被誤讀）');
  check(f('refrigerator (fridge)', 'Put it in the fridge.', '', 'n.') === 'fridge' && f('wolf (wolves)', 'Wolves run fast.', '', 'n.') === 'Wolves:s', '名詞括號：同義字 fridge 算原形；wolves 算複數');
  check(E.inflectPhrase('ice cream', 's', 'n.') === 'ice creams' && E.inflectPhrase('get up', 'ed', 'v.') === null && E.inflectPhrase('wake up', 'ing', 'v.') === 'waking up', '片語：ice creams、waking up（get 不規則不加）');

  console.log('\n## 例句填空的選項');
  const pool = [];
  rows.slice(1).forEach(r => pool.push({ en: r[2], pos: r[3], zh: r[4], note: r[6], ex: r[7], exZh: r[8], lesson: 'x' }));
  const rank = (w, list) => list.slice(); rank.close = () => 0;
  const W = en => pool.find(x => x.en === en);
  const cq = (en, learned) => { const w = W(en); return E.clozeQuestion(w, E.clozeFind(w), pool, x => !learned || learned.includes(x.en), rank); };
  let q = cq('play');
  check(q && q.answer === 'played' && q.options.length === 4 && q.options.includes('played'), '答案用句子裡的形式：played');
  const ds = q.options.filter(o => o !== 'played');
  check(ds.every(o => /ed$/.test(o) || o === 'made') && !ds.some(o => /^(goed|maked|singed|begined|beed)$/.test(o)), '干擾選項都是過去式（made 來自備註），不規則動詞沒有亂加：' + ds.join('、'));
  const allEd = []; pool.filter(x => x.pos === 'v.').forEach(x => { const fm = E.formFor(x, 'ed'); if (fm) allEd.push(fm); });
  check(allEd.includes('stopped') && allEd.includes('carried') && allEd.includes('danced') && allEd.includes('stole') && allEd.includes('made') && !allEd.some(x => /^(goed|singed|begined|beginned)$/.test(x)),
    '同詞性的字套 -ed：stopped、carried、danced；備註有寫就用不規則形（stole、made）；go、sing、begin 不出');
  check(new Set(q.options.map(o => o.toLowerCase())).size === 4, '四個選項不重複');
  q = cq('cook');
  check(q && q.answer === 'cooks' && q.options.filter(o => o !== 'cooks').every(o => /(s|es|ies)$/.test(o) && !/^(gos|haves|bes)$/.test(o)), '-s 題的選項都套 -s／-es／-ies：' + q.options.join('、'));
  q = cq('make');
  check(q && q.answer === 'making' && q.options.filter(o => o !== 'making').every(o => /ing$/.test(o)), '-ing 題：' + q.options.join('、'));
  q = cq('steal');
  check(q && q.answer === 'stole' && q.options.filter(o => o !== 'stole').every(o => /ed$|^made$/.test(o)), '不規則形（stole）：干擾選項用過去式：' + q.options.join('、'));
  q = cq('be (am, is, are)');
  check(q && q.answer === 'is' && q.options.filter(o => o !== 'is').every(o => pool.some(x => x.pos === 'v.' && E.baseOf(x.en) === o)), '套不了變化（is）：改用不需要變化的原形動詞：' + q.options.join('、'));
  q = cq('box');
  check(q && q.answer === 'boxes' && q.options.filter(o => o !== 'boxes').every(o => /s$/.test(o)) && !q.options.some(o => /^(children|childs|childes)$/.test(o)), '名詞複數的選項：' + q.options.join('、'));
  q = cq('ice cream');
  check(q && q.answer === 'ice cream' && q.options.every(o => pool.some(x => x.pos === 'n.' && E.baseOf(x.en) === o) || o === 'ice cream'), '多字單字原形題：選項都是同詞性的名詞原形：' + q.options.join('、'));
  q = cq('a lot');
  check(q && q.options.length === 4 && q.options.filter(o => o !== 'a lot').every(o => ['fast', 'early', 'slowly'].includes(o)), '同詞性（副詞）：' + q.options.join('、'));
  q = cq('play', ['play', 'jump', 'cook', 'clean', 'walk']);
  check(q && q.options.filter(o => o !== 'played').every(o => ['jumped', 'cooked', 'cleaned', 'walked'].includes(o)), '學過的字優先：' + q.options.join('、'));
  const tiny = [W('play'), { en: 'go', pos: 'v.', zh: '去' }, { en: 'sing', pos: 'v.', zh: '唱' }, { en: 'jump', pos: 'v.', zh: '跳' }];
  const tq = E.clozeQuestion(tiny[0], E.clozeFind(tiny[0]), tiny, () => true, rank);
  check(tq && tq.options.filter(o => o !== 'played').sort().join() === 'go,jump,sing', '能套 -ed 的不到 3 個：改用原形（go、jump、sing）');
  check(E.clozeQuestion(tiny[0], E.clozeFind(tiny[0]), tiny.slice(0, 3), () => true, rank) === null, '同詞性的字不到 3 個：不出');
  const closeRank = (w, list) => list.slice(); closeRank.close = (a, b) => (a.en === 'jump' && b.en === 'walk') || (a.en === 'walk' && b.en === 'jump') ? 2 : 0;
  q = E.clozeQuestion(W('play'), E.clozeFind(W('play')), pool, x => ['jump', 'walk', 'cook', 'clean'].includes(x.en), closeRank);
  check(!(q.options.includes('jumped') && q.options.includes('walked')), '意思太像的兩個字不會同時當選項（沿用 closeness）：' + q.options.join('、'));
  q = E.clozeQuestion({ en: 'Apple', pos: 'n.', ex: 'Apple pie is good.' }, E.clozeFind({ en: 'Apple', pos: 'n.', ex: 'Apple pie is good.' }), pool, () => true, rank);
  check(q && q.options.every(o => /^[A-Z]/.test(o)), '句首的答案：選項也大寫開頭：' + q.options.join('、'));

  const pool2 = pool.concat([{ en: 'rain', pos: 'n./v.', zh: '雨', ex: "It's raining.", lesson: 'y' }, { en: 'noon', pos: 'n.', zh: '中午', lesson: 'y' }, { en: 'information', pos: 'n.', zh: '資訊', lesson: 'y' },
    { en: 'eleven', pos: 'n.', zh: '十一', lesson: '數字' }, { en: 'jeans', pos: 'n.', zh: '牛仔褲', lesson: 'y' }, { en: 'Monday', pos: 'n.', zh: '星期一', lesson: 'y' }, { en: 'cup', pos: 'n.', zh: '杯子', lesson: 'y' }]);
  q = E.clozeQuestion(pool2[pool2.length - 7], E.clozeFind(pool2[pool2.length - 7]), pool2, () => true, rank);
  check(q && q.options.every(o => /ing$/.test(o)) && !q.options.some(o => /nooning|appleing|cuping/.test(o)), 'rain（n./v.）出 -ing 題：只挑動詞：' + q.options.join('、'));
  let badO = []; for (let i = 0; i < 30; i++) { const qq = E.clozeQuestion(W('box'), E.clozeFind(W('box')), pool2, () => true, rank); badO = badO.concat(qq.options.filter(o => /informations|elevens|jeanses|Mondays/.test(o))); }
  check(!badO.length, '複數題不挑不可數、數字、大寫、本來就是複數的字' + (badO.length ? '：' + badO.join('、') : ''));

  console.log('\n## 錯題本');
  const st = E.current((() => { const s = E.emptyStore(); E.addStudent(s, 'A', '2026-12-01'); return s; })());
  E.learn(st, 'x|v.', '2026-12-01');
  let g = E.grade(st, 'x|v.', false, '2026-12-02');
  check(st.w['x|v.'].st === 'r' && st.w['x|v.'].x === 1 && st.w['x|v.'].b === 1 && E.bookKeys(st).join() === 'x|v.', '答錯：加入錯題本（錯 1 次）、回第 1 盒');
  g = E.grade(st, 'x|v.', true, '2026-12-03');
  check(!g.grad && st.w['x|v.'].st === 'r' && st.w['x|v.'].c === 1 && st.w['x|v.'].b === 2, '答對 1 次：還在錯題本，盒子照樣往前');
  g = E.grade(st, 'x|v.', false, '2026-12-04');
  check(st.w['x|v.'].c === 0 && st.w['x|v.'].x === 2 && st.w['x|v.'].b === 1, '又錯：連續答對歸零、錯 2 次、回第 1 盒');
  E.grade(st, 'x|v.', true, '2026-12-05'); g = E.grade(st, 'x|v.', true, '2026-12-06');
  check(g.grad && st.w['x|v.'].st === '' && !E.bookKeys(st).length, '連續答對 2 次：畢業、離開錯題本');
  E.mark(st, 'y|n.', 'review', '2026-12-06');
  check(E.bookKeys(st).includes('y|n.') && !st.w['y|n.'].x, '自己按「需複習」：也加入錯題本（錯 0 次）');

  console.log('\n## 每週挑戰');
  check(E.isWeekend('2026-12-12') && E.isWeekend('2026-12-13') && !E.isWeekend('2026-12-11') && !E.isWeekend('2026-12-14'), '依日期開放：週六、週日開，週五、週一不開');
  check(E.weekStart('2026-12-13') === '2026-12-07' && E.weekStart('2026-12-07') === '2026-12-07' && E.weekStart('2027-01-02') === '2026-12-28', '本週＝週一到週日（跨年也對）');
  const ww = []; for (let i = 0; i < 40; i++) ww.push({ en: 'w' + i, pos: 'n.', zh: 'z' + i });
  const s5 = E.current((() => { const s = E.emptyStore(); E.addStudent(s, 'B', '2026-11-01'); return s; })());
  for (let i = 0; i < 6; i++) s5.w['w' + i + '|n.'] = { b: 2, st: '', seen: '2026-12-0' + (8 + (i % 2)), t: '2026-12-09' };   // 本週學的
  s5.w['w10|n.'] = { b: 1, st: 'r', seen: '2026-11-03', t: '2026-12-01', x: 2 };   // 錯題本
  for (let i = 20; i < 40; i++) s5.w['w' + i + '|n.'] = { b: 3, st: '', seen: '2026-11-01', t: '2026-11-' + String(i - 9).padStart(2, '0') };   // 以前學的
  let wp = E.weeklyPick(s5, ww, '2026-12-12');
  check(wp.keys.length === 20 && wp.week === 6 && wp.book === 1 && wp.fill === 13, '本週 6 個＋錯題本 1 個，不足 20 用以前的字補 13 個');
  check(wp.keys.slice(7).join() === ['w20', 'w21', 'w22', 'w23', 'w24', 'w25', 'w26', 'w27', 'w28', 'w29', 'w30', 'w31', 'w32'].map(x => x + '|n.').join(), '補題：最久沒練的先');
  check(new Set(wp.keys).size === 20, '題目不重複');
  let wr = E.weekRecord(s5, '2026-12-12', 70); wr = E.weekRecord(s5, '2026-12-13', 60);
  check(s5.weeks['2026-12-07'].best === 70 && s5.weeks['2026-12-07'].plays === 2 && !wr.isBest, '一週可以重玩，紀錄保留最高分（70、60 → 70）');
  wr = E.weekRecord(s5, '2026-12-13', 85);
  check(wr.isBest && s5.weeks['2026-12-07'].best === 85, '更高分會更新（85）');

  console.log('\n## 月成績單（跨月）');
  const s6 = E.current((() => { const s = E.emptyStore(); E.addStudent(s, 'C', '2026-10-01'); return s; })());
  ['2026-11-03', '2026-11-04', '2026-11-05', '2026-11-20'].forEach(d => { s6.days[d] = { rev: [], new: [], rd: [], nd: [], done: true }; s6.stats[d] = { n: 5, q: 10, c: 8, ck: 1, m: 0 }; });
  ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-08', '2026-12-09'].forEach((d, i) => { s6.days[d] = { rev: [], new: [], rd: [], nd: [], done: i !== 5 }; s6.stats[d] = { n: 4, q: 20, c: 18, ck: i !== 5 ? 1 : 0, m: i === 0 ? 2 : 0 }; });
  s6.weeks = { '2026-11-02': { best: 60, plays: 1, date: '2026-11-07' }, '2026-11-30': { best: 90, plays: 2, date: '2026-12-05' }, '2026-12-07': { best: 75, plays: 1, date: '2026-12-12' } };
  const D = E.monthStats(s6, '2026-12'), Nv = E.monthStats(s6, '2026-11'), O = E.monthStats(s6, '2026-10');
  check(D.ck === 5 && D.n === 24 && D.m === 2 && D.q === 120 && D.acc === 90 && D.longest === 4, '12 月：打卡 5 天、新學 24、熟記 2、練習 120 題、答對率 90%、最長連續 4 天');
  check(D.wk === 2 && D.wkBest === 90, '12 月每週挑戰：完成 2 次、最高 90 分（以完成日期算月份）');
  check(Nv.ck === 4 && Nv.n === 20 && Nv.q === 40 && Nv.acc === 80 && Nv.longest === 3 && Nv.wk === 1 && Nv.wkBest === 60, '11 月：打卡 4、新學 20、40 題、80%、最長 3 天、挑戰 1 次 60 分');
  check(!O.has && O.acc === null, '10 月沒有紀錄：has=false（畫面顯示「—」）');
  check(E.prevMonth('2027-01') === '2026-12' && E.prevMonth('2026-12') === '2026-11', '上個月：跨年也對');

  const browser = await chromium.launch();
  const Y = '2026-12-10', T = '2026-12-11';
  const learned = (en, pos, extra) => [en.toLowerCase() + '|' + pos, Object.assign({ b: 1, st: '', due: T, seen: Y, t: Y }, extra || {})];
  const baseW = Object.fromEntries([['play', 'v.'], ['stop', 'v.'], ['make', 'v.'], ['study', 'v.'], ['steal', 'v.'], ['cook', 'v.'], ['jump', 'v.'], ['clean', 'v.'], ['walk', 'v.'], ['box', 'n.'], ['apple', 'n.']].map(([e, p]) => learned(e, p)));

  // ================= 例句填空（畫面） =================
  console.log('\n## 例句填空（複習的小測驗）');
  { const ctx = await newCtx(browser, { store: seedStore({ s1: stuObj('小明', { w: baseW }) }), today: T });
    const page = await openPage(ctx);
    await page.waitForSelector('#home:not([hidden])');
    await page.click('#goBtn');
    let seen = null, rightSeen = null;
    await drive(page, [], async s => {
      if (!s.cloze) return;
      const info = await page.evaluate(() => ({ sent: document.querySelector('#czSent').textContent, zh: !document.querySelector('#czZh').hidden && document.querySelector('#czZh').textContent, exZh: ExamApp._run().q.item.w.exZh, opts: [...document.querySelectorAll('#qOpts .opt')].map(b => b.textContent.trim()) }));
      if (!seen) { seen = Object.assign({ en: s.en, ans: s.ans }, info); rightSeen = { en: s.en, ex: await page.evaluate(() => ExamApp._run().q.item.w.ex) }; }
    });
    check(seen && /______/.test(seen.sent) && !!seen.zh && seen.zh === seen.exZh && seen.opts.length === 4 && seen.opts.includes(seen.ans), '例句填空：句子挖空、作答前就顯示中文翻譯（' + (seen && seen.zh) + '）、4 個英文選項（' + (seen && seen.sent) + '：' + (seen && seen.opts.join('、')) + '）');
    const spk = await page.evaluate(() => window.__spoken);
    check(rightSeen && spk.includes(rightSeen.ex), '作答後念出整句：' + (rightSeen && rightSeen.ex));
    check(page.errs.length === 0, '沒有程式錯誤' + (page.errs.length ? '：' + page.errs.join(' / ') : ''));
    await ctx.close(); }
  { // 用 hook 在第一題就出填空：把方法設成小測驗、只複習 steal，第 1 題（index 0）是 en2zh；改從單字表「練錯題」不行，所以直接檢查 clozeQ
    const ctx = await newCtx(browser, { store: seedStore({ s1: stuObj('小明', { w: Object.fromEntries([learned('steal', 'v.'), learned('play', 'v.'), learned('cook', 'v.')]) }) }), today: T });
    const page = await openPage(ctx);
    await page.waitForSelector('#home:not([hidden])');
    const cz = await page.evaluate(() => { const w = ExamApp._data.words.find(x => x.en === 'steal'); return ExamApp.clozeQ(w); });
    check(cz && cz.answer === 'stole' && cz.options.length === 4, '畫面用的填空題：stole（選項 ' + (cz && cz.options.join('、')) + '）');
    const none = await page.evaluate(() => { const w = ExamApp._data.words.find(x => x.en === 'go'); return ExamApp.clozeQ(w); });
    check(none === null, 'go（例句是 went、備註沒寫）：不出填空題');
    await page.click('#goBtn');
    let czDone = false;
    for (let i = 0; i < 60 && !czDone; i++) {
      const s = await state(page);
      if (s.result) break;
      if (s.quiz && s.cloze) {
        const opts = await page.$$eval('#qOpts .opt', b => b.map(x => x.textContent.trim()));
        await page.click(`#qOpts .opt[data-i="${opts.findIndex(t => t !== s.ans)}"]`);
        await page.waitForSelector('#qReveal:not([hidden])');
        const rv = await txt(page, '#qReveal');
        const sent = await txt(page, '#czSent'), zh = await page.$eval('#czZh', e => !e.hidden && e.textContent);
        check(rv.includes('答案是 ' + s.ans) && (s.en !== 'steal' || rv.includes('過去式 stole')), '填空答錯：顯示正確答案和備註：' + rv);
        check(!sent.includes('______') && sent.includes(s.ans) && !!zh, '作答後：答案填進句子、顯示中文翻譯（' + zh + '）');
        check(await page.$eval('#qReveal', e => getComputedStyle(e).color) !== 'rgb(208, 52, 44)', '答錯不用紅字');
        czDone = true;
      } else if (s.quiz) {
        const opts = await page.$$eval('#qOpts .opt', b => b.map(x => x.textContent.trim()));
        await page.click(`#qOpts .opt[data-i="${opts.indexOf(s.ans)}"]`);
      }
      await page.waitForTimeout(60);
    }
    check(czDone, '複習時出現例句填空題');
    await ctx.close(); }

  console.log('\n## 答錯時說明（看英文選中文）');
  { const ctx = await newCtx(browser, { store: seedStore({ s1: stuObj('小明', { w: Object.fromEntries([learned('steal', 'v.'), learned('make', 'v.')]) }) }), today: T });
    const page = await openPage(ctx);
    await page.waitForSelector('#home:not([hidden])');
    await page.click('#goBtn');
    let rv = '', ww = null;
    for (let i = 0; i < 100 && !ww; i++) {
      const s = await state(page);
      if (s.quiz) {
        const opts = await page.$$eval('#qOpts .opt', b => b.map(x => x.textContent.trim()));
        if (s.type !== 'cloze') {
          ww = await page.evaluate(() => { const w = ExamApp._run().q.item.w; return { en: w.en, note: w.note, ex: w.ex, exZh: w.exZh }; });
          await page.click(`#qOpts .opt[data-i="${opts.findIndex(t => t !== s.ans)}"]`);
          await page.waitForSelector('#qReveal:not([hidden])');
          rv = await txt(page, '#qReveal');
        } else await page.click(`#qOpts .opt[data-i="${opts.indexOf(s.ans)}"]`);
      }
      await page.waitForTimeout(60);
    }
    check(ww && rv.includes(ww.note) && rv.includes(ww.ex) && rv.includes(ww.exZh), '顯示正確答案、備註、例句和翻譯：' + rv);
    const st1 = await cur(page);
    check(st1.w[ww.en + '|v.'].st === 'r' && st1.w[ww.en + '|v.'].x === 1, '答錯的字自動加入錯題本');
    await ctx.close(); }

  // ================= 錯題本（畫面） =================
  console.log('\n## 錯題本：列表、練錯題、畢業');
  { const w = Object.assign({}, baseW, Object.fromEntries([learned('play', 'v.', { st: 'r', x: 3, b: 1, due: '2026-12-20' }), learned('cook', 'v.', { st: 'r', x: 1, b: 1, due: '2026-12-20' })]));
    const ctx = await newCtx(browser, { store: seedStore({ s1: stuObj('小明', { w }) }), today: T });
    const page = await openPage(ctx);
    await page.waitForSelector('#home:not([hidden])');
    check((await txt(page, '#bookBox')).includes('錯題本：2 個字') && await page.isVisible('#bookBox .go-book'), '首頁：錯題本 2 個字、練錯題');
    await page.click('#bookBox .go-review');
    await page.waitForSelector('#list:not([hidden])');
    check(await page.$eval('#lFilter [data-v="review"]', b => b.getAttribute('aria-pressed') === 'true' && b.textContent.includes('錯題本')), '「看錯題本」打開單字表的錯題本');
    const rowsT = await page.$$eval('#wordList li[data-k]', l => l.map(x => x.textContent.replace(/\s+/g, ' ')));
    check(rowsT.length === 2 && rowsT.some(t => t.includes('play') && t.includes('錯 3 次')) && rowsT.some(t => t.includes('cook') && t.includes('錯 1 次')), '列表顯示錯幾次：' + rowsT.join(' / '));
    check((await txt(page, '#lPractice')).includes('練錯題（2 個）'), '按鈕：練錯題（2 個）');
    await page.click('#lPractice');
    await drive(page);
    let s1 = await cur(page);
    check(s1.w['play|v.'].st === 'r' && s1.w['play|v.'].c === 1, '練錯題全對 1 次：還在錯題本（連續 1 次）');
    check(!(await page.isVisible('#gradToast')), '還沒畢業：沒有提示');
    await page.click('#toHome');
    await page.click('#bookBox .go-book');
    let toast = null;
    for (let i = 0; i < 400; i++) {
      const s = await state(page);
      if (s.result) break;
      if (s.quiz) { const opts = await page.$$eval('#qOpts .opt', b => b.map(x => x.textContent.trim())); await page.click(`#qOpts .opt[data-i="${opts.indexOf(s.ans)}"]`); if (!toast && await page.isVisible('#gradToast')) toast = await txt(page, '#gradToast'); }
      await page.waitForTimeout(40);
    }
    check(toast && toast.includes('畢業了！'), '第 2 次又答對：顯示「畢業了！」：' + toast);
    s1 = await cur(page);
    check(s1.w['play|v.'].st !== 'r' && s1.w['cook|v.'].st !== 'r', '兩個字都移出錯題本');
    await page.click('#toHome');
    check((await txt(page, '#bookBox')).includes('錯題本：0 個字'), '首頁：錯題本 0 個字');
    // 單字表按「需複習」加入錯題本
    await page.click('#examNav [data-go="list"]');
    await page.click('#lFilter [data-v="all"]');
    await page.click('#wordList li[data-k="banana|n."] [data-mark="review"]');
    await page.click('#lFilter [data-v="review"]');
    check((await txt(page, '#wordList')).includes('banana') && (await txt(page, '#wordList')).includes('自己加入'), '自己按「需複習」：加入錯題本（顯示「自己加入」）');
    check(page.errs.length === 0, '沒有程式錯誤' + (page.errs.length ? '：' + page.errs.join(' / ') : ''));
    await ctx.close(); }

  // ================= 每週挑戰（畫面） =================
  console.log('\n## 每週挑戰');
  { const w = {};
    // 本週（12/7～）學的 5 個字、錯題本 1 個、以前學的 20 個
    ['play', 'stop', 'make', 'study', 'cook'].forEach(e => { w[e + '|v.'] = { b: 2, st: '', due: '2026-12-20', seen: '2026-12-08', t: '2026-12-09' }; });
    w['steal|v.'] = { b: 1, st: 'r', x: 1, due: '2026-12-20', seen: '2026-11-02', t: '2026-12-01' };
    ['jump', 'dance', 'clean', 'walk', 'wash', 'watch', 'visit', 'carry'].forEach((e, i) => { w[e + '|v.'] = { b: 3, st: '', due: '2026-12-25', seen: '2026-11-01', t: '2026-11-1' + i }; });
    ['apple', 'banana', 'egg', 'cup', 'dish', 'bus', 'city', 'box', 'ice cream'].forEach((e, i) => { w[e + '|n.'] = { b: 3, st: '', due: '2026-12-25', seen: '2026-11-01', t: '2026-11-2' + i }; });
    ['fast', 'early', 'slowly'].forEach(e => { w[e + '|adv.'] = { b: 3, st: '', due: '2026-12-25', seen: '2026-10-01', t: '2026-10-05' }; });
    const ctx = await newCtx(browser, { store: seedStore({ s1: stuObj('小明', { w }) }), today: '2026-12-11' });
    const page = await openPage(ctx);
    await page.waitForSelector('#home:not([hidden])');
    check((await txt(page, '#weeklyTitle')).includes('週末有每週挑戰') && (await txt(page, '#weeklyText')).includes('本週已學 5 個新字') && await page.isHidden('#weeklyBtn'), '平日（週五）：預告「週末有每週挑戰」、不能開始');
    await setDay(page, '2026-12-12');
    check((await txt(page, '#weeklyTitle')).includes('每週挑戰開放中') && await page.isVisible('#weeklyBtn'), '週六：開放');
    check((await txt(page, '#weeklyText')).startsWith('20 題：本週學的字 5 個・錯題本 1 個・以前的字 14 個'), await txt(page, '#weeklyText'));
    await page.click('#weeklyBtn');
    await page.waitForSelector('#qOpts');
    const r0 = await page.evaluate(() => { const r = ExamApp._run(); return { n: r.totalN, types: r.queue.map(x => x.type) }; });
    check(r0.n === 20, '20 題');
    check(r0.types.includes('en2zh') && r0.types.includes('listen') && r0.types.includes('cloze'), '三種題型混合：' + [...new Set(r0.types)].join('、'));
    const wrongs = ['play', 'apple', 'fast'];
    let sawRetry = false, retryWords = [];
    const missed = new Set();
    for (let i = 0; i < 600; i++) {
      const s = await state(page);
      if (s.result) break;
      if (s.quiz) {
        if (s.retry) { sawRetry = true; retryWords.push(s.en); }
        const opts = await page.$$eval('#qOpts .opt', b => b.map(x => x.textContent.trim()));
        const m = wrongs.includes(s.en) && !missed.has(s.en); if (m) missed.add(s.en);
        await page.click(`#qOpts .opt[data-i="${m ? opts.findIndex(t => t !== s.ans) : opts.indexOf(s.ans)}"]`);
      }
      await page.waitForTimeout(40);
    }
    check(sawRetry && retryWords.sort().join() === 'apple,fast,play', '答錯的 3 題最後再考一次：' + retryWords.join('、'));
    const res = await txt(page, '#stage');
    check(res.includes('本週挑戰完成') && res.includes('答對 17 / 20 題') && res.includes('85 分'), '完成：徽章、答對 17 / 20、85 分');
    let s1 = await cur(page);
    check(s1.weeks['2026-12-07'].best === 85 && s1.weeks['2026-12-07'].plays === 1, '記錄每週分數（週一 12/7：85 分）');
    check(s1.w['play|v.'].st === 'r', '挑戰答錯的字加入錯題本');
    // 重玩：低分不蓋掉
    await page.click('#wkAgain');
    for (let i = 0; i < 4000; i++) {
      const s = await state(page);
      if (s.result) break;
      if (s.quiz) { const opts = await page.$$eval('#qOpts .opt', b => b.map(x => x.textContent.trim())); const first = !(await page.evaluate(en => { const r = ExamApp._run(); return Object.keys(r.first).some(k => k.startsWith(en.toLowerCase() + '|')); }, s.en)); await page.click(`#qOpts .opt[data-i="${first ? opts.findIndex(t => t !== s.ans) : opts.indexOf(s.ans)}"]`); }
      await page.waitForTimeout(30);
    }
    s1 = await cur(page);
    check(s1.weeks['2026-12-07'].best === 85 && s1.weeks['2026-12-07'].plays === 2 && (await txt(page, '#stage')).includes('本週最高分：85 分'), '重玩 0 分：紀錄保留最高分 85');
    await page.click('#toHome');
    check((await txt(page, '#weeklyText')).includes('本週已完成・最高 85 分') && (await txt(page, '#weeklyBtn')).includes('再挑戰一次'), '首頁顯示本週已完成、最高分');
    await setDay(page, '2026-12-14');
    check((await txt(page, '#weeklyTitle')).includes('週末有每週挑戰'), '下週一：又變成預告');
    check(page.errs.length === 0, '沒有程式錯誤' + (page.errs.length ? '：' + page.errs.join(' / ') : ''));
    await ctx.close(); }

  // ================= 月成績單（畫面） =================
  console.log('\n## 月成績單');
  { const days = {}, stats = {};
    ['2026-11-03', '2026-11-04', '2026-11-05', '2026-11-20'].forEach(d => { days[d] = { rev: [], new: [], rd: [], nd: [], done: true }; stats[d] = { n: 5, q: 10, c: 8, ck: 1, m: 0 }; });
    ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-08'].forEach((d, i) => { days[d] = { rev: [], new: [], rd: [], nd: [], done: true }; stats[d] = { n: 4, q: 20, c: 18, ck: 1, m: i === 0 ? 2 : 0 }; });
    const weeks = { '2026-11-02': { best: 60, plays: 1, date: '2026-11-07' }, '2026-11-30': { best: 90, plays: 2, date: '2026-12-05' } };
    const other = stuObj('小華', { stats: { '2026-12-02': { n: 99, q: 99, c: 99, ck: 1, m: 9 } }, days: { '2026-12-02': { rev: [], new: [], rd: [], nd: [], done: true } } });
    const ctx = await newCtx(browser, { viewport: { width: 360, height: 640 }, store: seedStore({ s1: stuObj('小明', { days, stats, weeks }), s2: other }, 's1'), today: '2026-12-09' });
    const page = await openPage(ctx);
    await page.waitForSelector('#home:not([hidden])');
    await page.click('#reportBtn');
    await page.waitForSelector('#report:not([hidden])');
    check((await txt(page, '.rp-head')).includes('會考單字本') && /2026\/12\/09 \d\d:\d\d/.test(await txt(page, '#rpTime')), '最上面：會考單字本、目前日期時間（' + await txt(page, '#rpTime') + '）');
    check((await txt(page, '.rp-title')) === '小明・2026 年 12 月成績單', '學生名字、月份：' + await txt(page, '.rp-title'));
    const rowsR = await page.$$eval('#rpTable tbody tr', l => l.map(r => [...r.children].map(c => c.textContent.replace(/\s+/g, ' ').trim())));
    const R = Object.fromEntries(rowsR.map(r => [r[0], r.slice(1)]));
    check(R['打卡天數'][0] === '5天' && R['打卡天數'][1] === '4天', '打卡天數：本月 5、上月 4（' + R['打卡天數'].join(' / ') + '）');
    check(R['新學字數'][0] === '20個' && R['新學字數'][1] === '20個', '新學字數：20 / 20');
    check(R['熟記字數'][0] === '2個' && R['練習題數'][0] === '100題' && R['練習題數'][1] === '40題', '熟記 2、練習 100 / 40 題');
    check(R['答對率'][0] === '90%' && R['答對率'][1] === '80%', '答對率 90% / 80%');
    check(R['每週挑戰'][0].includes('1次') && R['每週挑戰'][0].includes('最高 90 分') && R['每週挑戰'][1].includes('最高 60 分'), '每週挑戰：' + R['每週挑戰'].join(' / '));
    check(R['最長連續'][0] === '4天' && R['最長連續'][1] === '3天', '本月最長連續 4 天、上月 3 天');
    const ups = await page.$$eval('#rpTable tbody tr', l => l.filter(r => r.querySelector('.rp-up')).map(r => r.firstElementChild.textContent));
    check(ups.join() === '打卡天數,熟記字數,練習題數,答對率,每週挑戰,最長連續', '比上月進步的有向上箭頭（新學字數一樣、沒有箭頭）：' + ups.join('、'));
    check(await page.$$eval('#rpCal i.on', l => l.map(x => x.dataset.date).join()) === '2026-12-01,2026-12-02,2026-12-03,2026-12-04,2026-12-08', '本月打卡小日曆（只有小明的，不含小華）');
    check((await txt(page, '.rp-tip')).includes('可以截圖給老師或家長看喔！'), '下方提示');
    const fit = await page.evaluate(() => { const c = document.querySelector('.rp-card').getBoundingClientRect(); return { bottom: c.bottom, w: document.documentElement.scrollWidth }; });
    check(fit.bottom <= 640 && fit.w <= 360, '360×640 一個畫面放得下整張成績單（底部 ' + Math.round(fit.bottom) + 'px）');
    await page.screenshot({ path: require('path').join(process.env.OUT || '.', 'rp-360.png') });
    await page.setViewportSize({ width: 1920, height: 1080 }); await page.screenshot({ path: require('path').join(process.env.OUT || '.', 'rp-1920.png') }); await page.setViewportSize({ width: 360, height: 640 });
    await page.click('#rpBack');
    check(await page.isVisible('#home'), '回去：回到今天');
    // 上個月沒有紀錄
    await setDay(page, '2027-01-03');
    await page.click('#examNav [data-go="progress"]');
    await page.click('#reportBtn2');
    const rowsJ = await page.$$eval('#rpTable tbody tr', l => l.map(r => [...r.children].map(c => c.textContent.replace(/\s+/g, ' ').trim())));
    check((await txt(page, '.rp-title')).includes('2027 年 1 月') && rowsJ.find(r => r[0] === '打卡天數')[2] === '5天', '跨年：1 月的上個月是 12 月（5 天）');
    await page.click('#rpBack');
    check(await page.isVisible('#progress'), '從進度頁進去，回去回到進度頁');
    await setDay(page, '2026-11-10');
    await page.click('#reportBtn');
    const rowsO = await page.$$eval('#rpTable tbody tr', l => l.map(r => r[2] = [...r.children].map(c => c.textContent.trim())[2]));
    check(rowsO.every(x => x === '—') && await page.$$eval('.rp-up', l => l.length) === 0, '上月（10 月）沒有紀錄：全部顯示「—」、沒有箭頭');
    // 換成小華：分開
    await page.click('#rpBack');
    // 全站學習者：新增學習者「小華」，第一次打開會考單字本時選「小華」那一份紀錄
    await page.click('#whoBtn'); await page.waitForSelector('#lrPanel');
    await page.fill('#lrNew', '小華'); await Promise.all([page.waitForNavigation(), page.click('.lr-addbtn')]);
    await page.waitForSelector('.who-link'); await page.click('.who-link:has-text("小華")'); await page.click('#cmOk');
    await page.waitForSelector('#home:not([hidden])');
    await setDay(page, '2026-12-09');
    await page.click('#reportBtn');
    const rowsH = await page.$$eval('#rpTable tbody tr', l => l.map(r => [...r.children].map(c => c.textContent.replace(/\s+/g, ' ').trim())));
    check(rowsH.find(r => r[0] === '新學字數')[1] === '99個' && rowsH.find(r => r[0] === '熟記字數')[1] === '9個' && rowsH.find(r => r[0] === '每週挑戰')[1] === '0次', '小華的成績單只算小華的（新學 99、熟記 9、沒有小明的挑戰）');
    check(page.errs.length === 0, '沒有程式錯誤' + (page.errs.length ? '：' + page.errs.join(' / ') : ''));
    await ctx.close(); }

  console.log('\n## 每天的統計');
  { const ctx = await newCtx(browser, { store: seedStore({ s1: stuObj('小明', { w: Object.fromEntries([learned('play', 'v.'), learned('cook', 'v.')]) }) }), today: T });
    const page = await openPage(ctx);
    await page.waitForSelector('#home:not([hidden])');
    await page.click('#methodSeg [data-v="quiz"]');
    await page.click('#goBtn');
    await drive(page, ['cook']);
    await page.click('#toNew');
    await drive(page);
    const s1 = await cur(page), d = s1.stats[T];
    check(d && d.n === 5 && d.ck === 1, '今天：新學 5 個、打卡（' + JSON.stringify(d) + '）');
    check(d.q >= 7 && d.c === d.q - 1, '練習題數、答對題數（第一次作答才算；cook 錯 1 題）：' + d.q + ' 題答對 ' + d.c);
    await ctx.close(); }

  console.log('\n## 課堂模式：不顯示成績單');
  { const ctx = await newCtx(browser);
    const page = await openPage(ctx, 'exam.html?sheet=' + SID + '&class=1');
    await page.waitForSelector('#home:not([hidden])');
    check(await page.isHidden('#reportBtn'), '首頁沒有月成績單按鈕');
    await page.click('#examNav [data-go="progress"]');
    check(await page.isHidden('#reportBtn2'), '進度頁也沒有');
    check(await page.evaluate(k => localStorage.getItem(k), KEY) === null, '不寫入紀錄');
    await ctx.close(); }

  console.log('\n## 發音固定美式');
  { const ctx = await newCtx(browser, { store: seedStore({ s1: stuObj('小明') }), init: () => { localStorage.setItem('__mockVoices', '1'); localStorage.setItem('enReadingPractice.settings.v1', JSON.stringify({ voiceURI: 'gb-daniel', rate: 1 })); } });
    const page = await openPage(ctx);
    await page.waitForSelector('#home:not([hidden])');
    const v = await page.evaluate(() => { const x = ExamApp.pickVoice(); return x && x.lang; });
    check(v === 'en-US', '朗讀頁選了英式聲音，會考單字本還是用美式：' + v);
    await page.click('#goBtn');
    await page.waitForFunction(() => window.__voices.length > 0);
    check(await page.evaluate(() => window.__voices.every(l => l === 'en-US')), '念單字都用 en-US');
    await ctx.close(); }

  await browser.close();
  console.log(`\n通過 ${ok}，失敗 ${bad}`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
