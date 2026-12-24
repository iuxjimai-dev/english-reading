// 進入點：載入、選單流程、開始／結束一場對戰
import { Engine, QUALITY, autoQuality } from './render/engine.js';
import { Audio } from './audio/audio.js';
import { speech } from './audio/speech.js';
import { LocalHost, RemoteHost } from './hosts.js';
import { Input } from './input.js';
import { Game } from './game.js';
import { Hud } from './ui/hud.js';
import * as S from './ui/screens.js';
import { tutorial, tutorialHost } from './tutorial.js';
import { prefs, savePrefs, me, saveMe, solo, saveSolo, log, record, pastFor, clearLog, localBank } from './store.js';
import { DEMO_ITEMS } from '../data/demo-bank.js';
import { cleanSettings, COMBAT_TYPES, DIFFICULTY, WIN } from '../shared/config.js';
import { checkPool } from '../shared/quiz.js';
import { BTN } from '../shared/physics.js';
import { Spectate } from './spectate.js';
const $ = id => document.getElementById(id), P = new URLSearchParams(location.search), touch = P.has('touch') ? P.get('touch') === '1' : matchMedia('(pointer: coarse)').matches;
const audio = new Audio(), hud = new Hud(); let engine, game = null, attract = null, tut = null, net = null, cloud = null, input, last = 0, again = null, inRoom = '';
audio.vol = { music: prefs.music / 100, sfx: prefs.sfx / 100 }; speech.uri = prefs.voiceURI; speech.rate = prefs.rate / 100; speech.duck = t => audio.duckFor(t); speech.init();
const quiet = { fx() { }, setState() { }, frame: dt => audio.frame(dt), get beat() { return audio.beat; } };
const wake = () => { audio.start(); speech.unlock(); }; for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, wake, { capture: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) { speech.stop(); audio.c && audio.c.suspend(); if (game && game.host.local && !game.ended) pause(); } else audio.c && audio.c.resume(); });

async function api(p, o) { const r = await fetch('./api/' + p, { headers: { accept: 'application/json' }, ...o }); let j = null; try { j = await r.json(); } catch { } if (!j) throw new Error('連不到伺服器'); if (!r.ok) throw new Error(j.error || '連不到伺服器'); return j; }
async function ping() { try { const j = await api('ping'); net = !!j.ok; cloud = Array.isArray(j.practice) && j.practice.length ? j.practice : null; } catch { net = false; } }
const banks = () => [{ id: 'demo', name: '示範題庫', items: DEMO_ITEMS }, ...(cloud ? [{ id: 'cloud', name: '老師的題庫', items: cloud }] : []), ...(localBank().length ? [{ id: 'local', name: '這台裝置的題庫', items: localBank().filter(i => !i.off) }] : [])];

function startAttract() { if (attract) return; const seed = 11 + Math.floor(Math.random() * 60); attract = new Game({ host: new LocalHost({ attract: true, seed, settings: cleanSettings({ bots: 7, minutes: 10, win: 'time', difficulty: 'normal' }), items: DEMO_ITEMS.slice(0, 60), countdown: .1 }), engine, audio: quiet, speech, prefs: { calm: true }, attract: true, cb: { end: () => { stopAttract(); if (!game) startAttract(); } } }); attract.start(); for (let i = 0; i < 90; i++) attract.host.tick(); audio.setMode('menu'); audio.setState(1, 1, false); }
function stopAttract() { if (attract) { attract.dispose(); attract = null; } }
function loop(t) { requestAnimationFrame(loop); const dt = Math.min(.25, (t - last) / 1000 || 0); last = t; const g = game || attract; if (g) { if (tut && !g.paused) tut.frame(dt); g.frame(dt); } }

