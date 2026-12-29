// 評審：認出這盤是哪道料理、每一項幾分、說什麼評語。
// 認不出來也沒關係 → 變成創意料理、神祕料理或失敗料理，一樣端得出去。
import { ING, SEA, nameOf } from './ingredients.js';
import { RECIPES, RBY } from './recipes.js';
import { mkFood, mergeFood, formsOf, tasteOf, cloneFood, FORM_ZH } from './food.js';
import { clamp, band, avg, sum, pick, seeded } from './util.js';

const inA = (x, a) => (Array.isArray(a) ? a.includes(x) : a === x);

// 盤子上的幾樣食物合成一盤
export function plateUp(foods, plating = {}) {
  const order = ['cake', 'cupcake', 'omelette', 'stew', 'soup', 'drink', 'parfait', 'burger', 'sandwich', 'pizza', 'pie', 'gratin', 'custard', 'chawan'];
  const list = foods.slice().sort((a, b) => (order.indexOf(b.form) >= 0) - (order.indexOf(a.form) >= 0) || (order.indexOf(a.form) >= 0 ? order.indexOf(a.form) - order.indexOf(b.form) : 0));
  const main = list.find((f) => f.form !== 'raw') || list[0];
  const d = mkFood(main.form, []);
  d.season = {}; d.q = {}; d.subs = [];
  foods.forEach((f) => { mergeFood(d, f); if (f.form === 'raw') f.parts.forEach((p) => { const k = 'raw:' + p.id; if (!d.subs.includes(k)) d.subs.push(k); }); });
  d.subs = d.subs.filter((s) => s !== d.form); d.foods = foods.map(cloneFood); d.plating = { ...plating };
  if (plating.season) for (const k in plating.season) d.season[k] = (d.season[k] || 0) + plating.season[k];
  return d;
}

function specOf(dish, id) {
  const ps = dish.parts.filter((p) => p.id === id); if (!ps.length) return null;
  const n = sum(ps, (p) => p.qty);
  return { n, done: sum(ps, (p) => p.done * p.qty) / n, char: sum(ps, (p) => p.char * p.qty) / n, washed: ps.every((p) => p.washed), cuts: ps.map((p) => p.cut), even: avg(ps, (p) => p.even), m: ps.flatMap((p) => p.m), t: Math.min(...ps.map((p) => p.t || 0)) };
}

export function identify(dish, only = null) {
  const forms = formsOf(dish), ids = [...new Set(dish.parts.map((p) => p.id))];
  let best = null;
  for (const r of only ? [only] : RECIPES) {
    if (!forms.has(r.form)) continue;
    if (r.with && !r.with.every((w) => forms.has(w) || (ING[w] && ids.includes(w)))) continue;
    if (r.not && r.not.some((w) => forms.has(w))) continue;
    if (r.notIng && r.notIng.some((w) => ids.includes(w))) continue;
    if (r.only && ids.some((i) => !r.only.includes(i))) continue;
    if (r.needSea && !r.needSea.every((s) => dish.season[s])) continue;
    let ok = true, fit = 0;
    for (const id in r.need) { const s = specOf(dish, id); if (!s) { if ((r.need[id].n?.[0] ?? 1) > 0) ok = false; } else fit += 10; }
    if (!ok) continue;
    for (const g of r.any || []) { if (!g.some((i) => ids.includes(i))) ok = false; else fit += 6; }
    if (!ok) continue;
    if (r.id === 'teriyaki' && !dish.season.soy) continue;
    if (r.with) fit += 8 * r.with.length;
    const known = new Set([...Object.keys(r.need), ...(r.any || []).flat(), ...(r.opt || []), ...(r.fat || []), 'butter', 'water']);
    const extra = ids.filter((i) => !known.has(i)); fit -= extra.length * 4;
    const weird = extra.filter((i) => clash(r, i)); fit -= weird.length * 6;
    if (!best || fit > best.fit) best = { r, fit, extra, weird };
  }
  return best && best.fit > 0 ? best : null;
}
const sweetCats = new Set(['dessert', 'drink']);
const clash = (r, id) => { const g = ING[id].grp; return sweetCats.has(r.cat) ? g === 'savory' : g === 'sweet'; };

