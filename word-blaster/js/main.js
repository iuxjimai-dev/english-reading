import * as THREE from '../vendor/three.module.min.js';
import { buildWorld, MAPS } from './world.js?v=16';
import { Input } from './input.js?v=16';
import { Game, WIN_ROUNDS as FULL } from './game.js?v=16';
import { WEAPONS, WEAPON_LIST, passMark } from './weapons.js?v=16';
import { WordBank, LEARNED } from './words.js?v=16';
import { Save } from './save.js?v=16';
import { Quiz } from './quiz.js?v=16';
import { speak, unlock as unlockVoice, hush, canSpeak } from './speech.js?v=16';
import { wake, play as sfx, setSound, musicOn } from './sound.js?v=16';
import { makeIcons } from './models.js?v=16';
import { RULES } from './bubbles.js?v=16';
import { Closet } from './closet.js?v=16';
import * as lock from './lock.js?v=16';
import * as pt from './play-time.js?v=15';
import { MiniMap } from './minimap.js?v=16';

const $ = (id) => document.getElementById(id);
const canvas = $('view');
const SAVE = 'deskbattle.settings';
const settings = { sens: 1, diff: 'easy', size: 1, loadout: ['bubble'], fx: true, music: true };
try { Object.assign(settings, JSON.parse(localStorage.getItem(SAVE))); } catch { /* 沒有存檔或瀏覽器禁止存取 */ }
const save = () => { try { localStorage.setItem(SAVE, JSON.stringify(settings)); } catch { /* 無痕模式等情況 */ } };

const saved = new Save(), bank = new WordBank(), quiz = new Quiz(saved);
const input = new Input(canvas);
const lowPower = input.touch;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !lowPower, powerPreference: 'high-performance' }); }
catch (e) { document.querySelector('#menu .panel').textContent = '這台裝置的瀏覽器無法顯示 3D 畫面，請更新瀏覽器或換一台裝置試試。'; throw e; }
renderer.shadowMap.enabled = !lowPower;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene(), skyCv = document.createElement('canvas'); skyCv.width = 2; skyCv.height = 256;
scene.background = new THREE.CanvasTexture(skyCv); scene.background.colorSpace = THREE.SRGBColorSpace;
scene.fog = new THREE.Fog(0xbfe6f2, 45, 95);
const hemi = new THREE.HemisphereLight(0xffffff, 0xcfe0c8, 1.7); scene.add(hemi);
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
  camera.aspect = w / h; camera.fov = w > h ? 62 : window.frameElement?.id === 'wbFrame' ? 84 : 78;   // 直立框左右看得少，視角拉廣
  if (game) game.baseFov = camera.fov; camera.updateProjectionMatrix();
}
const icons = makeIcons(renderer, WEAPON_LIST);
addEventListener('resize', resize); resize();
// 大螢幕可選橫式或直立，換的時候整頁重開（直立畫面由 boot.js 負責）
const inFrame = window.frameElement?.id === 'wbFrame';
document.querySelectorAll('[data-screen]').forEach((b) => {
  b.hidden = Math.min(screen.width, screen.height) < 480 || (window.top !== window.self && !inFrame);
  b.textContent = `畫面：${settings.screen === 'tall' ? '直立' : '橫式'}（按一下切換）`;
  b.onclick = () => { settings.screen = settings.screen === 'tall' ? 'full' : 'tall'; save(); window.top.location.reload(); };
});

const pickMap = () => { const k = Object.keys(MAPS); return MAPS[settings.map] ? settings.map : settings.map === 'random' ? k[Math.floor(Math.random() * k.length)] : 'desk'; };
let world = buildWorld(scene, !lowPower, pickMap()); mood();
// 換地圖：天空、霧、燈光跟著換
function mood() {
  const M = world.map, g = skyCv.getContext('2d'), k = g.createLinearGradient(0, 0, 0, 256); k.addColorStop(0, M.sky[0]); k.addColorStop(0.45, M.sky[1]); k.addColorStop(1, M.sky[2]); g.fillStyle = k; g.fillRect(0, 0, 2, 256); scene.background.needsUpdate = true;
  scene.fog.color.set(M.fog); hemi.color.set(M.hemi[0]); hemi.groundColor.set(M.hemi[1]); hemi.intensity = M.hemi[2]; sun.color.set(M.sun[0]); sun.intensity = M.sun[1];
}
function setMap(id) { if (world.id === id) return; for (const f of game.fighters) f.char.dispose(); game.fighters = []; world.dispose(); world = game.world = buildWorld(scene, !lowPower, id); map.setWorld(world); mood(); }

