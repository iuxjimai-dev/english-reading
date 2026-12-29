// 食物資料：一份食物＝幾種「材料」＋調味＋做過哪些事
// form：raw 剛拿的材料、eggmix 蛋液、batter 麵糊、dough 麵團、filling 餡料、whipped 打發鮮奶油、
//       scramble 炒蛋、stirfry 快炒、soup 湯、stew 燉煮、boiled 水煮、steamed 蒸、cookies 餅乾…
import { ING, SEA } from './ingredients.js';
import { uid, avg, sum, clamp } from './util.js';

export const mkPart = (id, qty = 1, o = {}) => ({ id, qty, washed: !ING[id]?.wash, cut: 'whole', even: 1, done: 0, char: 0, m: [], t: 0, ...o });
export const mkFood = (form, parts = [], o = {}) => ({ uid: uid(), form, parts, season: {}, q: {}, subs: [], ...o });
export const mkItem = (id, qty = 1, o = {}) => mkFood('raw', [mkPart(id, qty, o)]);
export const clonePart = (p) => ({ ...p, m: p.m.slice() });
export const cloneFood = (f) => ({ ...f, uid: uid(), parts: f.parts.map(clonePart), season: { ...f.season }, q: { ...f.q }, subs: f.subs.slice() });
export const qtyOf = (f, id) => sum(f.parts.filter((p) => p.id === id), (p) => p.qty);
export const partOf = (f, id) => f.parts.find((p) => p.id === id);
export const hasId = (f, id) => f.parts.some((p) => p.id === id);
export const kindOf = (id) => ING[id]?.kind;
export const isRawItem = (f) => f.form === 'raw' && f.parts.length === 1;

// 把材料加進清單：同一種、同樣切法、熟度差不多就合在一起
export function addPart(list, p) {
  const same = list.find((x) => x.id === p.id && x.cut === p.cut && x.washed === p.washed && Math.abs(x.done - p.done) < 0.12 && x.m.join() === p.m.join());
  if (same) {
    const n = same.qty + p.qty;
    for (const k of ['even', 'done', 'char']) same[k] = (same[k] * same.qty + p[k] * p.qty) / n;
    same.qty = n; return same;
  }
  const c = clonePart(p); list.push(c); return c;
}
export const addSeason = (to, from) => { for (const k in from) to[k] = (to[k] || 0) + from[k]; return to; };
const Q_MIN = new Set(['mixed']);
export function mergeQ(to, from) {
  for (const k in from) {
    if (typeof from[k] !== 'number') { to[k] = from[k]; continue; }
    to[k] = to[k] == null ? from[k] : Q_MIN.has(k) ? Math.min(to[k], from[k]) : Math.max(to[k], from[k]);
  }
  return to;
}
export function mergeFood(to, f) {
  f.parts.forEach((p) => addPart(to.parts, p));
  addSeason(to.season, f.season); mergeQ(to.q, f.q);
  for (const s of [f.form, ...f.subs]) if (s !== 'raw' && !to.subs.includes(s)) to.subs.push(s);
  return to;
}
export const formsOf = (f) => new Set([f.form, ...f.subs]);

// 味道：把所有材料和調味料的味道加起來
export function tasteOf(f) {
  const t = { sw: 0, sa: 0, so: 0, um: 0, ri: 0, fr: 0, sp: 0, bi: 0 };
  const n = Math.max(1, sum(f.parts.filter((p) => p.id !== 'water'), (p) => p.qty) ** 0.7);
  for (const p of f.parts) for (const k in ING[p.id].fl) t[k] += (ING[p.id].fl[k] * p.qty) / n;
  for (const s in f.season) for (const k in SEA[s].fl) t[k] += (SEA[s].fl[k] * f.season[s]) / Math.max(1, n * 0.8);
  t.bi += 2.5 * avg(f.parts, (p) => clamp(p.char));
  return t;
}

const CUT_NAME = { half: '切塊', slice: '切片', dice: '切丁' };
export const FORM_ZH = {
  raw: '材料', liquid: '液體', eggmix: '蛋液', batter: '麵糊', dough: '麵團', filling: '餡料', whipped: '打發鮮奶油', creamy: '鮮奶油', salad: '沙拉', soaked: '泡蛋液的吐司', flour: '粉',
  flatDough: '擀平的麵皮', cookieDough: '餅乾生坯', bunDough: '小餐包生坯', patty: '漢堡排', dumplingRaw: '生水餃', onigiri: '飯糰', sushiRoll: '壽司捲', sandwich: '三明治', burger: '漢堡', pizzaRaw: '披薩生坯', pieRaw: '水果派生坯', parfait: '聖代',
  cupRaw: '杯子蛋糕麵糊', cakeRaw: '蛋糕麵糊', custardRaw: '布丁液', chawanRaw: '蒸蛋液', gratinRaw: '焗烤盤',
  friedEgg: '荷包蛋', scramble: '炒蛋', omelette: '蛋皮', toast: '烤吐司', frenchToast: '法式吐司', crepe: '蛋餅', pancake: '鬆餅', stirfry: '快炒', seared: '煎的料理', sauce: '醬汁', brittle: '脆糖', caramel: '焦糖',
  boiled: '水煮', soup: '湯', stew: '燉煮', drink: '飲料', puree: '果菜泥', steamed: '蒸的料理', chawan: '蒸蛋', custard: '布丁',
  cookies: '餅乾', cupcake: '杯子蛋糕', cake: '海綿蛋糕', bread: '小餐包', pizza: '披薩', pie: '水果派', gratin: '焗烤', roast: '烤的料理', slime: '神祕的一團',
};
export function foodName(f) {
  if (f.name) return f.name;
  if (isRawItem(f)) {
    const p = f.parts[0], c = CUT_NAME[p.cut];
    return (p.done > 0.6 ? '熟' : '') + ING[p.id].zh + (c ? `（${c}）` : '');
  }
  const main = f.parts.filter((p) => !['water', 'flour', 'yeast', ...(f.parts.length > 1 ? ['butter'] : [])].includes(p.id)).sort((a, b) => b.qty - a.qty)[0];
  const n = FORM_ZH[f.form] || f.form;
  if (['boiled', 'stirfry', 'seared', 'roast', 'steamed', 'puree', 'soup'].includes(f.form) && main) return ({ boiled: '水煮', stirfry: '炒', seared: '煎', roast: '烤', steamed: '蒸', puree: '', soup: '' }[f.form] + ING[main.id].zh + ({ puree: '泥', soup: '湯' }[f.form] || ''));
  return n;
}
