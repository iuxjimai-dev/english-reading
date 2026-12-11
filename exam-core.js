/* ============================================================
 *  會考單字本：資料和規則（一般不需要修改；設定在 config.js 的「會考單字本」區塊）
 *  exam.html 和 battle.html（題目範圍「今天學的字」「需複習的字」）共用。
 *  只有計算、存取，不碰畫面，所以也可以用 Node require 測試。
 *
 *  localStorage「enReadingPractice.exam.v1」：
 *  { v: 1, cur: 學生ID, students: { 學生ID: 學生 } }
 *  學生 = { name, created: 日期, last: 最後一次打開的日期,
 *           set: { daily, adv, spell, grade, focus, method },
 *           w: { 單字key: { b: 盒子 1~6, st: ''／'r'（需複習）／'k'（已學會）, due: 下次複習日, seen: 第一次學的日期, m: 1＝熟記 } },
 *           days: { 日期: { rev: [key], new: [key], rd: [複習做完的 key], nd: [新字學完的 key], night: 睡前看完幾個, done: 打卡, missed, pause, comeback } } }
 *  單字 key＝「英文小寫|詞性」，不分冊別。整個學生物件就是之後「備份碼」要存的內容。
 * ============================================================ */
var ExamCore = (function () {
  'use strict';

  var KEY = 'enReadingPractice.exam.v1';
  var C = typeof CONFIG !== 'undefined' ? CONFIG : {};
  function num(v, d) { return typeof v === 'number' && v > 0 ? v : d; }
  var INTERVALS = (C.EXAM_INTERVALS && C.EXAM_INTERVALS.length === 6) ? C.EXAM_INTERVALS : [1, 2, 4, 7, 15, 30];
  var REVIEW_MAX = num(C.EXAM_REVIEW_MAX, 30);
  var COMEBACK = num(C.EXAM_COMEBACK_REVIEW, 5);
  var DAILY_DEFAULT = num(C.EXAM_DAILY_DEFAULT, 5);
  var KNOWN_BOX = 3, KNOWN_DAYS = 7;   // 自己按「已學會」：放到第 3 盒、7 天後複習
  var AUTO_KNOWN_BOX = 4;               // 小測驗一路答對到第 4 盒，自動算「已學會」

  /* ---------- 日期（用本地時間的 YYYY-MM-DD） ---------- */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var p = String(s).split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]); }
  function addDays(s, n) { var d = new Date(parse(s) + n * 864e5); return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()); }
  function diffDays(a, b) { return Math.round((parse(b) - parse(a)) / 864e5); }   // b 比 a 晚幾天

  /* ---------- 單字比對 ---------- */
  // 括號裡的變化形、「…」、標點都不算：child (children) → child；year(s) old → year old
  function normEn(s) {
    return String(s || '').toLowerCase()
      .replace(/\([^)]*\)|（[^）]*）|\[[^\]]*\]/g, ' ')
      .replace(/…|\.{2,}/g, ' ')
      .replace(/[^a-z' -]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  // 一個單字可能有幾種寫法（autumn / fall）：每一種都拿來比
  function variants(en) {
    var out = [], whole = normEn(en);
    if (whole) out.push(whole);
    String(en || '').split(/\s*[\/／,，;；]\s*/).forEach(function (p) { var v = normEn(p); if (v && out.indexOf(v) < 0) out.push(v); });
    return out;
  }
  function textbookSet(lists) {
    var set = {};
    lists.forEach(function (list) { list.forEach(function (w) { variants(w.en).forEach(function (v) { set[v] = 1; }); }); });
    return set;
  }
  function inTextbook(w, set) { return variants(w.en).some(function (v) { return !!set[v]; }); }
  function wordKey(w) { return String(w.en || '').trim().toLowerCase().replace(/\s+/g, ' ') + '|' + String(w.pos || '').trim().toLowerCase(); }

  /* ---------- 學生 ---------- */
  function emptyStore() { return { v: 1, cur: null, students: {} }; }
  function newStudent(name, today) {
    return { name: String(name || '').trim().slice(0, 20), created: today, last: '',
      set: { daily: DAILY_DEFAULT, adv: false, spell: false, grade: 0, focus: '', method: 'quiz' }, w: {}, days: {} };
  }
  function addStudent(store, name, today) {
    var id = 's' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
    while (store.students[id]) id += 'x';
    store.students[id] = newStudent(name, today);
    store.cur = id;
    return id;
  }
  function removeStudent(store, id) {
    delete store.students[id];
    if (store.cur === id) store.cur = Object.keys(store.students)[0] || null;
  }
  function load(ls) {
    ls = ls || (typeof localStorage !== 'undefined' ? localStorage : null);
    var s = null;
    try { s = JSON.parse(ls.getItem(KEY)); } catch (e) { s = null; }
    if (!s || typeof s !== 'object' || !s.students) s = emptyStore();
    if (s.cur && !s.students[s.cur]) s.cur = Object.keys(s.students)[0] || null;
    return s;
  }
  function save(store, ls) {
    ls = ls || (typeof localStorage !== 'undefined' ? localStorage : null);
    try { ls.setItem(KEY, JSON.stringify(store)); return true; } catch (e) { return false; }
  }

  /* ---------- 單字狀態 ---------- */
  function status(rec) { return !rec ? 'new' : rec.st === 'k' ? 'known' : rec.st === 'r' ? 'review' : 'learning'; }
  function starsOf(rec) { return rec ? (rec.m ? 4 : [0, 0, 1, 2, 3, 3, 4][rec.b] || 0) : 0; }
  function inScope(w, stu) { return w.must || !!stu.set.adv; }

  // 第一次學到（出現過）：第 1 盒、明天複習；之後就不會再當成新字
  function learn(stu, key, today) {
    if (!stu.w[key]) stu.w[key] = { b: 1, st: '', due: addDays(today, INTERVALS[0]), seen: today };
    return stu.w[key];
  }
  // 小測驗、自測、閃卡的結果：答對往下一盒（第 6 盒再答對＝熟記），答錯回第 1 盒、改成「需複習」
  function grade(stu, key, ok, today) {
    var r = stu.w[key] || learn(stu, key, today);
    if (ok) {
      if (r.b >= 6) r.m = 1; else r.b++;
      if (r.st === 'r') r.st = '';
      if (r.b >= AUTO_KNOWN_BOX) r.st = 'k';
      r.due = addDays(today, INTERVALS[r.b - 1]);
    } else {
      r.b = 1; r.st = 'r'; r.m = 0;
      r.due = addDays(today, INTERVALS[0]);
    }
    r.t = today;
    return r;
  }
  // 學生自己按：已學會 → 第 3 盒、7 天後；需複習 → 第 1 盒、今天就可以複習；都不選 → 只拿掉標記
  function mark(stu, key, what, today) {
    var r = stu.w[key];
    if (what === 'known') {
      r = r || (stu.w[key] = { seen: today });
      r.b = Math.max(r.b || 0, KNOWN_BOX); r.st = 'k';
      r.due = addDays(today, KNOWN_DAYS);
    } else if (what === 'review') {
      r = r || (stu.w[key] = { seen: today });
      r.b = 1; r.st = 'r'; r.m = 0; r.due = today;
    } else if (r) r.st = '';
    return r;
  }

  /* ---------- 今日任務 ---------- */
  function dueList(stu, words, today) {
    var seen = {}, out = [];
    words.forEach(function (w) {
      var k = wordKey(w), r = stu.w[k];
      if (seen[k] || !r || !r.due || r.due > today) return;
      seen[k] = 1;
      out.push({ k: k, due: r.due, b: r.b || 1 });
    });
    out.sort(function (a, c) { return a.due < c.due ? -1 : a.due > c.due ? 1 : a.b - c.b; });   // 到期最久的先複習
    return out.map(function (x) { return x.k; });
  }
  // 新字的順序：指定的主題 → 課本出現過的字 → 其他照主題順序
  function newCandidates(stu, words, tbSet) {
    var seen = {}, focus = [], tb = [], rest = [];
    words.forEach(function (w) {
      var k = wordKey(w);
      if (seen[k] || stu.w[k] || !inScope(w, stu)) return;
      seen[k] = 1;
      if (stu.set.focus && w.lesson === stu.set.focus) focus.push(k);
      else if (tbSet && inTextbook(w, tbSet)) tb.push(k);
      else rest.push(k);
    });
    return focus.concat(tb, rest);
  }
  function makeDay(stu, words, today, tbSet) {
    var missed = stu.last && stu.last < today ? diffDays(stu.last, today) - 1 : 0;
    var due = dueList(stu, words, today);
    var pause = due.length > REVIEW_MAX;
    var comeback = missed >= 2;
    var rev = due.slice(0, comeback ? COMEBACK : REVIEW_MAX);
    var nw = pause || comeback ? [] : newCandidates(stu, words, tbSet).slice(0, stu.set.daily || DAILY_DEFAULT);
    return { rev: rev, new: nw, rd: [], nd: [], night: 0, done: false, missed: missed, pause: pause, comeback: comeback, due: due.length };
  }
  function ensureDay(stu, words, today, tbSet) {
    var d = stu.days[today];
    if (!d) {
      d = stu.days[today] = makeDay(stu, words, today, tbSet);
      checkDone(d);
    }
    stu.last = today;
    return d;
  }
  // 改了每天新字數、主題、進階字：今天的新字還沒開始學才重新挑
  function refreshNew(stu, words, today, tbSet) {
    var d = stu.days[today];
    if (!d || d.nd.length || d.pause || d.comeback) return d;
    d.new = newCandidates(stu, words, tbSet).slice(0, stu.set.daily || DAILY_DEFAULT);
    return d;
  }
  // 「再多複習一些」：把還沒排進今天的到期字補進來（總數最多 REVIEW_MAX）
  function moreReview(stu, words, today) {
    var d = stu.days[today];
    dueList(stu, words, today).forEach(function (k) { if (d.rev.length < REVIEW_MAX && d.rev.indexOf(k) < 0 && d.rd.indexOf(k) < 0) d.rev.push(k); });
    d.done = false;
    checkDone(d);
    return d;
  }
  // 「再學幾個新字」：今天的任務做完、沒有暫停時可以多學
  function moreNew(stu, words, today, tbSet, n) {
    var d = stu.days[today];
    var have = {};
    d.new.forEach(function (k) { have[k] = 1; });
    newCandidates(stu, words, tbSet).filter(function (k) { return !have[k]; }).slice(0, n).forEach(function (k) { d.new.push(k); });
    return d;
  }
  function addDone(list, k) { if (list.indexOf(k) < 0) list.push(k); }
  function checkDone(d) {
    var ok = d.rev.every(function (k) { return d.rd.indexOf(k) >= 0; }) && d.new.every(function (k) { return d.nd.indexOf(k) >= 0; });
    if (ok && !d.done) { d.done = true; return true; }   // 剛剛打卡成功
    return false;
  }
  function counts(d) {
    var total = d.rev.length + d.new.length;
    var done = d.rev.filter(function (k) { return d.rd.indexOf(k) >= 0; }).length + d.new.filter(function (k) { return d.nd.indexOf(k) >= 0; }).length;
    return { total: total, done: done };
  }

  /* ---------- 打卡 ---------- */
  function checkins(stu) { return Object.keys(stu.days).filter(function (k) { return stu.days[k].done; }).sort(); }
  function streak(stu, today) {
    var n = 0, d = stu.days[today] && stu.days[today].done ? today : addDays(today, -1);
    while (stu.days[d] && stu.days[d].done) { n++; d = addDays(d, -1); }
    return n;
  }
  function longest(stu) {
    var best = 0, run = 0, prev = null;
    checkins(stu).forEach(function (d) {
      run = prev && diffDays(prev, d) === 1 ? run + 1 : 1;
      best = Math.max(best, run);
      prev = d;
    });
    return best;
  }
  // 斷掉了：之前有打卡，但昨天沒有
  function broken(stu, today) {
    var y = addDays(today, -1);
    return checkins(stu).some(function (d) { return d < today; }) && !(stu.days[y] && stu.days[y].done);
  }
  function dayNumber(stu, today) { return Object.keys(stu.days).filter(function (d) { return d <= today; }).length; }

  /* ---------- 進度 ---------- */
  function progress(stu, words, tbSet) {
    var seen = {}, p = { known: 0, learning: 0, review: 0, fresh: 0, total: 0, mastered: 0, topics: [], tb: { known: 0, total: 0, learned: 0 } }, topics = {};
    words.forEach(function (w) {
      var k = wordKey(w);
      if (seen[k] || !inScope(w, stu)) return;
      seen[k] = 1;
      var r = stu.w[k], st = status(r);
      p.total++;
      if (st === 'known') p.known++; else if (st === 'new') p.fresh++; else { p.learning++; if (st === 'review') p.review++; }
      if (r && r.m) p.mastered++;
      var t = topics[w.lesson];
      if (!t) { t = topics[w.lesson] = { name: w.lesson, total: 0, known: 0, learned: 0 }; p.topics.push(t); }
      t.total++;
      if (st === 'known') t.known++;
      if (st !== 'new') t.learned++;
      if (tbSet && inTextbook(w, tbSet)) { p.tb.total++; if (st === 'known') p.tb.known++; if (st !== 'new') p.tb.learned++; }
    });
    return p;
  }
  // 未來 7 天每天要複習幾個（已經到期的算在明天）
  function week(stu, words, today) {
    var out = [], seen = {}, cnt = {};
    for (var i = 1; i <= 7; i++) cnt[addDays(today, i)] = 0;
    words.forEach(function (w) {
      var k = wordKey(w), r = stu.w[k];
      if (seen[k] || !r || !r.due) return;
      seen[k] = 1;
      var d = r.due <= today ? addDays(today, 1) : r.due;
      if (d in cnt) cnt[d]++;
    });
    Object.keys(cnt).sort().forEach(function (d) { out.push({ date: d, n: cnt[d] }); });
    return out;
  }

  /* ---------- 會考倒數 ---------- */
  // 學生那一屆的會考日期：8 月起算新學年；九年級考「學年結束那年」，八年級 +1 年、七年級 +2 年
  function examYear(grade, today) {
    var y = +today.slice(0, 4), m = +today.slice(5, 7);
    return (m >= 8 ? y + 1 : y) + (grade === 7 ? 2 : grade === 8 ? 1 : 0);
  }
  function examDate(grade, today) {
    var y = examYear(grade, today), list = C.EXAM_DATES || [];
    for (var i = 0; i < list.length; i++) if (String(list[i]).slice(0, 4) === String(y)) return String(list[i]);
    return y + '-05-15';   // 沒列到的年份：用 5 月 15 日估算
  }
  function finishBefore() { var n = C.EXAM_FINISH_BEFORE_DAYS; return typeof n === 'number' && n >= 0 ? n : 30; }
  // 會考倒數建議：用「離背完目標日的天數」算每天幾個新字（只算有中文、在範圍內、還沒學過的字）
  // phase：learn＝建議每天背幾個；final＝目標日已過，進入總複習；done＝範圍都學過了；over＝會考已經過了
  function suggest(stu, words, today) {
    if (!stu.set.grade) return null;
    var date = examDate(stu.set.grade, today), left = diffDays(today, date);
    var target = addDays(date, -finishBefore()), tleft = diffDays(today, target);
    var remain = 0, seen = {};
    words.forEach(function (w) { var k = wordKey(w); if (!seen[k] && inScope(w, stu) && !stu.w[k]) { seen[k] = 1; remain++; } });
    var review = Object.keys(stu.w).filter(function (k) { return stu.w[k].st === 'r'; }).length;
    var out = { date: date, left: left, target: target, tleft: tleft, remain: remain, review: review, perDay: 0 };
    if (left <= 0) out.phase = 'over';
    else if (tleft <= 0) out.phase = 'final';
    else if (!remain) out.phase = 'done';
    else { out.phase = 'learn'; out.perDay = Math.ceil(remain / tleft); }
    return out;
  }

  /* ---------- 單字對戰用：今天學的字、需複習的字 ---------- */
  function todayKeys(stu, today) {
    var d = stu && stu.days[today];
    return d ? d.new.concat(d.rev) : [];
  }
  function reviewKeys(stu, today) {
    if (!stu) return [];
    return Object.keys(stu.w).filter(function (k) { var r = stu.w[k]; return r.st === 'r' || (r.due && r.due <= today); });
  }
  function current(store) { return store && store.cur ? store.students[store.cur] : null; }

  return {
    KEY: KEY, INTERVALS: INTERVALS, REVIEW_MAX: REVIEW_MAX, COMEBACK: COMEBACK, KNOWN_BOX: KNOWN_BOX,
    ymd: ymd, addDays: addDays, diffDays: diffDays,
    normEn: normEn, variants: variants, textbookSet: textbookSet, inTextbook: inTextbook, wordKey: wordKey,
    emptyStore: emptyStore, addStudent: addStudent, removeStudent: removeStudent, load: load, save: save, current: current,
    status: status, starsOf: starsOf, inScope: inScope, learn: learn, grade: grade, mark: mark,
    dueList: dueList, newCandidates: newCandidates, makeDay: makeDay, ensureDay: ensureDay, refreshNew: refreshNew,
    moreReview: moreReview, moreNew: moreNew, addDone: addDone, checkDone: checkDone, counts: counts,
    checkins: checkins, streak: streak, longest: longest, broken: broken, dayNumber: dayNumber,
    progress: progress, week: week, examYear: examYear, examDate: examDate, suggest: suggest, todayKeys: todayKeys, reviewKeys: reviewKeys
  };
})();
if (typeof module !== 'undefined') module.exports = ExamCore;
