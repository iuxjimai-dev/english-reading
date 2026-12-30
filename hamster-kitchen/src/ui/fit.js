// 料理時的鏡頭：在沒有被面板擋住的地方，把「手要碰的東西」盡量放大放好。不碰畫面，可以用 Node 測。
// pts：要碰的點（離畫面中心多少像素，s＝1 的時候）；obs：面板 { l, t, r, b }；回傳縮放 s 和位移 x、y
const PAD = 17;
const hit = (pts, O, s, x, y, W, H, max = 0) => { let n = 0; for (const p of pts) { const X = W / 2 + p.x * s + x, Y = H / 2 + p.y * s + y; let bad = X < PAD || Y < PAD || X > W - PAD || Y > H - PAD; for (let i = 0; !bad && i < O.length; i++) { const o = O[i]; bad = X > o.l - PAD && X < o.r + PAD && Y > o.t - PAD && Y < o.b + PAD; } if (bad && ++n > max) return n; } return n; };
export function fit(pts, obs, W, H, { max = 1, min = 0.34, x = 0, y = 0, center = false, cur = null } = {}) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, O = obs.filter((o) => o.r > o.l && o.b > o.t);
  max = Math.min(max, (W * (W < 600 ? 0.88 : 0.76)) / Math.max(1, x1 - x0)); min = Math.min(min, max); // 不要放大到貼著螢幕兩邊
  const at = (s, max = 0) => { // 這個大小放不放得下？放得下就回傳離理想位置最近的地方
    const px = center ? x - cx * s : x, py = y - cy * s, ax = PAD - W / 2 - x0 * s, bx = W / 2 - PAD - x1 * s, ay = PAD - H / 2 - y0 * s, by = H / 2 - PAD - y1 * s; let best = null, d0 = 1e18, n0 = 1e9; if ((ax > bx || ay > by) && !max) return null; const lx = Math.min(ax, bx), hx = Math.max(ax, bx), ly = Math.min(ay, by), hy = Math.max(ay, by);
    const tr = (X, Y) => { const d = (X - px) ** 2 + (Y - py) ** 2 * 1.4; if (!max && d >= d0) return; const n = hit(pts, O, s, X, Y, W, H, max ? n0 : 0); if (n > max || (max && (n > n0 || (n === n0 && d >= d0)))) return; n0 = n; d0 = d; best = { s, x: X, y: Y, n }; };
    const c = (v, a, b) => Math.min(b, Math.max(a, v)); tr(c(px, lx, hx), c(py, ly, hy)); if (best && !best.n && d0 < 4) return best; for (let Y = ly; Y <= hy + 0.1; Y += Math.max(6, (hy - ly) / 40)) { tr(c(px, lx, hx), Y); for (let X = lx; X <= hx + 0.1; X += Math.max(8, (hx - lx) / 36)) tr(X, Y); } return best; };
  let R = at(max); if (!R) { let a = min, b = max; R = at(a); if (R) for (let i = 0; i < 6; i++) { const m = (a + b) / 2, q = at(m); if (q) { a = m; R = q; } else b = m; } }
  if (!R) { R = at(Math.max(min, 0.45), 1e9); return { ...R, ok: false }; } // 真的放不下：擋到最少的地方，其他用手指拖過去看
  if (cur && cur.s > R.s * 0.86 && cur.s < R.s * 1.02 && !hit(pts, O, cur.s, cur.x, cur.y, W, H)) return { s: cur.s, x: cur.x, y: cur.y, ok: true }; // 現在的位置還可以，就不要一直動
  return { s: R.s, x: R.x, y: R.y, ok: true };
}
