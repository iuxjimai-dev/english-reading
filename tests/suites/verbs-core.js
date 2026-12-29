// 不規則動詞過去式的資料和規則（verbs-core.js）。Node，不開瀏覽器
'use strict';
const path = require('path');
const V = require(path.join(__dirname, '..', '..', 'verbs-core.js'));
let ok = 0, bad = 0;
function check(c, m) { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } }
const by = b => V.VERBS.find(v => v.b === b);
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

console.log('資料（八上後附錄 3）');
{
  const general = V.VERBS.filter(v => v.g !== 'aux' && v.b !== 'do');
  check(V.VERBS.length === 72, '72 個：be 動詞 2、助動詞 4、一般動詞 66（do 算在一般動詞）');
  check(general.length + 1 === 66, '一般動詞 66 個');
  check(new Set(V.VERBS.map(v => v.key)).size === V.VERBS.length, '每個字的 key 都不一樣');
  check(V.VERBS.every(v => V.groupOf(v.g)), '每個字都有組別');
  check(V.GROUPS.every(g => { const n = V.groupWords(g.id).length; return n >= 4 && n <= 7; }), '每組 4～7 個字：' + V.GROUPS.map(g => g.id + V.groupWords(g.id).length).join(' '));
  check(V.VERBS.every(v => v.at === 0 || (v.at >= 101 && v.at <= 306)), '冊次課次都看得懂');
  check(by('read').p === 'read' && by('read').sp === 'red', 'read 的過去式念 red');
  check(by('must').p === 'had to' && by('am / is').p === 'was' && by('are').p === 'were', '助動詞、be 動詞');
  check(V.isRight(by('learn'), 'learnt') && V.isRight(by('learn'), 'Learned '), 'learn：learned、learnt 都算對，大小寫和空白不計較');
  check(V.isRight(by('must'), 'had  to') && !V.isRight(by('must'), 'hadto'), 'had to 中間的空白要有，多打一個不算錯');
  check(V.VERBS.every(v => { const s = V.sentence(v); return s && s.full.indexOf(v.p) >= 0 && s.full.indexOf('___') < 0 && v.sz; }), '每個字都有例句和中文');
  check(V.VERBS.every(v => V.sentence(v).base === v.b.split(' / ')[0]), '例句括號裡是原形');
}

console.log('變了的地方');
{
  const m = b => V.marked(by(b), '[', ']');
  check(m('bring') === 'br[ought]' && m('meet') === 'm[e]t' && m('choose') === 'ch[o]se' && m('sing') === 's[a]ng', 'bring、meet、choose、sing');
  check(m('cost') === 'cost' && V.changed(by('read')) === null, '長得一樣：不標');
  check(m('can') === '[could]', '助動詞：整個標');
}

console.log('第 2 關：錯誤選項');
{
  const all = V.VERBS.map(v => ({ v, d: V.distractors(v) }));
  check(all.every(x => x.d.length === 2), '每個字都有兩個錯誤選項');
  check(all.every(x => x.d.every(d => !V.isRight(x.v, d)) && x.d[0] !== x.d[1]), '錯誤選項不是答案、彼此不同');
  check(V.distractors(by('go')).join() === 'goed,go' && V.distractors(by('pay'))[0] === 'payed', 'go → goed、go；pay → payed');
  check(V.distractors(by('buy')).indexOf('baught') >= 0 && V.distractors(by('catch')).indexOf('cought') >= 0, 'ought／aught 對調');
  check(V.distractors(by('hit'))[0] === 'hitted' && V.distractors(by('sing')).indexOf('sung') >= 0, 'hitted、sung');
  check(V.distractors(by('learn')).indexOf('learned') < 0, 'learn 的錯誤選項不會是 learned');
}

