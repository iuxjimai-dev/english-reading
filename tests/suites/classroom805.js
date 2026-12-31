// 805 虛擬教室：第一次來的完整流程、看不懂時的幫忙、搗蛋、圖鑑、紀錄、舊遊戲
const { run, check, phase, txt, OUT, ready, EMOJI } = require('../lib/classroom');

/* ---- 1. 第一次來：從開始畫面到蓋章，全部用點的 ---- */
async function firstVisit(open) {
  const p = await open(390, 780);
  check(/Classroom 805/.test(await txt(p, '#start')) && await p.locator('.s-kids img').count() === 2, '開始畫面有標題和兩個角色圖');
  check(await p.evaluate(() => [...document.querySelectorAll('.s-kids img')].every(i => i.src.length > 3000)), '角色圖有畫出來');
  await p.click('.s-kids button:nth-child(2)'); check(await p.evaluate(() => choice === 1 && pupils[1].root), '可以選女生');
  await p.click('.s-go'); check(await phase(p) === 'talk' && await p.evaluate(() => !!A7.pos('homeroom')), '進教室，導師就在前面說話');
  await p.click('.t-zh'); check(/歡迎來到 805/.test(await txt(p, '.t-zh')), '點「看中文」出現中文');
  await p.click('#talk .main');
  check(/Turn on the lights\./.test(await txt(p, '#board')), '第一個任務是 Turn on the lights.');
  check(!/打開電燈/.test(await txt(p, '#board')), '任務句子一開始沒有中文');
  check((await p.evaluate(() => __said)).includes('Turn on the lights.'), '任務會自動念一次');
  await p.click('#board .ck:nth-of-type(2)'); check(await txt(p, '#gloss') === '電燈', '點片語「the lights」跳出「電燈」');
  check(await p.evaluate(() => A8.debug.cur.helped), '看過中文會記成「有幫忙」');
  check(await p.evaluate(() => !A72.canBoost()) && !await p.locator('#a72Move').isVisible(), '做任務時不能跑跳，跑跳按鈕也不出現');
  await p.locator('#acts button', { hasText: 'Turn on the lights' }).click(); await p.waitForTimeout(120);
  check(await phase(p) === 'done' && /You turned on the lights!/.test(await txt(p, '#board')), '做對了：You turned on the lights!');
  check(await p.evaluate(() => A8.debug.S.w.light === 2 && A8.debug.S.a.on === 2), '看過中文才完成：圖鑑是「認得」，不是「會用」');
  await p.evaluate(() => A8.debug.skip(3)); check(/Find the blackboard/.test(await txt(p, '#board')), '第二個任務 Find the blackboard');
  // 先點錯，再點對
  await p.evaluate(() => { const w = items.find(a => a.id === 'desk'); A8.tap(w); });
  check(/這是 desk/.test(await txt(p, '#board')), '點錯會說點到的是什麼');
  await p.evaluate(() => A8.tap(items.find(a => a.id === 'blackboard')));
  check(await phase(p) === 'done', '點到黑板就完成'); await p.evaluate(() => A8.debug.skip(3));
  check(/Jump three times/.test(await txt(p, '#board')) && await p.evaluate(() => A72.canBoost()), '第三個任務要跳，這時候跳的按鈕會出現');
  await p.waitForSelector('#a72Jump', { state: 'visible' });
  for (let i = 0; i < 6 && await phase(p) === 'mission'; i++) { await p.locator('#a72Jump').dispatchEvent('pointerdown'); await p.waitForFunction(() => A72.y === 0); await p.waitForTimeout(120); }
  check(await phase(p) === 'done', '跳三下完成'); await p.evaluate(() => A8.debug.skip(3));
  check(await phase(p) === 'talk' && /what did you do/.test(await txt(p, '#talk')), '老師問 What did you do?');
  const q1 = await p.evaluate(() => A8.debug.round.last.past);
  await p.evaluate(q => [...document.querySelectorAll('.t-opts button')].find(b => !b.textContent.includes(q)).click(), q1); await p.waitForTimeout(1100);
  check(/Think again/.test(await txt(p, '#talk')) && await p.evaluate(q => A8.debug.round.last.past !== q, q1), '答錯不扣分，換一題再問');
  await p.evaluate(() => { const q = A8.debug.round.last.past; [...document.querySelectorAll('.t-opts button')].find(b => b.textContent === 'I ' + q + '.').click(); }); await p.waitForTimeout(1700);
  check(await p.locator('.seal').count() === 1 && await p.evaluate(() => A8.debug.S.st.homeroom === 1), '答對了，導師蓋一個章');
  check((await txt(p, '.t-note')).split('I ').length === 4, '聯絡簿列出三件做過的事');
  // 捉迷藏
  await p.click('#talk .main'); check(await phase(p) === 'hide' && await p.evaluate(() => A72.canBoost()), '捉迷藏開始，可以跑');
  for (let i = 0; i < 3; i++) {
    const place = await p.evaluate(() => A8.debug.hunt.spot.obj[1]);
    check(await p.evaluate(() => !A7.pos(A8.debug.hunt.who) && A8.debug.hunt.spot.lv <= A8.debug.hunt.n + 1), '第 ' + (i + 1) + ' 回合：老師真的躲起來，看不到人');
    await p.evaluate(() => { stand4(A8.debug.hunt.pl.at, 1.2); A8.debug.skip(.2); }); await p.waitForTimeout(60);
    check(await phase(p) === 'catch' && /Where am I/.test(await txt(p, '#talk')), '走到躲的地方旁邊，要選出老師在哪裡');
    await p.evaluate(() => { const s = A8.debug.hunt.spot; [...document.querySelectorAll('.t-opts button')].find(b => b.textContent.includes("You're " + s.prep[0] + ' ' + s.obj[0])).click(); }); await p.waitForTimeout(1500);
    check(await phase(p) === (i < 2 ? 'pause' : 'talk') && await p.evaluate(() => !!A7.pos(A8.debug.hunt ? A8.debug.hunt.who : A8.debug.round.who)), '選對句子，找到躲在「' + place + '」的老師');
    if (i < 2) await p.evaluate(() => A8.debug.skip(4));
  }
  check(/You got 9 points/.test(await txt(p, '#talk')) && await p.evaluate(() => A8.debug.S.hs === 9), '三次都靠第一個線索找到：9 分，記成最高分');
  await p.evaluate(() => { x = 0; z = 2; A8.debug.round.k = 'windows'; }); await p.click('#talk .main'); const s = await p.evaluate(() => [A8.debug.phase, A8.debug.round.who, A8.debug.round.k]);
  check(s[0] === 'seek' && s[1] !== 'homeroom' && s[2] === 'front', '下一位是別的老師，第一次固定在前門外面');
  check(/is outside the front door/.test(await txt(p, '#board')), '用英文說老師在哪裡');
  check(await p.evaluate(() => A8.debug.guide === null), '一開始不給箭頭');
  await p.click('#board .round[aria-label="需要幫忙"]'); check(await p.evaluate(() => !!A8.debug.guide) && !/在前門外面/.test(await txt(p, '#board')), '按一次「?」出現箭頭');
  await p.waitForTimeout(900); await p.shot('805-guide'); 
  await p.click('#board .round[aria-label="需要幫忙"]'); check(/在前門外面/.test(await txt(p, '#board')), '再按一次出現整句中文');
  await p.evaluate(() => { stand4(PLACES.front.p); A8.debug.skip(.4); }); check(await phase(p) === 'talk', '走到老師旁邊，老師就開口');
  await p.click('#talk button:has-text("Maybe later")'); check(await phase(p) === 'idle' && /Find a teacher/.test(await txt(p, '#board')), '可以說等一下，自己逛');
  await p.evaluate(() => A8.debug.skip(80)); check(await phase(p) === 'seek' && await p.locator('.chip.call').count() === 1, '逛太久，會有老師出聲邀請');
  // 重新整理還在
  const before = await p.evaluate(() => JSON.stringify(A8.debug.S)); await p.reload(); await ready(p);
  check(await p.evaluate(b => { const a = JSON.parse(b), s = A8.debug.S; return s.st.homeroom === a.st.homeroom && s.w.blackboard === a.w.blackboard && s.intro && s.kid === 1; }, before), '重新整理後圖鑑、老師章、角色都還在');
  await p.click('.s-go'); check(/Welcome back/.test(await txt(p, '#talk')) && await p.locator('#talk button:has-text("look around")').count() === 1, '第二次來：可以接任務，也可以先逛');
  await p.ctx.close();
}

