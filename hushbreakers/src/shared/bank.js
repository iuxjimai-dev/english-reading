// 題庫格式與匯入解析（瀏覽器、伺服器共用）。伺服器一定會再跑一次 cleanItem。
import { COMBAT_TYPES, SAFE_TYPES } from './config.js';
import { PICS, picOf } from './pics.js';
export const FIELDS = ['en', 'zh', 'pos', 'ex', 'exZh', 'grade', 'book', 'lesson', 'topic', 'img', 'q'];
export const FIELD_NAMES = { en: '英文', zh: '中文', pos: '詞性', ex: '例句', exZh: '例句翻譯', grade: '年級', book: '冊別', lesson: '課次', topic: '主題', img: '圖示', q: '句型題幹', de: '英文誘答', dz: '中文誘答' };
const ALIAS = {
  en: ['英文', '單字', '英文單字', '英單', 'word', 'words', 'english', 'en', 'vocabulary', 'vocab', '片語', '正解', '答案', 'answer'],
  zh: ['中文', '中文詞義', '詞義', '中文意思', '意思', '解釋', '中譯', '翻譯', 'chinese', 'meaning', 'zh', 'definition', '說明'],
  pos: ['詞性', 'pos', 'part of speech', '詞類'], ex: ['例句', '英文例句', 'example', 'sentence', 'example sentence', '英文句子'],
  exZh: ['例句翻譯', '例句中譯', '例句中文', '中文翻譯', 'translation'], grade: ['年級', 'grade'], book: ['冊別', '冊', 'book', '冊次', 'volume'],
  lesson: ['課次', '課', 'lesson', 'unit', '單元', 'l'], topic: ['主題', '分類', 'topic', 'theme', 'category', '自訂主題'], img: ['圖示', '圖片', '圖', 'emoji', 'image', 'icon'],
  q: ['題目', '題幹', '句型題幹', '句型題', 'question'], w1: ['誘答1', '錯誤選項1', '選項2', 'wrong1'], w2: ['誘答2', '錯誤選項2', '選項3', 'wrong2'], w3: ['誘答3', '錯誤選項3', '選項4', 'wrong3'], de: ['英文誘答', '誘答'], dz: ['中文誘答'],
};
const HEAD = new Map(); for (const [k, v] of Object.entries(ALIAS)) for (const a of v) HEAD.set(a, k);
const CJK = /[\u3400-\u9fff\uf900-\ufaff]/, POS = /^(n|v|vt|vi|adj|adv|a|ad|prep|conj|pron|aux|art|int|interj|num|det|ph|phr|phrase|pl|abbr|名|動|形|副|介|連|代|助|感|片語|名詞|動詞|形容詞|副詞|介系詞|連接詞|代名詞|助動詞|感嘆詞|數詞|冠詞)(\.|\b)?([\s/,&]*(n|v|vt|vi|adj|adv|prep|conj|pron|aux)\.?)*$/i;

