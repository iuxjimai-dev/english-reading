/* ============================================================
 *  今日英語練習：挑句子、挑單字、每日紀錄（不碰畫面，Node 可以 require 測試）
 *  規則：先從本課句子依序挑 3 句，再從這 3 句裡找出本課單字表的字（最多 5 個），
 *  不夠時適量補本課還沒練過的必背字（標成「本課其他重要單字」），不硬湊滿。
 *  紀錄：enReadingPractice.daily.v1（和朗讀分數、單字星星等舊紀錄完全分開）
 * ============================================================ */
var DailyCore = (function () {
  'use strict';

  var KEY = 'enReadingPractice.daily.v1';
  var DEF = {
    sentences: 3,    // 每天幾句
    words: 5,        // 每天最多幾個單字
    extra: 2,        // 句子裡的字不夠時，最多補幾個本課其他必背字
    longWords: 40    // 句子很長時：加這一句會超過這麼多個英文字，就少排一句（至少 1 句）
  };

  /* ---------------- 小工具 ---------------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  // 裝置的本地日期 YYYY-MM-DD
  function ymd(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function norm(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
  // 和單字星星（WordKit.Stars）用一樣的 key，才能拿星星排序
  function wordKey(w) { return norm(w.en) + '|' + String(w.zh || '').trim(); }
  // 和朗讀分數一樣的句子 key（課次_編號）
  function sentKey(r) { return r.lesson + '_' + r.id; }
  function scopeKey(sheetId, book, lesson) { return sheetId + '|' + book + '|' + lesson; }
  function countWords(s) { var m = String(s || '').match(/[A-Za-z0-9]+(?:['’][A-Za-z]+)?/g); return m ? m.length : 0; }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function has(arr, x) { return arr.indexOf(x) >= 0; }

  /* ---------------- 單字和句子的配對 ---------------- */
  // 常見不規則動詞、名詞（國中範圍）
  var IRR = {
    be: 'am is are was were been being', have: 'has had having', do: 'does did done doing', go: 'goes went gone going',
    get: 'got gotten', give: 'gave given', take: 'took taken', make: 'made', see: 'saw seen', come: 'came',
    eat: 'ate eaten', drink: 'drank drunk', buy: 'bought', bring: 'brought', think: 'thought', teach: 'taught',
    catch: 'caught', find: 'found', feel: 'felt', leave: 'left', meet: 'met', ride: 'rode ridden', write: 'wrote written',
    drive: 'drove driven', run: 'ran', swim: 'swam swum', sing: 'sang sung', sit: 'sat', stand: 'stood', tell: 'told',
    say: 'said', speak: 'spoke spoken', wear: 'wore worn', win: 'won', lose: 'lost', keep: 'kept', sleep: 'slept',
    spend: 'spent', send: 'sent', build: 'built', begin: 'began begun', break: 'broke broken', choose: 'chose chosen',
    draw: 'drew drawn', fly: 'flew flown flies', forget: 'forgot forgotten', grow: 'grew grown', hear: 'heard', hold: 'held',
    know: 'knew known', lead: 'led', put: 'put', read: 'read', cut: 'cut', hit: 'hit', set: 'set', let: 'let',
    ring: 'rang rung', rise: 'rose risen', sell: 'sold', shine: 'shone', shoot: 'shot', steal: 'stole stolen',
    throw: 'threw thrown', understand: 'understood', wake: 'woke woken', become: 'became', bite: 'bit bitten',
    blow: 'blew blown', feed: 'fed', fight: 'fought', hang: 'hung', hide: 'hid hidden', hurt: 'hurt', lend: 'lent',
    mean: 'meant', pay: 'paid', shake: 'shook shaken', shut: 'shut', sweep: 'swept', swing: 'swung', tear: 'tore torn',
    fall: 'fell fallen', forgive: 'forgave forgiven', freeze: 'froze frozen', lie: 'lay lain lying', lay: 'laid',
    light: 'lit', cost: 'cost', dig: 'dug', stick: 'stuck', strike: 'struck', sink: 'sank sunk', slide: 'slid',
    can: 'could', will: 'would', shall: 'should', may: 'might', die: 'died dying', tie: 'tied tying',
    child: 'children', man: 'men', woman: 'women', foot: 'feet', tooth: 'teeth', mouse: 'mice', person: 'people',
    knife: 'knives', leaf: 'leaves', wife: 'wives', life: 'lives', shelf: 'shelves', half: 'halves', wolf: 'wolves',
    thief: 'thieves', fish: 'fish', sheep: 'sheep', deer: 'deer', potato: 'potatoes', tomato: 'tomatoes', hero: 'heroes',
    good: 'better best', bad: 'worse worst', well: 'better best', many: 'more most', much: 'more most', little: 'less least'
  };
  var NO_INFLECT = { a: 1, an: 1, the: 1, of: 1, to: 1, in: 1, on: 1, at: 1, by: 1, for: 1, with: 1, from: 1, and: 1, or: 1,
    up: 1, as: 1, is: 1, it: 1, me: 1, my: 1, i: 1, so: 1, no: 1, not: 1, too: 1, out: 1, off: 1, into: 1, about: 1, than: 1 };
  var GAP = { sb: 1, sth: 1, someone: 1, something: 1, somebody: 1 };
  var POSS = { "one's": 1, 'ones': 1, "someone's": 1, "sb's": 1 };
  var NOTE_KW = /(過去分詞|過去式|複數|第三人稱單數|第三人稱|三單|現在分詞|動名詞|比較級|最高級)\s*[:：]?\s*([A-Za-z][A-Za-z'’-]*(?:\s*[\/／,，]\s*[A-Za-z][A-Za-z'’-]*)*)/g;

  // 備註裡寫的變化形（過去式 stole、複數 children…）
  function noteForms(note) {
    var out = [], m;
    NOTE_KW.lastIndex = 0;
    while ((m = NOTE_KW.exec(String(note || '')))) {
      m[2].split(/\s*[\/／,，]\s*/).forEach(function (f) { if (f) out.push(f.toLowerCase()); });
    }
    return out;
  }
  // 一個英文字的各種寫法（原形、-s、-ed、-ing、不規則…），回傳正規式字串
  function wordForms(t, extra) {
    var w = t.toLowerCase(), forms = [w];
    if (!NO_INFLECT[w] && /^[a-z]+$/.test(w) && w.length > 1) {
      forms.push(w + 's', w + 'es', w + 'd', w + 'ed', w + 'ing');
      if (/e$/.test(w)) forms.push(w.slice(0, -1) + 'ing', w.slice(0, -1) + 'ed');
      if (/[^aeiou]y$/.test(w)) forms.push(w.slice(0, -1) + 'ies', w.slice(0, -1) + 'ied');
      if (/ie$/.test(w)) forms.push(w.slice(0, -2) + 'ying');
      if (/[^aeiou][aeiou][bdgklmnprtv]$/.test(w)) forms.push(w + w.slice(-1) + 'ed', w + w.slice(-1) + 'ing');
      if (/f$/.test(w)) forms.push(w.slice(0, -1) + 'ves');
      if (/fe$/.test(w)) forms.push(w.slice(0, -2) + 'ves');
      if (IRR[w]) forms = forms.concat(IRR[w].split(' '));
    }
    if (extra) forms = forms.concat(extra);
    var seen = {};
    forms = forms.filter(function (f) { if (seen[f]) return false; seen[f] = 1; return true; });
    forms.sort(function (a, b) { return b.length - a.length; });   // 長的先比，避免只比到前半
    return '(?:' + forms.map(escRe).join('|') + ')';
  }
  var BE_RE = "(?:be|am|is|are|was|were|been|being|[A-Za-z]+['’](?:m|s|re))";
  var POSS_RE = "(?:my|your|his|her|its|our|their|[A-Za-z]+['’]s)";
  var GAP_RE = "(?:[A-Za-z'’]+(?:\\s+[A-Za-z'’]+){0,2})";
  // 單字表的一個字或片語 → 比對用的正規式（括號裡的說明拿掉，/ 分開的寫法都試）
  function matchers(w) {
    if (w._re) return w._re;
    var core = String(w.en || '').replace(/（[^）]*）|\([^)]*\)/g, ' ').replace(/[…~]/g, ' ');
    var notes = noteForms(w.note), list = [];
    core.split(/\s*[\/／]\s*/).forEach(function (alt) {
      var toks = alt.trim().split(/\s+/).map(function (t) { return t.replace(/^[,.!?;:"]+|[,.!?;:"]+$/g, '').replace(/’/g, "'"); })
        .filter(function (t) { return /[a-z]/i.test(t); });
      if (!toks.length) return;
      var firstReal = -1;
      toks.forEach(function (t, i) { if (firstReal < 0 && !GAP[t.toLowerCase()] && !POSS[t.toLowerCase()]) firstReal = i; });
      var parts = toks.map(function (t, i) {
        var lt = t.toLowerCase();
        if (GAP[lt]) return GAP_RE;
        if (POSS[lt]) return POSS_RE;
        if (lt === 'be') return BE_RE;
        // 備註的變化形放在單字本身（單字）或片語的第一個字（動詞片語：shake hands → shook hands）
        return wordForms(t, i === firstReal ? notes : null);
      });
      list.push(new RegExp('(^|[^A-Za-z])(' + parts.join("[\\s,]+") + ')(?![A-Za-z])', 'i'));
    });
    w._re = list;
    return list;
  }
  // 這個字在句子裡的位置 { at, len }（給畫面標出來），找不到回 null
  function findSpan(w, text) {
    var s = String(text || '').replace(/’/g, "'"), res = matchers(w);
    for (var i = 0; i < res.length; i++) {
      var m = res[i].exec(s);
      if (m) return { at: m.index + m[1].length, len: m[2].length };
    }
    return null;
  }
  function inSentence(w, text) { return !!findSpan(w, text); }

  /* ---------------- 挑句子、挑單字 ---------------- */
  // input：{ rows: 本課句子（試算表順序）, words: 本課單字, stars: function(w) 回傳 0～4, today, opts }
  function pickSentences(rows, rec, prev, today, o) {
    var keys = rows.map(sentKey), picks = [], total = 0;
    function add(k) {
      var r = rows[keys.indexOf(k)], n = countWords(r.en);
      if (picks.length && total + n > o.longWords) return false;
      picks.push(k); total += n; return true;
    }
    // 上次沒念完的句子先放回來
    if (prev && prev.date < today) {
      (prev.sents || []).forEach(function (k) {
        if (picks.length < o.sentences && !(prev.sd && prev.sd[k]) && has(keys, k) && !has(picks, k)) add(k);
      });
    }
    // 接著上次排到的地方往下（用上次最後一句的 key 找位置，老師插入新句子也不會亂掉）
    var i;
    if (rec.last && has(keys, rec.last)) i = keys.indexOf(rec.last) + 1;
    else if (rec.last) {   // 上次那一句被老師刪掉了：從第一個還沒念過的句子接著排
      i = 0;
      while (i < keys.length && rec.sdone && rec.sdone[keys[i]]) i++;
    } else i = Math.min(rec.cur || 0, keys.length);
    while (picks.length < o.sentences && i < keys.length) {
      if (has(picks, keys[i])) { i++; continue; }
      if (!add(keys[i])) break;
      rec.last = keys[i]; i++;
    }
    rec.cur = i;
    return picks;
  }

  function pickWords(rows, words, picks, rec, stars, o) {
    var keys = rows.map(sentKey), byKey = {};
    words.forEach(function (w) { byKey[wordKey(w)] = w; });
    var seenW = rec.wseen || {}, linked = [], used = {};
    // 今天的句子裡出現的本課單字（依句子順序）
    picks.forEach(function (sk) {
      var r = rows[keys.indexOf(sk)];
      words.forEach(function (w, wi) {
        var k = wordKey(w);
        if (used[k] || !inSentence(w, r.en)) return;
        used[k] = 1;
        linked.push({ w: w, k: k, s: sk, order: linked.length, wi: wi });
      });
    });
    function star(w) { var s = stars ? stars(w) : 0; return typeof s === 'number' ? s : 0; }
    // 排序：必背先；最近在每日練習沒練過的先；星星少（比較不熟）的先；最後照句子順序
    linked.sort(function (a, b) {
      return (b.w.must ? 1 : 0) - (a.w.must ? 1 : 0) ||
        (seenW[a.k] ? 1 : 0) - (seenW[b.k] ? 1 : 0) ||
        star(a.w) - star(b.w) || a.order - b.order;
    });
    var chosen = linked.slice(0, o.words).map(function (x) { return { k: x.k, s: x.s }; });
    // 不夠時：補本課還沒在每日練習練過的必背字（優先補「本課句子裡都找不到」的字），最多 o.extra 個
    var room = Math.min(o.extra, o.words - chosen.length);
    if (room > 0) {
      var anyLinked = {};
      rows.forEach(function (r) { words.forEach(function (w) { if (!anyLinked[wordKey(w)] && inSentence(w, r.en)) anyLinked[wordKey(w)] = 1; }); });
      var fill = words.map(function (w, wi) { return { w: w, k: wordKey(w), wi: wi }; }).filter(function (x) {
        return x.w.must && !used[x.k] && !seenW[x.k];
      });
      fill.sort(function (a, b) {
        return (anyLinked[a.k] ? 1 : 0) - (anyLinked[b.k] ? 1 : 0) || star(a.w) - star(b.w) || a.wi - b.wi;
      });
      fill.slice(0, room).forEach(function (x) { chosen.push({ k: x.k, s: '' }); });
    }
    return chosen;
  }

  function emptyRec() { return { cur: 0, last: '', round: 1, wseen: {}, sdone: {}, plan: null }; }
  function fixRec(rec) {
    if (!rec || typeof rec !== 'object') rec = emptyRec();
    if (!rec.wseen || typeof rec.wseen !== 'object') rec.wseen = {};
    if (!rec.sdone || typeof rec.sdone !== 'object') rec.sdone = {};
    if (typeof rec.cur !== 'number') rec.cur = 0;
    if (!rec.round) rec.round = 1;
    if (rec.plan && (typeof rec.plan !== 'object' || !Array.isArray(rec.plan.sents) || !Array.isArray(rec.plan.words))) rec.plan = null;
    if (rec.plan) { if (!rec.plan.wd || typeof rec.plan.wd !== 'object') rec.plan.wd = {}; if (!rec.plan.sd || typeof rec.plan.sd !== 'object') rec.plan.sd = {}; }
    return rec;
  }

  function makePlan(rec, input) {
    var o = Object.assign({}, DEF, input.opts || {}), today = input.today || ymd();
    var prev = rec.plan;
    var picks = pickSentences(input.rows, rec, prev, today, o);
    var plan = { date: today, round: rec.round, sents: picks, words: [], wd: {}, sd: {} };
    if (!picks.length) plan.lessonDone = true;   // 本課句子都排過一輪了（不自動換課）
    else plan.words = pickWords(input.rows, input.words || [], picks, rec, input.stars, o);
    rec.plan = plan;
    return plan;
  }

  // 取得今天的計畫：今天已經排好就沿用（教材改了就拿掉不存在的句子、單字），否則排新的
  // 回傳 { rec, plan, created }
  function ensure(store, scope, input) {
    var today = input.today || ymd();
    var rec = fixRec(store.lessons[scope]);
    store.lessons[scope] = rec;
    var p = rec.plan;
    if (p && p.date === today) {
      var keys = input.rows.map(sentKey), wkeys = (input.words || []).map(wordKey);
      var hadS = p.sents.length;
      p.sents = p.sents.filter(function (k) { return has(keys, k); });
      p.words = p.words.filter(function (x) { return x && has(wkeys, x.k); });
      if (!(hadS && !p.sents.length)) return { rec: rec, plan: p, created: false };
    }
    return { rec: rec, plan: makePlan(rec, Object.assign({}, input, { today: today })), created: true };
  }
  // 「從頭再練一輪」：本課句子從第一句重新排
  function restart(store, scope, input) {
    var rec = fixRec(store.lessons[scope]);
    rec.cur = 0; rec.last = ''; rec.round = (rec.round || 1) + 1; rec.plan = null;
    store.lessons[scope] = rec;
    return ensure(store, scope, input);
  }

  /* ---------------- 完成狀況 ---------------- */
  function markWord(rec, k, today) {
    if (!rec.plan) return;
    rec.plan.wd[k] = 1;
    rec.wseen[k] = today || ymd();
  }
  // how：'sr'＝按「我來念」有聽到聲音（網站偵測到朗讀嘗試）；'self'＝學生自己確認念過（沒辦法用語音辨識時）
  function markSent(rec, k, how, today) {
    if (!rec.plan) return;
    if (rec.plan.sd[k] !== 'sr') rec.plan.sd[k] = how === 'sr' ? 'sr' : 'self';
    rec.sdone[k] = today || ymd();
  }
  function progress(plan) {
    plan = plan || { sents: [], words: [], wd: {}, sd: {} };
    var wDone = plan.words.filter(function (x) { return x && plan.wd && plan.wd[x.k]; }).length;
    var sDone = plan.sents.filter(function (k) { return plan.sd && plan.sd[k]; }).length;
    var wTotal = plan.words.length, sTotal = plan.sents.length;
    return {
      wDone: wDone, wTotal: wTotal, sDone: sDone, sTotal: sTotal,
      wLeft: wTotal - wDone, sLeft: sTotal - sDone,
      started: wDone + sDone > 0,
      sentencesDone: sTotal > 0 && sDone === sTotal,
      done: !plan.lessonDone && sTotal > 0 && sDone === sTotal && wDone === wTotal,
      lessonDone: !!plan.lessonDone
    };
  }

  /* ---------------- 每日學習紀錄（階段 2a+） ----------------
   * 在同一份紀錄裡「新增」days 欄位（lessons 完全不動，舊版程式會忽略它）：
   *   since: 第一次記錄的日期
   *   days: { "YYYY-MM-DD": { "試算表|冊別|課次": { w:[單字key], s:[句子key], wt, st, full } } }
   * 日期＝實際完成的那一天（裝置的本地日期）。w／s 同一天不重複。
   * wt／st／full 只在「當天的計畫」（plan.date＝那一天）時記錄：昨天的計畫過了午夜才做完，
   * 完成的字和句子算今天有練習，但不算今天（也不補算昨天）完整完成。 */
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  function strList(a) { return Array.isArray(a) ? a.filter(function (x) { return typeof x === 'string'; }) : []; }
  function addTo(arr, k) { if (arr.indexOf(k) < 0) arr.push(k); }
  function dayEntry(store, date, scope) {
    if (!store.days || typeof store.days !== 'object' || Array.isArray(store.days)) store.days = {};
    var d = store.days[date];
    if (!d || typeof d !== 'object' || Array.isArray(d)) d = store.days[date] = {};
    var e = d[scope];
    if (!e || typeof e !== 'object' || Array.isArray(e)) e = d[scope] = { w: [], s: [] };
    e.w = strList(e.w); e.s = strList(e.s);
    return e;
  }
  // 把今天的計畫（plan.date＝today）完成的字和句子同步進當天紀錄
  function syncPlan(e, plan, today) {
    if (!plan || plan.date !== today || plan.lessonDone) return;
    plan.words.forEach(function (x) { if (x && plan.wd && plan.wd[x.k]) addTo(e.w, x.k); });
    plan.sents.forEach(function (k) { if (plan.sd && plan.sd[k]) addTo(e.s, k); });
    e.wt = plan.words.length; e.st = plan.sents.length;
    if (progress(plan).done) e.full = 1;
  }
  // 完成一個字（kind 'w'）或一個句子（kind 's'）時呼叫；只寫 store，存檔由 commit 負責
  function logItem(store, scope, rec, kind, k, today) {
    today = today || ymd();
    if (!store.since || !DATE_RE.test(store.since) || store.since > today) store.since = today;
    var e = dayEntry(store, today, scope);
    if (k) addTo(kind === 's' ? e.s : e.w, k);
    syncPlan(e, rec && rec.plan, today);
    return e;
  }
  function markWordLog(store, scope, rec, k, today) { markWord(rec, k, today); return logItem(store, scope, rec, 'w', k, today); }
  function markSentLog(store, scope, rec, k, how, today) { markSent(rec, k, how, today); return logItem(store, scope, rec, 's', k, today); }

  // 讀取某一天的紀錄（只讀、不改 store）：只看這份試算表；今天另外併入「今天的計畫」裡已完成的項目
  // （階段 2a 升級上來當天練過的、或另一個分頁剛練的，都看得到；過去的日子不推算）
  function dayView(store, sheetId, date, today) {
    var out = {}, pre = sheetId + '|';
    var d = store && store.days && store.days[date];
    if (d && typeof d === 'object') Object.keys(d).forEach(function (sc) {
      if (sc.indexOf(pre) !== 0) return;
      var e = d[sc];
      if (!e || typeof e !== 'object') return;
      out[sc] = { w: strList(e.w).slice(), s: strList(e.s).slice(), wt: +e.wt || 0, st: +e.st || 0, full: e.full ? 1 : 0 };
    });
    if (date === today && store && store.lessons) Object.keys(store.lessons).forEach(function (sc) {
      if (sc.indexOf(pre) !== 0) return;
      var rec = store.lessons[sc], p = rec && rec.plan;
      if (!p || p.date !== today || p.lessonDone || !Array.isArray(p.sents) || !Array.isArray(p.words)) return;
      var e = out[sc] || { w: [], s: [], wt: 0, st: 0, full: 0 };
      syncPlan(e, fixRec(rec).plan, today);
      out[sc] = e;
    });
    Object.keys(out).forEach(function (sc) { if (!out[sc].w.length && !out[sc].s.length && !out[sc].wt && !out[sc].st) delete out[sc]; });
    return out;
  }
  // 一天的狀態：'none' 尚未學習／'part' 部分完成／'full' 完整完成（至少一課當天任務全部完成）
  function dayStatus(view) {
    var any = false, full = false;
    Object.keys(view).forEach(function (sc) { var e = view[sc]; if (e.w.length || e.s.length) any = true; if (e.full) full = true; });
    return full ? 'full' : any ? 'part' : 'none';
  }
  // 一天的練習量：單字＝當天完成的不重複單字（跨課相同的字只算一次）；句子＝當天完成的不重複句子
  function dayCounts(view) {
    var w = {}, s = {};
    Object.keys(view).forEach(function (sc) {
      view[sc].w.forEach(function (k) { w[k] = 1; });
      view[sc].s.forEach(function (k) { s[sc + '#' + k] = 1; });
    });
    return { w: Object.keys(w).length, s: Object.keys(s).length };
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function monthDays(ym) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7); return new Date(y, m, 0).getDate(); }
  // 月統計（只算這份試算表）：
  //   learn 有學習的天數（部分完成＋完整完成；同一天練幾課都只算 1 天）
  //   full  完整完成每日任務的天數
  //   w／s  每天的練習量加總（同一天重複練不重複算；不同天練同一個字，每天各算一次）
  //   days  { 日期: 'part'|'full' }
  function monthStats(store, sheetId, ym, today) {
    var o = { ym: ym, learn: 0, full: 0, w: 0, s: 0, days: {} };
    for (var d = 1, n = monthDays(ym); d <= n; d++) {
      var date = ym + '-' + pad2(d);
      if (today && date > today) break;
      var v = dayView(store, sheetId, date, today), st = dayStatus(v);
      if (st === 'none') continue;
      var c = dayCounts(v);
      o.days[date] = st; o.learn++; if (st === 'full') o.full++;
      o.w += c.w; o.s += c.s;
    }
    return o;
  }

  /* ---------------- 讀寫 ---------------- */
  // 全站學習者（learner.js）：「我的學習」用原本的 key，其他學習者各自一份
  function curKey() { return (typeof Learner !== 'undefined' && Learner && Learner.key) ? Learner.key(KEY) : KEY; }
  function load(ls) {
    var s = null;
    try { s = JSON.parse(ls.getItem(curKey())); } catch (e) { s = null; }
    if (!s || typeof s !== 'object' || !s.lessons || typeof s.lessons !== 'object') s = { v: 1, lessons: {} };
    return s;
  }
  // 存不進去（私密瀏覽、空間不夠）回 false，網站照常可以用
  function save(ls, store) {
    try { ls.setItem(curKey(), JSON.stringify(store)); return true; } catch (e) { return false; }
  }

  /* ---------------- 合併存檔（階段 2a+） ----------------
   * 存檔前先重新讀一次，把「別的分頁剛存的」合併進來，降低兩個分頁互相蓋掉的機會：
   *   - 其他課（scope）一律用最新讀到的（這個分頁沒有動）
   *   - 這一課：計畫日期較新的優先；同一天同一輪、同樣的句子 → 完成狀況取聯集；否則用這個分頁的
   *   - days：每天每課的單字、句子取聯集，full 任一邊有就算
   * 回傳 { ok, store }：store 是合併後的新物件，呼叫的地方要改用它（rec＝store.lessons[scope]）。 */
  function sameList(a, b) { return Array.isArray(a) && Array.isArray(b) && a.join('\n') === b.join('\n'); }
  function mergeRec(mine, disk) {
    if (!disk || typeof disk !== 'object') return mine;
    disk = fixRec(JSON.parse(JSON.stringify(disk)));
    var mp = mine.plan, dp = disk.plan;
    if (!dp) return mine;
    if (!mp) return disk;
    if (dp.date > mp.date || (dp.date === mp.date && (dp.round || 1) > (mp.round || 1))) return disk;
    if (dp.date === mp.date && (dp.round || 1) === (mp.round || 1) && sameList(dp.sents, mp.sents)) {
      Object.keys(dp.wd || {}).forEach(function (k) { if (dp.wd[k]) mp.wd[k] = 1; });
      Object.keys(dp.sd || {}).forEach(function (k) { if (dp.sd[k] && mp.sd[k] !== 'sr') mp.sd[k] = dp.sd[k] === 'sr' ? 'sr' : 'self'; });
      ['wseen', 'sdone'].forEach(function (f) {
        Object.keys(disk[f] || {}).forEach(function (k) { if (!mine[f][k] || disk[f][k] > mine[f][k]) mine[f][k] = disk[f][k]; });
      });
    }
    return mine;
  }
  function mergeDays(into, from) {
    if (!from || typeof from !== 'object') return;
    if (from.since && DATE_RE.test(from.since) && (!into.since || from.since < into.since)) into.since = from.since;
    var fd = from.days;
    if (!fd || typeof fd !== 'object' || Array.isArray(fd)) return;
    Object.keys(fd).forEach(function (date) {
      if (!DATE_RE.test(date) || !fd[date] || typeof fd[date] !== 'object') return;
      Object.keys(fd[date]).forEach(function (sc) {
        var f = fd[date][sc];
        if (!f || typeof f !== 'object') return;
        var e = dayEntry(into, date, sc);
        strList(f.w).forEach(function (k) { addTo(e.w, k); });
        strList(f.s).forEach(function (k) { addTo(e.s, k); });
        if (+f.wt > (+e.wt || 0)) e.wt = +f.wt;
        if (+f.st > (+e.st || 0)) e.st = +f.st;
        if (f.full) e.full = 1;
      });
    });
  }
  function commit(ls, store, scope) {
    var disk = load(ls), out = disk;
    var mine = JSON.parse(JSON.stringify(store));
    if (scope && mine.lessons[scope]) out.lessons[scope] = mergeRec(fixRec(mine.lessons[scope]), disk.lessons[scope]);
    mergeDays(out, mine);
    // 這個分頁有、但最新讀到的沒有的課（例如紀錄被清掉之後）也補回去
    Object.keys(mine.lessons).forEach(function (sc) { if (!out.lessons[sc]) out.lessons[sc] = mine.lessons[sc]; });
    out.v = out.v || 1;
    return { ok: save(ls, out), store: out };
  }

  return {
    KEY: KEY, DEF: DEF, IRR: IRR,
    ymd: ymd, wordKey: wordKey, sentKey: sentKey, scopeKey: scopeKey, countWords: countWords,
    noteForms: noteForms, matchers: matchers, findSpan: findSpan, inSentence: inSentence,
    pickSentences: pickSentences, pickWords: pickWords, makePlan: makePlan, ensure: ensure, restart: restart,
    markWord: markWord, markSent: markSent, progress: progress, fixRec: fixRec,
    load: load, save: save,
    logItem: logItem, markWordLog: markWordLog, markSentLog: markSentLog, commit: commit,
    dayView: dayView, dayStatus: dayStatus, dayCounts: dayCounts, monthStats: monthStats, monthDays: monthDays
  };
})();
if (typeof module !== 'undefined') module.exports = DailyCore;