// ── 選單 ──
function home() { again = null; inRoom = ''; if (game) endGame(); hud.show(false); startAttract(); S.home({ quick, solo: setup, join: () => joinRoom(''), tut: startTut, how: () => S.how(home, touch), log: () => S.logView(log, { back: home, say: t => speech.say(t), clear: clearLog }), set: () => settings(home) }, { net, first: !prefs.seen && !prefs.games, about: `${DIFFICULTY[solo.difficulty].name}・${solo.lessons.length ? solo.lessons.length === 1 ? solo.lessons[0] : solo.lessons.length + ' 個單元' : '全部單字'}` }); $('rotate').hidden = true; }
function settings(back) { S.settings(prefs, { back: re => { savePrefs(); if (re) location.reload(); else back(); }, voices: () => speech.voices(), quality: QUALITY, touch, say: t => speech.say(t), change: k => { savePrefs(); audio.setVol({ music: prefs.music / 100, sfx: prefs.sfx / 100 }); speech.uri = prefs.voiceURI; speech.rate = prefs.rate / 100; if (input) { input.opt.sens = prefs.sens / 100; input.opt.invert = prefs.invert; } if (k === 'auto') document.body.classList.toggle('auto', touch && prefs.auto); if (k === 'sfx') audio.fx('ok'); } }); }
const noSay = (items, types) => checkPool(items, types.filter(t => canSpeak() || !COMBAT_TYPES[t].audio));
// 馬上開始：用上次的設定（第一次是「簡單」）直接開打
function quick() { const b = banks().find(x => x.id === solo.source) || banks()[0], items = S.inScope(b.items, solo.lessons); if (noSay(items, solo.types || Object.keys(COMBAT_TYPES))) { setup(); return; } startLocal(cleanSettings({ ...solo, target: solo.target || WIN[solo.win].def, types: solo.types || undefined }), items); }
const canSpeak = () => prefs.speak && speech.ready;
function setup() { S.soloSetup(solo, me, banks(), { back: home, save: () => { saveSolo(); saveMe(); }, noVoice: !canSpeak(), check: noSay, go: s => { const b = banks().find(x => x.id === solo.source) || banks()[0], items = S.inScope(b.items, solo.lessons); const run = () => startLocal(s, items); run(); } }); }
function startLocal(s, items) { if (!me.name || /^\d+$/.test(me.name)) { me.name = S.nick(); saveMe(); } again = () => startLocal(s, items); play(new LocalHost({ settings: s, items, countdown: prefs.games < 3 ? 7.5 : 4, me: { name: me.name, form: me.form, touch, speak: canSpeak(), past: pastFor(items) } }), { setup }); }
function startTut() { const h = tutorialHost(DEMO_ITEMS.slice(0, 40), { name: me.name || (me.name = S.nick()), form: me.form, touch, speak: canSpeak() }, cleanSettings({})); prefs.seen = 1; savePrefs(); saveMe(); play(h, {}); tut = tutorial(game, hud, touch, () => { tut = null; endGame(); startAttract(); S.trained({ go: quick, back: home }); }); }

// ── 對戰 ──
function play(host, o) {
  stopAttract(); if (game) endGame(); S.hide(); hud.show(true); audio.setMode('battle'); go(); if (touch) full();
  input = new Input($('view'), { touch, sens: prefs.sens / 100, invert: prefs.invert, stick: $('stick'), buttons: [[$('tFire'), BTN.FIRE, true], [$('tJump'), BTN.JUMP], [$('tDash'), BTN.DASH], [$('tUlt'), BTN.ULT]] });
  document.body.classList.toggle('auto', touch && prefs.auto); const g = game = new Game({ host, engine, input, hud, audio, speech, prefs, cb: { save: savePrefs, end: (r, mine) => finish(r, mine, o), bye: why => { S.toast(why || '已離開房間'); home(); }, lost: () => S.toast('連線中斷，正在重新連線…'), lobby: m => { if (g.ph === 'none' || g.ended) lobby(m); g.lob = m; }, note: m => S.toast(m.text), hold: on => { document.getElementById('held').hidden = !on; if (on && document.pointerLockElement && input) { input.leaving = true; document.exitPointerLock(); setTimeout(() => { if (input) input.leaving = false; }, 300); } if (!on && g.started && !g.ended && !g.paused) go(); }, start: () => { S.hide(); hud.show(true); go(); if (!g.started && !(host.M && host.M.tutorial)) { prefs.games++; savePrefs(); } g.started = true; } } });
  hud.cb.menu = pause; input.cb.lock = on => { if (!on && !g.ended && !g.gone && g.started && !input.leaving) pause(); }; g.start();
}
function go() { if (!input) return; input.on = true; if (!touch) input.lock(); document.activeElement && document.activeElement.blur(); $('view').focus?.(); }
function full() { const d = document.documentElement; try { const p = !document.fullscreenElement && d.requestFullscreen && d.requestFullscreen({ navigationUI: 'hide' }); p && p.then && p.then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => { })).catch(() => { }); } catch { } }
function pause() { if (!game || game.ended || game.paused || !game.started) return; game.paused = true; input.on = false; if (document.pointerLockElement) document.exitPointerLock(); speech.stop(); const back = () => S.pause({ go: () => { S.hide(); game.paused = false; go(); }, set: () => settings(back), quit: home }, game.host.local); back(); }
function endGame() { $('held').hidden = true; if (!game) return; if (input) { input.leaving = true; input.destroy(); input = null; } game.dispose(); game = null; tut = null; hud.show(false); hud.coach(null); $('rotate').hidden = true; }
function finish(r, mine, o) {
  if (!mine) { home(); return; } if (document.pointerLockElement) { input.leaving = true; document.exitPointerLock(); setTimeout(() => { if (input) input.leaving = false; }, 300); } hud.show(false); if (!(game.host.M && game.host.M.tutorial)) record(r, mine, { multi: !game.host.local }); const multi = !game.host.local; audio.setMode('menu'); audio.setState(1, 1, false);
  S.results(r, mine, { multi, setup: o.setup && (() => { endGame(); startAttract(); o.setup(); }), again: () => multi ? lobby(game.lob || { list: [] }) : again ? again() : home(), back: home, say: t => speech.say(t) });
}
// ── 多人房間 ──
function joinRoom(code) { if (net === false) { S.show(`<div class="panel"><div class="sheet sm"><h1>加入房間</h1><p style="margin-top:10px">這個網址是單機版，沒有連上多人伺服器。</p><p>請用老師給你的遊戲網址，那裡才能加入房間。</p><div class="acts"><button class="ivk" data-a="b">返回</button></div></div></div>`, { b: home }); return; }
  S.join({ code, me, back: home, look: c => api('rooms/' + encodeURIComponent(c)), go: (c, name, form) => { saveMe(); inRoom = c; let token = ''; try { token = sessionStorage.getItem('hb.join.' + c) || ''; } catch { } play(new RemoteHost({ code: c, name, form, touch, speak: canSpeak(), token }), {}); hud.show(false); input.on = false; S.show('<div class="panel"><div class="sheet sm"><h1>進入房間中…</h1></div></div>'); } }); }
