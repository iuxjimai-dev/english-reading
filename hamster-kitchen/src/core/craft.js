// 工作檯：把材料變成另一種型態（擀平、壓模、捏圓、包餡、捲、疊、倒進模具）
import { ING } from './ingredients.js';
import { mkFood, clonePart, addPart, addSeason, mergeQ } from './food.js';
import { clamp, sum } from './util.js';

const FRUIT = new Set(['apple', 'strawberry', 'blueberry', 'banana']);
export function gather(foods, form, q = {}) {
  const f = mkFood(form, []);
  foods.forEach((x, i) => { x.parts.forEach((p) => { const c = addPart(f.parts, p); c.t ||= i; }); addSeason(f.season, x.season); mergeQ(f.q, x.q); });
  Object.assign(f.q, q); return f;
}
// 疊疊樂的底決定變成什麼
export function stackForm(foods) {
  const a = foods[0]; if (!a) return null; const id = a.parts[0]?.id;
  if (a.form === 'flatDough') { const tops = foods.slice(1).flatMap((x) => x.parts.map((p) => p.id)); return tops.some((i) => FRUIT.has(i)) && !tops.includes('cheese') ? 'pieRaw' : 'pizzaRaw'; }
  if (id === 'bun') return 'burger';
  if (['bread', 'toast'].includes(id) || a.form === 'toast' || a.form === 'frenchToast') return 'sandwich';
  if (id === 'icecream' || ING[id]?.fruit || a.form === 'whipped') return 'parfait';
  return 'plate';
}
export const MOLDS = {
  cup: { zh: '杯子蛋糕', n: 6, out: 'cupRaw', ok: ['batter'] }, cake: { zh: '圓蛋糕', n: 1, out: 'cakeRaw', ok: ['batter'] }, pudding: { zh: '布丁杯', n: 3, out: 'custardRaw', ok: ['eggmix'] },
  chawan: { zh: '茶碗', n: 2, out: 'chawanRaw', ok: ['eggmix'] }, gratin: { zh: '焗烤盤', n: 1, out: 'gratinRaw', ok: null },
};
// 每一杯倒的量 → 平均程度
export function fillScore(levels) { const a = sum(levels) / levels.length; if (!a) return 0; const v = Math.sqrt(sum(levels, (x) => (x - a) ** 2) / levels.length) / a; const amount = 1 - clamp(Math.abs(a - 0.72) - 0.2, 0, 1) * 2; return clamp(1 - v * 1.3) * clamp(amount); }
// 疊放位置 → 整齊程度
export function stackScore(offs) { if (offs.length < 2) return 1; return clamp(1.08 - (sum(offs, (o) => Math.min(1, Math.hypot(o[0], o[1]) / 0.2)) / offs.length) * 0.75); }
