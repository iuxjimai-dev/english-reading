import * as THREE from '../vendor/three.module.min.js';
import { buildWorld } from './world.js';
import { Input } from './input.js';
import { Game, WIN_ROUNDS } from './game.js';
import { WEAPONS, WEAPON_LIST } from './weapons.js';
import { makeIcons } from './models.js';
import { MiniMap } from './minimap.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const SAVE = 'deskbattle.settings';
const settings = { sens: 1, diff: 'easy', size: 1, loadout: ['bubble', 'banana'] };
try { Object.assign(settings, JSON.parse(localStorage.getItem(SAVE))); } catch { /* 沒有存檔或瀏覽器禁止存取 */ }
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(settings)); } catch { /* 無痕模式等情況 */ } };

const input = new Input(canvas);
const lowPower = input.touch;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !lowPower, powerPreference: 'high-performance' }); }
catch (e) { document.querySelector('#menu .panel').textContent = '這台裝置的瀏覽器無法顯示 3D 畫面，請更新瀏覽器或換一台裝置試試。'; throw e; }
renderer.shadowMap.enabled = !lowPower;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfe6f2);
scene.fog = new THREE.Fog(0xbfe6f2, 45, 95);
scene.add(new THREE.HemisphereLight(0xffffff, 0xcfe0c8, 1.7));
const sun = new THREE.DirectionalLight(0xfff2d8, 2);
sun.position.set(12, 26, 9);
sun.castShadow = !lowPower;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 22, bottom: -22, near: 1, far: 65 });
sun.shadow.normalBias = 0.09;
scene.add(sun);
const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 140);

let game;
let ratio = Math.min(devicePixelRatio || 1, lowPower ? 1.6 : 2);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = w > h ? 62 : 78; if (game) game.baseFov = camera.fov; camera.updateProjectionMatrix();
}
const icons = makeIcons(renderer, WEAPON_LIST);
addEventListener('resize', resize); resize();

const world = buildWorld(scene, !lowPower);

// ---- 畫面資訊 ----
let msgTimer, hitTimer;
const msg = (big, small = '', ms = 0) => {
  clearTimeout(msgTimer); $('msg').hidden = false;
  $('msg').children[0].textContent = big; $('msg').children[1].textContent = small;
  if (ms) msgTimer = setTimeout(() => { $('msg').hidden = true; }, ms);
};
const text = (el, v) => { if (el.textContent !== String(v)) el.textContent = v; };
const pips = (el, n) => { el.replaceChildren(...Array.from({ length: WIN_ROUNDS }, (_, i) => { const d = document.createElement('i'); d.className = i < n ? 'on' : ''; return d; })); };
const ui = {
  round(g) { text($('roundNo'), `第 ${g.round} 回合`); pips($('pipsA'), g.score[0]); pips($('pipsB'), g.score[1]); this.last = 0; },
  count(n) { if (n > 0 && n !== this.last) { this.last = n; msg(n, '準備'); } },
  go() { msg('開始！', '', 700); },
  hit() { $('cross').classList.add('hit'); clearTimeout(hitTimer); hitTimer = setTimeout(() => $('cross').classList.remove('hit'), 110); },
  hurt(a) { $('hurt').animate([{ opacity: .9, transform: `rotate(${-a}rad)` }, { opacity: 0, transform: `rotate(${-a}rad)` }], 700); },
  out(f, by) {
    if (f.isPlayer) msg('你被淘汰出場', game.alive(0) ? '看隊友表現' : '', 2300);
    else if (by.isPlayer) $('feed').textContent = '你淘汰了一位對手！', $('feed').animate([{ opacity: 1 }, { opacity: 1, offset: .7 }, { opacity: 0 }], 1500);
  },
  roundEnd(win, g, time) {
    pips($('pipsA'), g.score[0]); pips($('pipsB'), g.score[1]);
    msg(win < 0 ? '這回合平手' : win ? '對手贏了這回合' : '這回合你們贏了！', `${time ? '時間到　' : ''}${g.score[0]} 比 ${g.score[1]}`);
  },
  over(g) {
    const won = g.score[0] > g.score[1];
    $('msg').hidden = true; $('hud').hidden = true; input.setActive(false); running = false;
    $('endTitle').textContent = won ? '獲勝！' : '對手獲勝'; $('endScore').textContent = `${g.score[0]} 比 ${g.score[1]}`; $('end').hidden = false;
  },
  hud(g) {
    const p = g.player, hp = $('hp');
    hp.style.width = p.hp + '%'; hp.classList.toggle('low', p.hp <= 40); text($('hpNum'), `能量 ${p.hp}`);
    const other = p.slots[1 - p.slot], key = p.weapon.id + (other?.id || '');
    if (this.gun !== key) {
      this.gun = key; $('gunIcon').src = icons[p.weapon.id];
      $('gun2').hidden = $('tSwap').hidden = !other; $('tScope').hidden = !p.weapon.zoom;
      if (other) { $('gun2Icon').src = $('tSwap').firstElementChild.src = icons[other.id]; $('gun2Name').textContent = other.name; }
    }
    text($('aliveA'), g.alive(0)); text($('aliveB'), g.alive(1));
    const sec = Math.max(0, Math.ceil(g.clock)); text($('clock'), `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`); $('clock').classList.toggle('low', sec <= 10);
    $('scope').hidden = !g.zoom; $('tScope').classList.toggle('using', g.zoom);
    map.draw(g); text($('gunName'), p.weapon.name); text($('ammo'), p.weapon.melee ? '' : p.reloading > 0 ? '補充中' : `${p.ammo}/${p.weapon.mag}`);
    $('cross').classList.toggle('lock', !!g.target); $('cross').style.visibility = p.alive ? '' : 'hidden';
    text($('tip'), !input.touch && !document.pointerLockElement && g.state === 'play' ? '點一下畫面，用滑鼠控制視角' : p.alive && p.slip > 0 ? '踩到香蕉滑倒了！' : !p.alive && g.watch && g.state === 'play' ? '正在看隊友' : '');
  },
};