// ---- 畫面資訊 ----
let msgTimer, hitTimer, askWord = null;
let sayT = 0;
const say = (t, kind = '', ms = 1700) => { sayT = performance.now() + ms; $('feed').textContent = t; $('feed').className = kind; $('feed').animate([{ opacity: 1 }, { opacity: 1, offset: .75 }, { opacity: 0 }], ms); };
const msg = (big, small = '', ms = 0) => {
  clearTimeout(msgTimer); $('msg').hidden = false;
  $('msg').children[0].textContent = big; $('msg').children[1].textContent = small;
  if (ms) msgTimer = setTimeout(() => { $('msg').hidden = true; }, ms);
};
const text = (el, v) => { if (el.textContent !== String(v)) el.textContent = v; };
// 手機輕輕震一下（iPhone 不支援就沒有）
const buzz = (p) => { if (input.touch && settings.fx !== false) try { navigator.vibrate?.(p); } catch { /* 不支援 */ } };
const pips = (el, n) => { el.replaceChildren(...Array.from({ length: FULL }, (_, i) => { const d = document.createElement('i'); d.className = i < n ? 'on' : ''; return d; })); };
const ui = {
  round(g) { $('hud').classList.remove('practice'); $('hud').classList.toggle('boss', !!g.boss); text($('roundNo'), `第 ${g.round} 回合`); pips($('pipsA'), g.score[0]); pips($('pipsB'), g.score[1]); this.last = 0; },
  count(n) { if (n > 0 && n !== this.last) { this.last = n; msg(n, '準備'); sfx('count'); } },
  go() { if (game.boss) msg('考卷大魔王！', '把它打到 100 分', 1600); else msg('開始！', '', 700); sfx('go'); },
  bossPhase(n) { say(n > 1 ? '快及格了，大魔王抓狂了！' : '大魔王生氣了！', 'ult', 2200); },
  sfx,
  blocked() { if (saved.right < 5 && performance.now() > sayT + 3000) say('有護盾，打不動！先答對單字', 'note', 2200); $('shieldChip').animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], 200); },
  hit() { $('cross').classList.add('hit'); clearTimeout(hitTimer); hitTimer = setTimeout(() => $('cross').classList.remove('hit'), 110); },
  hurt(a) { buzz(25); $('hurt').animate([{ opacity: .9, transform: `rotate(${-a}rad)` }, { opacity: 0, transform: `rotate(${-a}rad)` }], 700); },
  // ---- 單字泡泡 ----
  nextWord(recent, n, again) { const w = again || bank.next(lessonIds(), saved, recent); return w && bank.battle(w, n, saved.lv[w.id] || 0, canSpeak); },
  ask(w, q = { kind: 'read' }) {
    $('msg').hidden = true;
    if (!saved.met.includes(w.id)) { saved.met.push(w.id); saved.write(); }
    askWord = w; this.again = false; this.kind = q.kind; const zh = $('askZh');
    // 越熟的字越難：先只聽發音，或是缺一個字母
    if (q.kind === 'letter') { const u = document.createElement('u'), m = document.createElement('span'); u.textContent = ' '; m.className = 'mask'; m.append(q.mask[0], u, q.mask[1]); zh.replaceChildren(m, w.zh); } else zh.textContent = q.kind === 'listen' ? '聽發音，選單字' : w.zh;
    if (q.kind === 'letter') { settings.sawLetter = (settings.sawLetter || 0) + 1; save(); } $('ask').classList.toggle('teach', saved.right < 5 || (q.kind === 'letter' && settings.sawLetter < 5)); $('askHow').textContent = q.kind === 'letter' ? '這個字你很熟了！打中缺少的字母' : input.touch ? '點一下正確的英文泡泡' : '準心移到正確的泡泡，按左鍵'; $('ask').hidden = false; $('hud').classList.add('asking'); sfx('ask'); speak(w.say, () => this.showZh());
  },
  showZh() { if (askWord && this.kind === 'listen') { this.kind = 'read'; $('askZh').textContent = askWord.zh; } },
  askEnd(how, w) {
    askWord = null; $('ask').hidden = true; $('hud').classList.remove('asking'); if (!how) return;
    if (how === 'right') { const n = game.combo; say(saved.right < 6 ? '答對！護盾破了，快打紅隊！' : `${w.say}　${saved.lv[w.id] === LEARNED && this.up ? '學會了！' : n > 1 ? `連續答對 ${n} 題！` : '答對！'}護盾破了`, 'good', 2400); sfx('right', 1, n); }
    else { buzz([60, 40, 60]); say(`${how === 'late' ? '太慢了，全隊扣能量' : '答錯，全隊滑倒'}！答案是 ${w.say}`, 'note', 2800); sfx('wrong'); if (how === 'wrong') speak(w.say); }
  },
  answered(w, ok) { const a = saved.lv[w.id] || 0; saved.answer(w.id, ok); this.up = (saved.lv[w.id] || 0) > a; },
  ult() { say('單字大招！對手全部滑倒', 'ult', 2400); },
  canRevive() { return bank.pool(lessonIds()).some((w) => w.ask); },
  revive(g) {
    const w = bank.next(lessonIds(), saved, g.log.slice(-6).map((l) => l.w.id));
    if (!saved.met.includes(w.id)) saved.met.push(w.id);
    running = false; musicOn(false); input.setActive(false); $('msg').hidden = true;
    // 對錯由 game 統一記錄，測驗畫面不重複記
    const keep = quiz.save; quiz.save = { answer() {} };
    quiz.run([{ type: 'choose', w, options: bank.options(w) }], { title: '答對就復活！', leave: false, hint: true }).then((res) => {
      quiz.save = keep; if (g.state !== 'revive') return;
      play(); g.reviveResult(w, res.right === 1); if (res.right) say('復活！', 'good');
    });
  },
  showCard() { showCard(); },
  practice(g) { $('hud').classList.add('practice'); $('hud').classList.remove('boss'); text($('roundNo'), `射擊練習　打中 ${g.hits} / 5`); if (g.hits === 5) msg('練習完成！'); },
  practiceDone(g) {
    const id = g.player.weapon.id; running = false; musicOn(false); input.setActive(false); $('hud').hidden = $('msg').hidden = true;
    if (!saved.practice.includes(id)) saved.practice.push(id); saved.write(); openUnlock(id);
  },
  // 第一場魔王關：教玩家看紅圈
  bossWarn(m) { this.warned ??= {}; if (this.warned[m] || saved.boss.length) return; this.warned[m] = true; say(m === 'slam' ? '看到紅圈快跑開，或是跳起來！' : '橡皮擦要掉下來了，離開紅圈！', 'warn', 2400); },
  out(f, by) {
    if (f.boss) return;
    if (f.isPlayer) { msg('你被淘汰出場', '', 4300); }
    else if (by.isPlayer) say('你淘汰了一位對手！');
  },
  roundEnd(win, g, time) {
    if (Math.max(...g.score) < g.need) sfx(win ? 'roundLose' : 'roundWin');
    pips($('pipsA'), g.score[0]); pips($('pipsB'), g.score[1]);
    if (g.boss) { msg(win ? time ? '時間到！' : '全隊被淘汰了' : '100 分！', win ? `考卷只拿到 ${100 - g.boss.hp} 分` : '打敗考卷大魔王'); return; }
    msg(win < 0 ? '這回合平手' : win ? '對手贏了這回合' : '這回合你們贏了！', `${time ? (g.roundRight ? '時間到　' : '時間到，沒答對單字　') : ''}${g.score[0]} 比 ${g.score[1]}`);
  },
  over(g) {
    const won = g.score[0] > g.score[1]; sfx(won ? 'win' : 'lose'); musicOn(false);
    $('hud').hidden = true; input.setActive(false); running = false; keepAwake(false);
    const bs = g.boss && 100 - g.boss.hp, T = g.boss ? (won ? ['考卷 100 分！', '你們打敗了考卷大魔王'] : [`考卷 ${bs} 分`, bs >= 60 ? '及格了！再加油就能 100 分' : '打到 100 分就獲勝，再挑戰一次！']) : [won ? '獲勝！' : '對手獲勝', `${g.score[0]} 比 ${g.score[1]}`];
    // 先看贏的隊伍慶祝，再顯示結果
    msg(T[0], g.boss ? '' : T[1]);
    setTimeout(() => { if (game.state === 'over' && game.score === g.score) { $('msg').hidden = true; $('end').hidden = false; } }, 2400);
    if (g.boss && won && !saved.boss.includes(g.opt.diff)) { saved.boss.push(g.opt.diff); saved.write(); showBoss(); }
    $('endTitle').textContent = T[0]; $('endScore').textContent = T[1]; showEnd(g);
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
    if (g.boss) { const v = 100 - g.boss.hp, b = $('bossBar').children; b[1].firstElementChild.style.width = v + '%'; text(b[2], `${v} 分`); }
    text($('aliveA'), g.alive(0)); text($('aliveB'), g.alive(1));
    const sec = Math.max(0, Math.ceil(g.clock)); text($('clock'), `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`); $('clock').classList.toggle('low', sec <= 10);
    $('scope').hidden = !g.zoom; $('tScope').classList.toggle('using', g.zoom);
    map.draw(g);
    // 還沒作答時再唸一次
    if (askWord && !this.again && g.bubbles.t > g.bubbles.life * 0.45) { this.again = true; this.showZh(); speak(askWord.say); }
    if (askWord) $('askBar').style.width = `${Math.max(0, 1 - g.bubbles.t / g.bubbles.life) * 100}%`;
    const n = (g.right || 0) % RULES.ultAt; if (this.stars !== n) { this.stars = n; $('stars').firstElementChild.replaceChildren(...Array.from({ length: RULES.ultAt }, (_, i) => { const d = document.createElement('i'); d.className = i < n ? 'on' : ''; return d; })); }
    const open = g.openT > 0; $('shieldChip').className = open ? 'open' : ''; const [c1, c2] = $('shieldChip').children; text(c1, open ? `護盾破了 ${Math.ceil(g.openT)}` : '對手有護盾'); text(c2, open ? '　快攻擊' : '，答對單字才能打破');
    const card = g.cardT > 0 && !!cardWord; if ($('card').hidden === card) { $('card').hidden = !card; document.body.classList.toggle('carding', card); }
    if (card) $('cardBar').firstElementChild.style.width = `${g.cardT / 3 * 100}%`; text($('gunName'), p.weapon.name); text($('ammo'), p.weapon.melee ? '' : p.reloading > 0 ? '補充中' : `${p.ammo}/${p.weapon.mag}`);
    $('cross').classList.toggle('lock', !!g.target); $('cross').style.visibility = p.alive ? '' : 'hidden';
    text($('tip'), !input.touch && !document.pointerLockElement && g.state === 'play' ? '點一下畫面，用滑鼠控制視角' : p.alive && p.slip > 0 && performance.now() > sayT ? '滑倒了！' : !p.alive && g.state === 'play' && g.cardT <= 0 && g.alive(0) ? `${Math.max(1, Math.ceil(g.reviveT))} 秒後再挑戰復活` : '');
  },
};

