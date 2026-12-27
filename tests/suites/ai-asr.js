// AI 幫忙聽（測試中）：functions/api/asr.js（Node，假的 Workers AI）＋朗讀頁「我來念」在手機不支援語音辨識時改用 AI（Playwright，假的麥克風和 /api/asr）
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
  r = await F.onRequestOptions({ request: new Request('https://english-hub-preview.pages.dev/api/asr', { method: 'OPTIONS', headers: { Origin: 'https://iuxjimai-dev.github.io' } }) });
  check(r.status === 204 && r.headers.get('access-control-allow-origin') === 'https://iuxjimai-dev.github.io' && /POST/.test(r.headers.get('access-control-allow-methods')) && /Content-Type/.test(r.headers.get('access-control-allow-headers')), '正式網站跨網域送錄音的預檢（OPTIONS）可以通過');
  r = await F.onRequestOptions({ request: new Request('https://english-hub-preview.pages.dev/api/asr', { method: 'OPTIONS', headers: { Origin: 'https://evil.example.com' } }) });
  check(r.status === 403, '別的網站的預檢不通過');
  r = await F.onRequestGet({ request: new Request('https://english-hub-preview.pages.dev/api/asr', { headers: { Origin: 'https://iuxjimai-dev.github.io' } }), env });
  check(r.headers.get('access-control-allow-origin') === 'https://iuxjimai-dev.github.io', '正式網站讀得到 GET 的回答（CORS）');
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

// sr：'none'＝手機沒有語音辨識（像 LINE 內建瀏覽器）、'ok'＝內建辨識正常（回 window.__say 的文字）、'broken'＝內建辨識回 service-not-allowed
async function newPage(browser, api, opts) {
  opts = opts || {};
  const ctx = await browser.newContext(opts.size ? { viewport: opts.size } : { ...devices['Pixel 7'] });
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
  const posts = [], gets = [];
  await ctx.route('**/api/asr', async route => {
    const rq = route.request();
    if (rq.method() === 'GET') { gets.push(1); return api && api.get ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(api.get) }) : route.fulfill({ status: 404, body: 'nf' }); }
    const body = rq.postDataBuffer();
    posts.push({ type: rq.headers()['content-type'], body });
    if (!api || api.abort) return route.abort();
    const ans = typeof api.post === 'function' ? api.post(posts.length) : api.post;
    route.fulfill({ status: ans.status || 200, contentType: 'application/json', body: JSON.stringify(ans.body) });
  });
  await ctx.addInitScript((sr) => {
    const ss = window.speechSynthesis;
    if (ss) { ss.speak = function (u) { setTimeout(() => { u.onend && u.onend(); }, 50); }; ss.cancel = function () {}; }
    window.__say = []; window.__srStarts = 0;
    if (sr === 'none') { try { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; } catch (e) {} window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; return; }
    class FakeSR {
      start() {
        window.__srStarts++;
        setTimeout(() => {
          if (sr === 'broken') this.onerror && this.onerror({ error: 'service-not-allowed' });
          else { const t = window.__say.shift(); if (t) this.onresult && this.onresult({ results: [Object.assign([{ transcript: t }], { isFinal: true })] }); else this.onerror && this.onerror({ error: 'no-speech' }); }
          setTimeout(() => this.onend && this.onend(), 20);
        }, 40);
      }
      stop() {} abort() {}
    }
    window.SpeechRecognition = FakeSR; window.webkitSpeechRecognition = FakeSR;
  }, opts.sr || 'none');
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.goto(B + '?sheet=' + SID + '&tab=七上&lesson=L1' + (opts.daily ? '' : ''));
  await page.waitForSelector('.card');
  await page.waitForTimeout(400);
  return { ctx, page, posts, gets, errs };
}
const txt = (page, s) => page.$eval(s, e => e.innerText).catch(() => null);
const c1 = '.card >> nth=0';
const AI_ON = { ok: true, service: 'en-asr', ai: true, maxSeconds: 15 };

