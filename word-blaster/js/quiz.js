import { speak, hush, canSpeak } from './speech.js?v=10';

// 測驗畫面。run(題目, 選項) 回傳 Promise：{ right, total, wrong } 或 null（中途離開）
const $ = (id) => document.getElementById(id);
export class Quiz {
  constructor(save) {
    this.save = save; this.root = $('quiz');
    $('qSay').onclick = () => this.say();
    $('qNext').onclick = () => this.next();
    $('qLeave').onclick = () => this.finish(null);
    $('qHintBtn').onclick = () => { $('qHint').textContent = this.q.w.zh; $('qHintBtn').hidden = true; };
    $('qBack').onclick = () => this.back();
    addEventListener('keydown', (e) => this.key(e));
  }
  run(questions, { title, leave, hint = false }) {
    this.hint = hint;
    this.qs = questions; this.i = -1; this.right = 0; this.wrong = []; this.title = title;
    $('qLeave').hidden = !leave; this.root.hidden = false; this.next();
    return new Promise((r) => { this.done = r; });
  }
  finish(v) { clearTimeout(this.auto); hush(); this.root.hidden = true; this.q = null; this.done(v); }
  say() { if (this.q) speak(this.q.w.say, () => { if (this.q && !this.answered && !$('qHint').textContent) { $('qHintBtn').hidden = false; } }); }
  next() {
    clearTimeout(this.auto);
    if (++this.i >= this.qs.length) { this.finish({ right: this.right, total: this.qs.length, wrong: this.wrong }); return; }
    const q = this.q = this.qs[this.i]; this.answered = false; this.picked = [];
    $('qTitle').textContent = `${this.title}　${this.i + 1} / ${this.qs.length}`;
    $('qBar').style.width = `${this.i / this.qs.length * 100}%`;
    $('qAsk').textContent = q.type === 'choose' ? '聽發音，選出單字' : '聽發音，拼出單字';
    // 拼字題附中文；沒有語音功能時，選字題也改看中文作答
    $('qHint').textContent = q.type === 'spell' || this.hint || !canSpeak ? q.w.zh : '';
    $('qHintBtn').hidden = true; $('qResult').hidden = true; $('qNext').hidden = true; $('qResult').className = '';
    $('qOptions').hidden = q.type !== 'choose'; $('qSpell').hidden = q.type !== 'spell';
    if (q.type === 'choose') {
      $('qOptions').replaceChildren(...q.options.map((o) => { const b = document.createElement('button'); b.textContent = o.say; b.onclick = () => this.choose(o, b); return b; }));
    } else {
      $('qTiles').replaceChildren(...q.tiles.map((c, k) => { const b = document.createElement('button'); b.textContent = c; b.onclick = () => this.tile(k); return b; }));
      this.slots();
    }
    this.root.scrollTop = 0; this.say();
  }
  choose(o, b) {
    if (this.answered) return;
    const ok = o === this.q.w; b.classList.add(ok ? 'good' : 'miss');
    if (!ok) [...$('qOptions').children][this.q.options.indexOf(this.q.w)].classList.add('good');
    this.judge(ok);
  }
  slots() {
    const n = this.q.w.say.length;
    $('qSlots').replaceChildren(...Array.from({ length: n }, (_, k) => { const s = document.createElement('span'); s.textContent = this.picked[k] === undefined ? '' : this.q.tiles[this.picked[k]]; return s; }));
    [...$('qTiles').children].forEach((b, k) => { b.disabled = this.picked.includes(k); });
    $('qBack').disabled = !this.picked.length || this.answered;
  }
  tile(k) {
    const n = this.q.w.say.length;
    if (this.answered || this.picked.includes(k) || this.picked.length >= n) return;
    this.picked.push(k); this.slots();
    if (this.picked.length === n) { const ok = this.picked.map((i) => this.q.tiles[i]).join('') === this.q.w.say.toLowerCase(); $('qSlots').className = ok ? 'good' : 'miss'; this.judge(ok); this.slots(); }
  }
  back() { if (!this.answered && this.picked.length) { this.picked.pop(); this.slots(); } }
  judge(ok) {
    this.answered = true; const w = this.q.w; this.save.answer(w.id, ok);
    if (ok) this.right++; else this.wrong.push(w);
    $('qResult').hidden = false; $('qResult').className = ok ? 'good' : 'miss'; $('qHintBtn').hidden = true;
    $('qResult').replaceChildren(...[ok ? '答對了！' : '正確答案', w.en, w.zh].map((t, i) => { const e = document.createElement(i === 1 ? 'b' : 'span'); e.textContent = t; return e; }));
    $('qNext').hidden = false; $('qNext').textContent = this.i + 1 < this.qs.length ? '下一題' : this.hint ? '繼續' : '看結果';
    if (ok) this.auto = setTimeout(() => this.next(), 1400); else this.say();
    $('qNext').scrollIntoView({ block: 'nearest' });
  }
  key(e) {
    if (!this.q || this.root.hidden || e.ctrlKey || e.metaKey || e.altKey) return;
    const done = () => { e.preventDefault(); e.stopPropagation(); };
    if (this.answered) { if (e.code === 'Enter') { done(); if (!e.repeat) this.next(); } return; }
    if (e.code === 'Space') { done(); this.say(); return; }
    if (this.q.type === 'choose') { const n = Number(e.key); if (n >= 1 && n <= 4) { done(); $('qOptions').children[n - 1].click(); } return; }
    if (e.code === 'Backspace') { done(); this.back(); return; }
    // 用 code 判斷，注音輸入法開著也能打
    const c = /^Key([A-Z])$/.exec(e.code)?.[1].toLowerCase();
    if (c && !e.repeat) { done(); const k = this.q.tiles.findIndex((t, i) => t === c && !this.picked.includes(i)); if (k >= 0) this.tile(k); }
  }
}
