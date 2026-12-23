// 新手訓練：一次只教一件事，做到才往下。用真正的對戰規則，只是對手不會動。
import { LocalHost } from './hosts.js'; import { clearSpot, raycast } from '../shared/arena.js';
export function tutorialHost(items, me, settings) { const h = new LocalHost({ settings: { ...settings, mode: 'ffa', difficulty: 'easy', bots: 1, win: 'time', minutes: 10, types: ['en2zh', 'pic', 'zh2en'] }, items, me, tutorial: true, countdown: 1.2 }); const M = h.M, p = M.byId.get('me'), d = M.players.find(x => x.bot); p.free = true; p.voice = 100; d.ai.dummy = true; d.free = true; d.ghostly = true; d.name = '木偶'; M.emit('roster', { list: M.roster() }); return h; }
export function tutorial(game, hud, touch, done) {
  const M = game.host.M, p = M.byId.get('me'), d = M.players.find(x => x.bot), I = game.I; let k = -1, t = 0, y0 = 0, x0 = 0, z0 = 0, n0 = 0, turn = 0, last = 0, wait = 0; const K = (a, b) => touch ? b : a;
  // 木偶一定要放在看得見、打得到的地方；太久沒打中（例如玩家走到別處被擋住）就重新放
  let put = 0; const near = () => { const s = clearSpot(M.A, p.b, p.yaw) || clearSpot(M.A, { x: p.b.x, y: 0, z: p.b.z }, p.yaw); put = t; if (!s) return; d.b.x = s.x; d.b.z = s.z; d.b.y = s.y; d.tp++; };
  const S = [
    ['轉頭看看', K('移動滑鼠，看看這張巨大的唱片。', '在畫面右半邊滑動手指，看看四周。'), () => { turn += Math.abs(I.yaw - last); last = I.yaw; return turn > 2.2; }, () => { last = I.yaw; }],
    ['走過去', K('用 <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> 走一走，<kbd>空白鍵</kbd>跳躍。', '按住左半邊拖曳就能走，右下角可以跳。'), () => Math.hypot(p.b.x - x0, p.b.z - z0) > 7, () => { x0 = p.b.x; z0 = p.b.z; }],
    ['答對一題，裝填字彈', K('你沒有子彈，只有單字。看下面的題目，按 <kbd>1</kbd> 到 <kbd>4</kbd> 選答案。', '你沒有子彈，只有單字。看下面的題目，點選正確的答案。'), () => p.st.ok > n0, () => { n0 = p.st.ok; }],
    ['把單字射出去', K('右下角就是你剛答對的字。瞄準對手，按住<kbd>滑鼠左鍵</kbd>。打中 3 次。', '準心對到對手，就會自動發射你答對的字。打中 3 次。'), () => p.st.hits - n0 >= 3, () => { n0 = p.st.hits; near(); d.ghostly = false; if (!p.belt.length) M.ask(p); }],
    ['字彈用完了？再答一題', '連續答對，聲音會越來越強：傷害更高、會轉彎，最後還會爆開。連續答對 3 題。', () => p.streak >= 3, () => { p.streak = Math.min(p.streak, 1); }],
    ['衝刺', K('按 <kbd>Shift</kbd> 衝刺，躲開攻擊。', '按「衝」快速閃開。'), () => p.b.dcd > 0],
    ['不答題，聲音就會消失', '中間那條波形是你的聲量。現在它開始流失了。答對一題，讓世界恢復顏色。', () => p.voice > 55 && p.st.ok > n0, () => { n0 = p.st.ok; p.free = false; p.voice = 45; p.since = 20; M.drainMul = 3; }],
    ['破寂', K('連續答對會累積能量。滿了就按 <kbd>F</kbd>，讓你答對的字炸開。', '連續答對會累積能量。滿了就按「破寂」。'), () => p.st.ults > n0, () => { n0 = p.st.ults; p.free = true; M.drainMul = 1; p.voice = 100; p.ult = 100; near(); }],
    ['準備好了', '記住：答對的字是武器，也是護盾，也是你的聲音。', () => t > 5],
  ];
  const go = () => { k++; t = 0; put = 0; if (k >= S.length) { hud.coach(null); done(); return; } const s = S[k]; hud.coach(s[0], s[1], k, S.length); s[3] && s[3](); };
  return { frame(dt) { if (M.phase !== 'play' || k >= S.length) return; if (k < 0) { go(); return; } t += dt; if (!d.ghostly && !d.dead && !p.dead && t - put > 4) { put = t; if (raycast(M.A, p.b.x, p.b.y + 1.5, p.b.z, d.b.x, d.b.y + 1, d.b.z) < .999 || Math.hypot(d.b.x - p.b.x, d.b.z - p.b.z) > 18) near(); } if (wait > 0) { wait -= dt; if (wait <= 0) go(); return; } if (t > .6 && S[k][2]()) { wait = k === S.length - 1 ? .01 : .7; if (k < S.length - 1) game.au.fx('pick'); } } };
}