game = new Game(scene, camera, world, !lowPower, ui);
game.baseFov = camera.fov;
const map = new MiniMap($('map'), world);
if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { __renderer: renderer, __game: game, __save: saved, __bank: bank, __quiz: quiz });
let running = false;
const closet = new Closet(renderer, saved, sfx); game.wear = saved.wear;

const syncSound = () => { setSound({ fx: settings.fx !== false, music: settings.music !== false }); document.querySelectorAll('[data-snd]').forEach((b) => { const k = b.dataset.snd, on = settings[k] !== false; b.setAttribute('aria-pressed', on); b.textContent = `${k === 'fx' ? '音效' : '音樂'}：${on ? '開' : '關'}`; }); };
document.querySelectorAll('[data-snd]').forEach((b) => { b.onclick = () => { settings[b.dataset.snd] = settings[b.dataset.snd] === false; save(); syncSound(); }; }); syncSound();
addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
addEventListener('click', (e) => { if (!running && e.target.closest('button')) sfx('click'); }, true);
function play() { musicOn(true); keepAwake(true); $('menu').hidden = $('end').hidden = $('pause').hidden = true; $('hud').hidden = false; running = true; input.setActive(true); }
function pause() {
  if (!running) return;
  hush(); musicOn(false); $('btnGuns2').hidden = !game.opt;
  running = false; input.setActive(false); $('pause').hidden = false;
  $('btnGuns2').textContent = '換武器';
  $('btnFull').hidden = !document.documentElement.requestFullscreen;
}
function home() { flushTime(); running = false; musicOn(false); keepAwake(false); hush(); saved.write(); document.body.classList.remove('carding'); $('card').hidden = true; input.setActive(false); game.state = 'idle'; $('hud').hidden = $('end').hidden = $('pause').hidden = $('msg').hidden = true; $('menu').hidden = false; badge(); showLock(); }
input.onPause = pause;
input.onTap = (x, y) => game.tapAt(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2);
// 第一次玩先看玩法，之後從主選單打開
const showHow = (then) => { $('menu').hidden = true; $('howto').hidden = false; $('howto').scrollTop = 0; $('howGo').textContent = then ? '知道了，開始' : '知道了'; $('howGo').onclick = () => { $('howto').hidden = true; $('menu').hidden = false; settings.how = 1; save(); then?.(); }; };
$('btnHow').onclick = () => showHow();
// 對戰時螢幕不要自動變暗
let awake = null;
const keepAwake = async (on) => { try { if (on && !awake) { awake = await navigator.wakeLock?.request('screen') || null; awake?.addEventListener('release', () => { awake = null; }); } else if (!on && awake) { const a = awake; awake = null; await a.release(); } } catch { awake = null; } };
const begin = () => { if (!canPlay()) { home(); return; } news = ''; onTime = !lock.isOpen(); unlockVoice(); game.wear = saved.wear; if (!settings.how) { showHow(begin); return; } setMap(pickMap()); game.start({ size: settings.boss ? 5 : settings.size, boss: !!settings.boss, diff: settings.diff, loadout: settings.loadout }); play(); };
$('btnStart').onclick = $('btnAgain').onclick = begin;
$('btnPause').onclick = pause; $('btnResume').onclick = () => { if (cannotResume()) home(); else play(); }; $('btnQuit').onclick = $('btnHome').onclick = home;
// 選武器：從主選單或暫停畫面打開
let gunsFrom;
const openGuns = (from) => { gunsFrom = from; $(from).hidden = true; $('guns').hidden = false; $('guns').scrollTop = 0; showGuns(); };
$('btnGuns').onclick = () => openGuns('menu'); $('btnGuns2').onclick = () => openGuns('pause');
$('btnGunsOk').onclick = () => {
  $('guns').hidden = true; $(gunsFrom).hidden = false;
  if (gunsFrom === 'pause') { game.opt.loadout = settings.loadout; $('btnGuns2').textContent = '換武器（下一回合生效）'; }
};
$('btnFull').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); };

