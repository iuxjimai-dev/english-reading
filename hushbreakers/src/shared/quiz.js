// 出題引擎：從題庫項目自動產生題目、干擾選項、錯題重現。完全用程式邏輯，不用 AI API。
import { QUIZ } from './config.js';
import { picOf } from './pics.js';

// ── 意思相近／同音，不可同時出現在選項裡 ──
const SYN = ['big large huge great giant', 'small little tiny', 'begin start', 'end finish', 'close shut near nearby', 'happy glad', 'sick ill', 'fast quick rapid', 'talk speak say tell', 'look see watch', 'hear listen', 'smart clever bright wise', 'pretty beautiful', 'cute lovely', 'choose pick', 'house home', 'bike bicycle', 'photo picture', 'movie film', 'phone telephone cellphone', 'tv television', 'mom mother', 'dad father', 'kid child', 'fall autumn', 'garbage trash rubbish', 'afraid scared', 'trip travel journey', 'shop store', 'road street', 'job work', 'buy get', 'maybe perhaps', 'often usually', 'almost nearly', 'famous popular', 'delicious yummy tasty', 'exciting excited', 'interesting interested', 'boring bored', 'surprising surprised', 'tiring tired', 'gift present', 'hard difficult', 'easy simple', 'rich wealthy', 'angry mad', 'stop quit', 'stone rock', 'sea ocean', 'plane airplane', 'taxi cab', 'subway mrt metro', 'soccer football', 'grandmother grandma', 'grandfather grandpa', 'lunchbox lunch', 'classmate friend', 'important necessary', 'help assist', 'real true', 'correct right', 'quiet silent', 'weather climate', 'typhoon storm', 'hurt injure', 'miss lose'];
const HOMO = ['sea see', 'two too to', 'there their', 'here hear', 'buy by bye', 'son sun', 'one won', 'eight ate', 'right write', 'know no', 'new knew', 'our hour', 'meet meat', 'week weak', 'wear where', 'four for', 'its it\'s', 'your you\'re', 'red read', 'blue blew', 'flower flour', 'pair pear', 'tail tale', 'wait weight', 'whole hole', 'piece peace', 'plane plain', 'road rode', 'sale sail', 'would wood', 'mail male', 'dear deer', 'i eye', 'be bee', 'nose knows', 'past passed'];
const group = list => { const m = new Map(); list.forEach((l, i) => l.split(' ').forEach(w => m.set(w, [...(m.get(w) || []), i]))); return (a, b) => { const x = m.get(a), y = m.get(b); return !!x && !!y && x.some(i => y.includes(i)); }; };
const isSyn = group(SYN), isHomo = group(HOMO);

