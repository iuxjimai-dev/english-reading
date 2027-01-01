// 答單字打怪（玩法）：三個職業、題數、先看單字、拼字規則、提示和時間到的星星、結算、課堂模式、沒網路、單獨打開
const path = require('path'), url = require('url');
const { B, OUT, SID, P, LIST, EMOJI, open, loaded, begin, st, ready, card, pick, answer, spell, next, stars, seedStars, store, blocked, run } = require('../lib/monster');
const T = [], section = (name, fn) => T.push({ name, fn });

section('選職業', async check => {
  const { ctx, p, errs } = await open({ store: { [P + 'prefs.v1']: JSON.stringify({ grammarBook: { x: '七上' } }) } });
  const names = await p.$$eval('.job b', e => e.map(x => x.textContent));
  check(names.join('、') === '騎士、祭司、刺客' && await p.getAttribute('[data-job=knight]', 'aria-pressed') === 'true', '三個職業，預設騎士：' + names.join('、'));
  const tx = []; for (const j of ['knight', 'priest', 'assassin']) { await p.click('[data-job=' + j + ']'); tx.push(await p.evaluate(() => document.getElementById('startView').innerText)); }
  check(!/簡單|困難|補救|程度|輕鬆|挑戰|初級|高級/.test(tx.join('')), '職業、題數的說明沒有難度或程度的字眼'); check(!EMOJI.test(tx.join('')), '開始畫面沒有表情符號');
  check(tx[0].includes('不計時') && tx[1].includes('把字拼完，就補回一顆心') && tx[2].includes('12 秒'), '每個職業寫出自己的特色');
  await p.click('[data-job=priest]'); const pf = await p.evaluate(() => JSON.parse(localStorage['enReadingPractice.prefs.v1']));
  check(pf.monster.job === 'priest' && pf.grammarBook.x === '七上', '記住祭司，其他設定沒有動到');
  await p.reload(); await loaded(p); check(await p.getAttribute('[data-job=priest]', 'aria-pressed') === 'true', '重新打開還是祭司');
  for (const [j, l, h, n] of [['knight', 5, 3, '騎士'], ['priest', 3, 2, '祭司'], ['assassin', 2, 1, '刺客']]) {
    await p.reload(); await loaded(p); await begin(p, { job: j }); await ready(p); const s = await st(p), timed = await p.isVisible('#timer');
    check(s.lives === l && s.hints === h && await p.locator('.lives svg').count() === l && timed === (j === 'assassin') && await p.textContent('#heroName') === n, n + '：' + l + ' 顆心、' + h + ' 次提示、' + (timed ? '限時' : '不計時')); }
  check(!errs.length, '沒有程式錯誤 ' + errs.join(' / ')); await ctx.close();
  const L = JSON.stringify({ v: 1, last: 'me', ask: false, order: ['me', 'labcde'], list: { me: { name: '哥哥', created: '2026-12-01', exam: null }, labcde: { name: '妹妹', created: '2026-12-01', exam: null } } });
  const b = await open({ tabLearner: 'labcde', store: { [P + 'learners.v1']: L, [P + 'prefs.v1']: JSON.stringify({ monster: { job: 'priest' } }) } });
  check(await b.p.getAttribute('[data-job=knight]', 'aria-pressed') === 'true' && (await b.p.textContent('#pickBody')).includes('妹妹'), '妹妹還沒選過：從騎士開始，不會用到哥哥的祭司');
  await b.p.click('[data-job=assassin]'); const two = await b.p.evaluate(() => [JSON.parse(localStorage['enReadingPractice.prefs.v1']).monster.job, JSON.parse(localStorage['enReadingPractice.u.labcde.prefs.v1']).monster.job]);
  check(two.join() === 'priest,assassin', '兩位學習者的職業分開記：' + two.join('、')); await b.ctx.close();
});