console.log('第 3 關：補字母');
{
  let fine = true, msg = '';
  for (let t = 0; t < 30; t++) V.VERBS.forEach(v => {
    const pos = V.blanks(v, rnd), bank = V.bank(v, pos, rnd);
    const need = pos.map(i => v.p[i]);
    if (!pos.length || pos.length > 2 || pos.some(i => !/[a-z]/.test(v.p[i]))) { fine = false; msg = v.b + ' 挖的位置 ' + pos; }
    const left = bank.slice();
    need.forEach(l => { const i = left.indexOf(l); if (i < 0) { fine = false; msg = v.b + ' 字母按鈕少了 ' + l; } else left.splice(i, 1); });
    if (bank.length < 4) { fine = false; msg = v.b + ' 字母按鈕太少'; }
  });
  check(fine, '30 輪：每個字挖 1～2 個字母，字母按鈕裡都有，至少 4 個按鈕 ' + msg);
  const c = V.changed(by('bring'));
  check(V.blanks(by('bring'), rnd).every(i => i >= c.from && i <= c.to), 'bring：挖在變了的地方（ought）');
  check(V.blanks(by('cost'), rnd).every(i => 'aeiou'.indexOf('cost'[i]) >= 0), 'cost：長得一樣，挖一個母音');
  check(V.blanks(by('must'), rnd).every(i => 'had to'[i] !== ' '), 'had to：不挖空白');
}

console.log('範圍');
{
  const r = V.ranges();
  check(r[0].v === 0 && r[0].label === '國小學過的' && r[r.length - 1].v === 306 && /全部/.test(r[r.length - 1].label), '國小 → … → 全部（到八上第 6 課）');
  check(r.some(x => x.label === '到八上第 5 課' && x.v === 305) && r.some(x => x.label === '到七上'), '到七上、到八上第 5 課');
  const k = V.VERBS.filter(v => V.inRange(v, 0)).map(v => v.b);
  check(k.indexOf('go') >= 0 && k.indexOf('buy') < 0 && k.every(b => by(b).at === 0), '國小學過的：go 有、buy 沒有');
  check(V.groupWords('io', 305).map(v => v.b).join() === 'write,rise,shine', '到八上 L5：drive、ride（八上 L6）不在');
  check(V.groupsIn(0).every(g => V.groupWords(g.id, 0).length), '範圍內沒有字的組不顯示');
  check(V.atLabel(305) === '八上 L5' && V.atLabel(0) === '國小' && V.atLabel(104) === '七上 L4', '課次標籤');
}

console.log('紀錄、錯題優先');
{
  const s = V.clean(null);
  check(V.levelOf(s, 'same') === 0 && V.unlocked(s, 'same', 1) && !V.unlocked(s, 'same', 2), '一開始只能玩第 1 關');
  check(V.unlocked(s, 'same', 6, true), '課堂模式：每一關都可以玩');
  V.passLevel(s, 'same', 1, '2026-12-29');
  V.passLevel(s, 'same', 3, '2026-12-29');
  V.passLevel(s, 'same', 2, '2026-12-30');
  check(V.levelOf(s, 'same') === 3 && s.g.same.d === '2026-12-30', '過關只會往上，日期更新');
  V.mark(s, 'buy', false, 'd'); V.mark(s, 'buy', false, 'd'); V.mark(s, 'go', false, 'd'); V.mark(s, 'go', true, 'd');
  check(s.w.buy.w === 1 && s.w.buy.m === 2 && s.w.go.w === 0 && s.w.go.m === 1, '答錯標起來、答對拿掉標記、錯過幾次留著');
  check(V.wrongWords(s).map(v => v.b).join() === 'buy' && V.wrongWords(s, 0).length === 0, '錯過的字跟著範圍');
  let first = true;
  for (let t = 0; t < 20; t++) { const o = V.order(V.groupWords('ought'), s, rnd); if (o[0].b !== 'buy') first = false; }
  check(first, '錯過的字排在最前面');
  const orders = new Set(); for (let t = 0; t < 20; t++) orders.add(V.order(V.groupWords('ought'), s, rnd).slice(1).map(v => v.b).join());
  check(orders.size > 3, '其他的字每次順序不一樣');
  const bad2 = V.clean({ g: 'x', w: 5 });
  check(typeof bad2.g === 'object' && typeof bad2.w === 'object', '壞掉的紀錄當成空的');
}

console.log('\n通過 ' + ok + '，失敗 ' + bad);
process.exit(bad ? 1 : 0);
