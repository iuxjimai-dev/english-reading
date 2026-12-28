/* ============================================================
 *  文法練習的規則（grammar.html 用，一般不需要修改）
 *  只有資料和規則，不碰畫面；Node 可以 require 來測試。
 *
 *  題目：試算表「文法題庫」分頁（CONFIG.GRAMMAR_TAB）
 *    冊別、課次、文法點、題號、題型、題目、選項、答案、解析（老師審題欄不讀）
 *    題型：二選一、四選一（題目用 ___ 當空格）、重組（題目寫中文，答案用 / 分塊）、
 *          抓兇手（題目用 / 分塊，答案寫「錯的 → 對的」）
 *  教學卡：試算表「文法教學」分頁（CONFIG.GRAMMAR_CARD_TAB）
 *    冊別、課次、文法點、卡片、變化、積木句、中文、重點
 *    積木句：英文｜顏色｜中文，用 / 分塊，用 // 換行（和「句型積木」同一套寫法）
 * ============================================================ */
var GrammarCore = (function () {
  'use strict';

  var ROLES = { '橘': 'who', '綠': 'do', '淺綠': 'aux', '藍': 'what', '紫': 'where', '黃': 'when', '粉紅': 'how', '灰': 'other' };
  var ROLE_NAMES = { who: '主角', 'do': '動作', aux: '助動詞', what: '受害者／什麼', where: '哪裡', when: '時間', how: '怎麼樣', other: '其他' };
  var TYPES = { '二選一': 'two', '四選一': 'four', '重組': 'order', '抓兇手': 'culprit' };
  var TYPE_ORDER = ['two', 'order', 'culprit', 'four'];     // 一局裡由簡單到難
  var DEF_ROUND = { two: 4, order: 2, culprit: 1, four: 1 };

  function str(v) { return String(v == null ? '' : v).trim(); }
  function same(a, b) { return str(a).replace(/[’‘]/g, "'").toLowerCase() === str(b).replace(/[’‘]/g, "'").toLowerCase(); }
  function pieces(s) { return str(s).split(/\s*\/\s*/).filter(Boolean); }
  // 最後一塊的句尾標點拿下來，另外顯示（不然看標點就知道哪一塊是最後）。p.m.、a.m. 這種縮寫的點不拿
  function cutEnd(list) {
    var out = list.slice(), end = '', i = out.length - 1, m;
    if (i >= 0 && (m = /^(.*?[^.?!])([.?!]+)$/.exec(out[i])) && !/\b[ap]\.m\.$/i.test(out[i])) { out[i] = m[1]; end = m[2]; }
    return { list: out, end: end };
  }

  /* ---------- 讀分頁 ---------- */
  function rowsOf(table, need) {
    var hi = -1, head = [];
    for (var i = 0; i < Math.min(5, (table || []).length); i++) {
      var h = table[i].map(str);
      if (need.every(function (n) { return h.indexOf(n) >= 0; })) { hi = i; head = h; break; }
    }
    if (hi < 0) return null;
    return table.slice(hi + 1).map(function (r) {
      var o = {};
      head.forEach(function (n, i) { if (n && !(n in o)) o[n] = str(r[i]); });
      return o;
    });
  }
  function pointKey(book, lesson, name) { return book + '|' + lesson + '|' + name; }

  // 一題 → 程式用的格式；寫法有問題回傳 { bad: 原因 }
  function toQuestion(r) {
    var type = TYPES[r['題型']], q = { id: r['題號'], type: type, text: r['題目'], why: r['解析'] || '' };
    if (!type) return { bad: '題型看不懂' };
    if (!q.id) return { bad: '沒有題號' };
    if (!q.text || !r['答案']) return { bad: '題目或答案是空的' };
    if (type === 'two' || type === 'four') {
      q.options = pieces(r['選項']);
      q.answer = r['答案'];
      if (q.text.indexOf('___') < 0) return { bad: '題目沒有 ___' };
      if (q.options.length < 2) return { bad: '選項不到兩個' };
      if (q.options.filter(function (o) { return same(o, q.answer); }).length !== 1) return { bad: '答案不在選項裡' };
    } else if (type === 'order') {
      var c = cutEnd(pieces(r['答案']));
      q.parts = c.list; q.end = c.end;
      if (q.parts.length < 2) return { bad: '答案要用 / 分成兩塊以上' };
    } else {
      var L = lines(q.text), d = cutEnd(pieces(L.list.join(' '))), ab = r['答案'].split(/\s*(?:→|->)\s*/);
      q.parts = d.list; q.end = d.end; q.hint = L.hint;      // 中文意思寫在句子後面的（）裡
      if (ab.length !== 2 || !ab[0] || !ab[1]) return { bad: '答案要寫成「錯的 → 對的」' };
      var hit = [];
      q.parts.forEach(function (p, i) { if (same(p, ab[0])) hit.push(i); });
      if (hit.length !== 1) return { bad: '「' + ab[0] + '」要剛好是題目裡的一塊' };
      q.wrong = hit[0]; q.fix = ab[1] === '刪掉' ? '' : ab[1];
    }
    return q;
  }

  // 整個分頁 → { points: [{ key, book, lesson, name, qs, cards }], bad: [{ where, why }] }
  function parse(qTable, cardTable) {
    var points = [], byKey = {}, bad = [];
    function point(r) {
      var k = pointKey(r['冊別'], r['課次'], r['文法點']);
      if (!byKey[k]) { byKey[k] = { key: k, book: r['冊別'], lesson: r['課次'], name: r['文法點'], qs: [], cards: [] }; points.push(byKey[k]); }
      return byKey[k];
    }
    var rows = rowsOf(qTable, ['冊別', '課次', '文法點', '題號', '題型', '題目', '答案']) || [];
    rows.forEach(function (r) {
      if (!r['冊別'] && !r['文法點'] && !r['題目']) return;
      var where = [r['冊別'], r['課次'], r['文法點'], '第 ' + r['題號'] + ' 題'].join(' ');
      if (!r['冊別'] || !r['課次'] || !r['文法點']) { bad.push({ where: where, why: '冊別、課次、文法點沒有填完' }); return; }
      var q = toQuestion(r), p;
      if (q.bad) { bad.push({ where: where, why: q.bad }); return; }
      p = point(r);
      if (p.qs.some(function (x) { return x.id === q.id; })) { bad.push({ where: where, why: '題號重複' }); return; }
      p.qs.push(q);
    });
    (rowsOf(cardTable, ['冊別', '課次', '文法點', '卡片', '積木句']) || []).forEach(function (r) {
      if (!r['積木句'] || !r['文法點']) return;
      var k = pointKey(r['冊別'], r['課次'], r['文法點']);
      if (!byKey[k]) return;                       // 還沒有題目的文法點先不顯示
      var s = parseBlocks(r['積木句']);
      if (!s) { bad.push({ where: k.replace(/\|/g, ' ') + ' 教學卡', why: '積木句看不懂' }); return; }
      var cards = byKey[k].cards, c = cards[cards.length - 1];
      if (!c || c.title !== r['卡片']) { c = { title: r['卡片'], vars: [] }; cards.push(c); }
      c.vars.push({ label: r['變化'] || '例句', blocks: s.blocks, end: s.end, zh: r['中文'] || '', tip: r['重點'] || '' });
    });
    return { points: points, bad: bad };
  }

  // 「I｜橘｜我 / am｜綠｜是 // …」→ { blocks: [{ t, role, zh, key: [關鍵字], br }], end }
  function parseBlocks(s) {
    var blocks = [], ok = true, end = '';
    str(s).replace(/\/\//g, '/\u0002').split('/').forEach(function (p) {
      p = p.trim();
      var br = p.charAt(0) === '\u0002';
      p = p.replace('\u0002', '').trim();
      if (!p) return;
      var a = p.split('｜').map(str);
      if (a.length < 2 || !ROLES[a[1]]) { ok = false; return; }
      blocks.push({ t: a[0], role: ROLES[a[1]], zh: a[2] || '', br: br && blocks.length > 0 });
    });
    if (!ok || !blocks.length) return null;
    var last = blocks[blocks.length - 1], m = /^(.*?)([.?!]+)$/.exec(last.zh || last.t);
    if (m) { end = m[2]; if (last.zh) last.zh = m[1]; else last.t = m[1]; }
    return { blocks: blocks, end: end };
  }
  function blockText(s) { return s.blocks.map(function (b) { return b.t.replace(/[【】]/g, ''); }).join(' ') + s.end; }

  /* ---------- 完整的句子（顯示、念出來） ---------- */
  function fill(text, answer) {
    var a = str(answer).split(/\s*;\s*/), i = 0;
    return text.replace(/_{3,}/g, function () { return a.length > 1 ? (a[i++] || '') : answer; });
  }
  function solved(q) {
    if (q.type === 'two' || q.type === 'four') return fill(q.text, q.answer);
    if (q.type === 'order') return q.parts.join(' ') + q.end;
    return q.parts.map(function (p, i) { return i === q.wrong ? q.fix : p; }).filter(Boolean).join(' ') + q.end;
  }
  // 念的時候不念中文提示和 A:、B:
  function speech(q) {
    return solved(q).replace(/（[^）]*）/g, '').replace(/(^|\s)[AB][:：]\s*/g, '$1').replace(/\s+/g, ' ').trim();
  }
  // 對話題分行；中文提示另外放
  function lines(text) {
    var hint = '';
    var t = str(text).replace(/（([^）]*)）/g, function (m, h) { hint = h; return ''; });
    return { list: t.split(/\s+(?=B[:：])/).map(str).filter(Boolean), hint: hint };
  }

  /* ---------- 選題 ----------
   * rec.q[題號] = [上次第一次作答對不對（1／0）, 時間]。
   * 同一種題型裡：上次答錯的最先，再來是沒做過的，最後才是答對過的（最久沒做的先）。 */
  function shuffle(a, rnd) {
    a = a.slice(); rnd = rnd || Math.random;
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  /* 選項排位置：每次都打亂，而且這一輪裡正確答案平均分到每個位置，
   * 同一題再出現時（例如答錯再練）答案不會在上次的位置。不是固定輪流，所以猜不到。判斷對錯一律看文字，不看位置。
   * var place = placer(); place(選項, 答案, 題目 key, 比較函式) → 排好的新陣列 */
  function placer(rnd) {
    rnd = rnd || Math.random;
    var count = {}, last = {};
    function mix(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    return function (opts, answer, key, same) {
      same = same || function (a, b) { return a === b; };
      var n = opts.length, ai = -1;
      for (var i = 0; i < n; i++) if (ai < 0 && same(opts[i], answer)) ai = i;
      if (ai < 0 || n < 2) return mix(opts);
      var rest = mix(opts.filter(function (_, i) { return i !== ai; }));
      // 不完全輪流（不然學生猜得到）：用得比最少的位置多 2 次以上才排除
      var ok = [], pos = [], min = Infinity, k = key != null ? n + '|' + key : null;
      for (var p = 0; p < n; p++) if (!(k && last[k] === p)) { ok.push(p); min = Math.min(min, count[n + ':' + p] || 0); }
      ok.forEach(function (p) { if ((count[n + ':' + p] || 0) <= min + 1) pos.push(p); });
      var at = pos[Math.floor(rnd() * pos.length)];
      count[n + ':' + at] = (count[n + ':' + at] || 0) + 1;
      if (k) last[k] = at;
      rest.splice(at, 0, opts[ai]);
      return rest;
    };
  }
  function pick(point, rec, round, rnd) {
    var R = (rec && rec.q) || {}, want = round || DEF_ROUND, used = {}, out = [], total = 0;
    function rank(q) { var r = R[q.id]; return !r ? 1 : r[0] ? 2 : 0; }
    function sorted(list) {
      return shuffle(list, rnd).sort(function (a, b) {
        var d = rank(a) - rank(b);
        return d || (rank(a) === 2 ? (R[a.id][1] || 0) - (R[b.id][1] || 0) : 0);
      });
    }
    TYPE_ORDER.forEach(function (t) {
      total += want[t] || 0;
      sorted(point.qs.filter(function (q) { return q.type === t; })).slice(0, want[t] || 0).forEach(function (q) { used[q.id] = 1; out.push(q); });
    });
    // 某種題型不夠：用其他還沒選到的補
    sorted(point.qs.filter(function (q) { return !used[q.id]; })).slice(0, Math.max(0, total - out.length)).forEach(function (q) { out.push(q); });
    // 題型照由簡單到難的順序；同一種題型裡的出題順序每次打亂（挑哪幾題仍是答錯的優先）
    var rest = out.filter(function (q) { return TYPE_ORDER.indexOf(q.type) < 0; });
    return TYPE_ORDER.reduce(function (acc, t) {
      return acc.concat(shuffle(out.filter(function (q) { return q.type === t; }), rnd));
    }, []).concat(shuffle(rest, rnd));
  }
  // 重組：打亂後不能剛好是正確順序（相同文字的塊視為一樣）
  function mix(parts, rnd) {
    var idx = parts.map(function (_, i) { return i; }), r = idx;
    for (var n = 0; n < 12; n++) {
      r = shuffle(idx, rnd);
      if (r.some(function (v, i) { return parts[v] !== parts[i]; })) return r;
    }
    return idx.slice().reverse();
  }
  function checkOrder(q, placed) {
    return placed.map(function (v, i) { return v != null && q.parts[v] === q.parts[i]; });
  }

  /* ---------- 紀錄 ----------
   * { v: 1, sheets: { 試算表ID: { '冊別|課次|文法點': { q: { 題號: [對錯, 時間] }, n: 練了幾局, d: 最後日期 } } } } */
  function clean(store) {
    var s = store && typeof store === 'object' && !Array.isArray(store) ? store : {};
    if (!s.sheets || typeof s.sheets !== 'object' || Array.isArray(s.sheets)) s.sheets = {};
    s.v = 1;
    return s;
  }
  function recOf(store, sheet, key) {
    var a = store && store.sheets && store.sheets[sheet], r = a && a[key];
    return r && typeof r === 'object' && r.q && typeof r.q === 'object' ? r : { q: {}, n: 0, d: '' };
  }
  function recFor(store, sheet, key) {
    clean(store);
    if (!store.sheets[sheet] || typeof store.sheets[sheet] !== 'object') store.sheets[sheet] = {};
    var r = recOf(store, sheet, key);
    store.sheets[sheet][key] = r;
    return r;
  }
  function mark(store, sheet, key, id, ok, now) { recFor(store, sheet, key).q[id] = [ok ? 1 : 0, now || Date.now()]; return store; }
  function endRound(store, sheet, key, day) { var r = recFor(store, sheet, key); r.n = (r.n || 0) + 1; r.d = day || ''; return store; }
  // 學會幾題（最近一次第一次作答就對）、整個文法點算不算學會（八成）
  function progress(point, rec) {
    var got = 0, seen = 0, need = Math.ceil(point.qs.length * 0.8);
    point.qs.forEach(function (q) { var r = rec.q[q.id]; if (r) { seen++; if (r[0]) got++; } });
    return { got: got, seen: seen, total: point.qs.length, need: need, done: point.qs.length > 0 && got >= need };
  }

  var api = {
    ROLE_NAMES: ROLE_NAMES, TYPE_ORDER: TYPE_ORDER, DEF_ROUND: DEF_ROUND, pointKey: pointKey,
    parse: parse, toQuestion: toQuestion, parseBlocks: parseBlocks, blockText: blockText, same: same,
    fill: fill, solved: solved, speech: speech, lines: lines,
    shuffle: shuffle, placer: placer, pick: pick, mix: mix, checkOrder: checkOrder,
    clean: clean, recOf: recOf, mark: mark, endRound: endRound, progress: progress
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();
