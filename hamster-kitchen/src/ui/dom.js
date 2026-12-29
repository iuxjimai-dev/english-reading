// 小小的畫面工具：做元素、按鈕、面板
import { ic } from './icons.js';
export const h = (sel, o, ...kids) => {
  const [t, ...c] = sel.split('.'), e = document.createElement(t || 'div'); if (c.length) e.className = c.join(' ');
  if (o && (typeof o !== 'object' || o instanceof Node || Array.isArray(o))) { kids.unshift(o); o = null; }
  for (const k in o || {}) { const v = o[k]; if (v == null || v === false) continue; if (k === 'html') e.innerHTML = v; else if (k === 'style') Object.assign(e.style, v); else if (k.startsWith('--')) e.style.setProperty(k, v); else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className += ' ' + v; else e.setAttribute(k, v === true ? '' : v); }
  const add = (x) => { if (x == null || x === false) return; if (Array.isArray(x)) x.forEach(add); else e.append(x instanceof Node ? x : document.createTextNode(x)); }; kids.forEach(add); return e;
};
export const icon = (n, c) => { const s = document.createElement('span'); s.className = 'i ' + (c || ''); s.innerHTML = ic(n); return s; };
// 按鈕：手指按下去有音效，點完才執行；400 毫秒內不會連點兩次
export const btn = (cls, kids, fn, o = {}) => { let last = 0; return h('button.' + cls, { type: 'button', ...o, onclick: (e) => { e.stopPropagation(); const n = performance.now(); if (n - last < (o.fast ? 60 : 260)) return; last = n; btn.snd?.(o.snd); fn?.(e); } }, kids); };
export const stars = (n, max = 5) => h('span.stars', Array.from({ length: max }, (_, i) => icon(i < n ? 'star' : 'star0', i < n ? 'on' : 'off')));
export const clear = (e) => { while (e.firstChild) e.firstChild.remove(); return e; };
