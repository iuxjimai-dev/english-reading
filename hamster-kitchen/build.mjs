// 打包：src → dist（index.html＋game.js）以及單一檔案版 dist/hamster-kitchen-standalone.html
import * as esbuild from 'esbuild';
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http';
const root = path.dirname(new URL(import.meta.url).pathname), out = path.join(root, 'dist'), dev = process.argv.includes('--serve'), entry = process.argv.find((a) => a.startsWith('--entry='))?.slice(8);
fs.mkdirSync(out, { recursive: true });
const V = JSON.parse(fs.readFileSync(path.join(root, 'package.json'))).version;
const r = await esbuild.build({ entryPoints: [path.join(root, 'src', entry || 'main.js')], bundle: true, format: 'iife', minify: !dev && !entry, target: ['es2021', 'safari15', 'chrome90'], write: false, legalComments: 'none', define: { __VER__: JSON.stringify(V) }, logLevel: 'warning' });
const js = r.outputFiles[0].text, css = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8'), fontF = path.join(root, 'assets/huninn-subset.woff2'), font = fs.existsSync(fontF) ? `@font-face{font-family:Huninn;src:url(data:font/woff2;base64,${fs.readFileSync(fontF).toString('base64')}) format("woff2");font-display:swap}` : '';
const html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8').replace('/*STYLE*/', () => font + css);
if (entry) { fs.writeFileSync(path.join(out, 'dev.html'), html.replace('<!--SCRIPT-->', () => `<script>${js.replace(/<\/script/g, '<\\/script')}</script>`)); console.log('dev', (js.length / 1024) | 0, 'KB'); process.exit(0); }
fs.writeFileSync(path.join(out, 'game.js'), js);
fs.writeFileSync(path.join(out, 'index.html'), html.replace('<!--SCRIPT-->', `<script src="./game.js?v=${V}-${Date.now().toString(36)}"></script>`));
fs.writeFileSync(path.join(out, 'hamster-kitchen-standalone.html'), html.replace('<!--SCRIPT-->', () => `<script>${js.replace(/<\/script/g, '<\\/script')}</script>`));
if (fs.existsSync(path.join(root, 'public'))) fs.cpSync(path.join(root, 'public'), out, { recursive: true });
console.log(`打包完成 game.js ${(js.length / 1024) | 0} KB，單檔 ${(fs.statSync(path.join(out, 'hamster-kitchen-standalone.html')).size / 1024) | 0} KB`);
if (dev) http.createServer((q, s) => { const f = path.join(out, decodeURI(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(out) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json' }[path.extname(f)] || 'application/octet-stream' }); s.end(fs.readFileSync(f)); }).listen(8123, () => console.log('http://localhost:8123'));
