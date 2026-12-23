// 大螢幕觀戰：等候室（代碼、QR、誰進來了）、對戰排名與字風暴題目、賽後全班結果
import { TEAMS, WIN, MODES } from '../shared/config.js';
import { colorOf } from './render/avatars.js';
import { esc } from './ui/hud.js';
const el = () => document.getElementById('spec'), hex = c => '#' + c.toString(16).padStart(6, '0');
export class Spectate {
  constructor(code, host) { this.code = code; this.host = host; this.mode = ''; const e = el(); e.hidden = false; e.innerHTML = '<div class="wait"><h2>連線中…</h2></div>'; e.onclick = v => { const b = v.target.closest('[data-w]'); if (b) this.host.arena(+b.dataset.w); }; this.timer = setInterval(() => this.tick(), 400); this.url = new URL('./', location.href); this.url.search = '?room=' + code; this.qr = ''; import('qrcode-generator').then(m => { const q = m.default(0, 'M'); q.addData(this.url.href); q.make(); this.qr = q.createDataURL(8, 16); if (this.last && this.mode === 'wait') this.lobby(this.last); }); }
  close() { clearInterval(this.timer); el().hidden = true; el().innerHTML = ''; }
  lobby(m) {
    this.last = m; if (m.playing) return; if (this.mode === 'end' && this.result) { this.result.n = m.list.length; if (Date.now() - this.endAt < 45000) return; } this.mode = 'wait';
    el().innerHTML = `<div class="wait"><div><p>到 ${esc(this.url.host + this.url.pathname)}<br>按「加入房間」，輸入代碼</p><div class="code">${esc(this.code)}</div>${this.qr ? `<img src="${this.qr}" alt="加入房間的 QR Code">` : ''}</div><div><h2>${esc(m.info)}</h2><p style="margin-top:18px">已經進來 ${m.list.length} 人</p><div class="who">${m.list.map(p => `<span>${esc(p.name)}</span>`).join('')}</div>${m.words.length ? `<p style="margin-top:26px">等一下會用到的單字</p><p style="font-size:24px;line-height:1.7">${m.words.slice(0, 16).map(w => `<b>${esc(w.en)}</b> ${esc(w.zh)}`).join('　')}</p>` : ''}</div></div>`;
  }
  start(m) { this.mode = 'play'; this.set = m.settings; this.n = m.arenas || 1; this.a = m.arena || 0; el().innerHTML = `${this.n > 1 ? `<div class="arenas">${Array.from({ length: this.n }, (_, i) => `<button data-w="${i}" aria-pressed="${i === this.a}">場地 ${i + 1}</button>`).join('')}</div>` : ''}<div class="clock"></div><div class="side"><h2>${MODES[this.set.mode].name}</h2><p>${esc(WIN[this.set.win].name)}${this.set.target ? ' ' + this.set.target : ''}</p><ol></ol></div><div class="quiz" hidden></div>`; }
  tick() {
    const g = this.game, s = g && g.last, e = el(); if (this.mode !== 'play' || !s || !e.querySelector('ol')) return; const t = Math.max(0, Math.ceil(s.tm)); e.querySelector('.clock').textContent = s.ph === 'count' ? t : `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    e.querySelector('ol').innerHTML = [...s.ps].sort((a, b) => b[11] - a[11]).slice(0, 12).map((p, i) => { const r = g.roster.get(p[0]); return r ? `<li><small>${i + 1}</small><i style="background:${hex(colorOf(r))}"></i><b>${esc(r.name)}${r.bot ? ' <small>電腦</small>' : ''}</b><small>答對 ${p[14]}</small><em>${p[11]}</em></li>` : ''; }).join('');
    const q = e.querySelector('.quiz'), st = g.stage && g.stage.storm && g.st; q.hidden = !st; if (st) q.innerHTML = `<b>字風暴　${esc(st.p || '聽聲音')}</b><p>${st.o.map(esc).join('　')}</p>`;
  }
  end(r) {
    this.mode = 'end'; this.result = r; this.endAt = Date.now(); const P = r.players.filter(p => !p.bot).sort((a, b) => b.score - a.score), ok = P.reduce((a, p) => a + p.st.ok, 0), no = P.reduce((a, p) => a + p.st.no, 0), win = r.players.filter(p => p.won);
    el().innerHTML = `<div class="wait"><div><h2>${r.teams && win.length ? TEAMS[win[0].team].name + '獲勝' : win.length ? win.map(p => esc(p.name)).join('、') + ' 獲勝' : '這一場沒有人獲勝'}</h2><p style="margin-top:20px">大家一共答對</p><div class="code">${ok}</div><p>題，正確率 ${ok + no ? Math.round(ok / (ok + no) * 100) : 0}%</p></div><div><table><tr><th>名稱</th><th class="n">答對</th><th class="n">最高連對</th><th class="n">擊散</th><th class="n">分數</th></tr>${P.slice(0, 14).map(p => `<tr><td>${esc(p.name)}</td><td class="n">${p.st.ok}</td><td class="n">${p.st.best}</td><td class="n">${p.st.elims}</td><td class="n">${p.score}</td></tr>`).join('')}</table></div></div>`;
  }
}
