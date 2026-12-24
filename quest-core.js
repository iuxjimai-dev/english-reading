/* ============================================================
 *  單字遊戲的出題規則（單字對戰 battle.html、答單字打怪 monster/ 共用，一般不需要修改）
 *  不碰畫面、不存資料，Node 可以直接 require 測試。
 *
 *  1. pickDeck：一場只練幾個字（不是整課隨機抽）。先挑比較不熟的、還沒遇過的（必背優先）、
 *     快忘記的，再配一兩個熟的字建立信心；剛剛那一場答對的字排到後面，所以連打幾場會把整課練過一輪。
 *  2. createRun：同一個字會由簡單到難再出現
 *       第 0 級 看英文選中文 → 第 1 級 看中文選英文／聽發音 → 第 2 級 拼一個字母 → 第 3 級 拼兩個字母
 *     已經熟的字直接從難一點的題型開始；答錯就降一級，過兩題再考一次。
 * ============================================================ */
var QuestCore = (function () {
  'use strict';

  var DAY = 86400000;
  var FORGET_DAYS = [0, 0, 2, 5, 12];   // 幾顆星的字，幾天沒練就算「快忘記了」
  var MAX_LV = 3;

  function shuffleWith(a, rnd) {
    a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // 這個字現在屬於哪一類：weak 要加強、fresh 還沒遇過、fade 快忘記了、solid 熟了
  function kindOf(info, now) {
    var s = (info && info.s) || 0, t = (info && info.t) || 0;
    if (!t) return 'fresh';
    if (s <= 1) return 'weak';
    return now - t >= FORGET_DAYS[Math.min(4, s)] * DAY ? 'fade' : 'solid';
  }

  /**
   * 挑一場要練的單字。
   * opts.info(w)   → { s: 0～4 顆星, t: 上次練習時間 }（沒有就當成還沒遇過）
   * opts.recent(w) → 這次打開網頁後，剛練過而且答對的次數（0＝沒有）
   */
  function pickDeck(words, n, opts) {
    opts = opts || {};
    var rnd = opts.random || Math.random, now = opts.now || Date.now();
    var info = opts.info || function () { return null; }, recent = opts.recent || function () { return 0; };
    var g = { weak: [], fresh: [], fade: [], solid: [] }, seen = {};
    shuffleWith(words, rnd).forEach(function (w) {
      var id = String(w.en).toLowerCase() + '|' + w.zh;
      if (seen[id]) return;                    // 同一個字在兩課都有時只算一次
      seen[id] = 1;
      var x = info(w) || { s: 0, t: 0 };
      g[kindOf(x, now)].push({ w: w, s: x.s || 0, t: x.t || 0, r: recent(w) || 0 });
    });
    function by(f) { return function (a, b) { return a.r - b.r || f(a, b); }; }
    g.weak.sort(by(function (a, b) { return a.s - b.s || a.t - b.t; }));
    g.fresh.sort(by(function (a, b) { return (b.w.must ? 1 : 0) - (a.w.must ? 1 : 0); }));
    g.fade.sort(by(function (a, b) { return a.t - b.t; }));
    g.solid.sort(by(function (a, b) { return a.t - b.t; }));
    n = Math.min(n, Object.keys(seen).length);
    // 比例（以 8 個字為例）：要加強 3、還沒遇過 3、快忘記 1、熟的 1；哪一類不夠就用其他類補
    var quota = { weak: Math.round(n * 0.375), fresh: Math.round(n * 0.375), fade: Math.round(n * 0.125), solid: Math.round(n * 0.125) };
    var out = [];
    // 每一類先拿「剛剛沒練過」的
    ['weak', 'fresh', 'fade', 'solid'].forEach(function (k) {
      for (var i = 0; i < quota[k] && g[k].length && g[k][0].r === 0 && out.length < n; i++) out.push(g[k].shift());
    });
    var rest = g.weak.concat(g.fresh, g.fade, g.solid), order = { weak: 0, fresh: 1, fade: 2, solid: 3 };
    rest.sort(function (a, b) {
      return a.r - b.r || order[kindOf(a, now)] - order[kindOf(b, now)];
    });
    while (out.length < n && rest.length) out.push(rest.shift());
    // 熟一點的字排在最前面暖身，其他打散
    out = shuffleWith(out, rnd);
    for (var i = 0; i < out.length; i++) if (out[i].s >= 2) { out.unshift(out.splice(i, 1)[0]); break; }
    return out.map(function (x) { return x.w; });
  }

  // 幾顆星的字從第幾級開始；hard＝挑戰以上，熟的字再難一級
  function startLevel(stars, hard) {
    var lv = stars >= 4 ? 2 : stars >= 2 ? 1 : 0;
    if (hard && stars >= 1) lv++;
    return Math.min(MAX_LV - 1, lv);
  }

  /**
   * 一場的出題順序。
   * opts：stars(w) 幾顆星、canListen（有沒有語音）、spellable(w)、hard、boss（隱藏魔王：一開始就出難的）、random
   * next(progress)：progress＝魔王被打掉幾成（0～1）；回傳 { w, type: en2zh|zh2en|listen|spell, lv, retry }
   * answer(ok)：告訴它剛剛那一題對不對
   */
  function createRun(deck, opts) {
    opts = opts || {};
    var rnd = opts.random || Math.random, qi = 0, cur = null;
    var stars = opts.stars || function () { return 0; }, spellable = opts.spellable || function () { return true; };
    var list = deck.map(function (w) {
      var lv = startLevel(stars(w), !!opts.hard);
      if (opts.boss) lv = Math.max(1, lv) + (rnd() < 0.5 ? 1 : 0);
      return { w: w, lv: Math.min(MAX_LV, lv), last: -99, due: 0, seen: 0, wrong: 0, used: {} };
    });

    function pickItem(p) {
      var due = list.filter(function (x) { return x.due && qi >= x.due; }).sort(function (a, b) { return a.due - b.due; });
      if (due.length) return due[0];
      var fresh = list.filter(function (x) { return !x.seen; });
      var gap = list.length < 2 ? 1 : Math.max(2, Math.min(3, list.length - 1));   // 同一個字至少隔幾題
      var again = list.filter(function (x) { return x.seen && !x.due && qi - x.last >= gap; });
      var pFresh = p < 0.2 ? 1 : p < 0.6 ? 0.65 : 0.4;
      if (fresh.length && (!again.length || rnd() < pFresh)) return fresh[0];
      if (again.length) {                                        // 越久沒出現的越先；快打倒時先出難的
        again.sort(function (a, b) { return p >= 0.67 ? b.lv - a.lv || a.last - b.last : a.last - b.last; });
        return again[0];
      }
      var any = list.filter(function (x) { return x !== cur; }).sort(function (a, b) { return a.last - b.last; });
      return any[0] || list[0];
    }

    function typeOf(x) {
      var sp = spellable(x.w), listen = !!opts.canListen && (qi > 3 || opts.boss);
      if (x.lv <= 0) return 'en2zh';
      if (x.lv >= 2 && sp && !(x.used.spell && !x.used.zh2en && rnd() < 0.5)) return 'spell';
      // 第 1 級：看中文選英文、聽發音輪流
      if (!listen) return 'zh2en';
      if (x.used.zh2en && !x.used.listen) return 'listen';
      if (x.used.listen && !x.used.zh2en) return 'zh2en';
      return rnd() < 0.5 ? 'listen' : 'zh2en';
    }

    return {
      next: function (progress) {
        qi++;
        var x = pickItem(progress || 0), retry = !!x.due;
        var type = typeOf(x);
        x.due = 0; x.seen++; x.last = qi; x.used[type] = (x.used[type] || 0) + 1;
        cur = x;
        return { w: x.w, type: type, lv: x.lv, retry: retry };
      },
      answer: function (ok) {
        if (!cur) return;
        if (ok) cur.lv = Math.min(MAX_LV, cur.lv + 1);
        else { cur.lv = Math.max(0, cur.lv - 1); cur.wrong++; cur.due = qi + 3; }
      },
      list: function () { return list; }
    };
  }

  // 拼法長得像的字（看中文選英文時混進選項，不能只看開頭就猜）：開頭相同、長度差不多、相鄰字母重疊多
  function lookScore(a, b) {
    a = String(a).toLowerCase().replace(/[^a-z]/g, ''); b = String(b).toLowerCase().replace(/[^a-z]/g, '');
    if (!a || !b || a === b) return 0;
    var set = {}, hit = 0, i;
    for (i = 0; i < a.length - 1; i++) set[a.substr(i, 2)] = (set[a.substr(i, 2)] || 0) + 1;
    for (i = 0; i < b.length - 1; i++) if (set[b.substr(i, 2)] > 0) { set[b.substr(i, 2)]--; hit++; }
    return hit * 2 / Math.max(1, a.length + b.length - 2) + (a[0] === b[0] ? 0.3 : 0) + (a.slice(-2) === b.slice(-2) ? 0.15 : 0) - Math.abs(a.length - b.length) * 0.06;
  }
  function lookalikes(w, pool, n) {
    var seen = {};
    return pool.map(function (x) { return { x: x, v: lookScore(w.en, x.en) }; }).filter(function (o) {
      var k = String(o.x.en).toLowerCase();
      if (o.v < 0.3 || seen[k]) return false;
      return (seen[k] = 1);
    }).sort(function (a, b) { return b.v - a.v; }).slice(0, n).map(function (o) { return o.x; });
  }

  // 看中文選英文的 3 個錯誤選項：混一兩個拼法長得像的字，其他照原本的規則（K＝WordKit）。湊不滿就回傳 null
  function trickyOptions(w, pool, K, nLook) {
    var picks = [], by = {};
    function norm(s) { return String(s).toLowerCase().trim(); }
    function add(x) { if (picks.length < 3 && x && K.closeness(w, x) < 1 && picks.every(function (y) { return K.closeness(x, y) < 1 && norm(x.en) !== norm(y.en); })) picks.push(x); }
    lookalikes(w, pool, 6).forEach(function (x) { if (picks.length < (nLook || 2)) add(x); });
    pool.forEach(function (x) { by[norm(x.en)] = x; });
    K.distractors(w, 'en', 8, pool).forEach(function (en) { add(by[norm(en)]); });
    return picks.length === 3 ? picks.map(function (x) { return x.en; }) : null;
  }

  return { trickyOptions: trickyOptions, pickDeck: pickDeck, createRun: createRun, startLevel: startLevel, kindOf: kindOf, lookScore: lookScore, lookalikes: lookalikes, MAX_LV: MAX_LV };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = QuestCore;
