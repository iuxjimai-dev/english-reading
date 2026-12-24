// 單字遊戲的出題規則（quest-core.js）：不開瀏覽器，直接用 Node 測
const Q = require('../../quest-core.js'), fs = require('fs'), path = require('path');
let ok = 0, bad = 0; const check = (c, m) => { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } };
// 固定的亂數，結果每次都一樣
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const DAY = 86400000, NOW = 1e12, key = w => w.en + '|' + w.zh;
const mk = n => Array.from({ length: n }, (_, i) => ({ en: 'word' + String.fromCharCode(97 + i % 26) + (i > 25 ? 'x' : ''), zh: '意思' + i, must: i % 2 === 0 }));

console.log('\n## 挑一場要練的字');
const W = mk(40), rnd = rng(1);
let d = Q.pickDeck(W, 7, { now: NOW, random: rnd });
check(d.length === 7 && new Set(d.map(key)).size === 7, '40 個字挑 7 個，不重複');
check(d.every(w => w.must), '都沒練過時，先挑必背的字');
check(Q.pickDeck(W.slice(0, 3), 7, { now: NOW, random: rnd }).length === 3, '單字不夠就全部練');
check(Q.pickDeck([W[0], W[0], W[1]], 7, { now: NOW, random: rnd }).length === 2, '兩課都有的同一個字只算一次');
check(Q.pickDeck([], 7, {}).length === 0, '沒有單字時不會出錯');
const info = {}; W.forEach((w, i) => { info[key(w)] = i < 10 ? { s: 1, t: NOW - DAY } : i < 20 ? { s: 4, t: NOW - 30 * DAY } : i < 30 ? { s: 4, t: NOW - DAY } : null; });
let sum = { weak: 0, fresh: 0, fade: 0, solid: 0 };
for (let i = 0; i < 300; i++) Q.pickDeck(W, 7, { info: w => info[key(w)], now: NOW, random: rnd }).forEach(w => sum[Q.kindOf(info[key(w)], NOW)]++);
check(sum.weak >= 900 - 10 && sum.fresh >= 890 && sum.fade >= 290, '混著挑：不熟的 3、沒練過的 3、快忘記的 1（300 場合計 ' + JSON.stringify(sum) + '）');
const allSolid = Q.pickDeck(W, 7, { info: () => ({ s: 4, t: NOW - DAY }), now: NOW, random: rnd });
check(allSolid.length === 7, '全部都熟了還是可以練');
check(Q.kindOf({ s: 2, t: NOW - 3 * DAY }, NOW) === 'fade' && Q.kindOf({ s: 4, t: NOW - 3 * DAY }, NOW) === 'solid', '星星少的字比較快排回來複習');

console.log('\n## 連打幾場會換不同的字，把整課練過一輪');
const st = {}, seen = new Set(); let games = 0;
while (seen.size < W.length && games < 30) {
  Q.pickDeck(W, 7, { info: w => st[key(w)], recent: w => (st[key(w)] || {}).r || 0, now: NOW, random: rnd }).forEach(w => { seen.add(key(w)); const o = st[key(w)] || (st[key(w)] = { s: 0, t: NOW, r: 0 }); o.s = Math.min(4, o.s + 1); o.r++; });
  games++;
}
check(games <= 9, '40 個字，' + games + ' 場就全部練過（全部答對時）');
const wrongKey = key(W[4]); st[wrongKey] = { s: 0, t: NOW, r: 0 };
let back = 0; for (let i = 0; i < 100; i++) if (Q.pickDeck(W, 7, { info: w => st[key(w)], recent: w => (st[key(w)] || {}).r || 0, now: NOW, random: rnd }).some(w => key(w) === wrongKey)) back++;
check(back === 100, '剛剛答錯的字，下一場一定會再出現');