/* ---- 3. 每個要找的字都點得到；提示、搗蛋、程度、圖鑑 ---- */
async function rules(open) {
  const p = await open(390, 780);
  const miss = await p.evaluate(() => { const out = [], rc = new T.Raycaster(); for (const area in FIND_POOL) for (const id of FIND_POOL[area].flat()) { let hit1 = false; for (const o of items.filter(o => o.id === id && !(o.layer === 'hall' && o.at.z < -9))) { for (let r = .8; r < 6 && !hit1; r += .7) for (let k = 0; k < 10 && !hit1; k++) { const u = o.at.x + r * Math.cos(k * .628), v = o.at.z + r * Math.sin(k * .628); if (!free(u, v) || !A72.legal(u, v)) continue; const f = new T.Vector3(u, 1.6, v), d = o.at.clone().sub(f); rc.set(f, d.normalize()); for (const h of rc.intersectObjects(pieces, false)) { if (!h.object.visible) continue; const m = h.object.userData, q = m.list ? m.list[h.instanceId].obj : m.obj; if (!q) continue; hit1 = q.id === id; break; } } if (hit1) break; } if (!hit1) out.push(id); } for (const id in CLUES) if (!words[id]) out.push('clue ' + id); for (const a of BOOK_AREAS) for (const id of a.ids) if (!words[id] || !items.some(o => o.id === id)) out.push('book ' + id); return out; });
  check(!miss.length, '每個要找的字都有走得到、點得到的東西 ' + miss.join());
  await p.click('.s-go'); await p.click('#talk .main');
  await p.evaluate(() => { const D = A8.debug; x = 0; z = 2; D.give([D.step.go('front')]); });
  await p.evaluate(() => A8.debug.skip(30)); check(await p.evaluate(() => A8.debug.cur.help === 1 && !!A8.debug.guide && !A8.debug.cur.zh), '卡住一陣子，自動出現箭頭');
  await p.evaluate(() => A8.debug.skip(25)); check(/走到前門外面/.test(await txt(p, '#board')), '還是卡住，出現整句中文');
  await p.evaluate(() => { const D = A8.debug; D.give([D.step.dev('fanSwitch', !spinning)]); for (let i = 0; i < 2; i++) { A8.action('lightSwitch', 'lightSwitch', true); D.cur.lastNo = 0; } });
  check(await p.evaluate(() => A8.debug.cur.help === 1), '按錯兩次就給箭頭，不處罰');
  // 一直按同一個開關
  const spam = await p.evaluate(() => { locks.clear(); const D = A8.debug; D.give([D.step.find('door')]); stand4(items.find(a => a.id === 'fanSwitch').at); let n = 0; const s0 = spinning; for (let i = 0; i < 9; i++) operate('fanSwitch', items.find(a => a.id === 'fanSwitch')); return [locks.get('fanSwitch').until > performance.now(), document.querySelector('#slot').innerText, D.phase, over, A8.frozen]; });
  check(spam[0] && /休息/.test(spam[1]) && spam[2] === 'mission' && !spam[4], '亂按開關：設備休息 10 秒，人還是能動、任務還在');
  check(await p.evaluate(() => { const S = A8.debug.S; S.lv = 1; S.pt = 0; const D = A8.debug; for (let i = 0; i < 5; i++) { D.give([D.step.jump(2)]); D.finish(D.active()); } return S.lv >= 2; }), '一直不用幫忙，程度會自己往上');
  check(await p.evaluate(() => { const S = A8.debug.S; S.lv = 3; S.pt = 0; const D = A8.debug; for (let i = 0; i < 3; i++) { D.give([D.step.jump(2)]); D.cur.helped = true; D.finish(D.active()); } return S.lv === 2; }), '一直需要幫忙，程度會自己往下');
  // 只聽的題目
  await p.evaluate(() => { const D = A8.debug; D.give([D.step.find('door')], { listen: true }); });
  check(/Listen!/.test(await txt(p, '#board')) && !/Find a door/.test(await txt(p, '#board')), '程度高時會先用聽的'); await p.click('#board .ck'); check(/Find/.test(await txt(p, '#board')) && await p.evaluate(() => !A8.debug.cur.helped), '聽不清楚可以點開看字，不算幫忙');
  // 圖鑑
  await p.evaluate(() => { const D = A8.debug; D.endTalk(); D.rest(); D.S.w = {}; D.S.a = {}; const a = items.find(a => a.id === 'mop'); A8.tap(a); });
  check(await p.evaluate(() => A8.debug.S.w.mop === 1) && /mop/.test(await txt(p, '#slot')) && /NEW/.test(await txt(p, '#slot')), '自己逛時點東西：出現單字卡，收進圖鑑「看過」');
  await p.click('#corner button:nth-child(1)'); await p.click('#book .tabs button:nth-child(2)');
  check(await p.locator('#book .cell.s1').count() === 1 && await p.locator('#book .cell.s0').count() === 16, '圖鑑走廊頁：1 個看過，其他是 ???');
  await p.click('#book .cell.s1'); check(/Use the mop/.test(await txt(p, '#book .detail')), '點圖鑑的字看例句'); await p.shot('805-book');
  await p.click('#book .pill'); check(await p.evaluate(() => !!A8.debug.guide) && !await p.locator('#book').isVisible(), '「帶我去看」出現箭頭');
  await p.click('#corner button:nth-child(1)'); await p.click('#book .tabs button:last-child'); check(await p.locator('.st-row').count() === 5, '老師章頁有五位老師'); await p.click('#book .x');
  // 搖桿、滑動畫面
  await p.evaluate(() => { A8.debug.rest(); x = 0.67; z = 0.6; yaw = 0; pitch = 0; });
  const J = await p.locator('#joy').boundingBox(), at = () => p.evaluate(() => [x, z, yaw]); const p0 = await at();
  await p.mouse.move(J.x + J.width / 2, J.y + J.height / 2); await p.mouse.down(); await p.mouse.move(J.x + J.width / 2, J.y + 6); await p.waitForTimeout(700); await p.mouse.up(); await p.waitForTimeout(250); const p1 = await at(); await p.waitForTimeout(250); const p2 = await at();
  check(p1[1] < p0[1] - .3 && Math.abs(p1[0] - p0[0]) < .3, '搖桿往上推會往前走'); check(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) < .02, '放開搖桿就停下來');
  await p.mouse.move(250, 350); await p.mouse.down(); await p.mouse.move(130, 350, { steps: 5 }); await p.mouse.up(); check((await at())[2] < p2[2] - .3, '在畫面上滑動可以看四周');
  // 換地方、俯瞰、舊遊戲
  await p.evaluate(() => { const D = A8.debug; D.give([D.step.find('door')]); });
  await p.click('#corner button:nth-child(2)'); check(await p.locator('dialog').isVisible(), '選單打得開'); await p.shot('805-menu');
  await p.click('#topview'); await p.waitForFunction(() => document.body.classList.contains('away'), null, { timeout: 3000 }).catch(() => {}); check(await p.locator('#backRoom').isVisible() && !await p.locator('#board').isVisible(), '俯瞰時任務先收起來，有「回到教室」'); await p.click('#backRoom'); await p.waitForTimeout(120); check(await p.locator('#board').isVisible(), '回到教室，任務還在');
  for (const [name, sel] of [['方位題', 'Where is it?'], ['小遊戲', 'Mini games']]) { await p.click('#corner button:nth-child(2)'); await p.locator('#learn button', { hasText: sel }).click(); await p.waitForTimeout(150); const on = await p.locator('#posQuiz').isVisible(); const away = !await p.locator('#board').isVisible(); await p.locator('#posQuiz .pq-top button').last().click(); await p.waitForTimeout(150); check(on && away && !await p.locator('#posQuiz').isVisible() && await p.locator('#board').isVisible() && await p.evaluate(() => mode === 0), name + '打得開、關得掉，任務接著做'); }
  await p.click('#corner button:nth-child(2)'); await p.locator('#learn button', { hasText: 'Word labels' }).click(); await p.waitForTimeout(500); check(await p.locator('#labels button').count() > 0, '單字標籤打得開'); await p.click('#corner button:nth-child(2)'); await p.locator('#learn button', { hasText: 'Word labels' }).click(); await p.waitForTimeout(200); check(await p.locator('#labels button').count() === 0, '再點一次就關掉');
  await p.evaluate(() => { document.querySelector('#place').value = '飲水機旁'; document.querySelector('#place').onchange(); }); check(await p.evaluate(() => !third && z > 16), '「直接到」可以換地方'); await p.evaluate(() => { dz = -1; move(.05); dz = 0; }); check(await p.evaluate(() => third), '換地方以後一走路就回到第三人稱');
  const t = await p.evaluate(() => document.body.innerText + document.querySelector('dialog').innerHTML); check(!EMOJI.test(t) && !/A7\.\d/.test(t), '沒有表情符號和舊版本代號');
  await p.ctx.close();
}