game = new Game(scene, camera, world, !lowPower, ui);
game.baseFov = camera.fov;
const map = new MiniMap($('map'), world);
if (new URLSearchParams(location.search).has('debug')) window.__game = game;
let running = false;

function play() { $('menu').hidden = $('end').hidden = $('pause').hidden = true; $('hud').hidden = false; running = true; input.setActive(true); }
function pause() {
  if (!running) return;
  running = false; input.setActive(false); $('pause').hidden = false;
  $('btnGuns2').textContent = '換武器';
  $('btnFull').hidden = !document.documentElement.requestFullscreen;
}
function home() { running = false; input.setActive(false); game.state = 'idle'; $('hud').hidden = $('end').hidden = $('pause').hidden = $('msg').hidden = true; $('menu').hidden = false; }
input.onPause = pause;
const begin = () => { game.start({ size: settings.size, diff: settings.diff, loadout: settings.loadout }); play(); };
$('btnStart').onclick = $('btnAgain').onclick = begin;
$('btnPause').onclick = pause; $('btnResume').onclick = play; $('btnQuit').onclick = $('btnHome').onclick = home;
// 選武器：從主選單或暫停畫面打開
let gunsFrom;
const openGuns = (from) => { gunsFrom = from; $(from).hidden = true; $('guns').hidden = false; $('guns').scrollTop = 0; showGuns(); };
$('btnGuns').onclick = () => openGuns('menu'); $('btnGuns2').onclick = () => openGuns('pause');
$('btnGunsOk').onclick = () => {
  $('guns').hidden = true; $(gunsFrom).hidden = false;
  if (gunsFrom === 'pause') { game.opt.loadout = settings.loadout; $('btnGuns2').textContent = '換武器（下一回合生效）'; }
};
$('btnFull').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); };

settings.loadout = (Array.isArray(settings.loadout) ? settings.loadout : []).filter((id, i, a) => Object.hasOwn(WEAPONS, id) && a.indexOf(id) === i).slice(0, 2);
if (!settings.loadout.length) settings.loadout = ['bubble'];
if (![1, 2, 3, 4, 5].includes(settings.size)) settings.size = 1;
const gunCard = (w) => { const b = document.createElement('button'); b.innerHTML = `<img alt="" src="${icons[w.id]}"><b>${w.name}</b><small>${w.trait}</small>`; b.onclick = () => pickGun(w.id); return b; };
const cards = WEAPON_LIST.map(gunCard); $('gunGrid').append(...cards);
function pickGun(id) {
  const l = settings.loadout, i = l.indexOf(id);
  if (i >= 0) { if (l.length > 1) l.splice(i, 1); } else if (l.length < 2) l.push(id); else l[1] = id;
  settings.loadout = [...l]; save(); showGuns();
}
function showGuns() {
  cards.forEach((b, k) => { const i = settings.loadout.indexOf(WEAPON_LIST[k].id); b.setAttribute('aria-pressed', i >= 0); b.querySelector('i')?.remove(); if (i >= 0) { const n = document.createElement('i'); n.textContent = i + 1; b.append(n); } });
  $('btnGuns').innerHTML = [0, 1].map((i) => { const w = WEAPONS[settings.loadout[i]]; return w ? `<span><img alt="" src="${icons[w.id]}">${w.name}</span>` : '<span class="none">再選一把</span>'; }).join('');
}
showGuns();
const sizes = [...$('size').children];
const showSize = () => sizes.forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.v) === settings.size));
sizes.forEach((b) => { b.onclick = () => { settings.size = Number(b.dataset.v); save(); showSize(); }; }); showSize();
const chips = [...$('diff').children];
if (!chips.some((b) => b.dataset.v === settings.diff)) settings.diff = 'easy';
const showDiff = () => chips.forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === settings.diff));
chips.forEach((b) => { b.onclick = () => { settings.diff = b.dataset.v; save(); showDiff(); }; }); showDiff();
const showSens = () => { $('sens').value = settings.sens; $('sensOut').textContent = Number(settings.sens).toFixed(1); input.sens = Number(settings.sens) || 1; };
$('sens').oninput = () => { settings.sens = Number($('sens').value); save(); showSens(); }; showSens();

// ---- 主迴圈 ----
let last = performance.now(), slow = 0, frames = 0, idleA = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000; last = now;
  const dt = Math.min(raw, 0.1);
  if (running && dt > 0) {
    const i = input.read(); i.touch = input.touch;
    game.frame(dt, i);
    // 太慢就自動降低解析度
    slow += raw; if (++frames === 90) { if (slow / 90 > 1 / 38 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.82); resize(); } slow = frames = 0; }
  } else if (game.state === 'idle') {
    idleA += dt * 0.08;
    if (camera.fov !== game.baseFov) { camera.fov = game.baseFov; camera.updateProjectionMatrix(); }
    camera.position.set(Math.sin(idleA) * 25, 13, Math.cos(idleA) * 21); camera.lookAt(0, 0, 0);
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);
