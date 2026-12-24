// 單字對戰：手機橫著拿（左邊戰場、右邊題目，角色看得到）、雙人搶答的選項字不斷開也不超出按鈕
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const B = process.env.BASE, REAL = process.env.REALDATA;
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
let ok = 0, bad = 0; const check = (c, m) => { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } };
const TABS = { 八上: ['1', '八上.csv'], 八上單字: ['2', '八上單字.csv'] };
(async () => {
  const b = await chromium.launch();
  async function open(w, h, o) {
    const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 1300, isMobile: w < 1300 });
    await c.route('https://fonts.googleapis.com/**', r => r.abort()); await c.route(/\.mp3$/, r => r.fulfill({ status: 404, body: '' }));
    await c.route('https://docs.google.com/**', r => { const h = { 'access-control-allow-origin': '*' }, u = r.request().url();
      if (u.includes('/htmlview')) return r.fulfill({ status: 200, contentType: 'text/html', headers: h, body: '<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>' + Object.keys(TABS).map(k => `items.push({name: "${k}", pageUrl: "x", gid: "${TABS[k][0]}"});`).join('') + '</script></body></html>' });
      const g = (u.match(/gid=(\d+)/) || [])[1], t = Object.values(TABS).find(x => x[0] === g) || TABS.八上; return r.fulfill({ status: 200, contentType: 'text/csv', headers: h, body: fs.readFileSync(path.join(REAL, t[1]), 'utf8') }); });
    await c.addInitScript(() => { const s = window.speechSynthesis; s.speak = u => setTimeout(() => u.onend && u.onend(), 15); s.cancel = () => {}; });
    const p = await c.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
    await p.goto(B + 'battle.html?sheet=' + SID + '&tab=八上&lesson=L5'); await p.waitForSelector('#setup:not([hidden])'); await p.click('.diff-btn[data-diff="easy"]');
    if (o && o.old) await p.evaluate(() => document.documentElement.classList.add('no-flexgap'));   // 舊瀏覽器不支援 flex 的 gap
    return { c, p };
  }
  const ready = p => p.waitForFunction(() => { const o = document.querySelectorAll('#options .opt'); return o.length && ![...o].some(x => x.disabled); }, null, { timeout: 9000 }).catch(() => {});

  console.log('\n## 手機橫著拿：角色和題目都看得到');
  await Promise.all([[844, 390], [667, 375], [740, 360], [800, 420], [844, 390, true]].map(async ([w, h, old]) => {
    const { c, p } = await open(w, h, { old }); await p.click('#startBtn'); const seen = [];
    for (let i = 0; i < 12; i++) {
      await ready(p); if (await p.isVisible('#result')) break;
      seen.push(await p.evaluate(() => { const o = [...document.querySelectorAll('#options .opt, #quitBtn, .status-row, .prompt')].map(e => e.getBoundingClientRect()); const s = [...document.querySelectorAll('#heroSprite svg, #bossSprite svg')].map(e => e.getBoundingClientRect());
        return { side: document.body.classList.contains('side'), inside: o.every(r => r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + .5 && r.right <= innerWidth + .5), min: Math.min(...[...document.querySelectorAll('#options .opt')].map(e => e.offsetHeight)), art: Math.round(Math.min(...s.map(r => r.width))), scroll: document.scrollingElement.scrollHeight <= innerHeight + 1 }; }));
      await p.evaluate(() => { const q = BattleQuiz._q(), i = q.options.indexOf(q.answer); document.querySelector('#options .opt[data-i="' + i + '"]').click(); }); await p.waitForTimeout(450);
    }
    const side = seen.filter(x => x.side), art = Math.min(...side.map(x => x.art));
    check(side.length === seen.length && seen.length >= 5, w + '×' + h + (old ? '（舊瀏覽器）' : '') + '：' + seen.length + ' 題都是左邊戰場、右邊題目');
    check(seen.every(x => x.inside && x.scroll && x.min >= 44), w + '×' + h + (old ? '（舊瀏覽器）' : '') + '：題目、選項、離開都在畫面內，選項至少 44px'); check(art >= 90, w + '×' + h + '：角色看得到（至少 ' + art + 'px）');
    check(!p.errs.length, '沒有程式錯誤 ' + p.errs.join(' / ')); await c.close();
  }));
  { const { c, p } = await open(844, 390); await p.click('#startBtn'); await ready(p); await p.setViewportSize({ width: 390, height: 780 }); await p.waitForTimeout(300); const up = await p.evaluate(() => document.body.className); await p.setViewportSize({ width: 844, height: 390 }); await p.waitForTimeout(300);
    check(!/\bside\b/.test(up) && await p.evaluate(() => document.body.classList.contains('side')), '對戰中把手機轉直再轉橫：版面跟著換'); await p.click('#quitBtn'); await p.waitForTimeout(200); const again = await p.$('#quitBtn'); if (again && await again.isVisible()) await again.click(); await p.waitForTimeout(300);
    check(!(await p.evaluate(() => document.body.classList.contains('side') && !document.body.classList.contains('in-battle'))), '離開對戰後恢復一般版面'); await c.close(); }

  console.log('\n## 雙人搶答：選項的字');
  await Promise.all([[640, 360], [740, 360], [1180, 820], [1920, 1080]].map(async ([w, h]) => {
    const { c, p } = await open(w, h); await p.click('#modePick [data-mode="duel"]'); await p.click('#duelStartBtn'); let n = 0, over = [];
    for (let i = 0; i < 12; i++) {
      await p.waitForFunction(() => { const o = document.querySelectorAll('.dopt'); return o.length && ![...o].some(x => x.disabled) && document.querySelector('#dReveal').hidden; }, null, { timeout: 9000 }).catch(() => {}); if (await p.isVisible('#result')) break;
      const r = await p.evaluate(() => [...document.querySelectorAll('.dopt')].map(o => ({ t: o.querySelector('span').textContent, over: o.scrollWidth > o.clientWidth + 1 || o.scrollHeight > o.clientHeight + 1 }))); n += r.length; over = over.concat(r.filter(x => x.over).map(x => x.t));
      await p.evaluate(() => { const q = BattleQuiz._dg().q; [...document.querySelectorAll('#dOpts0 .dopt')].find(x => q.options[+x.dataset.i] === q.answer).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true })); }); await p.waitForTimeout(450);
    }
    check(n >= 32 && !over.length, w + '×' + h + '：' + n + ' 個選項的字都放得下 ' + over.slice(0, 4).join('、')); check(!p.errs.length, '沒有程式錯誤 ' + p.errs.join(' / ')); await c.close();
  }));
  await b.close();
  console.log('\n通過 ' + ok + '，失敗 ' + bad); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('測試中斷', e); console.log('\n通過 ' + ok + '，失敗 ' + (bad + 1)); process.exit(1); });
