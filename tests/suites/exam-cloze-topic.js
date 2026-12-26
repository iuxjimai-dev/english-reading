// 會考單字本：例句填空的干擾選項先挑「不同主題」的字、試算表「不要當選項」欄（2026-12-26）
// 起因：老師看到「The girl has long hair.」的選項裡有 woman（同在「人物」主題，放進去也通）
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8768/';
const REPO = require('path').resolve(__dirname, '../..');
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const toCsv = rows => rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
let ok = 0, bad = 0; function check(c, m) { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } }

// ---------- 假資料：人物（名詞，彼此常常可以互換）＋其他主題的名詞、動詞 ----------
const PEOPLE = [
  ['girl', '女孩', '', 'The girl has long hair.', '那個女孩有長頭髮。', 'lady'],
  ['woman', '女人', '複數 women', 'The woman is a nurse.', '那個女人是護理師。', ''],
  ['lady', '女士', '', 'The lady is my teacher.', '那位女士是我的老師。', ''],
  ['boy', '男孩', '', 'The boy likes basketball.', '那個男孩喜歡籃球。', ''],
  ['man', '男人', '複數 men', 'The man is a doctor.', '那個男人是醫生。', ''],
  ['person', '人', '複數 people', 'She is a nice person.', '她是個好人。', ''],
  ['kid', '小孩', '', 'The kids are at school.', '孩子們在學校。', ''],
  ['teenager', '青少年', '', 'My sister is a teenager.', '我姊姊是青少年。', '']
];
const OTHER = [
  ['學校', 'n.', [['pencil', '鉛筆'], ['desk', '書桌'], ['eraser', '橡皮擦'], ['ruler', '尺']]],
  ['房子', 'n.', [['kitchen', '廚房'], ['window', '窗戶'], ['door', '門']]],
  ['自然', 'n.', [['river', '河流'], ['tree', '樹'], ['mountain', '山']]],
  ['動作', 'v.', [['run', '跑'], ['jump', '跳'], ['swim', '游泳']]]
];
function examRows(withCol, colFirst) {
  const head = ['課次', '編號', '單字', '詞性', '中文', '必背', '備註', '例句', '例句翻譯'];
  // colFirst：把「不要當選項」放在中間（備註後面），確認程式是看標題找欄位，不是看位置
  const rows = [withCol ? (colFirst ? head.slice(0, 7).concat('不要當選項', head.slice(7)) : head.concat('不要當選項')) : head];
  let n = 0;
  const add = (t, en, pos, zh, note, ex, exZh, no) => {
    n++;
    const r = [t, n, en, pos, zh, '✓', note, ex, exZh];
    if (withCol) { if (colFirst) r.splice(7, 0, no); else r.push(no); }
    rows.push(r);
  };
  PEOPLE.forEach((x, i) => add(i ? '' : '人物', x[0], 'n.', x[1], x[2], x[3], x[4], x[5]));
  OTHER.forEach(([t, pos, list]) => list.forEach((x, i) => add(i ? '' : t, x[0], pos, x[1], '', '', '', '')));
  return rows;
}

