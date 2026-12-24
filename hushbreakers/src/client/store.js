// 存在這台裝置的資料：設定、暱稱造型、單字練習紀錄。不含任何個人資料，也不會上傳。
const get = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem('hb.' + k) || '{}') }; } catch { return { ...d }; } };
const put = (k, v) => { try { localStorage.setItem('hb.' + k, JSON.stringify(v)); return true; } catch { return false; } };
export const prefs = get('prefs', { music: 55, sfx: 80, sens: 100, invert: false, quality: '', voiceURI: '', rate: 90, speak: true, auto: true, calm: false, seen: 0, assist: true, slow: true, games: 0, tips: {} });
export const savePrefs = () => put('prefs', prefs);
export const me = get('me', { name: '', form: 'bell' });
export const saveMe = () => put('me', me);
export const solo = get('solo', { source: 'demo', lessons: [], mode: 'ffa', difficulty: 'easy', bots: 4, minutes: 4, win: 'score', target: 0, types: null });
export const saveSolo = () => put('solo', solo);
export const log = get('log', { words: {}, games: [] });
const key = w => w.en.toLowerCase() + '|' + w.zh;
export function record(r, mine, meta) {
  const day = new Date().toISOString().slice(0, 10);
  for (const w of mine.words) { const k = key(w), o = log.words[k] || (log.words[k] = { en: w.en, zh: w.zh, r: 0, w: 0, lv: 1, t: 0 }); o.r += w.r; o.w += w.w; o.lv = w.lv === 0 ? 0 : w.lv === 2 ? 2 : Math.max(o.lv, 1); o.t = Date.now(); }
  const ks = Object.keys(log.words); if (ks.length > 1500) ks.sort((a, b) => log.words[a].t - log.words[b].t).slice(0, ks.length - 1500).forEach(k => delete log.words[k]);
  log.games.push({ day, won: mine.won, score: mine.score, ok: mine.st.ok, no: mine.st.no, elims: mine.st.elims, best: mine.st.best, ...meta }); if (log.games.length > 200) log.games.splice(0, log.games.length - 200); return put('log', log);
}
// 以前常錯的字先出現
export const pastFor = items => { const o = {}; for (const i of items) { const w = log.words[key(i)]; if (w && w.lv === 0) o[i.id] = 2; else if (w && w.lv === 2) o[i.id] = -1; } return o; };
export const clearLog = () => { log.words = {}; log.games = []; put('log', log); };
export const localBank = () => { try { const b = JSON.parse(localStorage.getItem('hb.bank') || 'null'); return b && Array.isArray(b.items) ? b.items : []; } catch { return []; } };