export function parseTable(text) {                        // CSV／TSV（含引號），自動判斷分隔
  text = String(text).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  const first = text.split('\n').find(l => l.trim()) || '', sep = first.includes('\t') || (text.match(/\t/g) || []).length > 2 ? '\t' : (first.includes(',') || (text.match(/,/g) || []).length >= text.split('\n').length * .7) ? ',' : '\t';
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) { const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && cell.trim() === '') { quoted = true; cell = ''; } else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; } else cell += c; }
  row.push(cell); rows.push(row);
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(c => c));
}
export function guessColumns(rows) {
  for (let i = 0; i < Math.min(5, rows.length); i++) { const m = rows[i].map(c => HEAD.get(c.toLowerCase().replace(/\s+/g, ' ').replace(/[：:*]/g, '').trim()) || ''); if (m.includes('en') && (m.includes('zh') || m.includes('q')) || (m.includes('en') && m.length === 1)) return { header: i, map: dedupe(m) }; }
  const body = rows.slice(0, 40), n = Math.max(...body.map(r => r.length)), map = Array(n).fill(''), score = [];
  for (let c = 0; c < n; c++) { const v = body.map(r => r[c] || '').filter(Boolean), f = t => v.length ? v.filter(t).length / v.length : 0; score.push({ en: f(x => /[a-z]{1,}/i.test(x) && !CJK.test(x) && !POS.test(x)), zh: f(x => CJK.test(x)), pos: f(x => POS.test(x)), long: v.reduce((a, x) => a + x.split(' ').length, 0) / (v.length || 1), num: f(x => /^\d+$/.test(x)), n: v.length }); }
  score.forEach((s, c) => { if (!s.n || s.num > .7) return; if (s.pos > .6 && !map.includes('pos')) map[c] = 'pos'; else if (s.en > .6) map[c] = !map.includes('en') && s.long < 4 ? 'en' : !map.includes('ex') ? 'ex' : ''; else if (s.zh > .5) map[c] = !map.includes('zh') ? 'zh' : map.includes('ex') && !map.includes('exZh') ? 'exZh' : ''; });
  return { header: -1, map };
}
const dedupe = m => m.map((k, i) => k && m.indexOf(k) === i ? k : '');
export function splitOne(s) {                              // 「apple n. 蘋果」「apple 蘋果」「apple (n.) 蘋果」寫在同一格
  const m = /^\s*(?:\d+[.)、\s]+)?([a-z][a-z'’ .\-/~…()]*?)[\s:：,，=\-–—]*(?:[\[(（]?\s*((?:n|v|vt|vi|adj|adv|prep|conj|pron|aux|ph|phr|int|num|det)\.(?:\s*\/\s*(?:n|v|adj|adv)\.)*)\s*[\])）]?)?[\s:：,，=\-–—]*([\u3400-\u9fff（(…～].*)$/i.exec(s);
  return m ? { en: m[1].trim(), pos: (m[2] || '').replace(/\s/g, ''), zh: m[3].trim() } : null;
}
export function rowsToItems(rows, cols, defaults = {}) {
  const out = []; let carry = {};
  rows.forEach((r, i) => {
    if (i <= cols.header) return; const o = {}, w = [];
    cols.map.forEach((k, c) => { const v = (r[c] || '').trim(); if (!k || !v) return; if (/^w[123]$/.test(k)) w.push(v); else if (k === 'de' || k === 'dz') o[k] = v.split(/[;；|/／、]/).map(x => x.trim()).filter(Boolean); else o[k] = v; });
    if (w.length) o.de = [...(o.de || []), ...w];
    if ((!o.en || !o.zh) && !o.q) { const s = splitOne(r.join(' ')); if (s) Object.assign(o, s); }
    for (const k of ['grade', 'book', 'lesson']) { if (o[k]) carry[k] = o[k]; else if (carry[k] && cols.map.includes(k)) o[k] = carry[k]; }
    for (const k of ['grade', 'book', 'lesson', 'topic']) if (!o[k] && defaults[k]) o[k] = defaults[k];
    if (o.q) o.kind = 'choice'; const { item, error } = cleanItem(o); out.push({ row: i + 1, item, error, raw: r.join(' | ').slice(0, 120) });
  });
  return out;
}
// 圖示：可以是表情符號、圖示代碼或已有圖示的英文字；沒有對應的圖就當成沒填
const CODES = new Set(Object.values(PICS));
export const normImg = v => { v = String(v || '').trim(); if (!v) return ''; if (CODES.has(v.toLowerCase())) return v.toLowerCase(); if (/^[a-z ]+$/i.test(v)) return picOf(v); const c = [...v].map(x => x.codePointAt(0).toString(16)), a = c.join('-'), b = c.filter(x => x !== 'fe0f').join('-'); return CODES.has(a) ? a : CODES.has(b) ? b : ''; };
const T = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u200b-\u200f\u2028-\u202e\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
export const normLesson = v => { v = T(v, 20); const m = /^(?:第\s*)?(?:l|lesson|unit|u)?\s*\.?\s*(\d{1,2})\s*(?:課|單元)?$/i.exec(v); return m ? 'L' + Number(m[1]) : v; };
export function cleanItem(o) {
  const q = T(o.q, 160), kind = o.kind === 'choice' || q ? 'choice' : 'word', it = { kind, en: T(o.en, 60).replace(/[’‘]/g, "'"), zh: T(o.zh, 60), pos: T(o.pos, 16), ex: T(o.ex, 160).replace(/[’‘]/g, "'"), exZh: T(o.exZh, 120), grade: T(o.grade, 12), book: T(o.book, 16), lesson: normLesson(o.lesson), topic: T(o.topic, 24), img: normImg(o.img) };
  if (o.id) it.id = T(o.id, 24).replace(/[^\w-]/g, ''); if (kind === 'choice') it.q = q.replace(/[_＿]{2,}|\(\s*\)|（\s*）/g, '____').replace(/[’‘]/g, "'");
  const list = v => (Array.isArray(v) ? v : []).map(x => T(x, 60)).filter(Boolean).slice(0, 6); it.de = [...new Set(list(o.de))].filter(x => x.toLowerCase() !== it.en.toLowerCase()); it.dz = [...new Set(list(o.dz))].filter(x => x !== it.zh);
  it.block = (Array.isArray(o.block) ? o.block : []).filter(t => Object.hasOwn(COMBAT_TYPES, t) || Object.hasOwn(SAFE_TYPES, t)); if (o.off) it.off = true;
  if (!it.en || !/[a-z]/i.test(it.en)) return { error: '沒有英文' };
  if (kind === 'word' && !it.zh) return { error: '沒有中文' };
  if (kind === 'word' && CJK.test(it.en)) return { error: '英文欄有中文字' };
  if (kind === 'choice' && !it.q.includes('____')) return { error: '句型題的題目要有底線空格 ____' };
  if (kind === 'choice' && !it.de.length) return { error: '句型題至少要一個誘答' };
  return { item: it };
}
export const itemKey = it => it.kind === 'choice' ? 'q|' + it.q.toLowerCase() + '|' + it.en.toLowerCase() : it.en.toLowerCase() + '|' + (it.book || '') + '|' + (it.lesson || '') + '|' + (it.topic || '');
export const scopeKey = it => [it.grade || '', it.book || '', it.lesson || '', it.topic || ''].join('¦');
export function toCsv(items) { const cols = ['grade', 'book', 'lesson', 'topic', 'en', 'zh', 'pos', 'ex', 'exZh', 'img', 'q', 'de', 'dz'], e = v => { v = Array.isArray(v) ? v.join(' / ') : String(v ?? ''); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }; return '\ufeff' + [cols.map(c => FIELD_NAMES[c]).join(','), ...items.map(i => cols.map(c => e(i[c])).join(','))].join('\r\n'); }
