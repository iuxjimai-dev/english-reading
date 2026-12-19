// 全站學習者（learner.js）和會考單字本合併存檔（exam-core.js 的 commit）的規則：Node，不開瀏覽器
'use strict';
const path = require('path');
const LRmod = require(path.join(__dirname, '..', '..', 'learner.js'));
const E = require(path.join(__dirname, '..', '..', 'exam-core.js'));
let ok = 0, bad = 0;
function check(c, m) { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } }
const mem = LRmod.memStore;
const T = () => '2027-01-05';
const mk = (ls, ss, extra) => LRmod.create(Object.assign({ ls, ss: ss || mem(), today: T }, extra || {}));
const J = (ls, k) => { try { return JSON.parse(ls.getItem(k)); } catch (e) { return 'BAD'; } };
const keys = ls => { const o = []; for (let i = 0; i < ls.length; i++) o.push(ls.key(i)); return o.sort(); };

console.log('名單建立');
{
  const ls = mem();
  ls.setItem('enReadingPractice.v2', '{"best":{"a":90}}');
  const L = mk(ls);
  const d = J(ls, L.KEY);
  check(d && d.list.me && d.list.me.name === '我的學習' && d.last === 'me', '第一次：建立只有「我的學習」的名單');
  check(L.current() === 'me' && L.isDefault(), '目前是「我的學習」');
  check(L.key('enReadingPractice.daily.v1') === 'enReadingPractice.daily.v1', '我的學習用原本的 key');
  check(ls.getItem('enReadingPractice.v2') === '{"best":{"a":90}}', '原本的紀錄一個字都沒動');
  check(keys(ls).join() === ['enReadingPractice.learners.v1', 'enReadingPractice.v2'].join(), '升級時只新寫了名單');
  const raw = ls.getItem(L.KEY);
  mk(ls);
  check(ls.getItem(L.KEY) === raw, '再打開一次：不會重建、不會改名單');
}
{
  const ls = mem();
  const L = mk(ls, null, { classMode: true });
  check(ls.length === 0, '課堂模式：不建名單、不寫任何東西');
  check(L.add('弟弟').ok === false, '課堂模式：不能新增學習者');
}
{
  const ls = mem();
  ls.setItem('enReadingPractice.learners.v1', '{壞掉');
  const L = mk(ls);
  check(L.state() === 'broken' && L.current() === 'me', '名單壞掉：先用「我的學習」');
  check(ls.getItem('enReadingPractice.learners.v1') === '{壞掉', '名單壞掉：不覆蓋原本的內容');
  check(ls.getItem(L.BAK_KEY) === '{壞掉', '名單壞掉：原本的內容另外備份');
  ls.setItem('enReadingPractice.u.labcde1.daily.v1', '{"v":1,"lessons":{},"days":{"2027-01-04":{}}}');
  ls.setItem('enReadingPractice.u.labcde1.wordStars.v1', '{"s|b":{"a|甲":{"s":2}}}');
  const o = L.orphans();
  check(o.length === 1 && o[0].id === 'labcde1' && o[0].keys === 2, '找得到名單裡沒有、但還有紀錄的學習者');
  check(L.recover('labcde1').ok && L.ids().indexOf('labcde1') >= 0 && L.name('labcde1') === '找回的學習者', '找回：加回名單，紀錄沒動');
  check(ls.getItem('enReadingPractice.u.labcde1.wordStars.v1') === '{"s|b":{"a|甲":{"s":2}}}', '找回後紀錄還在');
  check(L.state() === 'ok' && ls.getItem(L.BAK_KEY) === '{壞掉', '找回後名單正常、備份還在');
}

