// 後台資料來源：RemoteApi＝伺服器（正式）；LocalApi＝只存在這個瀏覽器（單機試用，沒有登入也不能開房間）
import { cleanItem, itemKey } from '../shared/bank.js';
import { cleanSettings } from '../shared/config.js';
export class RemoteApi {
  constructor() { this.remote = true; }
  async call(m, p, b) { let r, j = null; try { r = await fetch('./api/' + p, { method: m, headers: m === 'GET' ? {} : { 'content-type': 'application/json' }, body: m === 'GET' ? undefined : JSON.stringify(b || {}), credentials: 'same-origin' }); } catch { throw new Error('連不到伺服器，請檢查網路。'); } try { j = await r.json(); } catch { } if (r.status === 401 && p.startsWith('t/')) { this.onout && this.onout(); throw new Error('登入時間到了，請重新登入。'); } if (!r.ok || !j) throw new Error(j && j.error || '伺服器出了一點問題。'); return j; }
  get(p) { return this.call('GET', p); } post(p, b) { return this.call('POST', p, b); }
}
const id = () => 'w' + Array.from(crypto.getRandomValues(new Uint8Array(5)), x => x.toString(16).padStart(2, '0')).join('');
export class LocalApi {
  constructor() { this.remote = false; let d = null; try { d = JSON.parse(localStorage.getItem('hb.bank') || 'null'); } catch { } this.d = { items: [], practice: [], settings: {}, snaps: [], ...(d || {}) }; }
  save() { try { localStorage.setItem('hb.bank', JSON.stringify(this.d)); } catch { this.d.snaps = []; try { localStorage.setItem('hb.bank', JSON.stringify(this.d)); } catch { throw new Error('這個瀏覽器的空間不夠，沒有存進去。請先匯出備份。'); } } }
  snap(why) { if (this.d.items.length) { this.d.snaps.unshift({ id: id(), at: Date.now(), why, n: this.d.items.length, items: this.d.items.map(i => ({ ...i })) }); this.d.snaps.length = Math.min(5, this.d.snaps.length); } }
  put(list, mode) { const have = new Map(this.d.items.map((x, i) => [itemKey(x), i])), ids = new Map(this.d.items.map((x, i) => [x.id, i])); let add = 0, upd = 0; const bad = []; list.forEach((o, i) => { const { item, error } = cleanItem(o || {}); if (error) { bad.push({ i, error }); return; } const at = item.id && ids.has(item.id) ? ids.get(item.id) : have.get(itemKey(item)); if (at === undefined) { item.id = id(); have.set(itemKey(item), this.d.items.length); ids.set(item.id, this.d.items.length); this.d.items.push(item); add++; } else { if (mode === 'skip') return; item.id = this.d.items[at].id; this.d.items[at] = item; have.set(itemKey(item), at); upd++; } }); this.save(); return { add, upd, bad, items: this.d.items }; }
  async get(p) { if (p === 't/bank') return { items: this.d.items, practice: this.d.practice, settings: cleanSettings(this.d.settings) }; if (p === 't/snaps') return { snaps: this.d.snaps }; if (p === 't/rooms') return { rooms: [] }; if (p === 't/reports') return { reports: [] }; throw new Error('單機試用沒有這個功能。'); }
  async post(p, b) {
    if (p === 't/items') { if (b.items.length > 1) this.snap('匯入前'); return this.put(b.items, b.mode); } if (p === 't/items/delete') { if (b.ids.length > 1) this.snap('刪除前'); const s = new Set(b.ids); this.d.items = this.d.items.filter(i => !s.has(i.id)); this.save(); return { n: s.size, items: this.d.items }; }
    if (p === 't/restore') { const l = b.snap ? (this.d.snaps.find(s => s.id === b.snap) || {}).items : b.items, good = (Array.isArray(l) ? l : []).filter(o => o && typeof o === 'object' && !cleanItem(o).error); if (!good.length) throw new Error('備份檔裡沒有可以用的題目。'); this.snap('還原前'); if (b.replace) this.d.items = []; return this.put(good); }
    if (p === 't/practice' || p === 't/settings') { if (p === 't/practice') this.d.practice = b.scopes; else this.d.settings = b; this.save(); return { ok: 1 }; } throw new Error('單機試用不能開多人房間，要先部署到伺服器。');
  }
}
