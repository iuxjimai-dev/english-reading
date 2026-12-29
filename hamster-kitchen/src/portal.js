// 給外面的網頁用的小窗口（之後要放進家庭入口時，不用改遊戲本體）
// 網址：?embed=1 用 postMessage 溝通、?home=../index.html 顯示回入口按鈕、?profile=名字 分開存檔
import { ACHS } from './game/content.js';
import { RECIPES } from './core/recipes.js';
const qs = new URLSearchParams(location.search), raw = qs.get('home') || '';
// 只接受同一個網站裡的網址，避免被帶到別的地方
export const HOME = (() => { if (!raw) return ''; try { const u = new URL(raw, location.href); return u.origin === location.origin && /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } })();
export function openPortal(G) {
  const prog = () => { const d = G.save.d; return { app: 'hamster-kitchen', version: __VER__, schema: d.v, level: d.lv, xp: d.xp, coins: d.coins, day: d.day, recipes: Object.keys(d.recipes).length, recipesTotal: RECIPES.length, achievements: Object.keys(d.ach).length, achievementsTotal: ACHS.length, friends: Object.keys(d.friends).length, lastPlayed: d.last }; };
  const api = { version: __VER__, getProgress: prog, exportSave: () => G.save.export(), importSave: (c) => { G.save.import(c); location.reload(); }, pause: () => { G.paused = true; G.audio.suspend(true); }, resume: () => { G.paused = false; G.audio.suspend(false); }, on: (e, f) => (e === 'saved' ? G.save.on('saved', () => f(prog())) : G.on(e, f)) }; window.HamsterKitchen = api;
  if (qs.get('embed') === '1' && window.parent !== window) { const post = (type, data) => { try { window.parent.postMessage({ source: 'hamster-kitchen', type, data }, location.origin); } catch { /* 不同網站就不送 */ } }; G.save.on('saved', () => post('progress', prog())); addEventListener('message', (e) => { if (e.origin !== location.origin || e.data?.target !== 'hamster-kitchen') return; if (e.data.type === 'getProgress') post('progress', prog()); else if (e.data.type === 'pause') api.pause(); else if (e.data.type === 'resume') api.resume(); }); post('ready', prog()); }
}