// ---- 單字卡 ----
let cardWord = null;
function showCard() {
  cardWord = bank.card(lessonIds(), saved); if (!cardWord) return;
  $('cardEn').textContent = cardWord.en; $('cardZh').textContent = cardWord.zh; $('cardNote').textContent = cardWord.note || '';
  $('cardSay').hidden = !cardWord.ask;
  $('cardSay').lastElementChild.textContent = input.touch ? '再聽一次' : '再聽一次（按 V）';
  sayCard();
}
const sayCard = () => cardWord?.ask && speak(cardWord.say);
$('cardSay').onclick = sayCard;
addEventListener('keydown', (e) => { if (e.code === 'KeyV' && !e.repeat && running) { if (askWord) speak(askWord.say); else if (!$('card').hidden) sayCard(); } });
$('ask').onclick = () => { if (askWord) speak(askWord.say); };

// ---- 課次 ----
// 還沒選過就用八上
const lessonIds = () => { const all = bank.lessons.map((l) => l.id), on = saved.lessons?.filter((i) => all.includes(i)); if (on?.length) return on; const g8 = all.filter((i) => i.startsWith('g8a-')); return g8.length ? g8 : all; };
const booksOf = (list) => [...new Set(list.map((l) => l.book))];
const bookTitle = (b) => { const l = bank.lessons.find((x) => x.book === b); return l?.edition ? `${b}（${l.edition}）` : b; };
function showLessons() {
  const on = lessonIds();
  $('lMust').checked = !!settings.mustOnly;
  $('lList').replaceChildren(...booksOf(bank.lessons).flatMap((b) => {
    const h = document.createElement('h2'), t = document.createElement('button'); h.textContent = bookTitle(b); t.type = 'button'; t.className = 'plain'; t.textContent = '整冊';
    t.onclick = () => { const mine = boxes().filter((c) => c.dataset.book === b), all = mine.every((c) => c.checked); mine.forEach((c) => { c.checked = !all; }); countLessons(); };
    h.append(t);
    return [h, ...bank.lessons.filter((l) => l.book === b).map((l) => {
      const e = document.createElement('label'), c = document.createElement('input'), n = document.createElement('small');
      c.type = 'checkbox'; c.value = l.id; c.dataset.book = b; c.checked = on.includes(l.id); c.onchange = countLessons; n.textContent = `學會 ${saved.learned(l.words.map((w) => w.id))} / ${l.words.length}`; e.append(c, l.lesson, n); return e;
    })];
  }));
  countLessons();
}
const boxes = () => [...$('lList').querySelectorAll('input')];
function countLessons() {
  $('lLink').textContent = '複製這些課次的連結'; $('lUrl').hidden = true;
  const ids = boxes().filter((c) => c.checked).map((c) => c.value), n = bank.pool(ids).length;
  $('lSum').textContent = ids.length ? `已選 ${ids.length} 課，共 ${n} 個單字` : '請至少勾選 1 課'; $('lOk').disabled = !ids.length; $('lOk').style.opacity = ids.length ? 1 : .4;
}
const labelLessons = () => {
  const on = bank.lessons.filter((l) => lessonIds().includes(l.id)), books = booksOf(on), whole = books.length === 1 && on.length === bank.lessons.filter((l) => l.book === books[0]).length;
  $('btnLessons').textContent = !on.length ? '練習課次' : books.length > 1 ? `課次：${on.length} 課` : whole ? `課次：${books[0]}` : `課次：${books[0]} ${on.length} 課`;
};
let lessonsFrom = 'menu';
const openLessons = (from) => { lessonsFrom = from; $(from).hidden = true; $('lessons').hidden = false; showLessons(); };
$('btnLessons').onclick = () => openLessons('menu');
$('lAll').onclick = () => { boxes().forEach((c) => { c.checked = true; }); countLessons(); };
$('lMust').onchange = () => { settings.mustOnly = bank.mustOnly = $('lMust').checked; save(); countLessons(); };
$('lNone').onclick = () => { boxes().forEach((c) => { c.checked = false; }); countLessons(); };
// 複製連結：別人打開就直接是這幾課，連結裡只有課次
$('lLink').onclick = async () => {
  const ids = boxes().filter((c) => c.checked).map((c) => c.value); if (!ids.length) return;
  const u = `${location.origin}${location.pathname}?l=${ids.join('.')}`; $('lUrl').hidden = false; $('lUrl').value = u;
  try { await navigator.clipboard.writeText(u); $('lLink').textContent = '已複製，可以貼給學生'; } catch { $('lUrl').select(); $('lLink').textContent = '請長按下面的網址複製'; }
  $('lUrl').scrollIntoView({ block: 'center' });
};
function fromLink() {
  const u = new URL(location.href), l = (u.searchParams.get('l') || '').split('.').map((i) => i.replace(/^b3-l(\d+)$/, 'g8a-L$1')).filter((i) => bank.lessons.some((x) => x.id === i)); if (!u.searchParams.has('l')) return;
  if (l.length) { saved.lessons = l; saved.write(); const n = bank.lessons.filter((x) => l.includes(x.id)); $('fromLink').textContent = `這次練習：${booksOf(n).map((b) => `${b}　${n.filter((x) => x.book === b).map((x) => x.lesson).join('、')}`).join('；')}`; $('fromLink').hidden = false; }
  u.searchParams.delete('l'); history.replaceState(null, '', u);
}
$('lOk').onclick = () => { saved.lessons = boxes().filter((c) => c.checked).map((c) => c.value); saved.write(); $('fromLink').hidden = true; labelLessons(); $('lessons').hidden = true; if (lessonsFrom === 'unlock') openUnlock(unlockId); else $('menu').hidden = false; };

