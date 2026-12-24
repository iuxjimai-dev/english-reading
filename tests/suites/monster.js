// 答單字打怪：玩法（7 個字、題型、下一擊加倍、救回一顆心、只練錯的）、熟練度星星、課堂模式、單獨打開、版面
const { chromium } = require('playwright'), path = require('path'), url = require('url');
const B = process.env.BASE || 'http://localhost:8768/', OUT = process.env.OUT || '/tmp';
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
let ok = 0, bad = 0; const check = (c, m) => { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } };
const csv = rows => rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
const LIST = 'trip 旅行 n.,cash 現金 n.,corner 轉角 n.,market 市場 n.,mistake 錯誤 n.,railway 鐵路 n.,vendor 小販 n.,department store 百貨公司 n.,borrow 借入 v.,decide 決定 v.,discuss 討論 v.,remember 記得 v.,refuse 拒絕 v.,spend 花費 v.,cheap 便宜的 adj.,crowded 擁擠的 adj.,dangerous 危險的 adj.,narrow 狹窄的 adj.'.split(',').map(s => { const m = /^(.+) (\S+) (\S+)$/.exec(s); return m.slice(1); });
const WORDS = [['課次', '編號', '單字', '詞性', '中文', '必背', '備註', '記憶提示', '搭配詞', '搭配詞中文'],
  ...LIST.map((w, i) => ['L6', String(i + 1), w[0], w[2], w[1], 'V', '', '【拆字】' + w[0] + ' 的記憶提示，寫長一點看看會不會把按鈕擠出畫面。', 'the ' + w[0], '搭配：' + w[1]])];
