// 把 Alfa Slab One 的 A–Z 轉成：
//   src/shared/letters.js        碰撞用的方塊（伺服器、瀏覽器共用）
//   src/client/render/glyphs.js  立體字用的輪廓
// 字型或格子大小有改才需要重跑：node tools/bake-letters.mjs
import fs from 'node:fs';
import * as ot from 'opentype.js';
const opentype = ot.default ?? ot;
const buf = fs.readFileSync(new URL('../node_modules/@fontsource/alfa-slab-one/files/alfa-slab-one-latin-400-normal.woff', import.meta.url));
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const cap = (() => { const b = font.charToGlyph('H').getBoundingBox(); return b.y2; })();
const N = 11; // 每個字高切幾格
const r3 = v => Math.round(v * 1000) / 1000;
const boxes = {}, glyphs = {};

function flatten(cmds) { // 轉成多邊形
  const polys = []; let cur = [], x = 0, y = 0;
  for (const c of cmds) {
    if (c.type === 'M') { cur = [[c.x, c.y]]; polys.push(cur); }
    else if (c.type === 'L') cur.push([c.x, c.y]);
    else if (c.type === 'Q') for (let i = 1; i <= 6; i++) { const t = i / 6, u = 1 - t; cur.push([u * u * x + 2 * u * t * c.x1 + t * t * c.x, u * u * y + 2 * u * t * c.y1 + t * t * c.y]); }
    else if (c.type === 'C') for (let i = 1; i <= 8; i++) { const t = i / 8, u = 1 - t; cur.push([u ** 3 * x + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t ** 3 * c.x, u ** 3 * y + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t ** 3 * c.y]); }
    if (c.type !== 'Z') { x = c.x; y = c.y; }
  }
  return polys;
}
const inside = (polys, px, py) => { let w = 0; for (const p of polys) for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, yi] = p[i], [xj, yj] = p[j]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) w += yi > yj ? 1 : -1; } return w !== 0; };

for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
  const g = font.charToGlyph(ch), bb = g.getBoundingBox();
  const cx = (bb.x1 + bb.x2) / 2;
  const base = Math.max(0, 0);
  const cmds = g.path.commands.map(c => { const o = { type: c.type }; for (const k of ['x', 'x1', 'x2']) if (k in c) o[k] = r3((c[k] - cx) / cap); for (const k of ['y', 'y1', 'y2']) if (k in c) o[k] = r3((c[k] - base) / cap); return o; });
  glyphs[ch] = cmds.map(c => c.type === 'Z' ? 'Z' : [c.type, ...(c.type === 'C' ? [c.x1, c.y1, c.x2, c.y2] : c.type === 'Q' ? [c.x1, c.y1] : []), c.x, c.y].join(' ')).join(' ');
  const polys = flatten(cmds), w = (bb.x2 - bb.x1) / cap, nx = Math.max(3, Math.round(w * N)), dx = w / nx, dy = 1 / N;
  const grid = Array.from({ length: N }, (_, r) => Array.from({ length: nx }, (_, c) => { let hit = 0; for (const fx of [.2, .5, .8]) for (const fy of [.2, .5, .8]) if (inside(polys, -w / 2 + (c + fx) * dx, (r + fy) * dy)) hit++; return hit >= 4; }));
  const out = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < nx; c++) if (grid[r][c]) {
    let c2 = c; while (c2 + 1 < nx && grid[r][c2 + 1]) c2++;
    let r2 = r; grow: while (r2 + 1 < N) { for (let k = c; k <= c2; k++) if (!grid[r2 + 1][k]) break grow; r2++; }
    for (let a = r; a <= r2; a++) for (let b = c; b <= c2; b++) grid[a][b] = false;
    out.push([-w / 2 + c * dx, r * dy, -w / 2 + (c2 + 1) * dx, (r2 + 1) * dy].map(r3));
  }
  boxes[ch] = { w: r3(w), b: out };
}
fs.writeFileSync(new URL('../src/shared/letters.js', import.meta.url), '// 由 tools/bake-letters.mjs 產生，請勿手動修改。字高＝1、x 置中。\nexport const LETTER_BOXES = ' + JSON.stringify(boxes) + ';\n');
fs.mkdirSync(new URL('../src/client/render/', import.meta.url), { recursive: true });
fs.writeFileSync(new URL('../src/client/render/glyphs.js', import.meta.url), '// 由 tools/bake-letters.mjs 產生（Alfa Slab One，SIL OFL 1.1）。\nexport const GLYPHS = ' + JSON.stringify(glyphs) + ';\n');
console.log(Object.entries(boxes).map(([k, v]) => k + ':' + v.b.length + '/' + v.w).join(' '));
