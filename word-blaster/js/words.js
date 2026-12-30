// 單字資料：整理成出題用的樣子、挑字。不會新增或改寫單字表的內容。
import { lessonsFromCloud, bundled, slug } from './cloud-words.js?v=14';
export const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// 「feel / felt」只考第一個；「catch / caught a cold」是 catch a cold；括號裡的另一種說法不考
export function mainForm(en) {
  let s = en.replace(/\s*\([^)]*\)/g, '').trim();
  const [l, r] = s.split(/\s+\/\s+/);
  if (r) { const rest = r.split(/\s+/).slice(1); s = l.includes(' ') || !rest.length ? l : [l, ...rest].join(' '); }
  return s;
}
// 發音相同的字不能同時當選項
const SAME = ['son sun', 'flower flour', 'two too to', 'four for', 'eight ate', 'right write', 'sea see', 'meet meat', 'one won', 'week weak', 'buy by bye', 'hear here', 'there their', 'know no', 'new knew', 'wear where', 'hour our', 'blue blew', 'red read', 'son sun', 'mail male', 'tail tale', 'pear pair', 'whether weather', 'wait weight', 'road rode', 'sale sail', 'plane plain', 'past passed', 'piece peace', 'be bee', 'dear deer', 'eye i', 'aunt ant', 'hole whole', 'threw through', 'nose knows', 'would wood', 'way weigh', 'cent sent scent', 'board bored', 'break brake', 'clothes close', 'knight night'].map((s) => s.split(' '));
const sound = (s) => { const w = s.toLowerCase(); const g = SAME.find((x) => x.includes(w)); return g ? g[0] : w; };

// 中文有相同意思的字不能同時當選項
const senses = (w) => w.zh.replace(/[a-z]+\.\/?/g, '').split(/[；;]/).map((x) => x.replace(/（.*?）/g, '').trim()).filter(Boolean);

// 容易搞混的子音
const NEAR = { b: 'dpv', c: 'ksg', d: 'btp', f: 'vpt', g: 'jkc', h: 'nkf', j: 'gyd', k: 'cgt', l: 'rnt', m: 'nwb', n: 'mrl', p: 'bdt', q: 'gkp', r: 'lnw', s: 'czx', t: 'dlk', v: 'fbw', w: 'vrm', x: 'szk', y: 'ije', z: 'sxc' };
export const LEARNED = 3;   // 熟練度到 3 算學會

