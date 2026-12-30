// 遊戲中的介面：走動時的底部選單、料理時的站點列／動作／火力／托盤、提示、泡泡
import * as THREE from 'three';
import { h, btn, icon, clear, stars } from './dom.js';
import { ANCHORS } from '../world/house.js';
import { ING, SEA, CUT_ZH } from '../core/ingredients.js';
import { foodName } from '../core/food.js';
import { GARNISH } from '../world/dishmodels.js';
import { clamp } from '../core/util.js';
export const STATIONS = ['fridge', 'pantry', 'sink', 'board', 'bowl', 'table', 'blender', 'stove', 'oven', 'plate'];
const _v = new THREE.Vector3();
export class HUD {
  constructor(G, root) {
    this.G = G; this.root = root; btn.snd = (s) => { G.audio.start(); G.audio.play(s || 'tap'); };
    root.append(
      this.world = h('div.world'), // 跟著 3D 位置的泡泡
      this.top = h('div.top'), this.left = h('div.left'), this.right = h('div.right'), this.dock = h('div.dock'), this.shelf = h('div.shelf'), this.dialE = h('div.dial'), this.plaque = h('div.plaque'),
      this.stick = h('div.stick', h('div.stick-in')), this.toasts = h('div.toasts', { role: 'status', 'aria-live': 'polite' }), this.panels = h('div.panels'), this.pops = h('div.pops'), this.pk = btn('peek', [icon('turn'), '回正'], () => G.lookBack(), { 'aria-label': '視角回到原本的位置' }));
    this._stick(); this._dial(); this.marks = {}; this.bub = new Map(); this.tk = '';
  }
  // ── 小提示 ──
  toast(text, ic = 'spark') { const same = [...this.toasts.children].find((x) => x.dataset.t === text); if (same) { same.remove(); clearTimeout(same.tm); } while (this.toasts.children.length > 1) this.toasts.firstChild.remove(); const e = h('div.toast', { 'data-t': text }, icon(ic), h('span', text)); this.toasts.append(e); e.tm = setTimeout(() => { e.classList.add('bye'); setTimeout(() => e.remove(), 350); }, 1500 + text.length * 95); }
  float(text, w, cls = '') { const e = h('div.float.' + (cls || 'n'), text); this.world.append(e); const p = this.project(w); e.style.left = p.x + 'px'; e.style.top = p.y + 'px'; setTimeout(() => e.remove(), 1000); }
  project(w) { _v.copy(w).project(this.G.stage.cam); return { x: ((_v.x + 1) / 2) * innerWidth, y: ((1 - _v.y) / 2) * innerHeight, z: _v.z }; }
  // ── 面板 ──
  panel(content, { cls = '', onClose, close = true, back } = {}) {
    const p = h('div.modal.' + (cls || 'n'), { role: 'dialog', 'aria-modal': 'true' }), box = h('div.sheet', content), shut = () => { if (p.shut) return; p.shut = 1; p.classList.add('bye'); this.G.audio.play('back'); setTimeout(() => p.remove(), 200); this.open = this.open.filter((x) => x !== p); onClose?.(); this.G.onPanel?.(); };
    if (close) box.append(btn('x', icon(back ? 'back' : 'close'), shut, { 'aria-label': '關閉', snd: 'none' })); p.append(box); if (close) p.addEventListener('pointerdown', (e) => { if (e.target === p) p._o = 1; }); p.addEventListener('click', (e) => { if (e.target === p && p._o && close) shut(); p._o = 0; });
    p.close = shut; p.canClose = close; (this.open ||= []).push(p); this.panels.append(p); this.G.onPanel?.(); return p;
  }
  closeAll() { (this.open || []).slice().forEach((p) => p.close()); }
  get busy() { return !!(this.open && this.open.length); }
  confirm(msg, yes, { ok = '好', no = '先不要', icon: ic = 'info' } = {}) { const p = this.panel([h('div.ask', icon(ic), h('p', msg)), h('div.row', btn('b.soft', no, () => p.close()), btn('b.main', ok, () => { p.close(); yes(); }))], { cls: 'small', close: false }); return p; }
  // ── 調味料、裝飾 ──
  openSea(st, ids) { this.seaTray(st, (ids || Object.keys(SEA)).map((id) => ({ id, zh: SEA[id].zh, col: SEA[id].col, type: SEA[id].type })), (o) => { if (st.sea?.id === o.id) st.pickSea(null); else st.pickSea(o.id); this.G.refresh(); }, () => st.sea?.id); }
  openGarnish(st) { this.seaTray(st, Object.keys(GARNISH).map((id) => ({ id, zh: GARNISH[id], gar: 1 })), (o) => { st.pickSea(null); st.setGarnish(st.gz === o.id ? null : o.id); }, () => st.gz, () => st.setGarnish(null)); }
  seaTray(st, list, pick, cur, end) { this.closeSea(true); const want = this.G.guide?.step?.[0] === 'sea' ? this.G.guide.step[1] : null; const E = (this.seaE = h('div.spice', h('div.spice-in', list.map((o) => { const b = btn('sp', [o.gar ? h('img', { src: this.G.thumbs.garnish(o.id), alt: '' }) : h('i.bot.' + o.type, { '--c': o.col }), h('small', o.zh)], () => { pick(o); paint(); }, { fast: 1 }); b.dataset.id = o.id; if (want?.[o.id]) b.classList.add('want'); return b; })), btn('sp-x', [icon('check'), '好了'], () => { st.pickSea(null); end?.(); this.closeSea(); }))); const paint = () => E.querySelectorAll('.sp').forEach((b) => b.classList.toggle('on', b.dataset.id === cur())); this.seaPaint = paint; this.root.append(E); document.body.classList.add('has-spice'); this.G.refresh(); }
  seaActive() { this.seaPaint?.(); }
  closeSea(q) { if (!this.seaE) return; this.seaE.remove(); this.seaE = null; this.seaPaint = null; document.body.classList.remove('has-spice'); if (!q) this.G.refresh(); }
  // ── 搖桿 ──
  _stick() { const s = this.stick, n = s.firstChild; let id = null, cx = 0, cy = 0; const R = 46; const mv = (e) => { let x = e.clientX - cx, y = e.clientY - cy; const l = Math.hypot(x, y); if (l > R) { x *= R / l; y *= R / l; } n.style.transform = `translate(${x}px,${y}px)`; this.G.joy = { x: x / R, y: y / R }; }; s.addEventListener('pointerdown', (e) => { e.preventDefault(); this.G.audio.start(); id = e.pointerId; s.setPointerCapture(id); const r = s.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; mv(e); s.classList.add('on'); }); s.addEventListener('pointermove', (e) => { if (e.pointerId === id) mv(e); }); const up = (e) => { if (e.pointerId !== id) return; id = null; n.style.transform = ''; this.G.joy = null; s.classList.remove('on'); }; s.addEventListener('pointerup', up); s.addEventListener('pointercancel', up); }
  // ── 火力、溫度旋鈕：拖曳或點一下 ──
  _dial() {
    const d = this.dialE, N = 9; d.append(h('div.d-lab', this.dLab = h('b')), this.dArc = h('div.d-arc', this.dKnob = h('div.d-knob', h('i'))), h('div.d-btn', btn('d-m', icon('minus'), () => this.bump(-1), { fast: 1, 'aria-label': '轉小' }), btn('d-p', icon('plus'), () => this.bump(1), { fast: 1, 'aria-label': '轉大' })));
    this.dots = Array.from({ length: N }, (_, i) => { const a = (-125 + (250 * i) / (N - 1)) * (Math.PI / 180), e = h('em'); e.style.left = 50 + Math.sin(a) * 47 + '%'; e.style.top = 50 - Math.cos(a) * 47 + '%'; this.dArc.append(e); return e; }); let id = null;
    const mv = (e) => { const r = this.dArc.getBoundingClientRect(); if (r.width > r.height * 1.6) return this.setDial(clamp((e.clientX - r.left - 9) / (r.width - 18))); const x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2; if (Math.hypot(x, y) < 10) return; let a = Math.atan2(x, -y) * (180 / Math.PI); if (Math.abs(a) > 155) a = this.dv > 0.5 ? 125 : -125; const v = clamp((a + 125) / 250); if (Math.abs(v - this.dv) > 0.6) return; this.setDial(v); };
    this.dArc.addEventListener('pointerdown', (e) => { e.preventDefault(); this.G.audio.start(); id = e.pointerId; this.dArc.setPointerCapture(id); const o = this.dv; this.dv = 0.5; mv(e); if (this.dv === 0.5 && o !== 0.5) this.dv = o; }); this.dArc.addEventListener('pointermove', (e) => { if (e.pointerId === id) mv(e); }); const up = () => { id = null; }; this.dArc.addEventListener('pointerup', up); this.dArc.addEventListener('pointercancel', up);
  }
  bump(k) { this.setDial(clamp(Math.round(this.dv * 8 + k) / 8)); }
  setDial(v) { const D = this.G.station?.dial(); if (!D) return; const n = Math.round(v * 8); if (n !== this.dn) { this.dn = n; this.G.buzz(6); this.G.audio.play('tap'); } D.set(v < 0.04 ? 0 : v); this.paintDial(); this.G.guideCheck(); }
  paintDial() { const D = this.G.station?.dial(); this.dialE.classList.toggle('show', !!D); if (!D) return; this.dv = D.value; this.dLab.textContent = D.label; this.dialE.dataset.kind = D.kind; this.dKnob.style.transform = `rotate(${-125 + D.value * 250}deg)`; this.dots.forEach((e, i) => e.classList.toggle('on', D.value > 0.02 && i / 8 <= D.value + 0.03)); const g = this.G.guide?.step, w = g && ((g[0] === 'heat' && this.G.guide.goal().tab === this.G.station.sel) ? [g[1][1], g[1][2]] : g[0] === 'bakeset' && this.G.station.id === 'oven' ? [(g[1][0] - 90) / 160, (g[1][1] - 90) / 160] : null); this.dots.forEach((e, i) => e.classList.toggle('want', !!w && i / 8 >= w[0] - 0.02 && i / 8 <= w[1] + 0.02)); }
  // ── 料理時的畫面 ──
  // 量面板有多大：直拿時步驟卡排在托盤上面，按鈕再往上排；火力鈕會撞到步驟卡就換成一條細的。回傳所有會擋住畫面的面板
  arrange() {
    const W = innerWidth, H = innerHeight, port = W <= H, B = document.body, R = (e) => e.getBoundingClientRect(), sp = this.seaE?.firstChild, base = Math.min(R(this.shelf.firstChild).top, sp ? R(sp).top : H), small = port ? W <= 600 : H <= 640; B.style.setProperty('--sh', Math.round(H - base) + 'px'); B.classList.toggle('port', port); B.classList.toggle('dial-s', small); B.classList.remove('tight', 'tiny');
    const dl = this.dialE.classList.contains('show'), tk = this.left.querySelector('.tickets'), note = this.left.querySelector('.guide,.note'); if (port && W <= 600 && H < 640) B.classList.add('tight'); tk?.classList.toggle('wd', dl); const same = dl && tk && B.classList.contains('tight') && port, L = this.left.lastElementChild; // 矮的手機：訂單和火力鈕同一排
    B.style.setProperty('--lh', port && this.left.childElementCount ? Math.round(R(this.left).height + 8) + 'px' : '0px'); B.style.setProperty('--gh', !port ? '0px' : same ? Math.round((note ? R(note).height : 0) + 8) + 'px' : 'var(--lh)');
    if (!port && L) { const over = () => { const l = R(this.left.lastElementChild), d = R(this.dialE); return l.bottom > base - 6 || (dl && l.bottom > d.top - 4 && l.right > d.left && l.left < d.right); }; if (over() && !small) B.classList.add('dial-s'); if (over()) B.classList.add('tight'); if (over()) B.classList.add('tiny'); }
    // 按鈕太多會頂到上面，或撞到火力鈕：排成兩排
    const ac = this.right.querySelector('.acts'); if (ac) { ac.classList.remove('two', 'three'); const bad = () => { const a = R(ac), hit = (e) => { const r = R(e); return r.width > 2 && a.right > r.left + 2 && a.left < r.right - 2 && a.bottom > r.top + 2 && a.top < r.bottom + 2; }; return a.top < 4 || [...this.top.children, ...this.plaque.children, ...(dl && !ac.classList.contains('two') ? [this.dialE] : [])].some(hit); }; if (ac.childElementCount > 2 && bad()) { ac.classList.add('two'); if (port && ac.childElementCount > 3 && bad()) ac.classList.add('three'); } }
    const obs = [], add = (e) => { if (!e) return; const r = R(e); if (r.width > 2 && r.height > 2 && getComputedStyle(e).visibility !== 'hidden') obs.push({ l: r.left, t: r.top, r: r.right, b: r.bottom }); };
    [...this.top.children, ...this.plaque.children].forEach(add); if (port) { if (tk && note) { add(tk); add(note); } else add(L ? this.left : null); } else { [...(this.left.querySelector('.tickets')?.children || [])].forEach(add); this.left.querySelectorAll('.note').forEach(add); }
    this.right.querySelectorAll('.acts>.act').forEach(add); const sm = this.right.querySelector('.acts-s'); if (sm) add(sm); if (this.dialE.classList.contains('show')) add(this.dialE); add(this.shelf.firstChild); add(this.seaE?.firstChild); add(this.seaE?.lastChild);
    // 工作檯開始做之後才會出現「收回、完成」：先把位置留下來，鏡頭才不會做到一半突然移動
    if (this.G.station?.id === 'table' && (ac?.childElementCount || 0) < 2) { const r = R(this.right), row = !port && H <= 540, w = row ? 136 : 74, y = row ? 74 : 142, lf = B.dataset.hand === 'left'; obs.push({ l: lf ? r.left : r.right - w, r: lf ? r.left + w : r.right, t: r.bottom - y, b: r.bottom }); }
    const top = Math.max(0, ...[...this.top.children, ...this.plaque.children].map((e) => R(e).bottom)); return { obs, port, top, bottom: H - base + (port && this.left.childElementCount ? R(this.left).height + 8 : 0) };
  }
  peekBtn(on) { this.pk.classList.toggle('show', !!on); }
  // 站點列比畫面寬的時候，把現在的（或下一步要去的）站捲到中間
  strip(id) { if (this.stripId === id && this.stripE === this.sb[id]) return; this.stripId = id; const b = (this.stripE = this.sb[id]), q = b?.parentNode; if (q && q.scrollWidth > q.clientWidth + 2) q.scrollLeft = b.offsetLeft - q.offsetLeft - (q.clientWidth - b.offsetWidth) / 2; }
  buildCook() {
    const G = this.G; clear(this.top); clear(this.dock); this.sb = {};
    this.top.append(btn('rb.back', [icon('back'), h('span', '離開')], () => G.leaveStation(), { 'aria-label': '離開料理檯' }), h('div.stations', STATIONS.map((id) => (this.sb[id] = btn('st', [icon(id), h('small', ANCHORS[id].zh), h('i.dot')], () => G.goStation(id), { 'data-st': id })))), this.menuBtn());
    this.paintCook();
  }
  menuBtn() { return btn('rb.menu', [icon('pause')], () => this.G.screens.pause(), { 'aria-label': '暫停和設定' }); }
  paintCook() {
    const G = this.G, S = G.station; if (!S) return; const g = G.guide, goal = g && !g.finished ? g.goal() : null, B = G.k.busy();
    for (const id of STATIONS) { const b = this.sb?.[id]; if (!b) continue; b.classList.toggle('on', id === S.id); b.classList.toggle('want', !!goal && goal.st === id && id !== S.id); b.classList.toggle('hot', (id === 'stove' && (B.pan || B.pot || B.steamer)) || (id === 'oven' && B.oven)); } this.strip(goal && this.sb[goal.st] ? goal.st : S.id);
    // 站內分頁
    clear(this.plaque); this.plaque.append(this.stE = h('div.status', S.status())); const T = S.tabs?.() || []; if (T.length) this.plaque.append(h('div.tabs' + (S.id === 'plate' ? '.plates' : ''), T.map((t) => { const b = btn('tab', [t.swatch ? h('i.sw', { '--c': t.swatch, '--r': t.rim }) : null, h('span', t.zh)], () => { t.fn(); }, { snd: 'none' }); b.classList.toggle('on', !!t.on); b.classList.toggle('hot', !!t.hot); b.classList.toggle('busy', !!t.busy); if (goal && goal.st === S.id && (goal.tab === t.id || goal.tool === t.id) && !t.on) b.classList.add('want'); return b; })));
    // 動作
    clear(this.right); const A = S.actions(), sm = A.filter((a) => a.small), big = A.filter((a) => !a.small); if (sm.length) this.right.append(h('div.acts-s', sm.map((a) => this.act(a, goal)))); this.right.append(h('div.acts', big.map((a) => this.act(a))));
    this.paintDial(); this.paintTray(); this.paintGuide(); const tb = this.plaque.querySelector('.tabs'), on = tb?.querySelector('.want') || tb?.querySelector('.on'); if (on && tb.scrollWidth > tb.clientWidth + 2) tb.scrollLeft = on.offsetLeft - tb.offsetLeft - (tb.clientWidth - on.offsetWidth) / 2;
  }
  act(a, goal) { const b = btn('act' + (a.primary ? '.pri' : '') + (a.small ? '.sm' : ''), [icon(a.ic), h('span', a.zh)], () => { a.fn(); this.G.guideCheck(); }, { 'data-a': a.id, fast: 1 }); if (a.on) b.classList.add('on'); const g = this.G.guide?.step; if (g && ((g[0] === 'sea' && a.id === 'sea') || (g[0] === 'fat' && a.id === 'oil') || (['water'].includes(g[0]) && a.id === 'w') || (g[0] === 'out' && a.id === (g[1] === 'boiled' && this.G.station.sel === 'pot' && a.id === 'strain' ? 'strain' : 'take')) || (g[0] === 'chill' && a.id === 'chill') || (goal?.mold && a.id === 'm' + goal.mold && !a.on) || (a.id === 'take' && this.G.guide.goal().collect)) && this.G.guide.goal().st === this.G.station.id) b.classList.add('want'); return b; }
  refreshStatus() { if (this.stE && this.G.station) this.stE.textContent = this.G.station.status(); }
  // ── 托盤 ──
  paintTray() {
    const G = this.G, S = G.station, k = G.k; const keep = this.shelf.querySelector('.cards')?.scrollLeft || 0; clear(this.shelf); const cards = h('div.cards'); this.shelf.append(h('div.board', cards));
    if (!k.tray.length) cards.append(h('p.empty', S ? (S.id === 'fridge' || S.id === 'pantry' ? '點架上的食材就會拿到這裡，拖曳可以移動畫面' : '托盤是空的，去冰箱或儲藏櫃拿食材吧') : ''));
    for (const f of k.tray) { const p = f.parts[0], raw = f.form === 'raw' && f.parts.length === 1, can = S ? S.accept(f) : false, w = G.guide?.wants(f, (x) => S?.accept(x)); const e = h('button.card' + (can ? '.can' : '') + (w && can ? '.want' : ''), { type: 'button', 'aria-label': foodName(f) }, h('img', { src: G.thumbs.food(f), alt: '', draggable: 'false' }), h('small', foodName(f)), raw && p.qty > 1 ? h('b.qty', '×' + Math.round(p.qty * 10) / 10) : null, raw && !p.washed ? h('i.dirt', { title: '還沒洗' }, icon('drop')) : null); this._card(e, f); cards.append(e); }
    cards.scrollLeft = keep;
  }
  _card(e, f) { // 點一下＝用在這一站；往上拖＝放到想放的地方；長按＝看資訊
    let s = null; e.addEventListener('pointerdown', (ev) => { this.G.audio.start(); s = { x: ev.clientX, y: ev.clientY, id: ev.pointerId, t: performance.now() }; s.tm = setTimeout(() => { if (s && !s.g) { s.long = 1; this.foodInfo(f); } }, 520); });
    e.addEventListener('pointermove', (ev) => { if (!s || ev.pointerId !== s.id) return; const dx = ev.clientX - s.x, dy = ev.clientY - s.y; if (!s.g && !s.long && dy < -14 && Math.abs(dy) > Math.abs(dx) * 0.8) { clearTimeout(s.tm); e.setPointerCapture(ev.pointerId); s.g = h('div.ghost', h('img', { src: this.G.thumbs.food(f), alt: '' })); this.root.append(s.g); e.classList.add('lift'); this.G.audio.play('pick'); } if (Math.abs(dx) > 12) clearTimeout(s.tm); if (s.g) { s.g.style.left = ev.clientX + 'px'; s.g.style.top = ev.clientY + 'px'; } });
    const end = (ev, ok) => { if (!s) return; const q = s; s = null; clearTimeout(q.tm); e.classList.remove('lift'); if (q.g) { q.g.remove(); if (ok) { const r = this.shelf.getBoundingClientRect(); if (ev.clientY < r.top - 4) this.G.useFood(f); } return; } if (ok && !q.long && Math.hypot(ev.clientX - q.x, ev.clientY - q.y) < 12) this.G.useFood(f); };
    e.addEventListener('pointerup', (ev) => end(ev, true)); e.addEventListener('pointercancel', (ev) => end(ev, false)); e.addEventListener('contextmenu', (ev) => ev.preventDefault());
  }
  foodInfo(f) { const G = this.G; G.buzz(12); const rows = f.parts.slice(0, 8).map((p) => h('li', h('b', ING[p.id].zh), ` ×${Math.round(p.qty * 10) / 10}`, p.cut !== 'whole' ? `・${CUT_ZH[p.cut]}` : '', ING[p.id].wash ? (p.washed ? '・洗好了' : '・還沒洗') : '', p.done > 0.05 ? `・${p.done < 0.5 ? '半生' : p.done < 1.35 ? '熟了' : '有點老'}` : '', p.char > 0.2 ? '・焦焦的' : '')), sea = Object.keys(f.season).map((s) => `${SEA[s].zh}×${f.season[s]}`).join('、'); const en = G.save.set.en && f.form === 'raw' && f.parts.length === 1 ? ING[f.parts[0].id].en : ''; const p = this.panel([h('div.finfo', h('img', { src: G.thumbs.food(f), alt: '' }), h('div', h('h3', foodName(f)), en ? h('p.en', en) : null, h('ul', rows), sea ? h('p', '調味：' + sea) : null)), h('div.row', btn('b.soft', [icon('trash'), '不要了'], () => { G.k.toss(f.uid); p.close(); G.refresh(); G.guideCheck(); }), btn('b.main', '繼續用', () => p.close()))], { cls: 'small' }); }
  // ── 步驟卡、訂單 ──
  paintGuide() {
    const G = this.G, g = G.guide; clear(this.left); if (G.service?.on) { const L = G.screens.orders(); if (L) this.left.append(L); } if (!g) { if (G.act === 'free' && G.station) this.left.append(h('div.note.tipcard', h('b', [icon('wand'), '自由料理']), h('p', G.freeTip()))); return; }
    const n = g.steps.length, s = g.step, go = g.finished ? { st: 'plate' } : g.goal(), here = G.station?.id === go.st && (!go.tab || G.station.sel === go.tab), H = !g.finished ? g.have(g.i) : null, r = g.r;
    const need = !this.gMin && H && H.length && ['take', 'bowl', 'in', 'sea'].includes(s[0]), who = G.service?.on && G.service.guests.find((x) => x.st === 'wait' && x.order.req && x.order.r?.id === r.id), goB = !here ? btn('b.mini.main.pulse', [icon(go.st), `去${ANCHORS[go.st].zh}`], () => G.goGoal()) : null;
    const card = h('div.note.guide' + (this.gMin ? '.min' : '') + (need ? '.has-need' : '') + (need && H.length > 1 ? '.many' : ''), h('div.g-top', h('img', { src: G.thumbs.dish(r.id), alt: r.zh }), h('div', h('b', r.zh), h('div.g-bar', h('i', { style: { width: g.progress() * 100 + '%' } }))), this.gMin ? goB : null, btn('g-min', icon(this.gMin ? 'down' : 'minus'), () => { this.gMin = !this.gMin; this.paintGuide(); if (G.station) G.pad(); }, { 'aria-label': this.gMin ? '打開步驟卡' : '縮小步驟卡' })));
    if (!this.gMin) {
      card.append(h('p.g-step', go.collect ? (go.st === 'bowl' ? '大碗裡的準備好了，按粉紅色的按鈕倒出來' : '打好了！按粉紅色的按鈕倒出來') : s ? s[2] : '全部完成了！擺盤裝飾好，就可以端出去囉。')); if (who) card.append(h('p.g-req', icon('chat'), `${who.def.zh}：${who.order.req.zh}`)); if (s?.[3] && G.save.set.tips) card.append(h('p.g-tip', icon('info'), s[3]));
      const chip = (x) => { const t = s[0] === 'take' && x.h < x.n && ING[x.id], in1 = [SEA[x.id] ? h('i.pip', { '--c': SEA[x.id].col }) : h('img', { src: G.thumbs.ing(x.id), alt: '' }), h('small', (SEA[x.id] || ING[x.id]).zh), h('em', x.h >= x.n ? icon('check') : `${Math.floor(x.h)}/${x.n}`)]; return t && G.station ? btn('nd.tap', in1, () => G.fetch(x.id), { 'aria-label': `拿${ING[x.id].zh}`, fast: 1 }) : h('span.nd' + (x.h >= x.n ? '.ok' : ''), in1); }; // 要拿的食材可以直接點
      card.append(h('div.g-foot', need ? h('div.g-need', H.map(chip)) : null, h('div.g-row', btn('b.mini.soft', [icon('back')], () => { g.prev(); G.refresh(); }, { 'aria-label': '上一步' }), goB || h('span.g-n', `第 ${Math.min(n, g.i + 1)}／${n} 步`), btn('b.mini.soft', [icon('skip')], () => { g.skip(); G.refresh(); }, { 'aria-label': '跳過這一步' }))));
    }
    this.left.append(card);
  }
  // ── 走動時的畫面 ──
  buildHome() {
    const G = this.G, d = G.save.d; clear(this.top); clear(this.dock); clear(this.right); clear(this.left); clear(this.shelf); clear(this.plaque); this.dialE.classList.remove('show'); this.closeSea(true);
    this.top.append(h('div.chip.lv', { onclick: () => G.screens.collect('ach') }, h('b', 'Lv.' + d.lv), h('div', h('span', d.chef.name), h('div.xp', h('i', { style: { width: G.xpPct() * 100 + '%' } })))), h('div.sp1'), h('div.chip.coin', icon('coin'), this.coinE = h('b', String(d.coins))), this.menuBtn());
    if (G.service?.on) { const L = G.screens.orders(); if (L) this.left.append(L); this.dock.append(btn('dk.big', [icon('stove'), h('span', '去煮菜')], () => G.goStation(G.guide && !G.guide.finished ? G.guide.goal().st : 'fridge')), btn('dk', [icon('book'), h('span', '食譜書')], () => G.screens.recipes()), btn('dk', [icon('camera'), h('span', '拍照')], () => G.photo()), btn('dk', [icon('clock'), h('span', '提早打烊')], () => G.service.askClose())); }
    else this.dock.append(btn('dk', [icon('book'), h('span', '學食譜')], () => G.screens.recipes()), btn('dk', [icon('wand'), h('span', '自由料理')], () => G.screens.free()), btn('dk.big', [icon('shop'), h('span', '開店營業')], () => G.screens.shop()), btn('dk', [icon('sofa'), h('span', '布置餐廳')], () => G.deco.start()), btn('dk', [icon('album'), h('span', '收藏')], () => G.screens.collect()), btn('dk', [icon('up'), h('span', '升級')], () => G.screens.upgrades()));
    this.tk = ''; this.dockH();
  }
  // 下面那排按鈕有多高（直拿時會變兩排），搖桿和訊息要排在它上面
  dockH() { const r = this.dock.getBoundingClientRect(); if (r.height) document.body.style.setProperty('--dk', Math.round(innerHeight - r.top) + 'px'); }
  coins(n) { if (this.coinE) { this.coinE.textContent = n; this.coinE.parentNode.classList.remove('pop'); void this.coinE.offsetWidth; this.coinE.parentNode.classList.add('pop'); } }
  // 站點標記、客人泡泡：每一格更新位置
  bubble(key, el, get) { this.unbubble(key); const w = h('div.bub', el); this.world.append(w); this.bub.set(key, { w, get }); return w; }
  unbubble(key) { const b = this.bub.get(key); if (b) { b.w.remove(); this.bub.delete(key); } }
  frame() { for (const [, b] of this.bub) { const v = b.get(); if (!v) { b.w.style.visibility = 'hidden'; continue; } const p = this.project(v); b.w.style.visibility = p.z < 1 ? 'visible' : 'hidden'; b.w.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`; } }
  stationMarks(on) { for (const id of STATIONS) this.unbubble('st-' + id); if (!on) return; for (const id of STATIONS) { const a = ANCHORS[id], y = { fridge: 2.75, pantry: 2.6, oven: 1.75, stove: 1.85, blender: 1.75 }[id] || 1.55; const e = btn('mk', [icon(id), h('small', a.zh)], () => this.G.walkTo(id), { 'data-st': id }); this.bubble('st-' + id, e, () => (this.G.showMarks ? _w.set(a.p[0], y, a.p[2]) : null)); } }
}
const _w = new THREE.Vector3();
export { stars };