section('題數', async check => {
  const { ctx, p } = await open(); check(await p.getAttribute('[data-round="10"]', 'aria-pressed') === 'true' && (await p.textContent('.rounds')).replace(/\s/g, '') === '6題練5個字10題練7個字15題練10個字', '預設 10 題；選項：' + (await p.textContent('.rounds')).trim());
  for (const [q, d] of [[6, 5], [15, 10]]) { await p.reload(); await loaded(p); await begin(p, { round: q }); await ready(p); const s = await st(p); check(s.total === q && s.deck === d, q + ' 題練 ' + d + ' 個不同的字'); } await ctx.close();
  const f = await open({ words: 4 }); check((await f.p.textContent('[data-round="15"]')).includes('練 4 個字'), '單字不夠：寫出實際的字數'); await begin(f.p, { round: 15 }); await ready(f.p); const s = await st(f.p); check(s.deck === 4 && s.total === 15, '只有 4 個單字時，用這 4 個字打 15 題'); await f.ctx.close();
  const g = await open(); await begin(g.p, { round: 6 }); const seen = []; for (let i = 0; i < 6; i++) { seen.push((await answer(g.p, true)).w); await next(g.p); } await g.p.waitForSelector('#endView:not([hidden])');
  check(new Set(seen).size === 5 && (await g.p.textContent('.result-num')).includes('6 / 6'), '6 題打完就結束，5 個字都遇過'); await g.ctx.close();
});

section('先看這局的單字', async check => {
  const { ctx, p, errs } = await open(); await p.click('#startBtn'); check(await p.isVisible('#readyView') && await p.isVisible('#goBtn') && (await p.textContent('#goBtn')) === '直接開打', '按開始冒險後先看單字，有「直接開打」');
  const rows = await p.$$eval('#readyList .wrow', e => e.map(x => x.querySelector('b').textContent + '=' + x.querySelector('span').textContent));
  check(rows.length === 7 && rows.every(r => LIST.some(w => w[0] + '=' + w[1] === r)), '列出 7 個字的英文和中文：' + rows.slice(0, 2).join('、') + '…');
  await p.evaluate(() => { window.__said = []; }); await p.click('#readyList .wrow:nth-child(3)'); check((await p.evaluate(() => window.__said.join())) === rows[2].split('=')[0], '點一下就念那個字');
  await p.keyboard.press('1'); check(!(await p.evaluate(() => MonsterGame._s().answered)), '看單字時按數字鍵不會作答');
  await p.click('#goBtn'); await ready(p); const deck = await p.evaluate(() => MonsterGame._s().deck.map(w => w.word)); check(deck.slice().sort().join() === rows.map(r => r.split('=')[0]).sort().join(), '開打後考的就是剛剛看的字'); check(!errs.length, '沒有程式錯誤 ' + errs.join(' / ')); await ctx.close();
});

