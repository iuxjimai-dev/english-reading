#!/usr/bin/env node
// 自動化測試：開一個本機網站伺服器，逐一執行 tests/suites/ 裡的測試，最後列出總表。
// 用法：node tests/run.js            （全部）
//       node tests/run.js exam vocab （檔名包含這些字的測試）
//       node tests/run.js -j3        （同時跑 3 組，比較快；預設一組一組跑）
// 需要：Node 18 以上、Playwright（雲端環境已預先安裝，NODE_PATH 指到全域套件）
// 有些測試會用到老師公開試算表的真實分頁（只讀），先執行 node tests/fetch-real-data.js 下載到 tests/.realdata/
'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const ROOT = path.resolve(__dirname, '..');
const SUITES = path.join(__dirname, 'suites');
const OUT = path.join(__dirname, 'output');
const REALDATA = path.join(__dirname, '.realdata');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.mp3': 'audio/mpeg', '.md': 'text/plain; charset=utf-8' };

function serve() {
  return new Promise(resolve => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(ROOT, p);
      if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404, { 'content-type': 'text/html' }); return res.end('not found'); }
        res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
        res.end(req.method === 'HEAD' ? undefined : buf);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

function runSuite(file, base) {
  return new Promise(resolve => {
    const t0 = Date.now();
    const child = spawn(process.execPath, [path.join(SUITES, file)], {
      env: Object.assign({}, process.env, { BASE: base, OUT, REALDATA }), stdio: ['ignore', 'pipe', 'pipe']
    });
    let log = '';
    child.stdout.on('data', d => { log += d; });
    child.stderr.on('data', d => { log += d; });
    const timer = setTimeout(() => { log += '\n（逾時，停止）'; child.kill('SIGKILL'); }, 15 * 60 * 1000);
    child.on('close', code => {
      clearTimeout(timer);
      const m = log.match(/通過\s*(\d+)\s*，\s*失敗\s*(\d+)\s*$/m) || [];
      fs.writeFileSync(path.join(OUT, file.replace(/\.js$/, '.log')), log);
      resolve({ file, code, ok: +m[1] || 0, bad: m[2] != null ? +m[2] : null, sec: Math.round((Date.now() - t0) / 1000), log });
    });
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const args = process.argv.slice(2), jobs = Math.max(1, +(args.filter(a => /^-j\d+$/.test(a))[0] || '-j1').slice(2));
  const want = args.filter(a => !/^-j\d+$/.test(a));
  const files = fs.readdirSync(SUITES).filter(f => f.endsWith('.js')).filter(f => !want.length || want.some(w => f.includes(w))).sort();
  const srv = await serve();
  const base = 'http://127.0.0.1:' + srv.address().port + '/';
  console.log('網站：' + base + '　截圖和紀錄：tests/output/\n');
  const rows = [];
  const queue = files.slice(), worker = async () => { while (queue.length) await one(queue.shift()); };
  async function one(f) {
    const r = await runSuite(f, base);
    const fine = r.bad === 0 && (r.code === 0 || r.code === null);
    console.log((fine ? '✔ ' : '✘ ') + f.padEnd(40) + ' 通過 ' + r.ok + '，失敗 ' + (r.bad == null ? '?（沒有跑完）' : r.bad) + '（' + r.sec + ' 秒）');
    if (!fine) r.log.split('\n').filter(l => /✘|Error|錯誤|例外/.test(l)).slice(0, 8).forEach(l => console.log('     ' + l.trim()));
    rows.push(r);
  }
  await Promise.all(Array.from({ length: jobs }, worker));
  srv.close();
  const failed = rows.filter(r => !(r.bad === 0 && (r.code === 0 || r.code === null)));
  console.log('\n合計：' + rows.length + ' 組，通過 ' + rows.reduce((a, r) => a + r.ok, 0) + ' 項，' + (failed.length ? failed.length + ' 組有問題' : '全部通過'));
  process.exit(failed.length ? 1 : 0);
})();
