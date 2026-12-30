// 觸控（每根手指各自追蹤）、鍵盤、滑鼠，統一成同一組輸入。
import { view, local } from './view.js?v=12';
const $ = (id) => document.getElementById(id);

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.active = false;
    this.sens = 1;
    this.touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
    this.onPause = () => {}; this.onTap = () => false;   // 點到單字泡泡時回傳 true
    this.keys = new Set();
    this.stickPtr = null;
    this.look = new Map();      // pointerId -> 上次位置
    this.firePtrs = new Set();
    this.sx = this.sy = 0;
    this.clear();
    this.applyMode();
    this.bindTouch(); this.bindDesktop();
  }
  applyMode() {
    document.body.classList.toggle('is-touch', this.touch);
    $('touch').hidden = !(this.active && this.touch);
  }
  setMode(touch) { if (touch !== this.touch) { this.touch = touch; this.applyMode(); } }
  setActive(on) {
    this.active = on; this.clear(); this.applyMode();
    if (on && !this.touch) this.lock();
    if (!on && document.pointerLockElement) document.exitPointerLock();
  }
  lock() {
    try { const p = this.canvas.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* 不支援時改用按住拖曳轉視角 */ }
  }
  clear() {
    this.keys.clear(); this.look.clear(); this.firePtrs.clear();
    this.stickPtr = null; this.sx = this.sy = 0; this.dx = this.dy = 0;
    this.mouseFire = false; this.jumpQ = false; this.reloadQ = false; this.swapQ = false; this.zoomQ = false; this.slotQ = undefined;
    $('stick').classList.remove('on'); $('stick').removeAttribute('style'); $('stick').firstElementChild.removeAttribute('style');
    document.querySelectorAll('.tbtn').forEach((b) => b.classList.remove('on'));
  }
  bindTouch() {
    const stick = $('stick'), knob = stick.firstElementChild, R = 48;
    const down = (el, fn) => el.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { /* 指標已放開 */ }
      fn(e);
    });
    const up = (el, fn) => ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => el.addEventListener(n, fn));
    let ox = 0, oy = 0;
    const move = $('zoneMove');
    const setStick = (e) => {
      const [lx, ly] = local(e); let x = lx - ox, y = ly - oy; const l = Math.hypot(x, y);
      if (l > R) { x *= R / l; y *= R / l; }
      knob.style.transform = `translate(${x}px,${y}px)`;
      const m = Math.min(1, l / R), k = m < 0.14 ? 0 : 1;   // 中央留一點不動作區
      this.sx = x / R * k; this.sy = y / R * k;
    };
    down(move, (e) => {
      const [lx, ly] = local(e); if (this.onTap(lx, ly) || this.stickPtr !== null) return;
      this.stickPtr = e.pointerId; ox = lx; oy = ly;
      stick.style.left = ox + 'px'; stick.style.top = oy + 'px'; stick.classList.add('on'); setStick(e);
    });
    move.addEventListener('pointermove', (e) => { if (e.pointerId === this.stickPtr) setStick(e); });
    up(move, (e) => {
      if (e.pointerId !== this.stickPtr) return;
      this.stickPtr = null; this.sx = this.sy = 0; stick.classList.remove('on'); stick.removeAttribute('style'); knob.removeAttribute('style');
    });
    // 右側空白處和射擊鍵都能拖曳轉視角
    const lookable = (el, onDown, onUp) => {
      down(el, (e) => { this.look.set(e.pointerId, [e.clientX, e.clientY]); onDown?.(e); });
      el.addEventListener('pointermove', (e) => {
        const p = this.look.get(e.pointerId); if (!p) return;
        this.dx += (e.clientX - p[0]) / view.s * 0.0058; this.dy += (e.clientY - p[1]) / view.s * 0.0046; p[0] = e.clientX; p[1] = e.clientY;
      });
      up(el, (e) => { this.look.delete(e.pointerId); onUp?.(e); });
    };
    lookable($('zoneLook'), (e) => this.onTap(...local(e)));
    const fire = $('tFire');
    lookable(fire, (e) => { this.firePtrs.add(e.pointerId); fire.classList.add('on'); },
      (e) => { this.firePtrs.delete(e.pointerId); if (!this.firePtrs.size) fire.classList.remove('on'); });
    const tap = (el, fn) => { down(el, () => { el.classList.add('on'); fn(); }); up(el, () => el.classList.remove('on')); };
    tap($('tJump'), () => { this.jumpQ = true; });
    tap($('tReload'), () => { this.reloadQ = true; });
    tap($('tSwap'), () => { this.swapQ = true; });
    tap($('tScope'), () => { this.zoomQ = true; });
    // 避免 iOS 長按選取、雙指縮放
    $('touch').addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.setMode(true); else if (e.pointerType === 'mouse') this.setMode(false); }, true);
  }
  bindDesktop() {
    const GAME = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyR', 'KeyQ', 'KeyE', 'Digit1', 'Digit2']);
    addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'Escape' || e.code === 'KeyP') { this.onPause(); return; }
      if (!GAME.has(e.code) || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); this.setMode(false);
      if (!e.repeat) { if (e.code === 'Space') this.jumpQ = true; if (e.code === 'KeyR') this.reloadQ = true; if (e.code === 'KeyQ') this.swapQ = true; if (e.code === 'KeyE') this.zoomQ = true; if (e.code === 'Digit1') this.slotQ = 0; if (e.code === 'Digit2') this.slotQ = 1; }
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    this.canvas.addEventListener('mousedown', (e) => {
      if (!this.active || this.touch) return;
      if (e.button === 2) this.zoomQ = true;
      if (e.button !== 0) return;
      if (!document.pointerLockElement) this.lock();
      this.mouseFire = true;
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouseFire = false; });
    addEventListener('mousemove', (e) => {
      if (!this.active || this.touch) return;
      if (document.pointerLockElement || (e.buttons & 1)) {
        const m = (v) => Math.max(-200, Math.min(200, v));   // 有些瀏覽器偶爾回報一次超大位移
        this.dx += m(e.movementX) * 0.0024; this.dy += m(e.movementY) * 0.0024;
      }
    });
    addEventListener('wheel', () => { if (this.active && !this.touch && performance.now() - (this.wheelAt || 0) > 350) { this.wheelAt = performance.now(); this.swapQ = true; } }, { passive: true });
    let was = false;
    document.addEventListener('pointerlockchange', () => {
      const now = !!document.pointerLockElement;
      if (was && !now && this.active) this.onPause();
      was = now;
    });
    addEventListener('blur', () => { if (this.active) this.onPause(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.active) this.onPause(); });
  }
  // 每個畫面取一次
  read() {
    const k = (a, b) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    let x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.sx;
    let y = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp') + this.sy;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    const o = { x, y, dx: this.dx * this.sens, dy: this.dy * this.sens, fire: this.mouseFire || this.firePtrs.size > 0, jump: this.jumpQ, reload: this.reloadQ, swap: this.swapQ, zoom: this.zoomQ, slot: this.slotQ };
    this.dx = this.dy = 0; this.jumpQ = this.reloadQ = this.swapQ = this.zoomQ = false; this.slotQ = undefined;
    return o;
  }
}
