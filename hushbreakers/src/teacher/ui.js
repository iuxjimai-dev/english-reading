// 後台共用小工具：轉義、提示、對話框、存檔、複製
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const when = t => { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
export const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '—';

export function toast(text) {
  $$('.toast').forEach(e => e.remove());
  const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = text;
  (document.querySelector('dialog[open]') || document.body).append(d); setTimeout(() => d.remove(), 3600);
}

// 按鈕按下去到完成前不能再按；失敗會顯示原因
export async function busy(btn, f) {
  if (btn && btn.disabled) return; if (btn) btn.disabled = true;
  try { return await f(); } catch (e) { toast(e.message || String(e)); } finally { if (btn && btn.isConnected) btn.disabled = false; }
}

// 事件代理：data-a（點）、data-i（輸入）、data-c（改變）
export function wire(root, acts) {
  root.onclick = e => { const b = e.target.closest('[data-a]'); if (b && root.contains(b) && acts[b.dataset.a]) acts[b.dataset.a](b, e); };
  root.oninput = e => { const b = e.target.closest('[data-i]'); if (b && acts[b.dataset.i]) acts[b.dataset.i](b, e); };
  root.onchange = e => { const b = e.target.closest('[data-c]'); if (b && acts[b.dataset.c]) acts[b.dataset.c](b, e); };
  root.onsubmit = e => { e.preventDefault(); const f = e.target.dataset.s; if (f && acts[f]) acts[f](e.target, e); };
}

export function dialog(html, acts = {}, cls = '') {
  const d = document.createElement('dialog'); d.className = cls; d.innerHTML = `<div class="in">${html}</div>`; document.body.append(d);
  d.close2 = () => { d.close(); d.remove(); }; d.addEventListener('close', () => d.remove());
  wire(d, { close: () => d.close2(), ...acts }); d.showModal(); return d;
}
export const ask = (title, text, ok = '確定', danger = false) => new Promise(res => {
  let v = false; const d = dialog(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="bar" style="margin-top:18px;justify-content:flex-end"><button class="b" data-a="close">取消</button><button class="b ${danger ? 'd' : 'p'}" data-a="yes">${esc(ok)}</button></div>`, { yes: () => { v = true; d.close2(); } }, 'sm');
  d.addEventListener('close', () => res(v));
});

export const framed = () => { try { return window.self !== window.top; } catch { return true; } };
export async function copy(text) { try { await navigator.clipboard.writeText(text); toast('已複製'); return true; } catch { return false; } }
// 存成檔案。嵌在別的頁面裡時瀏覽器不給下載，改成顯示文字讓老師複製。
export function save(name, text, type = 'text/plain') {
  if (framed()) { const d = dialog(`<h2>${esc(name)}</h2><p class="sub">這個瀏覽環境不能直接下載。請全選複製，貼到記事本後存成「${esc(name)}」。</p><textarea rows="14" readonly style="margin:12px 0"></textarea><div class="bar"><button class="b p" data-a="cp">複製全部</button><button class="b" data-a="close">關閉</button></div>`, { cp: async () => { const t = $('textarea', d); t.select(); if (!await copy(t.value)) document.execCommand('copy') && toast('已複製'); } }); $('textarea', d).value = text; return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const say = t => { try { const s = speechSynthesis, u = new SpeechSynthesisUtterance(t); const v = s.getVoices().find(v => /en[-_]US/i.test(v.lang)); if (v) u.voice = v; u.lang = 'en-US'; u.rate = .9; s.cancel(); s.speak(u); } catch { toast('這個瀏覽器不能播放語音'); } };
export const dayTag = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
