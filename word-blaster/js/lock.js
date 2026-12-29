// 老師開放碼：沒開放時只能考單字。沒有伺服器，只是擋住學生平常偷玩，不是防駭。
// 老師密碼不寫在這裡，這裡只放它的指紋；開放碼由指紋和「到期時間」算出來。
const KEY = 'wordBlaster.open.v1', REMEMBER = 'wordBlaster.teacher.v1';
const TEACHER = '6396a1659391e8548ec8fdf9890492d8a0e5135576ec1dc5135648acf5c0b54a';
const MIN = 60000, MAX = 40;
export const DURATIONS = [10, 20, MAX];

let skew = 0;   // 裝置時間和網站時間的差，改手機時間沒有用
export async function syncClock() {
  try {
    const t0 = Date.now(), r = await fetch(new URL(`../version.json?t=${t0}`, import.meta.url), { cache: 'no-store' });
    const d = Date.parse(r.headers.get('date')); if (d) skew = d - (t0 + Date.now()) / 2;
  } catch { /* 連不上就用裝置時間 */ }
}
export const now = () => Date.now() + skew;

const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const codeFor = async (end) => String(parseInt((await sha(`${TEACHER}:${end}`)).slice(0, 12), 16) % 1000000).padStart(6, '0');

let until = 0;
export const left = () => Math.max(0, until - now());
export const isOpen = () => left() > 0;
const keep = (code, end) => { until = end * MIN; try { localStorage.setItem(KEY, JSON.stringify({ code, end })); } catch { /* 無痕模式：關掉就要重新輸入 */ } };

export async function restore() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && d.end * MIN > now() && d.end * MIN - now() <= (MAX + 3) * MIN && d.code === await codeFor(d.end)) until = d.end * MIN;
  } catch { /* 沒有紀錄就是沒開放 */ }
}
// 學生輸入開放碼：在可能的到期時間裡找對得上的
export async function enter(text) {
  const code = String(text).replace(/\D/g, ''); if (code.length !== 6) return false;
  const first = Math.floor(now() / MIN) + 1;
  for (let end = first; end <= first + MAX + 2; end++) if (code === await codeFor(end)) { keep(code, end); return true; }
  return false;
}
export async function isTeacher(password) { return (await sha(`wb-teacher:${String(password).trim().toLowerCase()}`)) === TEACHER; }
export const remembered = () => { try { return localStorage.getItem(REMEMBER) === TEACHER; } catch { return false; } };
export const remember = (on) => { try { on ? localStorage.setItem(REMEMBER, TEACHER) : localStorage.removeItem(REMEMBER); } catch { /* 無痕模式 */ } };
// 老師產生開放碼，老師這台裝置也一起解鎖
export async function issue(minutes) {
  const end = Math.floor(now() / MIN) + minutes, code = await codeFor(end); keep(code, end);
  return { code, end: new Date(end * MIN - skew) };
}