const RAW_FORMS = new Set(['raw', 'eggmix', 'batter', 'dough', 'filling', 'flatDough', 'cookieDough', 'bunDough', 'patty0', 'dumplingRaw', 'pizzaRaw', 'pieRaw', 'cupRaw', 'cakeRaw', 'custardRaw', 'chawanRaw', 'gratinRaw', 'soaked']);
// 有沒有「一定要熟」卻還生生的
export function rawParts(dish) { return dish.parts.filter((p) => ING[p.id].raw && p.done < 0.5 && !(p.id === 'egg' && p.done > 0.35)).map((p) => p.id).filter((x, i, a) => a.indexOf(x) === i); }

const lineSets = {
  heatUnder: ['裡面還有一點點生，下次再等一下下', '火候差一點點，再煮久一點就好'], heatOver: ['煮得有點老了，早一點起鍋會更好吃', '有點過熟，但是心意有到！'], heatGood: ['火候剛剛好！', '熟得恰到好處', '這個火候，奶奶看了會點頭'],
  char: ['有一點焦焦的……不過焦香也是一種香（？）', '鍋子好像生氣了，把食物變黑了'], seaLow: ['味道有點淡，可以再加一點調味', '好像忘記放調味料了'], seaHigh: ['調味放太多囉，喝了三杯水', '味道好濃！下次少一點點'], seaGood: ['味道剛剛好', '鹹甜平衡，好好吃'],
  dirty: ['咦？吃到一點點沙子，記得洗菜喔'], cutBad: ['有的大塊、有的小塊，好像在尋寶'], cutGood: ['切得好整齊！', '刀工進步了'], tech: ['手法很棒！', '步驟好順，像專業主廚'], shell: ['喀！咬到一小片蛋殼'],
  plateGood: ['擺盤好漂亮，捨不得吃', '看起來就好好吃！'], plateLow: ['如果再裝飾一下，會更可愛'],
};
export const LINES = lineSets;

const Q_TIP = {
  mixed: ['還沒攪勻，再多畫幾圈', '攪太久了，口感變硬'], knead: ['麵團要再揉久一點', '揉過頭囉'], soak: ['吐司還沒喝飽蛋液', ''], flips: ['記得翻面喔', '翻太多次了'], sideGap: ['', '兩面熟度不一樣，兩面都要顧到'], minSide: ['有一面還白白的', '有一面太焦了'],
  stir: ['要多攪一攪、炒一炒', ''], glaze: ['醬汁再收濃一點會更亮', '醬汁收太乾了'], comb: ['', '火太大，蒸蛋變成蜂窩了'], crust: ['表面還白白的，可以再烤一下', '表面烤太深了，溫度低一點'], inside: ['裡面還沒熟透，再烤久一點', '烤太久，有點乾'], fill: ['每一杯倒的量差太多了', ''],
  whip: ['鮮奶油還站不起來，再打一下', '鮮奶油打過頭，變成小顆粒了'], blend: ['還有一塊一塊的，再打久一點', '打太久，都是泡泡'], chilled: ['布丁要冰過才Q', ''], stack: ['疊得歪歪的，差點倒掉', ''], closed: ['上面忘記蓋起來囉', ''], press: ['再捏緊一點，才不會散掉', ''], roll: ['捲得有點鬆', ''], spread: ['飯鋪得不夠平均', ''],
  pinch: ['水餃沒捏緊，餡料跑出來了', ''], ribbon: ['蛋花變成一塊了，水要滾、要邊倒邊攪', ''], thick: ['咖哩還水水的', ''], maxBoil: ['湯還沒滾就起鍋了', ''], misoBoil: ['', '味噌煮太久，香味跑掉了'], poolFlip: ['記得翻面，讓皮也煎香', ''], rolled: ['捲起來會更像蛋餅', ''], flat: ['麵皮再擀薄一點', '擀太薄，快破掉了'], caramel: ['糖還沒變成琥珀色', '糖煮太久，變苦了'], n: ['疊兩片以上更有氣勢', ''],
};
const Q_ZERO = new Set(['comb', 'misoBoil', 'sideGap']);