console.log('新增、改名、封存、還原');
{
  const ls = mem(), L = mk(ls);
  check(L.add('').why === 'empty' && L.add('   ').why === 'empty', '沒有名字不能新增');
  check(L.add('一二三四五六七八九十一二三').why === 'long', '超過 12 個字不能新增');
  check(L.add('一二三四五六七八九十一二').ok, '剛好 12 個字可以');
  check(L.add('我的學習').why === 'dup', '和「我的學習」同名不能新增');
  const a = L.add('Amy');
  check(a.ok && /^l[a-z0-9]+$/.test(a.id) && a.id !== 'me', '新增：ID 是亂數、不是名字');
  check(L.add('amy').why === 'dup' && L.add(' AMY ').why === 'dup', '同名（不分大小寫、前後空白）不能新增');
  check(L.add('<b>x</b>').ok && L.name(L.ids()[3]) === '<b>x</b>', '名字裡的 HTML 照文字存（畫面會跳脫）');
  check(L.add('😀😀😀😀😀😀😀😀😀😀😀😀').ok, '表情符號算一個字');
  check(L.add('六號').ok && L.ids().length === 6, '可以到 6 位');
  check(L.add('七號').why === 'max', '第 7 位不能新增');
  check(ls.getItem(L.keyFor(a.id, 'enReadingPractice.daily.v1')) === null, '新增的人沒有任何紀錄（不複製別人的）');
  check(L.key('enReadingPractice.v2') === 'enReadingPractice.v2', '新增後這個分頁還是原本的人（換人要 switchTo）');
  check(L.keyFor(a.id, 'enReadingPractice.daily.v1') === 'enReadingPractice.u.' + a.id + '.daily.v1', '其他人的 key 加上 ID');
  check(L.rename(a.id, 'Amy 2').ok && L.name(a.id) === 'Amy 2', '改名');
  check(L.keyFor(a.id, 'enReadingPractice.daily.v1') === 'enReadingPractice.u.' + a.id + '.daily.v1', '改名不影響 key');
  check(L.rename(a.id, '我的學習').why === 'dup' && L.rename(a.id, 'amy 2').ok, '改名：不能和別人同名，可以改自己的大小寫');
  check(L.rename('me', '小明').ok && L.name('me') === '小明' && L.key('enReadingPractice.v2') === 'enReadingPractice.v2', '「我的學習」可以改名，key 不變');
  check(L.archive('me').why === 'default', '「我的學習」不能封存');
  check(L.archive('me').ok === false && L.ids().indexOf('me') >= 0, '「我的學習」還在');
  check(L.archive(a.id).ok && L.ids().indexOf(a.id) < 0 && L.archivedIds().indexOf(a.id) >= 0, '封存：不出現在清單');
  check(L.add('七號').ok, '封存後有名額了');
  check(L.restore(a.id).why === 'max', '名額滿了不能還原');
  L.archive(L.ids()[L.ids().length - 1]);
  check(L.restore(a.id).ok && L.isActive(a.id), '還原');
}
{
  const ls = mem(), ss = mem(), L = mk(ls, ss);
  const a = L.add('Amy');
  L.switchTo(a.id);
  const L2 = mk(ls, ss);
  check(L2.current() === a.id && L2.key('enReadingPractice.daily.v1') === 'enReadingPractice.u.' + a.id + '.daily.v1', '換人後重新載入：這個分頁是新的人');
  check(L2.archive(a.id).why === 'current', '這個分頁正在用的人不能封存');
  check(J(ls, L.KEY).last === a.id, '記住上次用的人');
}