// ---- 結束畫面：這場遇到的單字、下一把武器 ----
function showEnd(g) {
  const got = new Map(); for (const l of g.log) got.set(l.w.id, { w: l.w, ok: l.ok === false || got.get(l.w.id)?.ok === false ? false : l.ok ?? got.get(l.w.id)?.ok ?? null });
  $('endWordT').textContent = got.size ? `這場答對 ${g.right} 個單字` : '';
  $('endWords').replaceChildren(...[...got.values()].map(({ w, ok }) => { const b = wordRow(w), e = document.createElement('em'); const lv = saved.lv[w.id] || 0, d = document.createElement('i'); d.className = 'lv'; d.style.setProperty('--n', Math.min(LEARNED, lv)); d.title = `熟練度 ${Math.min(LEARNED, lv)} / ${LEARNED}`; b.append(d); e.textContent = ok ? lv >= LEARNED ? '學會' : '答對' : ok === false ? '再練' : '沒打到'; e.className = ok ? 'yes' : ''; b.append(e); return b; }));
  // 新造型
  const news = closet.fresh(), goal = closet.next(); $('endNew').hidden = !news.length && !(goal && saved.top);
  if (news.length) { const i = news[0], pic = closet.photo(i); $('endNew').className = 'got'; $('endNew').innerHTML = `<img alt="" src="${pic}"><b>拿到新造型：${news.map((x) => x.name).join('、')}</b><span>去穿上</span>`; } else if (goal) { $('endNew').className = ''; $('endNew').textContent = `學會 ${saved.top} 個單字，再 ${goal.need - saved.top} 個拿到${goal.name}`; }
  const next = WEAPON_LIST.find((w) => !has(w.id)); $('btnNext').hidden = !next;
  if (next) { $('btnNext').textContent = `考 ${next.words} 個單字，拿${next.name}`; $('btnNext').onclick = () => { home(); openUnlock(next.id); }; }
}

