// 文法練習（grammar.html）：入口、選文法點、看重點、四種題型、紀錄、課堂模式、手機和教室大螢幕的版面
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const L = require('../lib/site.js');
const G = require('../../grammar-core.js');
const { check, SID, OTHER, toCsv, mocks } = L;
if (process.env.BASE) L.setBase(process.env.BASE);
const SHOT = process.env.SHOT || '';
const REC = 'enReadingPractice.grammar.v1';

// 假的試算表：兩冊、三個文法點，每種題型都有
const H = ['冊別', '課次', '文法點', '題號', '題型', '題目', '選項', '答案', '解析', '老師審題'];
const T = [H];
function add(book, lesson, name, rows) { rows.forEach((r, i) => T.push([book, lesson, name, String(i + 1)].concat(r, ['']))); }
const two = n => ['二選一', `She ___ happy ${n}.`, 'is / are', 'is', 'She 用 is。'];
add('七上', 'L1', 'be 動詞', [two(1), two(2), two(3), two(4),
  ['重組', '我是學生。', '', 'I / am / a student.', '主詞在前。'], ['重組', '我覺得我很高。', '', 'I / think / I / am / tall.', '兩個 I。'],
  ['抓兇手', 'I / is / happy.', '', 'is → am', 'I 用 am。'],
  ['四選一', 'A: ___ you OK?  B: Yes, I am.（你）', 'Are / Is / Am / Do', 'Are', '問句 be 動詞在前。']]);
add('七上', 'L2', 'this／these', Array.from({ length: 10 }, (_, i) => ['二選一', `___ are books ${i}.`, 'These / This', 'These', 'are 配 These。']));
add('八上', 'L1', '過去式', Array.from({ length: 5 }, (_, i) => ['二選一', `I ___ a movie ${i} days ago.`, 'saw / see', 'saw', 'ago 用過去式。']));
T.push(['八上', 'L1', '過去式', '6', '二選一', '沒有空格', 'a / b', 'a', '', '']);     // 寫錯的題目：跳過
const CARD = [['', '', '', '', '', '', '', ''], ['冊別', '課次', '文法點', '卡片', '變化', '積木句', '中文', '重點'],
  ['七上', 'L1', 'be 動詞', 'be 動詞跟著主角換', 'I', 'I｜橘｜我 / 【am】｜綠｜是 / a student｜藍｜學生.', '我是學生。', 'I 配 am。'],
  ['七上', 'L1', 'be 動詞', 'be 動詞跟著主角換', 'She', 'She｜橘｜她 / 【is】｜綠｜是 / a student｜藍｜學生.', '她是學生。', 'She 配 is。'],
  ['七上', 'L1', 'be 動詞', '問句', '例句', '【Are】｜綠｜是 / you｜橘｜你 / tired｜粉紅｜累 / // because｜灰｜因為 / you｜橘｜你 / ran｜綠｜跑步?', '你累嗎？', 'be 動詞搬到前面。']];
const base = [['七上', '1', L.read('七上.csv')], ['七上單字', '2', L.read('七上單字.csv')], ['八上', '3', L.read('八上.csv')], ['八上單字', '4', L.read('八上單字.csv')]];
const FAKE = base.concat([['文法題庫', '5', toCsv(T)], ['文法教學', '6', toCsv(CARD)]]);
const REALTABS = () => base.concat([['文法題庫', '5', L.read('文法題庫.csv')], ['文法教學', '6', L.read('文法教學.csv')]]);