console.log('\n## 一場裡由簡單到難');
let badOrder = 0, repeat = 0, retryOk = 0, retryN = 0, types = {}, spellRetry = 0;
for (let s = 0; s < 600; s++) {
  const r = rng(s + 10), deck = Q.pickDeck(W, 7, { now: NOW, random: r }), run = Q.createRun(deck, { canListen: true, random: r }), right = {}, hist = [];
  let last = null, pend = {};
  for (let q = 1; q <= 24; q++) {
    const x = run.next(Math.min(1, q / 16)), k = key(x.w), good = r() < 0.7;
    types[x.type] = (types[x.type] || 0) + 1;
    if (k === last) repeat++;
    if (x.type !== 'en2zh' && !right[k]) badOrder++;          // 還沒答對過就出難的題型
    if (x.type === 'listen' && q <= 3) badOrder++;
    if (pend[k] && x.retry) { retryN++; if (q - pend[k] >= 2 && q - pend[k] <= 7) retryOk++; pend[k] = 0; }
    run.answer(good); if (good) right[k] = (right[k] || 0) + 1; else { pend[k] = q; if (right[k]) right[k]--; }
    last = k; hist.push(x.type);
  }
  if (hist.slice(0, 2).some(t => t !== 'en2zh')) badOrder++;
}
check(badOrder === 0, '沒答對過的字一定先出「看英文選中文」；前兩題最簡單');
check(repeat === 0, '同一個字不會連續出兩次');
check(retryN > 1000 && retryOk / retryN > 0.95, '答錯的字過兩三題就會再考一次（' + retryN + ' 次）');
check(types.spell > 0 && types.listen > 0 && types.zh2en > 0 && types.en2zh > types.spell, '四種題型都有：' + JSON.stringify(types));
const nl = Q.createRun(W.slice(0, 7), { canListen: false, random: rng(3) }); let hasListen = false;
for (let i = 0; i < 60; i++) { if (nl.next(0.5).type === 'listen') hasListen = true; nl.answer(true); }
check(!hasListen, '手機沒有英文語音時不出聽力題');
const ns = Q.createRun(W.slice(0, 7), { canListen: true, spellable: () => false, random: rng(4) }); let hasSpell = false;
for (let i = 0; i < 60; i++) { if (ns.next(0.5).type === 'spell') hasSpell = true; ns.answer(true); }
check(!hasSpell, '不能拼字的字（太短、認識字彙）不出拼字題');
check(Q.startLevel(0) === 0 && Q.startLevel(2) === 1 && Q.startLevel(4) === 2 && Q.startLevel(0, true) === 0 && Q.startLevel(2, true) === 2, '已經熟的字從難一點的題型開始；挑戰難度再難一級');
const hb = Q.createRun(W.slice(0, 10), { canListen: true, boss: true, random: rng(5) });
check(hb.list().every(x => x.lv >= 1) && hb.next(0).type !== 'en2zh', '隱藏魔王一開始就出難的');
const one = Q.createRun([W[0]], { random: rng(6) }); one.next(0); one.answer(false); check(key(one.next(0).w) === key(W[0]), '只剩一個字也能一直出');

console.log('\n## 長得像的字');
const P = ['quiet', 'quite', 'quick', 'banana', 'trip', 'trap', 'through', 'though', 'thought'].map(en => ({ en, zh: en }));
const la = (en, n) => Q.lookalikes({ en }, P, n).map(x => x.en);
check(la('quiet', 2).includes('quite') && !la('quiet', 6).includes('banana') && !la('quiet', 6).includes('quiet'), 'quiet → ' + la('quiet', 3).join('、'));
check(la('through', 2).sort().join() === 'though,thought', 'through → ' + la('through', 2).join('、'));

const real = path.join(process.env.REALDATA || path.join(__dirname, '../.realdata'), '八上單字.csv');
if (fs.existsSync(real)) {
  const rows = fs.readFileSync(real, 'utf8').split(/\r?\n/).slice(1).map(l => [...l.matchAll(/"((?:[^"]|"")*)"/g)].map(m => m[1])).filter(r => r[2] && r[4] && r[0] === 'L5').map(r => ({ en: r[2], zh: r[4], must: !!r[5] }));
  let n = 0; for (let s = 0; s < 200; s++) { const dk = Q.pickDeck(rows, 7, { random: rng(s), now: NOW }); if (dk.length === 7) n++; }
  check(n === 200, '真的八上第 5 課（' + rows.length + ' 個字）每場都挑得出 7 個');
}
console.log(`\n通過 ${ok}，失敗 ${bad}`);
process.exit(bad ? 1 : 0);