// ---- 解鎖武器 ----
let unlockId;
const has = (id) => saved.unlocked.includes(id);
const enough = (w) => bank.pool(lessonIds()).filter((x) => x.ask).length >= w.words;
function openUnlock(id) {
  unlockId = id; const w = WEAPONS[id], done = saved.practice.includes(id);
  for (const k of ['menu', 'guns', 'result']) $(k).hidden = true; $('unlock').hidden = false;
  $('uName').textContent = `解鎖${w.name}`; $('uIcon').src = icons[id]; $('uTrait').textContent = w.trait;
  $('uStep1').textContent = '1. 射擊練習：打中靶子 5 次'; $('uStep1').className = done ? 'done' : '';
  $('uStep2').textContent = `2. 單字測驗：${w.words} 個，答對 ${passMark(w.words)} 個過關`;
  const short = done && !enough(w);
  $('uMsg').textContent = !bank.lessons.length ? '單字還沒載入，請確認網路後重新整理。' : short ? `目前勾選的課次單字不夠 ${w.words} 個，請多勾幾課。` : '';
  $('uGo').textContent = !done ? '開始射擊練習' : short ? '選練習課次' : '開始單字測驗'; $('uGo').disabled = done && !bank.lessons.length;
}
$('uGo').onclick = () => {
  if (!canPlay()) { $('unlock').hidden = true; home(); return; }
  unlockVoice(); onTime = !lock.isOpen(); const w = WEAPONS[unlockId];
  if (!saved.practice.includes(unlockId)) { $('unlock').hidden = true; game.startPractice(unlockId); play(); } else if (!enough(w)) openLessons('unlock'); else takeTest();
};
$('uBack').onclick = () => { $('unlock').hidden = true; openGuns('menu'); };
const wordRow = (w) => { const b = document.createElement('button'), t = document.createElement('span'), e = document.createElement('b'); b.innerHTML = $('qSay').firstElementChild.outerHTML; e.textContent = w.en; t.append(e, w.zh); b.append(t); b.onclick = () => speak(w.say); return b; };
async function takeTest() {
  const w = WEAPONS[unlockId]; $('unlock').hidden = $('result').hidden = true;
  const res = await quiz.run(bank.questions(bank.pick(w.words, lessonIds(), saved)), { title: `${w.name}測驗`, leave: true });
  if (!res) { openUnlock(unlockId); return; }
  const ok = res.right >= passMark(w.words);
  if (ok && !has(w.id)) { saved.unlocked.push(w.id); saved.write(); settings.loadout = [settings.loadout[0], w.id]; save(); showGuns(); }
  $('result').hidden = false; $('rTitle').textContent = ok ? `${w.name}解鎖了！` : '差一點，再試一次';
  $('rScore').textContent = `答對 ${res.right} / ${res.total}` + (ok ? '，已經幫你裝備' : `，要答對 ${passMark(w.words)} 個`);
  $('rWords').replaceChildren(...res.wrong.map(wordRow)); $('rGo').textContent = ok ? '回主選單開戰' : '再考一次'; $('rBack').hidden = ok; $('rBack').textContent = '返回'; $('rBack').onclick = () => { $('result').hidden = true; openUnlock(unlockId); };
  $('rGo').onclick = ok ? () => { $('result').hidden = true; $('menu').hidden = false; } : takeTest;
}
// ---- 老師開放與遊戲時間 ----
// 能開打：老師開放中，或是有換到的時間而且現在不是上課
const canPlay = () => lock.isOpen() || pt.state(lock.now()).play;
const mins = (s) => Math.ceil(s / 60);
function timeText(s) {
  if (lock.isOpen()) return `老師開放中，剩 ${mins(lock.left() / 1000)} 分鐘`;
  if (s.play) return `可以玩！還有 ${mins(s.ready)} 分鐘${s.school ? `，${pt.clock(s.bell)} 上課會自動停` : ''}`;
  if (s.today <= 0) return `今天的 ${pt.DAY_MIN} 分鐘用完了，明天再來`;
  if (!s.saved) return '還沒有遊戲時間';
  if (!s.ok) return `存了 ${mins(s.saved)} 分鐘，下課才能玩（${pt.clock(Math.max(s.next, s.from))}）`;
  return `存了 ${mins(s.saved)} 分鐘，${pt.clock(s.from)} 起可以玩`;
}
let wasOpen = false, news = '';
function showLock() {
  const t = lock.now(), got = bank.lessons.length ? pt.claimPractice(t) : 0;
  if (got) news = `今天的英語練習做完了，加 ${got} 分鐘`;
  const s = pt.state(t), open = lock.isOpen() || s.play; $('menu').classList.toggle('locked', !open);
  text($('openLeft'), timeText(s)); $('earnNews').hidden = !news; text($('earnNews'), news);
  if (wasOpen && !open) $('codeMsg').textContent = '時間到了';
  wasOpen = open;
}
setInterval(showLock, 1000);
// 暫停後繼續：上課了不行；用換來的時間開的場可以打完
const cannotResume = () => (onTime ? !pt.state(lock.now()).ok && !lock.isOpen() : !canPlay());
// 復活題、暫停中也算在場上
const inMatch = () => !['idle', 'over'].includes(game.state);
// 用換來的時間玩：上課鐘響就停（時間保留）；時間用完可以把這一場打完。老師開放碼到期也一樣可以打完
let onTime = false, warned = 0, closedAt = 0;
setInterval(() => {
  const t = lock.now(), s = pt.state(t);
  if (inMatch() && !lock.isOpen() && onTime) {
    if (!s.ok) { home(); if (quiz.q) quiz.finish(null); news = '上課了！剩下的時間幫你留著'; showLock(); return; }
    const left = s.school ? Math.min(s.ready || 60, (s.bell - t) / 1000) : s.ready || 60;
    if (running && left > 0 && left < 60 && t - warned > 90000) { warned = t; say(s.school && (s.bell - t) / 1000 < 60 ? '快上課了，剩不到 1 分鐘' : '遊戲時間剩不到 1 分鐘', 'warn', 3000); }
  }
  closedAt = canPlay() ? 0 : closedAt || Date.now(); if (closedAt && Date.now() - closedAt > 300000 && !$('pause').hidden) home();
}, 1000);
// 只有真的在打的時間才扣
let owed = 0;
const useTime = (seconds) => { if (!onTime || lock.isOpen()) return; owed += seconds; if (owed >= 1) flushTime(); };
const flushTime = () => { if (owed > 0) pt.spend(owed, lock.now()); owed = 0; };
addEventListener('pagehide', flushTime);
showLock(); lock.syncClock().then(lock.restore).then(showLock);
$('codeForm').onsubmit = async (e) => {
  e.preventDefault(); await lock.syncClock(); const ok = await lock.enter($('code').value);
  $('codeMsg').textContent = ok ? '' : '開放碼不對，或是已經過期'; if (ok) { $('code').value = ''; $('code').blur(); } showLock();
};
const teacherView = (ok) => { $('pwForm').hidden = ok; $('issueBox').hidden = !ok; $('btnForget').hidden = !lock.remembered(); };
$('btnTeacher').onclick = () => { $('menu').hidden = true; $('teacher').hidden = false; $('pw').value = ''; $('pwMsg').textContent = ''; $('issued').textContent = ''; teacherView(lock.remembered()); };
$('pwForm').onsubmit = async (e) => {
  e.preventDefault(); if (!await lock.isTeacher($('pw').value)) { $('pwMsg').textContent = '密碼不對'; return; }
  lock.remember($('pwKeep').checked); $('pw').value = ''; teacherView(true);
};
$('durations').replaceChildren(...lock.DURATIONS.map((m) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = `${m} 分鐘`; b.onclick = async () => {
  await lock.syncClock(); const r = await lock.issue(m), n = document.createElement('b'), t = document.createElement('span'); n.textContent = r.code; t.textContent = `開放到 ${r.end.getHours()}:${String(r.end.getMinutes()).padStart(2, '0')}，這台裝置也解鎖了`; $('issued').replaceChildren(n, t);
}; return b; }));
$('btnForget').onclick = () => { lock.remember(false); teacherView(false); };
$('tBack').onclick = () => { $('teacher').hidden = true; $('menu').hidden = false; showLock(); };

