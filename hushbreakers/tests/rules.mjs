// 核心規則：把整場對戰在電腦裡跑很多次，用「真人的輸入方式」驗證英文是不是引擎。
// 用法：node tests/rules.mjs easy|normal|hard|detail
import { play, student, guesser, right } from './drivers.mjs';
import { check, done } from './lib.mjs';
const part = process.argv[2] || 'detail', N = Number(process.env.N || 14);
const many = (n, o) => { let w = 0, ok = 0, el = 0, sc = 0; for (let i = 0; i < n; i++) { const { mine } = play({ seed: i * 7 + 3, ...o }); w += mine.won ? 1 : 0; ok += mine.st.ok; el += mine.st.elims; sc += mine.score; } return { win: w / n, ok: ok / n, elims: el / n, score: sc / n }; };
if (part !== 'detail') {
  const settings = { difficulty: part }, f = x => `勝率 ${(x.win * 100).toFixed(0)}%，平均答對 ${x.ok.toFixed(0)}、擊散 ${x.elims.toFixed(1)}`;
  const none = many(N, { settings, answer: null }), god = many(N, { settings, answer: null, ghost: true }), guess = many(N, { settings, answer: guesser }), good = many(N, { settings, answer: student(2.3, .94), aimErr: .04 }), beat = many(N, { settings, answer: student(part === 'hard' ? 2.4 : 3.2, .9), aimErr: .06, cycle: true });
  console.log(`  ${part}　不答題：${f(none)}`); console.log(`  ${part}　不答題＋永遠打不死：${f(god)}`); console.log(`  ${part}　亂猜連點：${f(guess)}`); console.log(`  ${part}　認真答題：${f(good)}`); console.log(`  ${part}　照畫面節奏（沒子彈才答題）：${f(beat)}`);
  check(part + ' 操作完美但不答題，一場都贏不了', none.win === 0 && none.elims === 0, none); check(part + ' 就算永遠打不死，不答題也贏不了', god.win === 0, god); check(part + ' 亂猜連點贏不了', guess.win === 0, guess); check(part + ' 認真答題能贏', good.win >= (part === 'hard' ? .3 : .7), good);
  check(part + ' 照「裝填、出擊」的節奏玩也能贏', beat.win >= (part === 'hard' ? .3 : .7), beat); check(part + ' 照節奏玩，答題量不會變少', beat.ok >= good.ok * .6, [beat.ok, good.ok]);
  for (const win of ['time', 'elims', 'words']) { const x = many(4, { settings: { difficulty: part, win }, answer: null, ghost: true }); check(`${part} 獲勝條件「${win}」也不能不答題就贏`, x.win === 0, x); }
  const t = many(6, { settings: { difficulty: part, mode: 'team' }, answer: null }); check(part + ' 團隊模式不能靠隊友答題獲勝', t.win === 0, t);
} else {
  // 久不答題的懲罰順序
  const seen = {}; const r = play({ settings: { difficulty: 'easy', minutes: 4 }, answer: null, ghost: true, inspect: (M, me) => { if (me.voice < 50 && !seen.fade) seen.fade = { t: M.time, sh: me.sh }; if (me.voice < 25 && !seen.fail) seen.fail = M.time; if (me.voice <= 0 && !seen.zero) seen.zero = M.time; } });
  check('不答題：聲量先降、再失聲、再被吞噬、最後出局', seen.fade.t < seen.fail && seen.fail < seen.zero && r.log.hushAt[0] > seen.zero && r.log.outAt > r.log.hushAt[0], { seen, log: r.log }); check('一分鐘內就會第一次失聲', r.log.silentAt < 60, r.log.silentAt); check('連續兩次被吞噬就出局', r.log.hushAt.length === 2 || r.log.outAt !== null, r.log); check('出局後判負，不能拖到時間結束', r.r.time < 240 && !r.mine.won, r.r.time); check('沒答對過，一發字彈都沒有', r.mine.st.shots === 0, r.mine.st.shots);
  // 答對變強
  const a = play({ settings: { difficulty: 'easy' }, answer: (R, q) => [1.5, right(q)], until: (M, me) => me.st.ok >= 11 }); check('連續答對升到最高階、聲量充足、有字彈', a.me.streak >= 10 && a.me.voice > 60 && a.me.belt.length > 0, { s: a.me.streak, v: a.me.voice, b: a.me.belt.length });
  // 答錯：鎖定、正解、同字重考、救回連對
  let ev = []; const M0 = play({ settings: { difficulty: 'easy', bots: 1 }, aim: false, answer: null, until: M => M.phase === 'play' && M.time > .3 }), M = M0.M, me = M0.me, run = s => { for (let i = 0; i < s * 30; i++) M.step(); const e = M.flush().filter(e => e.to === 'me'); ev.push(...e); return e; }; me.ghost = true;
  for (let i = 0; i < 4; i++) { run(.6); while (!me.q || me.lock > 0) run(.1); M.answer('me', me.q.id, right(me.q)); } run(.1); const st = me.streak; run(.6); const q = me.q, wrong = (q.a + 1) % q.o.length, v0 = me.voice; M.answer('me', q.id, wrong); const e = run(.05).find(x => x.t === 'ans'); check('答錯：告訴你正解、扣一點聲量、短暫鎖定', e.ok === 0 && e.a === q.a && e.en && me.voice < v0 && me.lock > 1, e); const qid = me.q && me.q.id; M.answer('me', (qid ?? 0), 0); M.answer('me', q.id, q.a); check('鎖定時再點沒有用', me.st.ok === 4 && me.st.no === 1, me.st); run(2.2); while (!me.q || me.lock > 0) run(.1); check('同一個字馬上再考一次', me.q.item === q.item, [me.q.item, q.item]); run(.6); M.answer('me', me.q.id, right(me.q)); run(.05); check('救回來：連對接回、又有字彈', me.streak >= st && me.belt.length > 0, { before: st, after: me.streak });
  // 太快的作答、重複送出
  while (!me.q || me.lock > 0) run(.03); const ok0 = me.st.ok, n0 = me.st.no; const q3 = me.q; check('測得到剛出現的題目', q3.age < .4, q3.age); { M.answer('me', q3.id, right(q3)); check('題目剛出現就點不算（擋連點）', me.st.ok === ok0 && me.st.no === n0); } run(.6); for (let i = 0; i < 5; i++) M.answer('me', q3.id, right(q3)); check('同一題重複送出只算一次', me.st.ok === ok0 + 1, me.st.ok - ok0);
  // 字風暴：沒答題的人踩到正確光柱也沒有獎勵；答對一題後再踩就有
  { const X = play({ settings: { difficulty: 'easy', bots: 1 }, aim: false, answer: null, ghost: true, until: M => M.storm }), S = X.M, x = X.me, b = S.A.beacons[S.storm.a]; x.dead = 0; x.voice = 60; const put = () => { Object.assign(x.b, { x: b.x, y: 0, z: b.z, vx: 0, vz: 0 }); x.silent = 0; S.step(); }; put(); put(); check('沒答題的人踩到正確光柱沒有獎勵', x.ult === 0 && x.st.ok === 0 && x.belt.length === 0, { u: x.ult, ok: x.st.ok }); for (let i = 0; i < 20; i++) put(); while (!x.q || x.lock > 0) put(); S.answer('me', x.q.id, right(x.q)); put(); check('答對一題後，同一道光柱就有反應', x.ult >= 100 && x.st.storms === 1, { u: x.ult, st: x.st.storms }); }
  // 題目收起來：不計時也不能作答，但聲量照樣流失，躲不掉
  { const X = play({ settings: { difficulty: 'easy', bots: 1 }, aim: false, answer: null, ghost: true, inspect: (M, p) => p.q && M.view('me', p.q.id, false) }); check('一直把題目收起來，一樣會失聲、出局', X.log.silentAt < 60 && X.log.outAt !== null && !X.mine.won, X.log); }
  while (!me.q || me.lock > 0) run(.03); { const q = me.q, n = me.st.ok; M.view('me', q.id, false); run(9); M.answer('me', q.id, right(q)); check('題目收起來時不能作答、不倒數', me.st.ok === n && q.age === 0 && !(q.rm && q.rm.length), q.age); M.view('me', q.id, true); run(.2); M.answer('me', q.id, right(q)); check('一打開就連點也不算', me.st.ok === n); run(.5); M.view('me', q.id, false); M.view('me', q.id, true); check('看過的題目不能靠收起來重新計時', q.age > .5, q.age); M.answer('me', q.id, right(q)); check('打開之後就能作答', me.st.ok === n + 1); }
  // 想太久會拿掉錯的選項
  ev = []; run(1); while (!me.q || me.lock > 0) run(.1); ev = []; run(12); const h = ev.find(x => x.t === 'hint'); check('想太久會自動拿掉一個錯的選項', h && h.rm.length === 1 && h.rm[0] !== me.q.a, h);
}
done();
