// 805 虛擬教室測試共用：開頁面、把學生放到某個東西旁邊。3D 只在要截圖時才真的畫，測試才跑得快
const { chromium } = require('playwright');
const B = process.env.BASE || 'http://localhost:8768/', OUT = process.env.OUT || '/tmp';
let ok = 0, bad = 0;
exports.OUT = OUT; exports.EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B55}]/u;
const check = exports.check = (c, m) => { if (c) { ok++; console.log('  ✔', m); } else { bad++; console.log('  ✘', m); } };
exports.run = async jobs => {
  // 沒有 Playwright 內建的 Chromium 時，可以用環境變數 CHROME_PATH 指定別的 Chromium（和 ai-asr 相同）
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  const errs = [];
  async function open(w, h, o) {
    o = o || {};
    // CHROME_PATH 的 Chromium（例如 @sparticuz/chromium）一個瀏覽器只撐得住一個 context，所以每次另開一個
    const own = process.env.CHROME_PATH && !o.ctx ? await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'], executablePath: process.env.CHROME_PATH }) : null;
    const ctx = o.ctx || await (own || browser).newContext({ viewport: { width: w, height: h }, isMobile: !o.pc, hasTouch: !o.pc });
    const p = await ctx.newPage(); p.ctx = ctx; if (own) { const close = ctx.close.bind(ctx); ctx.close = async () => { await close(); await own.close(); }; }
    p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => {
      window.__said = [];
      Object.defineProperty(window, 'speechSynthesis', { value: { speak(u) { window.__said.push(u.text); setTimeout(() => u.onend && u.onend(), 40); }, cancel() {}, getVoices() { return []; }, addEventListener() {} } });
    });
    if (o.store) await p.addInitScript(v => { for (const [k, x] of Object.entries(v)) localStorage.setItem(k, x); }, o.store);
    if (o.tab) await p.addInitScript(v => sessionStorage.setItem('enReadingPractice.learner.tab', v), o.tab);
    await p.goto(B + 'classroom805.html?test' + (o.q || '')); await exports.ready(p);
    p.shot = async name => { await p.evaluate(() => { renderer.render = renderer.real; dirty = true; }); await p.waitForTimeout(350); await p.screenshot({ path: OUT + '/' + name + '.png' }); await p.evaluate(() => { renderer.render = renderer.fast; }); };
    return p;
  }
  await Promise.all(jobs.map(j => j(open, browser).catch(e => check(false, '中斷：' + (e.stack || e).toString().split('\n').slice(0, 3).join(' ')))));
  check(!errs.length, '沒有程式錯誤 ' + [...new Set(errs)].slice(0, 3).join(' | '));
  await browser.close(); console.log('\n通過 ' + ok + '，失敗 ' + bad); process.exit(bad ? 1 : 0);
};
exports.phase = p => p.evaluate(() => A8.debug.phase); exports.txt = (p, s) => p.evaluate(s => document.querySelector(s)?.innerText || '', s);
const HELP = () => {
  window.stand4 = (at, r = .8) => { const q = at.toArray ? [at.x, at.z] : at; let pt = null; for (let d = r; !pt && d < 2; d += .2) for (let i = 0; i < 16 && !pt; i++) { const k = A7.nearest([q[0] + d * Math.cos(i * .393), q[1] + d * Math.sin(i * .393)], .15); if (k >= 0) { const c = A7.point(k); if ((c[0] < 3.95) === (q[0] < 3.95) && !A7.occluded(new T.Vector3(c[0], 1.5, c[1]), new T.Vector3(q[0], 1.5, q[1]))) pt = c; } } pt = pt || A7.point(A7.nearest(q, 2)); x = pt[0]; z = pt[1]; yaw = Math.atan2(x - q[0], z - q[1]); dirty = true; return pt; };
  window.acts = () => A8.debug.nearby().map(o => o.en);
  window.press = en => { const o = A8.debug.nearby().find(o => o.en === en); if (!o) return 'no: ' + acts().join('|'); o.fn(); return 'ok'; };
  window.rested = () => locks.clear();
  renderer.real = renderer.render; renderer.fast = (s, c) => { s.updateMatrixWorld(); if (!c.parent) c.updateMatrixWorld(); }; renderer.render = renderer.fast;
};

exports.ready = async p => { await p.waitForFunction(() => window.A8, null, { timeout: 60000 }); await p.evaluate(HELP); };