export function judge(dish, { target = null, signature = null } = {}) {
  const forms = formsOf(dish);
  const hit = (target && identify(dish, target)) || identify(dish);
  const raw = rawParts(dish), charAvg = dish.parts.length ? sum(dish.parts, (p) => p.char * p.qty) / sum(dish.parts, (p) => p.qty) : 0;
  const maxChar = Math.max(0, ...dish.parts.map((p) => p.char)), taste = tasteOf(dish), good = [], tips = [];
  const S = {}; const T = (a, w) => tips.push([w, a]), G = (a, w) => good.push([w, a]);
  const dirty = dish.parts.filter((p) => !p.washed).map((p) => p.id);
  const shell = dish.q.shell || 0;
  const plating = platingScore(dish); S.plate = plating;
  if (!hit) return judgeFree(dish, { raw, charAvg, maxChar, taste, dirty, shell, plating, signature });
  const r = hit.r;
  // 食材
  let ing = [];
  for (const id in r.need) { const s = specOf(dish, id); const [a, b] = r.need[id].n || [1, 9]; if (s) ing.push(band(s.n, a, b, 2)); }
  S.ing = avg(ing) || 1;
  if (dirty.length) { S.ing -= 0.3; T(`${nameOf(dirty[0])}沒有洗乾淨，吃到沙沙的`, 6); }
  if (shell) { S.ing -= 0.12 * shell; T('有小小的蛋殼，敲蛋的時候輕一點', 5); }
  // 刀工
  const cuts = [];
  for (const id in r.need) { const c = r.need[id].cut, s = specOf(dish, id); if (c && s) { const okc = s.cuts.some((x) => c.includes(x)); cuts.push(okc ? 0.55 + 0.45 * s.even : 0.35); if (!okc) T(`${nameOf(id)}切一切會更好`, 4); } }
  dish.parts.forEach((p) => { if (p.cut !== 'whole' && !r.need[p.id]?.cut) cuts.push(0.6 + 0.4 * p.even); });
  if (cuts.length) { S.cut = avg(cuts); if (S.cut > 0.88) G('刀工整齊漂亮', 2); else if (S.cut < 0.65) T('切的大小差有點多，慢慢切也沒關係', 2); }
  // 火候
  const heats = []; let over = 0, under = 0;
  const chk = (id, lo, hi) => { const s = specOf(dish, id); if (!s) return; heats.push(band(s.done, lo, hi, 0.5) * (1 - clamp(s.char * 1.3) * 0.8)); if (s.done < lo - 0.08) under++; if (s.done > hi + 0.12) over++; };
  for (const id in r.need) if (r.need[id].done) chk(id, ...r.need[id].done);
  if (r.doneAny) for (const g of r.any) for (const id of g) chk(id, ...r.doneAny);
  if (r.meatDone) for (const id of ['pork', 'beef', 'shrimp', 'chicken']) chk(id, ...r.meatDone);
  const heatQ = ['crust', 'inside'].filter((k) => r.q?.[k]);
  for (const k of heatQ) { const v = dish.q[k] ?? 0, [a, b] = r.q[k]; heats.push(band(v, a, b, 0.5)); if (v < a - 0.05) { under++; T(Q_TIP[k][0], 6); } if (v > b + 0.1) { over++; T(Q_TIP[k][1], 6); } }
  if (r.heat && dish.q.heat != null) { const h = band(dish.q.heat, r.heat[0], r.heat[1], 0.6); heats.push(0.4 + 0.6 * h); if (dish.q.heat > r.heat[1] + 0.12) T('火好像太大了，轉小一點試試', 3); if (dish.q.heat < r.heat[0] - 0.12) T('火可以再大一點', 3); }
  if (heats.length) {
    S.heat = avg(heats); if (maxChar > 0.25) { S.heat *= 0.75; T(pick(lineSets.char), 7); }
    if (under && !raw.length) T(pick(lineSets.heatUnder), 5); if (over) T(pick(lineSets.heatOver), 5);
    if (S.heat > 0.9) G(pick(lineSets.heatGood), 5);
  }
  // 調味
  if (r.sea) {
    const ss = []; let total = 0, hi = 0, lo = 0;
    for (const k in r.sea) { const v = dish.season[k] || 0, [a, b] = r.sea[k]; total += v; if (a > 0 || v > 0) { ss.push(band(v, a, b, 1.8)); if (v > b + 0.4) hi++; if (v < a - 0.2) lo++; } }
    if (r.seaMin && total < r.seaMin) { ss.push(0.35); lo++; }
    for (const k in dish.season) if (!(k in r.sea)) { ss.push(clamp(0.75 - 0.2 * dish.season[k])); total += dish.season[k]; if (dish.season[k] > 1) hi++; }
    if (ss.length) { S.sea = avg(ss); if (hi) T(pick(lineSets.seaHigh), 4); else if (lo) T(pick(lineSets.seaLow), 4); else if (S.sea > 0.9) G(pick(lineSets.seaGood), 4); }
  }
  // 技巧
  const tq = [];
  for (const k in r.q || {}) { if (heatQ.includes(k)) continue; const v = dish.q[k] ?? 0, [a, b] = r.q[k]; const soft = k === 'stir' ? 0.8 : k === 'n' || k === 'flips' ? 1.5 : k === 'misoBoil' ? 6 : 0.5; const sc = band(v, a, b, soft); tq.push(sc); if (sc < 0.75) T((v < a ? Q_TIP[k]?.[0] : Q_TIP[k]?.[1]) || '手法再練習一下', 4); }
  if (r.fat) { const used = r.fat.some((x) => dish.q['fat_' + x]) || (dish.q.fat || 0) > 0; tq.push(used ? 1 : 0.45); if (!used) T('下鍋前放點油或奶油，才不會黏鍋', 4); }
  if (r.order) { const a = specOf(dish, r.order[0]), b = r.order[1].map((i) => specOf(dish, i)).filter(Boolean)[0]; if (a && b) { const okk = a.t <= b.t; tq.push(okk ? 1 : 0.5); if (!okk) T(`先放${nameOf(r.order[0])}會更香`, 3); } }
  if (r.bonus && r.bonus.some((x) => dish.season[x] || specOf(dish, x))) tq.push(1);
  if (tq.length) { S.tech = avg(tq); if (S.tech > 0.93) G(pick(lineSets.tech), 3); }
  // 總分
  const W = { heat: 0.3, sea: 0.2, tech: 0.18, ing: 0.14, cut: 0.08, plate: 0.1 };
  let w = 0, tot = 0; for (const k in W) if (S[k] != null) { S[k] = clamp(S[k]); w += W[k]; tot += W[k] * S[k]; }
  let score = Math.round((tot / w) * 100);
  const needRaw = raw.length && (r.rawCheck === true || !r.rawCheck || raw.some((x) => inA(x, r.rawCheck)));
  if (needRaw && !(r.id === 'sushi' && raw.every((x) => ['salmon', 'shrimp'].includes(x)))) { score = Math.min(score, 42); T(`${raw.map(nameOf).join('、')}還是生的，要煮熟才能吃喔`, 9); }
  if (maxChar > 0.75) score = Math.min(score, 40);
  score -= hit.weird.length * 9;
  score = clamp(score, 5, 100);
  if (plating > 0.88) G(pick(lineSets.plateGood), 3); else if (plating < 0.62) T(pick(lineSets.plateLow), 1);
  const stars = score >= 90 ? 5 : score >= 76 ? 4 : score >= 60 ? 3 : score >= 42 ? 2 : 1;
  let kind = score >= 90 ? 'perfect' : score >= 60 ? 'good' : score >= 42 ? 'ok' : 'failed', name = r.zh;
  if (hit.extra.length && score >= 42) { kind = 'improved'; name = hit.extra.slice(0, 2).map(nameOf).join('') + shortName(r.zh); }
  return { kind, recipe: r.id, name: signature || name, en: r.en, score, stars, S, good: top(good), tips: top(tips), taste, extra: hit.extra, weird: hit.weird, raw, char: maxChar };
}
const shortName = (n) => n.replace(/^(太陽|元氣|田園彩虹|黃金|香煎檸檬|野餐|小動物|雲朵|胖嘟嘟|夢幻|微笑|牽絲|胖胖|溏心|奶油)/, '');
const top = (a) => a.sort((x, y) => y[0] - x[0]).map((x) => x[1]).filter((x, i, b) => x && b.indexOf(x) === i).slice(0, 3);

