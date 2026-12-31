// 答單字打怪的測試共用：假試算表、開頁面、作答、拼字、檢查按鈕有沒有被蓋住（monster.js、monster-layout.js 用）
// run(sections)：三段同時跑，紀錄照原本順序印出來。環境變數 ONLY 只跑名稱含這些字的段落。
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8768/', OUT = process.env.OUT || '/tmp';
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
const csv = rows => rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n');
const LIST = 'trip 旅行 n.,cash 現金 n.,corner 轉角 n.,market 市場 n.,mistake 錯誤 n.,railway 鐵路 n.,vendor 小販 n.,department store 百貨公司 n.,borrow 借入 v.,decide 決定 v.,discuss 討論 v.,remember 記得 v.,refuse 拒絕 v.,spend 花費 v.,cheap 便宜的 adj.,crowded 擁擠的 adj.,dangerous 危險的 adj.,narrow 狹窄的 adj.'.split(',').map(s => { const m = /^(.+) (\S+) (\S+)$/.exec(s); return m.slice(1); });
const WORDS = [['課次', '編號', '單字', '詞性', '中文', '必背', '備註', '記憶提示', '搭配詞', '搭配詞中文'],
  ...LIST.map((w, i) => ['L6', String(i + 1), w[0], w[2], w[1], 'V', '', '【拆字】' + w[0] + ' 的記憶提示，寫長一點看看會不會把按鈕擠出畫面。', 'the ' + w[0], '搭配：' + w[1]])];