let browser;
async function ctxOf(tabs, o = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 412, height: 800 }, hasTouch: !o.desktop, isMobile: !o.desktop }, o.viewport ? { viewport: o.viewport } : {}));
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('https://docs.google.com/**', route => {
    const u = decodeURIComponent(route.request().url()), h = { 'access-control-allow-origin': '*' };
    if (u.includes('/htmlview')) return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: `<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>${tabs.map(t => `items.push({name: "${t[0]}", pageUrl: "x", gid: "${t[1]}"});`).join('')}</script></body></html>` });
    const gid = (u.match(/gid=(\d+)/) || [])[1], t = tabs.find(x => x[1] === gid) || tabs[0];
    return route.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: t[2] });
  });
  await ctx.addInitScript(mocks, { today: '2026-12-01' });
  return ctx;
}
async function open(ctx, url) {
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message));
  p.on('console', m => { if (m.type() === 'warning') p.warns = (p.warns || []).concat(m.text()); });
  await p.goto(L.base() + url);
  return p;
}
const Q = '?sheet=' + SID;
const ready = p => p.waitForSelector('.g-point', { timeout: 10000 });
const rec = p => p.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), REC);
const curQ = p => p.evaluate(() => { const r = GrammarPractice._run(); return r && r.mode === 'quiz' ? { i: r.i, n: r.list.length, redo: r.redo, locked: r.locked, q: r.list[r.i] } : null; });
const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, n + '.png') }); };
// 答一題；wrong＝第一次故意答錯
async function solve(p, wrong) {
  const c = await curQ(p), q = c.q;
  if (q.type === 'two' || q.type === 'four') {
    for (const b of await p.$$('#qOpts .opt')) { const same = G.same(await b.getAttribute('data-o'), q.answer); if (same !== !!wrong) { await b.click(); break; } }
  } else if (q.type === 'order') {
    const placeAll = async order => { for (const i of order) { const t = await p.$$('#tray .g-tile'); for (const b of t) if ((await b.textContent()) === q.parts[i]) { await b.click(); break; } } };
    if (wrong) await placeAll(q.parts.map((_, i) => i).reverse());
    const left = await p.evaluate(() => GrammarPractice._run().slots.map((v, i) => v == null ? i : -1).filter(i => i >= 0));
    await placeAll(left);
  } else {
    if (wrong) await p.click(`#line [data-c="${q.wrong ? 0 : 1}"]`);
    await p.click(`#line [data-c="${q.wrong}"]`);
  }
  await p.waitForSelector('#nextQ');
  return q;
}
async function playRound(p, wrongAt) {
  const seen = [];
  for (let n = 0; n < 30; n++) {
    if (await p.$('.g-end-card')) return seen;
    const c = await curQ(p);
    seen.push({ id: c.q.id, type: c.q.type, redo: c.redo });
    await solve(p, !c.redo && wrongAt && wrongAt.indexOf(c.i) >= 0);
    await p.click('#nextQ');
  }
  return seen;
}
// 畫面不能左右捲動；按鈕夠大
const fits = p => p.evaluate(() => {
  const w = document.documentElement.clientWidth, out = [];
  if (document.documentElement.scrollWidth > w + 1) out.push('頁面寬 ' + document.documentElement.scrollWidth + ' > ' + w);
  document.querySelectorAll('main button, section:not([hidden]) button, .battle-head button, .battle-head a').forEach(b => {
    const r = b.getBoundingClientRect(); if (!r.width) return;
    if (r.right > w + 1 || r.left < -1) out.push('超出：' + b.textContent.trim().slice(0, 20));
    if (r.height < 40) out.push('太小：' + b.textContent.trim().slice(0, 20) + ' ' + Math.round(r.height));
  });
  return out;
});