/* ---- 4. 紀錄：分學習者、課堂模式、壞掉的資料、不動到學習網站 ---- */
async function store(open) {
  const L = JSON.stringify({ v: 1, last: 'me', list: [] }), other = { 'enReadingPractice.streak.v1': 'keep', 'enReadingPractice.learners.v1': L };
  const p = await open(390, 700, { store: other, tab: 'labc12345' });
  check(await p.evaluate(() => A8.debug.KEY) === 'class805.book.v1.labc12345', '學習者各自有自己的圖鑑');
  await p.click('.s-go'); check(await p.evaluate(() => localStorage['enReadingPractice.streak.v1'] === 'keep' && Object.keys(localStorage).filter(k => k.startsWith('enReadingPractice.')).length === 2), '沒有動到學習網站的紀錄'); await p.ctx.close();
  const q = await open(390, 700, { store: { 'class805.book.v1': '{"w":{"desk":"x","door":2},"lv":99,"st":5,"kid":7' + '}' } });
  check(await p.isClosed() && await q.evaluate(() => { const S = A8.debug.S; return A8.debug.KEY === 'class805.book.v1' && S.lv === 5 && S.w.door === 2 && !S.w.desk && S.kid === 0; }), '紀錄內容怪怪的也打得開'); await q.ctx.close();
  const c = await open(390, 700, { q: '&class=1' }); await c.click('.s-go'); check(await c.evaluate(() => !localStorage['class805.book.v1'] && !!sessionStorage['class805.book.v1']), '課堂模式：關掉分頁就清掉'); await c.ctx.close();
}

