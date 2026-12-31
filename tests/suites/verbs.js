// 不規則動詞過去式（verbs.html）：首頁入口、選組、六關完整做完、答錯再考、錯題優先、範圍、紀錄、學習者分開、課堂模式、念法、鍵盤、各種螢幕
// 沒有 Playwright 內建的 Chromium 時，可以用環境變數 CHROME_PATH 指定別的 Chromium（一個 context 一個瀏覽器）
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const L = require('../lib/site.js');
const V = require('../../verbs-core.js');
const { check, toCsv } = L;
if (process.env.BASE) L.setBase(process.env.BASE);
const SHOT = process.env.SHOT || '';
const REC = 'enReadingPractice.verbs.v1';
const LKEY = 'enReadingPractice.learners.v1';
const SENT = toCsv([['課次', '編號', '分類', '英文句子', '中文翻譯', '小提醒'], ['L1', '1', 'Reading', 'I went to the park.', '我去了公園。', '']]);

const launchOpt = { args: [], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) };
let shared;
async function ctxOf(o = {}) {
  const br = process.env.CHROME_PATH ? await chromium.launch(launchOpt) : shared;
  const ctx = await br.newContext({ viewport: o.viewport || { width: 412, height: 800 }, hasTouch: !o.desktop, isMobile: !o.desktop });
  if (br !== shared) { const close = ctx.close.bind(ctx); ctx.close = async () => { await close(); await br.close(); }; }
  if (!o.fonts) await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route(/\.mp3$/, r => r.fulfill({ status: 404, body: '' }));
  await ctx.route('https://docs.google.com/**', route => {
    const u = route.request().url(), h = { 'access-control-allow-origin': '*' };
    if (u.includes('/htmlview')) return route.fulfill({ status: 200, contentType: 'text/html', headers: h, body: '<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>items.push({name: "七上", pageUrl: "x", gid: "1"});</script></body></html>' });
    return route.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: SENT });
  });
  await ctx.addInitScript(seed => {
    window.__spoken = [];
    const ss = window.speechSynthesis;
    if (ss) { ss.speak = u => { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 10); }; ss.cancel = () => {}; }
    window.__VERBS_TODAY = '2026-12-29';
    if (seed) Object.keys(seed).forEach(k => { if (!sessionStorage.getItem('seeded:' + k)) { localStorage.setItem(k, seed[k]); sessionStorage.setItem('seeded:' + k, '1'); } });
  }, o.seed || null);
  return ctx;
}
async function open(ctx, url) {
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(L.base() + url);
  return p;
}
const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, 'verbs-' + n + '.png') }); };
const rec = p => p.evaluate(k => JSON.parse(localStorage.getItem(k) || 'null'), REC);
const item = p => p.evaluate(() => { const r = VerbsPractice._run(); if (!r || !r.list) return null; const it = r.list[r.i]; return it ? { lv: it.lv, b: it.v.b, p: it.v.p, key: it.v.key, pos: r.sp && r.sp.pos, bank: r.sp && r.sp.bank, n: r.list.length, i: r.i } : null; });
// 答一題；wrong＝故意答錯
async function solve(p, wrong) {
  const it = await item(p);
  if (it.lv === 1) { await p.click('#flip'); await p.click('#nextCard'); return it; }
  if (it.lv === 2) {
    const os = await p.$$eval('#opts .opt', a => a.map(x => x.getAttribute('data-o')));
    const pick = os.findIndex(o => wrong ? o !== it.p : o === it.p);
    await p.click(`#opts .opt >> nth=${pick}`);
  } else if (it.lv === 3) {
    const used = [];
    for (const pos of it.pos) {
      let t = it.bank.findIndex((c, i) => used.indexOf(i) < 0 && (wrong ? c !== it.p[pos] : c === it.p[pos]));
      used.push(t);
      await p.click(`#bank .tile[data-t="${t}"]`);
    }
  } else {
    await p.fill('#typed', wrong ? it.p + 'x' : it.p.toUpperCase());
    await p.click('#checkBtn');
  }
  await p.waitForSelector('#nextQ');
  return it;
}
async function playLevel(p, wrongKeys) {
  const seen = {}, log = [];
  for (let t = 0; t < 40; t++) {
    if (await p.$('.vb-end')) break;
    const it = await item(p);
    const wrong = wrongKeys && wrongKeys.indexOf(it.key) >= 0 && !seen[it.key];
    seen[it.key] = 1;
    await solve(p, wrong);
    log.push(it.key + (wrong ? '✘' : ''));
    if (it.lv !== 1) await p.click('#nextQ');
  }
  return log;
}
async function fits(p) {
  return p.evaluate(() => {
    const bad = [], W = document.documentElement.clientWidth;
    document.querySelectorAll('button, .opt, input, select, .vb-pair').forEach(e => {
      const r = e.getBoundingClientRect();
      if (!r.width || getComputedStyle(e).visibility === 'hidden') return;
      if (r.right > W + 1 || r.left < -1) bad.push('超出右邊：' + (e.id || e.className || e.tagName) + ' ' + Math.round(r.right));
      if (e.matches('button, .opt, input, select') && r.height < 43 && !e.closest('.lr-tag-host, .class-toggle-row, .cm-dialog, .battle-head, .p-top, .class-badge')) bad.push('太小：' + (e.id || e.className) + ' ' + Math.round(r.height));
    });
    return bad;
  });
}