console.log('每個分頁的學習者');
{
  const ls = mem(), ssA = mem();
  const A = mk(ls, ssA), amy = A.add('Amy').id, bob = A.add('Bob').id;
  A.switchTo(amy);
  const A2 = mk(ls, ssA);
  const ssB = mem(), B = mk(ls, ssB);
  check(B.current() === amy, '新分頁：用上次用的人');
  B.switchTo(bob);
  const A3 = mk(ls, ssA), B2 = mk(ls, ssB);
  check(A3.current() === amy && B2.current() === bob, '兩個分頁各自固定自己的人（另一個分頁換人不影響）');
  check(A3.key('enReadingPractice.wordStars.v1') !== B2.key('enReadingPractice.wordStars.v1'), '兩個分頁寫不同的 key');
  const ssC = mem();
  check(mk(ls, ssC).current() === bob, '再開新分頁：用最後換的人');
  // 封存其他分頁正在用的人
  const X = mk(ls, mem());
  const ssD = mem(); ssD.setItem(X.TAB_KEY, amy);
  ls.setItem('enReadingPractice.u.' + amy + '.daily.v1', '{"v":1,"lessons":{"x":{}}}');
  check(mk(ls, mem()).archive(amy).ok, '另一個分頁可以封存 Amy');
  const D = mk(ls, ssD);
  check(D.current() === 'me' && D.needAsk() && D.notice().kind === 'archived' && D.notice().name === 'Amy', '原本用 Amy 的分頁重新載入：先用我的學習並要求重新選人（不寫給別人）');
  check(ls.getItem('enReadingPractice.u.' + amy + '.daily.v1') === '{"v":1,"lessons":{"x":{}}}', '封存不刪紀錄');
  const ssE = mem(); ssE.setItem(X.TAB_KEY, 'lzzzzzzz');
  const E2 = mk(ls, ssE);
  check(E2.current() === 'me' && E2.needAsk() && E2.notice().kind === 'missing', '名單裡找不到這個分頁的人：要求重新選人');
}
{
  // 兩個分頁幾乎同時新增：B 的存檔蓋掉了 A 剛加的人（模擬瀏覽器分頁之間同步的延遲）
  const ls = mem(); mk(ls);
  const ssA = mem(), ssB = mem();
  const A = mk(ls, ssA), B2 = mk(ls, ssB);
  const before = ls.getItem(A.KEY);
  const ra = A.add('妹妹'); A.switchTo(ra.id);
  const afterA = ls.getItem(A.KEY);
  ls.setItem(A.KEY, before);            // B 讀到的是舊名單
  const rb = B2.add('表哥'); B2.switchTo(rb.id);
  check(!J(ls, A.KEY).list[ra.id], '（模擬）B 的存檔蓋掉了妹妹');
  const A2 = mk(ls, ssA);
  const d = J(ls, A.KEY);
  check(d.list[ra.id] && d.list[ra.id].name === '妹妹' && d.list[rb.id] && A2.current() === ra.id && !A2.needAsk(), '妹妹的分頁重新打開：補回名單、照樣是妹妹，表哥也在');
  check(ssA.getItem('enReadingPractice.learner.pending') === null, '補回之後清掉分頁的暫存');
  const raw = ls.getItem(A.KEY); mk(ls, ssA);
  check(ls.getItem(A.KEY) === raw, '再打開不會重複補');
  // 同名、已滿
  const ls2 = mem(); mk(ls2);
  const ss3 = mem(), C = mk(ls2, ss3), b0 = ls2.getItem(C.KEY);
  const rc = C.add('小美'); ls2.setItem(C.KEY, b0);
  const D = mk(ls2, mem()); D.add('小美'); ['a1', 'a2', 'a3', 'a4'].forEach(n => D.add(n));
  mk(ls2, ss3);
  const d2 = J(ls2, C.KEY);
  check(d2.list[rc.id] && d2.list[rc.id].name !== '小美' && /^小美/.test(d2.list[rc.id].name) && d2.list[rc.id].archived, '補回時同名改名字（' + d2.list[rc.id].name + '）、已經 6 位就先封存，不超過上限');
  void afterA;
}
{
  const ls = mem(), L = mk(ls);
  check(!mk(ls, mem()).needAsk(), '只有一位：不問是誰');
  L.add('Amy'); L.setAsk(true);
  check(mk(ls, mem()).needAsk(), '兩位以上＋打開「每次先問」：新分頁先問');
  const ss = mem(); mk(ls, ss);
  check(!mk(ls, ss).needAsk(), '同一個分頁重新整理：不再問');
  L.setAsk(false);
  check(!mk(ls, mem()).needAsk(), '關掉「每次先問」：不問');
}
{
  const ls = mem(), A = mk(ls), B = mk(ls);
  A.add('Amy'); B.add('Bob');   // B 的記憶體裡沒有 Amy，但 update 會先重新讀
  const d = J(ls, A.KEY);
  check(Object.keys(d.list).map(k => d.list[k].name).sort().join() === 'Amy,Bob,我的學習', '兩個分頁先後新增：名單都留著（改之前先重新讀）');
}

console.log('個人設定（上次的冊別、課次）');
{
  const ls = mem(), ss = mem(), L = mk(ls, ss), amy = L.add('Amy').id;
  L.setPref('lastLesson', 'S|七上', 'L3');
  L.switchTo(amy);
  const L2 = mk(ls, ss);
  check(L2.pref('lastLesson', 'S|七上') === undefined, '新的人沒有別人的課次');
  L2.setPref('lastLesson', 'S|七上', 'L5');
  check(J(ls, 'enReadingPractice.prefs.v1').lastLesson['S|七上'] === 'L3' && J(ls, 'enReadingPractice.u.' + amy + '.prefs.v1').lastLesson['S|七上'] === 'L5', '每個人的課次分開存');
}