section('完整一局（騎士）', async check => {
  const { ctx, p, errs } = await open(); await begin(p); await ready(p); const s0 = await st(p);
  check(s0.deck === 7 && s0.total === 10 && s0.type === 'en2zh', '一局 10 題、7 個字，從看英文選中文開始');
  await answer(p, true); check(await p.isVisible('#skipBtn') && await p.isEnabled('#skipBtn') && (await p.textContent('#skipBtn')) === '下一題', '答對：可以直接按「下一題」');
  await p.click('#goSpell'); check(await p.locator('.cardword .word.masked').count() === 1 && await p.isHidden('.row'), '想拼的人照樣能拼：單字先蓋起來，提示和例句先收起來'); check(await p.isEnabled('#nextBtn'), '答對時拼到一半也可以按下一題');
  await p.click('#peekBtn'); check(await p.locator('.cardword .word.masked').count() === 0, '「再看一次」會再顯示單字'); await spell(p);
  check(!(await st(p)).power, '看過再拼：沒有加倍'); await next(p);
  await answer(p, true); const hp1 = (await st(p)).hp; await spell(p); check((await st(p)).power, '不偷看、一次拼對：下一擊加倍'); await next(p);
  await answer(p, true); const s2 = await st(p); check(hp1 - s2.hp === 20 || s2.kills === 1, '加倍的那一擊打掉 20 血（' + hp1 + ' → ' + s2.hp + '）'); check(!s2.power, '加倍只有一擊');
  await spell(p, { miss: true }); check(!(await st(p)).power, '拼錯過：沒有加倍'); await next(p);
  const wrong = await answer(p, false); check((await st(p)).lives === 4, '選錯少一顆心'); check(!(await p.$('#skipBtn')) && await p.isHidden('#nextBtn'), '答錯：沒有「下一題」可以跳過');
  await p.click('#goSpell'); check(await p.isDisabled('#nextBtn'), '答錯：拼完之前不能繼續'); await p.click('#peekBtn'); check(await p.isDisabled('#nextBtn'), '按「再看一次」後還是要拼完'); await spell(p);
  check(await p.isEnabled('#nextBtn') && (await st(p)).lives === 4, '拼完就能繼續；騎士看過再拼不補心'); await next(p);
  check(!EMOJI.test(await p.evaluate(() => document.body.innerText)), '畫面沒有表情符號');
  const w2 = await answer(p, false); await spell(p); check((await st(p)).lives === 4, '騎士選錯、不偷看一次拼對：救回一顆心'); await next(p);
  let prev = w2.w, repeat = 0, types = {}, back = 0;
  for (let i = 6; i <= 10; i++) { const s = await answer(p, true); types[s.type] = 1; if (s.w === prev) repeat++; prev = s.w; if (s.w === wrong.w) back = 1; await next(p); }
  check(back === 1, '選錯的字過幾題再考一次'); check(!repeat, '同一個字不會連續出現'); check(types.zh2en || types.listen, '重複出現的字會換題型：' + Object.keys(types).join('、'));
  await p.waitForSelector('#endView:not([hidden])'); check((await p.textContent('.result-num')).includes('答對 8 / 10 題'), '成績：' + (await p.textContent('.result-num')).trim());
  const again = await p.$$eval('#againList b', e => e.map(x => x.textContent)), good = await p.$$eval('#goodList b', e => e.map(x => x.textContent));
  check(again.sort().join() === [wrong.w, w2.w].sort().join(), '「要再練的字」列出答錯的字：' + again.join('、')); check(+(await p.textContent('#firstNum b')) === good.length && again.length + good.length === 7, '第一次就答對 ' + good.length + ' 個字');
  await p.evaluate(() => { window.__said = []; }); await p.click('#againList .wrow'); check(again.includes(await p.evaluate(() => window.__said.join())), '要再練的字點一下就念');
  check((await p.textContent('.cover')).includes('18 個單字，你練過 7 個'), '結束畫面顯示這一課練過幾個字');
  const s = await stars(p); check(Object.keys(s).length === 7 && good.every(w => s[w].s === 1) && again.every(w => s[w].s === 0), '熟練度星星：第一次就選對加一顆，選錯的字沒有加，一局最多一顆');
  check((await p.textContent('#missBtn')).includes('這 2 個字'), '「只練這 2 個字」');
  await p.click('#againBtn'); const deck2 = await p.$$eval('#readyList b', e => e.map(x => x.textContent)); check(deck2.length === 7 && deck2.filter(w => good.includes(w)).length <= 3, '再玩一次先看新的單字，會換其他的字');
  check(!errs.length, '沒有程式錯誤 ' + errs.join(' / ')); await ctx.close();
});