function platingScore(d) {
  const p = d.plating || {}; let s = 0.62;
  s += Math.min(0.24, (p.garnish || 0) * 0.12); if ((p.garnish || 0) > 5) s -= 0.12;
  s += 0.14 * (p.center ?? 0.8); if (p.match) s += 0.06;
  return clamp(s);
}

const PREFIX = { stirfry: '炒', soup: '湯', stew: '燉煮', drink: '特調', puree: '泥', salad: '沙拉', roast: '烤', seared: '煎', boiled: '水煮', steamed: '蒸', sandwich: '三明治', burger: '漢堡', pizza: '披薩', pie: '派', gratin: '焗烤', cake: '蛋糕', cupcake: '杯子蛋糕', cookies: '餅乾', bread: '麵包', parfait: '聖代', onigiri: '飯糰', sushiRoll: '壽司捲', omelette: '蛋皮', crepe: '蛋餅', pancake: '鬆餅', scramble: '炒蛋', dumplings: '餃子', brittle: '脆糖', custard: '布丁', chawan: '蒸蛋', toast: '吐司', frenchToast: '法式吐司', friedEgg: '荷包蛋', patty: '漢堡排', potsticker: '鍋貼', caramel: '焦糖', sauce: '醬', whipped: '鮮奶油' };
const FUNNY = ['外星人的早餐', '沼澤裡的祕密', '宇宙大爆炸', '不可以告訴奶奶的', '實驗室 7 號', '睡著時夢到的', '勇者的試煉', '打翻的彩虹', '會說話的', '來自未來的'];

