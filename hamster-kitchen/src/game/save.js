// 存檔：所有 key 都以 hamsterKitchen. 開頭，不會碰到其他網頁的資料
// 網址加 ?profile=名字 可以分開存（之後要整合到家庭入口時用）
import { Emitter, today } from '../core/util.js';
const qs = new URLSearchParams(location.search), prof = (qs.get('profile') || '').replace(/[^\w-]/g, '').slice(0, 24);
export const PROFILE = prof;
const K = 'hamsterKitchen.' + (prof ? `p.${prof}.` : ''), KS = K + 'save.v1', KB = K + 'backup.v1', KT = 'hamsterKitchen.settings.v1';
let mem = {}; // 瀏覽器不給存的時候（私密瀏覽）放這裡，至少這次玩得下去
const get = (k) => { try { return localStorage.getItem(k) ?? mem[k] ?? null; } catch { return mem[k] ?? null; } };
const put = (k, v) => { mem[k] = v; try { localStorage.setItem(k, v); return true; } catch { return false; } };
// 這個瀏覽器給不給存？（無痕模式、關掉網站資料時不行）
export const canStore = () => { try { localStorage.setItem(K + 't', '1'); localStorage.removeItem(K + 't'); return true; } catch { return false; } };
export const SCHEMA = 1;
export const fresh = () => ({
  v: SCHEMA, created: today(), last: today(), story: 0, shop: '倉鼠幸福小廚房', chef: { name: '小主廚', fur: 'golden', hat: 'chef', apron: '#c9b2e6' },
  coins: 120, xp: 0, lv: 1, day: 1, plays: 0,
  recipes: {}, // id → { n 做過幾次, best 最高分, stars, first 日期 }
  hidden: [], sigs: [], album: [], friends: {}, owned: { set_wood: 2, plant_fern: 1, rug_round: 1, pic_hamster: 1 }, floors: ['oak'], walls: ['lilac'],
  layout: null, up: {}, ach: {}, stats: { served: 0, perfect: 0, five: 0, failed: 0, mystery: 0, creative: 0, improved: 0, days: 0, special: 0, garnish: 0, coins: 0, free: 0, learn: 0, chop: 0, crack: 0, party: 0 }, seen: {}, events: {}, plates: {}, theme: '',
});
// 種類對不上的欄位（例如金幣變成文字）用預設值，不讓一個壞掉的欄位拖垮整份存檔
const kind = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const merge = (a, b) => {
  for (const k in b) {
    const x = a[k], y = b[k]; if (y === undefined || k === '__proto__') continue;
    if (x !== undefined && x !== null) { if (kind(x) !== kind(y) || (typeof y === 'number' && !Number.isFinite(y))) continue; if (kind(x) === 'object') { merge(x, y); continue; } }
    a[k] = y;
  } return a;
};
export function parseSave(txt) { const o = JSON.parse(txt); if (!o || typeof o !== 'object' || !o.v || !o.recipes) throw new Error('not a save'); if (o.v > SCHEMA) throw new Error('newer'); return merge(fresh(), o); }
export class Save extends Emitter {
  constructor() { super(); this.ok = true; this.d = fresh(); this.isNew = true; const t = get(KS); if (t) { try { this.d = parseSave(t); this.isNew = false; } catch { put(KB, t); const b = get(KB + '.good'); if (b) try { this.d = parseSave(b); this.isNew = false; } catch { /* 重新開始 */ } } } this.set = { music: 0.55, sfx: 0.8, q: 'auto', en: true, tips: true, slow: false, hand: 'right', haptic: true, ...safe(get(KT)) }; }
  write() { this.d.last = today(); const t = JSON.stringify(this.d); this.ok = put(KS, t); if (!this.ok && canStore()) { // 空間不夠：先拿掉舊照片再試一次
      while (!this.ok && this.d.album.length > 6) { const i = this.d.album.findIndex((a) => !a.fav); this.d.album.splice(i < 0 ? 0 : i, 1); this.ok = put(KS, JSON.stringify(this.d)); } } this.dirty = 0; this.emit('saved', this.ok); if (!this.ok && !this.warned) { this.warned = 1; this.emit('nosave'); } return this.ok; }
  touch() { if (this.dirty) return; this.dirty = 1; clearTimeout(this.tm); this.tm = setTimeout(() => this.write(), 500); }
  writeSet() { put(KT, JSON.stringify(this.set)); }
  goodCopy() { put(KB + '.good', JSON.stringify({ ...this.d, album: [] })); }
  export() { const s = JSON.stringify({ ...this.d, album: this.d.album.map((a) => ({ ...a, img: '' })) }); return 'HK1.' + btoa(unescape(encodeURIComponent(s))); }
  import(code) { const c = code.trim().replace(/\s+/g, ''); if (!c.startsWith('HK1.')) throw new Error('格式不對'); const o = parseSave(decodeURIComponent(escape(atob(c.slice(4))))); this.d = o; this.isNew = false; this.write(); this.goodCopy(); }
  reset() { this.d = fresh(); this.isNew = true; this.write(); }
}
function safe(t) { try { return JSON.parse(t) || {}; } catch { return {}; } }