section('心用完、站起來、只練這幾個字', async check => {
  const { ctx, p, errs } = await open(); await begin(p);
  for (let i = 0; i < 5; i++) { await answer(p, false); if (i < 4) { await spell(p, { peek: true }); await next(p); } }
  await p.click('#goSpell'); check((await st(p)).lives === 0 && (await p.textContent('#goal') || '').includes('重新站起來'), '騎士 5 顆心用完：最後一次機會');
  await spell(p); check((await st(p)).lives === 1 && (await p.textContent('#nextBtn')) === '下一題', '一次拼對：勇者重新站起來繼續玩'); await next(p);
  await answer(p, false); check(!(await p.locator('#goal').count()), '重新站起來一局只有一次'); await spell(p); await next(p);
  await p.waitForSelector('#endView:not([hidden])'); check((await p.textContent('#endBody .title')).includes('休息一下'), '結束畫面溫和，不責備'); check((await p.textContent('#firstNum b')) === '0' && !(await p.$('#goodList')), '一個都沒答對時照樣正常顯示');
  const n = +/(\d+) 個字/.exec(await p.textContent('#missBtn'))[1]; await p.click('#missBtn'); check(await p.locator('#readyList .wrow').count() === n, '只練這幾個字也會先看單字'); await p.click('#goBtn'); await ready(p); const s = await st(p);
  check(s.deck === n && s.total === Math.min(10, Math.max(3, n * 2)), '只練這 ' + n + ' 個字，' + s.total + ' 題'); check(!errs.length, '沒有程式錯誤 ' + errs.join(' / ')); await ctx.close();
});

section('祭司', async check => {
  const { ctx, p, errs } = await open({ store: { [P + 'wordStars.v1']: seedStars(2, 3) } }); await begin(p, { job: 'priest' }); const down = [];
  for (const o of [{ peek: true }, { miss: true }, {}]) { const s = await answer(p, false); down.push(s.w); check((await st(p)).lives === 2, '答錯少一顆心'); await p.click('#goSpell'); if (o.peek) await p.click('#peekBtn'); check(await p.isVisible('#goal') && (await p.textContent('#goal')).includes('補回一顆心'), '提醒把字拼完就補回一顆心'); await spell(p, { miss: o.miss });
    check((await st(p)).lives === 3 && (await p.textContent('#spellMsg')).includes('補回一顆心'), (o.peek ? '看過' : o.miss ? '拼錯過' : '一次拼對') + '再拼完：補回一顆心'); await next(p); }
  const s = await stars(p); check(new Set(down).size === 3 && down.every(w => s[w].s === 1), '星星規則和其他職業相同：答錯減一顆');
  let r = await answer(p, true); while (down.includes(r.w)) { await next(p); r = await answer(p, true); } check((await stars(p))[r.w].s === 3, '第一次就答對加一顆'); await spell(p, { peek: true }); check((await st(p)).lives === 3, '答對後拼字不會多補心');
  await p.evaluate(() => { MonsterGame._s().lives = 1; }); await next(p); await answer(p, false); await p.click('#goSpell'); check((await p.textContent('#goal')).includes('重新站起來'), '心用完時，拼完就能重新站起來'); await spell(p, { peek: true }); check((await st(p)).lives === 1, '重新站起來'); await next(p);
  await answer(p, false); check(!(await p.locator('#goal').count()), '重新站起來一局只有一次'); check(!errs.length, '沒有程式錯誤 ' + errs.join(' / ')); await ctx.close();
});

