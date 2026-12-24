/* ============================================================
 *  單字小考小幫手（quiz.html）
 *  給導師早自修用：電腦念單字（或顯示中文），學生寫在紙上，考完對答案。
 *  單字來自「冊別＋附錄」分頁（CONFIG.QUIZ_TAB_SUFFIX），和「八上單字」分頁無關。
 *  網址：quiz.html?class=809&book=八上&mode=en&end=next
 *  進度依「試算表｜冊別｜班級」記在這台裝置（enReadingPractice.quiz.v1），考完才往下推。
 * ============================================================ */
(function () {
  'use strict';

  var PROG_KEY = 'enReadingPractice.quiz.v1';            // 進度：{ "試算表ID|冊別|班級": { plan: {...}, date } }
  var LAST_KEY = 'enReadingPractice.quiz.settings.v1';   // 上次用的班級、冊別、考法（「換班級」畫面預先填好）
  var READ_SET_KEY = 'enReadingPractice.settings.v1';     // 朗讀頁面的設定（借用選好的聲音）
  var HAS_TTS = !!window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined';

  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var loadJSON = WordKit.loadJSON, saveJSON = WordKit.saveJSON, shuffle = WordKit.shuffle;
  function num(v, d) { return typeof v === 'number' && v > 0 ? v : d; }

  var D = CONFIG.QUIZ_DEFAULT || {};
  var SUFFIX = CONFIG.QUIZ_TAB_SUFFIX || '附錄';
  var N = Math.round(num(CONFIG.QUIZ_COUNT, 5));
  var REPEAT = Math.round(num(CONFIG.QUIZ_REPEAT, 3));
  var GAP = num(CONFIG.QUIZ_GAP_SECONDS, 3);
  var ANSWER = num(CONFIG.QUIZ_ANSWER_SECONDS, 20);
  var RATE = num(CONFIG.QUIZ_RATE, 0.75);

  var params = new URLSearchParams(location.search);
  var rawSheet = params.get('sheet');
  var sheetId = rawSheet ? SheetLoader.extractSheetId(rawSheet) : CONFIG.SHEET_ID;
  var cfg = {
    cls: (params.get('class') || '').trim(),
    book: (params.get('book') || '').trim(),
    mode: params.get('mode') === 'zh' ? 'zh' : 'en',
    end: { fill: 'fill', loop: 'loop' }[params.get('end')] || 'next'
  };

  var state = { books: {}, versions: {}, words: [], lessons: [], base: null, plan: null, finished: null, rSel: [] };

  /* ================= 讀附錄分頁 ================= */
  // 欄位：課次、編號、單字、詞性、中文、念法（依標題文字找，前 5 列要有「單字」）
  function parseQuiz(csv) {
    var table = SheetLoader.parseCSV(csv || ''), hi = -1;
    for (var i = 0; i < Math.min(table.length, 5); i++) {
      if (table[i].some(function (c) { return String(c).trim() === '單字'; })) { hi = i; break; }
    }
    if (hi < 0) return [];
    var head = table[hi].map(function (c) { return String(c).trim(); });
    var col = { lesson: head.indexOf('課次'), id: head.indexOf('編號'), en: head.indexOf('單字'), pos: head.indexOf('詞性'), zh: head.indexOf('中文'), say: head.indexOf('念法') };
    var out = [], last = '', count = {};
    table.slice(hi + 1).forEach(function (r) {
      function g(k) { return col[k] >= 0 ? String(r[col[k]] == null ? '' : r[col[k]]).trim() : ''; }
      var en = g('en'), zh = g('zh');
      if (!en || !zh) return;
      var lesson = g('lesson') || last || '全部';
      last = lesson;
      count[lesson] = (count[lesson] || 0) + 1;
      out.push({ lesson: lesson, id: g('id') || String(count[lesson]), en: en, pos: g('pos'), zh: zh, say: g('say'), n: out.length });
    });
    return out;
  }

  // 課次照試算表裡出現的順序（Get Ready 在 L1 前面）；同一課依編號（數字）排
  function buildBook(list) {
    var order = [], groups = {};
    list.forEach(function (w) {
      if (!groups[w.lesson]) { groups[w.lesson] = []; order.push(w.lesson); }
      groups[w.lesson].push(w);
    });
    var words = [], lessons = [];
    order.forEach(function (l, li) {
      var g = groups[l].slice().sort(function (a, b) {
        var x = parseFloat(a.id), y = parseFloat(b.id);
        if (!isNaN(x) && !isNaN(y) && x !== y) return x - y;
        return a.n - b.n;
      });
      var start = words.length;
      g.forEach(function (w) { w.li = li; w.i = words.length; w.key = l + '#' + w.id; words.push(w); });
      lessons.push({ name: l, start: start, end: words.length });
    });
    return { words: words, lessons: lessons };
  }

  function lessonName(l) { var m = /^L(\d+)$/i.exec(l); return m ? '第 ' + m[1] + ' 課' : l; }
  function sayText(w) { return w.say || w.en; }

  /* ================= 範圍（一次考 N 個字） ================= */
  // plan = { items: [{ i: 單字位置, r: 1＝複習補的 }], next: 下一次從哪個位置開始, wrapped: 整冊考完要從頭, kind: seq／manual／random, start }
  // round：「本課從頭再輪」（end=loop）時這一課第幾輪，其他設定都是 1
  function planFrom(start, round) {
    var W = state.words, items = [], next, i;
    if (!(start >= 0 && start < W.length)) start = 0;
    var L = state.lessons[W[start].li];
    if (cfg.end === 'loop') return loopPlan(L, start, round || 1);
    if (cfg.end === 'next' || L.end - start >= N) {
      for (i = start; i < Math.min(W.length, start + N); i++) items.push({ i: i, r: 0 });
      next = start + items.length;
    } else {
      // 一課剩不到 N 個：用本課已經考過的字隨機補滿，下次從下一課第 1 個開始
      for (i = start; i < L.end; i++) items.push({ i: i, r: 0 });
      var pool = [];
      for (i = L.start; i < start; i++) pool.push(i);
      shuffle(pool).slice(0, N - items.length).forEach(function (j) { items.push({ i: j, r: 1 }); });
      next = L.end;
    }
    return { items: items, next: next >= W.length ? 0 : next, wrapped: next >= W.length, kind: 'seq', start: start, round: 1, nextRound: 1 };
  }
  // 本課從頭再輪：剩下的字考完，不夠的從本課第 1 個字依序補；之後一直在這一課循環（第 2 輪、第 3 輪…）
  // 每個字記住屬於第幾輪（n），畫面才寫得出「第 5 課（第 2 輪）1～4」
  function loopPlan(L, start, round) {
    var len = L.end - L.start, cnt = Math.min(N, len), off = start - L.start, items = [];
    for (var j = 0; j < cnt; j++) items.push({ i: L.start + (off + j) % len, r: 0, n: round + Math.floor((off + j) / len) });
    var endOff = off + cnt;
    return { items: items, next: L.start + endOff % len, nextRound: round + Math.floor(endOff / len), wrapped: false, kind: 'seq', start: start, round: round };
  }
  // ◀：往前一段，回傳 { start, round }（沒有更前面就回傳 null）
  function prevPlan(p) {
    var start = p.start, round = p.round || 1;
    if (cfg.end === 'loop') {
      var L = state.lessons[state.words[start].li], len = L.end - L.start, off = start - L.start - Math.min(N, len);
      while (off < 0 && round > 1) { off += len; round--; }
      if (off >= 0) return { start: L.start + off, round: round };
      if (L.start === 0) return null;
      var P = state.lessons[state.words[L.start - 1].li];
      return { start: P.start + Math.floor((P.end - P.start - 1) / N) * N, round: 1 };
    }
    var s = prevStart(start);
    return s < 0 ? null : { start: s, round: 1 };
  }
  function prevStart(start) {
    if (start <= 0) return -1;
    if (cfg.end === 'next') return Math.max(0, start - N);
    var L = state.lessons[state.words[start].li];
    if (start > L.start) return Math.max(L.start, start - N);
    var P = state.lessons[state.words[start].li - 1];
    return P.start + Math.floor((P.end - P.start - 1) / N) * N;
  }
  function manualPlan(from, to) {
    var items = [];
    for (var i = from; i <= to; i++) items.push({ i: i, r: 0 });
    var next = to + 1, L = state.lessons[state.words[to].li];
    if (cfg.end === 'loop' && next >= L.end) return { items: items, next: L.start, nextRound: 2, wrapped: false, kind: 'manual', start: from, round: 1 };
    return { items: items, next: next >= state.words.length ? 0 : next, wrapped: next >= state.words.length, kind: 'manual', start: from, round: 1, nextRound: 1 };
  }
  function randomPlan(lessonIdx) {
    var pool = [];
    lessonIdx.forEach(function (li) { var L = state.lessons[li]; for (var i = L.start; i < L.end; i++) pool.push(i); });
    var items = shuffle(pool).slice(0, N).map(function (i) { return { i: i, r: 0 }; });
    return { items: items, next: state.base.next, nextRound: state.base.nextRound, wrapped: false, kind: 'random', start: state.base.start, round: state.base.round, lessons: lessonIdx.slice() };
  }

  // 「第 5 課 31～32、第 6 課 1～3」；複習補的字只寫「第 5 課複習 3 個」
  function rangeLabel(p) {
    var W = state.words;
    if (p.kind === 'random') {
      return '隨機複習 ' + p.lessons.map(function (li) { return lessonName(state.lessons[li].name); }).join('、') + '（' + p.items.length + ' 個）';
    }
    var segs = [], rev = [], revCount = {};
    p.items.forEach(function (x) {
      var w = W[x.i];
      if (x.r) {
        if (!revCount[w.lesson]) { revCount[w.lesson] = 0; rev.push(w.lesson); }
        revCount[w.lesson]++;
        return;
      }
      var s = segs[segs.length - 1], n = x.n || 1;
      if (s && s.lesson === w.lesson && x.i === s.last + 1 && s.n === n) { s.last = x.i; s.b = w.id; }
      else segs.push({ lesson: w.lesson, a: w.id, b: w.id, last: x.i, n: n });
    });
    return segs.map(function (s) { return lessonName(s.lesson) + (s.n > 1 ? '（第 ' + s.n + ' 輪）' : ' ') + (s.a === s.b ? s.a : s.a + '～' + s.b); })
      .concat(rev.map(function (l) { return lessonName(l) + '複習 ' + revCount[l] + ' 個'; })).join('、');
  }

  /* ---------- 進度（依班級記住） ---------- */
  function progKey() { return sheetId + '|' + cfg.book + '|' + cfg.cls; }
  function serialize(p) {
    var W = state.words;
    return {
      items: p.items.map(function (x) { return { k: W[x.i].key, r: x.r ? 1 : 0, n: x.n || 1 }; }),
      next: W[p.next] ? W[p.next].key : '', wrapped: !!p.wrapped, end: cfg.end, round: p.round || 1, nextRound: p.nextRound || 1
    };
  }
  function restore(o) {
    if (!o || !o.items || !o.items.length) return null;
    var byKey = {};
    state.words.forEach(function (w) { if (!(w.key in byKey)) byKey[w.key] = w.i; });
    var items = [], ok = true;
    o.items.forEach(function (x) { if (x.k in byKey) items.push({ i: byKey[x.k], r: x.r ? 1 : 0, n: x.n || 1 }); else ok = false; });
    var first = o.items.filter(function (x) { return !x.r; })[0];
    var start = first && first.k in byKey ? byKey[first.k] : 0;
    // 試算表改過、或「一課剩不到 5 個」的設定換了：從同一個位置重新算
    if (!ok || o.end !== cfg.end || !(o.next in byKey) && o.next) return planFrom(start, cfg.end === 'loop' ? o.round : 1);
    var p = { items: items, next: o.next ? byKey[o.next] : 0, wrapped: !!o.wrapped, kind: 'seq', start: start, round: o.round || 1, nextRound: o.nextRound || 1 };
    return p;
  }
  function loadProgress() {
    var all = loadJSON(PROG_KEY, {}) || {};
    return restore((all[progKey()] || {}).plan) || planFrom(0);
  }
  function saveProgress(p) {
    var all = loadJSON(PROG_KEY, {}) || {};
    all[progKey()] = { plan: serialize(p), date: new Date().toISOString().slice(0, 10) };
    saveJSON(PROG_KEY, all);
  }

  /* ================= 念單字 ================= */
  function pickVoice() { return HAS_TTS ? EnVoices.pick((loadJSON(READ_SET_KEY, {}) || {}).voiceURI || '') : null; }
  var quietSnd = { busyMs: function () { return 0; }, pause: function () {}, resume: function () {} };
  var speaker = WordKit.makeSpeaker(quietSnd, pickVoice);
  function say(w) { return speaker.say(sayText(w), RATE); }

  // 螢幕不要自動變暗（支援的瀏覽器才有）
  var wake = null;
  function keepAwake() {
    try { if (navigator.wakeLock && navigator.wakeLock.request) navigator.wakeLock.request('screen').then(function (l) { wake = l; }, function () {}); } catch (e) { /* 忽略 */ }
  }
  function letSleep() { if (wake) { try { wake.release(); } catch (e) { /* 忽略 */ } wake = null; } }

  /* ================= 畫面 ================= */
  function show(id) {
    ['loading', 'pick', 'home', 'run', 'done', 'answers'].forEach(function (s) { $('#' + s).hidden = s !== id; });
    var pin = id === 'run';
    document.body.classList.toggle('in-quiz', pin);
    document.documentElement.classList.toggle('in-quiz', pin);
    fitHeight();
    window.scrollTo(0, 0);
  }
  function notice(html) { var n = $('#quizNotice'); n.innerHTML = html; n.hidden = !html; }
  function bookLabel(b) { return SheetLoader.bookLabel(b, state.versions); }
  function modeLabel() { return cfg.mode === 'zh' ? '看中文' : '聽英文'; }

  // 考試畫面「釘住」（和單字對戰相同）：不會被手指滑動或網址列推走
  function fitHeight() {
    var vv = window.visualViewport;
    var h = vv ? Math.round(vv.height * (vv.scale || 1)) : window.innerHeight;
    document.documentElement.style.setProperty('--app-h', (h || window.innerHeight) + 'px');
  }
  function pinned() { return document.body.classList.contains('in-quiz'); }
  function unscroll() {
    if (!pinned()) return false;
    var se = document.scrollingElement || document.documentElement;
    if (window.scrollY || se.scrollTop || document.body.scrollTop) { window.scrollTo(0, 0); se.scrollTop = 0; document.body.scrollTop = 0; return true; }
    return false;
  }
  function bindPin() {
    document.addEventListener('touchmove', function (e) {
      if (!pinned() || e.target.closest && e.target.closest('.scrollable')) return;
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    function onMove() { unscroll(); fitHeight(); }
    window.addEventListener('resize', onMove);
    window.addEventListener('scroll', function () { if (unscroll()) fitHeight(); }, { passive: true });
    if (window.visualViewport) { visualViewport.addEventListener('resize', onMove); visualViewport.addEventListener('scroll', function () { if (unscroll()) fitHeight(); }); }
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  }

  /* ---------- 全螢幕 ---------- */
  var FS_OK = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function applyFs() {
    var b = $('#fsBtn'), on = !!fsElement();
    b.hidden = !FS_OK;
    b.innerHTML = Icons.svg(on ? 'exitfull' : 'fullscreen') + '<span class="lbl">&nbsp;' + (on ? '結束全螢幕' : '全螢幕') + '</span>';
    b.title = on ? '結束全螢幕' : '全螢幕';
  }
  function toggleFs() {
    var d = document, el = d.documentElement;
    try {
      var p = fsElement() ? (d.exitFullscreen || d.webkitExitFullscreen).call(d) : (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* 不能全螢幕就算了 */ }
  }

  /* ---------- 頁面內的確認框 ---------- */
  function confirmBox(msg, yes, no, onYes) {
    var box = $('#qConfirm');
    $('#qConfirmMsg').textContent = msg;
    $('#qConfirmYes').textContent = yes;
    $('#qConfirmNo').textContent = no;
    box.hidden = false;
    $('#qConfirmNo').focus();
    function close() { box.hidden = true; $('#qConfirmYes').onclick = null; }
    $('#qConfirmYes').onclick = function () { close(); onYes(); };
    $('#qConfirmNo').onclick = close;
    box.onclick = function (e) { if (e.target === box) close(); };
  }

  /* ================= 選班級（網址沒有 class） ================= */
  function renderPick() {
    var last = loadJSON(LAST_KEY, {}) || {};
    var books = Object.keys(state.books);
    var pick = {
      cls: cfg.cls || last.cls || D.class || '',
      book: state.books[cfg.book] ? cfg.book : state.books[last.book] ? last.book : state.books[D.book] ? D.book : books[0],
      mode: params.get('mode') ? cfg.mode : last.mode || D.mode || 'en',
      end: params.get('end') ? cfg.end : last.end || D.end || 'next'
    };
    $('#pClass').value = pick.cls;
    $('#pBook').innerHTML = books.map(function (b) { return '<button type="button" data-v="' + esc(b) + '"><b>' + esc(bookLabel(b)) + '</b></button>'; }).join('');
    function seg(sel, v) { $all(sel + ' button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === v)); }); }
    function sync() { seg('#pBook', pick.book); seg('#pMode', pick.mode); seg('#pEnd', pick.end); }
    sync();
    ['#pBook', '#pMode', '#pEnd'].forEach(function (sel) {
      $(sel).onclick = function (e) {
        var b = e.target.closest('button'); if (!b) return;
        pick[{ '#pBook': 'book', '#pMode': 'mode', '#pEnd': 'end' }[sel]] = b.getAttribute('data-v');
        sync();
      };
    });
    $('#pGo').onclick = function () {
      var c = $('#pClass').value.trim();
      if (!c) { $('#pClass').focus(); $('#pClass').classList.add('need'); return; }
      setLast({ cls: c, book: pick.book, mode: pick.mode, end: pick.end });
      location.href = quizUrl({ cls: c, book: pick.book, mode: pick.mode, end: pick.end });
    };
    $('#where').textContent = '';
    show('pick');
  }
  // 上次的設定（只改傳進來的欄位，不蓋掉播放順序等其他設定）
  function setLast(o) {
    var last = loadJSON(LAST_KEY, {}) || {};
    Object.keys(o).forEach(function (k) { last[k] = o[k]; });
    saveJSON(LAST_KEY, last);
  }
  function orderPref() { return (loadJSON(LAST_KEY, {}) || {}).order === 'seq' ? 'seq' : 'rand'; }
  function renderOrder() {
    var v = orderPref();
    $all('#orderSeg button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === v)); });
  }
  function quizUrl(o) {
    var u = new URLSearchParams();
    if (rawSheet) u.set('sheet', rawSheet);
    u.set('class', o.cls); u.set('book', o.book); u.set('mode', o.mode); u.set('end', o.end);
    return 'quiz.html?' + u.toString();
  }

  /* ================= 首頁：今天考 ================= */
  function renderHome() {
    var p = state.plan;
    $('#where').textContent = cfg.cls + ' 班・' + bookLabel(cfg.book) + '・' + modeLabel();
    document.title = '單字小考｜' + cfg.cls + ' 班 ' + cfg.book;
    $('#todayRange').textContent = rangeLabel(p);
    var note = '共 ' + p.items.length + ' 個字・' + (cfg.mode === 'zh' ? '看中文寫英文' : '聽英文，寫英文和中文');
    if (p.kind === 'random') note += '・隨機複習不會改變進度';
    else if (p !== state.base) note += '・已經調整範圍（考完會從這裡往下接）';
    $('#todayNote').textContent = note;
    var loop = cfg.end === 'loop' && p.kind !== 'random';
    $('#loopNote').hidden = !loop;
    $('#nextLessonBtn').hidden = !loop;
    if (loop) {
      var L = state.lessons[state.words[p.start].li];
      $('#loopNote').innerHTML = Icons.svg('repeat') + ' ' + esc(lessonName(L.name)) + '第 ' + (p.round || 1) + ' 輪';
      var nl = state.lessons[state.words[p.start].li + 1];
      $('#nextLessonBtn').innerHTML = Icons.svg('next') + ' 換到' + esc(nl ? lessonName(nl.name) : lessonName(state.lessons[0].name) + '（從頭）');
    }
    renderOrder();
    $('#prevBtn').disabled = p.kind === 'random' || !prevPlan(p);
    $('#nextBtn').disabled = p.kind === 'random';
    $('#backToPlan').hidden = p === state.base;
    $('#ttsWarn').hidden = HAS_TTS || cfg.mode === 'zh';
    $('#ttsWarn').innerHTML = Icons.svg('warn') + ' 這台裝置的瀏覽器不能念英文。請換一台裝置，或改用「看中文」。';
    $all('.qCount').forEach(function (s) { s.textContent = N; });
    renderMore();
    show('home');
  }

  function renderMore() {
    var sel = $('#mLesson'), cur = +sel.value || state.words[state.plan.items[0].i].li;
    sel.innerHTML = state.lessons.map(function (L, li) { return '<option value="' + li + '"' + (li === cur ? ' selected' : '') + '>' + esc(lessonName(L.name)) + '</option>'; }).join('');
    fillRange();
    $('#rLessons').innerHTML = state.lessons.map(function (L, li) {
      return '<button type="button" data-li="' + li + '" aria-pressed="' + (state.rSel.indexOf(li) >= 0) + '">' + esc(lessonName(L.name)) + '</button>';
    }).join('');
    $('#rApply').disabled = !state.rSel.length;
    $('#changeLink').href = 'quiz.html' + (rawSheet ? '?sheet=' + encodeURIComponent(rawSheet) : '');
  }
  function fillRange() {
    var L = state.lessons[+$('#mLesson').value || 0], opts = '';
    for (var i = L.start; i < L.end; i++) opts += '<option value="' + i + '">' + esc(state.words[i].id) + '</option>';
    $('#mFrom').innerHTML = opts; $('#mTo').innerHTML = opts;
    var p = state.plan, first = p.items[0] && p.items[0].i;
    $('#mFrom').value = String(first >= L.start && first < L.end ? first : L.start);
    $('#mTo').value = String(Math.min(L.end - 1, +$('#mFrom').value + N - 1));
  }

  function bindHome() {
    $('#prevBtn').addEventListener('click', function () { var b = prevPlan(state.plan); if (b) { state.plan = planFrom(b.start, b.round); renderHome(); } });
    $('#nextBtn').addEventListener('click', function () { state.plan = planFrom(state.plan.next, state.plan.nextRound); renderHome(); });
    // 本課從頭再輪：換到下一課第 1 個字（最後一課再按回到第一課）
    $('#nextLessonBtn').addEventListener('click', function () {
      var li = state.words[state.plan.start].li + 1;
      state.plan = planFrom(li < state.lessons.length ? state.lessons[li].start : 0, 1);
      renderHome();
    });
    $('#orderSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      setLast({ order: b.getAttribute('data-v') });
      renderOrder();
    });
    $('#moreBtn').addEventListener('click', function () {
      var open = $('#morePanel').hidden;
      $('#morePanel').hidden = !open;
      $('#moreBtn').setAttribute('aria-expanded', String(open));
    });
    $('#mLesson').addEventListener('change', fillRange);
    $('#mFrom').addEventListener('change', function () { if (+$('#mTo').value < +$('#mFrom').value) $('#mTo').value = $('#mFrom').value; });
    $('#mApply').addEventListener('click', function () {
      var a = +$('#mFrom').value, b = +$('#mTo').value;
      if (b < a) { var t = a; a = b; b = t; }
      state.plan = manualPlan(a, b);
      renderHome();
    });
    $('#rLessons').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var li = +b.getAttribute('data-li'), k = state.rSel.indexOf(li);
      if (k >= 0) state.rSel.splice(k, 1); else state.rSel.push(li);
      state.rSel.sort(function (x, y) { return x - y; });
      renderMore();
    });
    $('#rApply').addEventListener('click', function () { if (state.rSel.length) { state.plan = randomPlan(state.rSel); renderHome(); } });
    $('#backToPlan').addEventListener('click', function () { state.plan = state.base; renderHome(); });
    $('#resetBtn').addEventListener('click', function () {
      confirmBox('要從第一課第 1 個字重新開始嗎？', '從頭開始', '取消', function () { state.plan = planFrom(0); renderHome(); });
    });
    $('#startBtn').addEventListener('click', startQuiz);
  }

  /* ================= 考試 ================= */
  // R：phase＝read（念）／gap（兩次之間）／count（倒數作答）
  var R = null;
  function curWord() { return state.words[R.seq[R.qi].i]; }
  // 播放順序：開始時決定一次（R.seq），之後再念、上一題、對答案都照這個順序，不會重新打亂
  function playOrder(items) {
    var seq = items.slice();
    if (orderPref() !== 'rand' || seq.length < 2) return seq;
    for (var t = 0; t < 10; t++) {
      seq = shuffle(items.slice());
      if (seq.some(function (x, k) { return x !== items[k]; })) break;   // 盡量不要剛好和原本順序一樣
    }
    return seq;
  }

  function startQuiz() {
    // iPhone、Chrome 要在使用者按下去的這一刻先「喚醒」語音，之後才念得出來
    if (HAS_TTS && cfg.mode === 'en') {
      try { speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* 忽略 */ }
    }
    keepAwake();
    R = { plan: state.plan, seq: playOrder(state.plan.items), order: orderPref(), qi: -1, phase: '', rep: 0, paused: false, token: 0, left: 0, total: ANSWER * 1000, at: Date.now(), gap: 0, iv: 0 };
    R.iv = setInterval(tick, 100);
    $('#quitBtn').textContent = '結束（不算考完）';
    $('#quitBtn').classList.remove('confirm');
    show('run');
    $('#rCount').textContent = '準備開始…';
    $('#rNo').textContent = '';
    $('#rZh').textContent = '';
    $('#rPos').textContent = '';
    var me = R;
    setTimeout(function () { if (R === me) goQuestion(0); }, 700);
  }

  function stopSteps() {
    if (!R) return;
    R.token++;
    clearTimeout(R.gap);
    speaker.stop();
  }

  function goQuestion(k) {
    stopSteps();
    R.qi = k;
    if (k >= R.seq.length) return finishQuiz();
    var w = curWord(), n = R.seq.length;
    $('#backBtn').disabled = k === 0;
    $('#rCount').textContent = '第 ' + (k + 1) + ' 題／共 ' + n + ' 題';
    $('#rNo').textContent = '第 ' + (k + 1) + ' 題';
    $('#rZh').textContent = cfg.mode === 'zh' ? w.zh : '';
    $('#rZh').hidden = cfg.mode !== 'zh';
    $('#rPos').textContent = w.pos ? w.pos : '';
    $('#rPos').hidden = !w.pos;
    $('#rStage').className = 'r-stage ' + cfg.mode;
    $('#againBtn').hidden = cfg.mode !== 'en';
    $('#skipBtn').innerHTML = Icons.svg('next') + (k + 1 >= n ? ' 考完了' : ' 下一題');
    R.paused = false;
    pauseLabel();
    R.left = R.total;
    timerUi();
    if (cfg.mode === 'en') { R.rep = 0; readStep(false); } else startCount();
  }

  function readStep(extra) {
    var my = ++R.token, w = curWord();
    R.phase = 'read';
    status(Icons.svg('sound') + (extra ? ' 再念一次' : ' 念第 ' + (R.rep + 1) + ' 次（共 ' + REPEAT + ' 次）'));
    R.left = R.total; timerUi();
    say(w).then(function () {
      if (!R || my !== R.token || R.paused) return;
      R.rep++;
      if (R.rep < REPEAT) {
        R.phase = 'gap';
        status(Icons.svg('clock') + ' 等一下再念第 ' + (R.rep + 1) + ' 次');
        R.gap = setTimeout(function () { if (R && my === R.token && !R.paused) readStep(false); }, GAP * 1000);
      } else startCount();
    });
  }

  function startCount() {
    R.phase = 'count';
    R.left = R.total;
    R.at = Date.now();
    timerUi();
  }

  function tick() {
    if (!R) return;
    var now = Date.now(), dt = now - R.at;
    R.at = now;
    if (R.phase !== 'count' || R.paused || document.hidden || !$('#qConfirm').hidden) return;
    R.left -= dt;
    timerUi();
    if (R.left <= 0) goQuestion(R.qi + 1);
  }
  function timerUi() {
    var s = Math.max(0, Math.ceil(R.left / 1000));
    $('#rTimerFill').style.width = Math.max(0, R.left / R.total * 100) + '%';
    $('#rTimerFill').classList.toggle('hurry', R.phase === 'count' && R.left < 5000);
    $('#rTimer').classList.toggle('waiting', R.phase !== 'count');
    if (R.phase === 'count') status((R.paused ? Icons.svg('pause') + ' 已暫停・' : Icons.svg('pencil') + ' 請作答・') + '<b class="r-sec">' + s + '</b> 秒');
  }
  function status(html) { $('#rStatus').innerHTML = html; }
  function pauseLabel() { $('#pauseBtn').innerHTML = R.paused ? Icons.svg('play') + ' 繼續' : Icons.svg('pause') + ' 暫停'; $('#pauseBtn').classList.toggle('on', R.paused); }

  function togglePause() {
    if (!R || R.qi < 0) return;
    if (!R.paused) {
      R.paused = true;
      stopSteps();
      if (R.phase !== 'count') status(Icons.svg('pause') + ' 已暫停');
      else timerUi();
    } else {
      R.paused = false;
      R.at = Date.now();
      if (R.phase === 'read' || R.phase === 'gap') readStep(false);
      else timerUi();
    }
    pauseLabel();
  }
  function againRead() {
    if (!R || R.qi < 0 || cfg.mode !== 'en') return;
    stopSteps();
    R.paused = false; pauseLabel();
    R.rep = REPEAT - 1;   // 念一次，念完重新倒數
    readStep(true);
  }

  function endRun() {
    if (!R) return;
    stopSteps();
    clearInterval(R.iv);
    R = null;
    letSleep();
  }

  function finishQuiz() {
    var p = R.plan, seq = R.seq, order = R.order;
    endRun();
    // 考完才往下推進度；隨機複習不改進度
    var next = p.kind === 'random' ? state.base : planFrom(p.next, p.nextRound);
    if (p.kind !== 'random') { saveProgress(next); state.base = next; }
    state.finished = { plan: p, seq: seq, order: order, next: next };
    show('done');
  }

  function bindRun() {
    $('#againBtn').addEventListener('click', againRead);
    $('#pauseBtn').addEventListener('click', togglePause);
    $('#skipBtn').addEventListener('click', function () { if (R && R.qi >= 0) goQuestion(R.qi + 1); });
    $('#backBtn').addEventListener('click', function () { if (R && R.qi > 0) goQuestion(R.qi - 1); });
    $('#quitBtn').addEventListener('click', function () {
      var b = $('#quitBtn');
      if (!b.classList.contains('confirm')) { b.classList.add('confirm'); b.textContent = '再按一次結束（進度不會往下）'; return; }
      endRun();
      state.plan = state.plan || state.base;
      renderHome();
    });
    document.addEventListener('keydown', function (e) {
      if (!$('#qConfirm').hidden) { if (e.key === 'Escape') $('#qConfirmNo').click(); return; }
      if (!R || $('#run').hidden || e.repeat) return;
      if (e.key === ' ' || e.key === 'Spacebar') { e.preventDefault(); togglePause(); }
      else if (e.key === 'ArrowRight') goQuestion(R.qi + 1);
      else if (e.key === 'ArrowLeft' && R.qi > 0) goQuestion(R.qi - 1);
      else if (e.key === 'r' || e.key === 'R') againRead();
    });
    document.addEventListener('visibilitychange', function () { if (R && !document.hidden) keepAwake(); });
  }

  /* ================= 考完、對答案 ================= */
  function bindDone() {
    $('#showAnsBtn').addEventListener('click', function () {
      confirmBox('確定要顯示答案嗎？請先確認學生都寫完了。', '顯示答案', '還沒', renderAnswers);
    });
    $('#peekBtn').addEventListener('click', function () {
      var box = $('#peekList');
      box.hidden = !box.hidden;
      $('#peekBtn').innerHTML = Icons.svg('eye') + (box.hidden ? ' 看下次的字' : ' 收起來');
    });
    $('#homeBtn').addEventListener('click', function () { state.plan = state.base; state.finished = null; renderHome(); });
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.q-say');
      if (b) say(state.words[+b.getAttribute('data-i')]);
    });
  }

  function sayBtn(i) { return '<button type="button" class="q-say" data-i="' + i + '" aria-label="再聽一次">' + Icons.svg('sound') + '</button>'; }

  function renderAnswers() {
    var f = state.finished, W = state.words, n = f.seq.length;
    // 照實際念（顯示）的順序，題號和學生考卷一樣
    $('#ansBody').innerHTML = f.seq.map(function (x, k) {
      var w = W[x.i];
      return '<tr><td class="a-no">第 ' + (k + 1) + ' 題</td><td class="a-en"><span lang="en">' + esc(w.en) + '</span>' + (HAS_TTS ? sayBtn(x.i) : '') + '</td>' +
        '<td class="a-zh">' + esc(w.zh) + '</td><td class="a-pos">' + esc(w.pos) + '</td></tr>';
    }).join('');
    $('#scoreHint').innerHTML = Icons.svg('note') + (cfg.mode === 'zh'
      ? ' 配分：英文每題 ' + Math.round(100 / n) + ' 分'
      : ' 配分：英文、中文各 10 分' + (n === 5 ? '（滿分 100 分）' : '（每題 20 分）'));
    $('#orderHint').textContent = f.order === 'rand' ? '這次是隨機順序，下面照實際念的順序排，可以直接對照考卷。' : '這次照順序念。';
    var nx = f.next;
    $('#nextRange').textContent = rangeLabel(nx);
    var notes = [];
    if (f.plan.kind === 'random') notes.push('這次是隨機複習，進度沒有改變。');
    if (f.plan.wrapped) notes.push('這一冊考完了，下次從頭開始。');
    notes.push('請學生抄進聯絡簿。');
    $('#nextNote').textContent = notes.join('');
    var news = nx.items.filter(function (x) { return !x.r; }), revs = nx.items.length - news.length;
    $('#peekList').innerHTML = '<ul class="q-peek">' + news.map(function (x) {
      var w = W[x.i];
      return '<li><span class="p-id">' + esc(lessonName(w.lesson)) + ' ' + esc(w.id) + '</span><b lang="en">' + esc(w.en) + '</b>' + (HAS_TTS ? sayBtn(x.i) : '') +
        '<span class="p-zh">' + esc(w.zh) + '</span>' + (w.pos ? '<span class="p-pos">' + esc(w.pos) + '</span>' : '') + '</li>';
    }).join('') + '</ul>' + (revs ? '<p class="q-hint">另外有 ' + revs + ' 個是' + esc(lessonName(W[nx.items[news.length].i].lesson)) + '的複習，考試時才知道是哪幾個。</p>' : '');
    $('#peekList').hidden = true;
    $('#peekBtn').innerHTML = Icons.svg('eye') + ' 看下次的字';
    show('answers');
  }

  /* ================= 啟動 ================= */
  function start() {
    var books = Object.keys(state.books);
    if (!books.length) {
      notice(Icons.svg('warn') + ' 試算表裡找不到單字附錄分頁（分頁名稱要像「八上' + esc(SUFFIX) + '」，欄位有「課次、編號、單字、詞性、中文、念法」）。');
      $('#loading').innerHTML = '';
      return;
    }
    if (!cfg.cls) return renderPick();
    if (!cfg.book) cfg.book = state.books[D.book] ? D.book : books[0];
    if (!state.books[cfg.book]) {
      notice(Icons.svg('warn') + ' 試算表裡找不到「' + esc(cfg.book + SUFFIX) + '」分頁。可以考的冊別：' + books.map(function (b) {
        return '<a href="' + esc(quizUrl({ cls: cfg.cls, book: b, mode: cfg.mode, end: cfg.end })) + '">' + esc(bookLabel(b)) + '</a>';
      }).join('、'));
      return renderPick();
    }
    var bk = buildBook(state.books[cfg.book]);
    state.words = bk.words; state.lessons = bk.lessons;
    setLast({ cls: cfg.cls, book: cfg.book, mode: cfg.mode, end: cfg.end });
    state.base = loadProgress();
    state.plan = state.base;
    renderHome();
  }

  function init() {
    Icons.fill();
    applyFs();
    $('#fsBtn').addEventListener('click', toggleFs);
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (ev) { document.addEventListener(ev, function () { applyFs(); fitHeight(); }); });
    bindPin(); bindHome(); bindRun(); bindDone();
    $('#backLink').href = rawSheet ? 'index.html?sheet=' + encodeURIComponent(rawSheet) : 'index.html';
    if (rawSheet && !sheetId) { notice(Icons.svg('warn') + ' 網址裡的試算表代碼看不懂。'); $('#loading').innerHTML = ''; return; }
    SheetLoader.load(sheetId, {
      cache: 'fallback',
      timeoutSeconds: CONFIG.FETCH_TIMEOUT_SECONDS,
      tabNames: CONFIG.TABS.map(function (t) { return t + SUFFIX; }).concat(CONFIG.TABS, [CONFIG.VERSION_TAB])
    }).then(function (res) {
      state.versions = SheetLoader.versions(res.tabs);
      res.tabs.forEach(function (t) {
        if (t.name.slice(-SUFFIX.length) !== SUFFIX || !t.csv) return;
        var list = parseQuiz(t.csv);
        if (list.length) state.books[t.name.slice(0, -SUFFIX.length)] = list;
      });
      start();
    }, function (err) {
      notice(Icons.svg('warn') + ' 讀不到試算表：' + esc(SheetLoader.errorMessage(err && err.code)) + ' <button type="button" class="q-mid" onclick="location.reload()">再試一次</button>');
      $('#loading').innerHTML = '';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // 給自動測試用
  window.QuizHelper = {
    _state: state, _R: function () { return R; }, _cfg: cfg,
    planFrom: planFrom, prevStart: prevStart, rangeLabel: rangeLabel, parseQuiz: parseQuiz
  };
})();
