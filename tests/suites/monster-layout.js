// 答單字打怪（畫面）：直拿、橫拿、教室大螢幕的按鈕都看得到而且沒被蓋住；3D 畫面和鍵盤
const { chromium } = require('playwright');
const { B, OUT, SID, P, LIST, EMOJI, open, loaded, begin, st, ready, card, pick, answer, spell, next, stars, seedStars, store, blocked, run } = require('../lib/monster');
const T = [], section = (name, fn) => T.push({ name, fn });

// 每種螢幕：開始、先看單字、題目（刺客有計時條）、答對、答錯、拼字、結算，按鈕都在畫面內而且沒被蓋住
for (const group of [[[360, 640], [412, 800], [1366, 768]], [[390, 664], [640, 360], [1366, 650]], [[740, 360], [800, 420], [1920, 1080]]]) section('螢幕 ' + group.map(g => g.join('×')).join('、'), async check => {
  for (const [w, h] of group) {
    const { ctx, p, errs } = await open({ w, h }), m = [], tag = w + '×' + h, low = h < 500; const see = async (n, s) => { await p.waitForTimeout(400); (await blocked(p, s)).forEach(x => m.push(n + x)); const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (o > 0) m.push(n + '橫向多 ' + o); };
    await see('開始', ['.job', '#startBtn'].concat(low ? [] : ['[data-round]'])); await p.click('[data-round="15"]'); await p.click('[data-job=assassin]'); await p.evaluate(() => { GAME.JOBS.forEach(j => { if (j.seconds) j.seconds = 90; }); }); await p.click('#startBtn'); await see('單字', ['#goBtn', '#readyList .wrow:first-child']);
    await p.click('#goBtn'); await ready(p); await see('題目', ['.opt', '#hintBtn', '#word', '#sayBtn', '#muteBtn', '#timer']); if (w === 360 || low) await p.screenshot({ path: OUT + '/monster-' + tag + '.png' });
    await answer(p, true); await see('答對', ['#skipBtn', '#goSpell', '#threeBtn']); await next(p); await answer(p, false); await see('答錯', ['#goSpell', '#threeBtn']);
    await p.click('#goSpell'); await see('拼字', [await p.$('#spellInput') ? '#spellInput' : '.tile', '#peekBtn', '#spellMsg', '#hearBtn', '#modeBtn']); await spell(p); await see('拼完', ['#nextBtn']); await next(p);
    await p.evaluate(() => { MonsterGame._s().idx = 14; }); await answer(p, true); await next(p); await p.waitForSelector('#endView:not([hidden])'); await see('結算', ['#firstNum', '#missBtn', '#againBtn']);
    await p.click('#rangeBtn'); await p.click('[data-job=knight]'); await p.click('#startBtn'); await p.click('#goBtn'); await ready(p); await see('五顆心', ['#muteBtn', '.opt', '#hintBtn']);
      if (await p.evaluate(() => { const a = document.querySelector('.lives').getBoundingClientRect(), h = [...document.querySelectorAll('.lives svg')].pop().getBoundingClientRect(), b = document.querySelector('.topright').getBoundingClientRect(); return a.left < 0 || h.right > innerWidth || (h.right > b.left && h.top < b.bottom && h.bottom > b.top) || b.right > document.getElementById('scene').getBoundingClientRect().right + 1; })) m.push('五顆心和題數重疊');
    check(!m.length && !errs.length, tag + '：開始、看單字、題目、學習卡、拼字、結算的按鈕都看得到、沒被擋住' + (m.length ? '　問題：' + m.join(' ') : '') + errs.join()); await ctx.close(); }
});

section('3D 畫面和鍵盤', async check => {
  const b3 = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const { ctx, p, errs } = await open({ browser: b3, w: 800, h: 600 }); p.setDefaultTimeout(40000); check(await p.evaluate(() => !!MonsterGame._g3()), '3D 畫面開得起來');
  await p.evaluate(() => { GAME.JOBS.forEach(j => { if (j.seconds) j.seconds = 90; }); }); await p.click('[data-job=assassin]'); await p.click('#startBtn'); await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'goBtn'); await p.keyboard.press('Enter'); check(await p.isHidden('#readyView'), '看單字時按 Enter 直接開打');
  const key = async right => { await p.waitForFunction(() => document.getElementById('readyView').hidden && document.getElementById('cardView').hidden && !MonsterGame._s().busy && !MonsterGame._s().answered); await p.keyboard.press(String(await p.evaluate(r => MonsterGame._s().opts.findIndex(o => o.ok === r) + 1, right))); await card(p); };
  await key(true); check((await st(p)).correct === 1, '按數字鍵作答'); await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'skipBtn'); await p.keyboard.press('Enter'); check((await st(p)).idx === 1, '電腦上答對按 Enter：到下一題');
  await key(true); await p.click('#goSpell'); await p.keyboard.type((await st(p)).w); await p.waitForSelector('#spellMsg.good'); check((await st(p)).power, '打字拼對也會加倍'); await p.keyboard.press('Enter'); check((await st(p)).idx === 2, '拼完按 Enter：到下一題');
  await key(false); await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'goSpell'); await p.keyboard.press('Enter'); check(await p.isVisible('#spellInput'), '答錯按 Enter 開始拼'); await p.keyboard.press('Enter'); check((await st(p)).idx === 2, '還沒拼完按 Enter 不會跳過');
  check(!errs.length, '沒有程式錯誤 ' + errs.join(' / ')); await b3.close();
});

run(T);