export const normEn = s => String(s || '').toLowerCase().replace(/[’‘]/g, "'").replace(/\(.*?\)/g, ' ').replace(/[^a-z' -]/g, ' ').replace(/\s+/g, ' ').trim();
const stem = s => normEn(s).replace(/(ing|ed|es|s|ly|er)$/, '');
export const zhSenses = s => String(s || '').replace(/[（(［\[].*?[)）\]］]/g, '').split(/[；;，,、/／|]/).map(x => x.trim().replace(/^(使|去|被|把|在)(?=..)/, '').replace(/[的地得了著]$/, '').replace(/\s/g, '')).filter(Boolean);
function zhClose(a, b) {
  for (const x of zhSenses(a)) for (const y of zhSenses(b)) {
    if (x === y) return true;
    if (Math.min(x.length, y.length) >= 2 && (x.includes(y) || y.includes(x))) return true;
    const same = [...new Set(x)].filter(c => y.includes(c)).length, m = Math.min(x.length, y.length);
    if (m >= 2 && same / m > 0.6) return true;
  }
  return false;
}
export function ambiguous(a, b) {
  const x = normEn(a.en), y = normEn(b.en);
  return !x || !y || x === y || (stem(x) === stem(y) && stem(x).length > 2) || isSyn(x, y) || zhClose(a.zh, b.zh);
}

// 從題庫挑干擾選項：排除會有爭議的，再依「同詞性、同課、長度相近」挑
export function distractors(item, field, n, pool, rng, extraBad) {
  const own = (field === 'zh' ? item.dz : item.de) || [], out = own.slice(0, n), used = [item, ...out.map(t => ({ en: field === 'zh' ? '\u0000' + t : t, zh: field === 'zh' ? t : '\u0000' }))], seen = new Set([norm(item[field]), ...out.map(norm)]);
  const len = String(item[field]).length, posA = posKey(item.pos);
  const c = pool.filter(x => x.kind !== 'choice' && x.id !== item.id && x[field] && !ambiguous(item, x) && !(extraBad && extraBad(item, x)))
    .map(x => ({ x, s: (posKey(x.pos) === posA ? 3 : 0) + (x.lesson === item.lesson && x.book === item.book ? .8 : 0) + (x.topic && x.topic === item.topic ? .8 : 0) - Math.min(2, Math.abs(String(x[field]).length - len) * .18) + rng() * 2.2 }))
    .sort((a, b) => b.s - a.s);
  for (const { x } of c) { if (out.length >= n) break; const k = norm(x[field]); if (seen.has(k) || used.some(u => u !== item && u.id && ambiguous(u, x))) continue; seen.add(k); used.push(x); out.push(x[field]); }
  return out;
}
const norm = s => String(s).toLowerCase().replace(/\s+/g, '');
const posKey = p => { p = String(p || '').toLowerCase(); return /^(vt|vi|v|aux)/.test(p) ? 'v' : /^adv/.test(p) ? 'adv' : /^(adj|a\.)/.test(p) ? 'adj' : /^(ph|phr)/.test(p) ? 'ph' : /^n/.test(p) ? 'n' : p.slice(0, 3); };

export const letterCount = s => (String(s).match(/[a-z]/gi) || []).length;
const spellable = it => it.kind !== 'choice' && /^[a-z]{3,12}$/i.test(it.en);
const wordsOf = s => String(s || '').trim().split(/\s+/);
export function clozeOf(it) {
  if (!it.ex || it.kind === 'choice') return null; const w = normEn(it.en); if (!w || wordsOf(it.ex).length > 14) return null;
  const m = new RegExp('(^|[^a-z])(' + w.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&') + ')(?![a-z])', 'i').exec(it.ex); if (!m) return null;
  const at = m.index + m[1].length; return { q: it.ex.slice(0, at) + '____' + it.ex.slice(at + m[2].length), a: m[2], first: at === 0 };
}
export const orderable = it => it.kind !== 'choice' && it.ex && wordsOf(it.ex).length >= 4 && wordsOf(it.ex).length <= 8;

export function canMake(it, type) {
  if (it.block && it.block.includes(type)) return false;
  if (it.kind === 'choice') return type === 'choice';
  switch (type) {
    case 'choice': return false;
    case 'pic': return !!(it.img || picOf(it.en));
    case 'cloze': return !!clozeOf(it);
    case 'miss': return spellable(it);
    case 'build': return spellable(it);
    case 'order': return !!orderable(it);
    default: return true;
  }
}

// 產生一題。回傳 null 表示這個字不適合這種題型
export function makeQuestion(it, type, pool, rng) {
  if (!canMake(it, type)) return null;
  const q = { type, item: it.id, en: it.kind === 'choice' ? it.en : it.en, zh: it.zh, p: '', s: '', say: '', img: '', o: null, a: -1, oz: false };
  const four = (right, field, bad) => { const d = distractors(it, field, 3, pool, rng, bad); if (!d.length) return false; q.o = rng.shuffle([right, ...d]); q.a = q.o.indexOf(right); q.oz = field === 'zh'; return true; };
  const homo = (a, b) => isHomo(normEn(a.en), normEn(b.en));
  switch (type) {
    case 'en2zh': q.p = it.en; q.s = it.pos || ''; q.say = it.en; return four(it.zh, 'zh') ? q : null;
    case 'zh2en': q.p = it.zh; q.s = it.pos || ''; return four(it.en, 'en') ? q : null;
    case 'listen': q.say = it.en; return four(it.zh, 'zh', homo) ? q : null;
    case 'listenEn': q.say = it.en; return four(it.en, 'en', homo) ? q : null;
    case 'pic': q.img = it.img || picOf(it.en); return four(it.en, 'en', (a, b) => !!(b.img || picOf(b.en)) && (b.img || picOf(b.en)) === (a.img || picOf(a.en))) ? q : null;
    case 'cloze': { const c = clozeOf(it); q.p = c.q; q.s = it.exZh || it.zh; if (!four(it.en, 'en')) return null; q.o = q.o.map(x => c.first ? x[0].toUpperCase() + x.slice(1) : x); q.full = it.ex; return q; }
    case 'choice': { const w = (it.de || []).slice(0, 3); if (!w.length) return null; q.p = it.q; q.s = '';   // 說明等答完才顯示，免得直接提示答案
      q.o = rng.shuffle([it.en, ...w]); q.a = q.o.indexOf(it.en); q.full = it.q.replace(/_{2,}/, it.en); return q; }
    case 'miss': case 'build': {
      const w = it.en.toLowerCase(), L = w.length, slots = w.split(''); let hide;
      if (type === 'build') hide = rng.shuffle([...slots.keys()].filter(i => i || L <= 6)).slice(0, Math.min(6, L - (L > 6 ? 1 : 0)));
      else { const v = [...slots.keys()].filter(i => i && /[aeiou]/.test(w[i])), c = [...slots.keys()].filter(i => i && !v.includes(i)); hide = [...rng.shuffle(v), ...rng.shuffle(c)].slice(0, L > 6 ? 3 : 2); }
      const tiles = hide.map(i => w[i]); if (type === 'miss') { const extra = rng.shuffle('aeioursltn'.split('').filter(c => !tiles.includes(c))).slice(0, 3); tiles.push(...extra); }
      q.p = it.zh; q.s = it.pos || ''; q.say = it.en; q.slots = slots.map((c, i) => hide.includes(i) ? null : c); q.tiles = mix(tiles, rng, w); q.sol = w; return q;
    }
    case 'order': { const ws = wordsOf(it.ex); q.p = it.exZh || it.zh; q.s = ''; q.slots = ws.map(() => null); q.tiles = mix(ws.map((x, i) => i ? x : x), rng, ws.join(' ')); q.sol = ws.join(' '); q.words = true; q.full = it.ex; return q; }
  }
  return null;
}
function mix(t, rng, sol) { let r = t; for (let i = 0; i < 6; i++) { r = rng.shuffle(t); if (r.join('') !== t.join('')) break; } return r; }
export function checkTiles(q, order) {
  if (!Array.isArray(order)) return false; let k = 0; const used = new Set(), need = q.slots.filter(s => s === null).length; if (order.length !== need) return false;
  const out = q.slots.map(s => { if (s !== null) return s; const i = order[k++]; if (!Number.isInteger(i) || used.has(i) || i < 0 || i >= q.tiles.length) return '\u0000'; used.add(i); return q.tiles[i]; });
  return out.join(q.words ? ' ' : '') === q.sol;
}
// 給玩家看的版本（不含答案）
export const publicView = (q, id) => ({ id, type: q.type, p: q.p, s: q.s, say: q.say, img: q.img, o: q.o, oz: q.oz, slots: q.slots, tiles: q.tiles, words: q.words, n: q.redo ? 1 : 0 });

// ── 每位玩家自己的牌組：錯題優先重現、逐步加入新字 ──
export class Deck {
  constructor(items, opt) { this.pool = items; this.types = opt.types; this.safe = opt.safe; this.boost = opt.boost ?? 3; this.rng = opt.rng; this.t = 0; this.st = new Map(); this.recent = []; this.byId = new Map(items.map(i => [i.id, i])); this.lastTypes = [];
    const past = opt.past || {}; this.queue = this.rng.shuffle(items).sort((a, b) => (past[b.id] || 0) - (past[a.id] || 0)); this.active = []; this.refill(); }
  rec(id) { let r = this.st.get(id); if (!r) this.st.set(id, r = { r: 0, w: 0, s: 0, due: 0, ms: 0 }); return r; }
  refill() { const live = this.active.filter(i => this.rec(i.id).s < 2).length; for (let n = live; n < QUIZ.window && this.queue.length; n++) this.active.push(this.queue.shift()); }
  pick() {
    let best = null, bs = -1; const w = [];
    let sum = 0;
    for (const it of this.active) {
      if (this.recent.includes(it.id) && this.active.length > this.recent.length) { w.push(0); continue; }
      const r = this.st.get(it.id); let v = 1;
      if (r) { v = r.w > 0 && r.s < 2 ? 1 + this.boost * Math.min(3, r.w - r.s * .5) : 1 / (1 + r.s * .9); if (r.due > this.t) v *= .08; else if (r.due) v *= 2.5; }
      w.push(Math.max(.02, v)); sum += w[w.length - 1];
    }
    let x = this.rng() * sum; for (let i = 0; i < w.length; i++) { x -= w[i]; if (w[i] > 0 && x <= 0) return this.active[i]; }
    return this.active[this.rng.int(this.active.length)];
  }
  next({ speak = true, item = null, safe = false, avoid = null } = {}) {
    this.t++;
    const allow = (safe ? this.safe : this.types).filter(t => speak || (t !== 'listen' && t !== 'listenEn'));
    for (let k = 0; k < 14; k++) {
      const it = item && k < 4 ? item : k > 9 ? this.rng.pick(this.pool) : this.pick(), r = this.st.get(it.id);
      let ts = allow.filter(t => canMake(it, t)); if (!ts.length && !safe && it.kind !== 'choice' && k > 5) ts = ['en2zh', 'zh2en'];
      if (!ts.length) continue;
      let type;
      if (!safe && (!r || (r.w > 0 && r.s === 0)) && it.kind !== 'choice') { const easy = ts.filter(t => t === 'en2zh' || t === 'pic' || t === 'listen'); type = this.rng.pick(easy.length && this.rng() < .75 ? easy : ts); }
      else { const fresh = ts.filter(t => !this.lastTypes.includes(t)); type = this.rng.pick(fresh.length ? fresh : ts); }
      const q = makeQuestion(it, type, this.pool, this.rng); if (!q) continue;
      this.recent.push(it.id); if (this.recent.length > Math.min(3, this.active.length - 1)) this.recent.shift();
      this.lastTypes.push(type); if (this.lastTypes.length > 2) this.lastTypes.shift();
      return q;
    }
    return null;
  }
  grade(q, ok, ms = 0) { const r = this.rec(q.item); if (ok) { r.r++; r.s++; r.due = this.t + 3 + r.s * 3; r.ms += ms; } else { r.w++; r.s = 0; r.due = this.t + 3; } this.refill(); }
  report() { const out = []; for (const [id, r] of this.st) if (r.r || r.w) { const it = this.byId.get(id); if (it) out.push({ id, en: it.kind === 'choice' ? it.q.replace(/_{2,}/, it.en) : it.en, zh: it.zh, r: r.r, w: r.w, lv: r.w > 0 && r.s < 2 ? 0 : r.s >= 2 ? 2 : 1 }); } return out; }
}

// 檢查題庫能不能開場
export function checkPool(items, types) {
  const words = items.filter(i => i.kind !== 'choice'), usable = items.filter(i => types.some(t => canMake(i, t)));
  if (!items.length) return '這個範圍還沒有單字';
  if (words.length < 4 && !items.some(i => i.kind === 'choice')) return '至少要 4 個單字才能出選擇題';
  if (usable.length < 4) return '選的題型能用的題目太少，請多選幾種題型或加入更多單字';
  return '';
}