section('刺客', async check => {
  const { ctx, p, errs } = await open({ store: { [P + 'wordStars.v1']: seedStars(2, 3) } }); await begin(p, { job: 'assassin' }); await ready(p); const left = () => p.evaluate(() => MonsterGame._clock().left), total = () => p.evaluate(() => MonsterGame._clock().total);
  check(await total() === ((await st(p)).type === 'listen' ? 15 : 12) && (await p.textContent('#timer')).includes('秒'), '每題限時 12 秒，看得到倒數');
  await p.waitForTimeout(400); const a = await left(); check(a < await total(), '時間會往下走'); await p.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })); await p.waitForTimeout(80); const b = await left(); await p.waitForTimeout(500); check(Math.abs(await left() - b) < 0.02, '切到別的 App 時暫停'); await p.evaluate(() => { delete document.hidden; });
  const s = await st(p); await p.evaluate(() => { MonsterGame._clock().left = 0.2; }); await card(p); const e = await st(p);
  check(e.lives === 1 && e.correct === 0 && (await p.textContent('#cardBody h2')).includes('時間到'), '時間到算答錯：少一顆心'); check((await stars(p))[s.w].s === 2, '時間到不加星也不扣星'); check(!(await p.$('#skipBtn')), '時間到也要拼完才能繼續');
  const c = await left(); await p.waitForTimeout(300); check(await left() === c, '看學習卡、拼字時不計時'); await spell(p); check((await st(p)).lives === 2, '不偷看、一次拼對：救回一顆心'); await next(p);
  const pops = () => p.evaluate(() => [...document.querySelectorAll('.pop.combo')].map(x => x.textContent).join()), seen = [];
  for (let i = 0; i < 3; i++) { await ready(p); const q = await st(p); await pick(p, true); await p.waitForFunction(n => n < 2 || document.querySelector('.pop.combo'), i + 1, { timeout: 5000 }).catch(() => {}); seen.push(await pops()); await card(p); await next(p); }
  check(seen[0] === '' && seen[1].includes('連擊 2') && seen[2].includes('連擊 3'), '連續答對：' + seen.filter(Boolean).join('、'));
  // 下一題一定出聽力題，看秒數
  await ready(p); await p.evaluate(() => { const r = MonsterGame._s().run, f = r.next; r.next = function (x) { const c = f.call(r, x); c.type = 'listen'; return c; }; });
  await answer(p, true); await next(p); await ready(p); const lq = await st(p); check(lq.type === 'listen' && await total() === 15, '聽力題 15 秒'); await p.evaluate(() => { delete MonsterGame._s().run.next; });
  check(!errs.length, '沒有程式錯誤 ' + errs.join(' / ')); await ctx.close();
  const k = await open(); await begin(k.p); for (let i = 0; i < 3; i++) { await ready(k.p); await pick(k.p, true); await k.p.waitForTimeout(400); if (await k.p.$('.pop.combo')) check(false, '騎士不該有連擊特效'); await card(k.p); await next(k.p); } check(true, '騎士沒有連擊特效'); await k.ctx.close();
});

section('提示魔法和星星', async check => {
  const { ctx, p, errs } = await open({ store: { [P + 'wordStars.v1']: seedStars(2, 3) } }); await begin(p, { round: 6 }); await ready(p); await p.click('#hintBtn'); check(await p.locator('.opt.gone').count() === 2, '提示魔法拿掉 2 個選項');
  const h = await answer(p, true); let s = await stars(p); check(s[h.w].s === 2, '用提示才答對：不加星也不扣星'); check(Date.now() - s[h.w].t < 60000, '還是會記下今天練過'); check(await p.isEnabled('#skipBtn'), '用提示答對也可以直接下一題'); await next(p);
  await ready(p); await p.click('#hintBtn'); const x = await answer(p, false); check((await stars(p))[x.w].s === 1, '用了提示還是選錯：照原本規則扣一顆'); await spell(p); await next(p);
  let more = 0; for (let i = 0; i < 4; i++) { const q = await answer(p, true); if (q.w === h.w) more = 1; await next(p); }
  s = await stars(p); if (more) check(s[h.w].s === 2, '同一局再遇到用過提示的字，答對也不加星');
  await p.waitForSelector('#endView:not([hidden])'); const again = await p.$$eval('#againList b', e => e.map(y => y.textContent)); check(again.includes(h.w) && again.includes(x.w), '用過提示的字也列在「要再練的字」');
  const good = await p.locator('#goodList b').count(); check(+(await p.textContent('#firstNum b')) === good, '用提示答對的不算「第一次就答對」（' + good + ' 個）'); check(!errs.length, '沒有程式錯誤 ' + errs.join(' / ')); await ctx.close();
});