export function creativeName(d) {
  const ids = [...new Set(d.parts.slice().sort((a, b) => b.qty - a.qty).map((p) => p.id).filter((i) => !['water', 'flour', 'butter', 'yeast'].includes(i)))];
  const a = ids.slice(0, 2).map(nameOf), f = d.form;
  if (!a.length && d.parts.length) return nameOf(d.parts[0].id) + (PREFIX[f] || '團');
  if (!a.length) return Object.keys(d.season).length ? nameOf(Object.keys(d.season)[0]) + '特調' : '空空的盤子';
  const w = PREFIX[f];
  if (!w) return a.join('') + '拼盤';
  if (['炒', '烤', '煎', '水煮', '蒸', '特調', '焗烤'].includes(w)) return w + a.join('');
  return a.join('') + w;
}
export const harmonyOf = (d) => {
  const ids = [...new Set(d.parts.map((p) => p.id))], sw = ids.filter((i) => ING[i].grp === 'sweet').length, sv = ids.filter((i) => ING[i].grp === 'savory').length, t = tasteOf(d);
  let h = 0.86; if (sw && sv) h -= 0.2 + 0.12 * Math.min(sw, sv);
  if (ids.length > 6) h -= 0.05 * (ids.length - 6);
  const st = d.season; const heavy = Object.values(st).filter((v) => v > 3).length; h -= heavy * 0.14;
  if (sw && (st.soy || st.miso || st.ketchup || st.chili)) h -= 0.14; if (st.soy && st.caramel) h -= 0.08;
  if (Math.max(t.sa, t.sw, t.so, t.sp) > 4) h -= 0.12; if (t.sa + t.sw + t.um + t.ri < 0.8) h -= 0.12;
  return clamp(h);
};
function judgeFree(d, { raw, charAvg, maxChar, taste, dirty, shell, plating, signature }) {
  const h = harmonyOf(d), good = [], tips = []; let score = 34 + h * 46 + plating * 14 + Math.min(8, new Set(d.parts.map((p) => p.id)).size * 1.6);
  let kind = 'creative', name = signature || creativeName(d);
  const undone = RAW_FORMS.has(d.form) && ['batter', 'dough', 'eggmix', 'filling', 'flatDough', 'cookieDough', 'bunDough', 'cakeRaw', 'cupRaw', 'pizzaRaw', 'pieRaw', 'custardRaw', 'chawanRaw', 'gratinRaw', 'dumplingRaw', 'soaked'].includes(d.form);
  if (dirty.length) { score -= 10; tips.push(`${nameOf(dirty[0])}沒有洗乾淨`); } if (shell) { score -= 5 * shell; tips.push('有小小的蛋殼'); }
  const tooSalty = taste.sa > 3.6, tooSweet = taste.sw > 5, tooSpicy = taste.sp > 3;
  if (tooSalty) { score -= 12; tips.push('鹹到倉鼠跳起來，鹽和醬油要少一點'); } if (tooSweet) tips.push('甜到牙齒跳舞了'); if (tooSpicy) { score -= 6; tips.push('辣到耳朵冒煙！'); }
  if (raw.length || undone) { score = Math.min(score, 30); kind = 'failed'; tips.unshift(undone ? '這還沒有煮熟，記得要加熱喔' : `${raw.map(nameOf).join('、')}還是生的，要煮熟才能吃`); name = signature || '還沒睡醒的' + creativeName(d); }
  else if (maxChar > 0.6) { score = Math.min(score, 32); kind = 'failed'; tips.unshift('焦掉了……不過黑得很有氣質'); name = signature || '黑漆漆的' + creativeName(d); }
  else if (h < 0.5) { kind = 'mystery'; const r = seeded(d.parts.reduce((s, p) => s + p.id.charCodeAt(0) * 7 + p.id.length, d.form.length)); name = signature || pick(FUNNY, r) + creativeName(d); good.push('這個味道……從來沒有人吃過！'); tips.push('甜的和鹹的打架了，分開做做看？'); score = Math.min(score, 58); }
  else { good.push(h > 0.8 ? '這個組合好聰明！' : '很有想法的搭配'); if (score > 80) good.push('可以考慮放進菜單，變成招牌料理'); }
  if (d.form === 'raw' && new Set(d.parts.map((p) => p.id)).size < 3) { score = Math.min(score, 45); tips.push('只有生生的材料，試著切一切、煮一煮？'); }
  if (maxChar > 0.25 && kind !== 'failed') { score -= 8; tips.push('有一點焦焦的'); }
  score = clamp(Math.round(score), 5, 96);
  const stars = score >= 88 ? 5 : score >= 74 ? 4 : score >= 58 ? 3 : score >= 40 ? 2 : 1;
  return { kind, recipe: null, name, en: '', score, stars, S: { ing: clamp(h), heat: clamp(1 - maxChar - (raw.length ? 0.7 : 0)), plate: plating }, good: good.slice(0, 3), tips: tips.slice(0, 3), taste, extra: [], weird: [], raw, char: maxChar, harmony: h };
}

export const KIND_ZH = { perfect: '完美料理', good: '美味料理', ok: '普通料理', improved: '改良料理', creative: '創意料理', failed: '失敗料理', mystery: '神祕料理' };
// 這道自由料理離哪個還沒發現的隱藏食譜很近？（給一點線索）
export function nearHidden(dish, known) {
  const ids = new Set(dish.parts.map((p) => p.id)); let best = null;
  for (const r of RECIPES) { if (known.has(r.id) || !r.hidden) continue; const need = [...Object.keys(r.need).filter((x) => x !== 'water'), ...(r.any || []).map((g) => g[0])]; const got = need.filter((x) => ids.has(x)).length / need.length; if (got >= 0.5 && Object.keys(r.need).some((x) => ids.has(x)) && got > (best?.got || 0)) best = { r, got }; }
  return best?.r || null;
}
export { RBY, FORM_ZH, cloneFood };
