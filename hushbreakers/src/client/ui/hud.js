// 對戰畫面（抬頭顯示）：題目是一架小鋼琴，答案是琴鍵；聲量是一條會變平的波形。
import { picUrl } from '../../shared/picurl.js';
import { TIERS, STORM, WIN, TEAMS, VOICE, AMMO } from '../../shared/config.js';
const $ = id => document.getElementById(id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const css = c => '#' + (c >>> 0).toString(16).padStart(6, '0');
export const SPK = '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l6 5V4L7 9z"/><path d="M16 8.2a5 5 0 0 1 0 7.6M18.6 5.4a9 9 0 0 1 0 13.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
const html = (el, h) => { if (el._h !== h) { el._h = h; el.innerHTML = h; } };
const cls = (el, c, on) => el.classList.toggle(c, !!on);
// 字彈顯示：永遠顯示完整、正確的單字；短的字會多發幾發，就從頭再亮一次
const spell = ([, i, en]) => { const n = (en.match(/[a-z]/gi) || []).length, at = i % n; let k = 0; return [...en.toUpperCase()].map(c => { if (!/[A-Z]/.test(c)) return esc(c); const j = k++; return j < at ? `<s>${c}</s>` : j === at ? `<b>${c}</b>` : c; }).join(''); };
export class Hud {
  constructor() {
    this.el = $('hud'); this.cb = {}; this.wave = $('wave').getContext('2d'); this.q = null; this.sel = []; this.t = 0; this.amp = 1; this.bank = {};
    addEventListener('resize', () => this.isOpen && this.fit());
    $('opts').addEventListener('pointerdown', e => { const b = e.target.closest('.key'); if (b) { e.preventDefault(); this.cb.pick && this.cb.pick(+b.dataset.i); } });
    $('plate').addEventListener('pointerdown', e => { if (e.target.closest('#fold')) return; this.cb.say && this.cb.say(); }); const tap = (id, f) => { $(id).addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); f(); }); $(id).addEventListener('click', e => { if (!e.detail) f(); }); }; tap('fold', () => this.cb.fold && this.cb.fold()); tap('mag', () => this.cb.load && this.cb.load()); tap('place', () => { this.peek = !this.peek; }); $('pz').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; b.classList.contains('undo') ? this.undo() : this.tile(+b.dataset.i); }); $('btnMenu').addEventListener('click', () => this.cb.menu && this.cb.menu());
  }
  show(on) { this.el.hidden = !on; }
  reset(touch) {
    this.el.classList.remove('puz', 'dead', 'open', 'intro', 'tut', 'hush'); this.el.dataset.step = ''; document.body.classList.toggle('touch', touch); $('touch').hidden = !touch; (touch ? $('me') : $('lens')).prepend($('voice')); if (touch) $('me').prepend(document.querySelector('.bar.hp'), document.querySelector('.bar.sh'));
    this.q = null; this.st = null; this.flat = 0; this.isOpen = false; this.peek = false; for (const e of this.el.querySelectorAll('*')) e._h = undefined; for (const id of ['opts', 'pq', 'feed', 'rank', 'call', 'dirs', 'tip', 'load']) $(id).innerHTML = ''; $('ps').textContent = '';
    for (const id of ['dead', 'silent', 'storm', 'coach', 'board', 'brief', 'way', 'mark', 'swipe']) $(id).hidden = true; $('lens').className = 'off'; $('vig').style.opacity = 0; $('gray').style.opacity = 0; document.body.classList.remove('storm', 'flick', 'slow'); this.glow('');
  }
  // 下方中央：打開＝題目，收起＝彈匣
  mode(open) { this.isOpen = open; cls(this.el, 'open', open); if (open) this.fit(); }
  glow(sel) { document.querySelectorAll('.glow').forEach(e => e.classList.remove('glow')); if (sel) document.querySelectorAll(sel).forEach(e => e.classList.add('glow')); }
  tip(t) { html($('tip'), t ? `<span>${t}</span>` : ''); }
  brief(h) { $('brief').hidden = !h; cls(this.el, 'intro', h); if (h) html($('brief'), h); }
  // 對手的鎖定框：一眼看出誰是對手；準心對到時變粗
  mark(x, y, h, hot) { const m = $('mark'); m.hidden = !h; if (!h) return; const w = Math.max(26, h * .62); h = Math.max(38, h); m.style.cssText = `transform:translate(${x.toFixed(1)}px,${y.toFixed(1)}px);width:${w.toFixed(0)}px;height:${h.toFixed(0)}px`; cls(m, 'hot', hot); }
  way(o) { const w = $('way'); w.hidden = !o; if (!o) return; w.className = o.side ? o.side < 0 ? 'l' : 'r' : 'u'; html(w.lastElementChild, `${Math.round(o.d)} 公尺`); }

  // ── 題目 ──
  prompt(q) {
    if (q.img) return `<img src="${picUrl(q.img)}" alt="">`; if (!q.p) return `<span class="spk">${SPK}聽聲音，選出來</span>`;
    return esc(q.p).replace(/_{2,}/g, '<u></u>');
  }
  setQ(q) {
    cls(this.el, 'puz', q.slots); this.q = q; this.sent = false; this.sel = []; const L = $('lens'); L.className = ''; if (q.slots) { this.puzzle(q); L.className = 'off'; $('opts').innerHTML = ''; return; } html($('pz'), '');
    html($('pq'), this.prompt(q)); cls($('pq'), 'long', q.p && !q.img && q.p.length > 22); cls($('plate'), 'pic', q.img); cls($('plate'), 'wide', q.p && !q.img && q.p.length > 38); $('ps').textContent = q.type === 'listen' || q.type === 'listenEn' ? '' : q.s && q.s !== q.p ? q.s : ''; $('opts').innerHTML = q.o.map((o, i) => `<button class="key" data-i="${i}"><small>${i + 1}</small><span>${esc(o)}</span></button>`).join(''); if (q.rm && q.rm.length) this.hint(q.rm); this.fit();
  }
  // 選項盡量排成一橫排、字盡量大；放不下（長句子）才改成兩排
  fit() {
    const q = this.q, box = $('opts'), W = box.clientWidth; if (!q || !q.o || !W) return; const g = this.mg ||= document.createElement('canvas').getContext('2d'); g.font = '600 16px Lexend, "Noto Sans TC", sans-serif'; const w = t => g.measureText(t).width, max = innerHeight < 480 ? 17 : document.body.classList.contains('touch') ? 20 : 18, n = q.o.length;
    const need = c => { let fs = max; for (const o of q.o) { const all = w(o), part = q.oz ? 32 : Math.max(...o.split(/[ -]/).map(w)), one = c / all * 16, two = Math.min(c / part * 16, c * 1.75 / all * 16, 16); fs = Math.min(fs, Math.max(one, two)); } return fs; }, a = need((W - 5 * (n - 1)) / n - 14), tall = innerWidth < innerHeight && innerWidth < 600, two = tall || a < (innerHeight < 480 ? 12.6 : 13.5); cls(box, 'two', two); box.style.setProperty('--fs', Math.max(12, two ? need((W - 5) / 2 - 14) : a).toFixed(1) + 'px'); box.style.setProperty('--n', n);
  }
  key(i) { return $('opts').children[i]; }
  press(i) { this.sent = true; const k = this.key(i); k && k.classList.add('dn'); $('lens').classList.add('wait'); }
  unsent() { this.sent = false; $('lens').classList.remove('wait'); for (const k of $('opts').children) k.classList.remove('dn'); if (this.q && this.q.slots) { this.sel = []; this.puzzle(this.q); } }
  hint(rm) { for (const i of rm) this.key(i)?.classList.add('rm'); if (this.q) this.q.rm = rm; }
  answered(e) {
    const L = $('lens'), k = this.key(e.c); if (e.ok) { k && k.classList.add('ok'); L.classList.add('good'); if (this.q && this.q.slots) html($('pz'), `<div class="zh">${esc(e.zh)}</div><div class="slots" style="color:var(--good);font:600 34px var(--en)">${esc(e.full || e.en)}</div>`); return; }
    k && k.classList.add('bad'); this.lockT = this.lockN = e.lock; const word = e.full || e.en, right = `<span style="color:#ffe3a0">${esc(word)}</span>`; if (this.q && this.q.slots) html($('pz'), `<div class="zh">${esc(e.zh)}</div><div class="slots" style="font:600 34px var(--en)">${right}</div>`);
    html($('pq'), right); cls($('pq'), 'long', word.length > 26); $('ps').textContent = e.zh; L.className = 'reveal'; this.q = null;
  }
  // ── 重組：拼字、句子 ──
  puzzle(q) {
    const w = q.words ? ' ws' : '', all = this.sel.length; let k = 0; const slots = q.slots.map(s => s !== null ? `<span class="fx">${esc(s)}</span>` : `<span>${k < all ? esc(q.tiles[this.sel[k]]) : ''}</span>${(k++, '')}`).join('');
    html($('pz'), `<div class="zh">${esc(q.p)}${q.s ? ` <small>${esc(q.s)}</small>` : ''}</div><div class="slots${w}">${slots}</div><div class="tiles${w}">${q.tiles.map((t, i) => `<button data-i="${i}" class="${this.sel.includes(i) ? 'used' : ''}">${esc(t)}${q.words ? ` <small style="font-size:12px;color:#8f7440">${i + 1}</small>` : ''}</button>`).join('')}<button class="undo">退回</button></div>`);
  }
  tile(i) { const q = this.q; if (!q || !q.slots || this.sent || this.sel.includes(i) || i >= q.tiles.length) return; this.sel.push(i); this.puzzle(q); this.cb.tap && this.cb.tap(this.sel.length); if (this.sel.length === q.slots.filter(s => s === null).length) { this.sent = true; this.cb.order && this.cb.order([...this.sel]); } }
  undo() { if (!this.q || !this.q.slots || this.sent) return; this.sel.pop(); this.puzzle(this.q); }
  type(ch) { const q = this.q; if (!q || !q.slots) return false; if (ch === 'Backspace') { this.undo(); return true; } if (q.words) { if (/^[1-9]$/.test(ch)) { this.tile(+ch - 1); return true; } return false; } if (/^[a-z]$/i.test(ch)) { const i = q.tiles.findIndex((t, k) => t === ch.toLowerCase() && !this.sel.includes(k)); if (i >= 0) this.tile(i); return true; } return false; }

  // ── 訊息 ──
  call(big, small = '', en) { const c = $('call'); if (innerHeight < 480 && !$('coach').hidden) return; c.className = en ? 'en' : ''; c.innerHTML = `<div><b>${esc(big)}</b>${small ? `<span>${esc(small)}</span>` : ''}</div>`; }
  feed(h, mine) { const f = $('feed'), li = document.createElement('li'); li.innerHTML = h; if (mine) li.className = 'mine'; f.append(li); while (f.children.length > 5) f.firstChild.remove(); setTimeout(() => li.remove(), 6000); }
  hitmark(big) { const h = $('hitm'); h.getAnimations().forEach(a => a.cancel()); h.animate([{ opacity: 1, transform: `scale(${big ? 1.7 : 1})` }, { opacity: 0, transform: 'scale(.6)' }], { duration: big ? 420 : 190 }); }
  dir(a) { const i = document.createElement('i'); i.style.transform = `rotate(${a}rad)`; $('dirs').append(i); setTimeout(() => i.remove(), 900); while ($('dirs').children.length > 6) $('dirs').firstChild.remove(); }
  flash(v) { $('flash').getAnimations().forEach(a => a.cancel()); $('flash').animate([{ opacity: v }, { opacity: 0 }], { duration: 420 }); }
  spike() { this.amp = 2.4; }
  storm(e) { $('storm').hidden = !e; document.body.classList.toggle('storm', !!e); if (e) { this.stormN = e.time; $('storm').querySelector('span').textContent = e.p; } }
  coach(t, h, i, n) { const c = $('coach'); c.hidden = !t; cls(this.el, 'tut', t); this.el.dataset.step = t ? i : ''; if (t) html(c, `<em>${i + 1}／${n}</em><div><b>${t}</b><p>${h}</p></div>`); }
  dead(e) { const d = $('dead'); d.hidden = !e; cls(this.el, 'dead', e); if (!e) return; d.querySelector('h2').innerHTML = e.title; this.deadWhy = e.why; html(d.querySelector('.why'), e.why); }

  // ── 每格更新 ──
  frame(dt, v) {
    this.t += dt; const m = v.me; if (!m) return; const voice = m.v, dead = m.d !== 0, silent = m.si > 0;
    const hp = document.querySelector('.bar.hp'); hp.firstElementChild.style.transform = `scaleX(${Math.max(0, m.hp) / 100})`; hp.lastElementChild.textContent = Math.ceil(m.hp); cls(hp, 'low', m.hp < 35); document.querySelector('.bar.sh i').style.transform = `scaleX(${m.sh / 60})`;
    const D = $('skDash'), U = $('skUlt'); D.firstElementChild.style.transform = `scaleX(${1 - Math.min(1, v.dcd / 3)})`; U.firstElementChild.style.transform = `scaleX(${m.u / 100})`; cls(U, 'full', m.u >= 100); cls($('tUlt'), 'full', m.u >= 100); $('tUlt').style.setProperty('--u', m.u + '%'); $('tDash').style.setProperty('--u', Math.round((1 - Math.min(1, v.dcd / 3)) * 100) + '%'); cls($('tDash'), 'cd', v.dcd > 0);
    const T = TIERS[v.tier], nx = TIERS[v.tier + 1]; html($('tier'), `${T.name}<em>${nx ? `連對 ${m.st}，再 ${nx.at - m.st} 題升級` : `連對 ${m.st}`}</em>`);
    const bl = v.belt, pips = Array.from({ length: AMMO.belt }, (_, i) => `<i class="${i < bl.length ? 'on' : ''}"></i>`).join(''); html($('word'), bl.length ? spell(bl[0]) : ''); const wn = bl.length ? bl[0][2].length : 6; if (wn !== this.wn) { this.wn = wn; $('word').style.setProperty('--n', Math.max(5, wn)); } html($('queue'), bl.slice(1).map(b => esc(b[2].toUpperCase())).join('　')); html($('mag').firstElementChild, pips);
    html($('load'), `<span class="pips">${pips}</span>${silent ? '快答題' : bl.length >= AMMO.belt ? '補聲量' : '裝填'}`); $('fold').hidden = !bl.length || silent || dead; document.body.classList.toggle('slow', !!v.slow);
    cls($('cross'), 'hot', v.hot && bl.length); cls($('cross'), 'empty', !bl.length); $('cross').style.setProperty('--g', 8 + v.spread * 9 + 'px'); $('cross').style.display = dead ? 'none' : '';
    const tm = Math.max(0, v.tm), ck = `${Math.floor(tm / 60)}:${String(Math.floor(tm % 60)).padStart(2, '0')}`; html($('clock'), v.tut || v.ph === 'count' ? '' : ck); cls($('clock'), 'hot', tm < 20 && v.ph === 'play');
    if (v.sm > 0 && this.stormN) $('storm').lastElementChild.style.transform = `scaleX(${v.sm / this.stormN})`;
    // 傷害、失聲的畫面回饋
    const low = Math.max(0, (40 - m.hp) / 40) * .55 + v.hurt * .9; $('vig').style.opacity = dead ? 0 : Math.min(1, low).toFixed(2); $('gray').style.opacity = dead ? 0 : silent ? .9 : Math.max(0, (VOICE.fail - voice) / VOICE.fail * .6).toFixed(2);
    $('silent').hidden = !silent || dead; cls(this.el, 'hush', silent && !dead); if (silent) $('silent').lastElementChild.textContent = Math.ceil(m.si);
    if ($('lens').classList.contains('reveal') || m.l > 0) { $('lock').firstElementChild.style.transform = `scaleX(${Math.max(0, m.l) / (this.lockN || 1.7)})`; }
    if (dead) { const a = document.querySelector('#dead .auto'); html(a, m.o ? `已答對 ${m.cm}／2 題` : m.d > 0 ? `${Math.ceil(m.d)} 秒後自動重組` : ''); }
    this.drawWave(dt, voice, silent, dead);
  }
  drawWave(dt, voice, silent, dead) {
    const g = this.wave, W = 880, H = 72; this.amp += (1 - this.amp) * Math.min(1, dt * 5); const k = dead ? .02 : voice / 100, A = (3 + k * 27) * this.amp * (voice <= 0 ? .06 : 1); g.clearRect(0, 0, W, H); const col = voice > 50 ? '#f6ead2' : voice > 25 ? '#f0b04a' : '#ff6b4a', end = W * Math.max(.0, k);
    for (const [w, c, x1] of [[7, 'rgba(10,18,28,.7)', W], [3.5, 'rgba(246,234,210,.28)', W], [5, col, end]]) { g.beginPath(); for (let x = 0; x <= x1; x += 6) { const u = x / W, e = Math.sin(u * Math.PI), y = H / 2 + (x <= end ? (Math.sin(u * 34 + this.t * 9) * .6 + Math.sin(u * 61 - this.t * 13) * .4) * A * e : 0); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.lineWidth = w; g.strokeStyle = c; g.lineJoin = g.lineCap = 'round'; g.stroke(); }
    g.fillStyle = 'rgba(224,164,72,.9)'; g.fillRect(W * .5 - 1.5, H - 13, 3, 13); g.fillRect(W * .25 - 1.5, H - 13, 3, 13);
  }
  // 排名與目標（每次快照更新）
  rank(ps, roster, meN, set, nd, okN, noN) {
    const met = p => set.win === 'elims' ? p[13] : set.win === 'words' ? p[14] : p[11], unit = set.win === 'elims' ? '次' : set.win === 'words' ? '題' : '分'; const r = ps.map(p => ({ p, r: roster.get(p[0]) })).filter(x => x.r).sort((a, b) => met(b.p) - met(a.p)); let top = r.slice(0, 5); const mi = r.findIndex(x => x.p[0] === meN); if (mi > 4) top = [...r.slice(0, 4), r[mi]];
    $('rank').hidden = !!set.tut; html($('rank'), top.map(x => `<li class="${x.p[0] === meN ? 'me' : ''}"><i style="background:${css(x.r.team >= 0 ? TEAMS[x.r.team].color : x.r.hue)}"></i><span>${esc(x.r.name)}</span><em>${met(x.p)}</em></li>`).join(''));
    html($('place'), set.tut || mi < 0 ? '' : `第 <b>${mi + 1}</b> 名<span>${met(r[mi].p)} ${unit}</span>`);
    if (set.tut) { html($('goal'), ''); return; } const W = WIN[set.win], acc = okN + noN >= 8 && okN / (okN + noN) < .4; let g = W.def ? `先到 <b>${set.target}</b> ${unit}獲勝` : '時間到，分數最高獲勝';
    if (set.mode === 'team') { const s = [0, 1].map(t => r.filter(x => x.r.team === t).reduce((a, x) => a + met(x.p), 0)), n = Math.max(1, W.def ? set.target : Math.max(...s) || 1); g += `<div class="tb">${s.map((v, t) => `<i style="width:50%;background:linear-gradient(${t ? 270 : 90}deg,${css(TEAMS[t].color)} ${Math.min(100, v / n * 100)}%,transparent 0)"></i>`).join('')}</div>`; }
    g += okN < nd ? `<div class="need">再答對 ${nd - okN} 題，才有資格獲勝</div>` : acc ? '<div class="need">正確率太低，想清楚再選</div>' : ''; html($('goal'), g);
  }
  board(ps, roster, meN, on) { const b = $('board'); on = on || this.peek; b.hidden = !on; if (!on) return; html(b, `<table><tr><th>玩家</th><th>分數</th><th>擊散</th><th>答對</th></tr>${ps.map(p => ({ p, r: roster.get(p[0]) })).filter(x => x.r).sort((a, b) => b.p[11] - a.p[11]).map(({ p, r }) => `<tr class="${p[0] === meN ? 'me' : ''}"><td><i class="dot" style="background:${css(r.team >= 0 ? TEAMS[r.team].color : r.hue)}"></i>${esc(r.name)}${r.bot ? '（電腦）' : ''}</td><td>${p[11]}</td><td>${p[13]}</td><td>${p[14]}</td></tr>`).join('')}</table>`); }
}
export { css };