// ---- 單獨考單字 ----
async function study() {
  unlockVoice(); $('menu').hidden = $('result').hidden = true;
  // 換時間只算「還沒學會、今天還沒算過」的字
  const done = pt.counted(lock.now()), counts = (w) => (saved.lv[w.id] || 0) < 3 && !done.has(w.id);
  const words = bank.study(10, lessonIds(), saved, counts), worth = words.filter(counts);
  const res = await quiz.run(bank.questions(words), { title: '考單字', leave: true });
  if (!res) { home(); return; }
  const fresh = closet.fresh(); badge();
  // 過關換時間
  const hit = worth.filter((w) => !res.wrong.includes(w)), passed = hit.length >= pt.PASS, t = lock.now(), got = passed ? pt.earn(pt.QUIZ_MIN, t) : 0, s = pt.state(t);
  if (got) pt.markCounted(hit.map((w) => w.id), t);
  const time = got ? `換到 ${got} 分鐘！${s.play ? '' : s.from ? `${pt.clock(s.from)} 起可以玩` : ''}` : passed ? `時間已經存滿 ${pt.DAY_MIN} 分鐘` : worth.length < pt.PASS ? '選的課裡能算的字不到 8 個了，到「課次」多選幾課' : `這次算數的字答對 ${hit.length} 個，要 ${pt.PASS} 個才能換時間`;
  $('result').hidden = false; $('rTitle').textContent = `答對 ${res.right} / ${res.total}`;
  $('rScore').textContent = `${time}　${fresh.length ? `拿到新造型：${fresh.map((i) => i.name).join('、')}` : `目前學會 ${saved.learned()} 個單字`}`;
  $('rWords').replaceChildren(...res.wrong.map(wordRow));
  $('rGo').textContent = '再考 10 題'; $('rGo').onclick = study;
  $('rBack').hidden = false; $('rBack').textContent = '回主選單'; $('rBack').onclick = () => { $('result').hidden = true; home(); };
}
$('btnStudy').onclick = study;

// ---- 進度與備份碼 ----
function showProgress() {
  const bad = Object.keys(saved.wrong).map((i) => bank.byId.get(i)).filter(Boolean), n = WEAPON_LIST.filter((w) => has(w.id)).length;
  // 只列出有選或學過的冊別
  const chosen = lessonIds(), show = booksOf(bank.lessons.filter((l) => chosen.includes(l.id) || saved.learned(l.words.map((w) => w.id))));
  $('pLessons').replaceChildren(...bank.lessons.filter((l) => show.includes(l.book)).map((l) => { const k = saved.learned(l.words.map((w) => w.id)), e = document.createElement('div'); e.innerHTML = `<span></span><i><u style="width:${k / l.words.length * 100}%"></u></i><small>${k} / ${l.words.length}</small>`; e.firstChild.textContent = `${l.book} ${l.lesson.replace('Lesson ', 'L')}`; return e; }));
  $('pSum').textContent = `學會 ${saved.learned()} 個單字，武器 ${n} / ${WEAPON_LIST.length} 把` + (saved.total ? `，答題 ${saved.total} 題，答對 ${Math.round(saved.right / saved.total * 100)}%` : '');
  $('pWrongT').textContent = bad.length ? `要再練的字（${bad.length} 個，答對 2 次就會移出）` : '目前沒有要再練的字'; $('pWrong').replaceChildren(...bad.map(wordRow));
}
$('btnProgress').onclick = () => { $('menu').hidden = true; $('progress').hidden = false; $('pBox').hidden = true; $('pMsg').textContent = ''; showProgress(); };
$('pBack').onclick = () => { hush(); $('progress').hidden = true; $('menu').hidden = false; };
$('pExport').onclick = async () => {
  const code = saved.exportCode(); $('pBox').hidden = false; $('pApply').hidden = true; $('pCode').readOnly = true; $('pCode').value = code;
  try { await navigator.clipboard.writeText(code); $('pMsg').textContent = '已複製，請貼到記事本或傳給自己保存。'; } catch { $('pCode').select(); $('pMsg').textContent = '請長按上面的文字，全選後複製。'; }
};
$('pImport').onclick = () => { $('pBox').hidden = false; $('pApply').hidden = false; $('pApply').textContent = '檢查備份碼'; $('pCode').readOnly = false; $('pCode').value = ''; $('pMsg').textContent = '請貼上備份碼。'; pending = null; $('pCode').focus(); };
let pending = null;
$('pCode').oninput = () => { pending = null; $('pApply').textContent = '檢查備份碼'; };
$('pApply').onclick = async () => {
  if (!pending) {
    pending = Save.parseCode($('pCode').value);
    if (!pending) { $('pMsg').textContent = '這個備份碼不完整或有錯，請確認有整段複製。目前的進度沒有改變。'; return; }
    $('pMsg').textContent = `備份裡有 ${pending.unlocked.filter((i) => WEAPONS[i]).length} 把武器、${Object.keys(pending.wrong).length} 個要再練的字。還原後會取代這台裝置目前的進度。`; $('pApply').textContent = '確定取代'; return;
  }
  saved.set(pending); await bank.migrate(saved); pending = null; game.wear = saved.wear; badge(); showBoss(); const ok = saved.write(); fixLoadout(); showGuns(); labelLessons(); showProgress(); $('pBox').hidden = true;
  $('pMsg').textContent = ok ? '還原完成。' : '這個瀏覽器沒辦法存檔，關掉後進度會不見。';
};
// ---- 造型衣櫃 ----
const badge = () => { $('btnCloset').classList.toggle('new', closet.fresh().length > 0); };
const openCloset = () => { for (const k of ['menu', 'end']) $(k).hidden = true; if (game.state === 'over') game.state = 'idle'; $('msg').hidden = true; $('closet').hidden = false; $('closet').scrollTop = 0; $('cMsg').textContent = ''; closet.show(); };
$('btnCloset').onclick = openCloset; $('endNew').onclick = () => { if ($('endNew').className) { home(); openCloset(); } };
$('cBack').onclick = () => { closet.hide(); $('closet').hidden = true; $('menu').hidden = false; badge(); }; badge();
$('ver').textContent = `版本 ${document.documentElement.dataset.version}`;
// 單字沒載入就不能開打，否則整場都不會有單字
async function loadWords() {
  $('btnStart').disabled = $('btnLessons').disabled = $('btnStudy').disabled = true; $('btnStart').textContent = '單字載入中'; $('wordsMsg').hidden = true;
  for (let i = 0; i < 3; i++) {
    try { bank.mustOnly = !!settings.mustOnly; await bank.load(); await bank.migrate(saved); $('btnStart').disabled = $('btnLessons').disabled = $('btnStudy').disabled = false; $('btnStart').textContent = '開始'; $('btnStart').onclick = begin; fromLink(); labelLessons(); return; } catch (e) { console.warn(e); bank.lessons = []; await new Promise((r) => setTimeout(r, 800)); }
  }
  $('wordsMsg').textContent = '單字載入失敗，請確認網路後重新整理網頁。'; $('wordsMsg').hidden = false;
  $('btnStart').disabled = false; $('btnStart').textContent = '重新載入單字'; $('btnStart').onclick = loadWords;
}

