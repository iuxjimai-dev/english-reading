/* ============================================================
 *  會考單字本：資料和規則（一般不需要修改；設定在 config.js 的「會考單字本」區塊）
 *  exam.html 和 battle.html（題目範圍「今天學的字」「需複習的字」）共用。
 *  只有計算、存取，不碰畫面，所以也可以用 Node require 測試。
 *
 *  localStorage「enReadingPractice.exam.v1」：
 *  { v: 1, cur: 學生ID, students: { 學生ID: 學生 } }
 *  學生 = { name, created: 日期, last: 最後一次打開的日期,
 *           set: { daily, adv, spell, grade, focus, method },
 *           w: { 單字key: { b: 盒子 1~6, st: ''／'r'（錯題本）／'k'（已學會）, due: 下次複習日, seen: 第一次學的日期, t: 上次作答日,
 *                          m: 1＝熟記, md: 熟記的日期, x: 錯幾次, c: 在錯題本裡連續答對幾次 } },
 *           days: { 日期: { rev: [key], new: [key], rd: [複習做完的 key], nd: [新字學完的 key], night: 睡前看完幾個, done: 打卡, missed, pause, comeback } },
 *           stats: { 日期: { n: 新學字數, q: 練習題數, c: 答對題數, ck: 打卡, m: 熟記字數 } },
 *           weeks: { 週一的日期: { best: 最高分, plays: 玩幾次, date: 第一次完成的日期, last } } }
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
  var BOOK_PASS = num(C.EXAM_BOOK_PASS, 2);   // 錯題本：連續答對幾次就畢業
  var SCREEN_N = num(C.EXAM_SCREEN_COUNT, 10), SCREEN_PASS = num(C.EXAM_SCREEN_PASS, 9);   // 快速篩選：抽幾題、答對幾題算過
  var WEEKLY_N = num(C.EXAM_WEEKLY_COUNT, 20); // 每週挑戰幾題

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
      set: { daily: DAILY_DEFAULT, adv: false, spell: false, grade: 0, focus: '', method: 'quiz' }, w: {}, days: {}, stats: {}, weeks: {} };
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

  /* ---------- 合併存檔（全站學習者整合） ----------
   * 原本的 save 是把記憶體裡的整份寫回去：兩個分頁同時開著時，後存的會把另一個分頁剛練的蓋掉。
   * commit 改成：先重新讀最新的，「其他學生」一律用最新讀到的；「這個學生」做三方合併：
   *   base＝這個分頁上次讀到／存進去的樣子，mine＝這個分頁現在的樣子，disk＝最新讀到的樣子。
   *   - 單字（w）、每週挑戰（weeks）：每個 key 分開看，這個分頁沒動過的用 disk 的，動過的用這個分頁的
   *   - 每天的紀錄（days）：同上；兩邊同一天都動過時，完成清單（rd、nd）取聯集、打卡任一邊有就算
   *   - 每天統計（stats）：兩邊同一天都動過時，數字＝base＋兩邊各自增加的（不會重複算，也不會少算）
   *   - 其他欄位（設定、名字…）：這個分頁沒改的用 disk 的
   * 合併結果直接寫進 mine（保留物件本身，畫面拿著的 day、單字紀錄不會失效），回傳 { ok, base }。
   * 限制：同一個字在兩個分頁都作答時，以後存的為準（單字的盒子沒辦法相加）。 */
  function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function assignInPlace(target, src) {
    Object.keys(target).forEach(function (k) { if (!(k in src)) delete target[k]; });
    Object.keys(src).forEach(function (k) { target[k] = clone(src[k]); });
  }
  function isMap(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }
  function mergeEntry(f, b, m, d) {
    if (f === 'days' && isMap(m) && isMap(d)) {
      var out = clone(m);
      ['rd', 'nd'].forEach(function (x) {
        if (!Array.isArray(out[x])) out[x] = [];
        (Array.isArray(d[x]) ? d[x] : []).forEach(function (k) { if (out[x].indexOf(k) < 0) out[x].push(k); });
      });
      if (d.done) out.done = d.done;
      if ((+d.night || 0) > (+out.night || 0)) out.night = d.night;
      return out;
    }
    if (f === 'stats' && isMap(m) && isMap(d)) {
      var o2 = clone(m), bb = isMap(b) ? b : {};
      Object.keys(d).forEach(function (k) {
        var bv = +bb[k] || 0, mv = +m[k] || 0, dv = +d[k] || 0;
        o2[k] = k === 'ck' ? (mv || dv ? 1 : 0) : bv + (mv - bv) + (dv - bv);
      });
      return o2;
    }
    return clone(m);
  }
  function merge3(base, mine, disk) {
    var keys = {};
    [mine, disk].forEach(function (o) { Object.keys(o).forEach(function (k) { keys[k] = 1; }); });
    Object.keys(keys).forEach(function (f) {
      var b = base[f], m = mine[f], d = disk[f];
      if ((f === 'w' || f === 'days' || f === 'stats' || f === 'weeks') && isMap(m) && isMap(d)) {
        var bm = isMap(b) ? b : {}, sub = {};
        [m, d].forEach(function (o) { Object.keys(o).forEach(function (k) { sub[k] = 1; }); });
        Object.keys(sub).forEach(function (k) {
          var mineSame = same(m[k], bm[k]), diskSame = same(d[k], bm[k]);
          if (mineSame && !diskSame) {   // 只有別的分頁改了：用 disk 的（物件留著，內容換掉）
            if (d[k] === undefined) delete m[k];
            else if (isMap(m[k]) && isMap(d[k])) assignInPlace(m[k], d[k]);
            else m[k] = clone(d[k]);
          } else if (!mineSame && !diskSame && d[k] !== undefined && m[k] !== undefined) {   // 兩邊都改了
            var mg = mergeEntry(f, bm[k], m[k], d[k]);
            if (isMap(m[k]) && isMap(mg)) assignInPlace(m[k], mg); else m[k] = mg;
          }
          // 只有這個分頁改了、或兩邊一樣：保留這個分頁的
        });
      } else if (same(m, b) && !same(d, b)) {
        if (d === undefined) delete mine[f];
        else if (isMap(m) && isMap(d)) assignInPlace(m, d);
        else mine[f] = clone(d);
      }
    });
    return mine;
  }
  // store：這個分頁的整份紀錄（會被更新成最新的）；id：這個分頁的學生；base：上次 commit 回傳的 base（第一次用載入時的樣子）
  // keepCur：退回舊版時，舊版打開的學生（全站學習者時＝「我的學習」對應的那一份；沒給就用這位學生；false＝檔案原本的不動）
  function commit(store, id, base, ls, keepCur) {
    var disk = load(ls), mine = store.students[id];
    if (mine) {
      var d = disk.students[id];
      if (d && base) merge3(base, mine, d);
      disk.students[id] = mine;
    }
    if (keepCur !== false) disk.cur = keepCur && disk.students[keepCur] ? keepCur : (mine ? id : disk.cur);
    var ok = save(disk, ls);
    // 這個分頁也換成最新的名單（其他學生用最新讀到的；這個學生物件保持同一個）
    Object.keys(store).forEach(function (k) { if (k !== 'students') store[k] = disk[k]; });
    store.students = disk.students;
    if (mine) store.cur = id;   // 這個分頁繼續用這位學生（寫進檔案的 cur 可能是 keepCur）
    return { ok: ok, base: clone(mine) };
  }
  function snapshot(store, id) { return clone(store.students[id]); }

  /* ---------- 單字狀態 ---------- */
  function status(rec) { return !rec ? 'new' : rec.st === 'k' ? 'known' : rec.st === 'r' ? 'review' : 'learning'; }
  function starsOf(rec) { return rec ? (rec.m ? 4 : [0, 0, 1, 2, 3, 3, 4][rec.b] || 0) : 0; }
  function inScope(w, stu) { return w.must || !!stu.set.adv; }

  // 第一次學到（出現過）：第 1 盒、明天複習；之後就不會再當成新字
  function learn(stu, key, today) {
    if (!stu.w[key]) { stu.w[key] = { b: 1, st: '', due: addDays(today, INTERVALS[0]), seen: today }; statDay(stu, today).n++; }
    return stu.w[key];
  }
  // 測驗、自測、閃卡的結果（每一次練習只算第一次作答）：
  // 答對往下一盒（第 6 盒再答對＝熟記）；答錯回第 1 盒、加進錯題本（st 'r'，x＝錯幾次）。
  // 錯題本的字要「不同的兩次作答都答對」（連續 2 次）才畢業，回傳 { grad: true }。
  function grade(stu, key, ok, today) {
    var r = stu.w[key] || learn(stu, key, today), out = { rec: r, grad: false, mastered: false };
    if (ok) {
      if (r.b >= 6) { if (!r.m) { r.m = 1; r.md = today; statDay(stu, today).m++; out.mastered = true; } }
      else r.b++;
      if (r.st === 'r') {
        r.c = (r.c || 0) + 1;
        if (r.c >= BOOK_PASS) { r.st = ''; r.c = 0; out.grad = true; }
      }
      if (r.st !== 'r' && r.b >= AUTO_KNOWN_BOX) r.st = 'k';
      r.due = addDays(today, INTERVALS[r.b - 1]);
    } else {
      r.b = 1; r.st = 'r'; r.m = 0; r.c = 0; r.x = (r.x || 0) + 1;
      r.due = addDays(today, INTERVALS[0]);
    }
    r.t = today;
    return out;
  }
  // 學生自己按：已學會 → 第 3 盒、7 天後；需複習 → 加進錯題本、第 1 盒、今天就可以複習；都不選 → 只拿掉標記
  function mark(stu, key, what, today) {
    var r = stu.w[key];
    if (what === 'known') {
      r = r || (stu.w[key] = { seen: today });
      r.b = Math.max(r.b || 0, KNOWN_BOX); r.st = 'k'; r.c = 0;
      r.due = addDays(today, KNOWN_DAYS);
    } else if (what === 'review') {
      r = r || (stu.w[key] = { seen: today });
      r.b = 1; r.st = 'r'; r.m = 0; r.c = 0; r.due = today;
    } else if (r) { r.st = ''; r.c = 0; }
    return r;
  }
  function bookKeys(stu) { return Object.keys(stu.w).filter(function (k) { return stu.w[k].st === 'r'; }); }

  /* ---------- 每天的統計（月成績單用） ---------- */
  // stats: { 日期: { n: 新學字數, q: 練習題數, c: 答對題數, ck: 打卡, m: 熟記字數 } }
  function statDay(stu, d) {
    if (!stu.stats) stu.stats = {};
    return stu.stats[d] || (stu.stats[d] = { n: 0, q: 0, c: 0, ck: 0, m: 0, sc: 0, sq: 0 });
  }
  function tally(stu, today, ok) { var s = statDay(stu, today); s.q++; if (ok) s.c++; }
  function checkin(stu, today) { statDay(stu, today).ck = 1; }
  // 快速篩選（含「這個我會」）的題數：另外算，不算進練習題數、答對率
  function screenTally(stu, today) { statDay(stu, today).sq++; }

  /* ---------- 快速篩選（不用從 0 開始背） ---------- */
  // 一個主題裡、範圍內（基本字；開了進階才含進階）、還沒學過的字：課本字、其他
  function topicLeft(stu, words, topic, tbSet) {
    var seen = {}, tb = [], rest = [];
    words.forEach(function (w) {
      var k = wordKey(w);
      if (w.lesson !== topic || seen[k] || stu.w[k] || !inScope(w, stu)) return;
      seen[k] = 1;
      (tbSet && inTextbook(w, tbSet) ? tb : rest).push(k);
    });
    return { tb: tb, rest: rest, n: tb.length + rest.length };
  }
  function shuffled(a, rnd) {
    a = a.slice(); rnd = rnd || Math.random;
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  // 抽題：課本字優先，各自隨機；回傳 { keys（要考的）, rest（同主題沒抽到、還沒學的）}
  function screenPick(stu, words, topic, tbSet, n, rnd) {
    var L = topicLeft(stu, words, topic, tbSet), all = shuffled(L.tb, rnd).concat(shuffled(L.rest, rnd));
    n = n || SCREEN_N;
    return { keys: all.slice(0, n), rest: all.slice(n) };
  }
  // 篩選通過：第 3 盒、7 天後複習，標 sc（不是熟記，也不算新學字數）
  function screenPass(stu, key, today) {
    var r = stu.w[key];
    // 學新字時按「這個我會」：剛剛 learn 算進的新學字數要扣回來
    if (r && r.seen === today && r.b === 1 && !r.t && !r.sc && !r.x && !r.st) { var sd = statDay(stu, today); if (sd.n > 0) sd.n--; }
    stu.w[key] = { b: KNOWN_BOX, st: '', due: addDays(today, KNOWN_DAYS), seen: (r && r.seen) || today, sc: 1, t: today };
    statDay(stu, today).sc++;
    return stu.w[key];
  }
  // 篩選答錯：放進錯題本、第 1 盒、明天複習
  function screenMiss(stu, key, today) {
    var r = stu.w[key] = { b: 1, st: 'r', x: 1, c: 0, due: addDays(today, INTERVALS[0]), seen: today, sx: 1, t: today };
    return r;
  }
  // 過關：滿 SCREEN_N 題答對 SCREEN_PASS 題以上；不足 SCREEN_N 題要全對
  function screenPassed(right, total) { return total > 0 && (total >= SCREEN_N ? right >= SCREEN_PASS : right === total); }
  // 測完：過關就把同主題剩下、還沒學的字也放進第 3 盒。results：{ key: true/false }
  function screenFinish(stu, results, rest, today) {
    var keys = Object.keys(results), right = keys.filter(function (k) { return results[k]; }).length;
    var pass = screenPassed(right, keys.length), added = 0;
    if (pass) (rest || []).forEach(function (k) { if (!stu.w[k]) { screenPass(stu, k, today); added++; } });
    return { right: right, total: keys.length, pass: pass, added: added };
  }
  // 篩選後整理今天的新字：已經篩選掉（通過或答錯）、還沒學完的字拿掉，補上其他新字
  function screenCleanDay(stu, words, today, tbSet) {
    var d = stu.days[today];
    if (!d) return d;
    var before = d.new.length;
    d.new = d.new.filter(function (k) { var r = stu.w[k]; return d.nd.indexOf(k) >= 0 || !r || !(r.sc || r.sx); });
    var gone = before - d.new.length;
    if (gone) d.sc = 1;   // 今日任務被快速篩選改過：至少要做一個今日任務的字才算打卡
    if (gone && !d.pause && !d.comeback) moreNew(stu, words, today, tbSet, gone);
    return d;   // 打卡由畫面呼叫 checkDone
  }
  // 學新字時「這個我會」答對：從今天的新字拿掉，換一個新的（不算進今天的新字數）；回傳換上來的 key 或 null
  function swapNew(stu, words, today, tbSet, key) {
    var d = stu.days[today];
    if (!d) return null;
    var i = d.new.indexOf(key);
    if (i < 0) return null;
    var have = {};
    d.new.forEach(function (k) { have[k] = 1; });
    var nk = d.pause || d.comeback ? null : newCandidates(stu, words, tbSet).filter(function (k) { return !have[k]; })[0] || null;
    if (nk) d.new[i] = nk; else { d.new.splice(i, 1); d.sc = 1; }
    return nk;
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
    // 只做快速篩選不算打卡：今日任務被篩選拿掉而變空時，要真的複習或學過一個字
    if (d.sc && !d.rd.length && !d.nd.length) return false;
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
    var review = bookKeys(stu).length;
    var out = { date: date, left: left, target: target, tleft: tleft, remain: remain, review: review, perDay: 0 };
    if (left <= 0) out.phase = 'over';
    else if (tleft <= 0) out.phase = 'final';
    else if (!remain) out.phase = 'done';
    else { out.phase = 'learn'; out.perDay = Math.ceil(remain / tleft); }
    return out;
  }

  /* ---------- 例句填空 ---------- */
  // 不規則動詞、名詞：不能自己加 -ed／-s，當干擾選項時要用備註寫的變化形，沒寫就不用
  var IRREG = ('be am is are was were been go goes went gone do does did done have has had eat ate eaten see saw seen take took taken make made ' +
    'come came get got give gave given run ran write wrote written buy bought think thought teach taught catch caught bring brought sing sang sung ' +
    'swim swam swum drink drank drunk drive drove driven ride rode ridden speak spoke spoken break broke broken choose chose chosen fly flew flown ' +
    'grow grew grown know knew known throw threw thrown wear wore worn win won sit sat stand stood sleep slept keep kept feel felt leave left meet met ' +
    'read put cut hit let set hurt cost shut quit say said tell told sell sold find found hold held lose lost pay paid send sent spend spent build built ' +
    'begin began begun become became forget forgot understand understood draw drew drawn fall fell fallen feed fed fight fought hang hung hide hid ' +
    'lend lent light lit mean meant shake shook shine shone shoot shot steal stole stolen sweep swept wake woke bite bit blow blew dig dug beat bend bent ' +
    'lay laid lie lay rise rose ring rang seek sought sink sank spin spun stick stuck sting stung strike struck swing swung tear tore bear bore freeze froze ' +
    'forgive forgave spread slide slid hear heard broadcast burst deal dealt fit lead led').split(' ');
  var IRREG_NOUN = 'man men woman women child children foot feet tooth teeth mouse mice person people sheep fish deer goose geese ox leaf knife wife life wolf shelf half thief scarf loaf'.split(' ');
  var NO_CHANGE = 'be am is are was were been being have has had do does did can could will would shall should may might must'.split(' ');
  function toSet(a) { var o = {}; a.forEach(function (x) { o[x] = 1; }); return o; }
  var IRREG_ED = toSet(IRREG), IRREG_S = toSet(IRREG_NOUN), NO_CHANGE_SET = toSet(NO_CHANGE);
  var NOTE_CAT = [['過去分詞', 'ed'], ['過去式', 'ed'], ['複數', 's'], ['比較級', 'er'], ['最高級', 'est'], ['現在分詞', 'ing'], ['動名詞', 'ing'], ['第三人稱單數', 's'], ['第三人稱', 's'], ['三單', 's']];
  function lc(x) { return String(x || '').toLowerCase(); }
  // 出題用的原形：括號拿掉；有 sb／sth／…／~ 的片語（be good at… 之類）太複雜，不出
  function baseOf(en) {
    var s = String(en || '').replace(/\([^)]*\)|（[^）]*）/g, ' ').replace(/\s+/g, ' ').trim();
    if (/\bsb\b|\bsth\b|…|\.\.\.|~|＿|_/.test(s)) return '';
    if (!/^[A-Za-z][A-Za-z' -]*$/.test(s) || s.length < 2) return '';
    return s;
  }
  // 括號裡的變化形：be (am, is, are…) → am, is, are
  function parenForms(en) {
    var out = [];
    String(en || '').replace(/\(([^)]*)\)|（([^）]*)）/g, function (m, a, b) {
      String(a || b).split(/[,，、\/;；]/).forEach(function (p) {
        p = p.replace(/…|\.{2,}|\betc\.?/g, '').trim();
        if (/^[A-Za-z][A-Za-z' -]*$/.test(p)) out.push(p);
      });
      return m;
    });
    return out;
  }
  // 備註寫的不規則形：「過去式 stole，過去分詞 stolen」→ [{ form: 'stole', cat: 'ed' }, …]
  function noteForms(note) {
    note = String(note || '');
    var hits = [];
    NOTE_CAT.forEach(function (kc) {
      var i = -1;
      while ((i = note.indexOf(kc[0], i + 1)) >= 0) {
        if (hits.some(function (h) { return i >= h.i && i < h.i + h.len; })) continue;   // 「過去分詞」裡的「過去」不重算
        hits.push({ i: i, len: kc[0].length, cat: kc[1] });
      }
    });
    hits.sort(function (a, b) { return a.i - b.i; });
    var out = [];
    hits.forEach(function (h, j) {
      var seg = note.slice(h.i + h.len, j + 1 < hits.length ? hits[j + 1].i : note.length);
      var lead = /^[\s:：]*([A-Za-z][A-Za-z' ,，、／\/-]*)/.exec(seg);   // 「過去式 stole」可以，「did（過去式）」「過去式；Would…」不算
      ((lead ? lead[1] : '').match(/[A-Za-z][A-Za-z']*/g) || []).forEach(function (f) { out.push({ form: f, cat: h.cat }); });
    });
    return out;
  }
  function isVerbPos(pos) { return posSet(pos).some(function (p) { return p === 'v' || p === 'vt' || p === 'vi' || p === 'phr' || p === 'phrv'; }); }
  var CVC = /^[^aeiou]*[aeiou][bcdfgklmnprstvz]$/;   // 一個音節、短母音＋子音結尾：stop → stopped
  // 兩個音節以上、結尾是「一個母音＋子音」：要不要重複字尾看重音（visit → visited、prefer → preferred），
  // STRESS_END（重音在最後）確定重複；確定不重複的結尾（-er、-en、-on…，美式拼法 travel → traveled）照加；其他不出
  var STRESS_END = toSet('prefer refer confer defer infer transfer deter occur admit commit permit submit emit omit regret forget upset begin control patrol compel expel propel rebel excel equip'.split(' '));
  function unsureDouble(w) {
    if (STRESS_END[w]) return false;
    return !CVC.test(w) && /[^aeiou][aeiou][bcdfgklmnprstvz]$/.test(w) && (w.match(/[aeiou]+/g) || []).length >= 2 && !/(er|en|on|or|el|al|ol|ar|om|um|it|et)$/.test(w);
  }
  // 一個字照規則加字尾（cat：s／ed／ing）；不規則字、拼法不確定的回傳 null
  function inflectWord(word, cat) {
    var w = lc(word);
    if (!/^[a-z]+$/.test(w) || NO_CHANGE_SET[w]) return null;
    var cv = w.replace(/^qu/, 'q');                   // quiz 的 u 不算母音：quizzes、quizzed
    if (cat === 'ed' && IRREG_ED[w]) return null;     // 不規則動詞：went、ate…
    if (cat === 's' && IRREG_S[w]) return null;       // 不規則名詞：children、feet…
    if (cat === 's') {
      if (/[^aeiou][aeiou]z$/.test(cv)) return w + 'zes';   // quiz → quizzes
      if (/(s|x|z|ch|sh)$/.test(w)) return w + 'es';
      if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + 'ies';
      if (/o$|fe?$/.test(w)) return null;   // potato／photo、knife／roof 拼法不一定
      return w + 's';
    }
    if ((cat === 'ed' || cat === 'ing') && unsureDouble(w)) return null;
    if (cat === 'ed') {
      if (/e$/.test(w)) return w + 'd';
      if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + 'ied';
      if (CVC.test(cv) || STRESS_END[w]) return w + w.slice(-1) + 'ed';
      return w + 'ed';
    }
    if (cat === 'ing') {
      if (/ie$/.test(w)) return w.slice(0, -2) + 'ying';
      if (/ee$/.test(w)) return w + 'ing';
      if (/e$/.test(w)) return w.slice(0, -1) + 'ing';
      if (CVC.test(cv) || STRESS_END[w]) return w + w.slice(-1) + 'ing';
      return w + 'ing';
    }
    return null;
  }
  // 片語：動詞片語變第一個字（get up → got up），其他變最後一個字（ice cream → ice creams）
  function inflectPhrase(base, cat, pos) {
    var ws = String(base).split(' ');
    if (ws.length === 1) return inflectWord(ws[0], cat);
    var i = isVerbPos(pos) ? 0 : ws.length - 1, f = inflectWord(ws[i], cat);
    if (!f) return null;
    ws[i] = f;
    return ws.join(' ');
  }
  // 找例句的時候用比較寬的規則（-s、-es、-ies、-ed、-d、-ied、重複字尾、-ing、去 e 加 ing、ie → ying）
  function looseForms(word) {
    var w = lc(word), out = [];
    function add(f, cat) { if (f !== w && !out.some(function (o) { return o.form === f; })) out.push({ form: f, cat: cat }); }
    add(w + 's', 's'); add(w + 'es', 's'); if (/[^aeiou]y$/.test(w)) add(w.slice(0, -1) + 'ies', 's');
    add(w + 'ed', 'ed'); if (/e$/.test(w)) add(w + 'd', 'ed'); if (/[^aeiou]y$/.test(w)) add(w.slice(0, -1) + 'ied', 'ed');
    if (/[bcdfgklmnprstvz]$/.test(w)) { add(w + w.slice(-1) + 'ed', 'ed'); add(w + w.slice(-1) + 'ing', 'ing'); }
    add(w + 'ing', 'ing'); if (/[^e]e$/.test(w)) add(w.slice(0, -1) + 'ing', 'ing'); if (/ie$/.test(w)) add(w.slice(0, -2) + 'ying', 'ing');
    return out;
  }
  function escRe(x) { return x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function findIn(sentence, form) {
    var re = new RegExp('(^|[^A-Za-z\'-])(' + escRe(form).replace(/ /g, '\\s+') + ')(?![A-Za-z\'-])', 'i');
    var m = re.exec(sentence);
    return m ? { index: m.index + m[1].length, text: m[2] } : null;
  }
  // 在例句裡找目標字：原形 → 規則變化 → 括號裡的變化形 → 備註的不規則形。找不到回傳 null（不出填空題）
  // 回傳 { index, text（句子裡實際的寫法）, cat（''＝原形、s、ed、ing、er、est、irr）, base }
  function clozeFind(w) {
    var sent = String(w.ex || ''), base = baseOf(w.en);
    if (!sent || !base) return null;
    var bases = [base];
    if (/[\/／]/.test(w.en)) String(w.en).split(/\s*[\/／]\s*/).forEach(function (p) { var b = baseOf(p); if (b && bases.indexOf(b) < 0) bases.push(b); });
    var cands = [];
    bases.forEach(function (b) { cands.push({ form: b, cat: '', base: b }); });
    bases.forEach(function (b) {
      var ws = b.split(' ');
      if (ws.length === 1) looseForms(b).forEach(function (f) { cands.push({ form: f.form, cat: f.cat, base: b }); });
      else {
        [0, ws.length - 1].forEach(function (i) {
          looseForms(ws[i]).forEach(function (f) { var c = ws.slice(); c[i] = f.form; cands.push({ form: c.join(' '), cat: f.cat, base: b }); });
        });
      }
    });
    parenForms(w.en).forEach(function (f) {
      var hit = looseForms(base).filter(function (x) { return x.form === lc(f); })[0];
      cands.push({ form: f, cat: hit ? hit.cat : (/^n/.test(lc(w.pos)) ? (pluralLike(base, f) ? 's' : '') : 'irr'), base: base });
    });
    noteForms(w.note).forEach(function (f) { cands.push({ form: f.form, cat: f.cat, base: base }); });
    for (var i = 0; i < cands.length; i++) {
      var m = findIn(sent, cands[i].form);
      if (m) return { index: m.index, text: m.text, cat: cands[i].cat, base: cands[i].base };
    }
    return null;
  }
  function isNounPos(pos) { return posSet(pos).some(function (p) { return p === 'n'; }); }
  // 不能加 -s 當複數的名詞：不可數、數字、月份星期這類大寫字、本來就是複數的字
  var UNCOUNT = toSet(('advice air anger art bread butter cash cheese chalk coffee courage education electricity energy English Chinese ' +
    'equipment fun furniture garbage gold grass health heat history homework honesty housework ice information ink juice knowledge ' +
    'love luck luggage math meat milk money mud music news oil paper peace pollution pork progress rain rice salt sand science ' +
    'silence silver snow soup steam success sugar tea traffic trash truth underwear water wealth weather weight wood beef gas ' +
    'chess biology chemistry geography physics magic safety police hunger importance tofu flour corn popcorn pepper vinegar cereal ' +
    'youth tonight yesterday today tomorrow midnight noon north south east west left right front fog blood attention seafood glue lettuce cabbage childhood friendship ' +
    'table tennis ketchup flu thunder lightning pop music jazz humor bowling toast hair badminton golf tennis soccer baseball softball volleyball ' +
    'P.E. PE fruit fish sheep deer jeans pants shorts pajamas glasses scissors chopsticks clothes sneakers sports shoes socks fries').split(' '));
  function countable(x) {
    var b = baseOf(x.en);
    if (!b || /[A-Z]/.test(b) || UNCOUNT[lc(b)] || UNCOUNT[b]) return false;
    if (/不可數|複數還是|複數通常還是/.test(x.note || '')) return false;
    if (/(ies|ness|sses)$/.test(lc(b)) || /[^sui]s$/.test(lc(b))) return false;   // stairs、trousers 本來就是複數
    return !/^(數字|顏色|國家與地區|稱謂|冠詞與限定詞|代名詞|疑問詞)$/.test(x.lesson || '');
  }
  // 名詞括號裡的字是不是不規則複數（children、men、wolves、teeth、people、mice、oxen）
  function pluralLike(base, f) {
    var b = lc(base), x = lc(f);
    if (IRREG_S[b] && IRREG_S[x]) return true;
    if (/man$/.test(b) && x === b.slice(0, -3) + 'men') return true;
    if (/fe?$/.test(b) && x === b.replace(/fe?$/, 'ves')) return true;
    if (/oo/.test(b) && x === b.replace('oo', 'ee')) return true;
    return x === b + 'ren' || x === b + 'en';
  }
  function posSet(pos) { return lc(pos).replace(/\s/g, '').split(/[\/,、，&]/).filter(Boolean).map(function (p) { return p.replace(/\.$/, ''); }); }
  function samePos(a, b) { var A = posSet(a), B = posSet(b); return A.some(function (x) { return B.indexOf(x) >= 0; }); }
  // 干擾選項套用和答案相同的變化；備註有寫這一類的不規則形就用備註的
  function formFor(x, cat) {
    var b = baseOf(x.en);
    if (!b) return null;
    if (!cat) return b;
    var nf = noteForms(x.note).filter(function (f) { return f.cat === cat; })[0];
    if (nf) return nf.form;
    if (cat === 'irr' || cat === 'er' || cat === 'est') return null;
    return inflectPhrase(b, cat, x.pos);
  }
  // 「不要當選項」欄：老師寫在答案那一列、放進句子也說得通的字（例如 girl 那一列寫 woman）。
  // 用「、」分開（也接受 ，,；;／/ 和換行；括號裡的逗號不算分隔）。兩個方向都算：girl 寫了 woman，woman 的題目也不會出現 girl
  function noOptList(s) {
    var out = [], depth = 0, cur = '';
    String(s || '').split('').forEach(function (ch) {
      if (ch === '(' || ch === '（') depth++;
      else if ((ch === ')' || ch === '）') && depth) depth--;
      if (!depth && /[、，,；;／\/\n\r]/.test(ch)) { out.push(cur); cur = ''; } else cur += ch;
    });
    out.push(cur);
    var seen = {};
    return out.map(normEn).filter(function (v) { if (!v || seen[v]) return false; seen[v] = 1; return true; });
  }
  // 一個字可以用哪些寫法對上：單字欄的每種寫法、括號裡的變化形、備註寫的不規則形（women、went…）
  function optNames(x) {
    var out = variants(x.en);
    [baseOf(x.en)].concat(parenForms(x.en), noteForms(x.note).map(function (f) { return f.form; })).forEach(function (f) {
      var v = normEn(f); if (v && out.indexOf(v) < 0) out.push(v);
    });
    return out;
  }
  function noOptBlocks(w, x) {
    function hit(a, b) { var L = noOptList(a.noOpt), N = optNames(b); return L.some(function (v) { return N.indexOf(v) >= 0; }); }
    return !!((w.noOpt && hit(w, x)) || (x.noOpt && hit(x, w)));
  }
  // 例句填空題的選項。pool：全部單字；isLearned(x)：學過了沒；rank(w, list, n)：照 WordKit.distractors 的規則挑出不太像的字（回傳單字物件）
  // 只挑同詞性的字，而且**先挑不同主題的**（同主題的字最容易放進句子也說得通：girl 和 woman 都在「人物」），學過的先；
  // 套用相同的字尾，套不了的字就跳過；不同主題湊不到 3 個就改用不需要變化的原形；還是不夠才用同主題的字補；再不夠就不出（回傳 null）。
  // 「不要當選項」欄列的字一律不挑。
  var RANK_N = 12;
  function clozeQuestion(w, found, pool, isLearned, rank) {
    if (!found) return null;
    var answer = found.text, cap = /^[A-Z]/.test(answer) && found.index === 0;
    var cands = pool.filter(function (x) {
      return x !== w && lc(x.en) !== lc(w.en) && samePos(x.pos, w.pos) && baseOf(x.en) && lc(baseOf(x.en)) !== lc(found.base) && !noOptBlocks(w, x);
    });
    // 答案是 -ed／-ing：只挑動詞（rain 是 n./v.，不能挑到 noon 變成 nooning）
    if (found.cat === 'ed' || found.cat === 'ing') cands = cands.filter(function (x) { return isVerbPos(x.pos); });
    // 答案是 -s：名詞就挑可以加複數的名詞（不挑 information、eleven、December、jeans），動詞就挑動詞，兩種都是就挑兩種都是的字
    if (found.cat === 's') {
      var wn = isNounPos(w.pos), wv = isVerbPos(w.pos);
      cands = cands.filter(function (x) {
        var xn = isNounPos(x.pos), xv = isVerbPos(x.pos);
        if (wn && wv ? !(xn && xv) : wn ? !xn : wv ? !xv : false) return false;
        if (xn && xv && / /.test(baseOf(x.en))) return false;   // roller skate（n./v.）：不知道要變哪個字
        return !wn || countable(x);
      });
    }
    function topicOf(x) { return String(x.lesson || '').trim(); }
    var wt = topicOf(w), other = cands.filter(function (x) { return !wt || topicOf(x) !== wt; }),
      same = cands.filter(function (x) { return wt && topicOf(x) === wt; });
    function split(list) { return [list.filter(isLearned), list.filter(function (x) { return !isLearned(x); })]; }
    var far = split(other), all = far.concat(split(same));
    function pick(cat, groups) {
      var out = [], seen = {};
      seen[lc(answer)] = 1;
      groups.forEach(function (group) {
        if (out.length >= 3 || !group.length) return;
        // 先拿掉套不了變化的字，再只排前 RANK_N 個：整群（上千個字）一起排，手機上一題要等好幾秒
        group = group.filter(function (x) { return !!formFor(x, cat); });
        if (!group.length) return;
        rank(w, group, Math.min(group.length, RANK_N)).forEach(function (x) {
          if (out.length >= 3) return;
          var f = formFor(x, cat);
          if (!f || seen[lc(f)]) return;
          if (out.some(function (o) { return o.x && rank.close && rank.close(o.x, x) >= 2; })) return;
          seen[lc(f)] = 1;
          out.push({ x: x, f: f });
        });
      });
      return out.length >= 3 ? out : null;
    }
    function tryAll(groups) { return (found.cat === 'irr' ? null : pick(found.cat, groups)) || (found.cat ? pick('', groups) : null); }
    var ds = tryAll(far) || (same.length ? tryAll(all) : null);
    if (!ds) return null;
    var opts = ds.map(function (d) { return d.f; });
    if (cap) opts = opts.map(function (o) { return o.charAt(0).toUpperCase() + o.slice(1); });
    return {
      answer: answer, options: opts.concat(answer), cat: found.cat, base: found.base,
      before: String(w.ex).slice(0, found.index), after: String(w.ex).slice(found.index + answer.length),
      plain: ds[0].f === formFor(ds[0].x, '') && !!found.cat
    };
  }

  /* ---------- 每週挑戰 ---------- */
  function dow(d) { return new Date(parse(d)).getUTCDay(); }   // 0＝週日
  function weekStart(d) { return addDays(d, -((dow(d) + 6) % 7)); }   // 這週的週一
  function isWeekend(d) { var x = dow(d); return x === 0 || x === 6; }
  // 題目：錯題本＋本週（週一～週日）學過的字；不到 20 個就用以前學過、最久沒練的字補
  function weeklyPick(stu, words, today, n) {
    n = n || WEEKLY_N;
    var mon = weekStart(today), sun = addDays(mon, 6), have = {}, valid = {};
    words.forEach(function (w) { valid[wordKey(w)] = 1; });
    var book = [], week = [];
    Object.keys(stu.w).forEach(function (k) {
      if (!valid[k]) return;
      var r = stu.w[k];
      if (r.st === 'r') book.push(k);
      else if (r.seen && r.seen >= mon && r.seen <= sun) week.push(k);
    });
    var main = book.concat(week).slice(0, n);
    main.forEach(function (k) { have[k] = 1; });
    var fill = Object.keys(stu.w).filter(function (k) { return valid[k] && !have[k]; })
      .sort(function (a, b) { var x = stu.w[a].t || stu.w[a].seen || '', y = stu.w[b].t || stu.w[b].seen || ''; return x < y ? -1 : x > y ? 1 : 0; })
      .slice(0, n - main.length);
    return { keys: main.concat(fill), main: main.length, fill: fill.length, week: week.length, book: book.length };
  }
  function weekRecord(stu, today, score) {
    var mon = weekStart(today);
    if (!stu.weeks) stu.weeks = {};
    var w = stu.weeks[mon], isBest = !w || score > w.best;
    if (!w) w = stu.weeks[mon] = { best: score, plays: 0, date: today };
    w.plays++;
    if (score > w.best) w.best = score;
    w.last = today;
    return { rec: w, isBest: isBest };
  }

  /* ---------- 月成績單 ---------- */
  function prevMonth(ym) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1; if (!m) { m = 12; y--; } return y + '-' + pad(m); }
  function monthStats(stu, ym) {
    var o = { ym: ym, ck: 0, n: 0, m: 0, q: 0, c: 0, sc: 0, sq: 0, acc: null, wk: 0, wkBest: null, longest: 0, has: false, days: [] };
    var stats = stu.stats || {}, dates = {};
    Object.keys(stats).forEach(function (d) { if (d.slice(0, 7) === ym) dates[d] = 1; });
    Object.keys(stu.days || {}).forEach(function (d) { if (d.slice(0, 7) === ym) dates[d] = 1; });
    Object.keys(dates).sort().forEach(function (d) {
      var s = stats[d] || {}, done = !!(s.ck || (stu.days[d] && stu.days[d].done));
      o.has = true;
      o.n += s.n || 0; o.m += s.m || 0; o.q += s.q || 0; o.c += s.c || 0; o.sc += s.sc || 0; o.sq += s.sq || 0;
      if (done) { o.ck++; o.days.push(d); }
    });
    var run = 0, prev = null;
    o.days.forEach(function (d) { run = prev && diffDays(prev, d) === 1 ? run + 1 : 1; o.longest = Math.max(o.longest, run); prev = d; });
    if (o.q) o.acc = Math.round(o.c * 100 / o.q);
    Object.keys(stu.weeks || {}).forEach(function (k) {
      var w = stu.weeks[k];
      if (String(w.date).slice(0, 7) !== ym) return;
      o.has = true; o.wk++;
      o.wkBest = Math.max(o.wkBest == null ? -1 : o.wkBest, w.best);
    });
    return o;
  }

  /* ---------- 單字對戰用：今天學的字、錯題本 ---------- */
  function todayKeys(stu, today) {
    var d = stu && stu.days[today];
    return d ? d.new.concat(d.rev) : [];
  }
  function reviewKeys(stu, today) {
    if (!stu) return [];
    return bookKeys(stu);   // 錯題本
  }
  function current(store) { return store && store.cur ? store.students[store.cur] : null; }

  return {
    KEY: KEY, INTERVALS: INTERVALS, REVIEW_MAX: REVIEW_MAX, COMEBACK: COMEBACK, KNOWN_BOX: KNOWN_BOX,
    ymd: ymd, addDays: addDays, diffDays: diffDays,
    normEn: normEn, variants: variants, textbookSet: textbookSet, inTextbook: inTextbook, wordKey: wordKey,
    emptyStore: emptyStore, addStudent: addStudent, removeStudent: removeStudent, load: load, save: save, current: current,
    commit: commit, merge3: merge3, snapshot: snapshot,
    status: status, starsOf: starsOf, inScope: inScope, learn: learn, grade: grade, mark: mark,
    dueList: dueList, newCandidates: newCandidates, makeDay: makeDay, ensureDay: ensureDay, refreshNew: refreshNew,
    moreReview: moreReview, moreNew: moreNew, addDone: addDone, checkDone: checkDone, counts: counts,
    checkins: checkins, streak: streak, longest: longest, broken: broken, dayNumber: dayNumber,
    bookKeys: bookKeys, statDay: statDay, tally: tally, checkin: checkin,
    topicLeft: topicLeft, screenPick: screenPick, screenPass: screenPass, screenTally: screenTally, screenMiss: screenMiss, screenPassed: screenPassed, screenFinish: screenFinish, screenCleanDay: screenCleanDay, swapNew: swapNew, SCREEN_N: SCREEN_N, SCREEN_PASS: SCREEN_PASS,
    baseOf: baseOf, parenForms: parenForms, noteForms: noteForms, inflectWord: inflectWord, inflectPhrase: inflectPhrase, clozeFind: clozeFind, clozeQuestion: clozeQuestion, noOptList: noOptList, noOptBlocks: noOptBlocks, samePos: samePos, formFor: formFor,
    weekStart: weekStart, isWeekend: isWeekend, weeklyPick: weeklyPick, weekRecord: weekRecord, prevMonth: prevMonth, monthStats: monthStats, WEEKLY_N: WEEKLY_N, BOOK_PASS: BOOK_PASS,
    progress: progress, week: week, examYear: examYear, examDate: examDate, suggest: suggest, todayKeys: todayKeys, reviewKeys: reviewKeys
  };
})();
if (typeof module !== 'undefined') module.exports = ExamCore;
