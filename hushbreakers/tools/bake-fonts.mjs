// 產生網站用的字型：標題字（Dela Gothic One）只留畫面用到的字，檔案才小。
// 改了畫面文字、出現缺字時重新執行：node tools/bake-fonts.mjs
import fs from 'node:fs'; import path from 'node:path';
import * as otNS from 'opentype.js'; import subsetFont from 'subset-font';
const ot = otNS.default ?? otNS, FS = 'node_modules/@fontsource/', out = 'src/client/ui/fonts/'; fs.mkdirSync(out, { recursive: true });
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? walk(path.join(d, f.name)) : [path.join(d, f.name)]);
const src = ['index.html', 'teacher.html', ...walk('src/client'), ...walk('src/teacher'), 'src/shared/config.js'].filter(f => /\.(js|html)$/.test(f) && fs.existsSync(f)).map(f => fs.readFileSync(f, 'utf8')).join('');
const want = new Set([...src].filter(c => /[\u3000-\u9fff\uff00-\uffef]/.test(c))); for (let i = 32; i < 127; i++) want.add(String.fromCharCode(i)); for (const c of '×％～·—…') want.add(c);
const dir = FS + 'dela-gothic-one/files/', got = new Map(); let upm = 1000, asc = 880, desc = -120;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.woff'))) { const b = fs.readFileSync(dir + f); let ft; try { ft = ot.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); } catch { continue; } upm = ft.unitsPerEm; asc = ft.ascender; desc = ft.descender; for (const c of want) if (!got.has(c) && ft.charToGlyphIndex(c) > 0) got.set(c, ft.charToGlyph(c)); }
const miss = [...want].filter(c => !got.has(c)); if (miss.length) console.log('標題字型沒有這些字（會用系統字型顯示）：', miss.join(''));
const glyphs = [new ot.Glyph({ name: '.notdef', unicode: 0, advanceWidth: upm, path: new ot.Path() }), ...[...got].map(([c, g]) => { const p = new ot.Path(); p.commands = g.path.commands; return new ot.Glyph({ name: 'u' + c.codePointAt(0).toString(16), unicode: c.codePointAt(0), advanceWidth: g.advanceWidth, path: p }); })];
const font = new ot.Font({ familyName: 'HB Display', styleName: 'Regular', unitsPerEm: upm, ascender: asc, descender: desc, glyphs });
const woff2 = await subsetFont(Buffer.from(font.toArrayBuffer()), [...got.keys()].join(''), { targetFormat: 'woff2' }); fs.writeFileSync(out + 'display.woff2', woff2);
const faces = [['HB Display', 400, 'display.woff2']];
fs.copyFileSync(FS + 'alfa-slab-one/files/alfa-slab-one-latin-400-normal.woff2', out + 'slab.woff2'); faces.push(['Alfa Slab One', 400, 'slab.woff2']);
for (const w of [400, 600, 700]) { fs.copyFileSync(FS + `lexend/files/lexend-latin-${w}-normal.woff2`, out + `lexend-${w}.woff2`); faces.push(['Lexend', w, `lexend-${w}.woff2`]); }
fs.writeFileSync('src/client/ui/fonts.css', faces.map(([n, w, f]) => `@font-face{font-family:"${n}";font-weight:${w};font-display:swap;src:url(./fonts/${f}) format("woff2")}`).join('\n') + '\n');
console.log(got.size + ' 個字', Math.round(woff2.length / 1024) + ' KB');