const SENT = [['課次', '編號', '分類', '英文句子', '中文翻譯', '小提醒'], ...LIST.map((w, i) => ['L6', String(i + 1), 'Reading', 'We talked about the ' + w[0] + ' near the old station yesterday.', '我們昨天在舊車站附近談到' + w[1] + '。', ''])];
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B55}]/u;
let flat = null;
const P = 'enReadingPractice.';
async function open(o) {
  o = o || {};
  const small = (o.w || 412) < 700 || (o.h || 800) < 500;
  const ctx = await (o.browser || flat).newContext({ viewport: { width: o.w || 412, height: o.h || 800 }, isMobile: small, hasTouch: small });
  const words = o.words ? WORDS.slice(0, o.words + 1) : WORDS;
  await ctx.route('https://docs.google.com/**', r => {
    const h = { 'access-control-allow-origin': '*' }, u = r.request().url();
    if (o.offline) return r.abort();
    if (o.hang) return;   // 一直沒有回應
    if (u.includes('/htmlview')) return r.fulfill({ status: 200, contentType: 'text/html', headers: h, body: '<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>items.push({name: "八上", pageUrl: "x", gid: "1"});items.push({name: "八上單字", pageUrl: "x", gid: "2"});</script></body></html>' });
    return r.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: csv(u.includes('gid=2') ? words : SENT) });
  });
  if (o.block) await ctx.route(o.block, r => r.fulfill({ status: 404, body: '' }));
  await ctx.addInitScript(() => { window.__said = []; const s = window.speechSynthesis; if (s) { s.speak = u => { if (String(u.text).trim()) window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 5); }; s.cancel = () => {}; } });
  if (o.store) await ctx.addInitScript(s => { if (sessionStorage.__seeded) return; sessionStorage.__seeded = 1; Object.keys(s).forEach(k => localStorage.setItem(k, s[k])); }, o.store);
  if (o.tabLearner) await ctx.addInitScript(id => sessionStorage.setItem('enReadingPractice.learner.tab', id), o.tabLearner);
  const p = await ctx.newPage(), errs = []; p.on('pageerror', e => errs.push(e.message)); p.setDefaultTimeout(20000);
  await p.goto(o.url || B + 'monster/?sheet=' + SID + '&tab=八上&lesson=L6' + (o.q || ''));
  if (!o.raw) await loaded(p);
  return { ctx, p, errs };
}
const loaded = p => p.waitForFunction(() => window.MonsterGame && !MonsterGame._d().loading, null, { timeout: 20000 });
const begin = async (p, o) => { o = o || {}; if (o.job) await p.click('[data-job=' + o.job + ']'); if (o.round) await p.click('[data-round="' + o.round + '"]'); await p.click('#startBtn'); await p.click('#goBtn'); };
const st = p => p.evaluate(() => { const S = MonsterGame._s(); return { w: S.cur.w.word, type: S.cur.type, retry: S.cur.retry, lives: S.lives, hints: S.hints, power: S.power, hp: S.monHp, kills: S.kills, idx: S.idx, total: S.total, deck: S.deck.length, correct: S.correct }; });
const ready = p => p.waitForFunction(() => document.getElementById('readyView').hidden && !MonsterGame._s().busy && !MonsterGame._s().answered && document.getElementById('cardView').hidden, null, { timeout: 20000 });
const card = p => p.waitForSelector('#cardView:not([hidden])', { timeout: 20000 });
const pick = (p, right) => p.evaluate(r => { const S = MonsterGame._s(); document.querySelectorAll('.opt')[S.opts.findIndex((o, i) => o.ok === r && !document.querySelectorAll('.opt')[i].disabled)].click(); }, right);
async function answer(p, right) { await ready(p); const s = await st(p); await pick(p, right); await card(p); return s; }
async function spell(p, o) {
  o = o || {}; if (await p.isHidden('#spellBox')) await p.click('#goSpell');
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
  await p.waitForSelector('#spellMsg.good');
}
const next = async p => { if (await p.isVisible('#skipBtn')) await p.click('#skipBtn'); else await p.click('#nextBtn'); };
const stars = p => p.evaluate(() => { const a = Object.values(JSON.parse(localStorage['enReadingPractice.wordStars.v1'] || '{}'))[0] || {}, o = {}; Object.keys(a).forEach(k => { o[k.split('|')[0]] = a[k]; }); return o; });
// 每個字先放 s 顆星、days 天前練過
const seedStars = (s, days) => { const b = {}; LIST.forEach(w => { b[w[0] + '|' + w[1]] = { s, t: Date.now() - days * 86400000 }; }); return JSON.stringify({ [SID + '|八上']: b }); };
const store = p => p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]])); });
// 在畫面內，而且中心點沒有被別的東西蓋住
const blocked = (p, sels) => p.evaluate(sels => sels.filter(s => {
  const e = [...document.querySelectorAll(s)].filter(x => x.offsetParent);
  return !e.length || e.some(x => {
    const r = x.getBoundingClientRect(); if (r.top < -1 || r.left < -1 || r.bottom > innerHeight + 1 || r.right > innerWidth + 1) return true;
    const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !h || !(x === h || x.contains(h));
  });
}), sels);
async function run(list) {
  let ok = 0, bad = 0, i = 0;
  if (process.env.ONLY) list = list.filter(t => t.name.includes(process.env.ONLY));
  flat = await chromium.launch({ args: ['--disable-3d-apis'] });
  await Promise.all([0, 1, 2].map(async () => { while (i < list.length) { const t = list[i++]; t.lines = [];
    try { await t.fn((c, m) => { if (c) { ok++; t.lines.push('  ✔ ' + m); } else { bad++; t.lines.push('  ✘ ' + m); } }); } catch (e) { bad++; t.lines.push('  ✘ 測試中斷 ' + e.message.split('\n').slice(0, 3).join(' ')); } } }));
  list.forEach(t => { console.log('\n## ' + t.name); t.lines.forEach(l => console.log(l)); });
  await flat.close();
  console.log('\n通過 ' + ok + '，失敗 ' + bad); process.exit(bad ? 1 : 0);
}
module.exports = { B, OUT, SID, P, LIST, EMOJI, open, loaded, begin, st, ready, card, pick, answer, spell, next, stars, seedStars, store, blocked, run };
