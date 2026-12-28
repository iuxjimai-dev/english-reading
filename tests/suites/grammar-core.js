// 文法練習的規則（grammar-core.js）：讀題目、讀積木句、選題、對答案、進度。Node，不開瀏覽器
'use strict';
const path = require('path');
const G = require(path.join(__dirname, '..', '..', 'grammar-core.js'));
let ok = 0, bad = 0;
function check(c, m) { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } }
const q = o => G.toQuestion(Object.assign({ '題號': '1', '解析': '' }, o));

console.log('讀題目');
{
  const a = q({ '題型': '二選一', '題目': 'I ___ OK.', '選項': 'am / is', '答案': 'am' });
  check(a.type === 'two' && a.options.length === 2 && G.solved(a) === 'I am OK.', '二選一');
  check(q({ '題型': '二選一', '題目': 'I ___ OK.', '選項': 'are / is', '答案': 'am' }).bad, '答案不在選項裡：跳過');
  check(q({ '題型': '二選一', '題目': 'I am OK.', '選項': 'am / is', '答案': 'am' }).bad, '沒有空格：跳過');
  check(q({ '題型': '是非', '題目': 'x', '答案': 'y' }).bad, '沒看過的題型：跳過');
  const b = q({ '題型': '四選一', '題目': 'It ___ me an hour to ___ it.', '選項': 'takes; make / take; makes', '答案': 'takes; make' });
  check(G.solved(b) === 'It takes me an hour to make it.', '兩個空格');
  const o = q({ '題型': '重組', '題目': '我覺得我很高。', '答案': 'I / think / I / am / tall.' });
  check(o.parts.join() === 'I,think,I,am,tall' && o.end === '.' && G.solved(o) === 'I think I am tall.', '重組：句尾標點另外放');
  check(G.checkOrder(o, [2, 1, 0, 3, 4]).every(Boolean), '重組：兩個 I 對調也算對');
  check(!G.checkOrder(o, [1, 0, 2, 3, 4]).every(Boolean), '重組：順序錯不算對');
  const pm = q({ '題型': '重組', '題目': '下午三點', '答案': 'at / 3 p.m.' });
  check(pm.parts[1] === '3 p.m.' && pm.end === '', '重組：p.m. 的點不拿掉');
  const c = q({ '題型': '抓兇手', '題目': "He / don't / like / it.", '答案': "don’t → doesn't" });
  check(c.wrong === 1 && G.solved(c) === "He doesn't like it.", '抓兇手：彎的撇號也認得');
  const ch = q({ '題型': '抓兇手', '題目': "He / didn't / went / to work.（他沒有去上班）", '答案': 'went → go' });
  check(ch.parts.length === 4 && ch.end === '.' && ch.hint === '他沒有去上班' && G.speech(ch) === "He didn't go to work.", '抓兇手：中文意思另外放');
  check(q({ '題型': '抓兇手', '題目': 'He / is / OK.', '答案': 'are → is' }).bad, '抓兇手：兇手不在句子裡就跳過');
  check(q({ '題型': '抓兇手', '題目': 'I / will / to / go.', '答案': 'to → 刪掉' }).fix === '', '抓兇手：可以寫「刪掉」');
  const t = { type: 'two', text: 'A: ___ you OK?  B: Yes.（你）', answer: 'Are' };
  check(G.speech(t) === 'Are you OK? Yes.', '念的時候不念 A:、B: 和中文');
  check(G.lines(t.text).list.length === 2 && G.lines(t.text).hint === '你', '對話分兩行');
}
console.log('讀積木句');
{
  const s = G.parseBlocks('I｜橘｜我 / 【am】｜綠｜是 / // because｜灰｜因為 / he｜橘｜他 / left｜綠｜離開.');
  check(s.blocks.length === 5 && s.blocks[2].br && !s.blocks[1].br && s.end === '.', '分塊、換行、句尾標點');
  check(G.blockText(s) === 'I am because he left.', '念的句子沒有【】');
  check(G.parseBlocks('I｜紅｜我') === null && G.parseBlocks('') === null, '顏色寫錯：不顯示');
}
console.log('整個分頁');
{
  const H = ['冊別', '課次', '文法點', '題號', '題型', '題目', '選項', '答案', '解析'];
  const d = G.parse([[''], H, ['七上', 'L1', 'be', '1', '二選一', 'I ___.', 'am / is', 'am', ''], ['七上', 'L1', 'be', '1', '二選一', 'I ___.', 'am / is', 'am', ''],
    ['七上', '', 'be', '2', '二選一', 'I ___.', 'am / is', 'am', ''], ['', '', '', '', '', '', '', '', '']],
  [['冊別', '課次', '文法點', '卡片', '變化', '積木句', '中文', '重點'], ['七上', 'L1', 'be', 'A', '甲', 'I｜橘｜我', '', ''], ['七上', 'L1', 'be', 'A', '乙', 'You｜橘｜你', '', ''], ['七上', 'L9', '沒有題目', 'A', '甲', 'I｜橘｜我', '', '']]);
  check(d.points.length === 1 && d.points[0].qs.length === 1 && d.bad.length === 2, '標題列在第 2 列也可以；題號重複、沒填課次的跳過');
  check(d.points[0].cards.length === 1 && d.points[0].cards[0].vars.length === 2, '同名的卡片合成一張、兩種說法');
  check(G.parse([], []).points.length === 0 && G.parse(null, null).points.length === 0, '空的分頁不會壞掉');
}
console.log('選題');
{
  const qs = [], put = (t, n) => { for (let i = 0; i < n; i++) qs.push({ id: t + i, type: t }); };
  put('two', 8); put('order', 5); put('culprit', 3); put('four', 4);
  const p = { qs };
  let good = true;
  for (let k = 0; k < 200; k++) { const r = G.pick(p, null); if (r.map(x => x.type).join() !== 'two,two,two,two,order,order,culprit,four' || new Set(r.map(x => x.id)).size !== 8) good = false; }
  check(good, '每局 8 題：組成固定、不重複、由簡單到難');
  const rec = { q: { two0: [0, 5], two1: [1, 1], two2: [1, 9], two3: [1, 2], two4: [1, 3], two5: [1, 4], two6: [1, 5] } };
  const r = G.pick(p, rec).filter(x => x.type === 'two').map(x => x.id);
  check(r.slice().sort().join() === 'two0,two1,two3,two7', '挑題：先挑答錯的，再來沒做過的，最後是最久沒做的');
  const orders = new Set();
  for (let k = 0; k < 50; k++) orders.add(G.pick(p, rec).filter(x => x.type === 'two').map(x => x.id).join());
  check(orders.size > 3, '同一種題型裡的出題順序每次打亂（50 局有 ' + orders.size + ' 種順序）');
  const place = G.placer(), pos = [0, 0], posB = [0, 0, 0, 0];
  let streak = 0, run1 = 0, prev = -1, again = true;
  for (let k = 0; k < 400; k++) {
    const o = place(['is', 'are'], 'are', 'q' + k), a = o.indexOf('are'); pos[a]++;
    run1 = a === prev ? run1 + 1 : 1; streak = Math.max(streak, run1); prev = a;
    posB[place(['Am', 'Is', 'Are', 'Do'], 'Is', 'f' + k).indexOf('Is')]++;
  }
  for (let k = 0; k < 20; k++) { const a = place(['a', 'b', 'c', 'd'], 'c', 'same').indexOf('c'), b = place(['a', 'b', 'c', 'd'], 'c', 'same').indexOf('c'); if (a === b) again = false; }
  check(Math.abs(pos[0] - pos[1]) <= 2 && streak <= 6, '二選一：答案左右平均（' + pos.join('／') + '），不會一直在同一邊（最多連續 ' + streak + ' 題）');
  check(posB.every(n => n >= 95 && n <= 105), '四選一：答案平均分到四個位置（' + posB.join('／') + '）');
  check(again, '同一題再出現（答錯再練）：答案換位置');
  check(place(['x', 'y'], 'z', 'k').length === 2, '選項裡沒有答案也不會壞掉');
  check(G.pick({ qs: qs.slice(0, 3) }, null).length === 3, '題目不夠：有幾題出幾題');
  check(G.pick({ qs: qs.slice(0, 8).concat(qs.slice(8, 9)) }, null).length === 8, '某種題型不夠：用別的補滿');
  let store = null, seen = new Set(), rounds = 0;
  while (seen.size < 20 && rounds < 10) { rounds++; G.pick(p, G.recOf(G.clean(store || {}), 's', 'k')).forEach(x => { seen.add(x.id); store = G.mark(store || {}, 's', 'k', x.id, true, rounds * 100); }); }
  check(rounds <= 4, '全對的學生：' + rounds + ' 局做完 20 題');
  let mixOk = true; for (let i = 0; i < 300; i++) if (G.mix(['a', 'b']).join() === '0,1') mixOk = false;
  check(mixOk, '重組打亂後不會剛好是答案');
}
console.log('紀錄、進度');
{
  const p = { qs: Array.from({ length: 20 }, (_, i) => ({ id: String(i + 1) })) }, s = G.clean('壞掉');
  for (let i = 1; i <= 15; i++) G.mark(s, 'S', 'k', String(i), true, i);
  check(!G.progress(p, G.recOf(s, 'S', 'k')).done, '15 / 20：還沒過關');
  G.mark(s, 'S', 'k', '16', true, 16);
  check(G.progress(p, G.recOf(s, 'S', 'k')).done, '16 / 20：學會了');
  G.mark(s, 'S', 'k', '1', false, 17);
  check(G.progress(p, G.recOf(s, 'S', 'k')).got === 15, '之後又答錯：那一題要再練');
  check(G.recOf({ sheets: { S: { k: 5 } } }, 'S', 'k').n === 0 && G.clean({ sheets: [] }).v === 1, '紀錄格式壞掉不會出錯');
}
console.log('\n通過 ' + ok + '，失敗 ' + bad);
process.exit(bad ? 1 : 0);
