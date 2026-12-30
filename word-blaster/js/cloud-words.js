// 單字來源：朗讀網站的 Google 試算表（「七上單字」這類分頁）。老師改試算表，遊戲重新打開就更新。
// 讀不到時用上次存在這台裝置的資料，再不行才用 data/words 裡內附的八上單字。
const BOOKS = [['七上', 'g7a'], ['七下', 'g7b'], ['八上', 'g8a'], ['八下', 'g8b'], ['九上', 'g9a'], ['九下', 'g9b']];
const CACHE = 'wordBlaster.sheet.v1';
const SHEET = typeof CONFIG !== 'undefined' && CONFIG.SHEET_ID ? CONFIG.SHEET_ID : '1BFH_UDhkpYkuMEqFUBIeBNCQq5MccfkbcEyFREYWR68';
const NO_ASK = ['g8a-L3-close'];   // 同形異音，聽發音會混淆

export const slug = (en) => en.toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'w';

export function parseCSV(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// 一個單字分頁 → 依課次分組。沒有「課次、單字、中文」欄的分頁（不存在的分頁會拿到別的內容）回傳空的
function parseTab(csv, code) {
  const t = parseCSV(csv), h = t.findIndex((r, i) => i < 5 && r.some((c) => c.trim() === '單字'));
  if (h < 0) return [];
  const head = t[h].map((c) => c.trim()), col = (r, name) => (head.indexOf(name) < 0 ? '' : String(r[head.indexOf(name)] ?? '').trim());
  if (!head.includes('中文') || !head.includes('課次')) return [];
  const lessons = new Map(), used = new Set(); let last = '';
  for (const r of t.slice(h + 1)) {
    let en = col(r, '單字'); const zh = col(r, '中文'); if (!en || !zh) continue;
    if (en === 'TRUE' || en === 'FALSE') en = en.toLowerCase();   // 試算表把 true 當成是非值
    last = col(r, '課次') || last; const n = +last.replace(/\D/g, ''); if (!n) continue;
    let id = `${code}-L${n}-${slug(en)}`; for (let k = 2; used.has(id); k++) id = `${code}-L${n}-${slug(en)}-${k}`; used.add(id);
    const pos = col(r, '詞性'), note = col(r, '備註'), must = col(r, '必背');
    if (!lessons.has(n)) lessons.set(n, []);
    lessons.get(n).push({ id, en, zh: pos ? `${pos} ${zh}` : zh, note, type: /認識字彙/.test(note) ? '認識' : '應用', must: !!must && !/^(否|不是?|no|n|0|false|x|×|✗|-)$/i.test(must), ...(NO_ASK.includes(id) ? { audio: false } : {}) });
  }
  return [...lessons].sort((a, b) => a[0] - b[0]).map(([n, words]) => ({ n, words }));
}

async function getText(tab, ms) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(`https://docs.google.com/spreadsheets/d/${encodeURIComponent(SHEET)}/gviz/tq?tqx=out:csv&headers=1&sheet=${encodeURIComponent(tab)}`, { cache: 'no-store', credentials: 'omit', signal: c.signal });
    if (!r.ok) throw new Error(`${tab} ${r.status}`); return await r.text();
  } finally { clearTimeout(t); }
}

async function fromSheet() {
  const [versions, ...tabs] = await Promise.all(['版本設定', ...BOOKS.map(([b]) => `${b}單字`)].map((t) => getText(t, 7000)));
  const ver = Object.fromEntries(parseCSV(versions).map((r) => [r[0]?.trim(), r[1]?.trim()])), seen = new Set(), out = [];
  BOOKS.forEach(([book, code], i) => {
    if (seen.has(tabs[i])) return; seen.add(tabs[i]);   // 不存在的分頁會拿到重複的內容
    for (const { n, words } of parseTab(tabs[i], code)) out.push({ id: `${code}-L${n}`, book, edition: ver[book] ? `${ver[book].replace(/版$/, '')}版` : '', lesson: `Lesson ${n}`, words });
  });
  if (!out.length) throw new Error('試算表裡沒有單字');
  return out;
}

const DIR = new URL('../data/words/', import.meta.url);
const json = async (f) => { const r = await fetch(new URL(f, DIR), { cache: 'no-cache' }); if (!r.ok) throw new Error(`${f} ${r.status}`); return r.json(); };
// 內附的八上單字（第 3 冊），換成和試算表一樣的代號
export async function bundled() {
  const index = await json('index.json');
  return Promise.all(index.map(async (l) => {
    const n = +l.lesson.replace(/\D/g, '');
    return { id: `g8a-L${n}`, book: '八上', edition: '', lesson: l.lesson, words: (await json(l.file)).words.map((w) => ({ ...w, old: w.id, must: true, id: `g8a-L${n}-${slug(w.en.split(' / ')[0])}` })) };
  }));
}

export async function lessonsFromCloud() {
  try {
    const l = await fromSheet();
    try { localStorage.setItem(CACHE, JSON.stringify(l)); } catch { /* 存不下就下次再讀 */ }
    return l;
  } catch (e) {
    console.warn('讀不到試算表', e);
    try { const l = JSON.parse(localStorage.getItem(CACHE)); if (Array.isArray(l) && l.length) return l; } catch { /* 沒有存過 */ }
    return bundled();
  }
}