async function keyboard(open) {
  const p = await open(1280, 720, { pc: true, store: { 'class805.book.v1': '{"intro":true}' } }); await p.click('.s-go'); await p.keyboard.press('KeyW');
  check(await phase(p) === 'talk', '老師說話時按鍵盤不會亂跑'); await p.locator('#talk button', { hasText: 'look around' }).click(); check(!await p.locator('#joy').isVisible(), '電腦上不顯示搖桿');
  const a = await p.evaluate(() => { x = 0.67; z = 0.6; yaw = 0; return z; }); await p.keyboard.down('KeyW'); await p.waitForTimeout(500); await p.keyboard.up('KeyW'); check(await p.evaluate(a => z < a - .2, a), 'W 鍵往前走');
  await p.evaluate(() => { rested(); stand4(items.find(a => a.id === 'fanSwitch').at); }); await p.waitForTimeout(300); const f = await p.evaluate(() => [spinning, acts()[0]]); await p.keyboard.press('KeyE'); check(await p.evaluate(f => f[1].includes('fans') ? spinning !== f[0] : true, f), 'E 鍵做動作');
  await p.keyboard.press('Space'); await p.waitForTimeout(100); check(await p.evaluate(() => A72.y === 0) && /Finish your missions/.test(await txt(p, '#slot')), '還沒完成任務時按空白鍵，會告訴他先做任務');
  await p.ctx.close();
}
run([keyboard, open => firstVisit(open).then(() => store(open)), rules]);
