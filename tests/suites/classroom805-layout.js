// 805 虛擬教室：手機、平板、電腦、教室大螢幕的版面
const { run, check, phase, txt, OUT } = require('../lib/classroom');

/* ---- 5. 版面：不重疊、不超出、字不會被切 ---- */
async function layout(open, list) {
  for (const [w, h, pc] of list) {
    const p = await open(w, h, { pc }); const bads = [];
    const probe = async (name) => { await p.waitForTimeout(160); const r = await p.evaluate(() => {
      const out = [], vis = s => [...document.querySelectorAll(s)].filter(e => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return c.visibility !== 'hidden' && c.display !== 'none' && r.width > 1 && r.height > 1; }).map(e => [s, e, e.getBoundingClientRect()]);
      const boxes = ['#board', '#corner .round', '#joy', '#acts button', '#a72Move button', '.chip', '#runChip', '.t-card', '.sheet', '.s-card'].flatMap(vis);
      for (const [s, e, r] of boxes) { if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || (s !== '.s-card' && r.bottom > innerHeight + 1)) out.push(s + ' 超出'); if (e.scrollWidth > e.clientWidth + 2 && !['.t-card', '#joy', '#corner .round'].includes(s)) out.push(s + ' 橫向塞不下'); }
      const hud = boxes.filter(b => !['.t-card', '.sheet', '.s-card'].includes(b[0]));
      for (let i = 0; i < hud.length; i++) for (let j = i + 1; j < hud.length; j++) { const a = hud[i][2], b = hud[j][2]; const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (ox > 2 && oy > 2) out.push(hud[i][0] + ' 疊到 ' + hud[j][0]); }
      for (const [s, e, r] of ['#acts button', '#corner .round', '#a72Move button', '.b-side .round', '.t-row button', '.t-opts button'].flatMap(vis)) if (Math.min(r.width, r.height) < 35) out.push(s + ' 太小 ' + Math.round(r.height));
      return out; }); for (const x of r) bads.push(name + ' ' + x); };
    await probe('開始'); await p.click('.s-go'); await probe('對話'); await p.click('#talk .main');
    await p.evaluate(() => { const D = A8.debug, t = things805()[0], s = spots805()[3]; D.give([D.step.pick(t, s), D.step.bring(t)]); D.cur.zh = true; D.cur.note = '這是 teacher\'s desk（導師辦公桌）。再試一次！'; D.cur.shake = false; stand4(items.find(a => a.id === 'fanSwitch').at); A8.tap(items.find(a => a.id === 'recycling')); A8.debug.wordCard(items.find(a => a.id === 'college')); }); await probe('長任務＋單字卡');
    await p.evaluate(() => { const D = A8.debug; D.endTalk(); D.S.intro = true; D.round.done = [D.step.go('college'), D.step.pick(things805()[1], spots805()[0]), D.step.tap(true, true)]; stand4(items.find(a => a.id === 'lightSwitch').at); D.startHunt(); }); await probe('捉迷藏');
    await p.evaluate(() => { const D = A8.debug; D.nextClue(); D.nextClue(); }); await probe('捉迷藏三個線索');
    await p.evaluate(() => A8.debug.catchAsk()); await probe('抓到老師要選句子'); await p.evaluate(() => A8.debug.endTalk());
    await p.evaluate(() => { const D = A8.debug; D.report(2); }); await probe('回報'); await p.evaluate(() => A8.debug.stamp('stood in front of the community college office', '站在社大辦公室前面')); await p.waitForTimeout(650);
    // 章放大的那一瞬間，卡片不能變成可以左右捲（Chrome 會在上方閃一塊灰色）
    if (await p.evaluate(() => { const c = document.querySelector('.t-card'); document.querySelector('.seal').classList.remove('in'); void c.offsetWidth; document.querySelector('.seal').classList.add('in'); return c.scrollWidth > c.clientWidth; })) bads.push('蓋章的動畫超出卡片');
    await p.waitForTimeout(650); await probe('蓋章');
    const cut = await p.evaluate(() => { const c = document.querySelector('.t-card'); return c.scrollHeight - c.clientHeight; }); if (cut > 12) bads.push('蓋章 要捲動 ' + cut);
    await p.shot('805-' + w + 'x' + h);
    await p.evaluate(() => { A8.debug.endTalk(); A8.openBook(0); }); await probe('圖鑑');
    await p.evaluate(() => { A8.debug.S.stars = 12; A8.debug.openDaily(0); }); await probe('今天的任務');
    await p.evaluate(() => A8.debug.openDaily(1)); await probe('我的裝扮');
    check(!bads.length, w + '×' + h + ' 版面' + (bads.length ? '：' + [...new Set(bads)].slice(0, 6).join('；') : '正常')); await p.ctx.close();
  }
}
const all = [[390, 780], [360, 640], [844, 390], [667, 375], [820, 1180, false], [1366, 768, true], [1920, 1080, true]];
run([open => layout(open, all.slice(0, 4)), open => layout(open, all.slice(4))]);