// ── 大螢幕觀戰（從教師後台打開，憑證放在網址 # 後面，不會送到伺服器紀錄）──
function watch(code, ticket) {
  history.replaceState(null, '', location.pathname + '?watch=' + code); stopAttract(); S.hide(); const host = new RemoteHost({ code, name: '', form: '', token: ticket, spectate: true }), view = new Spectate(code, host);
  game = new Game({ host, engine, audio, speech, prefs: { calm: true }, cb: { start: m => { view.start(m); audio.setMode('battle'); audio.setState(1, 1, false); }, lobby: m => { view.lobby(m); if (!m.playing) audio.setMode('menu'); }, end: r => view.end(r), hold: on => { $('held').hidden = !on; }, lost: () => S.toast('連線中斷，正在重新連線…'), bye: why => { view.close(); game = null; S.show(`<div class="panel"><div class="sheet sm"><h1>觀戰結束</h1><p style="margin-top:10px">${S.escape(why || '')}</p><div class="acts"><button class="ivk hot" data-a="b">回首頁</button></div></div></div>`, { b: home }); } } }); view.game = game; game.start();
}
function lobby(m) { if (!inRoom) return; hud.show(false); if (input) input.on = false; S.lobby.say = t => speech.say(t); S.lobby(m, inRoom, home); }

let upT = 0; const orient = () => { const up = touch && game && game.started && !game.ended && innerHeight > innerWidth; if (!up) upT = 0; else if (!upT) upT = performance.now(); $('rotate').hidden = !up || performance.now() - upT > 7000; }; addEventListener('resize', orient); setInterval(orient, 1000);
async function boot() {
  try { await Promise.race([Promise.all([document.fonts.load('40px "Alfa Slab One"'), document.fonts.load('700 40px Lexend'), document.fonts.load('40px "HB Display"', '破寂者')]), new Promise(r => setTimeout(r, 2500))]); } catch { }
  try { engine = new Engine($('view'), P.get('q') || prefs.quality || autoQuality()); } catch (e) { $('boot').innerHTML = '<p style="max-width:20em;text-align:center">這台裝置的瀏覽器沒有開啟 3D 功能（WebGL）。請換用最新版的 Chrome、Edge 或 Safari。</p>'; return; }
  const pg = ping(); requestAnimationFrame(loop); const room = P.get('room'), w = P.get('watch'); if (w) { await pg; watch(w.toUpperCase().slice(0, 5), location.hash.slice(1)); } else if (room) { startAttract(); await pg; joinRoom(room.toUpperCase()); } else { home(); pg.then(() => { if (!game && document.querySelector('.home')) home(); }); }
  $('boot').classList.add('off'); setTimeout(() => $('boot').remove(), 700); window.HB = { get game() { return game; }, get tut() { return tut; }, get attract() { return attract; }, engine, audio, speech, hud, get input() { return input; }, prefs, log, get net() { return net; } };
}
boot();