settings.loadout = (Array.isArray(settings.loadout) ? settings.loadout : []).filter((id, i, a) => Object.hasOwn(WEAPONS, id) && a.indexOf(id) === i).slice(0, 2);
const fixLoadout = () => { settings.loadout = settings.loadout.filter(has); if (!settings.loadout.length) settings.loadout = ['bubble']; save(); };
fixLoadout();
if (![1, 2, 3, 4, 5].includes(settings.size)) settings.size = 1;
const gunCard = (w) => { const b = document.createElement('button'); b.innerHTML = `<img alt="" src="${icons[w.id]}"><b>${w.name}</b><small>${w.trait}</small>`; b.onclick = () => pickGun(w.id); return b; };
const cards = WEAPON_LIST.map(gunCard); $('gunGrid').append(...cards);
function pickGun(id) {
  if (!has(id)) { if (gunsFrom === 'menu') openUnlock(id); else $('gunsMsg').textContent = '要解鎖新武器，請先回主選單。'; return; }
  const l = settings.loadout, i = l.indexOf(id);
  if (i >= 0) { if (l.length > 1) l.splice(i, 1); } else if (l.length < 2) l.push(id); else l[1] = id;
  settings.loadout = [...l]; save(); showGuns();
}
function showGuns() {
  $('gunsMsg').textContent = '';
  cards.forEach((b, k) => { const w = WEAPON_LIST[k], lock = !has(w.id); b.classList.toggle('locked', lock); b.querySelector('em')?.remove(); if (lock) { const e = document.createElement('em'); e.textContent = `需 ${w.words} 個單字`; b.append(e); } const i = settings.loadout.indexOf(WEAPON_LIST[k].id); b.setAttribute('aria-pressed', i >= 0); b.querySelector('i')?.remove(); if (i >= 0) { const n = document.createElement('i'); n.textContent = i + 1; b.append(n); } });
  $('btnGuns').innerHTML = [0, 1].map((i) => { const w = WEAPONS[settings.loadout[i]]; return w ? `<span><img alt="" src="${icons[w.id]}">${w.name}</span>` : `<span class="none">${saved.unlocked.length > 1 ? '再選一把' : '解鎖新武器'}</span>`; }).join('');
}
showGuns();
const sizes = [...$('size').children];
const showSize = () => { sizes.forEach((b) => b.setAttribute('aria-pressed', !settings.boss && Number(b.dataset.v) === settings.size)); $('btnBoss').setAttribute('aria-pressed', !!settings.boss); $('goal').textContent = settings.boss ? '5 人合力，把考卷打到 100 分' : '先贏 3 回合的隊伍獲勝'; };
const DN = { easy: '簡單', normal: '普通', hard: '困難' };
function showBoss() { const w = Object.keys(DN).filter((k) => saved.boss.includes(k)).map((k) => DN[k]); $('bossNote').textContent = w.length ? `已打敗：${w.join('、')}` : '和 4 個隊友合力挑戰'; }
$('btnBoss').onclick = () => { settings.boss = true; save(); showSize(); }; showBoss();
sizes.forEach((b) => { b.onclick = () => { settings.size = Number(b.dataset.v); settings.boss = false; save(); showSize(); }; }); showSize();
// 地圖：選了馬上在背景換給玩家看
$('maps').replaceChildren(...[...Object.entries(MAPS).map(([k, m]) => [k, m.name]), ['random', '隨機']].map(([k, n]) => { const b = document.createElement('button'); b.textContent = n; b.dataset.v = k; b.onclick = () => { settings.map = k; save(); showMaps(); setMap(pickMap()); }; return b; }));
const showMaps = () => [...$('maps').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === (MAPS[settings.map] || settings.map === 'random' ? settings.map : 'desk'))); showMaps();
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
  // 選單和結束畫面每秒 30 格、暫停和答題時每秒 5 格就夠，手機比較不會發燙
  const over = game.state === 'over', idle = game.state === 'idle';
  if (!running && now - last < (idle || over ? 30 : 200)) return;
  const raw = (now - last) / 1000; last = now;
  const dt = Math.min(raw, 0.1);
  if (running && dt > 0) {
    const i = input.read(); i.touch = input.touch;
    game.bubbles.tapOnly = input.touch;
    game.frame(dt, i); useTime(Math.min(raw, 1));
    // 太慢就自動簡化畫面：先關影子，再降低解析度
    if (raw < 0.25) { slow += raw; if (++frames === 60) { if (slow / 60 > 1 / 42) simplify(); slow = frames = 0; } }
  } else if (over) game.outro(dt);
  else if (idle) {
    idleA += dt * 0.08;
    if (camera.fov !== game.baseFov) { camera.fov = game.baseFov; camera.updateProjectionMatrix(); }
    camera.position.set(Math.sin(idleA) * 25, 13, Math.cos(idleA) * 21); camera.lookAt(0, 0, 0);
  }
  closet.render(dt);
  renderer.render(scene, camera);
}
function simplify() {
  if (sun.castShadow) { sun.castShadow = false; return; }
  if (ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.82); resize(); }
}
requestAnimationFrame(loop);

loadWords();
