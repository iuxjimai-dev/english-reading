import * as THREE from '../vendor/three.module.min.js';
import { Character } from './character.js?v=10';
import { merged, snapper } from './models.js?v=10';
import { WEAPONS } from './weapons.js?v=10';
import { ITEMS, needText, owned } from './looks.js?v=10';

// 造型衣櫃：左邊是會轉的角色，右邊選髮型、帽子、背後的造型
const $ = (id) => document.getElementById(id);
const SIZE = 210;
export class Closet {
  constructor(renderer, saved, sfx) {
    Object.assign(this, { r: renderer, saved, sfx, open: false, icons: {}, cheer: 0 });
    this.scene = new THREE.Scene(); this.scene.add(new THREE.HemisphereLight(0xffffff, 0xd8e0d8, 1.9));
    const l = new THREE.DirectionalLight(0xffffff, 2); l.position.set(2, 5, -3); this.scene.add(l);
    this.cam = new THREE.PerspectiveCamera(24, 1, 0.1, 30); this.cam.position.set(0, 1.9, -7.7); this.cam.lookAt(0, 1.33, 0);
    this.f = { pos: new THREE.Vector3(), vel: { x: 0, z: 0 }, yaw: 0.35, pitch: 0, hp: 100, grounded: true, slip: 0, safe: 0, reloading: 0 };
    this.cv = $('cView'); this.cv.width = this.cv.height = SIZE * 2; this.g = this.cv.getContext('2d');
    let x = null; this.cv.onpointerdown = (e) => { x = e.clientX; this.cv.setPointerCapture(e.pointerId); };
    this.cv.onpointermove = (e) => { if (x !== null) { this.f.yaw += (e.clientX - x) * 0.012; x = e.clientX; this.hold = 2.5; } }; this.cv.onpointerup = this.cv.onpointercancel = () => { x = null; };
  }
  // 新拿到、還沒看過的造型
  fresh() { return ITEMS.filter((i) => owned(i, this.saved) && !this.saved.got.includes(`${i.slot}-${i.id}`)); }
  seen(list) { if (!list.length) return; this.saved.got.push(...list.map((i) => `${i.slot}-${i.id}`)); this.saved.write(); }
  next() { return ITEMS.filter((i) => !i.boss && !owned(i, this.saved)).sort((a, b) => a.need - b.need)[0]; }
  // 圖示第一次用到時才拍照
  photo(i, s = null) {
    const k = `${i.slot}-${i.id}`; if (this.icons[k]) return this.icons[k];
    const cam = s || snapper(this.r), m = merged(i.make()); this.icons[k] = cam.shoot(m, i.slot === 'back' ? [1.1, 0.5, 2.4] : [1, 0.75, -2.4]); m.geometry.dispose(); if (!s) cam.end(); return this.icons[k];
  }
  photos() {
    if (this.heads) return this.icons; const s = snapper(this.r); for (const i of ITEMS) this.photo(i, s);
    this.heads = [0, 1, 2, 3, 4].map((k) => { const c = new Character(s.scene, 0, false, false, k); c.blob.visible = false; c.setWeapon(WEAPONS.bubble); c.gun.visible = false; c.update({ ...this.f, yaw: 0.4 }, 0.01, 0); s.scene.remove(c.root); const url = s.shoot(c.root, [0, 0.25, -1], { center: new THREE.Vector3(0, 1.42, 0), radius: 0.62 }); c.dispose(); return url; });
    s.end(); return this.icons;
  }
  show() {
    this.open = true; this.photos(); const news = this.fresh(); this.news = new Set(news.map((i) => i.slot + i.id)); this.seen(news); this.f.yaw = 0.35; this.dress(); this.list();
  }
  hide() { this.open = false; this.char?.dispose(); this.char = null; }
  dress() { this.char?.dispose(); const w = this.saved.wear; this.char = new Character(this.scene, 0, false, false, w.look, w); this.char.setWeapon(WEAPONS.bubble); this.char.blob.visible = false; }
  put(slot, id) { const w = this.saved.wear; w[slot] = slot !== 'look' && w[slot] === id ? '' : id; this.saved.write(); this.cheer = 0.9; this.sfx('right'); if (slot === 'back' && w.back) { this.f.yaw = 2.6; this.hold = 1.6; } this.dress(); this.list(); }
  list() {
    const w = this.saved.wear, btn = (img, name, on, lock, go, isNew) => { const b = document.createElement('button'), i = document.createElement('img'), t = document.createElement('b'); i.src = img; i.alt = ''; t.textContent = name; b.append(i, t); b.setAttribute('aria-pressed', on); if (lock) { b.className = 'locked'; const s = document.createElement('small'); s.textContent = lock; b.append(s); } else if (isNew) { const e = document.createElement('em'); e.textContent = '新'; b.append(e); } b.onclick = () => { if (lock) { $('cMsg').textContent = `${name}：${lock}就能拿到`; } else { $('cMsg').textContent = ''; go(); } }; return b; };
    $('cHeads').replaceChildren(...this.heads.map((u, k) => btn(u, `${k + 1} 號`, w.look === k, '', () => this.put('look', k))));
    for (const slot of ['hat', 'back']) $(slot === 'hat' ? 'cHats' : 'cBacks').replaceChildren(...ITEMS.filter((i) => i.slot === slot).map((i) => btn(this.icons[`${slot}-${i.id}`], i.name, w[slot] === i.id, owned(i, this.saved) ? '' : needText(i), () => this.put(slot, i.id), this.news.has(slot + i.id))));
    const n = this.next(), k = this.saved.top; $('cSum').textContent = n ? `學會 ${k} 個單字，再 ${n.need - k} 個拿到${n.name}` : `學會 ${k} 個單字，造型全部到手！`;
  }
  // 借用主畫面的繪圖區畫角色，再複製到衣櫃的小畫面
  render(dt) {
    if (!this.open || !this.char) return;
    this.cheer = Math.max(0, this.cheer - dt); this.hold = Math.max(0, (this.hold || 0) - dt); if (!this.hold) this.f.yaw += dt * 0.7;
    this.char.update(this.f, dt, 0, this.cheer > 0);
    const r = this.r, k = r.getPixelRatio(), size = new THREE.Vector2(); r.getSize(size); const s = Math.min(SIZE, size.x, size.y);
    r.setViewport(0, 0, s, s); r.render(this.scene, this.cam); r.setViewport(0, 0, size.x, size.y);
    this.g.clearRect(0, 0, SIZE * 2, SIZE * 2); this.g.drawImage(r.domElement, 0, r.domElement.height - Math.floor(s * k), Math.floor(s * k), Math.floor(s * k), 0, 0, SIZE * 2, SIZE * 2);
  }
}