(async () => {
  browser = await chromium.launch();

  console.log('首頁入口');
  {
    const ctx = await ctxOf(FAKE), p = await open(ctx, 'index.html' + Q + '&tab=' + encodeURIComponent('七上') + '&home=1');
    await p.waitForFunction(() => { const a = document.getElementById('grammarLink'); return a && !a.hidden && a.offsetWidth > 0; }, null, { timeout: 10000 });
    const href = decodeURIComponent(await p.getAttribute('#grammarLink', 'href'));
    check(/^grammar\.html\?/.test(href) && href.includes('tab=七上') && href.includes('from=home') && href.includes(SID), '有「文法題庫」分頁：首頁出現入口，帶試算表和冊別（' + href.slice(0, 40) + '…）');
    await p.$eval('#grammarLink', e => e.scrollIntoView({ block: 'center' })); await shot(p, 'home');
    await p.click('#grammarLink'); await ready(p);
    check(await p.$$eval('.g-point', a => a.length) === 2, '點進去：只列這一冊的文法點');
    check(/home=1/.test(await p.getAttribute('#backLink', 'href')), '返回：回首頁');
    await ctx.close();
    const c2 = await ctxOf(base), p2 = await open(c2, 'index.html' + Q + '&home=1');
    await p2.waitForFunction(() => /tab=/.test(document.getElementById('vocabLink').href), null, { timeout: 10000 });
    check(await p2.$eval('#grammarLink', a => a.hidden && a.offsetWidth === 0), '沒有「文法題庫」分頁：首頁不顯示入口');
    const p3 = await open(c2, 'grammar.html' + Q);
    await p3.waitForSelector('#retry');
    check(/還沒有文法題目/.test(await p3.textContent('#loading')), '沒有題目時直接打開：說明原因，不會卡住');
    await c2.close();
  }

  console.log('選文法點');
  {
    const ctx = await ctxOf(FAKE), p = await open(ctx, 'grammar.html' + Q + '&tab=' + encodeURIComponent('七上') + '&lesson=L2');
    await ready(p);
    check(await p.$eval('.g-point.now .g-name', e => e.textContent) === 'this／these', '網址有課次：標出這一課');
    check(await p.$$eval('#bookPick .book', a => a.length) === 3, '冊別：七上、八上、文法地圖');
    check(await p.$$eval('.g-point', a => a[1].querySelectorAll('[data-act="card"]').length) === 0, '沒有教學卡的文法點：只有練習');
    check((p.warns || []).some(w => /1 列讀不懂/.test(w)), '寫錯的題目跳過，並在主控台說明');
    await p.click('[data-book="__map__"]');
    check(await p.$$eval('.g-point', a => a.length) === 3 && await p.$$eval('.g-book', a => a.length) === 2, '文法地圖：全部冊別一起看');
    const p2 = await open(ctx, 'grammar.html' + Q); await ready(p2);
    check(/文法地圖/.test(await p2.textContent('#where')), '下次打開：記得上次選的');
    const p3 = await open(ctx, 'grammar.html' + Q + '&tab=' + encodeURIComponent('九上')); await ready(p3);
    check(await p3.isVisible('#grammarNotice') && await p3.$$eval('.g-point', a => a.length) === 3, '九上還沒有題目：打開文法地圖並說明');
    check(!p.errs.concat(p2.errs, p3.errs).length, '沒有程式錯誤');
    await ctx.close();
  }

  console.log('看重點');
  {
    const ctx = await ctxOf(FAKE), p = await open(ctx, 'grammar.html' + Q + '&tab=' + encodeURIComponent('七上'));
    await ready(p);
    await p.click('[data-act="card"]'); await p.waitForSelector('.g-card');
    check(await p.$$eval('.g-blk', a => a.map(x => x.textContent).join(' ')) === 'I am a student' && await p.$eval('.g-blk u', e => e.textContent) === 'am', '積木和關鍵字底線');
    await p.click('.g-var[data-v="1"]');
    check(await p.$$eval('.g-cell.new', a => a.map(x => x.querySelector('.g-blk').textContent).join()) === 'She,is', '換主角：只有變的積木會跳一下');
    await p.waitForFunction(() => window.__spoken.slice(-1)[0] === 'She is a student.', null, { timeout: 4000 }).catch(() => {});
    check((await p.evaluate(() => window.__spoken.slice(-1)[0])) === 'She is a student.', '換了就念新的句子');
    await p.click('#cardNext');
    check(await p.$$eval('.g-br', a => a.length) === 1 && await p.$('.g-vars') === null, '長句分兩行；只有一種說法時不顯示切換');
    await p.click('#cardBack'); await p.waitForSelector('.g-var');
    await p.click('#cardNext'); await p.click('#cardNext');
    check((await curQ(p)).i === 0, '看完直接開始練習');
    check(!p.errs.length, '沒有程式錯誤');
    await ctx.close();
  }

  console.log('練習一局');
  {
    const ctx = await ctxOf(FAKE), p = await open(ctx, 'grammar.html' + Q + '&tab=' + encodeURIComponent('七上'));
    await ready(p);
    await p.click('[data-act="quiz"]');
    const s1 = await playRound(p, [1, 4, 6]);
    check(s1.slice(0, 8).map(x => x.type).join() === 'two,two,two,two,order,order,culprit,four', '8 題由簡單到難');
    check(s1.length === 11 && s1.slice(8).every(x => x.redo) && s1.slice(8).map(x => x.id).sort().join() === [s1[1].id, s1[4].id, s1[6].id].sort().join(), '答錯的 3 題，最後再練一次（順序打亂）');
    check((await p.$eval('.stats', e => e.innerText.replace(/\s+/g, ' '))).includes('5 / 8'), '結果：第一次就答對 5 / 8（重練的不算）');
    check(await p.$$eval('.g-miss li', a => a.length) === 3, '結果：列出 3 句再看一眼');
    await shot(p, 'result');
    const r = (await rec(p)).sheets[SID]['七上|L1|be 動詞'];
    check(Object.keys(r.q).length === 8 && Object.values(r.q).filter(x => x[0]).length === 5 && r.n === 1, '紀錄：8 題、對 5 題、1 局');
    await p.click('#again');
    const s2 = await playRound(p, []);
    check(s2.length === 8 && await p.isVisible('.g-learned'), '第二局全對：這個文法點學會了');
    await p.click('#toList');
    check(await p.$eval('.g-point.done .g-name', e => e.textContent) === 'be 動詞', '回清單：標示學會了');
    check(!p.errs.length, '沒有程式錯誤' + p.errs.join());
    // 重新整理還在；換學習者是空的
    await p.reload(); await ready(p);
    check(await p.$$eval('.g-point.done', a => a.length) === 1, '重新整理：進度還在');
    await ctx.close();
  }

  console.log('重組、抓兇手的細節');
  {
    const ctx = await ctxOf(FAKE), p = await open(ctx, 'grammar.html' + Q + '&tab=' + encodeURIComponent('七上'));
    await ready(p); await p.click('[data-act="quiz"]');
    for (let i = 0; i < 4; i++) { await solve(p); await p.click('#nextQ'); }
    const q = (await curQ(p)).q;
    const wrongOrder = q.parts.map((_, i) => i).reverse();
    for (let n = 0; n < 3; n++) {
      const left = await p.evaluate(() => GrammarPractice._run().slots.map((v, i) => v == null ? i : -1).filter(i => i >= 0));
      const order = left.slice().reverse();
      for (const i of order) for (const b of await p.$$('#tray .g-tile')) if ((await b.textContent()) === q.parts[i]) { await b.click(); break; }
      if (await p.$('#nextQ')) break;
    }
    check(!!(await p.$('#nextQ')), '重組：試三次以內一定會結束（不會卡住）');
    await p.click('#nextQ');
    const q2 = (await curQ(p)).q;
    if (q2.type === 'order') {
      await p.click('#tray .g-tile'); await p.click('#line .g-slot.full');
      check(await p.$$eval('#tray .g-tile', a => a.length) === q2.parts.length, '重組：點放好的字卡可以拿回來');
      await solve(p); await p.click('#nextQ');
    }
    const q3 = (await curQ(p)).q;
    const miss = q3.parts.map((_, i) => i).filter(i => i !== q3.wrong);
    await p.click(`#line [data-c="${miss[0]}"]`);
    check(!(await p.$('#nextQ')) && /再找找看/.test(await p.textContent('#msg')), '抓兇手：點錯一次給提示，再找一次');
    await p.click(`#line [data-c="${miss[1]}"]`);
    check(!!(await p.$('#nextQ')) && await p.$eval('.g-tile.found', e => e.textContent) === 'isam', '抓兇手：第二次還是錯就公布，並改好');
    await p.click('#nextQ');
    check(await p.$$eval('.g-q.talk .l', a => a.length) === 2 && await p.$eval('.g-q .hint', e => e.textContent) === '你', '對話分兩行，中文提示另外放');
    await p.click('#quitBtn');
    check(await p.isVisible('#setup'), '中途離開：回到清單');
    check(!!(await rec(p)).sheets[SID], '中途離開：做過的題目有記下來');
    await ctx.close();
  }

  console.log('課堂模式、鍵盤');
  {
    const ctx = await ctxOf(FAKE, { desktop: true, viewport: { width: 1366, height: 768 } });
    const p = await open(ctx, 'grammar.html' + Q + '&class=1&tab=' + encodeURIComponent('七上'));
    await ready(p);
    check(!(await p.$('.g-prog')) && await p.isVisible('#classNote'), '課堂模式：不顯示個人進度');
    await p.focus('[data-act="quiz"]'); await p.keyboard.press('Enter');
    for (let i = 0; i < 4; i++) {
      const c = await curQ(p);
      const opts = await p.$$eval('#qOpts .opt', a => a.map(b => b.getAttribute('data-o')));
      await p.keyboard.press(String(opts.findIndex(o => G.same(o, c.q.answer)) + 1));
      await p.waitForSelector('#nextQ'); await p.keyboard.press('Enter');
      await p.waitForFunction(i => GrammarPractice._run().i === i + 1, i);
    }
    check((await curQ(p)).i === 4, '數字鍵選答案、Enter 下一題');
    const seen = await playRound(p, []);
    check(!!(await p.$('.g-end-card')) && await rec(p) === null && seen.length === 4, '課堂模式：整局做完，沒有寫任何紀錄');
    const keys = await p.evaluate(() => Object.keys(localStorage).filter(k => /grammar|learners|prefs/.test(k)));
    check(!keys.length, '課堂模式：沒有留下任何個人資料' + keys.join());
    await ctx.close();
  }

  console.log('學習者分開');
  {
    const ctx = await ctxOf(FAKE), p = await open(ctx, 'grammar.html' + Q + '&tab=' + encodeURIComponent('七上'));
    await ready(p); await p.click('[data-act="quiz"]'); await solve(p);
    const id = await p.evaluate(() => { const a = Learner.add('測試弟弟'); Learner.switchTo(a.id); return a.id; });
    await p.reload(); await ready(p);
    check((await p.$$eval('.g-prog', a => a.map(x => x.innerText.trim()))).every(x => /學會 0 /.test(x)), '換成另一位學習者：進度是空的');
    await p.click('[data-act="quiz"]'); await solve(p); 
    const all = await p.evaluate(id => [localStorage.getItem('enReadingPractice.grammar.v1'), localStorage.getItem('enReadingPractice.u.' + id + '.grammar.v1')], id);
    check(all.every(Boolean), '兩個人的紀錄分開存');
    await ctx.close();
  }

  console.log('真實題庫：每個文法點打開看重點、做一局');
  {
    const ctx = await ctxOf(REALTABS()), p = await open(ctx, 'grammar.html' + Q);
    await ready(p); await p.click('[data-book="__map__"]');
    const n = await p.$$eval('.g-point', a => a.length);
    check(n === 13 && !(p.warns || []).length, '13 個文法點，沒有讀不懂的題目');
    const bad = [];
    for (const size of [[360, 640], [412, 800], [1366, 768]]) {
      await p.setViewportSize({ width: size[0], height: size[1] });
      (await fits(p)).forEach(x => bad.push(size[0] + ' 清單 ' + x));
    }
    for (let i = 0; i < n; i++) {
      const size = [[360, 640], [412, 800], [1366, 768]][i % 3];
      await p.setViewportSize({ width: size[0], height: size[1] });
      await p.click(`[data-act="card"][data-i="${i}"]`); await p.waitForSelector('.g-card');
      for (let c = 0; c < 6 && await p.$('.g-card'); c++) {
        const vs = await p.$$('.g-var');
        for (let v = 0; v < Math.max(1, vs.length); v++) { if (v) await p.click(`.g-var[data-v="${v}"]`); (await fits(p)).forEach(x => bad.push(size[0] + ' 重點 ' + i + '-' + c + '-' + v + ' ' + x)); }
        if (size[1] >= 768 && !(await p.$eval('#cardNext', b => b.getBoundingClientRect().bottom <= innerHeight + 1))) bad.push(size[0] + ' 重點 ' + i + '-' + c + ' 要捲動才看得到按鈕');
        if (i < 3) await shot(p, 'card-' + size[0] + '-' + i + '-' + c);
        await p.click('#cardNext');
      }
      for (let k = 0; k < 30 && !(await p.$('.g-end-card')); k++) {
        const c = await curQ(p);
        (await fits(p)).forEach(x => bad.push(size[0] + ' 題目 ' + i + ' #' + c.q.id + ' ' + x));
        if (i < 3) await shot(p, 'q-' + size[0] + '-' + c.i + (c.redo ? 'r' : '') + '-' + c.q.type);
        await solve(p, !c.redo && c.i === 0);
        (await fits(p)).forEach(x => bad.push(size[0] + ' 答後 ' + i + ' #' + c.q.id + ' ' + x));
        const vis = await p.$eval('#nextQ', b => { const r = b.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top >= 0; });
        if (!vis) bad.push(size[0] + ' 「下一題」看不到 ' + i + ' #' + c.q.id);
        if (i < 3) await shot(p, 'a-' + size[0] + '-' + c.i + (c.redo ? 'r' : '') + '-' + c.q.type);
        await p.click('#nextQ');
      }
      if (i < 3) await shot(p, 'end-' + size[0]);
      (await fits(p)).forEach(x => bad.push(size[0] + ' 結果 ' + i + ' ' + x));
      await p.click('#toList');
    }
    check(!bad.length, '三種螢幕：沒有左右超出、按鈕夠大、答完就看得到「下一題」' + (bad.length ? '\n      ' + bad.slice(0, 12).join('\n      ') : ''));
    check(!p.errs.length, '沒有程式錯誤' + p.errs.join());
    await shot(p, 'list');
    await ctx.close();
  }

  await browser.close();
  process.exit(L.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