async function browserPart() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aiasr-'));
  const speech = path.join(dir, 'speech.wav'), quiet = path.join(dir, 'quiet.wav');
  fs.writeFileSync(speech, makeWav(48000, 1.2, true, 4));
  fs.writeFileSync(quiet, makeWav(48000, 1, false, 4));
  // 沒有 Playwright 內建的 Chromium 時，可以用環境變數 CHROME_PATH 指定別的 Chromium
  const extra = process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {};
  const launch = (file) => chromium.launch(Object.assign({ args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + file, '--autoplay-policy=no-user-gesture-required'] }, extra));
  const browser = await launch(speech);

  console.log('\n## 內建辨識正常：照舊，不用 AI');
  let t = await newPage(browser, { get: AI_ON, post: { body: { ok: true, text: 'x' } } }, { sr: 'ok' });
  check(!(await t.page.$('.btn-ai')), '沒有另外的「念給 AI 聽」按鈕');
  check((await t.page.$$('.card .btn-rec')).length === 2, '原本的三個按鈕都在');
  await t.page.evaluate(() => window.__say.push('I like apples very much.'));
  await t.page.click(c1 + ' >> .btn-speak');
  await t.page.waitForSelector(c1 + ' >> .score', { timeout: 8000 });
  check((await txt(t.page, c1 + ' >> .pct')) === '100%' && await t.page.evaluate(() => window.__srStarts) === 1, '「我來念」用內建辨識，100%');
  check(t.posts.length === 0 && t.gets.length === 0, '完全沒有呼叫 AI（不花額度，也不多問一次）');
  check((await txt(t.page, c1 + ' >> .heard')).startsWith('🤖'), '顯示原本的「🤖 AI 聽到的是」');
  await t.ctx.close();

  console.log('\n## 手機沒有語音辨識、網站也沒有 AI（像 GitHub Pages 從 LINE 打開）');
  t = await newPage(browser, null, { sr: 'none' });
  check(!!(await t.page.$('#notice-sr')), '上方照舊提醒「不支援語音辨識」');
  await t.page.click(c1 + ' >> .btn-speak');
  await t.page.waitForTimeout(300);
  check((await txt(t.page, c1 + ' >> .msg')).includes('不支援語音辨識') && t.posts.length === 0, '按「我來念」照舊說不支援');
  await t.ctx.close();

  console.log('\n## 手機沒有語音辨識 → 「我來念」改用 AI 聽');
  t = await newPage(browser, { get: AI_ON, post: { body: { ok: true, text: 'I like apples very much.' } } }, { sr: 'none' });
  check(!(await t.page.$('#notice-sr')), '網站有 AI 時，不顯示「不支援語音辨識」的提醒');
  await t.page.click(c1 + ' >> .btn-speak');
  await t.page.waitForTimeout(300);
  check((await txt(t.page, c1 + ' >> .btn-speak')).includes('念完了'), '錄音中按鈕變「念完了」');
  await t.page.waitForSelector(c1 + ' >> .score', { timeout: 12000 });
  check(t.posts.length === 1 && t.posts[0].type === 'audio/wav', '送出一次 WAV');
  const b = t.posts[0].body;
  check(b.slice(0, 4).toString() === 'RIFF' && b.readUInt32LE(24) === 16000 && b.readUInt16LE(22) === 1, '16 kHz 單聲道');
  const secs = (b.length - 44) / 32000;
  check(secs > 0.8 && secs < 2.6, '前後的空白剪掉了，只送 ' + secs.toFixed(2) + ' 秒（念完停一下自動結束）');
  check((await txt(t.page, c1 + ' >> .pct')) === '100%', '念對 100%');
  check((await txt(t.page, c1 + ' >> .heard')).startsWith('☁️'), '「☁️ AI 聽到的是」看得出是 AI 聽的');
  check((await txt(t.page, c1 + ' >> .btn-speak')).includes('我來念'), '按鈕恢復「我來念」');
  check(await t.page.evaluate(() => JSON.parse(localStorage.getItem('enReadingPractice.aiAsr.v1')).n) === 1, '這台裝置今天用了 1 次');
  const best = await t.page.evaluate(() => JSON.parse(localStorage.getItem('enReadingPractice.v2') || '{}'));
  check(best.best && Object.values(best.best)[0] === 100, '朗讀成績照常記錄');
  await t.page.screenshot({ path: OUT + '/ai-asr-ok.png' });
  await t.ctx.close();

  console.log('\n## 念錯一部分：標出沒念清楚的字');
  t = await newPage(browser, { get: AI_ON, post: { body: { ok: true, text: 'I like apple.' } } }, { sr: 'none' });
  await t.page.click(c1 + ' >> .btn-speak');
  await t.page.waitForSelector(c1 + ' >> .score', { timeout: 12000 });
  const marks = await t.page.$$eval('.card >> nth=0 >> .w', e => e.map(x => x.className.includes('bad') ? 'x' : 'o').join(''));
  check(marks === 'oooxx', 'apples 寬鬆算對（差一個字母），very much 標出來：' + marks);
  check((await txt(t.page, c1 + ' >> .miss-words')).includes('very'), '列出沒念到的字可以點來聽');
  await t.ctx.close();

  console.log('\n## 內建辨識壞掉（service-not-allowed）→ 換成 AI');
  t = await newPage(browser, { get: AI_ON, post: { body: { ok: true, text: 'Tom is my friend.' } } }, { sr: 'broken' });
  check(t.gets.length === 0, '一開始不問 AI（內建辨識看起來有）');
  await t.page.click('.card >> nth=1 >> .btn-speak');
  await t.page.waitForSelector('.card >> nth=1 >> .msg:not([hidden])', { timeout: 5000 });
  check((await txt(t.page, '.card >> nth=1 >> .msg')).includes('已經換成 AI'), '說明已經換成 AI，請再按一次');
  await t.page.click('.card >> nth=1 >> .btn-speak');
  await t.page.waitForSelector('.card >> nth=1 >> .score', { timeout: 12000 });
  check((await txt(t.page, '.card >> nth=1 >> .pct')) === '100%' && t.posts.length === 1, '再按一次就由 AI 聽，100%');
  check(await t.page.evaluate(() => window.__srStarts) === 1, '之後不再試內建辨識');
  await t.ctx.close();

  t = await newPage(browser, null, { sr: 'broken' });
  await t.page.click(c1 + ' >> .btn-speak');
  await t.page.waitForSelector(c1 + ' >> .msg:not([hidden])', { timeout: 5000 });
  check((await txt(t.page, c1 + ' >> .msg')).includes('語音辨識沒有開啟') && t.posts.length === 0, '網站沒有 AI 時，照舊顯示原本的說明');
  await t.ctx.close();

  console.log('\n## 額度用完、裝置上限、網路錯誤、取消');
  t = await newPage(browser, { get: AI_ON, post: { status: 429, body: { ok: false, error: 'quota' } } }, { sr: 'none' });
  await t.page.click(c1 + ' >> .btn-speak');
  await t.page.waitForSelector(c1 + ' >> .msg:not([hidden])', { timeout: 12000 });
  const qm = await txt(t.page, c1 + ' >> .msg');
  check(qm.includes('額度用完') && qm.includes('聽示範'), '額度用完 → 明天 8 點再用，先聽示範跟著念：' + qm.split('\n')[0]);
  await t.page.click('.card >> nth=1 >> .btn-speak');
  await t.page.waitForTimeout(300);
  check(t.posts.length === 1 && (await txt(t.page, '.card >> nth=1 >> .msg')).includes('額度用完'), '再按不會再送（不浪費），直接說明');
  await t.ctx.close();

  t = await newPage(browser, { get: AI_ON, post: { body: { ok: true, text: 'x' } } }, { sr: 'none' });
  await t.page.evaluate(() => { const d = new Date(); const s = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); localStorage.setItem('enReadingPractice.aiAsr.v1', JSON.stringify({ d: s, n: 60 })); });
  await t.page.click(c1 + ' >> .btn-speak');
  await t.page.waitForTimeout(300);
  check(t.posts.length === 0 && (await txt(t.page, c1 + ' >> .msg')).includes('明天再來'), '一台裝置一天 60 次上限');
  await t.ctx.close();

  t = await newPage(browser, { get: AI_ON, abort: true }, { sr: 'none' });
  await t.page.click(c1 + ' >> .btn-speak');
  await t.page.waitForSelector(c1 + ' >> .msg:not([hidden])', { timeout: 12000 });
  check((await txt(t.page, c1 + ' >> .msg')).includes('網路'), '網路錯誤 → 說明');
  await t.ctx.close();

  t = await newPage(browser, { get: AI_ON, post: { body: { ok: true, text: 'Tom is my friend.' } } }, { sr: 'none' });
  await t.page.click('.card >> nth=1 >> .btn-speak');
  await t.page.waitForTimeout(700);
  await t.page.click('.card >> nth=1 >> .btn-speak');
  await t.page.waitForSelector('.card >> nth=1 >> .score', { timeout: 8000 });
  check((await txt(t.page, '.card >> nth=1 >> .pct')) === '100%', '錄音中按「念完了」馬上送出');
  await t.page.click(c1 + ' >> .btn-speak');
  await t.page.waitForTimeout(300);
  await t.page.click(c1 + ' >> .btn-listen');
  await t.page.waitForTimeout(2500);
  check(t.posts.length === 1 && (await txt(t.page, c1 + ' >> .btn-speak')).includes('我來念'), '錄音中按「聽示範」→ 取消錄音、不送出');
  check(!t.errs.length, '沒有程式錯誤 ' + t.errs.join(' | '));
  await t.ctx.close();
  await browser.close();

  console.log('\n## 沒有聲音');
  const b2 = await launch(quiet);
  t = await newPage(b2, { get: AI_ON, post: { body: { ok: true, text: 'Thank you.' } } }, { sr: 'none' });
  await t.page.click(c1 + ' >> .btn-speak');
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
