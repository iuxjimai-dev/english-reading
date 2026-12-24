// 對戰中的一句話提示：依「現在該做什麼」顯示，每一種看過幾次就不再出現，不會一直囉嗦。
const LIMIT = 3, TEXT = (touch, auto) => ({
  load: '沒子彈了。答對 3 題，把子彈裝滿', voice: '聲量快沒了，答對才補得回來', seek: '跟著箭頭，去找對手',
  aim: touch && auto ? '準心對著對手，就會自動發射' : touch ? '準心對著對手，按住發射鍵' : '瞄準對手，按住滑鼠左鍵',
  ult: touch ? '能量滿了！靠近對手，按「破寂」' : '能量滿了！靠近對手，按 F', hurt: touch ? '被打了！按「衝」閃開' : '被打了！按 Shift 閃開', heal: '走到發光的和弦上，可以補體力',
});
export class Guide {
  constructor(game, prefs, save) { this.g = game; this.p = prefs; this.save = save; this.s = ''; this.want = ''; this.w = 0; this.T = TEXT(game.I.touch, prefs.auto); if (!prefs.tips || typeof prefs.tips !== 'object') prefs.tips = {}; }
  pick() { const g = this.g, m = g.me; if (!m || g.ph !== 'play' || g.dead || m.si > 0 || g.st) return ''; if (m.u >= 100) return 'ult'; if (g.open) return !g.belt.length ? 'load' : m.v < 42 ? 'voice' : ''; if (m.hp < 60 && g.hurt > .15) return 'hurt'; if (m.hp < 40) return 'heal'; return g.foe ? 'aim' : 'seek'; }
  frame(dt) { const s = this.pick(); if (s !== this.want) { this.want = s; this.w = 0; } this.w += dt; if (s === this.s || this.w < .35) return; this.s = s; const n = this.p.tips[s] || 0; if (s && n < LIMIT) { this.p.tips[s] = n + 1; this.save(); this.g.H.tip(this.T[s]); } else this.g.H.tip(''); }
}
