/* ============================================================
 *  單字對戰（battle.html）主程式（一般不需要修改）
 *  設定請改 config.js 的「單字對戰」區塊
 *  單字從試算表的「冊別＋單字」分頁讀取，例如「八上單字」
 * ============================================================ */
(function () {
  'use strict';

  var BEST_KEY = 'enReadingPractice.battle.v1';           // 最快紀錄：{ best: { "試算表ID|冊別|課次…": { ms, combo, correct, total, date } } }
  var BSET_KEY = 'enReadingPractice.battle.settings.v1';  // 角色、音效、難度、只練必背、上次的冊別
  var HIDDEN_KEY = 'enReadingPractice.battle.hidden.v1';  // 隱藏魔王：{ books: { "試算表ID|冊別": { unlocked: { L5: 日期 }, badges: { L5: 日期 } } }, heroes: { guardian: {...} } }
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
  // 從首頁進來（from=home）：返回鍵回首頁（index.html 加 home=1，不收起入口）；沒有 from 時照原本回朗讀頁
  var fromHome = params.get('from') === 'home';
  var rawSheet = params.get('sheet');
  var sheetId = rawSheet ? SheetLoader.extractSheetId(rawSheet) : CONFIG.SHEET_ID;
  var bset = Object.assign({ hero: 'knight', sound: true, easy: false, mustOnly: false, compact: false, lastBook: {} }, loadJSON(BSET_KEY, {}));
  if (!bset.lastBook || typeof bset.lastBook !== 'object') bset.lastBook = {};

  // 難度：輕鬆（不計時）、一般（原本的玩法）、挑戰、極限（越打越快）。舊版的「輕鬆模式」勾選搬成「輕鬆」
  // tag 加在紀錄的 key 後面：一般不加（沿用舊紀錄），輕鬆是「|輕鬆」（和舊版相同）
  var DIFFS = {
    easy: { name: '輕鬆', tag: '|輕鬆' },
    normal: { name: '一般', tag: '' },
    hard: { name: '挑戰', tag: '|挑戰' },
    extreme: { name: '極限', tag: '|極限' }
  };
  var DIFF_ORDER = ['easy', 'normal', 'hard', 'extreme'];
  if (!DIFFS[bset.difficulty]) bset.difficulty = bset.easy ? 'easy' : 'normal';
  function cfgNum(v, d) { return typeof v === 'number' && v > 0 ? v : d; }
  function baseSeconds(d) {
    if (d === 'easy') return 0;
    if (d === 'hard') return cfgNum(CONFIG.BATTLE_SECONDS_HARD, 6);
    if (d === 'extreme') return cfgNum(CONFIG.BATTLE_SECONDS_EXTREME, 4);
    return CONFIG.BATTLE_SECONDS;
  }
  // 挑戰、極限：連擊每多 3 次少 0.5 秒（最少 2.5 秒）；答錯連擊歸零，就回到原本的秒數
  function speedSeconds(d, combo) {
    var base = baseSeconds(d);
    if (d !== 'hard' && d !== 'extreme') return base;
    var min = Math.min(base, cfgNum(CONFIG.BATTLE_MIN_SECONDS, 2.5));
    var step = Math.floor(combo / cfgNum(CONFIG.BATTLE_SPEEDUP_COMBO, 3)) * cfgNum(CONFIG.BATTLE_SPEEDUP_SECONDS, 0.5);
    return Math.max(min, Math.round((base - step) * 10) / 10);
  }
  function fmtSec(n) { return String(Math.round(n * 10) / 10); }
  // 課堂模式（網址 ?class=1）：紀錄存成「本班紀錄」，和學生自己手機上的個人紀錄分開；也不累積熟練度
  var CLASS_MODE = WordKit.CLASS_MODE;
  // 全站學習者（learner.js）：個人紀錄的 key；「我的學習」用原本的 key 和 bset.lastBook，其他學習者各自一份
  var LR = window.Learner || null;
  function pk(k) { return LR ? LR.key(k) : k; }
  function lastBookGet() { return LR && !LR.isDefault() ? LR.pref('battleBook', state.sheetId) : bset.lastBook[state.sheetId]; }
  function lastBookSet(name) {
    if (LR && !LR.isDefault()) { if (!CLASS_MODE) LR.setPref('battleBook', state.sheetId, name); return; }
    bset.lastBook[state.sheetId] = name; saveJSON(BSET_KEY, bset);
  }
  var classData = CLASS_MODE ? WordKit.classStore() : null;
  var store = CLASS_MODE ? (classData.battle || (classData.battle = { best: {} })) : loadJSON(pk(BEST_KEY), { best: {} });
  if (!store.best) store.best = {};
  // 存檔前先讀最新的：另一個分頁（同一位學習者）剛存的紀錄也留著，同一個範圍取比較快的
  function saveStore() {
    if (CLASS_MODE) { var cd = WordKit.classStore(); cd.battle = store; WordKit.saveClassStore(cd); return; }
    var disk = loadJSON(pk(BEST_KEY), null);
    if (disk && disk.best && typeof disk.best === 'object') {
      Object.keys(disk.best).forEach(function (k) {
        var d = disk.best[k], m = store.best[k];
        if (d && typeof d.ms === 'number' && (!m || !(m.ms <= d.ms))) store.best[k] = d;
      });
    }
    saveJSON(pk(BEST_KEY), store);
  }
  var REC_NAME = CLASS_MODE ? '本班紀錄' : '你的最快紀錄';

  // 隱藏魔王的解鎖和徽章：個人存在 HIDDEN_KEY，課堂模式存在 enReadingPractice.class.v1 的 hidden（分開）
  function loadHidden() {
    var h = CLASS_MODE ? (WordKit.classStore().hidden || {}) : loadJSON(pk(HIDDEN_KEY), {});
    if (!h || typeof h !== 'object') h = {};
    if (!h.books || typeof h.books !== 'object') h.books = {};
    if (!h.heroes || typeof h.heroes !== 'object') h.heroes = {};
    return h;
  }
  function saveHidden(h) {
    if (CLASS_MODE) { var cd = WordKit.classStore(); cd.hidden = h; WordKit.saveClassStore(cd); } else saveJSON(pk(HIDDEN_KEY), h);
  }
  var hiddenData = loadHidden();
  function bookHidden(create) {
    var k = state.sheetId + '|' + (state.book ? state.book.name : ''), b = hiddenData.books[k];
    if (!b && create) b = hiddenData.books[k] = {};
    b = b || {};
    if (!b.unlocked) b.unlocked = {};
    if (!b.badges) b.badges = {};
    return b;
  }
  function heroUnlocked(k) { return !!hiddenData.heroes[k]; }

  var state = {
    sheetId: sheetId, isDefault: sheetId === CONFIG.SHEET_ID, usingSample: false,
    books: [], book: null, lessons: [], sel: [ALL],
    versions: {}   // 課本版本 { 七上: '康軒' }（「版本設定」分頁，只用在畫面顯示）
  };

  /* ================= 讀取單字 ================= */
  // 讀單字分頁、選項規則等和「單字練習」共用，寫在 words.js
  var parseWords = WordKit.parseWords;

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
  // 網址指定的冊別、課次找不到：明確告訴學生，不默默換成別的範圍（選課畫面不會自動開始）
  function checkWanted(want) {
    if (state.usingSample || !state.book) return;
    var asked = (params.get('lesson') || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    var where = '「' + esc(bookLabel(state.book.name)) + '」', msg = [];
    if (want && state.book.name !== want) {
      msg.push('找不到「' + esc(want) + '」這一冊，先打開' + where + '。');
      if (asked.length) msg.push('請在下面重新選課。');
    } else {
      var bad = asked.filter(function (l) { return state.sel.indexOf(l) < 0; });
      if (bad.length) {
        msg.push('在' + where + '找不到' + bad.map(function (l) { return '「' + esc(lessonLabel(l)) + '」'; }).join('、') + '。');
        msg.push(state.sel[0] !== ALL ? '已經先選好找得到的課次。' : '目前選的是「全部」，請在下面重新選課。');
      }
    }
    if (msg.length) showNotice(Icons.svg('warn') + ' ' + msg.join('<br>'));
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
  // 收集一冊全部的徽章（打倒每一課的隱藏魔王）才會加入的角色
  HEROES.guardian = {
    name: '星光守護者', desc: '擲出星光盾牌', proj: 'badge', locked: true,
    svg: '<svg viewBox="0 0 120 150" aria-hidden="true">' + SHADOW +
      '<path d="M38 70L18 138h84L82 70z" fill="#3a1f7a" stroke="#1d0f40" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M30 120l6-6 4 8M88 112l4 7 5-5" stroke="#f5e27a" stroke-width="2" fill="none"/>' +
      '<rect x="44" y="118" width="12" height="22" rx="4" fill="#2c3e66"/><rect x="64" y="118" width="12" height="22" rx="4" fill="#2c3e66"/>' +
      '<rect x="38" y="74" width="44" height="50" rx="12" fill="#e8ecf5" stroke="#4a5577" stroke-width="3"/>' +
      '<path d="M38 104h44" stroke="#7b4fd6" stroke-width="5"/>' +
      '<path d="M60 80l3 6 6.5 1-4.8 4.5 1.2 6.5-5.9-3.2-5.9 3.2 1.2-6.5-4.8-4.5 6.5-1z" fill="#f5c400" stroke="#7a5d00" stroke-width="1.5"/>' +
      '<circle cx="60" cy="50" r="24" fill="#ffe0bd" stroke="#4a5577" stroke-width="3"/>' +
      '<path d="M34 50q0-30 26-30t26 30h-8q-2-14-18-14T42 50z" fill="#f5c400" stroke="#7a5d00" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M60 4l3.5 7.5 8 1-6 5.5 1.5 8-7-4-7 4 1.5-8-6-5.5 8-1z" fill="#fff" stroke="#7a5d00" stroke-width="2" stroke-linejoin="round"/>' +
      '<circle cx="51" cy="54" r="4" fill="#222"/><circle cx="69" cy="54" r="4" fill="#222"/>' +
      '<path d="M53 64q7 5 14 0" stroke="#222" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<path d="M8 82l18-6 18 6v16c0 12-9 20-18 24-9-4-18-12-18-24z" fill="#7b4fd6" stroke="#3a1f7a" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M26 86l3 6 6.5 1-4.8 4.5 1.2 6.5-5.9-3.2-5.9 3.2 1.2-6.5-4.8-4.5 6.5-1z" fill="#f5c400" stroke="#7a5d00" stroke-width="1.5"/></svg>'
  };
  var HERO_ORDER = ['knight', 'mage', 'ninja', 'robot'];
  // 還沒解鎖時只顯示黑色剪影（不透露長相）
  function silhouette(svg, col) {
    return svg.replace(/fill="#[0-9a-fA-F]{3,6}"/g, 'fill="' + col + '"').replace(/stroke="#[0-9a-fA-F]{3,6}"/g, 'stroke="' + col + '"');
  }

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

  /* ---------- 隱藏魔王（每一課一隻，6 種造型 × 深色配色，都是原創） ---------- */
  // 顏色：[身體, 深色邊框, 發光]
  var HIDDEN_COLORS = [['#3b2a6b', '#140a30', '#ff4fd8'], ['#1f3a5c', '#071526', '#4fe3ff'], ['#5c1a2b', '#22040c', '#ffb13b'],
    ['#1d4a3a', '#05190f', '#7dff9a'], ['#4a3a14', '#1c1404', '#ffe14f'], ['#2b2b3a', '#09090f', '#ff5a5a'], ['#3a1f4f', '#12061c', '#a8ff4f']];
  function aura(e) {
    var pts = [];
    for (var i = 0; i < 24; i++) {
      var a = Math.PI * 2 * i / 24, r = i % 2 ? 54 : 76;
      pts.push((80 + r * Math.cos(a)).toFixed(1) + ',' + (80 + r * Math.sin(a)).toFixed(1));
    }
    return '<polygon points="' + pts.join(' ') + '" fill="' + e + '" opacity=".22"/><circle cx="80" cy="80" r="50" fill="' + e + '" opacity=".16"/>';
  }
  var HIDDEN_TYPES = [
    { name: '暗影字典龍', draw: function (c, d, e) {
      return '<path d="M66 74L14 26l8 26-14 8 18 12-14 16 54 6z" fill="' + c + '" stroke="' + d + '" stroke-width="3" stroke-linejoin="round"/>' +
        '<path d="M94 74l52-48-8 26 14 8-18 12 14 16-54 6z" fill="' + c + '" stroke="' + d + '" stroke-width="3" stroke-linejoin="round"/>' +
        '<path d="M22 40l40 36M20 62l42 18M138 40L98 76M140 62L98 80" stroke="' + e + '" stroke-width="1.5" opacity=".7"/>' +
        '<path d="M44 98q36-16 72 0v42q-36-14-72 0z" fill="' + d + '" stroke="' + d + '" stroke-width="4"/>' +
        '<path d="M48 100q32-12 32 0v36q-16-10-32 0zM112 100q-32-12-32 0v36q16-10 32 0z" fill="#efe6d2" stroke="' + d + '" stroke-width="2"/>' +
        '<path d="M54 110h20M54 118h20M54 126h16M86 110h20M86 118h20M90 126h16" stroke="#8a7f6a" stroke-width="2"/>' +
        '<path d="M56 74q24-36 48 0 4 20-24 26-28-6-24-26z" fill="' + c + '" stroke="' + d + '" stroke-width="3" stroke-linejoin="round"/>' +
        '<path d="M62 60L48 30l22 18zM98 60l14-30-22 18z" fill="#d8d0ff" stroke="' + d + '" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<path d="M62 70l16 5-15 3zM98 70l-16 5 15 3z" fill="' + e + '"/>' +
        '<path d="M68 88q12 8 24 0" stroke="' + d + '" stroke-width="3" fill="none"/><path d="M71 89l3 6 3-5M83 90l3 5 3-6" fill="#fff"/>';
    } },
    { name: '黑洞墨水魔', draw: function (c, d, e) {
      return '<path d="M38 92q-26-4-26-30 10 14 26 12M122 92q26-4 26-30-10 14-26 12" fill="' + c + '" stroke="' + d + '" stroke-width="3"/>' +
        '<path d="M30 140q-6-40 14-66 10-40 36-44 26 4 36 44 20 26 14 66-10-10-20 0-10-12-20 0-10-12-20 0-10-12-20 0-10-10-20 0z" fill="' + c + '" stroke="' + d + '" stroke-width="4" stroke-linejoin="round"/>' +
        '<path d="M80 12q8 12 0 17-8-5 0-17zM62 22q7 9 1 14-7-3-1-14zM98 22q-7 9-1 14 7-3 1-14z" fill="' + c + '" stroke="' + e + '" stroke-width="2"/>' +
        '<circle cx="80" cy="106" r="20" fill="' + d + '"/>' +
        '<path d="M66 106a14 14 0 1 1 14 14 9 9 0 1 1-9-9 4 4 0 1 1 4 4" stroke="' + e + '" stroke-width="3" fill="none" stroke-linecap="round"/>' +
        '<path d="M56 62l16 4-16 6zM104 62l-16 4 16 6z" fill="' + e + '"/><circle cx="80" cy="50" r="5" fill="' + e + '"/>' +
        '<path d="M64 82q16 8 32 0" stroke="' + d + '" stroke-width="3" fill="none"/>';
    } },
    { name: '雷霆鬧鐘騎士', draw: function (c, d, e) {
      return '<path d="M20 52l14-8-4 14 12-4-14 24 2-14-12 4zM140 52l-14-8 4 14-12-4 14 24-2-14 12 4z" fill="' + e + '" stroke="' + d + '" stroke-width="1.5" stroke-linejoin="round"/>' +
        '<rect x="56" y="124" width="16" height="18" rx="3" fill="' + d + '"/><rect x="88" y="124" width="16" height="18" rx="3" fill="' + d + '"/>' +
        '<path d="M48 94h64l-8 34H56z" fill="' + c + '" stroke="' + d + '" stroke-width="4" stroke-linejoin="round"/>' +
        '<path d="M80 98v26M60 108h40" stroke="' + e + '" stroke-width="2" opacity=".8"/>' +
        '<path d="M112 100l28-40" stroke="#c9d1e0" stroke-width="7" stroke-linecap="round"/><path d="M134 56l12-10-4 16z" fill="#c9d1e0" stroke="' + d + '" stroke-width="2"/>' +
        '<path d="M46 34a16 16 0 0 1 24-12zM114 34a16 16 0 0 0-24-12z" fill="' + c + '" stroke="' + d + '" stroke-width="3" stroke-linejoin="round"/>' +
        '<circle cx="80" cy="62" r="32" fill="' + d + '" stroke="' + c + '" stroke-width="8"/>' +
        '<path d="M80 34v6M80 84v6M52 62h6M102 62h6" stroke="' + e + '" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M62 52l14 6M98 52l-14 6" stroke="' + e + '" stroke-width="4" stroke-linecap="round"/>' +
        '<path d="M64 62l12 2-12 4zM96 62l-12 2 12 4z" fill="' + e + '"/>' +
        '<path d="M68 78l6-4 6 4 6-4 6 4" stroke="' + e + '" stroke-width="2.5" fill="none"/>';
    } },
    { name: '碎憶水晶巨像', draw: function (c, d, e) {
      return '<path d="M18 40l8-14 6 14zM142 40l-8-14-6 14zM12 100l6-10 6 10-6 8zM148 100l-6-10-6 10 6 8z" fill="' + e + '" opacity=".85"/>' +
        '<rect x="52" y="120" width="20" height="22" fill="' + d + '"/><rect x="88" y="120" width="20" height="22" fill="' + d + '"/>' +
        '<path d="M44 66L22 76l-6 34 22 6 10-30zM116 66l22 10 6 34-22 6-10-30z" fill="' + c + '" stroke="' + d + '" stroke-width="3" stroke-linejoin="round"/>' +
        '<path d="M40 70l-6-30 16 22zM120 70l6-30-16 22z" fill="' + e + '" stroke="' + d + '" stroke-width="2"/>' +
        '<path d="M80 58l32 14v38l-32 22-32-22V72z" fill="' + c + '" stroke="' + d + '" stroke-width="4" stroke-linejoin="round"/>' +
        '<path d="M80 58v74M48 72l32 18 32-18" stroke="' + e + '" stroke-width="1.5" opacity=".6" fill="none"/>' +
        '<path d="M80 80l8 10-8 12-8-12z" fill="' + e + '"/>' +
        '<path d="M80 16l16 14-4 22H68l-4-22z" fill="' + c + '" stroke="' + d + '" stroke-width="3" stroke-linejoin="round"/>' +
        '<path d="M68 34l9 3-9 3zM92 34l-9 3 9 3z" fill="' + e + '"/><path d="M72 46h16" stroke="' + e + '" stroke-width="2"/>';
    } },
    { name: '夜梟魔導士', draw: function (c, d, e) {
      return '<path d="M40 82Q10 96 12 132l30-14zM120 82q30 14 28 50l-30-14z" fill="' + d + '" stroke="' + c + '" stroke-width="2"/>' +
        '<path d="M40 140q4-52 40-72 36 20 40 72z" fill="' + c + '" stroke="' + d + '" stroke-width="4" stroke-linejoin="round"/>' +
        '<path d="M66 104l6 8-6 8M94 104l-6 8 6 8M80 100v26" stroke="' + e + '" stroke-width="2" fill="none" opacity=".8"/>' +
        '<path d="M130 140V40" stroke="#8a6a3a" stroke-width="5" stroke-linecap="round"/><circle cx="130" cy="34" r="10" fill="' + e + '" stroke="' + d + '" stroke-width="2"/>' +
        '<path d="M130 20v28M116 34h28" stroke="#fff" stroke-width="1.5" opacity=".8"/>' +
        '<path d="M50 74q-6-36 6-52l12 16q12-6 24 0l12-16q12 16 6 52-14 12-30 12t-30-12z" fill="' + c + '" stroke="' + d + '" stroke-width="3" stroke-linejoin="round"/>' +
        '<ellipse cx="80" cy="60" rx="24" ry="18" fill="' + d + '"/>' +
        '<circle cx="69" cy="58" r="9" fill="' + e + '"/><circle cx="91" cy="58" r="9" fill="' + e + '"/>' +
        '<path d="M69 51v14M91 51v14" stroke="' + d + '" stroke-width="3"/>' +
        '<path d="M76 66h8l-4 8z" fill="#f5c400" stroke="' + d + '" stroke-width="1.5"/>';
    } },
    { name: '鎖鏈幽靈王', draw: function (c, d, e) {
      return '<path d="M40 140q-6-20 0-60 8-50 40-54 32 4 40 54 6 40 0 60l-10-12-10 12-10-12-10 12-10-12-10 12-10-12z" fill="' + c + '" stroke="' + d + '" stroke-width="4" stroke-linejoin="round"/>' +
        '<path d="M58 30l-4-18 12 10 6-16 8 14 8-14 6 16 12-10-4 18q-22-8-44 0z" fill="#f5c400" stroke="' + d + '" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<path d="M58 56q8-6 16 2-8 8-16-2zM102 56q-8-6-16 2 8 8 16-2z" fill="' + e + '"/>' +
        '<path d="M64 76l6 6 5-6 5 6 5-6 5 6 6-6" stroke="' + e + '" stroke-width="2.5" fill="none"/>' +
        '<g fill="none" stroke="#a9b1c4" stroke-width="4"><ellipse cx="44" cy="92" rx="7" ry="4" transform="rotate(25 44 92)"/><ellipse cx="56" cy="99" rx="7" ry="4" transform="rotate(25 56 99)"/>' +
        '<ellipse cx="104" cy="99" rx="7" ry="4" transform="rotate(-25 104 99)"/><ellipse cx="116" cy="92" rx="7" ry="4" transform="rotate(-25 116 92)"/></g>' +
        '<path d="M72 98v-6a8 8 0 0 1 16 0v6" stroke="#a9b1c4" stroke-width="4" fill="none"/>' +
        '<rect x="66" y="98" width="28" height="22" rx="4" fill="#c9a43a" stroke="' + d + '" stroke-width="2.5"/>' +
        '<circle cx="80" cy="106" r="3" fill="' + d + '"/><path d="M80 108v6" stroke="' + d + '" stroke-width="3"/>';
    } }
  ];
  function hiddenBossFor(lessons, lesson) {
    var i = Math.max(0, lessons.indexOf(lesson));
    var type = HIDDEN_TYPES[i % HIDDEN_TYPES.length], col = HIDDEN_COLORS[(i + Math.floor(i / HIDDEN_TYPES.length) * 2) % HIDDEN_COLORS.length];
    var body = '<ellipse cx="80" cy="148" rx="56" ry="8" fill="rgba(0,0,0,.4)"/>' + type.draw(col[0], col[1], col[2]);
    return {
      name: type.name, big: false, hidden: true,
      svg: '<svg viewBox="0 0 160 160" aria-hidden="true">' + aura(col[2]) + body + '</svg>',
      shadow: '<svg viewBox="0 0 160 160" aria-hidden="true">' + silhouette(body, '#1d1230') + '</svg>'
    };
  }

  var PROJ = {
    chalk: '<svg viewBox="0 0 60 20"><rect x="2" y="5" width="56" height="10" rx="5" fill="#fff" stroke="#cfd6dd" stroke-width="2"/></svg>',
    star: '<svg viewBox="0 0 40 40"><path d="M20 2l5 12 13 1-10 8 3 13-11-7-11 7 3-13L2 15l13-1z" fill="#f5e27a" stroke="#6c4bb6" stroke-width="2"/></svg>',
    shuriken: '<svg viewBox="0 0 40 40"><path d="M20 2l5 13 13 5-13 5-5 13-5-13L2 20l13-5z" fill="#f5c400" stroke="#7a5d00" stroke-width="2"/><circle cx="20" cy="20" r="4" fill="#fff"/></svg>',
    beam: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" fill="#f49ac1" stroke="#fff" stroke-width="4"/><circle cx="20" cy="20" r="7" fill="#fff"/></svg>',
    badge: '<svg viewBox="0 0 40 40"><path d="M20 2l15 6v11c0 9-6 16-15 19C11 35 5 28 5 19V8z" fill="#7b4fd6" stroke="#fff" stroke-width="2.5"/><path d="M20 10l3 6 6.5 1-4.7 4.5 1.1 6.5-5.9-3.1-5.9 3.1 1.1-6.5L10.5 17l6.5-1z" fill="#f5c400"/></svg>'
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

  // 念單字（和音效錯開、cancel 後等一下再念）寫在 words.js 的 makeSpeaker，和「單字練習」共用
  var speaker = WordKit.makeSpeaker(Snd, pickVoice);
  var say = speaker.say, stopSpeech = speaker.stop;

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

  /* ---------- 會考單字本：題目範圍「今天學的字」「錯題本」（讀目前學生的會考單字本進度） ---------- */
  var SPECIAL = { __today__: '今天學的字', __review__: '錯題本' };
  function examToday() { return window.__EXAM_TODAY || ExamCore.ymd(new Date()); }
  function examStudent() {
    if (typeof ExamCore === 'undefined' || WordKit.CLASS_MODE || !state.book || !WordKit.isExamBook(state.book.name)) return null;
    // 全站學習者：讀「目前學習者對應的」會考紀錄（還沒對應就沒有特別範圍）
    if (LR) { var x = LR.examOf(), es = ExamCore.load(); return x && es.students[x] ? es.students[x] : null; }
    return ExamCore.current(ExamCore.load());
  }
  function specialKeys(sel) {
    var stu = examStudent();
    if (!stu) return [];
    return sel === '__today__' ? ExamCore.todayKeys(stu, examToday()) : ExamCore.reviewKeys(stu, examToday());
  }
  function isSpecial() { return !!SPECIAL[state.sel[0]]; }

  function selectedWords(src) {
    if (!state.book) return [];
    if (isSpecial()) {
      var set = {};
      specialKeys(state.sel[0]).forEach(function (k) { set[k] = 1; });
      return (src || state.book.words).filter(function (w) { return set[ExamCore.wordKey(w)]; });
    }
    var all = state.sel[0] === ALL;
    return (src || state.book.words).filter(function (w) {
      return (all || state.sel.indexOf(w.lesson) >= 0) && (!bset.mustOnly || w.must);
    });
  }

  // 紀錄的 key：難度分開記（一般沿用舊的 key）；隱藏魔王用整課的單字，所以不分必背，另外加「|隱藏」
  function recordKey(hidden, d) {
    d = d || bset.difficulty;
    var sel = state.sel[0] === ALL ? '全部' : state.sel.slice().sort(naturalSort).join('+');
    if (hidden) return state.sheetId + '|' + state.book.name + '|' + sel + '|隱藏' + DIFFS[d].tag;
    return state.sheetId + '|' + state.book.name + '|' + sel + (bset.mustOnly ? '|必背' : '') + DIFFS[d].tag;
  }

  // 只選一課時才有這一課的隱藏魔王
  function oneLesson() { return state.sel.length === 1 && state.sel[0] !== ALL && !isSpecial() ? state.sel[0] : null; }
  function hiddenWords() {
    var l = oneLesson();
    return l && state.book ? state.book.words.filter(function (w) { return w.lesson === l; }) : [];
  }
  function hiddenOpen() { var l = oneLesson(); return !!(l && !state.usingSample && bookHidden().unlocked[l]); }
  function currentHero() {
    var h = HEROES[bset.hero];
    return h && (!h.locked || heroUnlocked(bset.hero)) ? h : HEROES.knight;
  }

  function selLabel() {
    if (state.sel[0] === ALL) return '全部';
    if (isSpecial()) return SPECIAL[state.sel[0]];
    return state.sel.slice().sort(naturalSort).join('、');
  }

  // 畫面上顯示的冊別（加上課本版本）；紀錄、網址還是用原本的冊別名稱
  function bookLabel(name) { return WordKit.bookLabel(name, state.versions); }

  function updateTitle(where) {
    document.title = '單字對戰' + (where ? '｜' + where : '');
    $('#where').textContent = where || '';
  }

  // 回朗讀頁的網址：帶回冊別和課次，避免學生回去時被換到最新一課。
  // 課次：畫面上選的是哪一課就回哪一課（和標題「八上 L5」一致）；選多課時，出發課在裡面就回出發課，
  // 否則回選的第一課；選「全部」時回出發課（同一冊時），沒有出發課就只帶冊別。
  // 會考單字本沒有課文：有出發的冊課就回那裡，否則只回首頁（朗讀頁照「上次的冊別、最新一課」的規則）。
  function backUrl() {
    var u = new URL('index.html', location.href);
    if (rawSheet) u.searchParams.set('sheet', state.sheetId);
    if (state.book && !state.usingSample) {
      var name = state.book.name, o = state.origin, lesson = '';
      if (WordKit.isExamBook(name)) {
        if (o) { name = o.book; lesson = o.lesson; } else name = '';
      } else if (state.sel[0] !== ALL && !isSpecial()) {
        var sel = state.sel.slice().sort(naturalSort);
        lesson = o && o.book === name && sel.indexOf(o.lesson) >= 0 ? o.lesson : sel[0];
      } else if (o && o.book === name) lesson = o.lesson;
      if (name) u.searchParams.set('tab', name);
      if (name && lesson) u.searchParams.set('lesson', lesson);
    }
    if (fromHome) u.searchParams.set('home', '1');
    return WordKit.link(u.pathname.split('/').pop() + u.search);
  }
  // 「單字練習」入口：帶著同一份試算表、冊別、課次過去
  function vocabUrl() {
    var u = new URL('vocab.html', location.href);
    if (rawSheet) u.searchParams.set('sheet', state.sheetId);
    if (state.book && !state.usingSample) {
      u.searchParams.set('tab', state.book.name);
      if (state.sel[0] !== ALL && !isSpecial()) u.searchParams.set('lesson', state.sel.join(','));
    }
    if (fromHome) u.searchParams.set('from', 'home');   // 從首頁來的，去單字練習後返回也回首頁
    return WordKit.link(u.pathname.split('/').pop() + u.search);
  }

  function selectBook(book) {
    state.book = book;
    var seen = {};
    state.lessons = [];
    book.words.forEach(function (w) { if (!seen[w.lesson]) { seen[w.lesson] = 1; state.lessons.push(w.lesson); } });
    if (!WordKit.isExamBook(book.name)) state.lessons.sort(naturalSort);   // 會考單字本的主題照試算表順序
    state.sel = [ALL];
    lastBookSet(book.name);
    renderSetup();
  }

  function renderSetup() {
    var books = $('#bookPick');
    books.innerHTML = state.books.map(function (b) {
      return '<button type="button" class="book" data-book="' + esc(b.name) + '" aria-pressed="' + (b === state.book) + '">' + esc(bookLabel(b.name)) + '</button>';
    }).join('');
    var bh = bookHidden();
    var chips = '<button type="button" class="chip-l" data-lesson="' + ALL + '" aria-pressed="' + (state.sel[0] === ALL) + '">全部</button>';
    chips += state.lessons.map(function (l) {
      var mark = state.usingSample ? '' : bh.badges[l] ? Icons.svg('badge', 'chip-mark') : bh.unlocked[l] ? Icons.svg('mystery', 'chip-mark') : '';
      return '<button type="button" class="chip-l" data-lesson="' + esc(l) + '" aria-pressed="' + (state.sel.indexOf(l) >= 0) + '">' + esc(lessonLabel(l)) + mark + '</button>';
    }).join('');
    if (examStudent()) {
      chips = Object.keys(SPECIAL).map(function (k) {
        return '<button type="button" class="chip-l chip-special" data-lesson="' + k + '" aria-pressed="' + (state.sel[0] === k) + '">' + SPECIAL[k] + '（' + specialKeys(k).length + '）</button>';
      }).join('') + chips;
    }
    $('#lessonPick').innerHTML = chips;
    $('#mustOnly').checked = !!bset.mustOnly;
    renderDiff();
    var heroNow = currentHero();
    $('#heroPick').innerHTML = HERO_ORDER.map(function (k) {
      var h = HEROES[k];
      return '<button type="button" class="hero-card" data-hero="' + k + '" aria-pressed="' + (heroNow === h) + '">' +
        '<span class="hero-img">' + h.svg + '</span><b>' + h.name + '</b><small>' + h.desc + '</small></button>';
    }).join('') + (heroUnlocked('guardian')
      ? '<button type="button" class="hero-card new-hero" data-hero="guardian" aria-pressed="' + (heroNow === HEROES.guardian) + '">' +
        '<span class="hero-img">' + HEROES.guardian.svg + '</span><b>' + HEROES.guardian.name + '</b><small>' + HEROES.guardian.desc + '</small></button>'
      : '<button type="button" class="hero-card locked" disabled aria-disabled="true">' +
        '<span class="hero-img">' + silhouette(HEROES.guardian.svg, '#33463b') + '</span><b>' + Icons.svg('lock') + ' ？？？</b><small>收集一冊全部徽章就會加入</small></button>');
    $('#heroPick').className = 'hero-pick five';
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
    $('#bestInfo').innerHTML = bestHtml(false);
    var duelMode = bset.mode === 'duel';
    $('#setup').classList.toggle('duel', duelMode);
    $all('.mode-btn').forEach(function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-mode') === 'duel') === duelMode)); });
    renderDuelSetup();
    renderHidden();
    renderBadges();
    updateTitle(bookLabel(state.book.name) + ' ' + selLabel());
    $('#backLink').href = backUrl();
    if (fromHome) { $('#backLink').setAttribute('aria-label', '回首頁'); var bl = $('#backLink .lbl'); if (bl) bl.innerHTML = '&nbsp;首頁'; }
    $('#vocabLink').href = vocabUrl();
    $('#examLink').href = WordKit.link('exam.html' + (rawSheet ? '?sheet=' + encodeURIComponent(state.sheetId) : ''));
  }

  // 難度按鈕和說明
  function renderDiff() {
    $('#diffPick').innerHTML = DIFF_ORDER.map(function (d) {
      return '<button type="button" class="diff-btn diff-' + d + '" data-diff="' + d + '" aria-pressed="' + (bset.difficulty === d) + '"><b>' + DIFFS[d].name + '</b>' +
        '<small>' + (d === 'easy' ? '不計時' : fmtSec(baseSeconds(d)) + ' 秒') + '</small></button>';
    }).join('');
    var d = bset.difficulty, note;
    if (d === 'easy') note = Icons.svg('turtle') + ' 不計時，慢慢想。想要更多挑戰，可以試試「一般」以上的難度喔！';
    else if (d === 'normal') note = Icons.svg('clock') + ' 每題 ' + fmtSec(baseSeconds(d)) + ' 秒（聽發音多 ' + CONFIG.BATTLE_LISTEN_BONUS_SECONDS + ' 秒）。';
    else note = Icons.svg('bolt') + ' 每題 ' + fmtSec(baseSeconds(d)) + ' 秒，連擊每 ' + cfgNum(CONFIG.BATTLE_SPEEDUP_COMBO, 3) + ' 次再快 ' + fmtSec(cfgNum(CONFIG.BATTLE_SPEEDUP_SECONDS, 0.5)) +
      ' 秒（最快 ' + fmtSec(Math.min(baseSeconds(d), cfgNum(CONFIG.BATTLE_MIN_SECONDS, 2.5))) + ' 秒），答錯就恢復 ' + fmtSec(baseSeconds(d)) + ' 秒。';
    $('#diffNote').innerHTML = note;
  }

  // 最快紀錄：目前難度的紀錄＋其他難度有紀錄的列在下面
  function bestHtml(hidden) {
    var d = bset.difficulty, rec = store.best[recordKey(hidden, d)];
    var html = rec ? Icons.svg('medal') + ' ' + REC_NAME + '（' + DIFFS[d].name + '）：<b>' + fmtTime(rec.ms) + '</b>（最高連擊 ' + rec.combo + '）'
      : (hidden ? '還沒有「' + DIFFS[d].name + '」的紀錄。'
        : CLASS_MODE ? '還沒有「' + DIFFS[d].name + '」的本班紀錄，打倒魔王就會留下本班紀錄！' : '還沒有「' + DIFFS[d].name + '」的紀錄，打倒魔王就會留下你的最快紀錄！');
    var others = DIFF_ORDER.filter(function (x) { return x !== d && store.best[recordKey(hidden, x)]; }).map(function (x) {
      return DIFFS[x].name + ' ' + fmtTime(store.best[recordKey(hidden, x)].ms);
    });
    return html + (others.length ? '<small class="best-others">其他難度：' + others.join('・') + '</small>' : '');
  }

  // 隱藏魔王的入口：打倒這一課的魔王（一般以上）後出現
  function renderHidden() {
    var box = $('#hiddenEntry');
    if (!hiddenOpen() || !hiddenWords().length) { box.hidden = true; box.innerHTML = ''; return; }
    var l = oneLesson(), boss = hiddenBossFor(state.lessons, l), got = bookHidden().badges[l];
    box.hidden = false;
    box.innerHTML = '<div class="hidden-head"><span class="hidden-img' + (got ? '' : ' unknown') + '">' + (got ? boss.svg : boss.shadow) + '</span>' +
      '<span class="hidden-text"><small>' + esc(lessonLabel(l)) + '的隱藏魔王</small><b>' + (got ? esc(boss.name) : '？？？已出現') + '</b>' +
      (got ? '<em>' + Icons.svg('badge') + ' 已經拿到徽章</em>' : '<em>打倒它就能拿到這一課的徽章</em>') + '</span></div>' +
      '<p class="hidden-rule">這一課全部 ' + hiddenWords().length + ' 個單字・一開始就有拼字題・魔王血更多、攻擊更痛</p>' +
      '<p class="best-info hidden-best">' + bestHtml(true) + '</p>' +
      '<button type="button" id="hiddenBtn" class="hidden-btn">' + Icons.svg('mystery') + ' 挑戰隱藏魔王</button>';
  }

  // 這一冊的徽章：有解鎖過隱藏魔王才顯示
  function renderBadges() {
    var card = $('#badgeCard'), bh = bookHidden();
    var any = !state.usingSample && state.lessons.some(function (l) { return bh.unlocked[l] || bh.badges[l]; });
    if (!any) { card.hidden = true; return; }
    var n = state.lessons.filter(function (l) { return bh.badges[l]; }).length, total = state.lessons.length;
    card.hidden = false;
    $('#badgeShelf').innerHTML = state.lessons.map(function (l) {
      var got = !!bh.badges[l];
      return '<span class="badge-slot' + (got ? ' got' : '') + '" title="' + esc(lessonLabel(l)) + (got ? '：已拿到' : '：還沒拿到') + '">' +
        Icons.svg(got ? 'badge' : 'badge0') + '<small>' + esc(l) + '</small></span>';
    }).join('');
    $('#badgeCount').textContent = n + ' / ' + total;
    $('#badgeNote').innerHTML = n === total
      ? Icons.svg('party') + ' 這一冊的徽章全部收集完成！' + (heroUnlocked('guardian') ? '新角色「' + HEROES.guardian.name + '」已經加入。' : '')
      : heroUnlocked('guardian') ? '打倒每一課的隱藏魔王就能拿到徽章。'
        : '打倒每一課的隱藏魔王就能拿到徽章；收集這一冊全部 ' + total + ' 個徽章，會有新角色加入！';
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
      else if (SPECIAL[l]) state.sel = state.sel[0] === l ? [ALL] : [l];
      else {
        var s = state.sel[0] === ALL || isSpecial() ? [] : state.sel.slice(), k = s.indexOf(l);
        if (k >= 0) s.splice(k, 1); else s.push(l);
        state.sel = s.length ? s : [ALL];
      }
      renderSetup();
    });
    $('#mustOnly').addEventListener('change', function (e) { bset.mustOnly = e.target.checked; saveJSON(BSET_KEY, bset); renderSetup(); });
    $('#diffPick').addEventListener('click', function (e) {
      var b = e.target.closest('.diff-btn'); if (!b) return;
      bset.difficulty = b.getAttribute('data-diff');
      bset.easy = bset.difficulty === 'easy';
      saveJSON(BSET_KEY, bset);
      renderSetup();
    });
    $('#hiddenEntry').addEventListener('click', function (e) {
      if (!e.target.closest('#hiddenBtn')) return;
      startBattle(hiddenWords(), false, true);
      if (inBattle()) showFsHint();
    });
    $('#heroPick').addEventListener('click', function (e) {
      var b = e.target.closest('.hero-card'); if (!b || b.disabled) return;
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
    if ($('#battle').hidden) { setFit(0); duelFit(reset); return; }   // 雙人搶答有自己的精簡規則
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
    ['setup', 'battle', 'duel', 'result', 'loading'].forEach(function (s) { $('#' + s).hidden = s !== id; });
    // 對戰畫面（單人、雙人）剛好一個螢幕高、不捲動
    var pin = id === 'battle' || id === 'duel';
    document.body.classList.toggle('in-battle', pin);
    document.documentElement.classList.toggle('in-battle', pin);
    document.body.classList.toggle('in-duel', id === 'duel');
    if (!pin) hideFsHint();
    fitHeight();
    autoFit(true);
    window.scrollTo(0, 0);
  }

  function startBattle(words, review, hidden) {
    if (!words.length) return;
    hidden = !!hidden && !!oneLesson();
    Snd.ensure();
    if (HAS_TTS) { try { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* iPhone 要先喚醒語音 */ } }
    var hero = currentHero(), boss = hidden ? hiddenBossFor(state.lessons, oneLesson()) : currentBoss();
    var bossMax = Math.max(50, Math.min(CONFIG.BOSS_HP, words.length * 12));
    if (hidden) bossMax = Math.round(bossMax * cfgNum(CONFIG.HIDDEN_BOSS_HP_RATE, 1.5));
    g = {
      hidden: hidden, diff: bset.difficulty, lesson: oneLesson(), recKey: recordKey(hidden, bset.difficulty), speedLv: 0,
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
    $('#bossSprite').className = 'sprite boss' + (boss.big ? ' big' : '') + (hidden ? ' hidden-boss' : '');
    $('#arena').classList.toggle('hidden-fight', hidden);
    $('#timerBar').hidden = g.diff === 'easy';
    $('#combo').textContent = '';
    $('#quitBtn').innerHTML = Icons.svg('flag') + ' 離開';
    $('#quitBtn').classList.remove('confirm');
    updateBars();
    show('battle');
    updateTitle(bookLabel(state.book.name) + ' ' + selLabel() + (hidden ? ' 隱藏魔王' : '') + (review ? ' 複習' : ''));
    Snd.play('start');
    banner(hidden ? Icons.svg('mystery') + ' 隱藏魔王出現了！' : Icons.svg('sword') + ' 戰鬥開始！', hidden ? 'start hb' : 'start');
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

  // 備註寫「認識字彙」的單字不出拼字題；拼字只挖連續 3 個以上的英文字母（words.js）
  var recognizeOnly = WordKit.recognizeOnly, spellSlots = WordKit.spellSlots, spellable = WordKit.spellable;

  // 題型由簡單到難：看英文選中文 → 看中文選英文 → 聽發音選中文；連擊 3 次以上才出拼字題
  function pickType(w) {
    // 隱藏魔王：一開始就有所有題型，拼字題比較多
    if (g.hidden) {
      var h = [['en2zh', 3], ['zh2en', 2]];
      if (HAS_TTS) h.push(['listen', 2]);
      if (spellable(w)) h.push(['spell', 5]);
      var ht = h.reduce(function (s, x) { return s + x[1]; }, 0), hr = Math.random() * ht;
      for (var k = 0; k < h.length; k++) { hr -= h[k][1]; if (hr < 0) return h[k][0]; }
      return 'en2zh';
    }
    var c = [['en2zh', 3]];
    if (g.qIndex >= 2) c.push(['zh2en', 2]);
    if (g.qIndex >= 4 && HAS_TTS) c.push(['listen', 2]);
    if (g.combo >= 3 && spellable(w)) c.push(['spell', 3]);
    var total = c.reduce(function (s, x) { return s + x[1]; }, 0), r = Math.random() * total;
    for (var i = 0; i < c.length; i++) { r -= c[i][1]; if (r < 0) return c[i][0]; }
    return 'en2zh';
  }

  var norm = WordKit.norm;

  // ---- 選項不能「太像」（規則在 words.js：英文互相包含、中文意思幾乎一樣、BATTLE_SAME_MEANING 同一組） ----
  var closeness = WordKit.closeness, zhMeanings = WordKit.zhMeanings;
  // 選項：優先挑同一課、同詞性的單字，而且彼此不能太像
  function distractors(w, field, n) { return WordKit.distractors(w, field, n, state.book.words.concat(g.words)); }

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
    var sec = speedSeconds(g.diff, g.combo);
    if (sec) {
      // 挑戰、極限加速時提示一下
      var lv = Math.round((baseSeconds(g.diff) - sec) * 10);
      if (lv > g.speedLv) speedPop(sec);
      g.speedLv = lv;
      startTimer(type === 'listen' ? sec + CONFIG.BATTLE_LISTEN_BONUS_SECONDS : sec);
    } else stopTimer();
    g.sec = sec;
  }

  /* ---------- 倒數計時（切到別的 App 時暫停） ---------- */
  function startTimer(sec) {
    stopTimer();
    if (!g || g.diff === 'easy' || !sec) return;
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

  function speedPop(sec) {
    var d = document.createElement('div');
    d.className = 'pop speed';
    d.innerHTML = Icons.svg('bolt') + ' 加速！' + fmtSec(sec) + ' 秒';
    var a = $('#arena');
    d.style.left = (a.clientWidth / 2) + 'px';
    d.style.top = (a.clientHeight * 0.35) + 'px';
    a.appendChild(d);
    setTimeout(function () { d.remove(); }, 1300);
  }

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
      // 答對一題，這個單字的熟練度加一顆星（「單字練習」會顯示；課堂模式不記錄）
      if (!state.usingSample) WordKit.Stars.add(state.sheetId, state.book.name, w, 1);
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
      bossAttack(g.hidden ? cfgNum(CONFIG.HIDDEN_BOSS_DAMAGE, 10) : CONFIG.BOSS_DAMAGE);
      // 音效（答錯、被打）播完才念正確答案；正確答案至少顯示 SHOW_ANSWER_SECONDS 秒，也等單字念完
      var cur = g, showMs = (g.hidden ? cfgNum(CONFIG.HIDDEN_SHOW_ANSWER_SECONDS, 1) : CONFIG.SHOW_ANSWER_SECONDS) * 1000;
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
    var isNew = false, key = g.recKey, rec = store.best[key], news = {};
    if (win && !g.review) {
      if (!rec || ms < rec.ms) {
        isNew = true;
        store.best[key] = { ms: Math.round(ms), combo: g.maxCombo, correct: g.correct, total: g.total, date: new Date().toISOString().slice(0, 10) };
        saveStore();
        rec = store.best[key];
      }
      news = unlockAfterWin();
    }
    setTimeout(function () { renderResult(win, ms, isNew, rec, news); }, 1300);
  }

  // 打贏之後：一般以上打倒某一課的魔王 → 出現隱藏魔王；打倒隱藏魔王 → 拿到徽章；一冊收集完 → 新角色
  function unlockAfterWin() {
    var news = {}, l = g.lesson;
    if (!l || state.usingSample) return news;
    hiddenData = loadHidden();   // 先重新讀，避免蓋掉另一個分頁寫的
    var bh = bookHidden(true), today = new Date().toISOString().slice(0, 10), changed = false;
    if (!g.hidden && g.diff !== 'easy' && !bh.unlocked[l]) { bh.unlocked[l] = today; news.unlocked = true; changed = true; }
    if (!g.hidden && g.diff === 'easy' && !bh.unlocked[l]) news.hint = true;
    if (g.hidden && !bh.badges[l]) {
      bh.badges[l] = today; news.badge = true; changed = true;
      if (!bh.unlocked[l]) bh.unlocked[l] = today;
      if (state.lessons.every(function (x) { return bh.badges[x]; })) {
        news.bookDone = true;
        if (!heroUnlocked('guardian')) { hiddenData.heroes.guardian = { date: today, sheet: state.sheetId, book: state.book.name }; news.hero = true; }
      }
    }
    if (changed) saveHidden(hiddenData);
    return news;
  }

  function renderResult(win, ms, isNew, rec, news) {
    news = news || {};
    var r = $('#result');
    var head = win ? '<h2 class="win">' + Icons.svg('trophy') + ' 勝利！</h2><p>你打倒了「' + esc(g.boss.name) + '」！</p>'
      : '<h2 class="lose">' + Icons.svg('up') + ' 再接再厲！</h2><p>「' + esc(g.boss.name) + '」還剩 ' + g.bossHp + ' 滴血，再挑戰一次一定可以！</p>';
    var best = '', recTag = '（' + DIFFS[g.diff].name + (g.hidden ? '・隱藏魔王' : '') + '）';
    if (g.review) best = '<p class="best">' + Icons.svg('note') + ' 這是「只練錯的字」的複習，不記錄最快紀錄。</p>';
    else if (win && isNew) best = '<p class="best new">' + Icons.svg('party') + ' 新紀錄！' + REC_NAME + recTag + '：<b>' + fmtTime(rec.ms) + '</b></p>';
    else if (rec) best = '<p class="best">' + Icons.svg('medal') + ' ' + REC_NAME + recTag + '：<b>' + fmtTime(rec.ms) + '</b></p>';
    var extra = '';
    if (news.badge) extra += '<div class="unlock-note badge-get">' + Icons.svg('badge') + ' 獲得「' + esc(lessonLabel(g.lesson)) + '」的徽章！</div>';
    if (news.hero) extra += '<div class="unlock-note hero-get"><span class="hero-img">' + HEROES.guardian.svg + '</span><span>收集了' + esc(bookLabel(state.book.name)) +
      '全部的徽章！<br>新角色「<b>' + HEROES.guardian.name + '</b>」加入了，可以在「選你的角色」選它。</span></div>';
    else if (news.bookDone) extra += '<div class="unlock-note">' + Icons.svg('party') + ' ' + esc(bookLabel(state.book.name)) + '的徽章全部收集完成！</div>';
    if (news.unlocked) extra += '<div class="unlock-note mystery-get">' + Icons.svg('mystery') + ' <b>？？？出現了！</b>好像有更強的對手在等你…</div>';
    if (news.hint) extra += '<p class="best">' + Icons.svg('bulb') + ' 用「一般」以上的難度打倒這個魔王，可能會有驚喜喔！</p>';
    var wrong = g.wrong.length
      ? '<h3>' + Icons.svg('pin') + ' 要再練的單字（點一下聽發音）</h3><ul class="wrong-list">' + g.wrong.map(function (w, i) {
          return '<li><button type="button" class="say-word" data-i="' + i + '"><span class="ic-wrap">' + Icons.svg('sound') + '</span><b lang="en">' + esc(w.en) + '</b>' +
            (w.pos ? '<span class="pos">' + esc(w.pos) + '</span>' : '') + '<span class="zh">' + esc(w.zh) + '</span></button></li>';
        }).join('') + '</ul>'
      : '<p class="perfect">' + Icons.svg('sparkle') + ' 全部答對，沒有要再練的單字！</p>';
    r.innerHTML = '<div class="result-card">' + head +
      '<div class="stats"><div><span>答對</span><b>' + g.correct + ' / ' + g.total + '</b></div>' +
      '<div><span>最高連擊</span><b>' + g.maxCombo + '</b></div><div><span>用時</span><b>' + fmtTime(ms) + '</b></div></div>' +
      best + extra + wrong +
      '<div class="result-actions">' +
        (news.unlocked ? '<button type="button" class="big-btn hidden-btn" id="toHidden">' + Icons.svg('mystery') + ' 挑戰隱藏魔王</button>' : '') +
        (g.wrong.length ? '<button type="button" class="big-btn" id="retryWrong">' + Icons.svg('target') + ' 只練錯的字再打一次</button>' : '') +
        '<button type="button" class="big-btn' + (g.wrong.length ? ' ghost' : '') + '" id="again">' + Icons.svg('repeat') + ' 再打一次</button>' +
        '<button type="button" class="big-btn ghost" id="toSetup">' + Icons.svg('books') + ' 換一課</button>' +
      '</div></div>';
    show('result');
    var last = g;
    $('#retryWrong') && $('#retryWrong').addEventListener('click', function () { startBattle(last.wrong.slice(), true, last.hidden); });
    $('#again').addEventListener('click', function () { startBattle(last.review ? last.words : last.hidden ? hiddenWords() : selectedWords(), last.review, last.hidden); });
    $('#toHidden') && $('#toHidden').addEventListener('click', function () { startBattle(hiddenWords(), false, true); });
    $('#toSetup').addEventListener('click', function () { g = null; renderSetup(); show('setup'); });
    $all('.say-word', r).forEach(function (b) { b.addEventListener('click', function () { say(last.wrong[+b.getAttribute('data-i')].en); }); });
  }

  /* ================= 雙人搶答（同一台裝置，兩人面對面） ================= */
  // 不累積熟練度、不記錄最快紀錄；題型只有看英文選中文、看中文選英文、聽發音選中文
  var DUEL_KEYS = [['1', '2', '3', '4'], ['7', '8', '9', '0']];
  var SIDE_NAME = ['紅方', '藍方'];
  var dg = null;
  var duelSet = bset.duel && typeof bset.duel === 'object' ? bset.duel : (bset.duel = {});
  if (!Array.isArray(duelSet.players)) duelSet.players = [{ name: '', hero: 'knight' }, { name: '', hero: 'mage' }];
  var handicap = 'none';   // 讓分每次打開頁面都從「不讓分」開始

  function duelHeroKeys() { return HERO_ORDER.concat(heroUnlocked('guardian') ? ['guardian'] : []); }
  function duelHero(i) {
    var k = duelSet.players[i].hero, h = HEROES[k];
    return h && (!h.locked || heroUnlocked(k)) ? h : HEROES[i ? 'mage' : 'knight'];
  }
  function duelName(i) { return (duelSet.players[i].name || '').trim() || SIDE_NAME[i]; }
  function saveDuelSet() { saveJSON(BSET_KEY, bset); }

  function renderDuelSetup() {
    [0, 1].forEach(function (i) {
      var box = $(i ? '#blueHeroes' : '#redHeroes'), cur = duelHero(i);
      box.innerHTML = duelHeroKeys().map(function (k) {
        return '<button type="button" class="mini-hero" data-p="' + i + '" data-hero="' + k + '" aria-pressed="' + (HEROES[k] === cur) + '" title="' + HEROES[k].name + '">' +
          '<span class="hero-img">' + HEROES[k].svg + '</span><small>' + HEROES[k].name + '</small></button>';
      }).join('');
      var inp = $(i ? '#blueName' : '#redName');
      if (document.activeElement !== inp) inp.value = duelSet.players[i].name || '';
    });
    var rate = Math.round(cfgNum(CONFIG.DUEL_HANDICAP_RATE, 0.3) * 100);
    $('#handiPick').innerHTML = [['none', '不讓分'], ['red', '紅方血量 +' + rate + '%'], ['blue', '藍方血量 +' + rate + '%']].map(function (x) {
      return '<button type="button" class="handi-btn handi-' + x[0] + '" data-h="' + x[0] + '" aria-pressed="' + (handicap === x[0]) + '">' + x[1] + '</button>';
    }).join('');
    $('#duelStartBtn').disabled = !selectedWords().length;
  }

  function bindDuelSetup() {
    $('#modePick').addEventListener('click', function (e) {
      var b = e.target.closest('.mode-btn'); if (!b) return;
      bset.mode = b.getAttribute('data-mode') === 'duel' ? 'duel' : 'solo';
      saveJSON(BSET_KEY, bset);
      renderSetup();
    });
    ['#redHeroes', '#blueHeroes'].forEach(function (sel) {
      $(sel).addEventListener('click', function (e) {
        var b = e.target.closest('.mini-hero'); if (!b) return;
        duelSet.players[+b.getAttribute('data-p')].hero = b.getAttribute('data-hero');
        saveDuelSet(); renderDuelSetup(); Snd.play('attack', 1);
      });
    });
    ['#redName', '#blueName'].forEach(function (sel, i) {
      $(sel).addEventListener('input', function (e) { duelSet.players[i].name = e.target.value.slice(0, 8); saveDuelSet(); });
    });
    $('#handiPick').addEventListener('click', function (e) {
      var b = e.target.closest('.handi-btn'); if (!b) return;
      handicap = b.getAttribute('data-h'); renderDuelSetup();
    });
    $('#duelStartBtn').addEventListener('click', function () {
      startDuel(selectedWords());
      if (inBattle()) showFsHint();
    });
  }

  // 手機直放時蓋一層「請橫放」，這時計時暫停、不能作答
  var PORTRAIT_MQ = '(orientation: portrait) and (max-width: 599px)';
  function rotateBlocked() { return !!(window.matchMedia && matchMedia(PORTRAIT_MQ).matches); }

  function startDuel(words) {
    if (!words.length) return;
    Snd.ensure();
    if (HAS_TTS) { try { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* iPhone 要先喚醒語音 */ } }
    var base = cfgNum(CONFIG.DUEL_HP, 100), rate = cfgNum(CONFIG.DUEL_HANDICAP_RATE, 0.3);
    if (dg) { dg.over = true; duelStopTimer(); }
    dg = {
      words: words, queue: [], last: null, diff: bset.difficulty, q: null, qIndex: 0, resolved: true, over: false, timer: null, handicap: handicap,
      p: [0, 1].map(function (i) {
        var max = Math.round(base * (handicap === (i ? 'blue' : 'red') ? 1 + rate : 1));
        return { name: duelName(i), hero: duelHero(i), hp: max, max: max, correct: 0, streak: 0, wrongQ: false, lockUntil: 0 };
      })
    };
    [0, 1].forEach(function (i) {
      var P = dg.p[i];
      $('#dName' + i).textContent = SIDE_NAME[i] + (P.name !== SIDE_NAME[i] ? '・' + P.name : '');
      $('#dSprite' + i).innerHTML = '<div class="dflip">' + P.hero.svg + '</div>';
      $('#dSprite' + i).className = 'dsprite ' + (i ? 'right' : 'left');
      $('#dSide' + i).className = 'duel-side ' + (i ? 'blue' : 'red');
      $('#dOpts' + i).innerHTML = '';
    });
    $('#dQuestion').innerHTML = '';
    $('#dReveal').hidden = true;
    $('#dTimer').hidden = dg.diff === 'easy';
    $('#dTimerFill').style.width = '100%';
    $('#dCount').textContent = '';
    $('#dQuit').innerHTML = Icons.svg('flag') + ' 離開';
    $('#dQuit').classList.remove('confirm');
    duelBars();
    show('duel');
    updateTitle(bookLabel(state.book.name) + ' ' + selLabel() + ' 雙人搶答');
    Snd.play('start');
    duelBanner(Icons.svg('duo') + ' 雙人搶答開始！', 'start');
    var cur = dg;
    setTimeout(function () { if (dg === cur && !cur.over) duelNext(); }, 900);
  }

  function duelBars() {
    dg.p.forEach(function (P, i) {
      var hp = Math.max(0, P.hp);
      $('#dHp' + i).style.width = (hp / P.max * 100) + '%';
      $('#dHp' + i).classList.toggle('low', hp / P.max <= 0.3);
      $('#dHpNum' + i).textContent = hp + ' / ' + P.max;
    });
  }

  function duelBanner(html, cls) {
    var b = $('#dBanner');
    b.innerHTML = html; b.className = 'banner ' + (cls || ''); b.hidden = false;
    restart(b, 'show');
    clearTimeout(duelBanner.t);
    duelBanner.t = setTimeout(function () { b.hidden = true; }, 1100);
  }

  function duelWord() {
    if (!dg.queue.length) {
      var q = shuffle(dg.words);
      if (q.length > 1 && q[0] === dg.last) q.push(q.shift());
      dg.queue = q;
    }
    return (dg.last = dg.queue.shift());
  }
  function duelType() {
    var c = [['en2zh', 3], ['zh2en', 2]];
    if (HAS_TTS) c.push(['listen', 2]);
    var t = c.reduce(function (s, x) { return s + x[1]; }, 0), r = Math.random() * t;
    for (var i = 0; i < c.length; i++) { r -= c[i][1]; if (r < 0) return c[i][0]; }
    return 'en2zh';
  }
  // 兩邊選項一樣、順序不一樣
  function duelOrders(n) {
    var idx = []; for (var i = 0; i < n; i++) idx.push(i);
    var a = shuffle(idx), b = shuffle(idx), tries = 0;
    while (n > 1 && b.join() === a.join() && tries++ < 20) b = shuffle(idx);
    return [a, b];
  }

  function duelNext() {
    if (!dg || dg.over) return;
    var w = duelWord(), type = duelType(), q = { w: w, type: type };
    var pool = state.book.words.concat(dg.words);
    var field = type === 'zh2en' ? 'en' : 'zh';
    q.answer = w[field];
    q.options = shuffle(WordKit.distractors(w, field, 3, pool).concat(w[field]));
    dg.qIndex++;
    var pos = w.pos ? '<span class="pos">' + esc(w.pos) + '</span>' : '';
    var box = $('#dQuestion');
    if (type === 'zh2en') box.innerHTML = '<p class="qtype">' + Icons.svg('en') + ' 哪一個是這個意思？</p><div class="prompt"><span class="word zh">' + esc(w.zh) + '</span>' + pos + '</div>';
    else if (type === 'listen') box.innerHTML = '<p class="qtype">' + Icons.svg('ear') + ' 聽發音，選出中文意思</p><div class="prompt listen"><button type="button" class="say-btn big" aria-label="再聽一次">' + Icons.svg('sound') + '</button><span class="replay-hint">點喇叭再聽一次</span></div>';
    else box.innerHTML = '<p class="qtype">' + Icons.svg('book') + ' 這個單字是什麼意思？</p><div class="prompt"><span class="word" lang="en">' + esc(w.en) + '</span>' + pos +
      '<button type="button" class="say-btn" aria-label="聽發音">' + Icons.svg('sound') + '</button></div>';
    var orders = duelOrders(q.options.length);
    q.orders = orders;
    [0, 1].forEach(function (i) {
      var P = dg.p[i]; P.wrongQ = false; P.lockUntil = 0;
      var side = $('#dSide' + i);
      side.classList.remove('locked', 'got', 'shake');
      $('#dOpts' + i).className = 'dopts' + (type === 'zh2en' ? ' en' : '');
      $('#dOpts' + i).innerHTML = orders[i].map(function (oi, k) {
        return '<button type="button" class="dopt" data-p="' + i + '" data-i="' + oi + '"' + (type === 'zh2en' ? ' lang="en"' : '') + '>' +
          '<kbd>' + DUEL_KEYS[i][k] + '</kbd><span>' + esc(q.options[oi]) + '</span></button>';
      }).join('');
    });
    $('#dReveal').hidden = true;
    $('#dCount').textContent = '第 ' + dg.qIndex + ' 題';
    dg.q = q;
    dg.resolved = false;
    duelFit(false);
    if (type === 'listen') say(w.en);
    var sec = baseSeconds(dg.diff);
    if (sec) duelStartTimer(type === 'listen' ? sec + CONFIG.BATTLE_LISTEN_BONUS_SECONDS : sec);
  }

  function duelStartTimer(sec) {
    duelStopTimer();
    var t = { total: sec * 1000, left: sec * 1000, at: performance.now(), raf: 0, lastTick: Math.ceil(sec) }, cur = dg;
    dg.timer = t;
    var fill = $('#dTimerFill');
    function frame(now) {
      if (dg !== cur || cur.timer !== t) return;
      if (!document.hidden && !infoOpen() && !rotateBlocked()) {
        t.left -= now - t.at;
        var s = Math.ceil(t.left / 1000);
        if (s < t.lastTick && s <= 3 && s > 0) Snd.play('tick');
        t.lastTick = s;
      }
      t.at = now;
      fill.style.width = Math.max(0, t.left / t.total * 100) + '%';
      fill.classList.toggle('hurry', t.left < 3000);
      if (t.left <= 0) { duelStopTimer(); duelNoWinner(true); return; }
      t.raf = requestAnimationFrame(frame);
    }
    fill.style.width = '100%';
    t.raf = requestAnimationFrame(frame);
  }
  function duelStopTimer() { if (dg && dg.timer) { cancelAnimationFrame(dg.timer.raf); dg.timer = null; } }

  // 作答：pi＝哪一方（0 紅、1 藍），oi＝選項在 q.options 裡的位置
  function duelAnswer(pi, oi, btn) {
    if (!dg || dg.over || dg.resolved || !dg.q || rotateBlocked()) return;
    var P = dg.p[pi], q = dg.q, now = Date.now();
    if (!P || now < P.lockUntil || (btn && btn.disabled)) return;
    btn = btn || $all('#dOpts' + pi + ' .dopt').filter(function (b) { return +b.getAttribute('data-i') === oi; })[0];
    if (!btn) return;
    if (norm(q.options[oi]) === norm(q.answer)) {
      dg.resolved = true;
      duelStopTimer();
      stopSpeech();
      P.correct++; P.streak++;
      dg.p[1 - pi].streak = 0;
      btn.classList.add('right');
      $('#dSide' + pi).classList.add('got');
      $all('#duelField .dopt').forEach(function (b) { b.disabled = true; });
      var dmg = damageFor(P.streak), cur = dg;
      duelAttack(pi, dmg).then(function () {
        if (dg !== cur || cur.over) return;
        if (cur.p[1 - pi].hp <= 0) return duelFinish(pi);
        setTimeout(function () { if (dg === cur && !cur.over) duelNext(); }, 250);
      });
    } else {
      P.wrongQ = true; P.streak = 0;
      P.lockUntil = now + cfgNum(CONFIG.DUEL_LOCK_SECONDS, 1) * 1000;
      btn.classList.add('wrong');
      btn.disabled = true;
      var side = $('#dSide' + pi);
      side.classList.add('locked');
      restart(side, 'shake');
      Snd.play('wrong');
      var cur2 = dg, until = P.lockUntil;
      setTimeout(function () { if (dg === cur2 && P.lockUntil === until) side.classList.remove('locked'); }, until - now);
      if (dg.p[0].wrongQ && dg.p[1].wrongQ) duelNoWinner(false);
    }
  }

  // 兩人都答錯、或時間到：直接換下一題，雙方都不扣血
  function duelNoWinner(timeUp) {
    if (!dg || dg.resolved || dg.over) return;
    dg.resolved = true;
    duelStopTimer();
    var q = dg.q, w = q.w, cur = dg;
    $all('#duelField .dopt').forEach(function (b) {
      b.disabled = true;
      if (norm(q.options[+b.getAttribute('data-i')]) === norm(q.answer)) b.classList.add('right');
    });
    var r = $('#dReveal');
    r.innerHTML = (timeUp ? Icons.svg('clock') + ' 時間到！' : '兩邊都答錯了！') + '<br>正確答案：<b lang="en">' + esc(w.en) + '</b> ' + (w.pos ? '<span class="pos">' + esc(w.pos) + '</span> ' : '') + esc(w.zh);
    r.hidden = false;
    var showMs = CONFIG.SHOW_ANSWER_SECONDS * 1000;
    var spoken = wait(300).then(function () { return dg === cur && !cur.over ? say(w.en) : null; });
    Promise.all([wait(showMs), Promise.race([spoken, wait(showMs + 2500)])]).then(function () {
      if (dg === cur && !cur.over) duelNext();
    });
  }

  function duelCenter(el) {
    var a = $('#duel').getBoundingClientRect(), r = el.getBoundingClientRect();
    return { x: r.left - a.left + r.width / 2, y: r.top - a.top + r.height / 2, w: r.width, h: r.height };
  }
  function duelPop(text, at, cls) {
    var d = document.createElement('div');
    d.className = 'pop ' + (cls || '');
    d.textContent = text;
    d.style.left = at.x + 'px';
    d.style.top = (at.y - at.h * 0.3) + 'px';
    $('#duel').appendChild(d);
    setTimeout(function () { d.remove(); }, 1100);
  }
  function duelAttack(pi, dmg) {
    return new Promise(function (resolve) {
      var me = $('#dSprite' + pi), foe = $('#dSprite' + (1 - pi)), P = dg.p[pi], combo = P.streak;
      restart(me, 'atk');
      Snd.play('attack', combo);
      var from = duelCenter(me), to = duelCenter(foe), size = Math.min(110, 34 + combo * 8);
      var p = document.createElement('div');
      p.className = 'proj';
      p.innerHTML = PROJ[P.hero.proj];
      p.style.width = size + 'px'; p.style.height = size + 'px';
      p.style.left = (from.x - size / 2) + 'px'; p.style.top = (from.y - size / 2) + 'px';
      $('#duel').appendChild(p);
      var dx = to.x - from.x, dy = to.y - from.y, dur = 360;
      var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (p.animate && !reduce) {
        p.animate([
          { transform: 'translate(0,0) rotate(0deg) scale(.6)' },
          { transform: 'translate(' + dx + 'px,' + (dy - 30) + 'px) rotate(' + (P.hero.proj === 'chalk' ? 0 : 540) + 'deg) scale(1.1)' }
        ], { duration: dur, easing: 'ease-in' });
      }
      setTimeout(function () {
        p.remove();
        if (!dg) return resolve();
        var F = dg.p[1 - pi];
        F.hp = Math.max(0, F.hp - dmg);
        duelBars();
        restart(foe, 'hurt');
        Snd.play('hit', combo);
        duelPop('-' + dmg, to, 'dmg' + (combo >= 3 ? ' big' : ''));
        setTimeout(resolve, 450);
      }, reduce ? 50 : dur);
    });
  }

  function duelFinish(winner) {
    if (!dg || dg.over) return;
    dg.over = true;
    duelStopTimer();
    stopSpeech();
    var W = dg.p[winner];
    $('#dSprite' + (1 - winner)).classList.add('down');
    $('#dSprite' + winner).classList.add('victory');
    Snd.play('win');
    duelBanner(Icons.svg('trophy') + ' ' + esc(W.name) + ' 獲勝！', 'win');
    var last = dg;
    setTimeout(function () { if (dg === last) renderDuelResult(last, winner); }, 1400);
  }

  function renderDuelResult(d, winner) {
    var W = d.p[winner], r = $('#result');
    r.innerHTML = '<div class="result-card duel-result">' +
      '<h2 class="win">' + Icons.svg('trophy') + ' 勝利！</h2>' +
      '<div class="duel-winner ' + (winner ? 'blue' : 'red') + '"><span class="hero-img">' + W.hero.svg + '</span>' +
        '<span><small>' + SIDE_NAME[winner] + '</small><b>' + esc(W.name) + '</b> 獲勝！</span></div>' +
      '<div class="stats duel-stats">' +
        '<div class="red"><span>' + esc(d.p[0].name) + ' 答對</span><b>' + d.p[0].correct + ' 題</b></div>' +
        '<div><span>一共</span><b>' + d.qIndex + ' 題</b></div>' +
        '<div class="blue"><span>' + esc(d.p[1].name) + ' 答對</span><b>' + d.p[1].correct + ' 題</b></div></div>' +
      (d.handicap !== 'none' ? '<p class="best">' + Icons.svg('note') + ' 這場' + SIDE_NAME[d.handicap === 'red' ? 0 : 1] + '血量 +' + Math.round(cfgNum(CONFIG.DUEL_HANDICAP_RATE, 0.3) * 100) + '%（讓分）。</p>' : '') +
      '<div class="result-actions">' +
        '<button type="button" class="big-btn" id="duelAgain">' + Icons.svg('repeat') + ' 再戰一場</button>' +
        '<button type="button" class="big-btn ghost" id="duelSwap">' + Icons.svg('duo') + ' 交換位置再戰</button>' +
        '<button type="button" class="big-btn ghost" id="toSetup">' + Icons.svg('books') + ' 換一課</button>' +
      '</div></div>';
    show('result');
    $('#duelAgain').addEventListener('click', function () { handicap = d.handicap; startDuel(d.words); });
    $('#duelSwap').addEventListener('click', function () {
      duelSet.players.reverse();
      saveDuelSet();
      handicap = d.handicap === 'red' ? 'blue' : d.handicap === 'blue' ? 'red' : 'none';
      startDuel(d.words);
    });
    $('#toSetup').addEventListener('click', function () { dg = null; renderSetup(); show('setup'); });
  }

  // 畫面太矮時精簡（duel-tight-1、duel-tight-2）
  function duelFit(reset) {
    var el = $('#duel'); if (!el || el.hidden) return;
    var lv = reset ? 0 : (el.getAttribute('data-tight') | 0);
    function set(n) { lv = n; el.setAttribute('data-tight', n); el.classList.toggle('tight-1', n >= 1); el.classList.toggle('tight-2', n >= 2); }
    set(lv);
    while (lv < 2 && el.scrollHeight > el.clientHeight + 1) set(lv + 1);
  }

  function bindDuel() {
    var field = $('#duelField');
    function press(target) {
      var b = target && target.closest ? target.closest('.dopt') : null;
      if (b) duelAnswer(+b.getAttribute('data-p'), +b.getAttribute('data-i'), b);
    }
    // 兩個人可能同時按：用 pointerdown／touchstart（每一根手指都算），不等 click
    if (window.PointerEvent) {
      field.addEventListener('pointerdown', function (e) { if (e.button > 0) return; press(e.target); });
    } else {
      field.addEventListener('touchstart', function (e) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          var t = e.changedTouches[i];
          press(document.elementFromPoint(t.clientX, t.clientY) || t.target);
        }
        if (e.cancelable) e.preventDefault();
      }, { passive: false });
      field.addEventListener('mousedown', function (e) { press(e.target); });
    }
    // 用 Tab 移到按鈕再按 Enter（鍵盤操作）也可以
    field.addEventListener('click', function (e) { if (e.detail === 0) press(e.target); });
    $('#dQuestion').addEventListener('click', function (e) { if (e.target.closest('.say-btn') && dg && dg.q) say(dg.q.w.en); });
    $('#dQuit').addEventListener('click', function () {
      var b = $('#dQuit');
      if (!b.classList.contains('confirm')) { b.classList.add('confirm'); b.textContent = '再按一次離開'; return; }
      if (dg) { dg.over = true; duelStopTimer(); }
      stopSpeech();
      dg = null;
      renderSetup();
      show('setup');
    });
  }
  function duelKey(key) {
    if (!dg || $('#duel').hidden) return false;
    for (var i = 0; i < 2; i++) {
      var k = DUEL_KEYS[i].indexOf(key);
      if (k >= 0) { var b = $all('#dOpts' + i + ' .dopt')[k]; if (b) duelAnswer(i, +b.getAttribute('data-i'), b); return true; }
    }
    return false;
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
      if (e.repeat) return;
      if (duelKey(e.key)) return;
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
      state.books.filter(function (b) { return b.name === lastBookGet(); })[0] ||
      state.books.filter(function (b) { return b.name === CONFIG.DEFAULT_TAB; })[0] || state.books[0];
    selectBook(book);
    var asked = (params.get('lesson') || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    var wantLesson = book.name === want || !want ? asked.filter(function (l) { return state.lessons.indexOf(l) >= 0; }) : [];
    if (!state.usingSample) {
      // 從朗讀頁（或單字練習）帶來的冊課：回朗讀頁時回到這裡
      if (want && book.name === want && wantLesson.length && !WordKit.isExamBook(want)) state.origin = { book: want, lesson: wantLesson[0] };
    }
    if (wantLesson.length) state.sel = wantLesson;
    renderSetup();
    show('setup');
    checkWanted(want);
  }

  function init() {
    Icons.fill();
    WordKit.showClassBadge();
    WordKit.mountClassToggle($('#classToggleHost'));
    if (LR && LR.ui) { LR.ui.mountTag(document.getElementById('learnerTag')); LR.ui.boot(); }
    applySound();
    applyCompact();
    applyFs();
    bindSetup();
    bindBattle();
    bindDuelSetup();
    bindDuel();
    setupVoices();
    if (rawSheet && !sheetId) {
      useSample('網址裡的試算表代碼看不懂。');
      start();
      return;
    }
    var suffix = CONFIG.WORD_TAB_SUFFIX;
    SheetLoader.load(state.sheetId, {
      cache: 'fast',
      timeoutSeconds: CONFIG.FETCH_TIMEOUT_SECONDS,
      tabNames: CONFIG.TABS.map(function (t) { return t + suffix; }).concat(CONFIG.TABS, [CONFIG.VERSION_TAB, WordKit.EXAM_TAB])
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
    closeness: closeness, distractors: distractors, zhMeanings: zhMeanings, spellSlots: spellSlots, spellable: spellable, makeSpell: makeSpell,
    _g: function () { return g; }, _dg: function () { return dg; }, _pickType: function (w) { return pickType(w); }, speedSeconds: speedSeconds, hiddenBossFor: hiddenBossFor, HIDDEN_TYPES: HIDDEN_TYPES, HEROES: HEROES };
})();
