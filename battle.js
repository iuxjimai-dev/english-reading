/* ============================================================
 *  單字對戰（battle.html）主程式（一般不需要修改）
 *  設定請改 config.js 的「單字對戰」區塊
 *  單字從試算表的「冊別＋單字」分頁讀取，例如「八上單字」
 * ============================================================ */
(function () {
  'use strict';

  var BEST_KEY = 'enReadingPractice.battle.v1';           // 最快紀錄：{ best: { "試算表ID|冊別|課次…": { ms, combo, correct, total, date } } }
  var BSET_KEY = 'enReadingPractice.battle.settings.v1';  // 角色、音效、輕鬆模式、只練必背、上次的冊別
  var READ_SET_KEY = 'enReadingPractice.settings.v1';     // 朗讀頁面的設定（借用學生選的聲音）
  var HAS_TTS = !!window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined';
  var WCOLS = { lesson: '課次', id: '編號', en: '單字', pos: '詞性', zh: '中文', must: '必背', note: '備註' };
  var ALL = '__all__';

  function loadJSON(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v || d; } catch (e) { return d; } }
  function saveJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 存不了就算了 */ } }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $all(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function rand(n) { return Math.floor(Math.random() * n); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = rand(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function naturalSort(a, b) { return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }); }
  function lessonLabel(l) { var m = /^L(\d+)$/i.exec(l); return m ? '第 ' + m[1] + ' 課' : l; }
  function fmtTime(ms) {
    var s = Math.round(ms / 1000), m = Math.floor(s / 60);
    return m ? m + ' 分 ' + (s % 60) + ' 秒' : s + ' 秒';
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  var params = new URLSearchParams(location.search);
  var rawSheet = params.get('sheet');
  var sheetId = rawSheet ? SheetLoader.extractSheetId(rawSheet) : CONFIG.SHEET_ID;
  var bset = Object.assign({ hero: 'knight', sound: true, easy: false, mustOnly: false, compact: false, lastBook: {} }, loadJSON(BSET_KEY, {}));
  if (!bset.lastBook || typeof bset.lastBook !== 'object') bset.lastBook = {};
  var store = loadJSON(BEST_KEY, { best: {} });
  if (!store.best) store.best = {};

  var state = {
    sheetId: sheetId, isDefault: sheetId === CONFIG.SHEET_ID, usingSample: false,
    books: [], book: null, lessons: [], sel: [ALL],
    versions: {}   // 課本版本 { 七上: '康軒' }（「版本設定」分頁，只用在畫面顯示）
  };

  /* ================= 讀取單字 ================= */
  function isMust(v) {
    v = String(v || '').trim();
    if (!v) return false;
    return !/^(否|不是?|no|n|0|false|x|×|✗|-)$/i.test(v);
  }

  // 把單字分頁的 CSV 轉成單字資料；前 5 列裡一定要有「單字」這個欄位名稱
  function parseWords(csv) {
    var table = SheetLoader.parseCSV(csv || ''), hi = -1, idx = {};
    for (var i = 0; i < Math.min(table.length, 5); i++) {
      if (table[i].some(function (c) { return String(c).trim() === WCOLS.en; })) { hi = i; break; }
    }
    if (hi < 0) return [];
    var head = table[hi].map(function (c) { return String(c).trim(); });
    Object.keys(WCOLS).forEach(function (k) { idx[k] = head.indexOf(WCOLS[k]); });
    var out = [], lastLesson = '';
    table.slice(hi + 1).forEach(function (r, n) {
      function g(k) { return idx[k] >= 0 ? String(r[idx[k]] == null ? '' : r[idx[k]]).trim() : ''; }
      var en = g('en'), zh = g('zh');
      if (!en || !zh) return;
      var lesson = g('lesson') || lastLesson || '全部';   // 課次留白就沿用上一列
      lastLesson = lesson;
      out.push({ lesson: lesson, id: g('id') || String(n + 1), en: en, pos: g('pos'), zh: zh, must: isMust(g('must')), note: g('note') });
    });
    return out;
  }

  function bookOrder(a, b) {
    var pa = CONFIG.TABS.indexOf(a.name), pb = CONFIG.TABS.indexOf(b.name);
    return (pa < 0 ? 1000 : pa) - (pb < 0 ? 1000 : pb);
  }

  function useSample(reason) {
    state.usingSample = true;
    state.books = [{ name: '範例', words: SAMPLE_WORDS.slice() }];
    showNotice(Icons.svg('game') + ' ' + reason + '<br>先用內建的 10 個範例單字試玩。');
  }

  function showNotice(html) {
    var n = $('#battleNotice');
    n.innerHTML = html;
    n.hidden = false;
  }

  /* ================= 角色與魔王（原創 SVG） ================= */
  var SHADOW = '<ellipse cx="60" cy="144" rx="34" ry="6" fill="rgba(0,0,0,.28)"/>';
  var HEROES = {
    knight: {
      name: '粉筆騎士', desc: '揮出粉筆劍氣', proj: 'chalk',
      svg: '<svg viewBox="0 0 120 150" aria-hidden="true">' + SHADOW +
        '<rect x="44" y="122" width="12" height="18" rx="5" fill="#6b4420"/><rect x="64" y="122" width="12" height="18" rx="5" fill="#6b4420"/>' +
        '<rect x="36" y="76" width="48" height="52" rx="16" fill="#f5e27a" stroke="#5a4a12" stroke-width="3"/>' +
        '<path d="M48 90h24M60 80v40" stroke="#d9a400" stroke-width="5" stroke-linecap="round"/>' +
        '<circle cx="60" cy="50" r="28" fill="#ffe0bd" stroke="#5a4a12" stroke-width="3"/>' +
        '<path d="M31 50Q33 18 60 17Q87 18 89 50L82 46Q80 28 60 27Q40 28 38 46Z" fill="#cfd6dd" stroke="#5a4a12" stroke-width="3"/>' +
        '<path d="M60 17q4-12 14-12" stroke="#d0342c" stroke-width="6" fill="none" stroke-linecap="round"/>' +
        '<circle cx="51" cy="53" r="4" fill="#222"/><circle cx="70" cy="53" r="4" fill="#222"/>' +
        '<circle cx="46" cy="62" r="4" fill="#f7a8a8"/><circle cx="76" cy="62" r="4" fill="#f7a8a8"/>' +
        '<path d="M54 65q6 6 12 0" stroke="#222" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        '<g transform="rotate(28 92 96)"><rect x="88" y="34" width="10" height="66" rx="5" fill="#fff" stroke="#9aa" stroke-width="2"/>' +
        '<rect x="80" y="96" width="26" height="7" rx="3" fill="#8a5a2b"/><rect x="89" y="102" width="8" height="14" rx="3" fill="#6b4420"/></g></svg>'
    },
    mage: {
      name: '書本法師', desc: '施放星星魔法', proj: 'star',
      svg: '<svg viewBox="0 0 120 150" aria-hidden="true">' + SHADOW +
        '<path d="M34 140L44 80h32l10 60z" fill="#6c4bb6" stroke="#2e1d5c" stroke-width="3"/>' +
        '<path d="M50 96l10 8 10-8" stroke="#f5e27a" stroke-width="3" fill="none"/>' +
        '<circle cx="60" cy="58" r="25" fill="#ffe0bd" stroke="#2e1d5c" stroke-width="3"/>' +
        '<path d="M26 44h68l-6-6H32z" fill="#4a2f8f" stroke="#2e1d5c" stroke-width="3"/>' +
        '<path d="M36 40L62 2l22 38z" fill="#6c4bb6" stroke="#2e1d5c" stroke-width="3"/>' +
        '<path d="M58 22l2 5 5 1-4 3 1 5-4-3-4 3 1-5-4-3 5-1z" fill="#f5e27a"/>' +
        '<circle cx="51" cy="60" r="4" fill="#222"/><circle cx="69" cy="60" r="4" fill="#222"/>' +
        '<path d="M53 71q7 5 14 0" stroke="#222" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        '<g transform="rotate(-12 92 98)"><rect x="76" y="86" width="20" height="26" rx="2" fill="#fff" stroke="#2e1d5c" stroke-width="2"/>' +
        '<rect x="96" y="86" width="20" height="26" rx="2" fill="#fff" stroke="#2e1d5c" stroke-width="2"/>' +
        '<path d="M80 94h12M80 100h12M100 94h12M100 100h12" stroke="#9aa" stroke-width="2"/></g></svg>'
    },
    ninja: {
      name: '鉛筆忍者', desc: '射出鉛筆飛鏢', proj: 'shuriken',
      svg: '<svg viewBox="0 0 120 150" aria-hidden="true">' + SHADOW +
        '<rect x="44" y="120" width="12" height="20" rx="5" fill="#1f2a44"/><rect x="64" y="120" width="12" height="20" rx="5" fill="#1f2a44"/>' +
        '<rect x="38" y="78" width="44" height="48" rx="14" fill="#2f3f66" stroke="#141b2e" stroke-width="3"/>' +
        '<path d="M38 96h44" stroke="#d0342c" stroke-width="6"/>' +
        '<circle cx="60" cy="52" r="27" fill="#2f3f66" stroke="#141b2e" stroke-width="3"/>' +
        '<rect x="38" y="44" width="44" height="18" rx="9" fill="#ffe0bd"/>' +
        '<path d="M34 38h52" stroke="#d0342c" stroke-width="7" stroke-linecap="round"/><path d="M34 38l-12 8M34 38l-10-4" stroke="#d0342c" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M47 52q4-4 8 0M65 52q4-4 8 0" stroke="#222" stroke-width="3.5" fill="none" stroke-linecap="round"/>' +
        '<g transform="rotate(-35 94 90)"><rect x="88" y="58" width="12" height="50" fill="#f5c400" stroke="#7a5d00" stroke-width="2"/>' +
        '<rect x="88" y="52" width="12" height="8" rx="2" fill="#f49ac1"/><path d="M88 108l6 12 6-12z" fill="#ffe0bd" stroke="#7a5d00" stroke-width="2"/></g></svg>'
    },
    robot: {
      name: '橡皮擦機器人', desc: '發射擦擦光線', proj: 'beam',
      svg: '<svg viewBox="0 0 120 150" aria-hidden="true">' + SHADOW +
        '<rect x="42" y="124" width="14" height="16" rx="3" fill="#5b6b7a"/><rect x="64" y="124" width="14" height="16" rx="3" fill="#5b6b7a"/>' +
        '<rect x="30" y="72" width="60" height="56" rx="10" fill="#f49ac1" stroke="#7a2a50" stroke-width="3"/>' +
        '<rect x="30" y="104" width="60" height="24" rx="6" fill="#4a8fd9" stroke="#1f4f80" stroke-width="3"/>' +
        '<rect x="34" y="24" width="52" height="44" rx="12" fill="#e8edf2" stroke="#4a5866" stroke-width="3"/>' +
        '<rect x="41" y="32" width="38" height="26" rx="7" fill="#1f2a36"/>' +
        '<circle cx="52" cy="45" r="5" fill="#7cf0b0"/><circle cx="68" cy="45" r="5" fill="#7cf0b0"/>' +
        '<path d="M60 24V10" stroke="#4a5866" stroke-width="4"/><circle cx="60" cy="8" r="6" fill="#f5c400" stroke="#7a5d00" stroke-width="2"/>' +
        '<path d="M90 86h14" stroke="#4a5866" stroke-width="8" stroke-linecap="round"/><circle cx="108" cy="86" r="7" fill="#7cf0b0" stroke="#1f4f80" stroke-width="2"/></svg>'
    }
  };
  var HERO_ORDER = ['knight', 'mage', 'ninja', 'robot'];

  var BOSS_COLORS = [['#7d8fb3', '#3c4a6b'], ['#d9534f', '#7a1c16'], ['#8e6bbf', '#3f2766'], ['#4fa36d', '#1f5233'],
    ['#e08a2e', '#7a4300'], ['#3fa7b8', '#17525c'], ['#b0705a', '#5a2f22'], ['#c25c9c', '#5e1f48']];
  var BOSS_TYPES = [
    { name: '遺忘雲', draw: function (c, d) {
      return '<path d="M30 112q-22 0-20-22 2-18 22-18 4-26 32-26 22 0 30 18 26-4 32 18 20 6 14 26-4 6-14 6z" fill="' + c + '" stroke="' + d + '" stroke-width="4"/>' +
        '<path d="M52 82l16 6M108 82l-16 6" stroke="' + d + '" stroke-width="5" stroke-linecap="round"/>' +
        '<circle cx="62" cy="94" r="7" fill="#fff"/><circle cx="98" cy="94" r="7" fill="#fff"/><circle cx="64" cy="96" r="3.5" fill="#222"/><circle cx="96" cy="96" r="3.5" fill="#222"/>' +
        '<path d="M68 108q12-8 24 0" stroke="' + d + '" stroke-width="4" fill="none" stroke-linecap="round"/>' +
        '<path d="M70 114l-8 22 12-6-4 20 16-26-12 4 6-14z" fill="#f5e27a" stroke="#7a5d00" stroke-width="2"/>';
    } },
    { name: '錯字章魚', draw: function (c, d) {
      var legs = '';
      for (var i = 0; i < 5; i++) {
        var x = 42 + i * 19;
        legs += '<path d="M' + x + ' 104q' + (i % 2 ? 10 : -10) + ' 22 ' + (i % 2 ? -4 : 4) + ' 40" stroke="' + c + '" stroke-width="13" fill="none" stroke-linecap="round"/>';
      }
      return legs + '<path d="M32 108q-4-74 48-74t48 74z" fill="' + c + '" stroke="' + d + '" stroke-width="4"/>' +
        '<circle cx="64" cy="80" r="11" fill="#fff"/><circle cx="96" cy="80" r="11" fill="#fff"/><circle cx="66" cy="82" r="5" fill="#222"/><circle cx="94" cy="82" r="5" fill="#222"/>' +
        '<path d="M72 98q8 6 16 0" stroke="' + d + '" stroke-width="4" fill="none"/>' +
        '<text x="22" y="40" font-size="22" font-weight="900" fill="' + d + '">?</text><text x="126" y="34" font-size="20" font-weight="900" fill="' + d + '">x</text>';
    } },
    { name: '瞌睡石像', draw: function (c, d) {
      return '<rect x="36" y="92" width="88" height="52" rx="14" fill="' + c + '" stroke="' + d + '" stroke-width="4"/>' +
        '<rect x="46" y="40" width="68" height="58" rx="16" fill="' + c + '" stroke="' + d + '" stroke-width="4"/>' +
        '<rect x="18" y="96" width="24" height="36" rx="10" fill="' + c + '" stroke="' + d + '" stroke-width="4"/><rect x="118" y="96" width="24" height="36" rx="10" fill="' + c + '" stroke="' + d + '" stroke-width="4"/>' +
        '<path d="M58 66q8 6 16 0M86 66q8 6 16 0" stroke="#222" stroke-width="4" fill="none" stroke-linecap="round"/>' +
        '<ellipse cx="80" cy="84" rx="8" ry="5" fill="' + d + '"/><path d="M60 110l10 8M98 118l8-10" stroke="' + d + '" stroke-width="3"/>' +
        '<text x="116" y="36" font-size="20" font-weight="900" fill="#fff">Z</text><text x="132" y="20" font-size="14" font-weight="900" fill="#fff">z</text>';
    } },
    { name: '拖延蝙蝠', draw: function (c, d) {
      return '<path d="M60 80Q24 50 6 74q14 2 16 14 12-6 20 4 8-8 18-2z" fill="' + d + '"/><path d="M100 80q36-30 54-6-14 2-16 14-12-6-20 4-8-8-18-2z" fill="' + d + '"/>' +
        '<circle cx="80" cy="90" r="40" fill="' + c + '" stroke="' + d + '" stroke-width="4"/>' +
        '<path d="M50 58l-8-20 20 12M110 58l8-20-20 12" fill="' + c + '" stroke="' + d + '" stroke-width="4" stroke-linejoin="round"/>' +
        '<circle cx="80" cy="82" r="17" fill="#fff" stroke="' + d + '" stroke-width="3"/><circle cx="80" cy="84" r="8" fill="#222"/><circle cx="83" cy="80" r="3" fill="#fff"/>' +
        '<path d="M64 108q16 10 32 0" stroke="' + d + '" stroke-width="4" fill="none"/><path d="M70 110l3 8 3-7M84 111l3 7 3-8" fill="#fff" stroke="' + d + '" stroke-width="1.5"/>';
    } },
    { name: '亂碼機器', draw: function (c, d) {
      return '<rect x="30" y="40" width="100" height="84" rx="10" fill="' + c + '" stroke="' + d + '" stroke-width="4"/>' +
        '<path d="M80 40V20" stroke="' + d + '" stroke-width="5"/><circle cx="80" cy="16" r="8" fill="#d0342c" stroke="' + d + '" stroke-width="3"/>' +
        '<rect x="42" y="52" width="76" height="40" rx="6" fill="#1f2a36"/>' +
        '<rect x="52" y="62" width="14" height="10" fill="#ff6b6b"/><rect x="94" y="62" width="14" height="10" fill="#ff6b6b"/>' +
        '<path d="M50 104l8-6 8 6 8-6 8 6 8-6 8 6 8-6 8 6" stroke="#fff" stroke-width="4" fill="none"/>' +
        '<text x="56" y="88" font-size="11" font-family="monospace" fill="#7cf0b0">#%&amp;@!</text>' +
        '<rect x="44" y="124" width="18" height="18" rx="3" fill="' + d + '"/><rect x="98" y="124" width="18" height="18" rx="3" fill="' + d + '"/>';
    } },
    { name: '粗心怪獸', draw: function (c, d) {
      return '<path d="M48 54L36 22l26 22M112 54l12-32-26 22" fill="#f3f0e6" stroke="' + d + '" stroke-width="4" stroke-linejoin="round"/>' +
        '<path d="M22 130q-4-84 58-84t58 84q-58 16-116 0z" fill="' + c + '" stroke="' + d + '" stroke-width="4"/>' +
        '<circle cx="50" cy="112" r="6" fill="' + d + '" opacity=".4"/><circle cx="114" cy="104" r="8" fill="' + d + '" opacity=".4"/>' +
        '<circle cx="62" cy="78" r="9" fill="#fff"/><circle cx="98" cy="78" r="9" fill="#fff"/><circle cx="60" cy="80" r="4" fill="#222"/><circle cx="100" cy="80" r="4" fill="#222"/>' +
        '<path d="M50 96h60q-6 22-30 22T50 96z" fill="#5a1010" stroke="' + d + '" stroke-width="3"/>' +
        '<path d="M56 96l5 8 5-8 5 8 5-8 5 8 5-8 5 8 5-8 5 8 5-8" fill="#fff" stroke="' + d + '" stroke-width="1.5"/>';
    } }
  ];
  var CROWN = '<path d="M52 44l8-24 12 16 8-22 8 22 12-16 8 24z" fill="#f5c400" stroke="#7a5d00" stroke-width="3" stroke-linejoin="round"/>';

  // 每一課有自己的魔王；選多課或「全部」時是「單字大魔王」
  function bossFor(book, lessons, sel) {
    var big = sel.length !== 1 || sel[0] === ALL;
    var i = big ? (book ? CONFIG.TABS.indexOf(book.name) + 7 : 7) : Math.max(0, lessons.indexOf(sel[0]));
    var type = BOSS_TYPES[i % BOSS_TYPES.length], col = BOSS_COLORS[(i * 3 + (big ? 1 : 0)) % BOSS_COLORS.length];
    var name = big ? '單字大魔王・' + type.name : type.name;
    var svg = '<svg viewBox="0 0 160 160" aria-hidden="true"><ellipse cx="80" cy="148" rx="52" ry="8" fill="rgba(0,0,0,.28)"/>' +
      type.draw(col[0], col[1]) + (big ? CROWN : '') + '</svg>';
    return { name: name, svg: svg, big: big };
  }

  var PROJ = {
    chalk: '<svg viewBox="0 0 60 20"><rect x="2" y="5" width="56" height="10" rx="5" fill="#fff" stroke="#cfd6dd" stroke-width="2"/></svg>',
    star: '<svg viewBox="0 0 40 40"><path d="M20 2l5 12 13 1-10 8 3 13-11-7-11 7 3-13L2 15l13-1z" fill="#f5e27a" stroke="#6c4bb6" stroke-width="2"/></svg>',
    shuriken: '<svg viewBox="0 0 40 40"><path d="M20 2l5 13 13 5-13 5-5 13-5-13L2 20l13-5z" fill="#f5c400" stroke="#7a5d00" stroke-width="2"/><circle cx="20" cy="20" r="4" fill="#fff"/></svg>',
    beam: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" fill="#f49ac1" stroke="#fff" stroke-width="4"/><circle cx="20" cy="20" r="7" fill="#fff"/></svg>'
  };

  /* ================= 音效（Web Audio，不用外部音檔） ================= */
  // 念單字時音效暫停（paused），念完再恢復；busyUntil 記錄目前的音效什麼時候播完
  var Snd = {
    ctx: null, out: null, paused: false, busyUntil: 0,
    ensure: function () {
      if (!bset.sound) return null;
      if (!this.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { this.ctx = new AC(); this.out = this.ctx.createGain(); this.out.connect(this.ctx.destination); } catch (e) { this.ctx = null; return null; }
      }
      if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) { /* 忽略 */ } }
      return this.ctx;
    },
    // 還要多久才播完（毫秒）
    busyMs: function () { return Math.max(0, this.busyUntil - Date.now()); },
    mark: function (sec) { this.busyUntil = Math.max(this.busyUntil, Date.now() + sec * 1000); },
    pause: function () {
      this.paused = true;
      if (this.out && this.ctx) { try { this.out.gain.cancelScheduledValues(this.ctx.currentTime); this.out.gain.setValueAtTime(0, this.ctx.currentTime); } catch (e) { /* 忽略 */ } }
    },
    resume: function () {
      this.paused = false;
      if (this.out && this.ctx) { try { this.out.gain.cancelScheduledValues(this.ctx.currentTime); this.out.gain.setValueAtTime(1, this.ctx.currentTime); } catch (e) { /* 忽略 */ } }
    },
    tone: function (f1, f2, dur, type, vol, delay) {
      var c = this.ensure(); if (!c) return;
      var t = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f1, t);
      if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.out);
      o.start(t); o.stop(t + dur + 0.02);
      this.mark((delay || 0) + dur + 0.05);
    },
    noise: function (dur, vol, freq, delay) {
      var c = this.ensure(); if (!c) return;
      var t = c.currentTime + (delay || 0), len = Math.floor(c.sampleRate * dur);
      var buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      src.buffer = buf; f.type = 'lowpass'; f.frequency.value = freq || 1200;
      g.gain.value = vol || 0.3;
      src.connect(f); f.connect(g); g.connect(this.out);
      src.start(t);
      this.mark((delay || 0) + dur + 0.05);
    },
    play: function (name, level) {
      if (!bset.sound || this.paused) return;
      level = Math.min(level || 1, 8);
      var self = this;
      ({
        attack: function () { self.tone(500 + level * 60, 1200 + level * 120, 0.12, 'triangle', 0.15); },
        hit: function () {
          self.noise(0.18 + level * 0.02, 0.25 + level * 0.03, 900 + level * 250);
          self.tone(260, 70, 0.2 + level * 0.02, 'square', 0.12 + level * 0.01);
          if (level >= 3) self.tone(880, 1760, 0.15, 'sine', 0.1, 0.05);
        },
        hurt: function () { self.noise(0.25, 0.25, 500); self.tone(200, 70, 0.3, 'sawtooth', 0.12); },
        wrong: function () { self.tone(220, 150, 0.25, 'sawtooth', 0.08); },
        tick: function () { self.tone(1000, 1000, 0.05, 'square', 0.05); },
        win: function () { [523, 659, 784, 1047].forEach(function (f, i) { self.tone(f, f, 0.25, 'triangle', 0.18, i * 0.13); }); },
        lose: function () { [392, 330, 262, 196].forEach(function (f, i) { self.tone(f, f * 0.97, 0.3, 'triangle', 0.15, i * 0.18); }); },
        start: function () { [392, 523, 659].forEach(function (f, i) { self.tone(f, f, 0.14, 'square', 0.08, i * 0.09); }); }
      })[name]();
    }
  };

  /* ================= 電腦語音 ================= */
  // 聲音清單在 voices.js，和朗讀頁面共用同一個設定（enReadingPractice.settings.v1 的 voiceURI）
  function readSettings() { return loadJSON(READ_SET_KEY, {}) || {}; }
  function pickVoice() { return HAS_TTS ? EnVoices.pick(readSettings().voiceURI || '') : null; }

  // 念單字：先等音效播完（最多等 0.8 秒），cancel() 之後至少隔 0.1 秒再 speak()，避免開頭被吃掉；
  // 念的時候音效暫停，念完（或逾時）再恢復。回傳 Promise，念完才 resolve。
  var Speech = { token: 0, timer: 0, guard: 0, done: null };
  function stopSpeech() {
    Speech.token++;
    clearTimeout(Speech.timer); clearTimeout(Speech.guard);
    if (HAS_TTS) { try { speechSynthesis.cancel(); } catch (e) { /* 忽略 */ } }
    Snd.resume();
    if (Speech.done) { var d = Speech.done; Speech.done = null; d(); }
  }
  function say(text) {
    stopSpeech();
    if (!HAS_TTS || !text) return Promise.resolve();
    var my = Speech.token;
    return new Promise(function (resolve) {
      Speech.done = resolve;
      var waitMs = Math.max(CONFIG.SPEAK_AFTER_CANCEL_MS || 100, Math.min(800, Snd.busyMs()));
      Speech.timer = setTimeout(function () {
        if (my !== Speech.token) return;
        Snd.pause();
        var u = new SpeechSynthesisUtterance(text), v = pickVoice();
        if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
        u.rate = CONFIG.WORD_RATE || 0.8;
        var finish = function () {
          if (my !== Speech.token) return;
          clearTimeout(Speech.guard);
          Snd.resume();
          if (Speech.done === resolve) Speech.done = null;
          resolve();
        };
        u.onend = finish; u.onerror = finish;
        // 有些瀏覽器不會觸發 onend：最多等這麼久就恢復音效
        Speech.guard = setTimeout(finish, 2500 + text.length * 150);
        try { speechSynthesis.speak(u); } catch (e) { finish(); }
      }, waitMs);
    });
  }

  // 選課畫面的「念單字的聲音」：和朗讀頁面共用同一個設定
  function fillVoiceSelect() {
    var sel = $('#voiceSelect'), row = $('#voiceRow');
    if (!HAS_TTS) { row.hidden = true; return; }
    var voices = EnVoices.list(), want = readSettings().voiceURI || '';
    sel.innerHTML = EnVoices.optionsHtml(voices, '');
    sel.value = voices.some(function (v) { return v.voiceURI === want; }) ? want : '';
  }
  function setupVoices() {
    fillVoiceSelect();
    if (!HAS_TTS) return;
    if (speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', fillVoiceSelect);
    else speechSynthesis.onvoiceschanged = fillVoiceSelect;
    setTimeout(fillVoiceSelect, 600);
    setTimeout(fillVoiceSelect, 2000);
    $('#voiceSelect').addEventListener('change', function (e) {
      var st = readSettings();
      st.voiceURI = e.target.value;
      saveJSON(READ_SET_KEY, st);
      say('Hello! Let\'s play.');
    });
    $('#voiceTest').addEventListener('click', function () {
      var w = selectedWords()[0];
      say(w ? w.en : 'Hello! Let\'s play.');
    });
  }

  /* ================= 選課畫面 ================= */
  function currentBoss() { return bossFor(state.book, state.lessons, state.sel); }

  function selectedWords(src) {
    if (!state.book) return [];
    var all = state.sel[0] === ALL;
    return (src || state.book.words).filter(function (w) {
      return (all || state.sel.indexOf(w.lesson) >= 0) && (!bset.mustOnly || w.must);
    });
  }

  function recordKey() {
    var sel = state.sel[0] === ALL ? '全部' : state.sel.slice().sort(naturalSort).join('+');
    return state.sheetId + '|' + state.book.name + '|' + sel + (bset.mustOnly ? '|必背' : '') + (bset.easy ? '|輕鬆' : '');
  }

  function selLabel() {
    if (state.sel[0] === ALL) return '全部';
    return state.sel.slice().sort(naturalSort).join('、');
  }

  // 畫面上顯示的冊別（加上課本版本）；紀錄、網址還是用原本的冊別名稱
  function bookLabel(name) { return SheetLoader.bookLabel(name, state.versions); }

  function updateTitle(where) {
    document.title = '單字對戰' + (where ? '｜' + where : '');
    $('#where').textContent = where || '';
  }

  function backUrl() {
    var u = new URL('index.html', location.href);
    if (rawSheet) u.searchParams.set('sheet', state.sheetId);
    if (state.book) u.searchParams.set('tab', state.book.name);
    return u.pathname.split('/').pop() + u.search;
  }

  function selectBook(book) {
    state.book = book;
    var seen = {};
    state.lessons = [];
    book.words.forEach(function (w) { if (!seen[w.lesson]) { seen[w.lesson] = 1; state.lessons.push(w.lesson); } });
    state.lessons.sort(naturalSort);
    state.sel = [ALL];
    bset.lastBook[state.sheetId] = book.name;
    saveJSON(BSET_KEY, bset);
    renderSetup();
  }

  function renderSetup() {
    var books = $('#bookPick');
    books.innerHTML = state.books.map(function (b) {
      return '<button type="button" class="book" data-book="' + esc(b.name) + '" aria-pressed="' + (b === state.book) + '">' + esc(bookLabel(b.name)) + '</button>';
    }).join('');
    var chips = '<button type="button" class="chip-l" data-lesson="' + ALL + '" aria-pressed="' + (state.sel[0] === ALL) + '">全部</button>';
    chips += state.lessons.map(function (l) {
      return '<button type="button" class="chip-l" data-lesson="' + esc(l) + '" aria-pressed="' + (state.sel.indexOf(l) >= 0) + '">' + esc(lessonLabel(l)) + '</button>';
    }).join('');
    $('#lessonPick').innerHTML = chips;
    $('#mustOnly').checked = !!bset.mustOnly;
    $('#easyMode').checked = !!bset.easy;
    $('#heroPick').innerHTML = HERO_ORDER.map(function (k) {
      var h = HEROES[k];
      return '<button type="button" class="hero-card" data-hero="' + k + '" aria-pressed="' + (bset.hero === k) + '">' +
        '<span class="hero-img">' + h.svg + '</span><b>' + h.name + '</b><small>' + h.desc + '</small></button>';
    }).join('');
    var boss = currentBoss();
    $('#bossPreview').innerHTML = '<span class="boss-img">' + boss.svg + '</span><span><small>' + (boss.big ? '這次的對手' : esc(lessonLabel(state.sel[0])) + '的魔王') + '</small><b>' + esc(boss.name) + '</b></span>';
    var words = selectedWords();
    var info = $('#wordCount');
    if (!words.length) {
      info.innerHTML = Icons.svg('warn') + (bset.mustOnly ? ' 選的課次裡沒有標「必背」的單字，請取消「只練必背」或換一課。' : ' 選的課次裡沒有單字。');
      info.className = 'word-count warn';
    } else {
      info.innerHTML = Icons.svg('books') + ' 共 ' + words.length + ' 個單字' + (bset.mustOnly ? '（只練必背）' : '');
      info.className = 'word-count';
    }
    $('#startBtn').disabled = !words.length;
    var rec = store.best[recordKey()];
    $('#bestInfo').innerHTML = rec ? Icons.svg('medal') + ' 你的最快紀錄：<b>' + fmtTime(rec.ms) + '</b>（最高連擊 ' + rec.combo + '）' : '還沒有紀錄，打倒魔王就會留下你的最快紀錄！';
    updateTitle(bookLabel(state.book.name) + ' ' + selLabel());
    $('#backLink').href = backUrl();
  }

  function bindSetup() {
    $('#bookPick').addEventListener('click', function (e) {
      var b = e.target.closest('.book'); if (!b) return;
      var book = state.books.filter(function (x) { return x.name === b.getAttribute('data-book'); })[0];
      if (book && book !== state.book) selectBook(book);
    });
    $('#lessonPick').addEventListener('click', function (e) {
      var b = e.target.closest('.chip-l'); if (!b) return;
      var l = b.getAttribute('data-lesson');
      if (l === ALL) state.sel = [ALL];
      else {
        var s = state.sel[0] === ALL ? [] : state.sel.slice(), k = s.indexOf(l);
        if (k >= 0) s.splice(k, 1); else s.push(l);
        state.sel = s.length ? s : [ALL];
      }
      renderSetup();
    });
    $('#mustOnly').addEventListener('change', function (e) { bset.mustOnly = e.target.checked; saveJSON(BSET_KEY, bset); renderSetup(); });
    $('#easyMode').addEventListener('change', function (e) { bset.easy = e.target.checked; saveJSON(BSET_KEY, bset); renderSetup(); });
    $('#heroPick').addEventListener('click', function (e) {
      var b = e.target.closest('.hero-card'); if (!b) return;
      bset.hero = b.getAttribute('data-hero'); saveJSON(BSET_KEY, bset);
      $all('.hero-card').forEach(function (c) { c.setAttribute('aria-pressed', String(c === b)); });
      Snd.play('attack', 1);
    });
    $('#startBtn').addEventListener('click', function () {
      startBattle(selectedWords(), false);
      if (inBattle()) showFsHint();
    });
  }

  /* ================= 對戰 ================= */
  // 對戰時整頁「釘住」（body 變成 position: fixed 的容器），高度跟著實際看得到的高度（visualViewport）走
  function inBattle() { return document.body.classList.contains('in-battle'); }
  function fitHeight() {
    var vv = window.visualViewport;
    var h = vv ? Math.round(vv.height * (vv.scale || 1)) : window.innerHeight;
    document.documentElement.style.setProperty('--app-h', (h || window.innerHeight) + 'px');
  }
  // 對戰中頁面被捲動了（例如安卓 Chrome 網址列收起一半），就捲回原位並重新排版
  function unscroll() {
    if (!inBattle()) return false;
    var se = document.scrollingElement || document.documentElement;
    if (window.scrollY || window.scrollX || se.scrollTop || document.body.scrollTop) {
      window.scrollTo(0, 0); se.scrollTop = 0; document.body.scrollTop = 0;
      return true;
    }
    return false;
  }

  /* ---------- 畫面不夠高時自動精簡（fit-1：戰鬥區只剩血條和小頭像；fit-2：字變小；fit-3：再更小） ---------- */
  var fitLevel = 0;
  function setFit(level) {
    fitLevel = level;
    for (var i = 1; i <= 3; i++) document.body.classList.toggle('fit-' + i, level >= i);
  }
  function tooTall() {
    var b = $('#battle');
    return b.scrollHeight > b.clientHeight + 1;
  }
  // reset＝畫面大小變了，重新從頭判斷；否則只會更精簡，不會在題目之間忽大忽小
  function autoFit(reset) {
    document.body.classList.toggle('compact', !!bset.compact);
    clearSpriteSize();
    if (!document.body.classList.contains('in-battle')) { setFit(0); return; }
    var min = bset.compact ? 2 : 0, lv = reset ? min : Math.max(min, fitLevel);
    setFit(lv);
    // 戰鬥區被擠得太扁（角色看不清楚）也改用小頭像
    if (lv === 0 && (tooTall() || $('#arena').clientHeight < 150)) setFit(lv = 1);
    while (lv < 3 && tooTall()) setFit(++lv);
    if (lv === 0) fixSpriteSize();
  }

  // 保險：舊版瀏覽器算不出「百分比高度」時，角色會縮得很小（或變成預設的 300×150）。
  // 量出戰鬥區裡實際可以放角色的空間，角色明顯比這個小，就直接用像素指定大小。
  function clearSpriteSize() {
    $all('#heroSprite, #bossSprite').forEach(function (box) {
      box.style.height = ''; box.style.flex = '';
      var svg = box.querySelector('svg');
      if (svg) { svg.style.width = ''; svg.style.height = ''; }
    });
  }
  function fixSpriteSize() {
    $all('#heroSprite, #bossSprite').forEach(function (box) {
      var svg = box.querySelector('svg'), fighter = box.parentNode, hp = fighter && fighter.querySelector('.hp');
      if (!svg || !hp) return;
      var maxW = parseFloat(getComputedStyle(box).maxWidth) || 9999;
      var w = Math.min(fighter.clientWidth, maxW), h = fighter.clientHeight - hp.offsetHeight - 4;
      if (w < 20 || h < 20) return;
      var r = svg.getBoundingClientRect();
      if (r.height >= h * 0.8 || r.width >= w * 0.8) return;   // 正常
      box.style.flex = '0 0 auto';
      box.style.height = h + 'px';
      svg.style.width = w + 'px';
      svg.style.height = h + 'px';
      document.documentElement.classList.add('sprite-fixed');
    });
  }

  // 舊版 Chrome（84 以前）flex 版面不支援 gap：加上 no-flexgap，讓 CSS 改用 margin
  (function () {
    try {
      var d = document.createElement('div');
      d.style.display = 'flex'; d.style.flexDirection = 'column'; d.style.rowGap = '1px'; d.style.position = 'absolute';
      d.appendChild(document.createElement('div')); d.appendChild(document.createElement('div'));
      document.body.appendChild(d);
      var ok = d.scrollHeight === 1;
      d.parentNode.removeChild(d);
      if (!ok) document.documentElement.classList.add('no-flexgap');
    } catch (e) { /* 忽略 */ }
  })();
  var resizeTimer = 0;
  function onResize() {
    unscroll();
    fitHeight();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { unscroll(); fitHeight(); autoFit(true); if (!$('#infoPanel').hidden) renderInfo(); }, 60);
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('scroll', function () { if (unscroll()) onResize(); }, { passive: true });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', onResize);
    window.visualViewport.addEventListener('scroll', function () { if (unscroll()) onResize(); });
  }
  // 對戰畫面不讓手指滑動移動頁面（可以捲動的面板，例如 ⓘ 畫面資訊，不擋）
  document.addEventListener('touchmove', function (e) {
    if (!inBattle() || e.target.closest && e.target.closest('.scrollable')) return;
    if (e.cancelable) e.preventDefault();
  }, { passive: false });

  /* ---------- 縮小畫面、全螢幕 ---------- */
  function applyCompact() {
    var b = $('#compactBtn');
    b.setAttribute('aria-pressed', String(!!bset.compact));
    b.title = bset.compact ? '恢復大小' : '縮小畫面';
    b.innerHTML = Icons.svg(bset.compact ? 'expand' : 'shrink') + '<span class="lbl">&nbsp;' + (bset.compact ? '恢復大小' : '縮小畫面') + '</span>';
    autoFit(true);
  }
  var FS_OK = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function applyFs() {
    var b = $('#fsBtn'), on = !!fsElement();
    b.hidden = !FS_OK;
    b.title = on ? '結束全螢幕' : '全螢幕';
    b.innerHTML = Icons.svg(on ? 'exitfull' : 'fullscreen') + '<span class="lbl">&nbsp;' + (on ? '結束全螢幕' : '全螢幕') + '</span>';
  }
  function toggleFs() {
    var d = document, el = d.documentElement;
    try {
      var p = fsElement() ? (d.exitFullscreen || d.webkitExitFullscreen).call(d)
        : (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 瀏覽器不讓全螢幕就算了 */ }
  }

  // 開始對戰時提示「建議先按全螢幕」（支援全螢幕、還沒全螢幕、沒按過「不再提示」）
  var fsHintTimer = 0;
  function showFsHint() {
    if (!FS_OK || fsElement() || bset.fsHintOff) return;
    var box = $('#fsHint'), head = $('.battle-head');
    box.style.top = Math.round(head.getBoundingClientRect().bottom + 6) + 'px';
    box.hidden = false;
    clearTimeout(fsHintTimer);
    fsHintTimer = setTimeout(hideFsHint, 12000);
  }
  function hideFsHint() { clearTimeout(fsHintTimer); var b = $('#fsHint'); if (b) b.hidden = true; }

  /* ---------- 畫面資訊（給老師拍照回報） ---------- */
  function renderInfo() {
    var vv = window.visualViewport, de = document.documentElement, r = function (n) { return Math.round(n * 100) / 100; };
    var rows = [
      ['視窗', window.innerWidth + ' × ' + window.innerHeight],
      ['網頁可用', de.clientWidth + ' × ' + de.clientHeight],
      ['visualViewport', vv ? r(vv.width) + ' × ' + r(vv.height) + '，scale ' + r(vv.scale) + '，位移 ' + r(vv.offsetLeft) + ', ' + r(vv.offsetTop) : '不支援'],
      ['devicePixelRatio', String(r(window.devicePixelRatio || 1))],
      ['螢幕', screen.width + ' × ' + screen.height + (screen.orientation ? '（' + screen.orientation.type + '）' : '')],
      ['觸控點數', String(navigator.maxTouchPoints || 0)],
      ['縮小畫面', (bset.compact ? '開' : '關') + '，自動精簡等級 ' + fitLevel],
      ['全螢幕', fsElement() ? '是' : (FS_OK ? '否' : '不支援')],
      ['捲動位置', String(Math.round(window.scrollY))],
      ['時間', new Date().toLocaleString('zh-TW')],
      ['userAgent', navigator.userAgent]
    ];
    $('#infoList').innerHTML = rows.map(function (x) { return '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('');
  }
  function openInfo() { renderInfo(); $('#infoPanel').hidden = false; $('#infoClose').focus(); }
  function closeInfo() { $('#infoPanel').hidden = true; }
  function infoOpen() { return !$('#infoPanel').hidden; }

  var g = null;

  function show(id) {
    ['setup', 'battle', 'result', 'loading'].forEach(function (s) { $('#' + s).hidden = s !== id; });
    // 對戰畫面剛好一個螢幕高、不捲動
    document.body.classList.toggle('in-battle', id === 'battle');
    document.documentElement.classList.toggle('in-battle', id === 'battle');
    if (id !== 'battle') hideFsHint();
    fitHeight();
    autoFit(true);
    window.scrollTo(0, 0);
  }

  function startBattle(words, review) {
    if (!words.length) return;
    Snd.ensure();
    if (HAS_TTS) { try { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* iPhone 要先喚醒語音 */ } }
    var hero = HEROES[bset.hero] || HEROES.knight, boss = currentBoss();
    var bossMax = Math.max(50, Math.min(CONFIG.BOSS_HP, words.length * 12));
    g = {
      words: words, review: review, queue: [], last: null, hero: hero, boss: boss,
      heroHp: CONFIG.HERO_HP, heroMax: CONFIG.HERO_HP, bossHp: bossMax, bossMax: bossMax,
      combo: 0, maxCombo: 0, correct: 0, total: 0, qIndex: 0, wrong: [], wrongMap: {},
      start: performance.now(), q: null, locked: true, over: false, timer: null
    };
    $('#heroSprite').innerHTML = hero.svg;
    $('#bossSprite').innerHTML = boss.svg;
    $all('#heroSprite svg, #bossSprite svg').forEach(function (s) { s.setAttribute('preserveAspectRatio', 'xMidYMax meet'); });
    $('#heroName').textContent = hero.name;
    $('#bossName').textContent = boss.name;
    $('#heroSprite').className = 'sprite hero';
    $('#bossSprite').className = 'sprite boss' + (boss.big ? ' big' : '');
    $('#timerBar').hidden = !!bset.easy;
    $('#combo').textContent = '';
    $('#quitBtn').innerHTML = Icons.svg('flag') + ' 離開';
    $('#quitBtn').classList.remove('confirm');
    updateBars();
    show('battle');
    updateTitle(bookLabel(state.book.name) + ' ' + selLabel() + (review ? ' 複習' : ''));
    Snd.play('start');
    banner(Icons.svg('sword') + ' 戰鬥開始！', 'start');
    setTimeout(function () { if (g && !g.over) nextQuestion(); }, 900);
  }

  function updateBars() {
    var hp = Math.max(0, g.heroHp), bp = Math.max(0, g.bossHp);
    $('#heroHp').style.width = (hp / g.heroMax * 100) + '%';
    $('#bossHp').style.width = (bp / g.bossMax * 100) + '%';
    $('#heroHpNum').textContent = hp + ' / ' + g.heroMax;
    $('#bossHpNum').textContent = bp + ' / ' + g.bossMax;
    $('#heroHp').classList.toggle('low', hp / g.heroMax <= 0.3);
  }

  function nextWord() {
    if (!g.queue.length) {
      var q = shuffle(g.words);
      if (q.length > 1 && q[0] === g.last) q.push(q.shift());
      g.queue = q;
    }
    var w = g.queue.shift();
    g.last = w;
    return w;
  }

  // 備註寫「認識字彙」的單字只要認得，不出拼字題
  function recognizeOnly(w) { return /認識字彙/.test(w.note || ''); }
  // 拼字題只挖「連續 3 個以上英文字母」裡的字母（不挖點、撇號、空格，a.m. 這種就不出拼字題）
  function spellSlots(en) {
    var out = [], re = /[a-z]{3,}/gi, m;
    while ((m = re.exec(en))) for (var i = 0; i < m[0].length; i++) out.push(m.index + i);
    return out;
  }
  function spellable(w) { return !recognizeOnly(w) && spellSlots(w.en).length > 0; }

  // 題型由簡單到難：看英文選中文 → 看中文選英文 → 聽發音選中文；連擊 3 次以上才出拼字題
  function pickType(w) {
    var c = [['en2zh', 3]];
    if (g.qIndex >= 2) c.push(['zh2en', 2]);
    if (g.qIndex >= 4 && HAS_TTS) c.push(['listen', 2]);
    if (g.combo >= 3 && spellable(w)) c.push(['spell', 3]);
    var total = c.reduce(function (s, x) { return s + x[1]; }, 0), r = Math.random() * total;
    for (var i = 0; i < c.length; i++) { r -= c[i][1]; if (r < 0) return c[i][0]; }
    return 'en2zh';
  }

  function norm(s) { return String(s).trim().toLowerCase(); }

  // ---- 選項不能「太像」 ----
  // 英文互相包含（worry／worry about、friendly／be friendly to）或中文意思幾乎一樣的單字，不會同時當選項
  function enTokens(s) {
    return norm(s).split(/\s+/).map(function (t) { return t.replace(/^[^a-z]+|[^a-z]+$/g, ''); }).filter(Boolean);
  }
  function tokEq(a, b) { return a === b || a + 's' === b || b + 's' === a || a + 'es' === b || b + 'es' === a; }
  function enContains(a, b) {            // 短的每個字依序出現在長的裡面
    var A = enTokens(a), B = enTokens(b);
    if (!A.length || !B.length) return false;
    if (A.length > B.length) { var t = A; A = B; B = t; }
    var i = 0;
    for (var j = 0; j < B.length && i < A.length; j++) if (tokEq(A[i], B[j])) i++;
    return i === A.length;
  }
  var ZH_FILLER = /一下|一個|[去在的地用對很了著把]/g;
  function zhMeanings(s) {
    var raw = String(s || ''), body = raw.replace(/（[^）]*）|\([^)]*\)/g, '');
    if (!body.trim()) body = raw;
    return body.split(/[；;，,、／\/]/).map(function (m) {
      return m.replace(/……|…|\.{2,}|[\s～~]/g, '');
    }).filter(Boolean);
  }
  function isSubseq(a, b) { var i = 0; for (var j = 0; j < b.length && i < a.length; j++) if (a[i] === b[j]) i++; return i === a.length; }
  var SAME_GROUPS = (CONFIG.BATTLE_SAME_MEANING || []).map(function (g) { return g.map(function (x) { return String(x).replace(/……|…|\s/g, ''); }); });
  function sameGroup(m, k) {
    return SAME_GROUPS.some(function (g) { return g.indexOf(m) >= 0 && g.indexOf(k) >= 0; });
  }
  // 2＝一定不能同時出現；1＝最好不要（選項不夠時才放寬）；0＝沒問題
  function closeness(a, b) {
    if (norm(a.en) === norm(b.en) || enContains(a.en, b.en)) return 2;
    var level = 0, A = zhMeanings(a.zh), B = zhMeanings(b.zh);
    A.forEach(function (m) {
      B.forEach(function (k) {
        if (m === k || sameGroup(m, k)) { level = 2; return; }
        var cm = m.replace(ZH_FILLER, ''), ck = k.replace(ZH_FILLER, '');
        if (cm && cm === ck) { level = 2; return; }
        var s = cm.length <= ck.length ? cm : ck, l = s === cm ? ck : cm;
        if (s.length >= 2 && isSubseq(s, l)) level = Math.max(level, 1);
      });
    });
    return level;
  }

  // 選項：優先挑同一課、同詞性的單字，而且彼此不能太像
  function distractors(w, field, n) {
    var pool = state.book.words.concat(g.words), seen = {}, out = [], chosen = [w];
    seen[norm(w[field])] = 1;
    var tiers = [
      function (x) { return x.lesson === w.lesson && x.pos && x.pos === w.pos; },
      function (x) { return x.lesson === w.lesson; },
      function (x) { return x.pos && x.pos === w.pos; },
      function () { return true; }
    ];
    // 先挑完全不像的；不夠才放寬「有點像」；單字真的太少才什麼都用
    [1, 2, 3].forEach(function (limit) {
      tiers.forEach(function (t) {
        shuffle(pool.filter(t)).forEach(function (x) {
          if (out.length >= n) return;
          var v = norm(x[field]);
          if (!v || seen[v]) return;
          if (chosen.some(function (c) { return closeness(c, x) >= limit; })) return;
          seen[v] = 1; chosen.push(x); out.push(x[field]);
        });
      });
    });
    return out;
  }

  var VOWELS = 'aeiou', CONS = 'bcdfghklmnprstvwy';
  function makeSpell(w) {
    var en = w.en, cand = spellSlots(en);
    var vowelCand = cand.filter(function (i) { return VOWELS.indexOf(en[i].toLowerCase()) >= 0; });
    var from = vowelCand.length && Math.random() < 0.6 ? vowelCand : cand;  // 多半挖空母音，比較簡單
    var pick = from[rand(from.length)];
    var letter = en[pick].toLowerCase();
    var shown = esc(en.slice(0, pick)) + '<span class="blank">?</span>' + esc(en.slice(pick + 1));
    var group = VOWELS.indexOf(letter) >= 0 ? VOWELS : CONS;
    var opts = shuffle(group.split('').filter(function (c) { return c !== letter; })).slice(0, 3);
    return { shown: shown, answer: letter, options: shuffle(opts.concat(letter)) };
  }

  function nextQuestion() {
    if (!g || g.over) return;
    var w = nextWord(), type = pickType(w), q = { w: w, type: type };
    g.qIndex++;
    var box = $('#question');
    var pos = w.pos ? '<span class="pos">' + esc(w.pos) + '</span>' : '';
    if (type === 'spell') {
      var sp = makeSpell(w);
      q.answer = sp.answer; q.options = sp.options;
      box.innerHTML = '<p class="qtype">' + Icons.svg('letters') + ' 選出缺少的字母</p>' +
        '<div class="prompt"><span class="word spell" lang="en">' + sp.shown + '</span><button type="button" class="say-btn" aria-label="聽發音">' + Icons.svg('sound') + '</button>' +
        '<span class="hint">' + esc(w.zh) + ' ' + pos + '</span></div>';
    } else if (type === 'zh2en') {
      q.answer = w.en; q.options = shuffle(distractors(w, 'en', 3).concat(w.en));
      box.innerHTML = '<p class="qtype">' + Icons.svg('en') + ' 哪一個是這個意思？</p><div class="prompt"><span class="word zh">' + esc(w.zh) + '</span>' + pos + '</div>';
    } else if (type === 'listen') {
      q.answer = w.zh; q.options = shuffle(distractors(w, 'zh', 3).concat(w.zh));
      box.innerHTML = '<p class="qtype">' + Icons.svg('ear') + ' 聽發音，選出中文意思</p><div class="prompt listen"><button type="button" class="say-btn big" aria-label="再聽一次">' + Icons.svg('sound') + '</button><span class="replay-hint">點喇叭再聽一次</span></div>';
    } else {
      q.answer = w.zh; q.options = shuffle(distractors(w, 'zh', 3).concat(w.zh));
      box.innerHTML = '<p class="qtype">' + Icons.svg('book') + ' 這個單字是什麼意思？</p><div class="prompt"><span class="word" lang="en">' + esc(w.en) + '</span>' + pos +
        '<button type="button" class="say-btn" aria-label="聽發音">' + Icons.svg('sound') + '</button></div>';
    }
    $('#options').className = 'options' + (type === 'spell' ? ' letters' : '') + (type === 'zh2en' ? ' en' : '');
    $('#options').innerHTML = q.options.map(function (o, i) {
      return '<button type="button" class="opt" data-i="' + i + '"' + (type !== 'en2zh' && type !== 'listen' ? ' lang="en"' : '') + '>' + esc(o) + '</button>';
    }).join('');
    $('#reveal').hidden = true;
    g.q = q;
    g.locked = false;
    autoFit(false);
    $('#qCount').textContent = '第 ' + g.qIndex + ' 題';
    if (type === 'listen') say(w.en);
    startTimer(type === 'listen' ? CONFIG.BATTLE_SECONDS + CONFIG.BATTLE_LISTEN_BONUS_SECONDS : CONFIG.BATTLE_SECONDS);
  }

  /* ---------- 倒數計時（切到別的 App 時暫停） ---------- */
  function startTimer(sec) {
    stopTimer();
    if (bset.easy) return;
    var t = { total: sec * 1000, left: sec * 1000, at: performance.now(), raf: 0, lastTick: Math.ceil(sec) };
    g.timer = t;
    var fill = $('#timerFill');
    function frame(now) {
      if (g.timer !== t) return;
      if (!document.hidden && !infoOpen()) {
        t.left -= now - t.at;
        var s = Math.ceil(t.left / 1000);
        if (s < t.lastTick && s <= 3 && s > 0) Snd.play('tick');
        t.lastTick = s;
      }
      t.at = now;
      fill.style.width = Math.max(0, t.left / t.total * 100) + '%';
      fill.classList.toggle('hurry', t.left < 3000);
      if (t.left <= 0) { stopTimer(); answer(null); return; }
      t.raf = requestAnimationFrame(frame);
    }
    fill.style.width = '100%';
    t.raf = requestAnimationFrame(frame);
  }
  function stopTimer() { if (g && g.timer) { cancelAnimationFrame(g.timer.raf); g.timer = null; } }

  function damageFor(combo) { return Math.round(CONFIG.BASE_DAMAGE * Math.min(2.2, 1 + 0.2 * (combo - 1))); }

  function answer(btn) {
    if (!g || g.locked || g.over) return;
    g.locked = true;
    stopTimer();
    stopSpeech();   // 正在念單字就先停掉，讓出招音效出得來
    var q = g.q, w = q.w;
    var chosen = btn ? q.options[+btn.getAttribute('data-i')] : null;
    var ok = chosen !== null && norm(chosen) === norm(q.answer);
    g.total++;
    var right = $all('.opt').filter(function (b) { return norm(q.options[+b.getAttribute('data-i')]) === norm(q.answer); })[0];
    if (ok) {
      g.correct++;
      g.combo++;
      g.maxCombo = Math.max(g.maxCombo, g.combo);
      btn.classList.add('right');
      var dmg = damageFor(g.combo);
      heroAttack(dmg, g.combo).then(function () {
        if (g.bossHp <= 0) return finish(true);
        nextQuestion();
      });
    } else {
      g.combo = 0;
      $('#combo').textContent = '';
      if (btn) btn.classList.add('wrong');
      if (right) right.classList.add('right');
      $all('.opt').forEach(function (b) { b.disabled = true; });
      var r = $('#reveal');
      r.innerHTML = (btn ? '' : Icons.svg('clock') + ' 時間到！<br>') + '正確答案：<b lang="en">' + esc(w.en) + '</b> ' + (w.pos ? '<span class="pos">' + esc(w.pos) + '</span> ' : '') + esc(w.zh);
      r.hidden = false;
      if (!g.wrongMap[w.en + '|' + w.zh]) { g.wrongMap[w.en + '|' + w.zh] = 1; g.wrong.push(w); }
      // 答錯的字過兩題再出一次
      g.queue.splice(Math.min(2, g.queue.length), 0, w);
      Snd.play('wrong');
      bossAttack(CONFIG.BOSS_DAMAGE);
      // 音效（答錯、被打）播完才念正確答案；正確答案至少顯示 SHOW_ANSWER_SECONDS 秒，也等單字念完
      var cur = g, showMs = CONFIG.SHOW_ANSWER_SECONDS * 1000;
      var spoken = wait(300).then(function () { return g === cur && !cur.over ? say(w.en) : null; });
      Promise.all([wait(showMs), Promise.race([spoken, wait(showMs + 2500)])]).then(function () {
        if (g !== cur || g.over) return;
        if (g.heroHp <= 0) return finish(false);
        nextQuestion();
      });
    }
  }

  /* ---------- 動畫 ---------- */
  function center(el) {
    var a = $('#arena').getBoundingClientRect(), r = el.getBoundingClientRect();
    return { x: r.left - a.left + r.width / 2, y: r.top - a.top + r.height / 2, w: r.width, h: r.height };
  }

  function popText(text, at, cls) {
    var d = document.createElement('div');
    d.className = 'pop ' + (cls || '');
    d.textContent = text;
    d.style.left = at.x + 'px';
    d.style.top = (at.y - at.h * 0.3) + 'px';
    $('#arena').appendChild(d);
    setTimeout(function () { d.remove(); }, 1100);
  }

  function shake(level) {
    var a = $('#arena');
    a.classList.remove('shake-1', 'shake-2', 'shake-3');
    void a.offsetWidth;
    a.classList.add('shake-' + Math.min(3, level));
  }

  function restart(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

  function banner(text, cls) {
    var b = $('#banner');
    b.innerHTML = text;
    b.className = 'banner ' + (cls || '');
    b.hidden = false;
    restart(b, 'show');
    clearTimeout(banner.t);
    banner.t = setTimeout(function () { b.hidden = true; }, 1200);
  }

  function heroAttack(dmg, combo) {
    return new Promise(function (resolve) {
      var hero = $('#heroSprite'), boss = $('#bossSprite');
      restart(hero, 'atk');
      Snd.play('attack', combo);
      var from = center(hero), to = center(boss);
      var size = Math.min(140, 34 + combo * 10);
      var p = document.createElement('div');
      p.className = 'proj';
      p.innerHTML = PROJ[g.hero.proj];
      p.style.width = size + 'px';
      p.style.height = size + 'px';
      p.style.left = (from.x - size / 2) + 'px';
      p.style.top = (from.y - size / 2) + 'px';
      $('#arena').appendChild(p);
      var dx = to.x - from.x, dy = to.y - from.y, dur = 320;
      var spin = g.hero.proj === 'chalk' ? 0 : 540;
      var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (p.animate && !reduce) {
        p.animate([
          { transform: 'translate(0,0) rotate(0deg) scale(.6)', opacity: 1 },
          { transform: 'translate(' + dx + 'px,' + (dy - 30) + 'px) rotate(' + spin + 'deg) scale(1.1)', opacity: 1 }
        ], { duration: dur, easing: 'ease-in' });
      }
      setTimeout(function () {
        p.remove();
        g.bossHp = Math.max(0, g.bossHp - dmg);
        updateBars();
        restart(boss, 'hurt');
        Snd.play('hit', combo);
        shake(combo >= 6 ? 3 : combo >= 3 ? 2 : 1);
        popText('-' + dmg, to, 'dmg' + (combo >= 3 ? ' big' : ''));
        if (combo >= 2) {
          var c = $('#combo');
          c.textContent = combo + ' 連擊！';
          c.className = 'combo lv' + Math.min(4, Math.floor(combo / 2));
          restart(c, 'pulse');
        }
        if (combo >= 3) {
          var burst = document.createElement('div');
          burst.className = 'burst';
          var bs = Math.min(320, 90 + combo * 25);
          burst.style.width = burst.style.height = bs + 'px';
          burst.style.left = (to.x - bs / 2) + 'px';
          burst.style.top = (to.y - bs / 2) + 'px';
          $('#arena').appendChild(burst);
          setTimeout(function () { burst.remove(); }, 600);
        }
        setTimeout(resolve, 420);
      }, reduce ? 50 : dur);
    });
  }

  function bossAttack(dmg) {
    var hero = $('#heroSprite'), boss = $('#bossSprite');
    restart(boss, 'atk');
    setTimeout(function () {
      if (!g) return;
      g.heroHp = Math.max(0, g.heroHp - dmg);
      updateBars();
      restart(hero, 'hurt');
      Snd.play('hurt');
      shake(1);
      popText('-' + dmg, center(hero), 'ouch');
    }, 260);
  }

  /* ================= 結算 ================= */
  function finish(win) {
    if (!g || g.over) return;
    g.over = true;
    stopTimer();
    var ms = performance.now() - g.start;
    var hero = $('#heroSprite'), boss = $('#bossSprite');
    if (win) { boss.classList.add('defeated'); hero.classList.add('victory'); Snd.play('win'); banner(Icons.svg('party') + ' 打倒魔王了！', 'win'); }
    else { hero.classList.add('down'); Snd.play('lose'); banner(Icons.svg('dizzy') + ' 差一點點！', 'lose'); }
    var isNew = false, key = recordKey(), rec = store.best[key];
    if (win && !g.review) {
      if (!rec || ms < rec.ms) {
        isNew = true;
        store.best[key] = { ms: Math.round(ms), combo: g.maxCombo, correct: g.correct, total: g.total, date: new Date().toISOString().slice(0, 10) };
        saveJSON(BEST_KEY, store);
        rec = store.best[key];
      }
    }
    setTimeout(function () { renderResult(win, ms, isNew, rec); }, 1300);
  }

  function renderResult(win, ms, isNew, rec) {
    var r = $('#result');
    var head = win ? '<h2 class="win">' + Icons.svg('trophy') + ' 勝利！</h2><p>你打倒了「' + esc(g.boss.name) + '」！</p>'
      : '<h2 class="lose">' + Icons.svg('up') + ' 再接再厲！</h2><p>「' + esc(g.boss.name) + '」還剩 ' + g.bossHp + ' 滴血，再挑戰一次一定可以！</p>';
    var best = '';
    if (g.review) best = '<p class="best">' + Icons.svg('note') + ' 這是「只練錯的字」的複習，不記錄最快紀錄。</p>';
    else if (win && isNew) best = '<p class="best new">' + Icons.svg('party') + ' 新紀錄！你的最快紀錄：<b>' + fmtTime(rec.ms) + '</b></p>';
    else if (rec) best = '<p class="best">' + Icons.svg('medal') + ' 你的最快紀錄：<b>' + fmtTime(rec.ms) + '</b></p>';
    var wrong = g.wrong.length
      ? '<h3>' + Icons.svg('pin') + ' 要再練的單字（點一下聽發音）</h3><ul class="wrong-list">' + g.wrong.map(function (w, i) {
          return '<li><button type="button" class="say-word" data-i="' + i + '"><span class="ic-wrap">' + Icons.svg('sound') + '</span><b lang="en">' + esc(w.en) + '</b>' +
            (w.pos ? '<span class="pos">' + esc(w.pos) + '</span>' : '') + '<span class="zh">' + esc(w.zh) + '</span></button></li>';
        }).join('') + '</ul>'
      : '<p class="perfect">' + Icons.svg('sparkle') + ' 全部答對，沒有要再練的單字！</p>';
    r.innerHTML = '<div class="result-card">' + head +
      '<div class="stats"><div><span>答對</span><b>' + g.correct + ' / ' + g.total + '</b></div>' +
      '<div><span>最高連擊</span><b>' + g.maxCombo + '</b></div><div><span>用時</span><b>' + fmtTime(ms) + '</b></div></div>' +
      best + wrong +
      '<div class="result-actions">' +
        (g.wrong.length ? '<button type="button" class="big-btn" id="retryWrong">' + Icons.svg('target') + ' 只練錯的字再打一次</button>' : '') +
        '<button type="button" class="big-btn' + (g.wrong.length ? ' ghost' : '') + '" id="again">' + Icons.svg('repeat') + ' 再打一次</button>' +
        '<button type="button" class="big-btn ghost" id="toSetup">' + Icons.svg('books') + ' 換一課</button>' +
      '</div></div>';
    show('result');
    var last = g;
    $('#retryWrong') && $('#retryWrong').addEventListener('click', function () { startBattle(last.wrong.slice(), true); });
    $('#again').addEventListener('click', function () { startBattle(last.review ? last.words : selectedWords(), last.review); });
    $('#toSetup').addEventListener('click', function () { g = null; renderSetup(); show('setup'); });
    $all('.say-word', r).forEach(function (b) { b.addEventListener('click', function () { say(last.wrong[+b.getAttribute('data-i')].en); }); });
  }

  /* ================= 啟動 ================= */
  function applySound() {
    var b = $('#soundBtn');
    b.innerHTML = Icons.svg(bset.sound ? 'sound' : 'mute') + '<span class="lbl">&nbsp;' + (bset.sound ? '音效開' : '音效關') + '</span>';
    b.title = bset.sound ? '音效開' : '音效關';
    b.setAttribute('aria-pressed', String(!!bset.sound));
  }

  function bindBattle() {
    $('#options').addEventListener('click', function (e) { var b = e.target.closest('.opt'); if (b && !b.disabled) answer(b); });
    $('#question').addEventListener('click', function (e) { if (e.target.closest('.say-btn') && g && g.q) say(g.q.w.en); });
    $('#quitBtn').addEventListener('click', function () {
      var b = $('#quitBtn');
      if (!b.classList.contains('confirm')) { b.classList.add('confirm'); b.textContent = '再按一次離開'; return; }
      if (g) { g.over = true; stopTimer(); }
      stopSpeech();
      g = null;
      renderSetup();
      show('setup');
    });
    $('#soundBtn').addEventListener('click', function () {
      bset.sound = !bset.sound; saveJSON(BSET_KEY, bset); applySound();
      if (bset.sound) Snd.play('attack', 1);
    });
    $('#compactBtn').addEventListener('click', function () { bset.compact = !bset.compact; saveJSON(BSET_KEY, bset); applyCompact(); });
    $('#fsBtn').addEventListener('click', function () { hideFsHint(); toggleFs(); });
    $('#fsHintGo').addEventListener('click', function () { hideFsHint(); toggleFs(); });
    $('#fsHintClose').addEventListener('click', hideFsHint);
    $('#fsHintNever').addEventListener('click', function () { bset.fsHintOff = true; saveJSON(BSET_KEY, bset); hideFsHint(); });
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (ev) { document.addEventListener(ev, function () { applyFs(); onResize(); }); });
    $('#infoBtn').addEventListener('click', openInfo);
    $('#infoClose').addEventListener('click', closeInfo);
    $('#infoPanel').addEventListener('click', function (e) { if (e.target === e.currentTarget) closeInfo(); });
    // iPhone Safari 不一定遵守 touch-action，另外擋掉兩指縮放
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    document.addEventListener('keydown', function (e) {
      if (infoOpen()) { if (e.key === 'Escape') closeInfo(); return; }
      if ($('#battle').hidden || !g || g.locked) return;
      var n = { '1': 0, '2': 1, '3': 2, '4': 3 }[e.key];
      if (n !== undefined) { var b = $all('.opt')[n]; if (b) answer(b); }
    });
    if (HAS_TTS && speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', function () { /* 讓瀏覽器載入聲音清單 */ });
  }

  function start() {
    state.books.sort(bookOrder);
    var want = (params.get('tab') || '').trim();
    var book = state.books.filter(function (b) { return b.name === want; })[0] ||
      state.books.filter(function (b) { return b.name === bset.lastBook[state.sheetId]; })[0] ||
      state.books.filter(function (b) { return b.name === CONFIG.DEFAULT_TAB; })[0] || state.books[0];
    selectBook(book);
    var wantLesson = (params.get('lesson') || '').split(',').map(function (s) { return s.trim(); }).filter(function (l) { return state.lessons.indexOf(l) >= 0; });
    if (wantLesson.length) { state.sel = wantLesson; renderSetup(); }
    show('setup');
  }

  function init() {
    Icons.fill();
    applySound();
    applyCompact();
    applyFs();
    bindSetup();
    bindBattle();
    setupVoices();
    if (rawSheet && !sheetId) {
      useSample('網址裡的試算表代碼看不懂。');
      start();
      return;
    }
    var suffix = CONFIG.WORD_TAB_SUFFIX;
    SheetLoader.load(state.sheetId, {
      timeoutSeconds: CONFIG.FETCH_TIMEOUT_SECONDS,
      tabNames: CONFIG.TABS.map(function (t) { return t + suffix; }).concat([CONFIG.VERSION_TAB])
    }).then(function (res) {
      state.versions = SheetLoader.versions(res.tabs);
      res.tabs.forEach(function (t) {
        if (t.name.slice(-suffix.length) !== suffix || !t.csv) return;
        var words = parseWords(t.csv);
        if (words.length) state.books.push({ name: t.name.slice(0, -suffix.length) || t.name, words: words });
      });
      if (!state.books.length) useSample('試算表裡還沒有單字分頁（分頁名稱要像「八上' + suffix + '」，欄位有「課次、編號、單字、詞性、中文、必背、備註」）。');
      start();
    }, function (err) {
      useSample('讀不到試算表：' + esc(SheetLoader.errorMessage(err && err.code)));
      start();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  // 給自動測試用
  window.BattleQuiz = {
    _snd: Snd, _words: function () { return g && g.words; }, _pool: function () { return state.book.words; }, _q: function () { return g && g.q; },
    closeness: closeness, distractors: distractors, zhMeanings: zhMeanings, spellSlots: spellSlots, spellable: spellable, makeSpell: makeSpell };
})();