(async () => {
  // ================= Node =================
  global.CONFIG = require('vm').runInNewContext(require('fs').readFileSync(REPO + '/config.js', 'utf8') + ';CONFIG');
  const E = require(REPO + '/exam-core.js');
  const toWords = rows => rows.slice(1).map((r, i) => {
    const h = rows[0], g = k => { const j = h.indexOf(k); return j >= 0 ? String(r[j] || '') : ''; };
    return { lesson: g('課次'), en: g('單字'), pos: g('詞性'), zh: g('中文'), note: g('備註'), ex: g('例句'), exZh: g('例句翻譯'), noOpt: g('不要當選項') };
  }).map((w, i, all) => { if (!w.lesson) w.lesson = all[i - 1].lesson; return w; });
  // 和畫面一樣：rank 先打亂（WordKit.distractors 本來就是隨機的），close 不擋
  const rank = (w, list) => list.slice().sort(() => Math.random() - 0.5); rank.close = () => 0;
  const cq = (pool, en, learned) => { const w = pool.find(x => x.en === en); return E.clozeQuestion(w, E.clozeFind(w), pool, learned || (() => true), rank); };
  const PEOPLE_EN = PEOPLE.map(x => x[0]);

  console.log('\n## 干擾選項先挑不同主題的字');
  const pool = toWords(examRows(false));
  let sameTopic = 0, notNoun = 0, total = 0;
  for (let i = 0; i < 300; i++) {
    const q = cq(pool, 'girl');
    q.options.filter(o => o !== 'girl').forEach(o => { total++; if (PEOPLE_EN.includes(o)) sameTopic++; if (['run', 'jump', 'swim'].includes(o)) notNoun++; });
  }
  check(total === 900 && sameTopic === 0, '「The girl has long hair.」出 300 次：干擾選項沒有一次是同主題的人物字（woman、lady、boy…）');
  check(notNoun === 0, '干擾選項還是同詞性（名詞），不會挑到動詞');
  let womanQ = 0;
  for (let i = 0; i < 300; i++) if (cq(pool, 'woman').options.some(o => PEOPLE_EN.includes(o) && o !== 'woman')) womanQ++;
  check(womanQ === 0, '反過來 woman 的題目也不會出現 girl 這類人物字');
  // 學過的字優先：在不同主題裡照樣優先
  const learnedSet = ['desk', 'river', 'door', 'girl'];
  let q = cq(pool, 'girl', x => learnedSet.includes(x.en));
  check(q && q.options.filter(o => o !== 'girl').sort().join() === 'desk,door,river', '不同主題裡，學過的字優先：' + (q && q.options.join('、')));
  // 不同主題的字不夠：才用同主題補（只有一個主題時，和以前一樣）
  const onlyPeople = pool.filter(x => x.lesson === '人物');
  q = cq(onlyPeople, 'girl');
  check(q && q.options.length === 4, '整份只有同一個主題：照樣出題，用同主題的字（' + (q && q.options.join('、')) + '）');
  const twoOther = onlyPeople.concat(pool.filter(x => ['pencil', 'desk'].includes(x.en)));
  let mixedOk = true;
  for (let i = 0; i < 100; i++) { const qq = cq(twoOther, 'girl'); const ds = qq.options.filter(o => o !== 'girl'); if (!(ds.includes('pencil') && ds.includes('desk'))) mixedOk = false; }
  check(mixedOk, '不同主題只有 2 個：先放這 2 個，第 3 個才用同主題的字補');
  const noTopic = pool.map(x => Object.assign({}, x, { lesson: '' }));
  q = cq(noTopic, 'girl');
  check(q && q.options.length === 4, '沒有填主題：照樣出題');

  console.log('\n## 「不要當選項」欄');
  check(E.noOptList('woman、lady').join() === 'woman,lady' && E.noOptList('woman, lady；kid/teenager\nman').join() === 'woman,lady,kid,teenager,man', '「、」分開，也接受逗號、分號、斜線、換行');
  check(E.noOptList('be (am, is, are)、Woman ').join() === 'be,woman' && E.noOptList('').length === 0, '括號裡的逗號不算分開、不分大小寫、空白不算');
  const one = onlyPeople.map(x => Object.assign({}, x));   // 只有人物：一定會用到同主題的字
  one.find(x => x.en === 'girl').noOpt = 'lady';
  let seenLady = 0;
  for (let i = 0; i < 200; i++) if (cq(one, 'girl').options.includes('lady')) seenLady++;
  check(seenLady === 0, 'girl 那一列寫 lady：就算只能用同主題的字，lady 也不會出現在 girl 的題目');
  let seenGirl = 0;
  for (let i = 0; i < 200; i++) if (cq(one, 'lady').options.includes('girl')) seenGirl++;
  check(seenGirl === 0, '反過來也算：lady 的題目不會出現 girl');
  one.find(x => x.en === 'girl').noOpt = 'woman、lady、boy、man、person';
  check(cq(one, 'girl') === null, '列太多、只剩 kid、teenager 兩個可用：不出這題的填空（畫面會改出看英文選中文）');
  one.find(x => x.en === 'girl').noOpt = 'women';
  let seenWoman = 0;
  for (let i = 0; i < 200; i++) if (cq(one, 'girl').options.includes('woman')) seenWoman++;
  check(seenWoman === 0, '寫成複數 women（備註有「複數 women」）也擋得住 woman');
  one.find(x => x.en === 'girl').noOpt = 'Woman';
  seenWoman = 0;
  for (let i = 0; i < 200; i++) if (cq(one, 'girl').options.includes('woman')) seenWoman++;
  check(seenWoman === 0, '大小寫不同（Woman）也擋得住');
  const be = [{ en: 'be (am, is, are)', pos: 'v.', zh: '是', lesson: 'x', ex: 'She is happy.', noOpt: '' }, { en: 'run', pos: 'v.', zh: '跑', lesson: 'x' }, { en: 'jump', pos: 'v.', zh: '跳', lesson: 'x' }, { en: 'swim', pos: 'v.', zh: '游', lesson: 'x' }, { en: 'eat', pos: 'v.', zh: '吃', lesson: 'x', noOpt: 'be' }];
  let seenEat = 0;
  for (let i = 0; i < 100; i++) if (cq(be, 'be (am, is, are)').options.includes('eat')) seenEat++;
  check(seenEat === 0, '單字欄有括號（be (am, is, are)）：別的列寫 be 也對得上');

  // ================= 畫面 =================
  const browser = await chromium.launch();
  async function open(rows, vp, due) {
    const csv = toCsv(rows);
    const html = `<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>items.push({name: "會考單字", pageUrl: "x", gid: "3"});</script></body></html>`;
    const ctx = await browser.newContext({ viewport: vp || { width: 412, height: 800 }, hasTouch: true, isMobile: true });
    await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
    await ctx.route('https://docs.google.com/**', route => {
      const u = decodeURIComponent(route.request().url()), h = { 'access-control-allow-origin': '*' };
      if (u.includes('/htmlview')) return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: html });
      return route.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: csv });
    });
    await ctx.addInitScript(due => {
      window.__EXAM_TODAY = '2026-12-11';
      if (window.speechSynthesis) { speechSynthesis.speak = u => setTimeout(() => u.onend && u.onend(), 10); speechSynthesis.cancel = () => {}; }
      try { if (navigator.storage) navigator.storage.persist = () => Promise.resolve(true); } catch (e) {}
      if (localStorage.getItem('__seeded')) return;
      localStorage.setItem('__seeded', '1');
      localStorage.setItem('enReadingPractice.exam.device.v1', '{"a2hs":1}');
      const w = {};
      ['girl', 'woman', 'lady', 'boy', 'man', 'person', 'kid', 'teenager', 'pencil', 'desk', 'kitchen', 'river'].forEach(en => { w[en + '|n.'] = { b: 2, st: '', due: due, seen: '2026-12-01', t: '2026-12-05' }; });
      const stu = { name: '小明', created: '2026-10-01', last: '', set: { daily: 5, adv: false, spell: false, grade: 0, focus: '', method: 'quiz' }, w, days: {}, stats: {}, weeks: {} };
      localStorage.setItem('enReadingPractice.exam.v1', JSON.stringify({ v: 1, cur: 's1', students: { s1: stu } }));
      localStorage.setItem('enReadingPractice.learners.v1', JSON.stringify({ v: 1, last: 'me', ask: false, order: ['me'], list: { me: { name: '小明', created: '2026-12-01', exam: 's1' } } }));
    }, due || '2026-12-20');
    const page = await ctx.newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
    await page.goto(B + 'exam.html?sheet=' + SID);
    await page.waitForSelector('#home:not([hidden])');
    return { ctx, page };
  }
  const sample = (page, en, n) => page.evaluate(([en, n]) => {
    const w = ExamApp._data.words.find(x => x.en === en), out = [];
    for (let i = 0; i < n; i++) { const q = ExamApp.clozeQ(w); out.push(q ? q.options : null); }
    return out;
  }, [en, n]);

  console.log('\n## 畫面：沒有「不要當選項」欄（現在的試算表）');
  { const { ctx, page } = await open(examRows(false));
    const qs = await sample(page, 'girl', 100);
    check(qs.every(o => o && o.length === 4), '照樣出填空題（4 個選項）');
    check(qs.every(o => !o.some(x => x !== 'girl' && PEOPLE_EN.includes(x))), '100 次都沒有同主題的人物字：' + qs[0].join('、'));
    // 沒有例句翻譯的字：不出填空（作答前看不到中文，可能好幾個答案都通）
    const noZh = await page.evaluate(() => { const w = ExamApp._data.words.find(x => x.en === 'girl'); const c = Object.assign({}, w, { exZh: '' }); delete c._cz; return ExamApp.clozeQ(c); });
    check(noZh === null, '例句翻譯是空的：不出填空題（改出看英文選中文、聽發音）');
    const hasZh = await page.evaluate(() => { const w = ExamApp._data.words.find(x => x.en === 'girl'); const c = Object.assign({}, w); delete c._cz; return !!ExamApp.clozeQ(c); });
    check(hasZh, '有翻譯就照樣出');
    check(page.errs.length === 0, '沒有程式錯誤' + (page.errs.length ? '：' + page.errs.join(' / ') : ''));
    await ctx.close(); }

  console.log('\n## 畫面：有「不要當選項」欄');
  for (const colFirst of [false, true]) {
    const rows = examRows(true, colFirst);
    // 只留人物主題：不同主題的字一個都沒有，一定要靠「不要當選項」欄
    const onlyP = [rows[0]].concat(rows.slice(1, 1 + PEOPLE.length));
    const { ctx, page } = await open(onlyP);
    const no = await page.evaluate(() => ExamApp._data.words.find(x => x.en === 'girl').noOpt);
    check(no === 'lady', '讀到 girl 那一列的「不要當選項」：' + no + (colFirst ? '（欄位放在中間）' : '（欄位放在最後）'));
    const ex = await page.evaluate(() => ExamApp._data.words.find(x => x.en === 'girl').ex);
    check(ex === 'The girl has long hair.', '其他欄位沒有因為多一欄而錯位（例句：' + ex + '）');
    const qs = await sample(page, 'girl', 100);
    check(qs.every(o => o && !o.includes('lady')), '100 次 girl 的題目都沒有 lady');
    const qs2 = await sample(page, 'lady', 100);
    check(qs2.every(o => o && !o.includes('girl')), '100 次 lady 的題目都沒有 girl');
    check(page.errs.length === 0, '沒有程式錯誤' + (page.errs.length ? '：' + page.errs.join(' / ') : ''));
    await ctx.close();
  }

  console.log('\n## 畫面：填空題作答前就顯示中文（360×640）');
  { const { ctx, page } = await open(examRows(false), { width: 360, height: 640 }, '2026-12-10');
    await page.click('#goBtn');
    let got = null;
    for (let i = 0; i < 80 && !got; i++) {
      const s = await page.evaluate(() => { const r = ExamApp._run(); return { cz: !!document.querySelector('#czSent'), q: !!document.querySelector('#qOpts') && r && !r.locked, ans: r && r.q && r.q.answer, res: !!document.querySelector('#stage .result-card'), next: !!document.querySelector('#nextBtn') }; });
      if (s.res) break;
      if (s.cz) {
        got = await page.evaluate(() => {
          const z = document.querySelector('#czZh'), r = z.getBoundingClientRect(), last = [...document.querySelectorAll('#qOpts .opt')].pop().getBoundingClientRect();
          return { zh: !z.hidden && z.textContent, want: ExamApp._run().q.item.w.exZh, tip: document.querySelector('.cloze-card .step-tip').textContent.trim(), zhIn: r.top >= 0 && r.bottom <= innerHeight, optsIn: last.bottom <= innerHeight };
        });
        await page.screenshot({ path: require('path').join(__dirname, '../output/exam-cloze-zh-360.png') });
        break;
      }
      if (s.q) { const opts = await page.$$eval('#qOpts .opt', b => b.map(x => x.textContent.trim())); await page.click(`#qOpts .opt[data-i="${opts.indexOf(s.ans)}"]`); }
      else if (s.next) await page.click('#nextBtn');
      await page.waitForTimeout(80);
    }
    check(got && got.zh && got.zh === got.want, '作答前就看得到例句翻譯：' + (got && got.zh));
    check(got && /看中文/.test(got.tip), '題目說明改成「看中文，選出空格裡的字」：' + (got && got.tip));
    check(got && got.zhIn && got.optsIn, '360×640：中文和 4 個選項都在第一個畫面裡');
    check(page.errs.length === 0, '沒有程式錯誤' + (page.errs.length ? '：' + page.errs.join(' / ') : ''));
    await ctx.close(); }

  await browser.close();
  console.log(`\n通過 ${ok}，失敗 ${bad}`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