export class WordBank {
  constructor() { this.lessons = []; this.byId = new Map(); }
  async load() {
    this.lessons = (await lessonsFromCloud()).map((l) => ({ ...l, words: l.words.map((w) => { const say = mainForm(w.en); return { ...w, book: l.book, say, ask: w.audio !== false, phrase: /\s/.test(say), spell: w.type === '應用' && /^[A-Za-z]{2,}$/.test(say) }; }) }));
    this.byId = new Map(); for (const l of this.lessons) for (const w of l.words) this.byId.set(w.id, w);
  }
  // 舊版（第 3 冊）的學習紀錄照英文單字接到八上
  async migrate(save) {
    const old = /^b3-l\d/;
    if (![...Object.keys(save.lv), ...Object.keys(save.seen), ...Object.keys(save.wrong), ...save.met, ...(save.lessons || [])].some((k) => old.test(k))) return false;
    const map = new Map();
    for (const l of await bundled()) for (const w of l.words) {
      const same = this.byId.has(w.id) ? w.id : this.lessons.filter((x) => x.book === '八上').flatMap((x) => x.words).find((x) => slug(x.say) === slug(mainForm(w.en)))?.id;
      if (same) map.set(w.old, same);
    }
    const to = (k) => (old.test(k) ? map.get(k) : k), keys = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [to(k), v]).filter(([k]) => k));
    save.lv = keys(save.lv); save.seen = keys(save.seen); save.wrong = keys(save.wrong); save.met = save.met.map(to).filter(Boolean);
    if (save.lessons) save.lessons = save.lessons.map((k) => k.replace(/^b3-l(\d+)$/, 'g8a-L$1'));
    save.write(); return true;
  }
  pool(ids) { return this.lessons.filter((l) => ids.includes(l.id)).flatMap((l) => l.words).filter((w) => !this.mustOnly || w.must); }
  // 測驗用：錯過的字優先，再來是對戰中出現過的字、練得最少的字
  pick(n, ids, save) {
    const p = shuffle(this.pool(ids).filter((w) => w.ask));
    p.sort((a, b) => (save.wrong[b.id] ? 1 : 0) - (save.wrong[a.id] ? 1 : 0) || (save.met.includes(b.id) ? 1 : 0) - (save.met.includes(a.id) ? 1 : 0) || (save.seen[a.id] || 0) - (save.seen[b.id] || 0));
    return shuffle(p.slice(0, n));
  }
  // 對戰用：錯過的字和正在學的字輪流出現，再穿插新字，學會的字偶爾複習；最近出過的先跳過
  next(ids, save, recent) {
    const all = this.pool(ids).filter((w) => w.ask), p = all.filter((w) => !recent.includes(w.id)), l = p.length ? p : all;
    const lv = (w) => save.lv[w.id] || 0, bad = l.filter((w) => save.wrong[w.id]), mid = l.filter((w) => !save.wrong[w.id] && lv(w) > 0 && lv(w) < LEARNED), done = l.filter((w) => !save.wrong[w.id] && lv(w) >= LEARNED), fresh = l.filter((w) => !save.wrong[w.id] && !lv(w));
    const r = Math.random(), group = [[bad, 0.3], [mid, Math.min(0.62, mid.length * 0.12)], [done, Math.min(0.12, done.length * 0.03)], [fresh, 1]];
    let from = l, x = 0; for (const [g, p] of group) { if (!g.length) continue; x += p; if (r < x) { from = g; break; } }
    // 正在學的字：多半先出快學會的，早點學會再換下一批
    if (from === mid && Math.random() < 0.7) return shuffle(mid).sort((a, b) => lv(b) - lv(a))[0];
    return shuffle(from).sort((a, b) => (save.seen[a.id] || 0) - (save.seen[b.id] || 0))[0] || null;
  }
  // 對戰題目：越熟的字越難。剛學：看中文和發音選字；快學會：先只聽發音；學會了：缺一個字母
  battle(w, n, lv, voice = true) {
    const gap = lv >= LEARNED && w.spell && this.gap(w, n);
    return gap || { w, kind: lv >= LEARNED - 1 && voice ? 'listen' : 'read', options: this.options(w, n) };
  }
  gap(w, n) {
    const s = w.say, known = new Set([...this.byId.values()].flatMap((o) => o.en.toLowerCase().match(/[a-z]+/g)));
    const spots = shuffle([...s].map((_, i) => i).filter((i) => i && /[a-z]/.test(s[i]))).sort((a, b) => /[aeiou]/.test(s[b]) - /[aeiou]/.test(s[a])), i = spots[Math.random() < 0.7 ? 0 : Math.floor(Math.random() * spots.length)];
    if (i === undefined) return null;
    // 換上去會變成另一個單字的字母不能當選項
    const near = shuffle([...(/[aeiou]/.test(s[i]) ? 'aeiou' : NEAR[s[i]] || '')]), more = shuffle([...'aeiourstlnm']);
    const bad = [...new Set([...near, ...more])].filter((c) => c !== s[i] && !known.has((s.slice(0, i) + c + s.slice(i + 1)).toLowerCase())).slice(0, n - 1);
    return { w, kind: 'letter', mask: [s.slice(0, i), s.slice(i + 1)], options: shuffle([{ letter: s[i], say: s, good: true }, ...bad.map((c) => ({ letter: c, say: c }))]) };
  }
  // 單獨考單字：要再練的、快學會的、新的字輪流出，都學會了才複習
  study(n, ids, save, first = () => true) {
    const all = this.pool(ids).filter((w) => w.ask), lv = (w) => save.lv[w.id] || 0;
    const take = (list, n) => {
      const p = shuffle(list), bad = p.filter((w) => save.wrong[w.id]).slice(0, 4), rest = p.filter((w) => !bad.includes(w));
      const mid = rest.filter((w) => lv(w) > 0 && lv(w) < LEARNED).sort((a, b) => lv(b) - lv(a)).slice(0, 4);
      const others = rest.filter((w) => !mid.includes(w)).sort((a, b) => lv(a) - lv(b));
      return [...bad, ...mid, ...others].slice(0, n);
    };
    const a = take(all.filter(first), n);
    return shuffle([...a, ...take(all.filter((w) => !first(w)), n - a.length)]);
  }
  // 大約一半聽音選字、一半拼字；不能拼的（片語、認識字彙）一律選字
  questions(words) {
    const spell = new Set(shuffle(words.filter((w) => w.spell)).slice(0, Math.floor(words.length / 2)).map((w) => w.id));
    return words.map((w) => (spell.has(w.id) ? { type: 'spell', w, tiles: this.tiles(w.say) } : { type: 'choose', w, options: this.options(w) }));
  }
  options(w, n = 4) {
    const used = new Set([sound(w.say)]), out = [w], mine = senses(w);
    const all = shuffle([...this.byId.values()]);
    const score = (o) => (o.phrase === w.phrase ? 4 : 0) + (o.book === w.book ? 3 : 0) + (o.say[0].toLowerCase() === w.say[0].toLowerCase() ? 1.5 : 0) - Math.abs(o.say.length - w.say.length) * 0.4 + Math.random() * 2;
    for (const [o] of all.map((o) => [o, score(o)]).sort((a, b) => b[1] - a[1])) {
      if (out.length === n) break;
      if (used.has(sound(o.say)) || senses(o).some((x) => mine.includes(x))) continue;
      used.add(sound(o.say)); out.push(o);
    }
    return shuffle(out);
  }
  tiles(s) {
    const l = [...s.toLowerCase()], extra = shuffle([...'aeioulnrst'].filter((c) => !l.includes(c))).slice(0, 2);
    return shuffle([...l, ...extra]);
  }
  card(ids, save) {
    const p = this.pool(ids); if (!p.length) return null;
    const bad = p.filter((w) => save.wrong[w.id]), from = bad.length && Math.random() < 0.7 ? bad : p;
    return from[Math.floor(Math.random() * from.length)];
  }
}
