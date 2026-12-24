// 新手訓練：一次只教一件事、一次只出現一個東西，做到才往下。用真正的對戰規則，只是對手不會動。
import { LocalHost } from './hosts.js'; import { clearSpot, raycast } from '../shared/arena.js';
export function tutorialHost(items, me, settings) { const h = new LocalHost({ settings: { ...settings, mode: 'ffa', difficulty: 'easy', bots: 1, win: 'time', minutes: 10, types: ['en2zh', 'pic', 'zh2en'] }, items, me, tutorial: true, countdown: .6 }); const M = h.M, p = M.byId.get('me'), d = M.players.find(x => x.bot); p.free = true; p.voice = 100; d.ai.dummy = true; d.free = true; d.name = '木偶'; M.emit('roster', { list: M.roster() }); return h; }
export function tutorial(game, hud, touch, done) {
  const M = game.host.M, p = M.byId.get('me'), d = M.players.find(x => x.bot), I = game.I; let k = -1, t = 0, x0 = 0, z0 = 0, n0 = 0, turn = 0, last = 0, wait = 0; const K = (a, b) => touch ? b : a;
  // 木偶一定要放在看得見、打得到的地方；太久沒打中（例如玩家走到別處被擋住）就重新放
  let put = 0; const near = R => { const s = clearSpot(M.A, p.b, p.yaw, R) || clearSpot(M.A, { x: p.b.x, y: 0, z: p.b.z }, p.yaw); put = t; if (!s) return; d.b.x = s.x; d.b.z = s.z; d.b.y = s.y; d.yaw = Math.atan2(s.x - p.b.x, s.z - p.b.z); d.tp++; };
  // [標題, 說明, 做到了嗎, 開始時做什麼, 要發亮的東西]。前兩步不出題，一次只學一件事
  const S = [
    ['先看看四周', K('移動滑鼠。', '右手拇指在畫面右邊滑動。'), () => { turn += Math.abs(I.yaw - last); last = I.yaw; return turn > 1.6; }, () => { last = I.yaw; game.lockQ = true; near([13, 11, 14, 9]); }, ''],
    ['走向木偶', K('按 <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> 走路。', '左手拇指在左下角按住，往前推。'), () => Math.hypot(p.b.x - x0, p.b.z - z0) > 5 || Math.hypot(p.b.x - d.b.x, p.b.z - d.b.z) < 6, () => { x0 = p.b.x; z0 = p.b.z; if (Math.hypot(p.b.x - d.b.x, p.b.z - d.b.z) < 9) near([13, 11, 14, 9]); }, '#stick'],
    ['裝子彈', K('單字就是子彈。按 <kbd>1</kbd> 到 <kbd>4</kbd>，答對 3 題裝滿。', '單字就是子彈。點答案，答對 3 題裝滿。'), () => p.belt.length >= 3, () => { game.lockQ = false; p.belt = []; }, '#opts'],
    ['打散木偶', K('準心對著它，按住滑鼠左鍵。', game.prefs.auto ? '準心對著它，就會自動發射。' : '準心對著它，按住發射鍵。'), () => p.st.elims > n0, () => { n0 = p.st.elims; near(); }, '#tFire'],
    ['聲量會流失', K('下方這條聲波', '左上角的聲波') + '變低會變弱，答對就補回來。', () => p.voice > 55 && p.st.ok > n0, () => { n0 = p.st.ok; p.voice = 34; p.free = false; }, '#voice'],
    ['大招：破寂', K('連續答對會集滿能量。按 <kbd>F</kbd>。', '連續答對會集滿能量。按「破寂」。'), () => p.st.ults > n0, () => { n0 = p.st.ults; p.free = true; p.voice = 100; p.ult = 100; near([6, 5, 7.5, 9]); game.lockQ = true; game.closeQ(); }, '#tUlt,#skUlt'],
  ];
  const go = () => { k++; t = 0; put = 0; hud.glow(''); document.getElementById('swipe').hidden = !(touch && k === 0); if (k >= S.length) { hud.coach(null); done(); return; } const s = S[k]; hud.coach(s[0], s[1], k, S.length); s[3](); if (s[4]) hud.glow(s[4]); };
  return { frame(dt) { if (M.phase !== 'play' || k >= S.length) return; if (k < 0) { go(); return; } t += dt; if (k === 3 || k === 5) { if (!d.dead && !p.dead && t - put > 4) { put = t; if (raycast(M.A, p.b.x, p.b.y + 1.5, p.b.z, d.b.x, d.b.y + 1, d.b.z) < .999 || Math.hypot(d.b.x - p.b.x, d.b.z - p.b.z) > 16) near(); } } if (wait > 0) { wait -= dt; if (wait <= 0) go(); return; } if (t > .6 && S[k][2]()) { wait = k === S.length - 1 ? 1.6 : k === 3 ? 1.1 : .5; hud.glow(''); game.au.fx('pick'); } } };
}