const SENT = [['課次', '編號', '分類', '英文句子', '中文翻譯', '小提醒'], ...LIST.map((w, i) => ['L6', String(i + 1), 'Reading', 'We talked about the ' + w[0] + ' near the old station yesterday.', '我們昨天在舊車站附近談到' + w[1] + '。', ''])];
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B55}]/u;
(async () => {
  const flat = await chromium.launch({ args: ['--disable-3d-apis'] });
  async function open(o) {
    o = o || {};
    const small = (o.w || 412) < 700;
    const ctx = await (o.browser || flat).newContext({ viewport: { width: o.w || 412, height: o.h || 800 }, isMobile: small, hasTouch: small });
    await ctx.route('https://docs.google.com/**', r => {
      const h = { 'access-control-allow-origin': '*' }, u = r.request().url();
      if (o.offline) return r.abort();
      if (u.includes('/htmlview')) return r.fulfill({ status: 200, contentType: 'text/html', headers: h, body: '<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>items.push({name: "八上", pageUrl: "x", gid: "1"});items.push({name: "八上單字", pageUrl: "x", gid: "2"});</script></body></html>' });
      return r.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: csv(u.includes('gid=2') ? WORDS : SENT) });
    });
    if (o.block) await ctx.route(o.block, r => r.fulfill({ status: 404, body: '' }));
    await ctx.addInitScript(() => { window.__said = []; const s = window.speechSynthesis; if (s) { s.speak = u => { if (String(u.text).trim()) window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 5); }; s.cancel = () => {}; } });
    if (o.init) await ctx.addInitScript(o.init);
    const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(o.url || B + 'monster/?sheet=' + SID + '&tab=八上&lesson=L6' + (o.q || ''));
    await p.waitForFunction(() => window.MonsterGame && !MonsterGame._d().loading, null, { timeout: 20000 });
    return { ctx, p, errs };
  }
  const st = p => p.evaluate(() => { const S = MonsterGame._s(); return { w: S.cur.w.word, type: S.cur.type, retry: S.cur.retry, lives: S.lives, power: S.power, hp: S.monHp, kills: S.kills, idx: S.idx, total: S.total, deck: S.deck.length, correct: S.correct }; });
  const ready = p => p.waitForFunction(() => !MonsterGame._s().busy && !MonsterGame._s().answered && document.getElementById('cardView').hidden, null, { timeout: 20000 });
  async function answer(p, right) {
    await ready(p); const s = await st(p);
    await p.evaluate(r => { const S = MonsterGame._s(); document.querySelectorAll('.opt')[S.opts.findIndex(o => o.ok === r)].click(); }, right);
    await p.waitForSelector('#cardView:not([hidden])', { timeout: 20000 });
    return s;
  }
  async function spell(p, o) {
    o = o || {}; await p.click('#goSpell');
    if (o.peek) await p.click('#peekBtn');
    if (await p.$('#spellInput')) await p.fill('#spellInput', (await st(p)).w);
    else await p.evaluate(miss => {
      const w = MonsterGame._s().cur.w.word.toLowerCase();
      for (let k = 0; k < 40; k++) {
        const n = document.querySelector('.slot.now'); if (!n) break;
        const c = w[+n.dataset.s], t = [...document.querySelectorAll('.tile:not(:disabled)')];
        if (miss) { const x = t.find(b => b.dataset.c !== c); if (x) x.click(); miss = false; }
        t.find(b => b.dataset.c === c).click();
      }
    }, !!o.miss);
    await p.waitForSelector('#nextBtn:not([disabled])');
  }
  const next = p => p.click('#nextBtn');
  const inView = (p, sels) => p.evaluate(sels => sels.filter(s => { const e = [...document.querySelectorAll(s)].filter(x => x.offsetParent); return !e.length || e.some(x => { const r = x.getBoundingClientRect(); return r.top < -1 || r.left < -1 || r.bottom > innerHeight + 1 || r.right > innerWidth + 1; }); }), sels);

  console.log('\n## 完整一局');
  { const { ctx, p, errs } = await open();
    check((await p.textContent('#pickBody')).includes('每局挑 7 個'), '開始畫面說明每局挑 7 個字');
    await p.click('#startBtn'); const s0 = await (async () => { await ready(p); return st(p); })();
    check(s0.deck === 7 && s0.total === 10 && s0.lives === 3 && s0.type === 'en2zh', '一局 10 題、7 個字、3 條命，從看英文選中文開始');
    await answer(p, true); await p.click('#goSpell');
    check(await p.locator('.cardword .word.masked').count() === 1 && await p.isHidden('.row') , '開始拼字後單字先蓋起來，提示和例句先收起來');
    await p.click('#peekBtn'); check(await p.locator('.cardword .word.masked').count() === 0, '「再看一次」會再顯示單字');
    await p.evaluate(() => { const w = MonsterGame._s().cur.w.word; for (let k = 0; k < 40; k++) { const n = document.querySelector('.slot.now'); if (!n) break; [...document.querySelectorAll('.tile:not(:disabled)')].find(b => b.dataset.c === w[+n.dataset.s]).click(); } });
    check(!(await st(p)).power, '看過再拼：沒有加倍'); await next(p);
    await answer(p, true); const hp1 = (await st(p)).hp; await spell(p); check((await st(p)).power, '不偷看、一次拼對：下一擊加倍'); await next(p);
    await answer(p, true); const s2 = await st(p); check(hp1 - s2.hp === 20 || s2.kills === 1, '加倍的那一擊打掉 20 血（' + hp1 + ' → ' + s2.hp + '）'); check(!s2.power, '加倍只有一擊');
    await spell(p, { miss: true }); check(!(await st(p)).power, '拼錯過：沒有加倍'); await next(p);
    const wrong = await answer(p, false); check((await st(p)).lives === 2, '選錯少一顆心');
    check(!EMOJI.test(await p.evaluate(() => document.body.innerText)), '畫面沒有表情符號');
    await spell(p); check((await st(p)).lives === 3, '選錯的字一次拼對：救回一顆心'); await next(p);
    let back = 0, prev = wrong.w, repeat = 0, types = {};
    for (let i = 5; i <= 10; i++) { const s = await answer(p, true); types[s.type] = 1; if (s.w === prev) repeat++; prev = s.w; if (s.w === wrong.w && !back) back = i - 4; await spell(p, { peek: true }); await next(p); }
    check(back === 3 || back === 2, '選錯的字隔幾題再考一次（第 ' + back + ' 題後）'); check(!repeat, '同一個字不會連續出現');
    await p.waitForSelector('#endView:not([hidden])');
    check(await p.locator('.donelist li').count() === 7, '10 題裡 7 個字都遇過'); check(types.zh2en || types.listen, '重複出現的字會換題型：' + Object.keys(types).join('、'));
    check((await p.textContent('.result-num')).includes('答對 9 / 10 題'), '成績：' + (await p.textContent('.result-num')).trim());
    check((await p.textContent('.cover')).includes('18 個單字，你練過 7 個'), '結束畫面顯示這一課練過幾個字');
    const stars = await p.evaluate(() => Object.values(JSON.parse(localStorage['enReadingPractice.wordStars.v1'] || '{}'))[0] || {});
    check(Object.keys(stars).length === 7 && Object.values(stars).every(x => x.s <= 1) && Object.keys(stars).filter(k => k.startsWith(wrong.w + '|'))[0] && stars[Object.keys(stars).filter(k => k.startsWith(wrong.w + '|'))[0]].s === 0, '熟練度星星：第一次就選對加一顆，選錯的字沒有加，一局最多一顆');
    const before = (await p.$$eval('.donelist b', e => e.map(x => x.textContent)));
    check((await p.textContent('#missBtn')).includes('1 個字'), '「只練錯的 1 個字」');
    await p.click('#againBtn'); await ready(p); const deck2 = await p.evaluate(() => MonsterGame._s().deck.map(w => w.word));
    check(deck2.filter(w => before.includes(w)).length <= 3, '再玩一次會換其他的字（重複 ' + deck2.filter(w => before.includes(w)).length + ' 個）');
    check(errs.length === 0, '沒有程式錯誤 ' + errs.join(' / ')); await ctx.close(); }

  console.log('\n## 心用完、站起來、只練錯的');
  { const { ctx, p, errs } = await open(); await p.click('#startBtn');
    for (let i = 0; i < 3; i++) { await answer(p, false); if (i < 2) { await spell(p, { peek: true }); await next(p); } }
    check((await st(p)).lives === 0 && (await p.textContent('#goal') || '').includes('重新站起來'), '心用完：最後一次機會');
    await spell(p); check((await st(p)).lives === 1 && (await p.textContent('#nextBtn')) === '下一題', '一次拼對：勇者重新站起來繼續玩'); await next(p);
    await answer(p, false); check(!(await p.locator('#goal').count()), '重新站起來一局只有一次'); await spell(p); await next(p);
    await p.waitForSelector('#endView:not([hidden])'); check((await p.textContent('#endBody .title')).includes('休息一下'), '結束畫面溫和，不責備');
    const n = +/(\d+) 個字/.exec(await p.textContent('#missBtn'))[1]; await p.click('#missBtn'); await ready(p); const s = await st(p);
    check(s.deck === n && s.total === Math.max(3, n * 2), '只練錯的 ' + n + ' 個字，' + s.total + ' 題'); check(errs.length === 0, '沒有程式錯誤 ' + errs.join(' / ')); await ctx.close(); }

  console.log('\n## 不留紀錄的情況');
  { const { ctx, p } = await open({ init: () => localStorage.setItem('enReadingPractice.classMode.v1', '1') }); await p.click('#startBtn'); await answer(p, true); await spell(p);
    check(!(await p.evaluate(() => localStorage['enReadingPractice.wordStars.v1'])), '課堂模式：不寫個人的熟練度'); await ctx.close(); }
  { const { ctx, p, errs } = await open({ offline: true }); await p.click('#startBtn'); await answer(p, true); await spell(p); await next(p); await answer(p, false);
    check(!(await p.evaluate(() => localStorage['enReadingPractice.wordStars.v1'])) && !errs.length, '讀不到試算表：用內建單字照樣能玩，不寫熟練度 ' + errs.join()); await ctx.close(); }
  { const { ctx, p, errs } = await open({ block: /(quest-core|learner)\.js/ }); await p.click('#startBtn'); const seq = [];
    for (let i = 0; i < 4; i++) { seq.push((await answer(p, i !== 1)).w); await spell(p); await next(p); }
    check(new Set(seq).size >= 3 && !errs.length, '出題程式讀不到時，用簡單的出題方式照樣能玩 ' + errs.join()); await ctx.close(); }
  { const { ctx, p, errs } = await open({ url: url.pathToFileURL(path.resolve(__dirname, '../../monster/index.html')).href }); await p.click('#startBtn'); await answer(p, true); await spell(p); await next(p); await ready(p);
    check((await st(p)).idx === 1 && !errs.length, '直接雙擊檔案打開：用內建單字能玩 ' + errs.join()); await ctx.close(); }

  console.log('\n## 每種螢幕');
  await Promise.all([[360, 640], [390, 664], [412, 800], [800, 420], [1366, 650], [1366, 768], [1920, 1080]].map(async ([w, h]) => {
    const { ctx, p, errs } = await open({ w, h }); const m = [], tag = w + '×' + h;
    m.push(...await inView(p, ['#startBtn'])); await p.click('#startBtn'); await ready(p); await p.waitForTimeout(150);
    m.push(...await inView(p, h > 500 ? ['.opt', '#hintBtn', '#word'] : ['.opt']));
    await answer(p, true); await p.waitForTimeout(400); if (h > 500) m.push(...await inView(p, ['#goSpell']));
    await p.click('#goSpell'); await p.waitForTimeout(100); m.push(...await inView(p, h > 500 ? [w < 700 ? '.tile' : '#spellInput', '#nextBtn'] : ['#spellArea']));
    if (w === 360) await p.screenshot({ path: OUT + '/monster-360.png' });
    const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(!m.length && over <= 0 && !errs.length, tag + '：開始、選項、提示、拼字、下一題都在畫面內' + (m.length ? '　跑出去：' + m.join(' ') : '') + (over > 0 ? '　橫向多 ' + over : '') + errs.join());
    await ctx.close(); }));

  console.log('\n## 3D 畫面和鍵盤');
  { const b3 = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const { ctx, p, errs } = await open({ browser: b3, w: 800, h: 600 }); check(await p.evaluate(() => !!MonsterGame._g3()), '3D 畫面開得起來');
    await p.click('#startBtn'); await p.waitForFunction(() => !MonsterGame._s().busy, null, { timeout: 40000 });
    const k = await p.evaluate(() => MonsterGame._s().opts.findIndex(o => o.ok) + 1); await p.keyboard.press(String(k));
    await p.waitForSelector('#cardView:not([hidden])', { timeout: 40000 }); check((await st(p)).correct === 1, '按數字鍵 ' + k + ' 作答');
    await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'goSpell', null, { timeout: 10000 }).catch(() => {}); await p.keyboard.press('Enter'); check(await p.isVisible('#spellInput'), '電腦上按 Enter 開始拼，直接打字');
    await p.keyboard.type((await st(p)).w); await p.waitForSelector('#nextBtn:not([disabled])'); check((await st(p)).power, '打字拼對也會加倍');
    check(!errs.length, '沒有程式錯誤 ' + errs.join(' / ')); await b3.close(); }
  await flat.close();
  console.log('\n通過 ' + ok + '，失敗 ' + bad); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('測試中斷', e); console.log('\n通過 ' + ok + '，失敗 ' + (bad + 1)); process.exit(1); });
