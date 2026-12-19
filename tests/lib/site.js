// 共用的測試輔助函式（真實七上、八上資料、假的語音辨識和念單字）。從 tests/suites/record.js 抽出來，給全站學習者的測試共用。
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


// ===== 階段 2a+：我的學習紀錄（首頁入口、record.html、自動記錄） =====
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
const lsAll = page => page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
module.exports = {
  B, OUT, REAL, SID, OTHER, KEY, toCsv, read, sheetRoute, mocks, check, newCtx, go, store, cardText, runInfo, waitCard, playWords,
  recStore, recSum, readAll, fullDay, lsAll,
  setBrowser: b => { browser = b; }, setBase: b => { B = b; }, base: () => B, result: () => ({ ok, bad }),
  done: () => { console.log('\n通過 ' + ok + '，失敗 ' + bad); return bad; }
};
