// 念給 AI 聽（測試中）：functions/api/asr.js（Node，假的 Workers AI）＋朗讀頁的按鈕（Playwright，假的麥克風和 /api/asr）
'use strict';
const path = require('path'), fs = require('fs'), os = require('os');
const { pathToFileURL } = require('url');
const { chromium, devices } = require('playwright');
const B = process.env.BASE || 'http://127.0.0.1:8768/';
const OUT = process.env.OUT || os.tmpdir();
const ROOT = path.resolve(__dirname, '..', '..');
const SID = 'TESTsheet_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456';
let ok = 0, bad = 0;
function check(c, msg) { if (c) { ok++; console.log('  ✔', msg); } else { bad++; console.log('  ✘', msg); } }

// 做一個 WAV：前面 sec 秒的聲音（tone=true 是 440Hz，false 是靜音），後面接 tail 秒靜音
function makeWav(rate, sec, tone, tail) {
  const n = Math.round(rate * (sec + (tail || 0))), on = Math.round(rate * sec);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(tone && i < on ? Math.round(Math.sin(i / rate * 2 * Math.PI * 440) * 12000) : 0, 44 + i * 2);
  return buf;
}
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

async function nodePart() {
  console.log('\n## 轉接程式 functions/api/asr.js（Node）');
  const F = await import(pathToFileURL(path.join(ROOT, 'functions/api/asr.js')).href);
  check(F.MODEL === '@cf/openai/whisper-large-v3-turbo', '用 Whisper large v3 turbo');
  const w = F.readWav(ab(makeWav(16000, 2, true)));
  check(w.rate === 16000 && Math.abs(w.seconds - 2) < 0.01, '讀得懂 16 kHz WAV，2 秒');
  check(F.readWav(ab(Buffer.from('hello world, this is not a wav file at all......'))).error === 'bad-audio', '不是 WAV 不收');
  const st = makeWav(16000, 1, true); st.writeUInt16LE(2, 22);
  check(F.readWav(ab(st)).error === 'bad-audio', '雙聲道不收');
  check(F.toBase64(new Uint8Array([72, 105, 33])) === 'SGkh', 'base64 正確');
  const big = new Uint8Array(200000); for (let i = 0; i < big.length; i++) big[i] = i % 251;
  check(F.toBase64(big) === Buffer.from(big).toString('base64'), '大檔案 base64 也正確');
  check(F.aiErrorCode(new Error('AiError: 4006: you have used up your daily free allocation of 10,000 neurons')) === 'quota', '4006 → 額度用完');
  check(F.aiErrorCode(new Error('3040: Capacity temporarily exceeded')) === 'busy', '3040 → 忙碌');
  check(F.aiErrorCode(new Error('boom')) === 'ai-failed', '其他錯誤 → ai-failed');
  check(F.cleanText('  [Music] I like  apples. ') === 'I like apples.', '去掉 [Music] 和多餘空白');

  const calls = [];
  const env = { AI: { run: async (model, input) => { calls.push({ model, input }); return { text: ' I like apples. ', word_count: 3 }; } } };
  const req = (body, h) => new Request('https://x.english-hub-preview.pages.dev/api/asr', { method: 'POST', body, headers: Object.assign({ 'Content-Type': 'audio/wav', Origin: 'https://x.english-hub-preview.pages.dev' }, h || {}) });
  let r = await F.onRequestPost({ request: req(makeWav(16000, 2, true)), env });
  let j = await r.json();
  check(r.status === 200 && j.ok && j.text === 'I like apples.', '送 WAV → 回傳文字：' + JSON.stringify(j));
  check(calls.length === 1 && calls[0].input.language === 'en' && typeof calls[0].input.audio === 'string' && calls[0].input.audio.startsWith('UklGR'), '交給 AI 的是 base64 的 WAV、語言 en');
  check(r.headers.get('cache-control') === 'no-store', '不快取');
  r = await F.onRequestPost({ request: req(makeWav(16000, 2, true), { Origin: 'https://evil.example.com' }), env });
  check(r.status === 403 && calls.length === 1, '別的網站呼叫 → 403，不花額度');
  r = await F.onRequestPost({ request: req(makeWav(16000, 2, true), { Origin: 'https://iuxjimai-dev.github.io' }), env });
  check(r.status === 200 && r.headers.get('access-control-allow-origin') === 'https://iuxjimai-dev.github.io', '正式網站（GitHub Pages）可以呼叫（之後上線用）');
  r = await F.onRequestPost({ request: req(makeWav(16000, 16.5, true)), env });
  check(r.status === 413 && calls.length === 2, '超過 15 秒 → 413，不花額度');
  r = await F.onRequestPost({ request: req(makeWav(16000, 0.1, true)), env });
  j = await r.json();
  check(r.status === 200 && j.text === '' && calls.length === 2, '太短 → 空白文字，不花額度');
  r = await F.onRequestPost({ request: req(Buffer.from('xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx')), env });
  check(r.status === 400, '壞掉的音檔 → 400');
  r = await F.onRequestPost({ request: req(makeWav(16000, 1, true), { 'Content-Type': 'text/plain' }), env });
  check(r.status === 415, '不是音檔的格式 → 415');
  r = await F.onRequestPost({ request: req(makeWav(16000, 1, true)), env: {} });
  j = await r.json();
  check(r.status === 503 && j.error === 'off', '還沒綁定 Workers AI → off');
  const quotaEnv = { AI: { run: async () => { throw new Error('AiError: 4006: you have used up your daily free allocation of 10,000 neurons'); } } };
  r = await F.onRequestPost({ request: req(makeWav(16000, 1, true)), env: quotaEnv });
  j = await r.json();
  check(r.status === 429 && j.error === 'quota', '額度用完 → 429 quota');
  r = await F.onRequestGet({ request: new Request('https://x.english-hub-preview.pages.dev/api/asr'), env });
  j = await r.json();
  check(j.ok && j.service === 'en-asr' && j.ai === true, 'GET 回報有接上 AI，不花額度');
  r = await F.onRequestGet({ request: new Request('https://x.english-hub-preview.pages.dev/api/asr'), env: {} });
  check((await r.json()).ai === false, 'GET 回報還沒接上 AI');
  let blocked = false;
  for (let i = 0; i < F.PER_MINUTE + 1; i++) blocked = F.tooMany('1.2.3.4', 1000 + i);
  check(blocked && !F.tooMany('5.6.7.8', 1000) && !F.tooMany('1.2.3.4', 1000 + 61000), '同一個網路每分鐘有上限，一分鐘後恢復');
}

