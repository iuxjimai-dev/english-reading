// 單字資料：讀檔、整理成出題用的樣子、挑字。不會新增或改寫單字表的內容。
const DIR = new URL('../data/words/', import.meta.url);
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
const senses = (w) => w.zh.replace(/[a-z]+\./g, '').split(/[；;]/).map((x) => x.replace(/（.*?）/g, '').trim()).filter(Boolean);

export class WordBank {
  constructor() { this.lessons = []; this.byId = new Map(); }
  async load() {
    const get = async (f) => { const r = await fetch(new URL(f, DIR), { cache: 'no-cache' }); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };
    const index = await get('index.json');
    this.lessons = await Promise.all(index.map(async (l) => {
      const words = (await get(l.file)).words.map((w) => {
        const say = mainForm(w.en);
        return { ...w, say, ask: w.audio !== false, phrase: /\s/.test(say), spell: w.type === '應用' && /^[A-Za-z]{2,}$/.test(say) };
      });
      return { id: l.file.replace(/\.json$/, ''), book: l.book, lesson: l.lesson, words };
    }));
    for (const l of this.lessons) for (const w of l.words) this.byId.set(w.id, w);
  }
  pool(ids) { return this.lessons.filter((l) => ids.includes(l.id)).flatMap((l) => l.words); }
  // 測驗用：錯過的字優先，再來是對戰中出現過的字、練得最少的字
  pick(n, ids, save) {
    const p = shuffle(this.pool(ids).filter((w) => w.ask));
    p.sort((a, b) => (save.wrong[b.id] ? 1 : 0) - (save.wrong[a.id] ? 1 : 0) || (save.met.includes(b.id) ? 1 : 0) - (save.met.includes(a.id) ? 1 : 0) || (save.seen[a.id] || 0) - (save.seen[b.id] || 0));
    return shuffle(p.slice(0, n));
  }
  // 對戰用：一半機會先出錯過的字，否則挑練得最少的；最近出過的先跳過
  next(ids, save, recent) {
    const all = this.pool(ids).filter((w) => w.ask), p = all.filter((w) => !recent.includes(w.id)), l = p.length ? p : all;
    const bad = l.filter((w) => save.wrong[w.id]), from = bad.length && Math.random() < 0.5 ? bad : l;
    return shuffle(from).sort((a, b) => (save.seen[a.id] || 0) - (save.seen[b.id] || 0))[0] || null;
  }
  // 大約一半聽音選字、一半拼字；不能拼的（片語、認識字彙）一律選字
  questions(words) {
    const spell = new Set(shuffle(words.filter((w) => w.spell)).slice(0, Math.floor(words.length / 2)).map((w) => w.id));
    return words.map((w) => (spell.has(w.id) ? { type: 'spell', w, tiles: this.tiles(w.say) } : { type: 'choose', w, options: this.options(w) }));
  }
  options(w, n = 4) {
    const used = new Set([sound(w.say)]), out = [w], mine = senses(w);
    const all = shuffle([...this.byId.values()]);
    const score = (o) => (o.phrase === w.phrase ? 4 : 0) + (o.say[0].toLowerCase() === w.say[0].toLowerCase() ? 1.5 : 0) - Math.abs(o.say.length - w.say.length) * 0.4 + Math.random() * 2;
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
