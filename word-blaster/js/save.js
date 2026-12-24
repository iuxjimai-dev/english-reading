// 進度只存在這台裝置。沒有姓名、帳號或任何個人資料。
const KEY = 'wordBlaster.save.v1';
const blank = () => ({ v: 1, unlocked: ['bubble'], practice: [], wrong: {}, seen: {}, right: 0, total: 0, met: [], boss: [], lv: {}, top: 0, got: [], wear: { look: 0, hat: '', back: '' }, lessons: null });
const num = (n, max = 1e7) => (Number.isFinite(n) && n > 0 ? Math.min(max, n) : 0);
const ID = /^[\w-]{1,40}$/;

// 讀進來的東西一律檢查過才用，壞掉的欄位用預設值
export function clean(d) {
  const o = blank(); if (!d || typeof d !== 'object' || d.v !== 1) return o;
  const ids = (a) => (Array.isArray(a) ? [...new Set(a.filter((x) => typeof x === 'string' && ID.test(x)))].slice(0, 3000) : []);
  o.unlocked = [...new Set(['bubble', ...ids(d.unlocked)])]; o.practice = ids(d.practice);
  for (const [k, v] of Object.entries(d.wrong || {})) if (ID.test(k) && v) o.wrong[k] = { n: Math.round(num(v.n, 999)) || 1, ok: Math.round(num(v.ok, 9)) };
  for (const [k, v] of Object.entries(d.seen || {})) if (ID.test(k) && num(v)) o.seen[k] = Math.round(num(v, 9999));
  o.right = Math.round(num(d.right)); o.total = Math.round(num(d.total)); o.met = ids(d.met); o.boss = ids(d.boss);
  // 每個字的熟練度 0 到 4、最多曾學會幾個字、看過的新造型、身上的造型
  for (const [k, v] of Object.entries(d.lv || {})) if (ID.test(k) && num(v)) o.lv[k] = Math.round(num(v, 4));
  o.top = Math.max(Math.round(num(d.top, 9999)), Object.values(o.lv).filter((v) => v >= 3).length); o.got = ids(d.got);
  if (d.wear && typeof d.wear === 'object') { const s = (v) => (typeof v === 'string' && ID.test(v) ? v : ''); o.wear = { look: Math.floor(num(d.wear.look, 4)), hat: s(d.wear.hat), back: s(d.wear.back) }; }
  if (Array.isArray(d.lessons)) o.lessons = ids(d.lessons);
  return o;
}
const sum = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36); };

export class Save {
  constructor() {
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* 讀不到就從頭開始 */ }
    this.set(d); this.ok = true;
  }
  set(d) { Object.assign(this, clean(d)); }
  data() { return clean(JSON.parse(JSON.stringify(this))); }
  write() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data())); this.ok = true; } catch { this.ok = false; }
    if (this.ok && !this.asked) { this.asked = true; navigator.storage?.persist?.().catch(() => {}); }
    return this.ok;
  }
  // 答錯記進錯字本；之後答對 2 次才移出
  answer(id, ok) {
    this.total++; this.seen[id] = (this.seen[id] || 0) + 1;
    const w = this.wrong[id];
    if (ok) { this.right++; if (w && ++w.ok >= 2) delete this.wrong[id]; } else this.wrong[id] = { n: (w?.n || 0) + 1, ok: 0 };
    // 答對升一級、答錯降一級，到 3 級算學會
    this.lv[id] = Math.max(0, Math.min(4, (this.lv[id] || 0) + (ok ? 1 : -1))); this.top = Math.max(this.top, this.learned());
    this.write();
  }
  learned(ids) { return ids ? ids.filter((i) => this.lv[i] >= 3).length : Object.values(this.lv).filter((v) => v >= 3).length; }
  exportCode() { const b = btoa(JSON.stringify(this.data())).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return `WB1.${b}.${sum(b)}`; }
  static parseCode(text) {
    const m = /^WB1\.([\w-]+)\.([a-z0-9]+)$/.exec(String(text).replace(/\s+/g, ''));
    if (!m || sum(m[1]) !== m[2]) return null;
    try { const d = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))); return d.v === 1 ? clean(d) : null; } catch { return null; }
  }
}