(async () => {
  if (!process.env.CHROME_PATH) shared = await chromium.launch(launchOpt);

  console.log('首頁入口');
  {
    const ctx = await ctxOf(), p = await open(ctx, 'index.html');
    await p.waitForFunction(() => { const a = document.getElementById('verbLink'); return a && a.offsetWidth > 0 && /from=home/.test(a.getAttribute('href')); }, null, { timeout: 10000 });
    const href = await p.getAttribute('#verbLink', 'href');
    check(/^verbs\.html\?/.test(href) && /tab=/.test(href), '自由練習有「動詞過去式」，帶冊別和 from=home：' + href);
    const w = await p.$eval('#verbLink', a => a.offsetWidth / a.parentNode.offsetWidth);
    check(w > 0.9, '沒有文法練習時自己一整排');
    await p.$eval('#verbLink', e => e.scrollIntoView({ block: 'center' })); await shot(p, 'home');
    await p.click('#verbLink');
    await p.waitForSelector('.vb-group');
    check(/home=1/.test(await p.getAttribute('#backLink', 'href')) && /首頁/.test(await p.textContent('#backLink')), '返回鍵回首頁');
    check(!p.errs.length, '沒有程式錯誤 ' + p.errs.join());
    await ctx.close();
  }

  console.log('選組、範圍');
  {
    const ctx = await ctxOf(), p = await open(ctx, 'verbs.html');
    await p.waitForSelector('.vb-group');
    check(await p.$$eval('.vb-group', a => a.length) === 13, '13 組');
    check(await p.textContent('#rangeCount') === '72 個動詞', '一開始是全部 72 個');
    check(await p.$eval('.vb-lv[data-g="same"][data-lv="2"]', b => b.disabled) && !(await p.$eval('.vb-lv[data-g="same"][data-lv="1"]', b => b.disabled)), '只能從第 1 關開始');
    check(await p.isHidden('#reviewBtn'), '還沒有錯過的字：不顯示「練錯過的字」');
    await p.selectOption('#rangeSel', '0');
    const n0 = V.VERBS.filter(v => v.at === 0).length;
    check(await p.textContent('#rangeCount') === n0 + ' 個動詞', '國小學過的：' + n0 + ' 個');
    const pairs = await p.$$eval('.vb-pair', a => a.map(x => x.textContent));
    check(pairs.some(t => t === 'go → went') && !pairs.some(t => /^buy/.test(t)), '只列國小學過的字');
    check((await rec(p)).range === 0, '範圍記住');
    await p.reload(); await p.waitForSelector('.vb-group');
    check(await p.$eval('#rangeSel', s => s.value) === '0', '重新打開還是國小學過的');
    await p.selectOption('#rangeSel', '305');
    check(!(await p.$$eval('.vb-pair', a => a.map(x => x.textContent))).some(t => /drive|ride/.test(t)), '到八上第 5 課：drive、ride（第 6 課）不出現');
    await shot(p, 'setup');
    await ctx.close();
  }

  console.log('一組做完六關（第一次答錯的字會再考，錯過的字排前面）');
  {
    const ctx = await ctxOf(), p = await open(ctx, 'verbs.html');
    await p.waitForSelector('.vb-group');
    await p.click('.vb-go[data-g="ought"]');
    check(/aught/.test(await p.textContent('.vb-tipcard')), '第 1 關先看這一組的規律');
    await p.click('#goCards');
    await p.waitForTimeout(500);
    await p.click('#flip'); await p.waitForTimeout(1500);
    const said = await p.evaluate(() => window.__spoken.filter(t => t.trim()));
    check(said.join('|') === 'bring|bring, brought', '翻卡：先念原形，翻過來把原形和過去式念成一句：' + said.join('|'));
    check(await p.$eval('#flip .back mark', m => m.textContent) === 'ought', '變了的字母標出來');
    await p.click('#nextCard');
    await playLevel(p);
    check(/第 1 關過關/.test(await p.textContent('.vb-end')), '第 1 關看完就過關');
    check((await rec(p)).g.ought.lv === 1, '紀錄：過了第 1 關');
    await p.click('#nextLv');
    const log2 = await playLevel(p, ['buy']);
    check(log2.filter(k => k === 'buy').length === 1 && log2.indexOf('buy✘') >= 0 && log2.length === 7, '第 2 關：buy 答錯，最後再考一次：' + log2.join(','));
    const end = await p.textContent('.vb-end');
    check(/5 \/ 6/.test(end) && /buy → bought/.test(end), '結果：第一次答對 5 / 6，列出 buy');
    let r = await rec(p);
    check(r.g.ought.lv === 2 && r.w.buy.w === 1 && r.w.buy.m === 1 && r.w.bring.w === 0, '紀錄：第 2 關、buy 標成錯過');
    await p.click('#nextLv');
    const first3 = await item(p);
    check(first3.key === 'buy' && first3.lv === 3, '第 3 關：錯過的 buy 排第一個');
    await playLevel(p);
    r = await rec(p);
    check(r.w.buy.w === 0 && r.w.buy.m === 1, 'buy 這次一次就對：拿掉標記，錯過次數留著');
    for (const lv of [4, 5, 6]) {
      await p.click('#nextLv');
      if (lv === 5) {
        const it = await item(p);
        const s = await p.waitForFunction(w => window.__spoken.slice(-1)[0] === w, it.p, { timeout: 3000 }).then(() => it.p, async () => p.evaluate(() => window.__spoken.slice(-1)[0]));
        check(s === it.p, '聽寫：念過去式 ' + s);
        check(await p.isVisible('#slow') && !(await p.textContent('.learn-card')).includes(it.p), '聽寫：有「慢一點」，畫面上沒有答案');
        await shot(p, 'l5');
      }
      if (lv === 6) {
        const it = await item(p);
        check((await p.textContent('.vb-sent')).includes('(' + it.b + ')'), '句子：括號裡是原形');
        await solve(p);
        const s = await p.waitForFunction(w => window.__spoken.slice(-1)[0] === w, V0(it.key), { timeout: 3000 }).then(() => V0(it.key), async () => p.evaluate(() => window.__spoken.slice(-1)[0]));
        check(s === V0(it.key), '句子：答完念整句 ' + s);
        check((await p.textContent('#blank')) === it.p, '空格填上答案');
        await p.click('#nextQ');
      }
      await playLevel(p);
    }
    check(/6 關都過了/.test(await p.textContent('.vb-end')), '第 6 關過了：這一組 6 關都過了');
    await p.click('#toList');
    check(await p.$eval('.vb-group[data-g="ought"]', g => g.classList.contains('done')) && await p.$$eval('.vb-lv.done[data-g="ought"]', a => a.length) === 6, '選組畫面：六關都打勾');
    check(!p.errs.length, '沒有程式錯誤 ' + p.errs.join());
    await ctx.close();
  }
  function V0(key) { const v = V.byKey(key); return V.sentence(v).full; }

  console.log('快速翻卡：只念現在這一張，舊的不會排在後面念');
  {
    const ctx = await ctxOf(), p = await open(ctx, 'verbs.html?class=1');
    await p.waitForSelector('.vb-group');
    // 念一句要 600 毫秒才念完，模擬手機上真的要花時間念
    await p.evaluate(() => {
      let cur = null;
      speechSynthesis.speak = u => { window.__spoken.push(u.text); cur = u; setTimeout(() => { if (cur === u) { cur = null; u.onend && u.onend(); } }, 600); };
      speechSynthesis.cancel = () => { if (cur) { const u = cur; cur = null; window.__spoken.push('(停)'); u.onend && u.onend(); } };
    });
    await p.click('.vb-lv[data-g="same"][data-lv="1"]'); await p.click('#goCards');
    for (let i = 0; i < 4; i++) { await p.click('#flip'); await p.waitForTimeout(150); await p.click('#nextCard'); await p.waitForTimeout(60); }
    const it = await item(p), from = await p.evaluate(() => window.__spoken.length);
    await p.waitForTimeout(2500);
    const after = await p.evaluate(n => window.__spoken.slice(n).filter(t => t !== '(停)' && t.trim()), from);
    const stale = after.filter(t => t !== it.b);
    check(!stale.length, '連按 4 張之後，只念第 5 張的 ' + it.b + (stale.length ? '，多念了：' + stale.join('、') : ''));
    await p.click('#flip'); await p.waitForTimeout(150); await p.click('#hear'); await p.waitForTimeout(150); await p.click('#hear');
    const f2 = await p.evaluate(() => window.__spoken.length);
    await p.waitForTimeout(1500);
    const a2 = await p.evaluate(n => window.__spoken.slice(n).filter(t => t !== '(停)'), f2);
    check(a2.length <= 1, '連按「再聽一次」：不會一直排隊念（之後只念 ' + a2.length + ' 次）');
    await p.click('#quitBtn');
    const f3 = await p.evaluate(() => window.__spoken.length);
    await p.waitForTimeout(1000);
    check(!(await p.evaluate(n => window.__spoken.slice(n).filter(t => t !== '(停)').length, f3)), '按「離開」：馬上停，不再念');
    await ctx.close();
  }

  console.log('打字、念法、錯題練習');
  {
    const seed = { [REC]: JSON.stringify({ v: 1, g: { same: { lv: 3 }, ee: { lv: 2 } }, w: { read: { w: 1, m: 2 }, meet: { w: 1, m: 1 } } }) };
    const ctx = await ctxOf({ seed }), p = await open(ctx, 'verbs.html');
    await p.waitForSelector('.vb-group');
    check(/練錯過的字（2 個）/.test(await p.textContent('#reviewBtn')), '有錯過的字：顯示「練錯過的字（2 個）」');
    check(!(await p.$eval('.vb-lv[data-g="same"][data-lv="4"]', b => b.disabled)) && await p.$eval('.vb-lv[data-g="same"][data-lv="5"]', b => b.disabled), '過了第 3 關：可以玩第 4 關，第 5 關還沒開');
    await p.click('.vb-lv[data-g="same"][data-lv="4"]');
    const it = await item(p);
    check(it.key === 'read', '錯過的 read 排第一個');
    await p.fill('#typed', '  READ ');
    await p.click('#checkBtn');
    check(/答對了/.test(await p.textContent('.g-result')), '大小寫、前後空白不算錯');
    await p.click('#quitBtn');
    await p.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); s.g.same.lv = 4; s.w.read.w = 1; localStorage.setItem(k, JSON.stringify(s)); }, REC);
    await p.reload(); await p.waitForSelector('.vb-group');
    await p.click('#reviewBtn');
    let sawRead = false;
    for (let t = 0; t < 2; t++) {
      const r1 = await item(p);
      if (r1.key === 'read') {
        check(r1.lv === 5, '錯題練習：read 用 same 組還沒過的第 5 關（聽寫）');
        await p.waitForFunction(() => window.__spoken.slice(-1)[0] === 'red', null, { timeout: 3000 }).then(() => check(true, 'read 的過去式聽寫：念 red'), () => check(false, 'read 的過去式聽寫：念 red'));
        await p.fill('#typed', 'red'); await p.click('#checkBtn');
        check(/念起來像 red，寫法和原形一樣/.test(await p.textContent('.g-result')), '寫成 red：提醒寫法和原形一樣');
        sawRead = true;
      } else {
        check(r1.key === 'meet' && r1.lv === 3, '錯題練習：meet 用 ee 組還沒過的第 3 關（補字母）');
        await solve(p, true);
      }
      await p.click('#nextQ');
    }
    check(sawRead, '兩個錯過的字都考到');
    await playLevel(p);
    check(/練完了/.test(await p.textContent('.vb-end')), '錯題練習完成');
    const r = await rec(p);
    check(r.w.read.w === 1 && r.w.read.m === 3, '這次第一次又錯：read 還是錯過的字（錯 3 次）');
    await ctx.close();
  }

  console.log('鍵盤（教室電腦）');
  {
    const ctx = await ctxOf({ desktop: true, viewport: { width: 1366, height: 768 }, seed: { [REC]: JSON.stringify({ v: 1, g: { d: { lv: 2 } }, w: {} }) } });
    const p = await open(ctx, 'verbs.html');
    await p.waitForSelector('.vb-group');
    await p.click('.vb-lv[data-g="d"][data-lv="3"]');
    const it = await item(p);
    for (const pos of it.pos) await p.keyboard.press(it.p[pos]);
    check(await p.$('#nextQ') && /答對了/.test(await p.textContent('.g-result')), '第 3 關：直接打字母');
    await p.keyboard.press('ArrowRight');
    check((await item(p)).i === 1, '右鍵：下一題');
    await shot(p, 'pc-l3');
    await ctx.close();
  }

  console.log('學習者分開、課堂模式');
  {
    const list = { v: 1, last: 'lab12cd', ask: false, order: ['me', 'lab12cd'], list: { me: { name: '我的學習', created: '2026-12-01' }, lab12cd: { name: '小明', created: '2026-12-01' } } };
    const ctx = await ctxOf({ seed: { [LKEY]: JSON.stringify(list) } }), p = await open(ctx, 'verbs.html');
    await p.waitForSelector('.vb-group');
    await p.click('.vb-go[data-g="aux"]'); await p.click('#goCards'); await playLevel(p);
    const keys = await p.evaluate(() => Object.keys(localStorage).filter(k => /verbs\.v1/.test(k)));
    check(keys.join() === 'enReadingPractice.u.lab12cd.verbs.v1', '小明的紀錄存在自己的 key：' + keys.join());
    await ctx.close();
    const c2 = await ctxOf(), p2 = await open(c2, 'verbs.html?class=1');
    await p2.waitForSelector('.vb-group');
    check(await p2.isVisible('#classNote') && !(await p2.$eval('.vb-lv[data-g="same"][data-lv="6"]', b => b.disabled)), '課堂模式：每一關都可以直接玩');
    await p2.click('.vb-lv[data-g="same"][data-lv="2"]'); await playLevel(p2, ['cost']);
    await p2.click('#toList');
    await p2.selectOption('#rangeSel', '0');
    check(!(await p2.evaluate(() => Object.keys(localStorage).filter(k => /verbs/.test(k)).length)), '課堂模式：不寫任何紀錄');
    check(/class=1/.test(await p2.getAttribute('#backLink', 'href')), '課堂模式：返回連結帶著 class=1');
    await c2.close();
  }

  console.log('各種螢幕（每一關）');
  for (const size of [[360, 640], [320, 568], [412, 800], [740, 360], [1366, 768], [1920, 1080]]) {
    const ctx = await ctxOf({ viewport: { width: size[0], height: size[1] }, desktop: size[0] >= 1000 });
    const p = await open(ctx, 'verbs.html?class=1');
    await p.waitForSelector('.vb-group');
    const bad = (await fits(p)).map(x => '選組 ' + x);
    for (const lv of [1, 2, 3, 4, 5, 6]) {
      await p.click(`.vb-lv[data-g="aux"][data-lv="${lv}"]`);
      if (lv === 1) await p.click('#goCards');
      (await fits(p)).forEach(x => bad.push('第 ' + lv + ' 關 ' + x));
      if (lv > 1) {
        await solve(p, true);
        const vis = await p.$eval('#nextQ', b => { const r = b.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top >= 0; });
        if (!vis) bad.push('第 ' + lv + ' 關：答完看不到「下一題」');
        (await fits(p)).forEach(x => bad.push('第 ' + lv + ' 關答後 ' + x));
        if (size[0] === 360) await shot(p, '360-l' + lv);
      }
      await p.click('#quitBtn');
    }
    check(!bad.length, size.join('×') + '：沒有超出、按鈕夠大、答完看得到「下一題」' + (bad.length ? '\n      ' + bad.slice(0, 10).join('\n      ') : ''));
    check(!p.errs.length, size.join('×') + ' 沒有程式錯誤 ' + p.errs.join());
    await ctx.close();
  }

  console.log('翻卡：塗黃色的地方不蓋到「過去式」（用網站真的字型 Andika，連不到時用手機內建字型）');
  for (const size of [[320, 568], [360, 640], [412, 915], [1366, 768]]) {
    const ctx = await ctxOf({ viewport: { width: size[0], height: size[1] }, desktop: size[0] >= 1000, fonts: true });
    const p = await open(ctx, 'verbs.html?class=1');
    await p.waitForSelector('.vb-group');
    await p.evaluate(() => document.fonts && document.fonts.ready);
    const font = await p.evaluate(() => document.fonts && document.fonts.check('700 40px Andika'));
    const bad = [];
    for (const g of V.GROUPS) {
      await p.click(`.vb-lv[data-g="${g.id}"][data-lv="1"]`);
      await p.click('#goCards');
      for (let i = 0; i < V.groupWords(g.id).length; i++) {
        await p.click('#flip');
        const r = await p.evaluate(() => {
          const lab = document.querySelector('#flip .back .vb-lab').getBoundingClientRect(), w = document.querySelector('#flip .back .vb-word'), m = w.querySelector('mark');
          const card = document.getElementById('flip').getBoundingClientRect(), wr = w.getBoundingClientRect();
          return { word: w.textContent, gap: m ? m.getBoundingClientRect().top - lab.bottom : 99, out: wr.right > card.right + 1 || wr.left < card.left - 1 };
        });
        if (r.gap < 0) bad.push(r.word + ' 蓋到 ' + Math.round(-r.gap) + 'px');
        if (r.out) bad.push(r.word + ' 超出卡片');
        await p.click('#nextCard');
      }
      await p.click('#quitBtn');
    }
    check(!bad.length, size.join('×') + (font ? '（Andika）' : '（內建字型）') + '：72 張卡，塗色都不蓋到「過去式」、字不超出卡片' + (bad.length ? '\n      ' + bad.slice(0, 10).join('\n      ') : ''));
    if (size[0] === 412) { await p.click('.vb-lv[data-g="ought"][data-lv="1"]'); await p.click('#goCards'); await p.click('#flip'); await shot(p, 'flip-brought'); }
    await ctx.close();
  }

  if (shared) await shared.close();
  process.exit(L.done() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
