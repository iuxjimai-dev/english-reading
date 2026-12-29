// 依遊戲裡實際用到的字，把字型縮小：node tools/font-subset.mjs 字型.ttf
// 需要 fonttools（pip install fonttools brotli）。改了文字、發現有字變成別的字型時再跑一次就好。
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), src = process.argv[2]; if (!src) { console.log('用法：node tools/font-subset.mjs Huninn.ttf'); process.exit(1); }
const set = new Set(); const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.(js|html|css)$/.test(f)) for (const c of fs.readFileSync(p, 'utf8')) if (c > ' ') set.add(c); } }; walk(path.join(root, 'src'));
for (let i = 32; i < 127; i++) set.add(String.fromCharCode(i)); for (const c of '的一是不了人我在有他這為之大來以個中上們小寶妹弟兒媽爸爺奶姐哥心愛星月日花草樹雲雨風雪春夏秋冬紅橙黃綠藍紫粉白黑金銀糖果餅蛋糕甜香美樂喜歡夢幻快幸福可愛貓狗兔熊鼠鳥魚虎龍象猴羊馬牛豬家店屋館坊舖廚房餐廳食堂咖啡茶點心麵包冰品妮娜莉琪琳玲芳婷雅晴欣怡佳宜安恩希米亞露莎艾波多豆丁嘟咕嚕球圓胖軟綿特製超級無敵祕密魔法公主王子皇冠寶石彩虹太陽') set.add(c);
const txt = path.join(root, 'dist/.chars.txt'); fs.mkdirSync(path.dirname(txt), { recursive: true }); fs.writeFileSync(txt, [...set].join('')); const out = path.join(root, 'assets/huninn-subset.woff2');
execFileSync(process.env.PYFTSUBSET || 'pyftsubset', [src, '--text-file=' + txt, '--output-file=' + out, '--flavor=woff2', '--layout-features=*', '--no-hinting', '--desubroutinize'], { stdio: 'inherit' }); fs.unlinkSync(txt); console.log(`${set.size} 個字，${Math.round(fs.statSync(out).size / 1024)} KB`);
