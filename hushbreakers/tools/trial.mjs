// 產生「單機試玩版」：放在任何靜態空間都能玩（沒有登入、沒有多人）。用法：npm run build && node tools/trial.mjs → dist-trial/
// 唯一的平台差異：首頁多一個 claude.ai 頁面用的 <meta name="claude:search">，放到別的地方不影響。
import { cpSync, rmSync, readFileSync, readdirSync, writeFileSync } from 'fs';
const R = new URL('..', import.meta.url).pathname, D = R + 'dist-trial/'; rmSync(D, { recursive: true, force: true }); cpSync(R + 'dist', D, { recursive: true }); rmSync(D + '_headers', { force: true });
const pics = {}; for (const n of readdirSync(D + 'pic')) pics[n.replace('.svg', '')] = readFileSync(D + 'pic/' + n, 'utf8'); rmSync(D + 'pic', { recursive: true }); writeFileSync(D + 'pics.js', 'window.HB_PICS = {\n' + Object.entries(pics).map(([k, v]) => JSON.stringify(k) + ': ' + JSON.stringify(v)).join(',\n') + '\n};\n'); const tag = '<script async src="./pics.js"></script>\n</head>'; writeFileSync(D + 'teacher.html', readFileSync(D + 'teacher.html', 'utf8').replace('</head>', tag));
const f = D + 'index.html', h = readFileSync(f, 'utf8'), about = '國中英文單字的 3D 第一人稱競技遊戲。答對英文題目才有子彈、護盾和聲音，不答題就會被寂靜吞噬。這是單人試玩版，可以跟電腦對手對戰、做新手訓練，也能打開教師後台試用題庫匯入。畫面是夕陽雲海上的巨大黑膠唱片。';
writeFileSync(f, h.replace('</title>', `</title>\n<meta name="claude:search" content="${about}">`).replace('</head>', tag)); console.log('dist-trial/ 完成');
