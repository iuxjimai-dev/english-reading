// 遊戲時間：考單字或做完今日練習換時間。老師開放碼不算在這裡。
// 在校時段（週一到週五 7:00–17:00）只有下課能玩，而且要到「下一節下課」才能用剛賺到的時間。
const KEY = 'wordBlaster.time.v1';
export const QUIZ_MIN = 5, PASS = 8, PRACTICE_MIN = 10, DAY_MIN = 30;
const at = (h, m) => h * 60 + m;
export const SCHOOL = [at(7, 0), at(17, 0)];
// 下課時間（學校作息改了就改這裡）
export const BREAKS = [[at(8, 10), at(8, 20)], [at(9, 5), at(9, 15)], [at(10, 0), at(10, 10)], [at(10, 55), at(11, 5)], [at(11, 50), at(12, 20)], [at(13, 0), at(13, 10)], [at(13, 55), at(14, 5)], [at(14, 50), at(15, 5)], [at(15, 50), at(16, 0)]];

// 換算成台灣時間，跟裝置設定的時區無關
function local(t) {
  const d = new Date(t + 8 * 3600e3), min = d.getUTCHours() * 60 + d.getUTCMinutes();
  return { day: d.toISOString().slice(0, 10), min, weekday: d.getUTCDay() >= 1 && d.getUTCDay() <= 5, start: t - (min * 60e3 + d.getUTCSeconds() * 1e3 + d.getUTCMilliseconds()) };
}
export const clock = (t) => { const m = local(t).min; return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
const inSchool = (l) => l.weekday && l.min >= SCHOOL[0] && l.min < SCHOOL[1];
export const today = (t) => local(t).day;
// 現在這個時段能不能玩；在下課中的話 bell 是上課時間
export function when(t) {
  const l = local(t); if (!inSchool(l)) return { ok: true, school: false };
  const b = BREAKS.find(([a, z]) => l.min >= a && l.min < z);
  return b ? { ok: true, school: true, bell: l.start + b[1] * 60e3 } : { ok: false, school: true, next: nextBreak(t) };
}
// 下一次「開始下課」的時間；今天沒有下課了就是 17:00
export function nextBreak(t) {
  const l = local(t), b = BREAKS.find(([a]) => a > l.min);
  return l.start + (b ? b[0] : SCHOOL[1]) * 60e3;
}
const usableFrom = (t) => (inSchool(local(t)) ? nextBreak(t) : t);

let memory = null;   // 無痕模式存不了時先放在這裡
const num = (v, max) => (Number.isFinite(v) && v > 0 ? Math.min(v, max) : 0);
function read(t) {
  let d = memory; if (!d) try { d = JSON.parse(localStorage.getItem(KEY)); } catch { /* 沒有紀錄 */ }
  const day = today(t), same = d?.day === day, cap = DAY_MIN * 60;
  const lots = (Array.isArray(d?.lots) ? d.lots : []).map((x) => ({ s: num(x?.s, cap), from: num(x?.from, t + 24 * 3600e3) })).filter((x) => x.s > 0).slice(0, 40);
  return { day, lots, used: same ? num(d.used, 1e6) : 0, practice: same && !!d.practice, counted: same && Array.isArray(d.counted) ? d.counted.filter((x) => typeof x === 'string').slice(-400) : [] };
}
function write(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); memory = null; } catch { memory = d; } }

const total = (lots) => lots.reduce((n, x) => n + x.s, 0);
// 目前狀況（秒）：saved 存著的、ready 現在就能用的、today 今天還能玩的
export function state(t) {
  const d = read(t), today = Math.max(0, DAY_MIN * 60 - d.used), w = when(t);
  const saved = total(d.lots), ready = Math.min(today, total(d.lots.filter((x) => x.from <= t)));
  const later = d.lots.filter((x) => x.from > t).map((x) => x.from);
  return { ...w, saved, ready, today, from: later.length ? Math.min(...later) : 0, play: w.ok && ready > 0 };
}
// 加時間，最多存 30 分鐘；回傳實際加了幾分鐘
export function earn(minutes, t) {
  const d = read(t), add = Math.max(0, Math.min(minutes * 60, DAY_MIN * 60 - total(d.lots)));
  if (add) { d.lots.push({ s: add, from: usableFrom(t) }); write(d); }
  return Math.round(add / 60);
}
export function spend(seconds, t) {
  const d = read(t); let n = seconds; d.used += seconds;
  for (const x of d.lots) if (x.from <= t && n > 0) { const k = Math.min(x.s, n); x.s -= k; n -= k; }
  d.lots = d.lots.filter((x) => x.s > 0.01); write(d);
}
// 今天換過時間的字，同一天不再算
export const counted = (t) => new Set(read(t).counted);
export function markCounted(ids, t) { const d = read(t); d.counted.push(...ids); write(d); }
// 朗讀網站的「今日練習」做完了沒（只讀，不改網站的任何紀錄）
function practiced(day) {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i); if (!/^enReadingPractice\.(u\.[^.]+\.)?daily\.v1$/.test(k)) continue;
      const d = JSON.parse(localStorage.getItem(k))?.days?.[day];
      if (d && Object.values(d).some((x) => x?.full)) return true;
    }
  } catch { /* 讀不到就當沒做 */ }
  return false;
}
// 一天領一次；回傳加了幾分鐘
export function claimPractice(t) {
  const d = read(t); if (d.practice || !practiced(d.day)) return 0;
  const got = earn(PRACTICE_MIN, t); if (got) { const e = read(t); e.practice = true; write(e); }
  return got;
}
