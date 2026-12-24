// 操作：電腦（鍵盤＋滑鼠）與觸控（搖桿＋滑動瞄準＋自動開火）
import { BTN } from '../shared/physics.js';
export class Input {
  constructor(el, opt) {
    this.el = el; this.opt = opt; this.k = new Set(); this.yaw = 0; this.pitch = 0; this.btn = 0; this.tap = 0; this.mx = 0; this.mz = 0; this.on = false; this.touch = opt.touch; this.fireHeld = false; this.dyaw = 0; this.dpitch = 0; this.locked = false; this.flick = null; this.slow = 1; this.drag = false; this.cb = {}; const L = this.l = [];
    const on = (t, e, f, o) => { t.addEventListener(e, f, o); L.push([t, e, f, o]); };
    on(document, 'keydown', e => this.key(e, true)); on(document, 'keyup', e => this.key(e, false)); on(window, 'blur', () => { this.k.clear(); this.fireHeld = false; });
    on(document, 'pointerlockchange', () => { this.locked = document.pointerLockElement === el; if (this.locked) { this.ever = true; this.noLock = false; this.skip = performance.now() + 120; } if (!this.locked) { this.fireHeld = false; this.flick = null; } this.cb.lock && this.cb.lock(this.locked); }); on(document, 'pointerlockerror', () => this.denied());
    on(document, 'mousemove', e => { if (!this.on || this.touch || (this.locked && performance.now() < this.skip)) return; const jump = Math.max(Math.abs(e.movementX), Math.abs(e.movementY)); if (jump > 240 || (jump > 60 && performance.now() < this.skip + 900)) return;   // 有些瀏覽器鎖定滑鼠時會送出一筆假的大位移
     if (this.cursor) { if (this.locked) this.moveCursor(e.movementX, e.movementY); return; } if (this.locked || this.noLock) { if (!this.locked) { const x = e.clientX / innerWidth; this.edge = x < .1 ? (x - .1) * 10 : x > .9 ? (x - .9) * 10 : 0; } if (this.flick) { this.flick.x += e.movementX; this.flick.y += e.movementY; this.flickCheck(); return; } this.look(e.movementX, e.movementY, .0022); } });
    on(el, 'mousedown', e => { if (!this.on || this.touch) return; if (this.cursor) { if (this.locked) this.clickCursor(); return; } if (!this.locked && !this.noLock) { this.lock(); return; } if (e.button === 0) { this.fireHeld = true; this.tap |= BTN.FIRE; this.drag = true; } if (e.button === 2) { this.flick = { x: 0, y: 0 }; this.cb.flick && this.cb.flick(true); } });
    on(document, 'mouseup', e => { if (e.button === 0) { this.fireHeld = false; this.drag = false; } if (e.button === 2 && this.flick) { this.flick = null; this.cb.flick && this.cb.flick(false); } }); on(el, 'contextmenu', e => e.preventDefault());
    if (this.touch) this.bindTouch(on);
  }
  // 滑鼠鎖定：有些瀏覽器（或嵌在別的網頁裡）不允許，就改成「移動滑鼠直接轉、靠邊繼續轉」
  lock() { if (this.touch) return; const fail = () => { try { const q = this.el.requestPointerLock(); q && q.catch && q.catch(() => this.denied()); } catch { this.denied(); } }; try { const p = this.el.requestPointerLock({ unadjustedMovement: true }); if (p && p.catch) p.catch(fail); } catch { this.denied(); } }
  denied() { if (!this.ever) { this.noLock = true; this.cb.lock && this.cb.lock(true); } }
  get ready() { return this.touch || this.locked || !!this.noLock; }
  // 滑鼠鎖定時用的游標（重組拼字時點字卡）
  setCursor(el) { this.cursor = el; if (el) { this.cx = innerWidth / 2; this.cy = innerHeight * .62; this.fireHeld = false; this.moveCursor(0, 0); } }
  moveCursor(dx, dy) { this.cx = Math.max(0, Math.min(innerWidth - 4, this.cx + dx)); this.cy = Math.max(0, Math.min(innerHeight - 4, this.cy + dy)); this.cursor.style.transform = `translate(${this.cx}px,${this.cy}px)`; }
  clickCursor() { const t = document.elementFromPoint(this.cx, this.cy), b = t && t.closest('button'); if (b) b.click(); }
  look(dx, dy, k) { k *= this.opt.sens * this.slow; const lim = 260; dx = Math.max(-lim, Math.min(lim, dx)); dy = Math.max(-lim, Math.min(lim, dy)); this.yaw -= dx * k; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy * k * (this.opt.invert ? -1 : 1))); this.dyaw += dx * k; this.dpitch += dy * k; }
  flickCheck() { const f = this.flick, d = Math.hypot(f.x, f.y); if (d > 46) { const i = Math.abs(f.x) > Math.abs(f.y) ? (f.x > 0 ? 1 : 3) : (f.y < 0 ? 0 : 2); this.flick = null; this.cb.flick && this.cb.flick(false); this.cb.pick && this.cb.pick(i, 'flick'); } }
  key(e, down) {
    if (!this.on || e.target.closest?.('input,textarea,select')) return; const c = e.code; if (down && this.cb.key && this.cb.key(e)) { e.preventDefault(); return; }
    if (/^(Arrow|Space|Tab|Key[WASDFQE]|Shift|Digit)/.test(c)) e.preventDefault(); if (down && !e.repeat) { if (c === 'Space') this.tap |= BTN.JUMP; if (c.startsWith('Shift')) this.tap |= BTN.DASH; if (c === 'KeyF' || c === 'KeyQ') this.tap |= BTN.ULT; if (/^(Digit|Numpad)[1-9]$/.test(c)) this.cb.pick && this.cb.pick(+c.slice(-1) - 1, 'key'); }
    down ? this.k.add(c) : this.k.delete(c);
  }
  bindTouch(on) {
    const stick = this.opt.stick, knob = stick.firstElementChild; let sid = null, sx = 0, sy = 0, lid = null, lx = 0, ly = 0;
    const st = e => { if (!this.on) return; for (const t of e.changedTouches) { if (t.clientX < innerWidth * .42 && sid === null) { sid = t.identifier; sx = Math.max(64, t.clientX); sy = Math.min(innerHeight - 64, t.clientY); stick.style.transform = `translate(${sx}px,${sy}px)`; stick.classList.add('on'); this.stickMove(t.clientX - sx, t.clientY - sy, knob); } else if (lid === null) { lid = t.identifier; lx = t.clientX; ly = t.clientY; } } e.preventDefault(); };
    const mv = e => { for (const t of e.changedTouches) { if (t.identifier === sid) this.stickMove(t.clientX - sx, t.clientY - sy, knob); else if (t.identifier === lid) { this.look(t.clientX - lx, t.clientY - ly, .0062); this.lookAt = performance.now(); lx = t.clientX; ly = t.clientY; } } e.preventDefault(); };
    const en = e => { for (const t of e.changedTouches) { if (t.identifier === sid) { sid = null; this.mx = this.mz = 0; stick.classList.remove('on'); stick.style.transform = knob.style.transform = ''; } if (t.identifier === lid) lid = null; } };
    on(this.el, 'touchstart', st, { passive: false }); on(this.el, 'touchmove', mv, { passive: false }); on(this.el, 'touchend', en); on(this.el, 'touchcancel', en);
    for (const [b, bit, hold] of this.opt.buttons) { on(b, 'touchstart', e => { e.preventDefault(); e.stopPropagation(); b.classList.add('on'); this.tap |= bit; if (hold) this.fireHeld = true; }, { passive: false }); const up = () => { b.classList.remove('on'); if (hold) this.fireHeld = false; }; on(b, 'touchend', up); on(b, 'touchcancel', up); }
  }
  stickMove(dx, dy, knob) { const R = 52, d = Math.hypot(dx, dy), k = d > R ? R / d : 1; dx *= k; dy *= k; knob.style.transform = `translate(${dx}px,${dy}px)`; const m = Math.hypot(dx, dy) / R; if (m < .14) { this.mx = this.mz = 0; return; } this.mx = dx / R; this.mz = -dy / R; }
  // 取出一步（1/30 秒）的操作
  sample(auto) { const K = this.k; if (this.edge && !this.locked && this.noLock) this.yaw -= this.edge * .09 * this.opt.sens; let mx = this.mx, mz = this.mz; if (!this.touch || K.size) { mx = (K.has('KeyD') || K.has('ArrowRight') ? 1 : 0) - (K.has('KeyA') || K.has('ArrowLeft') ? 1 : 0) || mx; mz = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0) || mz; } const b = this.tap | (this.fireHeld || auto ? BTN.FIRE : 0) | (K.has('Space') ? BTN.JUMP : 0); this.tap = 0; return { mx, mz, yaw: this.yaw, pitch: this.pitch, btn: this.on ? b : 0 }; }
  destroy() { for (const [t, e, f, o] of this.l) t.removeEventListener(e, f, o); if (document.pointerLockElement === this.el) document.exitPointerLock(); }
}