console.log('會考單字本對應');
{
  const ls = mem(), L = mk(ls), amy = L.add('Amy').id;
  const es = E.emptyStore(), s1 = E.addStudent(es, '小明', '2026-12-01'), s2 = E.addStudent(es, '小明', '2026-12-02');
  es.students[s1].days = { '2026-12-01': { done: 1 } };
  E.save(es, ls);
  const list = L.examStudents();
  check(list.length === 2 && list.every(x => x.name === '小明' && !x.owner), '列出會考紀錄（同名也各自列出、不合併）');
  check(L.linkExam('me', s1).ok && L.examOf('me') === s1, '對應');
  check(L.linkExam(amy, s1).why === 'taken', '一份會考紀錄只能對應一位');
  check(L.linkExam('me', s2).why === 'has', '已經有對應的人要先取消');
  check(L.examStudents().filter(x => x.id === s1)[0].owner === 'me' && L.examStudents().filter(x => x.id === s1)[0].done === 1, '對應和打卡天數');
  check(L.deleteExam(s1) === false && J(ls, E.KEY).students[s1], '已經對應的會考紀錄不能從管理畫面刪除');
  check(L.unlinkExam('me', s1).ok && !L.examOf('me') && J(ls, E.KEY).students[s1], '取消對應：紀錄不刪');
  check(L.linkExam(amy, s1).ok, '取消後可以對應給別人');
  check(L.deleteExam(s2) && !J(ls, E.KEY).students[s2] && J(ls, E.KEY).students[s1], '刪除沒有對應的會考紀錄（只刪那一份）');
  check(L.archive(amy).ok && L.examOf(amy) === s1 && L.linkExam('me', s1).why === 'taken', '封存不會解除對應，也不會刪會考紀錄');
}

{
  const ls = mem(), L = mk(ls), amy = L.add('Amy').id;
  const es = E.emptyStore(), s1 = E.addStudent(es, '小明', '2026-12-01'), s2 = E.addStudent(es, 'Amy', '2026-12-01'), s3 = E.addStudent(es, '十三個字的名字一二三四五六七', '2026-12-01');
  E.save(es, ls);
  check(L.linkExam('me', s1).ok && L.name('me') === '小明', '「我的學習」還是預設名字時：對應後改用會考紀錄原本的名字');
  L.unlinkExam('me', s1); L.rename('me', '我的學習');
  check(L.linkExam('me', s2).ok && L.name('me') === '我的學習', '會考紀錄的名字和別人重複：不改名');
  L.unlinkExam('me', s2);
  check(L.linkExam('me', s3).ok && L.name('me') === '我的學習', '會考紀錄的名字超過 12 個字：不改名');
  L.unlinkExam('me', s3); L.rename('me', '小美');
  check(L.linkExam('me', s1).ok && L.name('me') === '小美', '自己改過名字：不改');
  check(L.linkExam(amy, s2).ok && L.name(amy) === 'Amy', '其他學習者：不改名');
}

console.log('紀錄檢查');
{
  const ls = mem(), L = mk(ls), amy = L.add('Amy').id;
  ls.setItem('enReadingPractice.u.' + amy + '.daily.v1', JSON.stringify({ v: 1, lessons: { a: {}, b: {} }, days: { '2027-01-01': {}, '2027-01-02': {} } }));
  ls.setItem('enReadingPractice.u.' + amy + '.v2', JSON.stringify({ best: { x: 1, y: 2, z: 3 } }));
  ls.setItem('enReadingPractice.wordStars.v1', JSON.stringify({ 'S|七上': { a: {}, b: {} }, 'S|八上': { c: {} } }));
  const s = L.summary(amy), m = L.summary('me');
  check(s.dailyDays === 2 && s.dailyLessons === 2 && s.read === 3 && s.wordStars === 0, '紀錄檢查：Amy 的數字');
  check(m.wordStars === 3 && m.read === 0, '紀錄檢查：我的學習的數字（原本的 key）');
  ls.setItem('enReadingPractice.u.' + amy + '.battle.v1', '{壞掉');
  check(L.summary(amy).battle === 0, '紀錄壞掉：當成 0，不出錯');
}