section('課堂模式', async check => {
  const mine = { [P + 'wordStars.v1']: seedStars(2, 3), [P + 'prefs.v1']: JSON.stringify({ monster: { job: 'priest' } }) };
  for (const [name, o] of [['網址 class=1', { q: '&class=1', store: mine }], ['裝置開關', { store: Object.assign({ [P + 'classMode.v1']: '1' }, mine) }]]) {
    const { ctx, p, errs } = await open(o), before = await store(p);
    check(await p.getAttribute('[data-job=knight]', 'aria-pressed') === 'true', name + '：不讀個人的職業，從騎士開始'); check(await p.isVisible('#classNote'), name + '：開始畫面寫明是課堂模式');
    check((await p.getAttribute('[data-home]', 'href')).includes('class=1') === (name !== '裝置開關'), name + '：回首頁的連結' + (name !== '裝置開關' ? '帶著 class=1' : '不用帶參數'));
    await begin(p, { job: 'assassin', round: 6 }); check((await p.evaluate(() => MonsterGame._s().job.id)) === 'assassin', name + '：這一次還是可以選職業');
    for (let i = 0; i < 6; i++) { await answer(p, i !== 1); if (i === 1) await spell(p); await next(p); } await p.waitForSelector('#endView:not([hidden])');
    check(+(await p.textContent('#firstNum b')) >= 4, name + '：打完一局，結算照常顯示'); check(await store(p) === before && !errs.length, name + '：個人的星星、職業和其他紀錄一個字都沒變 ' + errs.join()); await ctx.close(); }
  // 教材還沒讀完就按（試算表一直沒回應）：入口已經帶著網址的範圍和課堂模式
  { const { ctx, p } = await open({ raw: true, hang: true, url: B + 'index.html?sheet=' + SID + '&tab=八上&lesson=L6&class=1' }); await p.click('#gameBtn'); const href = await p.getAttribute('#monsterLink', 'href'); check(/class=1/.test(href) && /lesson=L6/.test(href) && href.includes(SID), '教材還沒讀完就按打怪：也帶著課堂模式和課次'); await ctx.close(); }
  const { ctx, p } = await open({ raw: true, url: B + 'index.html?sheet=' + SID + '&tab=八上&lesson=L6&home=1&class=1' }); await p.waitForFunction(() => (document.getElementById('monsterLink').getAttribute('href') || '').includes('lesson='), null, { timeout: 20000 });
  const href = await p.getAttribute('#monsterLink', 'href'); check(/[?&]class=1/.test(href), '首頁（class=1）的打怪入口帶著課堂模式：' + href.replace(SID, '…')); await p.goto(new URL(href, p.url()).href); await loaded(p); check(await p.isVisible('#classNote'), '從首頁進打怪就是課堂模式');
  await p.goto(B + 'index.html?sheet=' + SID + '&tab=八上&lesson=L6&home=1'); await p.waitForFunction(() => (document.getElementById('monsterLink').getAttribute('href') || '').includes('lesson='), null, { timeout: 20000 }); check(!(await p.getAttribute('#monsterLink', 'href')).includes('class='), '個人模式的入口不變'); await ctx.close();
});

section('沒網路、單獨打開', async check => {
  { const { ctx, p, errs } = await open({ offline: true }); await begin(p); await answer(p, true); await next(p); await answer(p, false);
    check(!(await p.evaluate(() => localStorage['enReadingPractice.wordStars.v1'])) && !errs.length, '讀不到試算表：用內建單字照樣能玩，不寫熟練度 ' + errs.join()); await ctx.close(); }
  { const { ctx, p, errs } = await open({ block: /(quest-core|learner)\.js/ }); await begin(p, { job: 'priest' }); const seq = [];
    for (let i = 0; i < 4; i++) { seq.push((await answer(p, i !== 1)).w); if (i === 1) await spell(p); await next(p); }
    check(new Set(seq).size >= 3 && !errs.length, '出題、學習者程式讀不到時，用簡單的出題方式照樣能玩 ' + errs.join()); await ctx.close(); }
  { const { ctx, p, errs } = await open({ url: url.pathToFileURL(path.resolve(__dirname, '../../monster/index.html')).href }); await begin(p, { job: 'assassin', round: 6 }); for (let i = 0; i < 6; i++) { await answer(p, true); await next(p); } await p.waitForSelector('#endView:not([hidden])');
    check(await p.isVisible('#rangeBtn') && !errs.length, '直接雙擊檔案打開：選職業、題數、打完一局都正常 ' + errs.join()); await ctx.close(); }
});

run(T);
