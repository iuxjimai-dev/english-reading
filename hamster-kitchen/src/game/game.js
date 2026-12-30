// 遊戲主程式：畫面狀態（標題、走動、料理、布置）、鏡頭、操作、進度
import * as THREE from 'three';
import { fit } from '../ui/fit.js';
import { Stage } from '../engine/renderer.js';
import { Audio } from '../engine/audio.js';
import { Particles } from '../engine/particles.js';
import { House, ANCHORS, PASS, seasonOf, SEASON } from '../world/house.js';
import { Nav } from '../world/nav.js';
import { prepHamster, setFur } from '../world/hamster.js';
import { platedDish, topOf } from '../world/dishmodels.js';
import { disposeTree } from '../engine/kit.js';
import { Kitchen } from './kitchen.js';
import { Save } from './save.js';
import { Guide } from './guide.js';
import { Layout } from './layout.js';
import { Actor } from './actors.js';
import { Service } from './service.js';
import { Decorate } from './decorate.js';
import { ACHS, XP, TITLES, lvOf, openRecipes, REGULARS, GUESTS, UPS } from './content.js';
import { judge, nearHidden } from '../core/judge.js';
import { RECIPES, RBY } from '../core/recipes.js';
import { ING } from '../core/ingredients.js';
import { HUD, STATIONS } from '../ui/hud.js';
import { Thumbs, chefDef } from '../ui/thumbs.js';
import { Screens } from '../ui/screens.js';
import { PAW } from '../stations/base.js';
import { StoreStation } from '../stations/store.js';
import { SinkStation, BoardStation } from '../stations/prep.js';
import { BowlStation, BlenderStation } from '../stations/mix.js';
import { StoveStation } from '../stations/stove.js';
import { TableStation } from '../stations/table.js';
import { OvenStation } from '../stations/oven.js';
import { PlateStation } from '../stations/plate.js';
import { clamp, damp, pick, rnd, today, Emitter } from '../core/util.js';
const V = new THREE.Vector3(), V2 = new THREE.Vector3(), RC = new THREE.Raycaster(), N2 = new THREE.Vector2(), FL = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
export class Game extends Emitter {
  constructor(canvas, root) { super(); this.canvas = canvas; this.root = root; this.save = new Save(); this.mode = 'boot'; this.act = null; this.station = null; this.guide = null; this.keys = {}; this.cam = { yaw: 0, pitch: 0.62, dist: 9.4, x: -3, z: 0 }; this.t = 0; this.tmp = []; }
  // 分段載入，讓進度條會動
  async boot(prog) {
    const w = () => new Promise((r) => setTimeout(r, 0)), S = this.save; prog(0.05, '正在點亮小燈……'); await w(); try { await Promise.race([Promise.all([document.fonts.load('40px Huninn', '倉鼠幸福小廚房'), document.fonts.load('40px Huninn', 'Aa')]), new Promise((r) => setTimeout(r, 2500))]); } catch { /* 沒有字型就用系統字 */ }
    this.stage = new Stage(this.canvas); this.audio = new Audio(); this.audio.vol = { music: S.set.music, sfx: S.set.sfx }; const play = this.audio.play.bind(this.audio); this.audio.play = (n, x) => { if (n === 'chop') this.stat('chop'); else if (n === 'crack') this.stat('crack'); if (n && n !== 'none') play(n, x); };
    this.parts = new Particles(this.stage.scene); prog(0.15, '正在幫倉鼠梳毛……'); await w(); prepHamster(); this.stage.onQuality = (q) => { setFur(q.fur); this.parts.k = q.parts; }; this.applyQuality();
    prog(0.35, '正在擦亮鍋子……'); await w(); this.house = new House(this.stage); this.house.prop.stove.visible = this.house.prop.bowl.visible = false; this.nav = new Nav(); this.k = new Kitchen(); this.thumbs = new Thumbs(this.stage); prog(0.5, '正在擺好盤子……'); await w();
    this.ui = this.hud = new HUD(this, this.root); this.screens = new Screens(this); const st = (this.stations = {}); const mk = { fridge: StoreStation, pantry: StoreStation, sink: SinkStation, board: BoardStation, bowl: BowlStation, blender: BlenderStation, stove: StoveStation, table: TableStation, oven: OvenStation, plate: PlateStation }; for (const id in mk) { st[id] = new mk[id](this, id); prog(0.5 + 0.3 * (Object.keys(st).length / 10)); await w(); }
    prog(0.84, '正在布置餐廳……'); await w(); this.layout = new Layout(this); this.chef = new Actor(this, chefDef(S.d.chef)); this.chef.steps = true; this.chef.v = 3.7; this.chef.place(-3.6, 2.5, 0); PAW.fur = S.d.chef.fur; this.service = new Service(this); this.deco = new Decorate(this); this.applySave(); this.applyHand();
    this.k.on('log', () => this.guideCheck()); this.k.on('tray', () => { if (this.station) this.refresh(); }); this._input(); prog(0.95, '倉鼠穿好圍裙了！'); await w(); this.toTitle(true); this.stage.updateCam(0.01); this.stage.render(); prog(1, '準備好了！'); await w();
    this.last = performance.now(); requestAnimationFrame((t) => this.loop(t)); this.ready = true; this.emit('ready');
  }
  applyQuality() { const q = this.save.set.q; this.stage.auto = q === 'auto'; const weak = (navigator.deviceMemory || 8) <= 3 || (navigator.hardwareConcurrency || 8) <= 4; this.stage.setQuality(q === 'auto' ? (weak ? 'mid' : 'high') : q); this.stage._n = -120; }
  applySave() { const d = this.save.d; this.k.level = d.lv; this.k.applyUpgrades(d.up); this.season = d.theme || seasonOf(); this.house.setSeason(this.season); this.house.setFloor(d.layout?.floor || this.save.d.floorOn || 'oak'); this.house.setWall(this.save.d.wallOn || 'lilac'); this.house.setSign(d.shop); this.layout.load(); this.house.setTime(this.hour()); }
  hour() { const h = new Date().getHours() + new Date().getMinutes() / 60; return h < 6 || h >= 19 ? 0.82 : h < 15 ? 0.32 : 0.32 + ((h - 15) / 4) * 0.42; }
  // ── 主迴圈 ──
  loop(now) { requestAnimationFrame((t) => this.loop(t)); const ms = Math.min(250, now - this.last); this.last = now; if (document.hidden) return; this.step(Math.min(0.05, ms / 1000)); this._lazy(); this.stage.render(); this.stage.autoTune(ms); }
  step(dt) {
    this.t += dt; const pause = this.hud.busy || this.paused, S = this.save.set, kd = pause ? 0 : dt * (S.slow ? 0.6 : 1);
    if (kd) this.k.tick(kd, this.station?.id); for (const id in this.stations) this.stations[id].update(dt); this.house.update(dt); this.layout.update(dt); this.parts.update(dt, this.stage.h);
    if (this.mode === 'home') this._walk(pause ? 0 : dt); this.chef.update(dt); if (!pause) this.service.update(dt); else this.service.idle(dt); this.deco.update(dt); if (this.taster) this._taste(dt); this._cam(dt); this.stage.updateCam(dt); this.hud.frame(); this._heat(dt);
    if (this.dirty && !this.pdown) { this.dirty = false; if (this.station) { this.hud.paintCook(); this.pad(); } else if (this.mode === 'home') this.hud.paintGuide(); } this.gT = (this.gT || 0) - dt; if (this.gT <= 0 && !pause) { this.gT = 0.35; this.guideCheck(); if (this.station) this.hud.refreshStatus(); }
  }
  // 沒在看的鍋子快焦掉了，提醒一下
  _heat(dt) { this.wT = (this.wT || 0) - dt; if (this.wT > 0 || this.hud.busy) return; const k = this.k, at = this.station?.id; const b = k.pan.bodies.some((x) => x.ch > 0.12) || k.pan.pool?.ch > 0.12; if (b && at !== 'stove') { this.hud.toast('平底鍋好像有焦味，快去看看', 'warn'); this.wT = 12; } else if (k.oven.food && k.oven.crust > 1.35 && at !== 'oven') { this.hud.toast('烤箱飄出香味，差不多可以拿出來了', 'oven'); this.wT = 12; } }
  // ── 鏡頭 ──
  _cam(dt) {
    const c = this.cam, st = this.stage; if (this.mode === 'title') { const a = Math.sin(this.t * 0.11) * 0.22 + 0.1, p = innerWidth < innerHeight; st.to([1.9 + Math.sin(a) * 11, 4.6 + Math.sin(this.t * 0.17) * 0.3, Math.cos(a) * (p ? 16 : 11.5)], [p ? 3.6 : 1.9, p ? 1 : 1.35, -0.4], { fov: 34, k: 1.6 }); st.dof = 0.7; st.focus(V.set(3.9, 0.6, 2), 7); }
    else if (this.mode === 'home') { c.x = damp(c.x, clamp(this.chef.x, -7.4, 8), 5, dt); c.z = damp(c.z, clamp(this.chef.z, -2.4, 2.6), 5, dt); const r = c.dist, h = Math.sin(c.pitch) * r, q = Math.cos(c.pitch) * r; st.to([c.x + Math.sin(c.yaw) * q, 0.75 + h, c.z + Math.cos(c.yaw) * q], [c.x, 0.95, c.z - 0.95], { fov: 36, k: 7 }); st.dof = damp(st.dof, 0.5, 4, dt); st.focus(V.set(c.x, 0, c.z - 0.5), clamp(c.dist * 0.95, 6, 12)); }
    else if (this.mode === 'dress') { const w = innerWidth > innerHeight, q = w ? 0.95 : 0; st.to([-3.6 + q, 1.35, 6.3], [-3.6 + q, w ? 0.72 : 0.05, 2.4], { fov: 30, k: 5 }); st.dof = damp(st.dof, 0.3, 4, dt); st.focus(V.set(-3.6, 0.7, 2.4), 3.6); }
    else if (this.mode === 'cook') st.dof = damp(st.dof, 0.45, 4, dt);
  }
  // 料理時：先排好面板，再把鏡頭移到「手要碰的東西」都沒有被擋住的位置
  pad() {
    const st = this.stage, S = this.station; if (this.mode !== 'cook' || !S) return; if (this.pid != null) { this.padLater = 1; return; } this.padLater = 0; const W = innerWidth, H = innerHeight, A = this.hud.arrange(), key = S.id + (S.sel || '') + W + 'x' + H; const list = S.work().map((p) => S.world(p));
    const r = fit(st.plan(list), A.obs, W, H, { center: A.port, y: (A.top - A.bottom) / 2, cur: this.fitKey === key ? st.fitT : null }); if (this.fitKey !== key) { st.peek = null; this.hud.peekBtn(false); } this.fitKey = key; st.vpT = null; st.fitT = r; st.fitS = 1;
  }
  // 拖曳、兩指：自己移動視角（換料理檯或按「回正」就恢復）
  look(dx, dy, k = 1) { const st = this.stage, P = (st.peek ||= { x: 0, y: 0, k: 1 }), W = innerWidth, H = innerHeight, k1 = clamp(P.k * k, 0.7, 2.4), q = k1 / P.k; P.k = k1; P.x = clamp(P.x * q + dx, -W * 0.7 * k1, W * 0.7 * k1); P.y = clamp(P.y * q + dy, -H * 0.6 * k1, H * 0.6 * k1); this.hud.peekBtn(Math.hypot(P.x, P.y) > 24 || Math.abs(P.k - 1) > 0.06); }
  lookBack() { this.stage.peek = null; this.hud.peekBtn(false); }
  // 步驟卡上的食材也可以直接點：走到對的地方，拿一份
  fetch(id) { if (this.hud.busy || !this.station) return; if (id === 'water') { this.goStation('sink'); this.station.actions().find((a) => a.id === 'cup')?.fn(); this.refresh(); this.guideCheck(); return; } for (const st of ['fridge', 'pantry']) { const S = this.stations[st]; S.fill(); const it = S.list.find((o) => o.id === id); if (!it) continue; if (this.station.id !== st) this.goStation(st); S.take(it); this.refresh(); this.guideCheck(); return; } }
  aim(S, snap) { const v = S.view(), p = v.p; this.stage.to(p.map((q, i) => q + v.cam[i]), p.map((q, i) => q + v.look[i]), { fov: v.fov, k: 6.5, snap }); this.stage.focus(V.set(...p), 3.2); }
  retarget() { if (this.station) { this.aim(this.station); this.refresh(); } }
  // ── 標題 ──
  toTitle(first) { this.leave(true); this.mode = 'title'; this.stage.vpT = this.stage.fitT = null; document.body.dataset.mode = 'title'; this.hud.stationMarks(false); this.chef.g.visible = true; this.chef.stop(); this.chef.place(3.9, 2.1, 0.15); this.chef.h.set('wave'); this.screens.title(first); }
  begin() { if (!this._ns) { this._ns = 1; this.save.on('nosave', () => this.hud.toast('這次沒辦法存檔！關掉以後進度會不見，可以先到設定產生存檔碼', 'warn')); } this.audio.start(); this.screens.closeTitle(); if (this.save.d.story < 1) return this.screens.story(() => this.screens.wardrobe(() => { this.save.d.story = 1; this.save.touch(); this.home(); this.screens.welcome(); }, true)); this.home(); this.save.goodCopy(); }
  home() { this.leave(true); this.mode = 'home'; this.stage.fitT = null; this.stage.vpT = [innerWidth < innerHeight ? 100 : 30, innerHeight < 560 ? 90 : 150, 0.3]; this.hud.pops.querySelectorAll('.stip').forEach((e) => e.remove()); document.body.dataset.mode = 'home'; this.chef.g.visible = true; this.house.setTime(this.service.on ? this.house.time : this.hour()); this.hud.buildHome(); this.hud.stationMarks(true); this.showMarks = true; if (this.guide) this.hud.paintGuide(); document.body.classList.toggle('first', this.save.d.plays < 1); }
  // ── 料理站 ──
  walkTo(id) { if (this.mode !== 'home' || this.hud.busy) return; const a = ANCHORS[id]; this.audio.play('tap'); if (this.wt === id && this.chef.path) return this.goStation(id); this.wt = id; if (Math.hypot(this.chef.x - a.stand[0], this.chef.z - a.stand[1]) < 0.4) return this.goStation(id); this.chef.go(a.stand[0], a.stand[1], { face: a.face, v: 4.2, done: () => { if (this.mode === 'home') this.goStation(id); } }); }
  goStation(id) {
    if (!this.stations[id] || this.mode === 'taste') return; if (this.station?.id === id) { this.retarget(); return; } if (this.deco.on) return; if (this.chef.carry) { if (this.service.on) { this.service.putBack(); } }
    const S = this.stations[id], from = this.station; if (from) { this._bring(from, id); from.exit(); } this.hud.closeSea(true); this.station = S; this.audio.hushLoops(); if (this.mode !== 'cook') { this.mode = 'cook'; document.body.dataset.mode = 'cook'; this.hud.stationMarks(false); this.act ||= this.service.on ? 'shop' : 'free'; }
    const a = ANCHORS[id]; this.chef.place(a.stand[0], a.stand[1], a.face); this.chef.g.visible = false; const g = this.guide && !this.guide.finished ? this.guide.goal() : null; if (g?.st === id) { if (g.tab && S.sel !== g.tab) S.sel = g.tab; if (g.tool) { S._want = g.tool; S._mold0 = g.mold; } } S.enter(); if (g?.st === id && g.tab) S.select?.(g.tab); this.aim(S); this.audio.play('page'); this.hud.buildCook(); this.pad(); if (!this.save.d.seen['st_' + id]) { this.save.d.seen['st_' + id] = 1; this.save.touch(); this.screens.stationTip(id); }
  }
  // 照著食譜做時，離開大碗會順手把調好的東西帶走
  _bring(from, id) { const g = this.guide; if (!g || g.finished || !['bowl', 'blender'].includes(from.id) || from.crack) return; const c = g.goal(); if (c.collect && c.st === from.id && id !== from.id) from.take(); }
  goGoal() { const g = this.guide?.goal(); if (!g) return; if (this.station?.id === g.st) { if (g.tab) this.station.select?.(g.tab); this.refresh(); } else this.goStation(g.st); }
  leave(quiet) { if (this.station) { this.station.exit(); this.station = null; this.audio.hushLoops(); } this.hud?.closeSea(true); void quiet; }
  leaveStation() { const s = this.station?.id; this.leave(); if (s) { const a = ANCHORS[s]; this.chef.place(a.stand[0], a.stand[1], 0); this.cam.x = this.chef.x; this.cam.z = this.chef.z; } this.audio.play('back'); if (!this.service.on && !this.guide) { const B = this.k.busy(); this.act = this.k.tray.length || B.pan || B.pot || B.oven || B.steamer ? this.act : null; } this.home(); }
  useFood(f) {
    const S = this.station, k = this.k; if (!S) return; if (!k.get(f.uid)) return; S.pickSea(null); this.hud.closeSea(true); const p = f.parts[0], raw = f.form === 'raw' && f.parts.length === 1;
    if ((S.id === 'fridge' || S.id === 'pantry') && raw && p.cut === 'whole' && !p.done && (!p.washed || !ING[p.id].wash)) { const g = k.use(f.uid); void g; this.k.log.take[p.id] = Math.max(0, (this.k.log.take[p.id] || 0) - 1); this.hud.toast(`${ING[p.id].zh}放回去了`, 'undo'); this.audio.play('drop'); this.refresh(); this.guideCheck(); return; }
    const all = !raw || p.cut !== 'whole' || S.id === 'sink' || S.id === 'board', g = k.use(f.uid, all); if (!g) return; const ok = S.drop(g); if (!ok) { k.give(g); this.audio.play('oops'); } else { this.buzz(8); this.audio.play('pick'); } this.refresh(); this.guideCheck();
  }
  refresh() { this.dirty = true; } refreshStatus() { this.hud.refreshStatus(); }
  // 小圖排隊畫，一格畫一兩張，打開食譜書才不會卡住
  lazy(f) { (this.lq ||= []).push(f); } _lazy() { const q = this.lq; if (!q?.length) return; const t = performance.now(); do { try { q.shift()(); } catch (e) { console.warn(e); } } while (q.length && performance.now() - t < 9); }
  applyHand() { document.body.dataset.hand = this.save.set.hand; }
  setChef(c) { const o = this.chef, { x, z, yaw } = o; o.dispose(); this.chef = new Actor(this, chefDef(c)); this.chef.steps = true; this.chef.v = 3.7; this.chef.place(x, z, yaw); this.chef.h.set('wave'); setTimeout(() => this.chef.h.state === 'wave' && this.chef.h.set('idle'), 1300); }
  dress(on) { if (on) { this.mode = 'dress'; document.body.dataset.mode = 'dress'; this.hud.stationMarks(false); this.chef.g.visible = true; this.chef.place(-3.6, 2.4, 0); this.chef.stop(); } }
  buzz(ms) { if (this.save.set.haptic) try { navigator.vibrate?.(ms); } catch { /* 不支援就算了 */ } }
  label(g) { return this.save.set.en ? `${g.zh}\n${g.en}` : g.zh; }
  guideNeeds() { return this.guide?.needs() || null; }
  guideCheck() { const g = this.guide; if (!g) return; const i = g.i, fin = g.finished; if (g.check()) { this.refresh(); if (g.i > i && !fin) { this.audio.play('ok'); if (g.finished) this.hud.toast('步驟都完成了！可以裝飾一下再端出去', 'star'); } } }
  freeTip() { const b = this.k.tray; return !b.length ? '想煮什麼就煮什麼！先去冰箱和儲藏櫃挑食材。' : pick.call(null, ['什麼組合都可以試，失敗也很有趣。', '切法不一樣、火候不一樣，味道就不一樣。', '說不定會發現隱藏食譜喔！', '做好以後到裝盤區，端給倉鼠試吃。'], () => (Math.floor(this.t / 9) % 4) / 4 + 0.01); }
  // ── 學食譜、自由料理 ──
  startLearn(id) { this.hud.closeAll(); const go = () => { this.leave(true); this.k.reset(); this.act = 'learn'; this.guide = new Guide(this.k, RBY[id]); this.stats = null; const g = this.guide.goal(); this.goStation(g.st); this.hud.toast(`開始學「${RBY[id].zh}」`, 'book'); }; const B = this.k.busy(); if (this.k.tray.length || B.pan || B.pot || B.oven || B.steamer) this.hud.confirm('廚房裡還有做到一半的東西，要先收乾淨再開始嗎？', go, { ok: '收乾淨，開始', icon: 'sink' }); else go(); }
  // 營業中看著食譜煮（不清空廚房）
  cookWith(id) { this.hud.closeAll(); this.guide = new Guide(this.k, RBY[id]); this.act = this.service.on ? 'shop' : 'learn'; if (this.mode === 'cook') { this.refresh(); this.goGoal(); } else this.goStation(this.guide.goal().st); }
  startFree() { this.hud.closeAll(); this.act = 'free'; this.guide = null; this.goStation('fridge'); }
  stopCook() { this.guide = null; this.act = null; this.leave(); this.k.reset(); this.home(); }
  // 裝盤完成 → 端出去
  finishDish(dish, style) {
    this.save.d.stats.garnish += dish.plating?.garnishes?.length || 0; const cv = this.thumbs.photo(dish, style, 320), img = jpg(cv); this.lastImg = img;
    if (this.service.on) { if (!this.service.addPass({ dish, style, img })) { this.hud.toast('出餐檯放滿了，先端一盤給客人吧', 'warn'); return false; } this.guide = null; this.k.newLog(); for (const v of ['pan', 'pot', 'steamer']) if (this.k[v].empty) this.k[v].knob = 0; setTimeout(() => { this.leave(); this.chef.place(PASS.stand[0], PASS.stand[1], Math.PI / 2); this.cam.x = this.chef.x; this.home(); this.service.autoCarry(); }, 350); return true; }
    const target = this.guide ? this.guide.r : null, res = judge(dish, { target }); const learn = !!this.guide; this.act = learn ? 'learn' : 'free'; setTimeout(() => this.taste(dish, style, res, img, target), 260); return true;
  }
  // 試吃員：站在小凳子上吃給你看
  taste(dish, style, res, img, target) {
    this.leave(); this.mode = 'taste'; this.stage.vpT = this.stage.fitT = null; document.body.dataset.mode = 'taste'; this.hud.closeAll(); const d = this.save.d, met = REGULARS.filter((g) => d.friends[g]), who = !d.plays ? 'grandma' : Math.random() < 0.2 ? 'grandma' : pick(met.length > 2 ? met : ['peanut', 'mochi', 'pudding', 'cocoa', 'sesame']);
    const A = new Actor(this, GUESTS[who]); A.place(-3.15, -0.42, 0); A.g.position.y = 0.42; const stool = this._stool(); const m = platedDish(dish, style); m.position.set(-3.15, 0.8, 0.5); m.scale.setScalar(0.95); this.stage.scene.add(m, stool); this.house.prop.plate.visible = false; this.chef.g.visible = false;
    this.taster = { A, m, stool, t: 0, ph: 0, dish, style, res, img, target, who, steam: topOf(m) }; const wide = innerWidth > innerHeight * 1.15; const tall = clamp((topOf(m) - 0.95) / 0.35); m.position.x -= 0.3 * tall; m.position.y -= 0; this.stage.to([-3.15 + (wide ? 0.95 : 0.1), 2.15 + tall * 0.25, 3.35], [-3.15 + (wide ? 0.62 : 0), wide ? 1.12 : 0.92, 0], { fov: wide ? 33 : 30, k: 5 }); this.stage.focus(V.set(-3.15, 0.8, 0.3), 3.4); this.stage.dof = 0.35; A.h.set('wave'); A.h.lookAt(null); this.audio.play('bell'); this.audio.voice?.('hi'); this.hud.toast(`${GUESTS[who].zh}來試吃了！`, 'ham');
  }
  _stool() { if (this.stoolM) return this.stoolM; const g = new THREE.Group(), m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.42, 28), new THREE.MeshStandardMaterial({ color: '#cdb6ea', roughness: 0.8 })); m.position.set(-3.15, 0.21, -0.42); m.castShadow = m.receiveShadow = true; g.add(m); g.userData.shared = 1; return (this.stoolM = g); }
  _taste(dt) {
    const T = this.taster, h = T.A.h, k = T.res.kind, s = T.res.stars; T.t += dt; T.A.h.update(dt); if (Math.random() < dt * 7 && T.t < 5) this.parts.emit('steam', V.set(-3.15, 0.95, 0.5), { life: 1.3, size: 0.12, size2: 0.35, v: [0, 0.35, 0], alpha: 0.35, spread: 0.12 });
    const go = (ph, at, f) => { if (T.ph === ph && T.t > at) { T.ph++; f(); } };
    go(0, 1.0, () => { h.set('sniff'); h.lookAt(V2.set(-3.15, 0.9, 0.5).clone()); }); go(1, 2.3, () => { h.set('eat'); this.audio.voice?.('munch'); }); go(2, 3.9, () => { h.set('chew'); });
    go(3, 5.1, () => { h.lookAt(null); const P = V.set(-3.15, 1.85, -0.2).clone(); if (s >= 4) { h.set('joy'); h.face('star', 'big', null, 3); this.parts.burst('heart', P, 16, () => ({ v: [rnd(-1, 1), rnd(0.6, 1.8), rnd(-0.2, 0.4)], life: 1.4, size: rnd(0.12, 0.24), g: 1, color: pick(['#ff9fb8', '#ffc4d4', '#ff7a9a']) })); this.audio.play('fanfare'); } else if (k === 'failed') { h.set('yuck'); h.face('squint', 'wavy', 'S', 3); this.audio.play('oops'); this.audio.voice?.('sad'); } else if (k === 'mystery') { h.set('confused'); h.face('open', 'o', 'S', 3); this.audio.voice?.('hmm'); this.parts.burst('spark', P, 14, () => ({ v: [rnd(-1, 1), rnd(0.4, 1.4), 0.2], life: 1.3, size: 0.12, color: pick(['#cdb6ea', '#a9cdf2', '#c4e8c0']) })); } else { h.set('bliss'); this.parts.burst('note', P, 7, () => ({ v: [rnd(-0.6, 0.6), rnd(0.5, 1.2), 0.2], life: 1.5, size: 0.16, color: '#b99be0' })); this.audio.play('ok'); this.audio.voice?.('yum'); } });
    go(4, 6.5, () => this.tasteDone()); if (T.skip && T.ph < 5) { T.ph = 5; this.tasteDone(); }
  }
  tasteDone() { const T = this.taster; if (T.shown) return; T.shown = 1; const got = this.award(T.dish, T.res, T.img, { mode: this.act }); this.screens.result({ ...T, got, line: GUESTS[T.who].lines[T.res.stars >= 4 ? 'yum' : T.res.stars >= 3 ? 'ok' : 'sad'] }); }
  endTaste() { const T = this.taster; if (!T) return; T.A.dispose(); this.stage.scene.remove(T.m, T.stool); disposeTree(T.m); this.house.prop.plate.visible = true; this.taster = null; this.mode = 'home'; this.k.newLog(); this.chef.place(-3.15, 1.7, 0); }
  // ── 進度 ──
  stat(k, n = 1) { const s = this.save.d.stats; s[k] = (s[k] || 0) + n; this.save.touch(); }
  award(dish, res, img, { mode, price = 0 } = {}) {
    const d = this.save.d, out = { xp: 0, coins: 0, first: false, best: false, hidden: null }; d.plays++; const td = (d.today && d.today.date === today() ? d.today : (d.today = { date: today(), n: {} })); const key = res.recipe || 'free:' + [...new Set(dish.parts.map((p) => p.id))].sort().join(); const times = (td.n[key] = (td.n[key] || 0) + 1);
    out.xp = Math.round((8 + res.stars * 4) * (times === 1 ? 1 : times === 2 ? 0.75 : 0.5)); if (res.recipe) { const r = RBY[res.recipe], o = d.recipes[r.id]; if (!o) { out.first = true; out.xp += 18; out.coins += 12; d.recipes[r.id] = { n: 1, best: res.score, stars: res.stars, first: today() }; if (r.hidden && !d.hidden.includes(r.id)) { d.hidden.push(r.id); out.hidden = r; out.coins += 40; out.xp += 25; } } else { o.n++; if (res.score > o.best) { out.best = res.stars > o.stars; if (out.best) out.xp += 8; o.best = res.score; o.stars = Math.max(o.stars, res.stars); } } }
    else if (times === 1) { out.first = true; out.xp += 6; } const S = d.stats; if (res.kind === 'perfect') S.perfect++; if (res.stars >= 5) S.five++; if (['failed', 'mystery', 'creative', 'improved'].includes(res.kind)) S[res.kind]++; if (mode === 'learn') S.learn++; if (mode === 'free') S.free++;
    if (out.first || res.kind === 'creative' || res.kind === 'mystery') out.photo = this.keepPhoto(img, res); if (!res.recipe) out.near = nearHidden(dish, new Set(d.hidden)); void price; this.gain(out.xp, out.coins); this.save.touch(); return out;
  }
  gain(xp, coins) { const d = this.save.d; d.xp += xp; if (coins) { d.coins += coins; d.stats.coins += Math.max(0, coins); this.hud.coins(d.coins); } const l = lvOf(d.xp); if (l > d.lv) { this.lvUp = this.lvUp || d.lv; d.lv = l; this.k.level = l; for (const s of ['fridge', 'pantry']) this.stations[s].lv = 0; } this.save.touch(); }
  spend(n) { const d = this.save.d; if (d.coins < n) { this.hud.toast(`還差 ${n - d.coins} 枚金幣，去營業賺一點吧`, 'coin'); this.audio.play('oops'); return false; } d.coins -= n; this.hud.coins(d.coins); this.audio.play('coin'); this.save.touch(); return true; }
  xpPct() { const d = this.save.d, a = XP[d.lv - 1] ?? 0, b = XP[d.lv] ?? a + 1; return d.lv >= XP.length ? 1 : clamp((d.xp - a) / (b - a)); }
  keepPhoto(img, res, o = {}) { const d = this.save.d; d.album.push({ img, name: res.name, kind: res.kind, stars: res.stars, date: today(), ...o }); while (d.album.length > 40) { const i = d.album.findIndex((a) => !a.fav); if (i < 0) break; d.album.splice(i, 1); } this.save.touch(); return d.album[d.album.length - 1]; }
  photo() { this.stage.render(); const c = document.createElement('canvas'), s = this.canvas, w = 480, h = 360, r = Math.max(w / s.width, h / s.height); c.width = w; c.height = h; c.getContext('2d').drawImage(s, (w - s.width * r) / 2, (h - s.height * r) / 2, s.width * r, s.height * r); this.audio.play('camera'); const f = document.createElement('div'); f.className = 'flash'; this.root.append(f); setTimeout(() => f.remove(), 500); this.keepPhoto(c.toDataURL('image/jpeg', 0.75), { name: '廚房的一天', kind: 'scene', stars: 0 }); this.hud.toast('照片存進相簿了', 'album'); this.checkAch(); }
  // 升級、成就：在結果看完以後再跳出來
  after(done) { const d = this.save.d, list = []; if (this.lvUp) { const from = this.lvUp; this.lvUp = 0; const rs = RECIPES.filter((r) => !r.hidden && r.lv > from && r.lv <= d.lv), up = Object.keys(UPS).filter((u) => UPS[u].lv > from && UPS[u].lv <= d.lv); list.push((n) => this.screens.levelUp(d.lv, TITLES[d.lv], rs, up, n)); } const run = () => { const f = list.shift(); if (f) f(run); else { this.checkAch(); done?.(); } }; run(); }
  checkAch() { const d = this.save.d; let k = 0; for (const a of ACHS) if (!d.ach[a.id] && a.v(d) >= a.n) { d.ach[a.id] = today(); d.coins += a.coin; setTimeout(() => this.screens.achPop(a), 400 + k++ * 2600); } if (k) { this.hud.coins(d.coins); this.save.touch(); } }
  // ── 走動 ──
  _walk(dt) {
    const K = this.keys, j = this.joy; let x = (K.right ? 1 : 0) - (K.left ? 1 : 0), y = (K.down ? 1 : 0) - (K.up ? 1 : 0); if (j) { x = j.x; y = j.y; } const a = this.cam.yaw; this.chef.drive(x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a), dt, 3.3); if (x || y) this.wt = null;
    if (!j && !this.pdown && (this.chef.mv || this.chef.dr)) this.cam.yaw = damp(this.cam.yaw, 0, 0.7, dt);
  }
  _input() {
    const P = (this.ptr = new Map()), c = this.canvas, lone = () => P.size === 1; const S = () => (this.mode === 'cook' ? this.station : null);
    c.addEventListener('pointerdown', (e) => { e.preventDefault(); this.audio.start(); if (e.button > 0 && e.pointerType === 'mouse' && this.mode === 'cook') return; try { c.setPointerCapture(e.pointerId); } catch { /* 測試用事件沒有指標 */ } P.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now(), m: 0 }); if (this.mode === 'taste' && this.taster && !this.taster.shown && this.taster.t > 1) { this.taster.skip = 1; return; } if (this.hud.busy) return; if (this.mode === 'cook') this.hud.pops.querySelectorAll('.stip').forEach((x) => x.remove()); if (this.mode === 'cook' && P.size === 2) { const q = P.get(this.pid); if (q) S().letGo({ x: q.x, y: q.y }); this.pid = null; this.pdown = 0; return; } if (this.mode === 'cook' && lone()) { this.pid = e.pointerId; this.pdown = 1; S().pd({ x: e.clientX, y: e.clientY }); } else if (this.mode === 'deco' && lone()) this.deco.pd(e); });
    c.addEventListener('pointermove', (e) => { const p = P.get(e.pointerId); if (!p) { if (this.mode === 'cook' && e.pointerType === 'mouse') S()?.pm({ x: e.clientX, y: e.clientY }); return; } const dx = e.clientX - p.x, dy = e.clientY - p.y; p.m += Math.hypot(dx, dy); if (P.size === 2 && (this.mode === 'home' || this.mode === 'deco' || this.mode === 'cook')) { const [a, b] = [...P.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y); p.x = e.clientX; p.y = e.clientY; const d1 = Math.hypot(a.x - b.x, a.y - b.y); if (this.mode === 'cook') this.look(dx / 2, dy / 2, Math.max(20, d1) / Math.max(20, d0)); else this.zoom(d0 / Math.max(20, d1)); a.m = b.m = 99; return; } p.x = e.clientX; p.y = e.clientY; if (this.mode === 'cook' && e.pointerId === this.pid) { const L = e.getCoalescedEvents?.() || []; for (const q of L.length > 1 && L.length < 12 ? L : [e]) S()?.pm({ x: q.clientX, y: q.clientY }); } else if (this.mode === 'home' && p.m > 9) { this.cam.yaw = clamp(this.cam.yaw - dx * 0.0052, -1.05, 1.05); this.cam.pitch = clamp(this.cam.pitch + dy * 0.004, 0.2, 1.15); } else if (this.mode === 'deco') this.deco.pm(e, dx, dy, p); });
    const up = (e) => { const p = P.get(e.pointerId); P.delete(e.pointerId); if (!p) return; if (e.pointerId === this.pid) { this.pid = null; this.pdown = 0; if (this.mode === 'cook') S()?.pu({ x: e.clientX, y: e.clientY }); this.guideCheck(); if (this.padLater) this.dirty = true; } else if (this.mode === 'deco') this.deco.pu(e, p); else if (this.mode === 'home' && e.type === 'pointerup' && p.m < 12 && performance.now() - p.t < 450 && !this.hud.busy) this.tapWorld(e.clientX, e.clientY); }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('lostpointercapture', (e) => { if (P.has(e.pointerId)) up(e); });
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(1 + Math.sign(e.deltaY) * 0.09); }, { passive: false }); c.addEventListener('contextmenu', (e) => e.preventDefault()); this.root.addEventListener('pointerdown', () => { this.pdown = 1; }, true); addEventListener('pointerup', () => setTimeout(() => { if (!this.pid) this.pdown = 0; }, 30), true); addEventListener('pointercancel', () => { if (!this.pid) this.pdown = 0; }, true); addEventListener('pointermove', (e) => { if (!e.buttons && !this.pid) this.pdown = 0; }, true);
    for (const t of ['gesturestart', 'dblclick']) document.addEventListener(t, (e) => e.preventDefault()); const M = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
    addEventListener('keydown', (e) => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (M[e.code]) { this.keys[M[e.code]] = 1; if (this.mode === 'home') e.preventDefault(); return; } if (e.repeat) return; if (e.code === 'Escape') { const o = this.hud.open; if (o?.length) { const p = o[o.length - 1]; if (p.canClose) p.close(); } else if (this.mode === 'cook') this.leaveStation(); else if (this.mode === 'deco') this.deco.stop(); else if (this.mode === 'home') this.screens.pause(); } else if ((e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') && this.mode === 'home' && !this.hud.busy && e.target.tagName !== 'BUTTON') { const id = this.nearSt(); if (id) this.goStation(id); } else if (/^Digit\d$/.test(e.code) && this.mode === 'cook' && !this.hud.busy) this.goStation(STATIONS[(+e.code.slice(5) + 9) % 10]); }); addEventListener('keyup', (e) => { if (M[e.code]) this.keys[M[e.code]] = 0; }); addEventListener('blur', () => { this.keys = {}; });
    document.addEventListener('visibilitychange', () => { this.audio.suspend(document.hidden); if (document.hidden) { this.audio.hushLoops(); if (this.save.dirty) this.save.write(); } this.last = performance.now(); }); addEventListener('pagehide', () => { if (this.save.dirty) this.save.write(); });
    this.stage.onResize = () => { if (this.station) { this.aim(this.station, true); this.refresh(); } else if (this.mode === 'home') this.hud.dockH(); };
  }
  zoom(k) { if (this.mode === 'home') this.cam.dist = clamp(this.cam.dist * k, 4, 13.5); else if (this.mode === 'deco') this.deco.zoom(k); else if (this.mode === 'cook') this.look(0, 0, 1 / k); }
  nearSt() { let b = null, d0 = 1.5; for (const id of STATIONS) { const a = ANCHORS[id], d = Math.hypot(this.chef.x - a.stand[0], this.chef.z - a.stand[1]); if (d < d0) { d0 = d; b = id; } } return b; }
  floor(x, y, out = V) { N2.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2); RC.setFromCamera(N2, this.stage.cam); return RC.ray.intersectPlane(FL, out); }
  tapWorld(x, y) { // 點客人 → 接待；點料理檯 → 走過去；點地板 → 走過去
    if (this.service.on && this.service.tapAt(x, y)) return; let b = null, d0 = 74; for (const id of STATIONS) { const a = ANCHORS[id], h = { fridge: 1.4, pantry: 1.3, oven: 0.9 }[id] || 1; const p = this.hud.project(V2.set(a.p[0], h, a.p[2])), d = Math.hypot(p.x - x, p.y - y); if (d < d0) { d0 = d; b = id; } } if (b) return this.walkTo(b);
    const f = this.floor(x, y); if (!f) return; const k = this.nav.nearest(clamp(f.x, -9.8, 10.3), clamp(f.z, -3.9, 3.9)); if (k < 0) return; const [px, pz] = this.nav.free(f.x, f.z) ? [f.x, f.z] : this.nav.pos(k); this.wt = null; this.chef.go(px, pz, { v: 3.7 }); this.audio.play('tap'); this.parts.burst('spark', V2.set(px, 0.08, pz), 7, () => ({ v: [rnd(-0.5, 0.5), rnd(0.2, 0.7), rnd(-0.5, 0.5)], life: 0.5, size: 0.09, color: '#cdb6ea' }));
  }
  onPanel() { if (this.hud.busy) this.audio.hushLoops(); document.body.classList.toggle('paneled', this.hud.busy); }
  get seasonZh() { return SEASON[this.season].zh; } open() { return openRecipes(this.save.d); } isOpen(r) { return this.open().includes(r); }
}
export const jpg = (cv, bg = ['#fff8ee', '#efe2fa']) => { const c = document.createElement('canvas'); c.width = 288; c.height = 240; const x = c.getContext('2d'), g = x.createRadialGradient(144, 120, 20, 144, 120, 190); g.addColorStop(0, bg[0]); g.addColorStop(1, bg[1]); x.fillStyle = g; x.fillRect(0, 0, 288, 240); x.drawImage(cv, 9, -15, 270, 270); return c.toDataURL('image/jpeg', 0.8); };