console.log('會考單字本合併存檔（同一位學生開兩個分頁）');
{
  const ls = mem();
  const es = E.emptyStore(), id = E.addStudent(es, '小明', '2027-01-01'), other = E.addStudent(es, '小華', '2027-01-01');
  es.students[id].w = { 'a|n.': { b: 1, st: '', due: '2027-01-02' }, 'b|n.': { b: 1, st: '', due: '2027-01-02' } };
  es.students[id].stats = { '2027-01-05': { n: 2, q: 0, c: 0 } };
  E.save(es, ls);
  const A = E.load(ls), B = E.load(ls);
  let baseA = E.snapshot(A, id), baseB = E.snapshot(B, id);
  const dayA = A.students[id].days['2027-01-05'] = { rev: [], new: ['a|n.', 'b|n.'], rd: [], nd: [] };
  B.students[id].days['2027-01-05'] = { rev: [], new: ['a|n.', 'b|n.'], rd: [], nd: [] };
  E.grade(A.students[id], 'a|n.', true, '2027-01-05'); dayA.nd.push('a|n.'); A.students[id].stats['2027-01-05'].q += 1; A.students[id].stats['2027-01-05'].c += 1;
  let r = E.commit(A, id, baseA, ls); baseA = r.base;
  E.grade(B.students[id], 'b|n.', false, '2027-01-05'); B.students[id].days['2027-01-05'].nd.push('b|n.'); B.students[id].stats['2027-01-05'].q += 1;
  r = E.commit(B, id, baseB, ls); baseB = r.base;
  const d = J(ls, E.KEY).students[id];
  check(d.w['a|n.'].b === 2 && d.w['b|n.'].st === 'r', '兩個分頁各練不同的字：兩邊的結果都留著');
  check(d.days['2027-01-05'].nd.sort().join() === 'a|n.,b|n.', '同一天的完成清單取聯集');
  check(d.stats['2027-01-05'].q === 2 && d.stats['2027-01-05'].c === 1 && d.stats['2027-01-05'].n === 2, '同一天的統計：兩邊增加的都算到（不重複）');
  check(J(ls, E.KEY).students[other] && J(ls, E.KEY).cur === id, '其他學生沒被動到、cur 是這位');
  // A 繼續練：A 拿著的 day 物件要繼續有效
  E.grade(A.students[id], 'b|n.', true, '2027-01-05'); dayA.rd.push('x');
  r = E.commit(A, id, baseA, ls); baseA = r.base;
  const d2 = J(ls, E.KEY).students[id];
  check(d2.days['2027-01-05'].rd.indexOf('x') >= 0 && dayA === A.students[id].days['2027-01-05'], '合併後這個分頁拿著的 day 物件還是有效的');
  check(d2.days['2027-01-05'].nd.indexOf('b|n.') >= 0, '合併後另一個分頁的完成清單也還在');
  check(d2.w['b|n.'].b === 2 && d2.w['b|n.'].st === '', '同一個字兩邊都答：以後存的那一邊為準（已知限制；這裡是 A 的結果）');
  // 其他學生在另一個分頁被改：這個分頁存檔不會蓋掉
  const C = E.load(ls); C.students[other].name = '小華改'; E.save(C, ls);
  E.grade(A.students[id], 'a|n.', true, '2027-01-05');
  r = E.commit(A, id, baseA, ls); baseA = r.base;
  check(J(ls, E.KEY).students[other].name === '小華改', '其他學生的改動不會被蓋掉');
  // keepCur：檔案裡的 cur 固定是「我的學習」的那一份，這個分頁照樣用自己的學生
  r = E.commit(A, id, baseA, ls, other); baseA = r.base;
  check(J(ls, E.KEY).cur === other && A.cur === id && E.current(A) === A.students[id], 'keepCur：檔案的 cur 是指定的學生（退回舊版時打開它），這個分頁還是用自己的');
  // keepCur false：「我的學習」還沒對應、別人在用時，檔案原本的 cur 不動
  const C2 = E.load(ls); C2.cur = other; E.save(C2, ls);
  E.grade(A.students[id], 'a|n.', true, '2027-01-06'); r = E.commit(A, id, baseA, ls, false); baseA = r.base;
  check(J(ls, E.KEY).cur === other && A.cur === id && J(ls, E.KEY).students[id], 'keepCur false：檔案原本的 cur 不動（退回舊版時不會打開別人的紀錄），這個學生照樣存進去');
  // 存不進去
  const bad2 = { getItem: k => ls.getItem(k), setItem: () => { throw new Error('quota'); } };
  check(E.commit(A, id, baseA, bad2).ok === false, '存不進去時回報失敗');
}

console.log('\n通過 ' + ok + '，失敗 ' + bad);
process.exit(bad ? 1 : 0);
