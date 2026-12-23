// 看圖題用的圖示：Fluent Emoji Flat（Microsoft，MIT）。輸出 public/pic/*.svg 與 src/shared/pics.js
import fs from 'node:fs';
const root = new URL('..', import.meta.url), src = new URL('node_modules/@lobehub/fluent-emoji-flat/assets/', root), dst = new URL('public/pic/', root);
fs.rmSync(dst, { recursive: true, force: true }); fs.mkdirSync(dst, { recursive: true });
const map = {}, miss = []; let bytes = 0;
for (const e of fs.readFileSync(new URL('tools/pics.txt', root), 'utf8').split(/[|\n]/).filter(Boolean)) {
  const m = /^(.*) (\S+)$/.exec(e.trim()), cps = [...m[2]].map(c => c.codePointAt(0).toString(16).padStart(4, '0'));
  const f = [cps.join('-'), cps.filter(c => c !== 'fe0f').join('-'), cps.concat('fe0f').join('-')].find(n => fs.existsSync(new URL(n + '.svg', src)));
  if (!f) { miss.push(e); continue; } const code = f.replace(/-fe0f/g, ''); map[m[1].toLowerCase()] = code; const s = fs.readFileSync(new URL(f + '.svg', src)); fs.writeFileSync(new URL(code + '.svg', dst), s); bytes += s.length;
}
fs.writeFileSync(new URL('src/shared/pics.js', root), `// 由 tools/bake-pics.mjs 產生。英文單字 → 圖示檔名（public/pic/）
export const PICS = ${JSON.stringify(map)};
export const picOf = en => PICS[String(en || '').toLowerCase().trim()] || '';
`);
console.log(Object.keys(map).length, 'words', fs.readdirSync(dst).length, 'files', (bytes / 1024).toFixed(0) + 'KB', 'missing:', miss.join(' , '));