const csv = [
  ['課次', '編號', '分類', '英文句子', '中文翻譯', '小提醒'],
  ['L1', '1', 'dialogue', 'I like apples very much.', '我非常喜歡蘋果。', ''],
  ['L1', '2', 'dialogue', 'Tom is my friend.', '湯姆是我的朋友。', ''],
].map(r => r.map(c => '"' + c.replace(/"/g, '""') + '"').join(',')).join('\n');
const htmlview = '<html><head><title>測試 - Google 雲端硬碟</title></head><body><script>items.push({name: "七上", pageUrl: "x", gid: "111"});</script></body></html>';

async function newPage(browser, api, size) {
  const ctx = await browser.newContext(size ? { viewport: size } : { ...devices['Pixel 7'] });
  await ctx.grantPermissions(['microphone']);
  await ctx.route('https://docs.google.com/**', route => {
    const u = route.request().url();
    if (u.includes('/htmlview')) return route.fulfill({ status: 200, contentType: 'text/html', headers: { 'access-control-allow-origin': '*' }, body: htmlview });
    if (u.includes('gviz')) return route.fulfill({ status: 200, contentType: 'text/csv', headers: { 'access-control-allow-origin': '*' }, body: csv });
    route.abort();
  });
  await ctx.route('https://fonts.googleapis.com/**', r => r.abort());
  await ctx.route('**/config.js', async route => {
    const body = fs.readFileSync(path.join(ROOT, 'config.js'), 'utf8').replace(/AI_ASR_MAX_SECONDS:\s*\d+/, 'AI_ASR_MAX_SECONDS: 4');
    route.fulfill({ status: 200, contentType: 'text/javascript', body });
  });
  const posts = [];
  if (api) {
    await ctx.route('**/api/asr', async route => {
      const rq = route.request();
      if (rq.method() === 'GET') return api.get ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(api.get) }) : route.fulfill({ status: 404, body: 'nf' });
      const body = rq.postDataBuffer();
      posts.push({ type: rq.headers()['content-type'], body });
      if (api.abort) return route.abort();
      const ans = typeof api.post === 'function' ? api.post(posts.length) : api.post;
      route.fulfill({ status: ans.status || 200, contentType: 'application/json', body: JSON.stringify(ans.body) });
    });
  }
  await ctx.addInitScript(() => {
    const ss = window.speechSynthesis;
    if (ss) { ss.speak = function (u) { setTimeout(() => { u.onend && u.onend(); }, 50); }; ss.cancel = function () {}; }
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(B + '?sheet=' + SID + '&tab=七上&lesson=L1');
  await page.waitForSelector('.card');
  return { ctx, page, posts, errs };
}
const txt = (page, s) => page.$eval(s, e => e.innerText).catch(() => null);
const vis = (page, s) => page.$eval(s, e => !e.hidden && e.offsetParent !== null).catch(() => false);
const c1 = '.card >> nth=0';

async function browserPart() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aiasr-'));
  const speech = path.join(dir, 'speech.wav'), quiet = path.join(dir, 'quiet.wav');
  fs.writeFileSync(speech, makeWav(48000, 1.2, true, 4));
  fs.writeFileSync(quiet, makeWav(48000, 1, false, 4));
  // 沒有 Playwright 內建的 Chromium 時，可以用環境變數 CHROME_PATH 指定別的 Chromium
  const extra = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {};
  const launch = (file) => chromium.launch(Object.assign({ args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + file, '--autoplay-policy=no-user-gesture-required'] }, extra));
  const browser = await launch(speech);

  console.log('\n## 網站沒有 /api/asr（像 GitHub Pages）');
  let t = await newPage(browser, null);
  await t.page.waitForTimeout(500);
  check((await t.page.$$('.card .btn-ai')).length === 2, '每張卡片有按鈕（藏起來）');
  check(!(await vis(t.page, c1 + ' >> .btn-ai')), '按鈕不顯示，朗讀頁和原本一樣');
  check((await t.page.$$('.card .btn-rec')).length === 2 && await vis(t.page, c1 + ' >> .btn-speak'), '原本的三個按鈕都在');
  await t.ctx.close();

  console.log('\n## 念給 AI 聽：念對');
  t = await newPage(browser, { get: { ok: true, service: 'en-asr', ai: true, maxSeconds: 15 }, post: { body: { ok: true, text: 'I like apples very much.' } } });
  await t.page.waitForSelector(c1 + ' >> .btn-ai:not([hidden])');
  check((await txt(t.page, c1 + ' >> .btn-ai')).includes('念給 AI 聽'), '按鈕出現：念給 AI 聽');
  await t.page.click(c1 + ' >> .btn-ai');
  await t.page.waitForTimeout(300);
  check((await txt(t.page, c1 + ' >> .btn-ai')).includes('念完了'), '錄音中按鈕變「念完了」');
  await t.page.waitForSelector(c1 + ' >> .score', { timeout: 12000 });
  check(t.posts.length === 1 && t.posts[0].type === 'audio/wav', '送出一次 WAV');
  const b = t.posts[0].body;
  check(b.slice(0, 4).toString() === 'RIFF' && b.readUInt32LE(24) === 16000 && b.readUInt16LE(22) === 1, '16 kHz 單聲道');
  const secs = (b.length - 44) / 32000;
  check(secs > 0.8 && secs < 2.6, '前後的空白剪掉了，只送 ' + secs.toFixed(2) + ' 秒（念完停一下自動結束）');
  check((await txt(t.page, c1 + ' >> .pct')) === '100%', '念對 100%');
  check((await txt(t.page, c1 + ' >> .heard')).includes('念給 AI 聽'), '寫明是 AI 聽到的');
  check((await txt(t.page, c1 + ' >> .btn-ai')).includes('念給 AI 聽'), '按鈕恢復');
  check(await t.page.evaluate(() => JSON.parse(localStorage.getItem('enReadingPractice.aiAsr.v1')).n) === 1, '這台裝置今天用了 1 次');
  const best = await t.page.evaluate(() => JSON.parse(localStorage.getItem('enReadingPractice.v2') || '{}'));
  check(best.best && Object.values(best.best)[0] === 100, '朗讀成績照常記錄');
  await t.page.screenshot({ path: OUT + '/ai-asr-ok.png' });

  console.log('\n## 念錯一部分：標出沒念清楚的字');
  await t.ctx.close();
  t = await newPage(browser, { get: { ok: true, service: 'en-asr', ai: true }, post: { body: { ok: true, text: 'I like apple.' } } });
  await t.page.waitForSelector(c1 + ' >> .btn-ai:not([hidden])');
  await t.page.click(c1 + ' >> .btn-ai');
  await t.page.waitForSelector(c1 + ' >> .score', { timeout: 12000 });
  const marks = await t.page.$$eval('.card >> nth=0 >> .w', e => e.map(x => x.className.includes('bad') ? 'x' : 'o').join(''));
  check(marks === 'oooxx', 'apples 寬鬆算對（差一個字母），very much 標出來：' + marks);
  check((await txt(t.page, c1 + ' >> .miss-words')).includes('very'), '列出沒念到的字可以點來聽');
  await t.ctx.close();

  console.log('\n## 額度用完、裝置上限、還沒接上、網路錯誤');
  t = await newPage(browser, { get: { ok: true, service: 'en-asr', ai: true }, post: { status: 429, body: { ok: false, error: 'quota' } } });
  await t.page.waitForSelector(c1 + ' >> .btn-ai:not([hidden])');
  await t.page.click(c1 + ' >> .btn-ai');
  await t.page.waitForSelector(c1 + ' >> .msg:not([hidden])', { timeout: 12000 });
  check((await txt(t.page, c1 + ' >> .msg')).includes('額度用完'), '額度用完 → 溫和說明明天 8 點再用：' + (await txt(t.page, c1 + ' >> .msg')).split('\n')[0]);
  await t.page.click('.card >> nth=1 >> .btn-ai');
  await t.page.waitForTimeout(300);
  check(t.posts.length === 1 && (await txt(t.page, '.card >> nth=1 >> .msg')).includes('額度用完'), '再按不會再送（不浪費），直接說明');
  await t.ctx.close();

  t = await newPage(browser, { get: { ok: true, service: 'en-asr', ai: true }, post: { body: { ok: true, text: 'x' } } });
  await t.page.evaluate(() => { const d = new Date(); const s = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); localStorage.setItem('enReadingPractice.aiAsr.v1', JSON.stringify({ d: s, n: 60 })); });
  await t.page.waitForSelector(c1 + ' >> .btn-ai:not([hidden])');
  await t.page.click(c1 + ' >> .btn-ai');
  await t.page.waitForTimeout(300);
  check(t.posts.length === 0 && (await txt(t.page, c1 + ' >> .msg')).includes('明天再來'), '一台裝置一天 60 次上限');
  await t.ctx.close();

  t = await newPage(browser, { get: { ok: true, service: 'en-asr', ai: false } });
  await t.page.waitForSelector(c1 + ' >> .btn-ai:not([hidden])');
  await t.page.click(c1 + ' >> .btn-ai');
  await t.page.waitForTimeout(300);
  check((await txt(t.page, c1 + ' >> .msg')).includes('還沒有接上'), '還沒綁定 AI → 說明，先用「我來念」');
  await t.ctx.close();

  t = await newPage(browser, { get: { ok: true, service: 'en-asr', ai: true }, abort: true });
  await t.page.waitForSelector(c1 + ' >> .btn-ai:not([hidden])');
  await t.page.click(c1 + ' >> .btn-ai');
  await t.page.waitForSelector(c1 + ' >> .msg:not([hidden])', { timeout: 12000 });
  check((await txt(t.page, c1 + ' >> .msg')).includes('網路'), '網路錯誤 → 說明');
  await t.ctx.close();

  console.log('\n## 錄音中按「念完了」、換按別的按鈕');
  t = await newPage(browser, { get: { ok: true, service: 'en-asr', ai: true }, post: { body: { ok: true, text: 'Tom is my friend.' } } });
  await t.page.waitForSelector('.card >> nth=1 >> .btn-ai:not([hidden])');
  await t.page.click('.card >> nth=1 >> .btn-ai');
  await t.page.waitForTimeout(700);
  await t.page.click('.card >> nth=1 >> .btn-ai');
  await t.page.waitForSelector('.card >> nth=1 >> .score', { timeout: 8000 });
  check((await txt(t.page, '.card >> nth=1 >> .pct')) === '100%', '按「念完了」馬上送出');
  await t.page.click(c1 + ' >> .btn-ai');
  await t.page.waitForTimeout(300);
  await t.page.click(c1 + ' >> .btn-listen');
  await t.page.waitForTimeout(2500);
  check(t.posts.length === 1 && (await txt(t.page, c1 + ' >> .btn-ai')).includes('念給 AI 聽'), '錄音中按「聽示範」→ 取消錄音、不送出');
  check(!t.errs.length, '沒有程式錯誤 ' + t.errs.join(' | '));
  await t.ctx.close();

  console.log('\n## 版面');
  for (const size of [{ width: 320, height: 568 }, { width: 360, height: 640 }, { width: 1366, height: 768 }]) {
    t = await newPage(browser, { get: { ok: true, service: 'en-asr', ai: true } }, size);
    await t.page.waitForSelector(c1 + ' >> .btn-ai:not([hidden])');
    const g = await t.page.evaluate(() => {
      const card = document.querySelector('.card').getBoundingClientRect();
      const ai = document.querySelector('.card .btn-ai').getBoundingClientRect();
      const rec = document.querySelector('.card .btn-rec').getBoundingClientRect();
      return { inside: ai.left >= card.left - 1 && ai.right <= card.right + 1, below: ai.top >= rec.bottom - 1, h: ai.height, sw: document.documentElement.scrollWidth, w: innerWidth };
    });
    check(g.inside && g.below && g.h >= 44 && g.sw <= g.w, size.width + '×' + size.height + '：按鈕一整排在原本三個下面、高 ' + Math.round(g.h) + 'px、不超出畫面');
    if (size.width === 360) await t.page.screenshot({ path: OUT + '/ai-asr-360.png' });
    await t.ctx.close();
  }
  await browser.close();

  console.log('\n## 沒有聲音');
  const b2 = await launch(quiet);
  t = await newPage(b2, { get: { ok: true, service: 'en-asr', ai: true }, post: { body: { ok: true, text: 'Thank you.' } } });
  await t.page.waitForSelector(c1 + ' >> .btn-ai:not([hidden])');
  await t.page.click(c1 + ' >> .btn-ai');
  await t.page.waitForSelector(c1 + ' >> .msg:not([hidden])', { timeout: 12000 });
  check(t.posts.length === 0 && (await txt(t.page, c1 + ' >> .msg')).includes('沒有聽到聲音'), '沒聲音 → 不送給 AI（省額度），提醒大聲一點');
  await b2.close();
}

(async () => {
  try { await nodePart(); } catch (e) { bad++; console.log('  ✘ Node 部分出錯', e); }
  try { await browserPart(); } catch (e) { bad++; console.log('  ✘ 瀏覽器部分出錯', e); }
  console.log('\n通過 ' + ok + '，失敗 ' + bad);
  if (bad) process.exit(1);
})();
