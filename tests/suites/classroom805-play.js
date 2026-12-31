// 805 虛擬教室（2026-12 改版）：捉迷藏真的躲起來、每天的黑板任務和星星、角色裝備
const { run, check, phase, txt } = require('../lib/classroom');
const pick = (p, ok) => p.evaluate(ok => { const s = A8.debug.hunt.spot, right = "You're " + s.prep[0] + ' ' + s.obj[0]; const b = [...document.querySelectorAll('.t-opts button')].find(b => b.textContent.includes(right) === ok); b.click(); return b.textContent; }, ok);

/* ---- 1. 捉迷藏：躲起來、三段線索、選對句子、選錯會溜走、時間到 ---- */
async function hunt(open) {
  const p = await open(844, 390, { store: { 'class805.book.v1': '{"intro":true}' } });
  await p.evaluate(() => { window.__805_TODAY = '2026-12-29'; }); await p.click('.s-go');
  await p.evaluate(() => { const D = A8.debug; D.endTalk(); x = 0; z = 1; D.round.who = 'homeroom'; D.startHunt(); });
  check(await phase(p) === 'hide' && await p.evaluate(() => !A7.pos('homeroom') && A8.debug.hunt.spot.lv === 1), '捉迷藏開始：老師躲起來，第一回合躲在簡單的地方');
  const b1 = await txt(p, '#board');
  check(/I'm near something/.test(b1) && !/I'm (behind|under|next to) the/.test(b1), '第一個線索只描述旁邊的東西，不直接說在哪裡');
  await p.waitForTimeout(250); const said = await p.evaluate(() => __said); check(said.some(t => /^Where am I\? I'm near something/.test(t)), '老師會念出第一個線索 ' + said.slice(-3).join(' | '));
  // 遠遠看不到；走近才看得到鞋子或頭髮
  await p.evaluate(() => { const q = A8.debug.hunt.pl.at; let best = null; for (let i = 0; i < 4000 && !best; i++) { const k = Math.floor(Math.random() * 30000); const c = A7.point(k); if (A7.nearest(c, .05) === k && (c[0] < 3.95) && Math.hypot(c[0] - q[0], c[1] - q[1]) > 5) best = c; } x = best[0]; z = best[1]; A8.tick(performance.now(), .02, .02); });
  check(await p.evaluate(() => !A8.debug.tell.visible), '離得遠：看不到老師露出來的東西');
  await p.evaluate(() => { const q = A8.debug.hunt.pl.at; for (let r = 3.3; r > 2.6; r -= .1) for (let a = 0; a < 24; a++) { const k = A7.nearest([q[0] + r * Math.cos(a * .26), q[1] + r * Math.sin(a * .26)], .06); if (k >= 0) { const c = A7.point(k); if ((c[0] < 3.95) === (q[0] < 3.95) && Math.hypot(c[0] - q[0], c[1] - q[1]) > 1.8) { x = c[0]; z = c[1]; A8.tick(performance.now(), .02, .02); return; } } } });
  check(await p.evaluate(() => A8.debug.tell.visible && A8.debug.phase === 'hide'), '走近（3 公尺左右）：看得到鞋子或頭髮，還沒抓到');
  // 線索：第一回合 15 秒、30 秒
  await p.evaluate(() => { x = -3; z = 3.5; if (Math.hypot(x - A8.debug.hunt.pl.at[0], z - A8.debug.hunt.pl.at[1]) < 3) { x = 2.6; z = -2; } A8.debug.skip(15.4); });
  check(await p.evaluate(() => A8.debug.hunt.stage) === 2 && /It's (at|near|in)/.test(await txt(p, '#board')), '15 秒後出現第二個線索（在哪一區）');
  await p.click('#board .round[aria-label="需要幫忙"]');
  const b3 = await txt(p, '#board');
  check(await p.evaluate(() => A8.debug.hunt.stage) === 3 && /I'm (behind|under|next to) /.test(b3) && await p.evaluate(() => A8.debug.guide === null), '按「?」馬上聽到最後一個線索（介系詞），還沒有箭頭');
  await p.click('#board .ck'); check((await txt(p, '#gloss')).length > 0, '線索的片語點了有中文');
  await p.evaluate(() => A8.debug.skip(21)); check(await p.evaluate(() => !!A8.debug.guide && A8.debug.hunt.helped), '最後一個線索之後還找不到，出現箭頭');
  // 選錯：老師溜去別的地方，這一回合最高分少 1
  const k0 = await p.evaluate(() => A8.debug.hunt.spot.k);
  await p.evaluate(() => { stand4(A8.debug.hunt.pl.at, 1.2); A8.debug.skip(.2); });
  check(await phase(p) === 'catch' && await p.locator('.t-opts button').count() === 3, '走到旁邊：跳出三句，要選一句');
  const opts = await p.evaluate(() => [...document.querySelectorAll('.t-opts button')].map(b => b.textContent));
  check(opts.every(t => /^You're .+!$/.test(t)) && new Set(opts).size === 3, '三句都是 You\'re …! 而且不一樣 ' + opts.join(' / '));
  await pick(p, false); await p.waitForTimeout(1300);
  check(await phase(p) === 'hide' && await p.evaluate(k => A8.debug.hunt.spot.k !== k && A8.debug.hunt.cap === 2 && A8.debug.hunt.stage === 1 && A8.debug.hunt.n === 0, k0), '選錯：老師溜去別的地方，線索重來，這一回合最多 2 分');
  check(/Oops/.test(await txt(p, '#slot')), '選錯會說 Oops! I\'m not there.');
  // 選對（靠第一個線索）：最多 2 分
  await p.evaluate(() => { stand4(A8.debug.hunt.pl.at, 1.2); A8.debug.skip(.2); });
  check(/嘻嘻|在哪裡|Where am I/.test(await txt(p, '#talk')) && (await txt(p, '.t-opts')).match(/你在/), '選錯一次以後，選項下面有中文');
  await pick(p, true); await p.waitForTimeout(1500);
  check(await phase(p) === 'pause' && await p.evaluate(() => A8.debug.hunt.score === 2 && A8.debug.hunt.n === 1 && !!A7.pos('homeroom')), '選對：抓到老師，老師走出來，得 2 分');
  check(await p.evaluate(() => A8.debug.dailyNow().d === '2026-12-29'), '用的是今天的日期');
  // 第二回合：時間到，老師自己出來，0 分
  await p.evaluate(() => A8.debug.skip(4)); check(await phase(p) === 'hide' && await p.evaluate(() => A8.debug.hunt.spot.lv <= 2), '第二回合開始');
  await p.evaluate(() => { const D = A8.debug, q = D.hunt.pl.at; const far = [[-3, 3.5], [2.6, -2], [-3, -2], [2.6, 3.4]].sort((a, b) => Math.hypot(b[0] - q[0], b[1] - q[1]) - Math.hypot(a[0] - q[0], a[1] - q[1]))[0]; if (q[0] > 3.95) { x = 0; z = 0; } else { x = far[0]; z = far[1]; } D.skip(101); });
  check(await phase(p) === 'pause' && /Here I am/.test(await txt(p, '#slot')) && await p.evaluate(() => A8.debug.hunt.score === 2 && A8.debug.hunt.n === 2), '找太久：老師自己出來說他在哪裡，這一回合 0 分');
  // 第三回合：抓到，結束
  await p.evaluate(() => A8.debug.skip(4)); await p.evaluate(() => { stand4(A8.debug.hunt.pl.at, 1.2); A8.debug.skip(.2); }); await pick(p, true); await p.waitForTimeout(1500);
  check(await phase(p) === 'talk' && /You got 5 points/.test(await txt(p, '#talk')) && await p.evaluate(() => A8.debug.S.hs === 5), '三回合結束：總分 5 分，記成最高分');
  check(await p.locator('#talk button', { hasText: 'Next teacher' }).count() === 1, '結束後可以找下一位老師');
  // 每個躲藏點：線索完整、選項都說得通
  const bad = await p.evaluate(() => { const D = A8.debug, out = []; for (const s of D.SPOTS) { const q = D.spotPlace(s); if (!q.hair && !q.shoes) out.push(s.k + ' 沒有露出東西'); for (const n of [1, 2, 3]) { const t = D.clueAt ? 1 : 0; } if (!s.c1 || !s.c2 || !words[s.word]) out.push(s.k + ' 缺資料'); if (A7.nearest(q.at, 1.55) < 0) out.push(s.k + ' 走不到旁邊'); } return out; });
  check(!bad.length, '每個躲藏點都有露出東西、線索、走得到旁邊 ' + bad.join());
  await p.ctx.close();
}

/* ---- 2. 每天的黑板任務、星星、連續天數 ---- */
async function daily(open) {
  const p = await open(390, 780);
  await p.click('.s-go'); await p.evaluate(() => { A8.debug.endTalk(); A8.debug.rest(); });
  await p.evaluate(() => { window.__805_TODAY = '2026-12-29'; A8.debug.S.dy = null; A8.debug.dailyNow(); A8.debug.drawChalk(); });
  const t1 = await p.evaluate(() => A8.debug.dailyNow().t);
  check(t1.length === 3 && await p.evaluate(t => new Set(t.map(k => DAILY_TASKS[k].g)).size === 3, t1), '今天有三個任務：單字、任務、玩各一個 ' + t1.join());
  check(await p.evaluate(() => { A8.debug.S.dy = null; return A8.debug.dailyNow().t.join(); }) === t1.join(), '同一天重新抽，還是一樣的三個');
  const t2 = await p.evaluate(() => { const o = []; for (const d of ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']) { window.__805_TODAY = d; o.push(A8.debug.dailyNow().t.join()); } window.__805_TODAY = '2026-12-29'; A8.debug.S.dy = null; A8.debug.dailyNow(); return o; });
  check(new Set([t1.join(), ...t2]).size >= 3, '不同天會抽到不同的任務');
  check(await p.evaluate(() => { const g = A8.debug.drawChalk && document.createElement('canvas'); const m = scene.children.find(o => o.isMesh && o.material && o.material.map && o.material.map.image && o.material.map.image.width === 640); if (!m) return false; const px = m.material.map.image.getContext('2d').getImageData(0, 0, 640, 360).data; let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] > 0) n++; return n > 3000 && m.position.z < -4.8; }), '黑板上用粉筆寫了今天的任務');
  check(await p.evaluate(() => { A8.debug.daily('none'); return document.querySelector('#dayN').textContent; }) === '0/3', '右上角星星按鈕顯示 0/3');
  // 做完任務：每個 +1 星星；三個做完：稱讚、連續天數
  await p.evaluate(() => { const D = A8.debug; D.S.dy.t = ['examples', 'stamp', 'catch']; D.S.dy.p = {}; D.S.dy.ok = []; D.S.stars = 0; D.S.sk = { n: 2, last: '2026-12-28', best: 2 }; D.save(); D.drawChalk(); });
  await p.evaluate(() => { const D = A8.debug; D.daily('ex'); D.daily('ex'); });
  check(await p.evaluate(() => A8.debug.S.dy.p.examples === 2 && A8.debug.S.stars === 0), '聽兩個例句：2/3，還沒有星星');
  await p.evaluate(() => A8.debug.daily('ex')); await p.waitForTimeout(1700);
  check(await p.evaluate(() => A8.debug.S.stars === 1) && await p.evaluate(() => document.querySelector('#dayN').textContent) === '1/3' && /\+1/.test(await txt(p, '#slot')), '做完一個：+1 星星，按鈕變 1/3，跳出小卡片');
  await p.evaluate(() => { A8.debug.daily('catch'); A8.debug.daily('catch'); }); check(await p.evaluate(() => A8.debug.S.stars === 2), '同一個任務做第二次不會再加星星');
  await p.evaluate(() => A8.debug.daily('stamp')); await p.waitForTimeout(1100);
  check(await p.evaluate(() => A8.debug.S.stars === 3 && A8.debug.S.sk.n === 3 && A8.debug.S.sk.last === '2026-12-29'), '三個都做完：3 顆星星，連續 3 天');
  check(/All three|Three out of three|You did everything/.test(await txt(p, '#slot')) && /連續 3 天/.test(await txt(p, '#slot')), '老師稱讚一句，說連續幾天');
  check(await p.evaluate(() => (__said).some(t => /All three|Three out of three|You did everything/.test(t))), '稱讚會念出來');
  // 星星 3 顆解鎖藍色帽子
  await p.waitForTimeout(6600); check(await p.evaluate(() => A8.debug.S.gu.includes('capBlue') && A8.debug.S.gu.includes('sunglasses')) && /New!/.test(await txt(p, '#slot')), '星星 3 顆、連續 3 天：解鎖藍色棒球帽和太陽眼鏡，跳出「穿上」');
  const g = await p.evaluate(() => GEAR.slice().sort((a, b) => b.en.length - a.en.length).find(g => document.querySelector('#slot').textContent.toLowerCase().includes(g.en.toLowerCase())));
  await p.locator('#slot .pill').click(); check(await p.evaluate(g => A8.debug.S.gear[g.slot] === g.id && __said.includes("I'm wearing " + g.en + '.'), g), '點「穿上」就穿戴上，念 I\'m wearing ' + g.en + '.');
  // 隔天：新任務，連續天數接著算；隔兩天以上重新算
  await p.evaluate(() => { window.__805_TODAY = '2026-12-30'; A8.debug.dailyNow(); A8.debug.drawChalk(); });
  check(await p.evaluate(() => A8.debug.S.dy.d === '2026-12-30' && A8.debug.S.dy.ok.length === 0), '隔天換新的任務');
  await p.evaluate(() => { const D = A8.debug; D.S.dy.t = ['examples', 'stamp', 'catch']; for (const e of ['ex', 'ex', 'ex', 'stamp', 'catch']) D.daily(e); }); check(await p.evaluate(() => A8.debug.S.sk.n === 4), '隔天也做完：連續 4 天');
  await p.evaluate(() => { window.__805_TODAY = '2027-01-02'; const D = A8.debug; D.dailyNow(); D.S.dy.t = ['examples', 'stamp', 'catch']; for (const e of ['ex', 'ex', 'ex', 'stamp', 'catch']) D.daily(e); }); check(await p.evaluate(() => A8.debug.S.sk.n === 1 && A8.debug.S.sk.best === 4), '中間沒做：重新從 1 天算，最長紀錄還在');
  // 星星按鈕的畫面
  await p.click('#corner button:nth-child(3)'); check(await p.locator('#book .d-row').count() === 3 && /Today/.test(await txt(p, '#book h2')), '星星按鈕打開今天的任務');
  check(/4/.test(await txt(p, '.d-stats')), '畫面上有星星數和連續天數');
  await p.click('#book .tabs button:nth-child(2)'); check(await p.locator('#book .grid.gear .cell').count() === await p.evaluate(() => GEAR.length), '「我的裝扮」列出所有裝備');
  check(await p.locator('#book .grid.gear .cell.s0').count() > 5 && /圖鑑收集 5 個單字/.test(await txt(p, '#book')), '還沒解鎖的顯示 ??? 和怎麼解鎖');
  await p.click('#book .x');
  // 事件真的接上：聽例句、蓋章、不靠幫忙完成任務、捉迷藏、小遊戲、新單字
  const evs = await p.evaluate(() => { window.__805_TODAY = '2027-01-03'; const D = A8.debug, got = []; const keep = D.daily; return got; });
  const hooks = await p.evaluate(async () => { const D = A8.debug; D.S.dy = { d: '2027-01-03', t: ['newWords', 'solo', 'game'], p: {}, ok: [] }; window.__805_TODAY = '2027-01-03';
    const mop = items.find(a => a.id === 'mop'); D.S.w.mop = 0; delete D.S.w.mop; D.rest(); A8.tap(mop); const pail = items.find(a => a.id === 'bucket'); delete D.S.w.bucket; A8.tap(pail);
    D.give([D.step.jump(2)]); D.cur.helped = false; D.finish(D.active()); D.give([D.step.jump(2)]); D.cur.helped = false; D.finish(D.active());
    A8.played(); return [D.S.dy.p.newWords, D.S.dy.p.solo, D.S.dy.ok.slice().sort().join()]; });
  check(hooks[0] === 2 && hooks[1] === 2 && hooks[2] === 'game,newWords,solo', '新單字、不靠幫忙完成任務、玩小遊戲都會算進今天的任務 ' + JSON.stringify(hooks));
  // 重新整理還在
  const before = await p.evaluate(() => JSON.stringify([A8.debug.S.stars, A8.debug.S.sk, A8.debug.S.gear, A8.debug.S.dy.d]));
  await p.addInitScript(() => { window.__805_TODAY = '2027-01-03'; }); await p.reload(); await p.waitForFunction(() => window.A8);
  check(await p.evaluate(b => JSON.stringify([A8.debug.S.stars, A8.debug.S.sk, A8.debug.S.gear, A8.debug.S.dy.d]) === b, before), '重新整理：星星、連續天數、裝備、今天的任務都還在' + before + await p.evaluate(() => JSON.stringify([A8.debug.S.stars, A8.debug.S.sk, A8.debug.S.gear, A8.debug.S.dy.d])));
  await p.ctx.close();
}

/* ---- 3. 角色裝備：解鎖條件、穿上、換顏色、壞掉的紀錄 ---- */
async function gear(open) {
  const p = await open(844, 390);
  const lock = await p.evaluate(() => GEAR.filter(g => A8.debug.gearHas(g)).map(g => g.id));
  check(!lock.length, '一開始沒有裝備（都要收集才拿得到）');
  const un = await p.evaluate(() => { const D = A8.debug, S = D.S; const ids = BOOK_AREAS.flatMap(a => a.ids); ids.slice(0, 10).forEach(i => S.w[i] = 1); S.st.homeroom = 1; S.stars = 10; S.sk = { n: 3, last: '2026-12-29', best: 3 }; return GEAR.filter(g => D.gearHas(g)).map(g => g.id).sort(); });
  check(un.join() === ['capBlue', 'capRed', 'glasses', 'shirtGreen', 'shirtRed', 'sunglasses'].sort().join(), '10 個字、導師的章、10 顆星星、連續 3 天：解鎖對應的裝備 ' + un.join());
  await p.evaluate(() => { const S = A8.debug.S; for (const id of BOOK_AREAS[3].ids) S.w[id] = 1; }); check(await p.evaluate(() => A8.debug.gearHas(GEAR.find(g => g.id === 'crown'))), '圖鑑集滿一頁：解鎖金色皇冠');
  // 換衣服顏色：模型的衣服真的變色
  const col = await p.evaluate(() => { const D = A8.debug, P = pupils[0], c0 = new T.Color(P.shirt), g = GEAR.find(g => g.id === 'shirtGreen'), c1 = new T.Color(g.color); const count = c => { let n = 0; P.root.traverse(o => { const a = o.isMesh && o.geometry.attributes.color; if (!a) return; for (let i = 0; i < a.count; i++) if (Math.abs(a.array[i * 3] - c.r) < .003 && Math.abs(a.array[i * 3 + 1] - c.g) < .003 && Math.abs(a.array[i * 3 + 2] - c.b) < .003) n++; }); return n; }; const a = count(c0); D.wear(g, true); const b = [count(c0), count(c1)]; D.wear(g, false); return [a, ...b, count(c0)]; });
  check(col[0] > 100 && col[1] === 0 && col[2] === col[0] && col[3] === col[0], '穿綠色 T 恤：衣服整件變綠，脫掉變回原來的顏色 ' + col.join());
  check(await p.evaluate(() => { const D = A8.debug; D.wear(GEAR.find(g => g.id === 'capRed'), true); const a = pupils.every(p => p.gearOn.length === 1 && p.head.children.includes(p.gearOn[0])); D.wear(GEAR.find(g => g.id === 'capBlue'), true); return a && D.S.gear.head === 'capBlue' && pupils[0].gearOn.length === 1; }), '帽子戴在頭上；同一個位置換一頂，舊的拿掉');
  check(await p.evaluate(() => { const D = A8.debug; D.wear(GEAR.find(g => g.id === 'glasses'), true); return Object.keys(D.S.gear).sort().join() === 'face,head' && pupils[1].gearOn.length === 2; }), '不同位置可以一起戴（男生女生都戴上）');
  // 點「我的裝扮」的格子
  await p.click('.s-go'); await p.evaluate(() => A8.debug.endTalk()); await p.click('#corner button:nth-child(3)'); await p.click('#book .tabs button:nth-child(2)');
  await p.locator('#book .grid.gear .cell', { hasText: 'Sunglasses' }).click(); check(await p.evaluate(() => A8.debug.S.gear.face === 'sunglasses' && __said.includes("I'm wearing sunglasses.")), '點太陽眼鏡就戴上（換掉眼鏡），念 I\'m wearing sunglasses.');
  await p.locator('#book .grid.gear .cell.on', { hasText: 'Sunglasses' }).click(); check(await p.evaluate(() => !A8.debug.S.gear.face), '再點一次脫下來');
  await p.locator('#book .grid.gear .cell', { hasText: 'A green T-shirt' }).click(); check(await p.evaluate(() => A8.debug.S.gear.top === 'shirtGreen') && await p.locator('#book .cell.on').count() === 2, '點綠色 T 恤就穿上，格子標成穿著');
  await p.click('#book .x');
  // 壞掉、改過的紀錄也打得開
  await p.ctx.close();
  const q = await open(390, 700, { store: { 'class805.book.v1': JSON.stringify({ intro: true, stars: 'x', sk: { n: 'a' }, dy: { d: 'bad', t: ['nope'] }, gear: { head: 'crown', top: 'capRed', face: 'ghost' }, gu: ['capRed', 'zzz'], hs: 99 }) } });
  check(await q.evaluate(() => { const S = A8.debug.S; return S.stars === 0 && S.sk.n === 0 && S.dy.t.length === 3 && S.gear.head === 'crown' && !S.gear.top && !S.gear.face && S.gu.join() === 'capRed' && S.hs === 9; }), '紀錄內容怪怪的：不合理的部分丟掉，網頁照樣打得開');
  await q.ctx.close();
  // 課堂模式：任務和裝備只存在分頁裡
  const c = await open(390, 700, { q: '&class=1' }); await c.click('.s-go'); await c.evaluate(() => { const D = A8.debug; D.daily('ex'); D.wear(GEAR[0], true); });
  check(await c.evaluate(() => !localStorage['class805.book.v1'] && /"dy"/.test(sessionStorage['class805.book.v1'] || '')), '課堂模式：今天的任務和裝備只存在這個分頁');
  await c.ctx.close();
}
/* ---- 4. 教室號碼照台灣的念法：805 念 eight oh five ---- */
async function rooms(open) {
  const p = await open(390, 700);
  const r = await p.evaluate(() => ['Welcome to Classroom 805!', 'Classroom 806 is next to Classroom 805.', 'Go to 810 and 812.', 'Jump 3 times. 100 points. 7:20'].map(A7Audio.roomSay));
  check(r[0] === 'Welcome to Classroom eight oh five!' && r[1] === 'Classroom eight oh six is next to Classroom eight oh five.' && r[2] === 'Go to eight ten and eight twelve.' && r[3] === 'Jump 3 times. 100 points. 7:20', '教室號碼念成 eight oh five、eight ten，其他數字不變 ' + r.join(' / '));
  await p.click('.s-go'); await p.waitForTimeout(200);
  check(await p.evaluate(() => __said.some(t => /Classroom eight oh five/.test(t)) && !__said.some(t => /805/.test(t))) && /Classroom 805/.test(await p.evaluate(() => document.querySelector('#talk').innerText)), '導師說歡迎時念 eight oh five，畫面上還是寫 805');
  await p.ctx.close();
}
/* ---- 5. 亂按開關：燈慢慢變、按鈕上有等待的小圈圈、句子念完才換、狂按不加分、老師帶去做別的事 ---- */
async function mash(open) {
  const p = await open(390, 780, { store: { 'class805.book.v1': '{"intro":true}' } });
  await p.click('.s-go'); await p.click('#talk button:has-text("look around")');
  await p.evaluate(() => { rested(); stand4(items.find(a => a.id === 'lightSwitch').at); }); await p.waitForTimeout(400);
  const n0 = await p.evaluate(() => __said.length), lit0 = await p.evaluate(() => lit);
  await p.locator('#acts button', { hasText: 'the lights' }).click(); await p.waitForTimeout(250);
  check(await p.locator('#acts button.cool .cd').count() === 1, '按了開關：按鈕上出現等待的小圈圈');
  await p.locator('#acts button.cool').click({ force: true }); check(await p.evaluate(l => lit !== l, lit0), '圈圈跑完前再按，不會又切回去');
  await p.waitForTimeout(1300); check(await p.locator('#acts button.cool').count() === 0, '圈圈跑完就可以再按');
  const w0 = await p.evaluate(() => JSON.stringify([A8.debug.S.w, A8.debug.S.stars, A8.debug.S.dy]));
  for (let i = 0; i < 8; i++) { await p.evaluate(() => operate('lightSwitch', items.find(a => a.id === 'lightSwitch'))); await p.waitForTimeout(160); }
  await p.waitForTimeout(500);
  const said = await p.evaluate(n => __said.slice(n), n0);
  check(said.filter(t => /lights\.$/.test(t)).length <= 3 && said.every(t => /^(Turn (on|off) the lights\.|The lights need a rest\..*)$/.test(t)), '狂按時句子念完才換，中間的不念，不會一直 Turn、Turn ' + said.join(' | '));
  check(/The lights need a rest\. Can you find the window\?/.test(await txt(p, '#slot')) && /休息 10 秒/.test(await txt(p, '#slot')) && await p.evaluate(() => !!A8.debug.guide), '按太多：老師說電燈要休息，請學生去找窗戶，還給箭頭');
  check(await p.evaluate(w0 => JSON.stringify([A8.debug.S.w, A8.debug.S.stars, A8.debug.S.dy]) === w0 && Object.values(A8.debug.S.a).every(v => v === 1), w0), '狂按不會多拿圖鑑、星星或任務進度（開、關各只記一次「看過」）');
  await p.evaluate(() => A8.tap(items.find(a => a.id === 'window'))); await p.waitForTimeout(1100);
  check(/Great! You found the window/.test(await txt(p, '#slot')), '真的去點窗戶：老師說 Great! You found the window.');
  // 燈大約 1 秒才全亮
  const ramp = await p.evaluate(() => { rested(); locks.clear(); const was = lit; operate('lightSwitch', items.find(a => a.id === 'lightSwitch')); let k = 0; for (let i = 0; i < 40; i++) { equip(.05); } return was !== lit; });
  check(ramp, '燈可以再切換');
  await p.ctx.close();
}
run([hunt, daily, gear, rooms, mash]);
