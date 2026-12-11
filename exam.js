/* ============================================================
 *  會考單字本（exam.html）主程式（一般不需要修改）
 *  設定在 config.js 的「會考單字本」區塊；資料規則（盒子、今日任務、打卡）在 exam-core.js。
 *  對象是普通班國中生：畫面簡單、一次一點點、回饋溫和，不用紅字、不責備。
 * ============================================================ */
(function () {
  'use strict';

  var K = WordKit, E = ExamCore, CLASS_MODE = K.CLASS_MODE;
  var DEV_KEY = 'enReadingPractice.exam.device.v1';   // 這台裝置：{ a2hs: 1 }（看過加入主畫面教學）
  var READ_SET_KEY = 'enReadingPractice.settings.v1';  // 借用朗讀頁選好的聲音
  var HAS_TTS = !!window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined';
  var GROUP = Math.max(1, CONFIG.EXAM_GROUP_SIZE || 5);
  var DAILY_OPTIONS = CONFIG.EXAM_DAILY_OPTIONS || [5, 10, 15, 20];
  var SUFFIX = CONFIG.WORD_TAB_SUFFIX || '單字';
  var loadJSON = K.loadJSON, saveJSON = K.saveJSON, shuffle = K.shuffle, norm = K.norm;

  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ic(n, c) { return Icons.svg(n, c); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function today() { return window.__EXAM_TODAY || E.ymd(new Date()); }

  var params = new URLSearchParams(location.search);
  var rawSheet = params.get('sheet');
  var sheetId = rawSheet ? SheetLoader.extractSheetId(rawSheet) : CONFIG.SHEET_ID;

  /* ================= 紀錄 ================= */
  // 課堂模式：不問名字、不記錄（只放在記憶體裡，關掉就沒了）
  var store = CLASS_MODE ? E.emptyStore() : E.load();
  if (CLASS_MODE) E.addStudent(store, '課堂模式', today());
  var persistAsked = false;
  function save() {
    if (CLASS_MODE) return;
    E.save(store);
    if (!persistAsked) {
      persistAsked = true;
      // 請瀏覽器不要在空間不夠時自動清掉這個網站的資料
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) { /* 忽略 */ }
    }
  }
  function stu() { return E.current(store); }

  var data = { words: [], byKey: {}, topics: [], tb: {}, tbCount: 0 };
  function W(k) { return data.byKey[k]; }
  function keyOf(w) { return E.wordKey(w); }
  function scopeWords() { var s = stu(); return data.words.filter(function (w) { return E.inScope(w, s); }); }

  /* ================= 音效、念單字 ================= */
  var Snd = {
    ctx: null, out: null, paused: false, busyUntil: 0,
    ensure: function () {
      if (!this.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { this.ctx = new AC(); this.out = this.ctx.createGain(); this.out.connect(this.ctx.destination); } catch (e) { this.ctx = null; return null; }
      }
      if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) { /* 忽略 */ } }
      return this.ctx;
    },
    busyMs: function () { return Math.max(0, this.busyUntil - Date.now()); },
    pause: function () { this.paused = true; if (this.out && this.ctx) { try { this.out.gain.setValueAtTime(0, this.ctx.currentTime); } catch (e) { /* 忽略 */ } } },
    resume: function () { this.paused = false; if (this.out && this.ctx) { try { this.out.gain.setValueAtTime(1, this.ctx.currentTime); } catch (e) { /* 忽略 */ } } },
    tone: function (f, dur, type, vol, delay) {
      var c = this.ensure(); if (!c) return;
      var t = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + 0.02);
      this.busyUntil = Math.max(this.busyUntil, Date.now() + ((delay || 0) + dur + 0.05) * 1000);
    },
    play: function (name) {
      if (this.paused) return;
      var s = this;
      ({
        ok: function () { s.tone(660, 0.12, 'triangle', 0.12); s.tone(990, 0.16, 'triangle', 0.12, 0.09); },
        soft: function () { s.tone(330, 0.18, 'sine', 0.08); },
        flip: function () { s.tone(880, 0.05, 'sine', 0.05); },
        pick: function () { s.tone(740, 0.05, 'triangle', 0.06); },
        done: function () { [523, 659, 784, 1047].forEach(function (f, i) { s.tone(f, 0.22, 'triangle', 0.12, i * 0.12); }); }
      })[name]();
    }
  };
  function pickVoice() { return HAS_TTS ? EnVoices.pick((loadJSON(READ_SET_KEY, {}) || {}).voiceURI || '') : null; }
  var speaker = K.makeSpeaker(Snd, pickVoice);
  var sayTok = 0;
  function say(text, rate) { return speaker.say(text, rate || CONFIG.WORD_RATE); }
  function sayTwice(text) {
    var my = ++sayTok;
    return say(text).then(function () { return my === sayTok ? wait(450) : null; }).then(function () { return my === sayTok ? say(text) : null; });
  }
  function hush() { sayTok++; speaker.stop(); }

  /* ================= 畫面切換、釘住 ================= */
  var SCREENS = ['loading', 'who', 'home', 'practice', 'progress', 'list', 'settings'];
  var screenNow = 'loading';
  function inPractice() { return document.body.classList.contains('in-practice'); }
  function fitHeight() {
    var vv = window.visualViewport;
    var h = vv ? Math.round(vv.height * (vv.scale || 1)) : window.innerHeight;
    document.documentElement.style.setProperty('--app-h', (h || window.innerHeight) + 'px');
  }
  function unscroll() {
    if (!inPractice()) return false;
    var se = document.scrollingElement || document.documentElement;
    if (window.scrollY || se.scrollTop || document.body.scrollTop) { window.scrollTo(0, 0); se.scrollTop = 0; document.body.scrollTop = 0; return true; }
    return false;
  }
  function show(id) {
    screenNow = id;
    SCREENS.forEach(function (s) { $('#' + s).hidden = s !== id; });
    var pin = id === 'practice';
    document.body.classList.toggle('in-practice', pin);
    document.documentElement.classList.toggle('in-practice', pin);
    $('#examNav').hidden = !(id === 'home' || id === 'progress' || id === 'list' || id === 'settings');
    $all('#examNav button').forEach(function (b) { b.setAttribute('aria-current', b.getAttribute('data-go') === id ? 'page' : 'false'); });
    var s = stu();
    $('#whoBtn').hidden = CLASS_MODE || !s || id === 'who' || id === 'loading';
    if (s) $('#whoName').textContent = s.name;
    fitHeight();
    window.scrollTo(0, 0);
  }
  function go(id) {
    if (id === 'home') renderHome();
    else if (id === 'progress') renderProgress();
    else if (id === 'list') renderList(true);
    else if (id === 'settings') renderSettings();
    show(id);
  }
  function notice(html) { var n = $('#examNotice'); n.innerHTML = html; n.hidden = !html; }

  /* ================= 誰在用 ================= */
  function renderWho() {
    var ids = Object.keys(store.students);
    $('#whoTitle').textContent = ids.length ? '是誰在用呢？點自己的名字' : '你好！先告訴我你的名字';
    $('#whoSub').textContent = ids.length ? '也可以新增家裡其他人，每個人的進度分開記。' : '名字或暱稱都可以，只會存在這支手機裡。';
    $('#addLbl').textContent = ids.length ? '新增' : '開始';
    $('#whoList').innerHTML = ids.map(function (id) {
      var s = store.students[id];
      return '<div class="who-row"><button type="button" class="who-pick" data-id="' + esc(id) + '"' + (id === store.cur ? ' aria-current="true"' : '') + '>' +
        ic('user') + '<b>' + esc(s.name) + '</b><small>連續打卡 ' + E.streak(s, today()) + ' 天</small></button>' +
        '<button type="button" class="who-del" data-id="' + esc(id) + '" aria-label="刪除 ' + esc(s.name) + '">' + ic('trash') + '</button></div>';
    }).join('');
    $('#newName').value = '';
    show('who');
  }
  function bindWho() {
    $('#whoList').addEventListener('click', function (e) {
      var p = e.target.closest('.who-pick'), d = e.target.closest('.who-del');
      if (p) { store.cur = p.getAttribute('data-id'); save(); enterHome(); }
      else if (d) {
        var id = d.getAttribute('data-id'), s = store.students[id];
        K.confirmBox('要刪除「' + s.name + '」嗎？這個人的會考單字本進度和打卡紀錄都會不見，不能復原。', '刪除', '取消', function () {
          E.removeStudent(store, id); save(); renderWho();
        });
      }
    });
    function add() {
      var name = $('#newName').value.trim();
      if (!name) { $('#newName').focus(); $('#newName').classList.add('need'); return; }
      $('#newName').classList.remove('need');
      E.addStudent(store, name, today());
      save();
      enterHome();
    }
    $('#addBtn').addEventListener('click', add);
    $('#newName').addEventListener('keydown', function (e) { if (e.key === 'Enter') add(); });
    $('#whoBtn').addEventListener('click', renderWho);
  }

  /* ================= 今天 ================= */
  var WEEK = ['日', '一', '二', '三', '四', '五', '六'];
  function dateLabel(d) {
    var p = d.split('-'), dt = new Date(+p[0], +p[1] - 1, +p[2]);
    return (+p[1]) + '月' + (+p[2]) + '日週' + WEEK[dt.getDay()];
  }
  var day = null;
  function ensureDay() {
    var s = stu();
    day = E.ensureDay(s, data.words, today(), data.tb);
    // 試算表改過、找不到的字就跳過
    ['rev', 'new'].forEach(function (f) { day[f] = day[f].filter(function (k) { return !!W(k); }); });
    E.checkDone(day);
    save();
    return day;
  }
  function left(list, doneList) { return list.filter(function (k) { return doneList.indexOf(k) < 0; }); }
  function enterHome() {
    ensureDay();
    go('home');
    maybeA2hs();
  }
  function renderHome() {
    var s = stu(), t = today();
    ensureDay();
    var c = E.counts(day), revLeft = left(day.rev, day.rd), newLeft = left(day.new, day.nd);
    // 打招呼：不責備，只鼓勵
    var msg = '';
    if (day.comeback) msg = ic('sparkle') + ' 已經 ' + day.missed + ' 天沒來囉，今天先複習 ' + day.rev.length + ' 個就好。';
    else if (E.broken(s, t) && !day.done) msg = ic('sparkle') + ' 歡迎回來！今天再開始一次。';
    else if (E.dayNumber(s, t) === 1 && !day.done) msg = ic('sparkle') + ' 第一天！一次只學一點點，慢慢來就會進步。';
    $('#welcome').innerHTML = msg;
    $('#welcome').hidden = !msg;
    $('#dayTitle').textContent = '第 ' + E.dayNumber(s, t) + ' 天・' + dateLabel(t);
    $('#planLine').innerHTML = '今天：複習 <b>' + day.rev.length + '</b> 個・新字 <b>' + day.new.length + '</b> 個・已完成 <b>' + c.done + '/' + c.total + '</b>';
    $('#planFill').style.width = (c.total ? c.done / c.total * 100 : 100) + '%';
    $('#pauseMsg').hidden = !day.pause;
    $('#pauseMsg').innerHTML = ic('bulb') + ' 待複習的字有 ' + day.due + ' 個，先把之前的字救回來，新字明天再學。';
    $all('#methodSeg button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === s.set.method)); });
    var g = $('#goBtn');
    g.classList.toggle('done', !revLeft.length && !newLeft.length);
    if (revLeft.length) g.innerHTML = ic('repeat') + ' 開始複習（' + revLeft.length + ' 個）';
    else if (newLeft.length) g.innerHTML = ic('bulb') + ' 學新字（' + newLeft.length + ' 個）';
    else g.innerHTML = ic('trophy') + ' 今天的任務完成了！';
    var nightOk = day.new.length && !newLeft.length;
    $('#nightBtn').hidden = !nightOk;
    $('#nightBtn').innerHTML = ic('moon') + ' 睡前再看一次 ' + Math.min(day.night, day.new.length) + '/' + day.new.length;
    var dueNow = E.dueList(s, data.words, t).filter(function (k) { return day.rev.indexOf(k) < 0 && day.rd.indexOf(k) < 0; });
    $('#moreRevBtn').hidden = !(day.done && dueNow.length && day.rev.length < E.REVIEW_MAX);
    $('#moreRevBtn').innerHTML = ic('repeat') + ' 還想多複習一些（還有 ' + dueNow.length + ' 個到期）';
    $('#moreNewBtn').hidden = !(day.done && !day.pause && E.newCandidates(s, data.words, data.tb).length);
    $('#moreNewBtn').innerHTML = ic('plus') + ' 再學 ' + GROUP + ' 個新字';
    // 打卡
    $('#streakN').textContent = E.streak(s, t);
    $('#bestN').textContent = E.longest(s);
    var ym = t.slice(0, 7);
    $('#monthN').textContent = E.checkins(s).filter(function (d) { return d.slice(0, 7) === ym; }).length;
    $('#calendar').innerHTML = calendarHtml(s, t);
    statsInto($('#homeStats'));
    var sg = E.suggest(s, data.words, t);
    $('#suggestLine').innerHTML = sg ? suggestText(sg) : ic('target') + ' 到「設定」選你的年級，看看每天背幾個字就能在會考前背完。';
    show('home');
  }
  function calendarHtml(s, t) {
    var y = +t.slice(0, 4), m = +t.slice(5, 7), first = new Date(y, m - 1, 1).getDay(), n = new Date(y, m, 0).getDate();
    var h = '<p class="cal-title">' + m + ' 月</p><div class="cal-grid">' + WEEK.map(function (w) { return '<span class="cal-h">' + w + '</span>'; }).join('');
    for (var i = 0; i < first; i++) h += '<span class="cal-d empty"></span>';
    for (var d = 1; d <= n; d++) {
      var ds = t.slice(0, 8) + (d < 10 ? '0' : '') + d, rec = s.days[ds];
      var on = rec && rec.done;
      h += '<span class="cal-d' + (on ? ' on' : '') + (ds === t ? ' today' : '') + '" data-date="' + ds + '"' + (on ? ' aria-label="' + d + '日打卡"' : '') + '>' + (on ? ic('check') : '') + '<i>' + d + '</i></span>';
    }
    return h + '</div>';
  }
  function statsInto(el) {
    var p = E.progress(stu(), data.words, data.tb);
    el.innerHTML = '<div class="st known"><b>' + p.known + '</b><span>已學會</span></div>' +
      '<div class="st learning"><b>' + p.learning + '</b><span>學習中</span></div>' +
      '<div class="st fresh"><b>' + p.fresh + '</b><span>還沒學</span></div>';
    return p;
  }
  function scopeName() { return stu().set.adv ? '基本＋進階單字' : '基本 1200 字'; }
  function mdLabel(d) { return (+d.slice(5, 7)) + ' 月 ' + (+d.slice(8, 10)) + ' 日'; }
  // 會考倒數：第一行同時寫會考和背完目標日，第二行是建議
  function suggestText(sg) {
    if (sg.phase === 'over') return ic('target') + ' 會考加油！已經背過的字，複習就是最好的準備。';
    var head = '<span class="ex-count">' + ic('target') + ' <span class="nw">距離會考還有 <b>' + sg.left + '</b> 天</span>・<span class="nw">建議 <b>' + mdLabel(sg.target) + '</b> 前背完</span></span>';
    if (sg.phase === 'final') {
      return head + ic('flag') + ' 進入總複習階段！新字不用再趕，' +
        (sg.review ? '先把需複習的 <b>' + sg.review + '</b> 個字清掉，每清掉一個都是分數。<button type="button" class="ex-link go-review">' + ic('list') + ' 看需複習的字</button>' : '需複習的字都清掉了，太棒了！每天把到期的字複習完就好。');
    }
    if (sg.phase === 'done') return head + ic('trophy') + ' ' + scopeName() + '都學過了！接下來每天複習就好。';
    return head + '每天背 <b>' + sg.perDay + '</b> 個字，就能在目標日前把' + scopeName() + '背完（建議，不勉強）。';
  }


  function bindHome() {
    // 總複習階段的「看需複習的字」：打開單字表、篩選需複習
    [$('#suggestLine'), $('#sSuggest')].forEach(function (el) {
      el.addEventListener('click', function (e) {
        if (!e.target.closest('.go-review')) return;
        listState.topic = ''; listState.filter = 'review'; go('list');
      });
    });
    $('#methodSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      stu().set.method = b.getAttribute('data-v'); save(); renderHome();
    });
    $('#goBtn').addEventListener('click', function () {
      if (left(day.rev, day.rd).length) startReview();
      else if (left(day.new, day.nd).length) startNew();
    });
    $('#nightBtn').addEventListener('click', startNight);
    $('#moreRevBtn').addEventListener('click', function () { E.moreReview(stu(), data.words, today()); save(); renderHome(); });
    $('#moreNewBtn').addEventListener('click', function () { E.moreNew(stu(), data.words, today(), data.tb, GROUP); day.done = false; E.checkDone(day); save(); renderHome(); });
    $all('#examNav button').forEach(function (b) { b.addEventListener('click', function () { go(b.getAttribute('data-go')); }); });
  }

  /* ================= 練習 ================= */
  var run = null;
  function setTop(title, sub, frac) {
    $('#pTitle').textContent = title;
    $('#pSub').innerHTML = sub || '';
    $('#pFill').style.width = Math.max(0, Math.min(1, frac || 0)) * 100 + '%';
  }
  function stage(html) { var s = $('#stage'); s.innerHTML = html; s.scrollTop = 0; }
  function posHtml(w) { return w.pos ? '<span class="pos">' + esc(w.pos) + '</span>' : ''; }
  function starsOf(w) { return K.starsHtml(E.starsOf(stu().w[keyOf(w)])); }
  function exHtml(w) {
    if (!w.ex) return '';
    return '<button type="button" class="example" id="exBtn"><span class="ex-label">' + ic('book') + ' 例句（點一下聽）</span><span class="ex-en" lang="en">' + esc(w.ex) + '</span>' +
      (w.exZh ? '<span class="ex-zh">' + esc(w.exZh) + '</span>' : '') + '</button>';
  }
  function bindEx(w) { var b = $('#exBtn'); if (b) b.addEventListener('click', function () { hush(); say(w.ex, CONFIG.SENTENCE_RATE); }); }
  var METHOD = { cards: '閃卡', self: '自測', quiz: '小測驗' };

  function quit() {
    hush();
    run = null;
    save();
    go('home');
  }

  // 複習：到期的字（到期最久的先），結果決定盒子
  function startReview() {
    var t = today(), s = stu();
    var words = left(day.rev, day.rd).map(W).filter(Boolean);
    run = { kind: 'review', title: '複習', words: words, method: s.set.method,
      onFirst: function (w, ok) { E.grade(s, keyOf(w), ok, t); E.addDone(day.rd, keyOf(w)); finishCheck(); save(); },
      onDone: function () {}, after: sessionEnd };
    show('practice');
    startPractice(words);
  }
  // 新字：一組 GROUP 個：認識 → 練習（選好的方式）→（拼字挑戰）
  function startNew() {
    var words = left(day.new, day.nd).map(W).filter(Boolean), groups = [];
    for (var i = 0; i < words.length; i += GROUP) groups.push(words.slice(i, i + GROUP));
    run = { kind: 'new', title: '學新字', words: words, groups: groups, gi: 0, method: stu().set.method,
      onFirst: function () {},
      onDone: function (w) { E.addDone(day.nd, keyOf(w)); finishCheck(); save(); },
      after: function () { if (stu().set.spell && run.group.some(K.spellable)) startSpell(); else nextGroup(); } };
    show('practice');
    startGroup();
  }
  function startGroup() {
    run.group = run.groups[run.gi];
    run.ii = 0;
    showIntro();
  }
  function nextGroup() {
    run.gi++;
    if (run.gi < run.groups.length) startGroup(); else sessionEnd();
  }
  // 睡前再看一次：同一批新字用閃卡再過一次，不影響盒子
  function startNight() {
    var words = day.new.map(W).filter(Boolean);
    var start = day.night >= words.length ? 0 : day.night;
    if (start === 0) day.night = 0;
    run = { kind: 'night', title: '睡前再看一次', words: words.slice(start), method: 'cards', total: words.length, base: start,
      onFirst: function () {}, onDone: function () { day.night = Math.min(words.length, day.night + 1); save(); }, after: sessionEnd };
    show('practice');
    startPractice(run.words);
  }
  // 單字表的「用小測驗練習」：結果一樣決定盒子
  function startFree(words) {
    var t = today(), s = stu();
    run = { kind: 'free', title: '練習', words: words, method: 'quiz',
      onFirst: function (w, ok) { E.grade(s, keyOf(w), ok, t); save(); }, onDone: function () {}, after: sessionEnd };
    show('practice');
    startPractice(words);
  }
  var justChecked = false;
  function finishCheck() { if (E.checkDone(day)) justChecked = true; }

  // ① 認識新字
  function showIntro() {
    var w = run.group[run.ii], n = run.group.length;
    E.learn(stu(), keyOf(w), today());   // 出現過就不會再當成新字
    save();
    setTop('學新字・第 ' + (run.gi + 1) + ' / ' + run.groups.length + ' 組', '認識新單字（' + (run.ii + 1) + ' / ' + n + '）', (run.gi + run.ii / n * 0.5) / run.groups.length);
    stage('<div class="learn-card intro">' +
      '<p class="step-tip">' + ic('bulb') + ' 認識新單字（' + (run.ii + 1) + ' / ' + n + '）</p>' +
      '<div class="big-word" lang="en">' + esc(w.en) + '</div>' +
      '<div class="meaning">' + posHtml(w) + '<span class="zh">' + esc(w.zh) + '</span></div>' +
      (w.note ? '<p class="note">' + esc(w.note) + '</p>' : '') +
      '<button type="button" class="round-btn" id="replay" aria-label="再聽一次">' + ic('sound') + '<span>再聽一次</span></button>' + exHtml(w) +
      '</div><div class="stage-actions"><button type="button" class="big-btn" id="nextBtn">' + ic('next') + ' ' + (run.ii + 1 < n ? '下一個' : '我認識了，開始練習') + '</button></div>');
    $('#replay').addEventListener('click', function () { hush(); say(w.en); });
    bindEx(w);
    $('#nextBtn').addEventListener('click', function () {
      hush();
      run.ii++;
      if (run.ii < n) showIntro(); else startPractice(run.group);
    });
    sayTwice(w.en);
  }

  // ② 練習：閃卡、自測、小測驗都一樣：第一次的結果算數（onFirst），答對才算完成（onDone），不熟的字等一下再出現
  function startPractice(words) {
    run.queue = words.map(function (w, i) { return { w: w, type: HAS_TTS && i % 2 === 1 ? 'listen' : 'en2zh' }; });
    if (run.method === 'quiz' && run.kind !== 'review') run.queue = shuffle(run.queue);
    run.first = {};
    run.doneN = 0;
    run.totalN = words.length;
    nextItem();
  }
  function practiceTop() {
    var base = run.kind === 'night' ? run.base : 0, total = run.kind === 'night' ? run.total : run.totalN;
    var title = run.kind === 'new' ? '學新字・第 ' + (run.gi + 1) + ' / ' + run.groups.length + ' 組' : run.title;
    var frac = run.kind === 'new' ? (run.gi + 0.5 + 0.5 * run.doneN / run.totalN) / run.groups.length : (base + run.doneN) / total;
    setTop(title, METHOD[run.method] + '・' + (base + run.doneN) + ' / ' + total, frac);
  }
  function nextItem() {
    hush();
    var item = run.queue[0];
    if (!item) return run.after();
    practiceTop();
    if (run.method === 'cards') showCard(item);
    else if (run.method === 'self') showSelf(item);
    else showQuiz(item);
  }
  // ok：這次答對了嗎。第一次的結果交給 onFirst；不熟的字放回後面
  function answered(item, ok) {
    var k = keyOf(item.w);
    if (!(k in run.first)) { run.first[k] = ok; run.onFirst(item.w, ok); }
    run.queue.shift();
    if (ok) { run.doneN++; run.onDone(item.w); }
    else {
      var again = { w: item.w, type: item.type === 'listen' || !HAS_TTS ? 'en2zh' : 'listen' };
      if (run.method === 'cards') run.queue.splice(Math.min(3, run.queue.length), 0, again);
      else run.queue.push(again);
    }
  }

  function showCard(item) {
    var w = item.w;
    stage('<div class="flash-wrap">' +
      '<button type="button" class="flash" id="flash" aria-label="翻面"><div class="face front"><span class="big-word" lang="en">' + esc(w.en) + '</span></div>' +
      '<div class="face back"><span class="big-word" lang="en">' + esc(w.en) + '</span><div class="meaning">' + posHtml(w) + '<span class="zh">' + esc(w.zh) + '</span></div>' +
      (w.ex ? '<p class="note" lang="en">' + esc(w.ex) + (w.exZh ? '<br><span lang="zh-Hant">' + esc(w.exZh) + '</span>' : '') + '</p>' : '') + '</div>' +
      '<span class="flip-hint">' + ic('repeat') + ' 點卡片翻面</span></button>' +
      '<button type="button" class="say-btn" id="cardSay" aria-label="聽發音">' + ic('sound') + '</button>' +
      '<div class="card-stars">' + starsOf(w) + '</div></div>' +
      '<div class="stage-actions two"><button type="button" class="big-btn ghost" id="notYet">' + ic('repeat') + ' 還不熟</button>' +
      '<button type="button" class="big-btn" id="gotIt">' + ic('check') + ' 會了</button></div>');
    $('#flash').addEventListener('click', function () { $('#flash').classList.toggle('flipped'); Snd.play('flip'); });
    $('#cardSay').addEventListener('click', function () { hush(); say(w.en); });
    $('#gotIt').addEventListener('click', function () { Snd.play('ok'); answered(item, true); nextItem(); });
    $('#notYet').addEventListener('click', function () { Snd.play('flip'); answered(item, false); nextItem(); });
    say(w.en);
  }

  // 自測：只看英文（自動念），想好了再打開答案，自己判斷
  function showSelf(item) {
    var w = item.w;
    stage('<div class="learn-card self">' +
      '<p class="step-tip">' + ic('eye') + ' 想一想：這個字是什麼意思？</p>' +
      '<div class="big-word" lang="en">' + esc(w.en) + '</div>' +
      '<button type="button" class="round-btn" id="replay" aria-label="再聽一次">' + ic('sound') + '<span>再聽一次</span></button>' +
      '<div id="selfAns" class="self-ans" hidden><div class="meaning">' + posHtml(w) + '<span class="zh">' + esc(w.zh) + '</span></div>' + exHtml(w) + '</div>' +
      '<button type="button" id="reveal" class="big-btn ghost self-reveal">' + ic('eye') + ' 想好了，看答案</button>' +
      '</div><div class="stage-actions two" id="selfBtns" hidden><button type="button" class="big-btn ghost" id="notYet">' + ic('repeat') + ' 還不熟</button>' +
      '<button type="button" class="big-btn" id="gotIt">' + ic('check') + ' 我答對了</button></div>');
    $('#replay').addEventListener('click', function () { hush(); say(w.en); });
    $('#reveal').addEventListener('click', function () {
      $('#selfAns').hidden = false; $('#reveal').hidden = true; $('#selfBtns').hidden = false; bindEx(w); Snd.play('flip');
    });
    $('#gotIt').addEventListener('click', function () { Snd.play('ok'); answered(item, true); nextItem(); });
    $('#notYet').addEventListener('click', function () { Snd.play('flip'); answered(item, false); nextItem(); });
    say(w.en);
  }

  // 小測驗：看英文選中文、聽發音選中文；干擾選項從同一個主題優先挑
  function showQuiz(item) {
    var w = item.w;
    var q = { item: item, answer: w.zh, options: shuffle(K.distractors(w, 'zh', 3, data.words).concat(w.zh)) };
    run.q = q; run.locked = false;
    var prompt = item.type === 'listen'
      ? '<p class="step-tip">' + ic('ear') + ' 聽發音，選出中文意思</p><div class="prompt listen"><button type="button" class="say-btn big" id="qSay" aria-label="再聽一次">' + ic('sound') + '</button><span class="replay-hint">點喇叭再聽一次</span></div>'
      : '<p class="step-tip">' + ic('en') + ' 這個字是什麼意思？</p><div class="prompt"><span class="word" lang="en">' + esc(w.en) + '</span>' + posHtml(w) + '</div>';
    stage('<div class="learn-card quiz">' + prompt + '<div class="options" id="qOpts">' + q.options.map(function (o, i) {
      return '<button type="button" class="opt" data-i="' + i + '">' + esc(o) + '</button>';
    }).join('') + '</div><div class="gentle" id="qReveal" hidden></div></div>');
    if ($('#qSay')) $('#qSay').addEventListener('click', function () { say(w.en); });
    $('#qOpts').addEventListener('click', function (e) { var b = e.target.closest('.opt'); if (b && !b.disabled) answerQuiz(b); });
    if (item.type === 'listen') say(w.en);
  }
  function answerQuiz(btn) {
    if (run.locked) return;
    run.locked = true;
    hush();
    var q = run.q, w = q.item.w, chosen = q.options[+btn.getAttribute('data-i')], ok = norm(chosen) === norm(q.answer);
    $all('#qOpts .opt').forEach(function (b) { b.disabled = true; if (norm(q.options[+b.getAttribute('data-i')]) === norm(q.answer)) b.classList.add('right'); });
    answered(q.item, ok);
    if (ok) {
      Snd.play('ok');
      (q.item.type === 'en2zh' ? say(w.en) : wait(0)).then(function () { return wait(450); }).then(function () { if (run && run.q === q) nextItem(); });
    } else {
      btn.classList.add('miss');
      Snd.play('soft');
      var r = $('#qReveal');
      r.innerHTML = '<b lang="en">' + esc(w.en) + '</b> ' + posHtml(w) + ' 是「' + esc(w.zh) + '」<br><small>沒關係，等一下會再出現一次</small>';
      r.hidden = false;
      Promise.all([wait(1800), wait(250).then(function () { return run && run.q === q ? say(w.en) : null; })]).then(function () { if (run && run.q === q) nextItem(); });
    }
  }

  // ③ 拼字挑戰（設定打開才有）：補上一半的字母，不影響盒子
  function startSpell() {
    run.spellList = run.group.filter(K.spellable);
    run.si = 0;
    showSpell();
  }
  function showSpell() {
    var w = run.spellList[run.si];
    if (!w) return nextGroup();
    setTop('拼字挑戰', (run.si + 1) + ' / ' + run.spellList.length, (run.gi + 1) / run.groups.length);
    var all = K.letterSlots(w.en), half = Math.max(1, Math.ceil(all.length / 2));
    var blanks = shuffle(all).slice(0, Math.min(half, all.length)).sort(function (a, b) { return a - b; });
    var letters = blanks.map(function (i) { return w.en[i]; }), bank = shuffle(letters);
    for (var t = 0; t < 5 && letters.length > 1 && bank.join('').toLowerCase() === letters.join('').toLowerCase(); t++) bank = shuffle(letters);
    run.sp = { w: w, blanks: blanks, bank: bank, fill: blanks.map(function () { return -1; }), locked: false };
    stage('<div class="learn-card spell"><p class="step-tip">' + ic('letters') + ' 拼字挑戰：補上缺少的字母</p>' +
      '<div class="meaning">' + posHtml(w) + '<span class="zh">' + esc(w.zh) + '</span><button type="button" class="say-btn" id="spSay" aria-label="聽發音">' + ic('sound') + '</button></div>' +
      '<div class="slots" id="slots" lang="en"></div><div class="bank" id="bank" lang="en"></div><div class="gentle" id="spReveal" hidden></div></div>' +
      '<div class="stage-actions"><button type="button" class="big-btn ghost" id="spSkip">' + ic('next') + ' 跳過</button></div>');
    renderSpell();
    $('#spSay').addEventListener('click', function () { say(w.en); });
    $('#spSkip').addEventListener('click', function () { run.si++; showSpell(); });
    $('#slots').addEventListener('click', function (e) {
      var b = e.target.closest('.slot'); if (!b || run.sp.locked) return;
      var k = +b.getAttribute('data-k'); if (run.sp.fill[k] >= 0) { run.sp.fill[k] = -1; renderSpell(); }
    });
    $('#bank').addEventListener('click', function (e) {
      var b = e.target.closest('.tile'); if (!b || b.disabled || run.sp.locked) return;
      var sp = run.sp, k = sp.fill.indexOf(-1); if (k < 0) return;
      sp.fill[k] = +b.getAttribute('data-t'); Snd.play('pick'); renderSpell();
      if (sp.fill.indexOf(-1) < 0) checkSpell();
    });
    say(w.en);
  }
  function renderSpell() {
    var sp = run.sp, en = sp.w.en, h = '';
    for (var i = 0; i < en.length; i++) {
      var k = sp.blanks.indexOf(i);
      if (k < 0) h += en[i] === ' ' ? '<span class="gap"></span>' : '<span class="fixed">' + esc(en[i]) + '</span>';
      else { var t = sp.fill[k]; h += '<button type="button" class="slot' + (t >= 0 ? ' filled' : '') + '" data-k="' + k + '">' + (t >= 0 ? esc(sp.bank[t]) : '') + '</button>'; }
    }
    $('#slots').innerHTML = h;
    $('#bank').innerHTML = sp.bank.map(function (c, t) { return '<button type="button" class="tile" data-t="' + t + '"' + (sp.fill.indexOf(t) >= 0 ? ' disabled' : '') + '>' + esc(c) + '</button>'; }).join('');
  }
  function checkSpell() {
    var sp = run.sp, w = sp.w;
    sp.locked = true;
    var ok = sp.blanks.every(function (pos, k) { return sp.bank[sp.fill[k]].toLowerCase() === w.en[pos].toLowerCase(); });
    if (ok) {
      $('#slots').classList.add('right'); Snd.play('ok');
      say(w.en).then(function () { return wait(400); }).then(function () { if (run && run.sp === sp) { run.si++; showSpell(); } });
    } else {
      $('#slots').classList.add('miss'); Snd.play('soft');
      $('#spReveal').innerHTML = '正確拼法是 <b lang="en">' + esc(w.en) + '</b>，再拼一次看看！'; $('#spReveal').hidden = false;
      wait(1800).then(function () { if (run && run.sp === sp) showSpell(); });
    }
  }

  // 一段練習結束
  function sessionEnd() {
    hush();
    var r = run, s = stu(), t = today();
    var checked = justChecked;
    justChecked = false;
    Snd.play('done');
    var newLeft = left(day.new, day.nd).length;
    var head, body = '';
    if (checked) {
      head = '<h2 class="win">' + ic('flame') + ' 打卡成功！</h2>';
      body = '<p class="ex-big">連續打卡 <b>' + E.streak(s, t) + '</b> 天</p><p>今天的任務都完成了，你真的很棒！</p>';
    } else if (r.kind === 'night') {
      head = '<h2 class="win">' + ic('moon') + ' 睡前複習完成！</h2>';
      body = '<p>睡前再看一次，明天會記得更牢。晚安！</p>';
    } else {
      head = '<h2 class="win">' + ic('party') + ' ' + (r.kind === 'review' ? '複習完成！' : r.kind === 'new' ? '新字學完了！' : '練習完成！') + '</h2>';
    }
    var list = r.words.map(function (w, i) {
      var k = keyOf(w), first = r.first ? r.first[k] : undefined;
      var mark = first === false ? '<span class="mark again">再練練</span>' : first === true ? '<span class="mark good">' + ic('check') + ' 一次就對</span>' : '';
      return '<li><button type="button" class="say-word" data-i="' + i + '"><span class="ic-wrap">' + ic('sound') + '</span><b lang="en">' + esc(w.en) + '</b>' + posHtml(w) +
        '<span class="zh">' + esc(w.zh) + '</span>' + mark + starsOf(w) + '</button></li>';
    }).join('');
    var actions = (r.kind === 'review' && newLeft ? '<button type="button" class="big-btn" id="toNew">' + ic('bulb') + ' 接著學新字（' + newLeft + ' 個）</button>' : '') +
      '<button type="button" class="big-btn' + (r.kind === 'review' && newLeft ? ' ghost' : '') + '" id="toHome">' + ic('home') + ' 回到今天</button>';
    stage('<div class="result-card">' + head + body + '<ul class="wrong-list">' + list + '</ul><div class="result-actions">' + actions + '</div></div>');
    setTop(r.title, '完成', 1);
    $all('#stage .say-word').forEach(function (b) { b.addEventListener('click', function () { say(r.words[+b.getAttribute('data-i')].en); }); });
    if ($('#toNew')) $('#toNew').addEventListener('click', startNew);
    $('#toHome').addEventListener('click', quit);
    save();
  }

  /* ================= 進度 ================= */
  function renderProgress() {
    var s = stu(), p = statsInto($('#progStats'));
    $('#progMaster').innerHTML = ic('medal') + ' 真正熟記（第 6 盒又答對）：<b>' + p.mastered + '</b> 個・範圍：' + scopeName() + ' ' + p.total + ' 個';
    $('#tbLine').innerHTML = p.tb.total
      ? '課本學過的字：已學會 <b>' + p.tb.known + '/' + p.tb.total + '</b>' + (p.tb.learned > p.tb.known ? '（學習中 ' + (p.tb.learned - p.tb.known) + ' 個）' : '')
      : '試算表的課本單字分頁還沒有和會考單字相同的字。';
    $('#weekBox').innerHTML = E.week(s, data.words, today()).map(function (x) {
      return '<div class="wk"><span>' + dateLabel(x.date).replace(/^\d+月/, '') + '</span><b>' + x.n + '</b></div>';
    }).join('');
    $('#topicBars').innerHTML = p.topics.map(function (t) {
      var kp = t.total ? t.known / t.total * 100 : 0, lp = t.total ? (t.learned - t.known) / t.total * 100 : 0;
      return '<div class="tp"><div class="tp-head"><b>' + esc(t.name) + '</b><span>' + t.known + ' / ' + t.total + '</span></div>' +
        '<div class="tp-bar"><i class="k" style="width:' + kp + '%"></i><i class="l" style="width:' + lp + '%"></i></div></div>';
    }).join('');
  }

  /* ================= 單字表 ================= */
  var listState = { topic: '', filter: 'all', limit: 100 };
  function listWords() {
    var s = stu(), seen = {};
    return scopeWords().filter(function (w) {
      var k = keyOf(w);
      if (seen[k]) return false;
      seen[k] = 1;
      if (listState.topic && w.lesson !== listState.topic) return false;
      var st = E.status(s.w[k]);
      if (listState.filter === 'review') return st === 'review';
      if (listState.filter === 'known') return st === 'known';
      if (listState.filter === 'new') return st === 'new';
      return true;
    });
  }
  function rowHtml(w) {
    var k = keyOf(w), r = stu().w[k], st = E.status(r);
    return '<li data-k="' + esc(k) + '" class="st-' + st + '"><button type="button" class="w-say" aria-label="聽 ' + esc(w.en) + '">' + ic('sound') + '<b lang="en">' + esc(w.en) + '</b></button>' +
      '<span class="w-zh">' + posHtml(w) + esc(w.zh) + '</span><span class="w-stars">' + K.starsHtml(E.starsOf(r)) + '</span>' +
      '<span class="w-marks"><button type="button" data-mark="known" aria-pressed="' + (st === 'known') + '">已學會</button>' +
      '<button type="button" data-mark="review" aria-pressed="' + (st === 'review') + '">需複習</button></span></li>';
  }
  function renderList(reset) {
    if (reset) listState.limit = 100;
    var sel = $('#lTopic');
    sel.innerHTML = '<option value="">全部主題</option>' + data.topics.map(function (t) { return '<option value="' + esc(t) + '"' + (t === listState.topic ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('');
    $all('#lFilter button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === listState.filter)); });
    var list = listWords();
    $('#lCount').textContent = '共 ' + list.length + ' 個字' + (stu().set.adv ? '' : '（基本 1200 字；要看進階字，到設定打開「加學進階 800 字」）');
    $('#wordList').innerHTML = list.slice(0, listState.limit).map(rowHtml).join('') || '<li class="empty">這裡沒有字。</li>';
    $('#lMore').hidden = list.length <= listState.limit;
    $('#lPractice').hidden = !list.length;
    $('#lPractice').innerHTML = ic('check') + ' 用小測驗練習這些字' + (list.length > 20 ? '（前 20 個）' : '');
  }
  function bindList() {
    $('#lTopic').addEventListener('change', function (e) { listState.topic = e.target.value; renderList(true); });
    $('#lFilter').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { listState.filter = b.getAttribute('data-v'); renderList(true); } });
    $('#lMore').addEventListener('click', function () { listState.limit += 100; renderList(false); });
    $('#lPractice').addEventListener('click', function () { var l = listWords().slice(0, 20); if (l.length) startFree(l); });
    $('#wordList').addEventListener('click', function (e) {
      var li = e.target.closest('li[data-k]'); if (!li) return;
      var k = li.getAttribute('data-k'), w = W(k);
      if (e.target.closest('.w-say')) { hush(); say(w.en); return; }
      var m = e.target.closest('[data-mark]'); if (!m) return;
      var want = m.getAttribute('data-mark'), pressed = m.getAttribute('aria-pressed') === 'true';
      E.mark(stu(), k, pressed ? 'none' : want, today());
      save();
      li.outerHTML = rowHtml(w);
    });
  }

  /* ================= 設定 ================= */
  function renderSettings() {
    var s = stu(), set = s.set;
    $('#sDaily').innerHTML = DAILY_OPTIONS.map(function (n) { return '<button type="button" data-v="' + n + '" aria-pressed="' + (set.daily === n) + '"><b>' + n + ' 個</b></button>'; }).join('');
    $('#sAdv').checked = !!set.adv;
    $('#sSpell').checked = !!set.spell;
    $('#sFocus').innerHTML = '<option value="">不指定（先學課本出現過的字）</option>' + data.topics.map(function (t) { return '<option value="' + esc(t) + '"' + (t === set.focus ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('');
    $all('#sGrade button').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-v') === set.grade)); });
    var sg = E.suggest(s, data.words, today());
    $('#sSuggest').innerHTML = sg ? suggestText(sg) + '<br><small>會考日期：' + esc(sg.date) + '（大約日期）・背完目標日：會考前 ' + E.diffDays(sg.target, sg.date) + ' 天</small>' : '選了年級，就會算出每天背幾個字可以在會考前背完。';
    var want = sg && sg.perDay ? (DAILY_OPTIONS.filter(function (n) { return n >= sg.perDay; })[0] || DAILY_OPTIONS[DAILY_OPTIONS.length - 1]) : 0;
    $('#sApply').hidden = !want || want === set.daily;
    $('#sApply').textContent = '改成每天 ' + want + ' 個新字';
    $('#sApply').setAttribute('data-v', want);
    $('#stuCard').hidden = CLASS_MODE;
  }
  function changed() {
    E.refreshNew(stu(), data.words, today(), data.tb);
    day = stu().days[today()];
    if (day) { day.done = false; E.checkDone(day); }
    save();
    renderSettings();
  }
  function bindSettings() {
    $('#sDaily').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { stu().set.daily = +b.getAttribute('data-v'); changed(); } });
    $('#sAdv').addEventListener('change', function (e) { stu().set.adv = e.target.checked; changed(); });
    $('#sSpell').addEventListener('change', function (e) { stu().set.spell = e.target.checked; save(); });
    $('#sFocus').addEventListener('change', function (e) { stu().set.focus = e.target.value; changed(); });
    $('#sGrade').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { stu().set.grade = +b.getAttribute('data-v'); save(); renderSettings(); } });
    $('#sApply').addEventListener('click', function () { stu().set.daily = +$('#sApply').getAttribute('data-v'); changed(); });
    $('#a2hsBtn').addEventListener('click', function () { showA2hs(); });
    $('#sWho').addEventListener('click', renderWho);
  }

  /* ================= 紀錄不要不見：內建瀏覽器提醒、加入主畫面 ================= */
  var INAPP = /\bLine\/|FBAN|FBAV|FB_IAB|FBIOS|Instagram|MicroMessenger|KAKAOTALK|Threads|Barcelona|TikTok|musical_ly|BytedanceWebview/i;
  function isStandalone() {
    try { if (window.matchMedia && matchMedia('(display-mode: standalone)').matches) return true; } catch (e) { /* 忽略 */ }
    return !!navigator.standalone;
  }
  function showA2hs() { $('#a2hs').hidden = false; $('#a2hsOk').focus(); }
  function maybeA2hs() {
    if (CLASS_MODE || isStandalone()) return;
    var dev = loadJSON(DEV_KEY, {}) || {};
    if (dev.a2hs) return;
    showA2hs();
  }
  function bindKeep() {
    if (INAPP.test(navigator.userAgent || '')) $('#inappBar').hidden = false;   // 每次打開都提醒
    $('#inappClose').addEventListener('click', function () { $('#inappBar').hidden = true; });
    $('#a2hsOk').addEventListener('click', function () {
      $('#a2hs').hidden = true;
      if (!CLASS_MODE) { var dev = loadJSON(DEV_KEY, {}) || {}; dev.a2hs = 1; saveJSON(DEV_KEY, dev); }
    });
  }

  /* ================= 啟動 ================= */
  function bindPage() {
    $('#quitBtn').addEventListener('click', quit);
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    document.addEventListener('touchmove', function (e) {
      if (!inPractice() || e.target && e.target.closest && e.target.closest('.scrollable')) return;
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    function onMove() { if (unscroll() || inPractice()) fitHeight(); }
    window.addEventListener('scroll', function () { unscroll(); });
    window.addEventListener('resize', onMove);
    if (window.visualViewport) { visualViewport.addEventListener('resize', onMove); visualViewport.addEventListener('scroll', onMove); }
    document.addEventListener('keydown', function (e) {
      if (!run || !inPractice()) return;
      if (run.method === 'quiz' && run.q && !run.locked && $('#qOpts')) {
        var n = { '1': 0, '2': 1, '3': 2, '4': 3 }[e.key];
        if (n !== undefined) { var b = $all('#qOpts .opt')[n]; if (b) answerQuiz(b); }
      } else if (e.key === ' ' && $('#flash')) { e.preventDefault(); $('#flash').click(); }
    });
  }
  function start() {
    if (!data.words.length) {
      notice(ic('warn') + ' 試算表裡還沒有「' + esc(K.EXAM_TAB) + '」分頁（欄位：課次（主題）、編號、單字、詞性、中文、必背、備註、例句、例句翻譯）。');
      $('#loading').innerHTML = '';
      return;
    }
    if (!stu()) return renderWho();
    enterHome();
  }
  // 舊版 Chrome（84 以前）flex 版面不支援 gap：加上 no-flexgap，讓共用的 CSS 改用 margin
  function detectFlexGap() {
    try {
      var d = document.createElement('div');
      d.style.display = 'flex'; d.style.flexDirection = 'column'; d.style.rowGap = '1px'; d.style.position = 'absolute';
      d.appendChild(document.createElement('div')); d.appendChild(document.createElement('div'));
      document.body.appendChild(d);
      var ok = d.scrollHeight === 1;
      d.parentNode.removeChild(d);
      if (!ok) document.documentElement.classList.add('no-flexgap');
    } catch (e) { /* 忽略 */ }
  }
  function init() {
    detectFlexGap();
    Icons.fill();
    K.showClassBadge();
    K.mountClassToggle($('#classToggleHost'));
    bindKeep(); bindWho(); bindHome(); bindList(); bindSettings(); bindPage();
    fitHeight();
    $('#backLink').href = K.link('index.html' + (rawSheet ? '?sheet=' + encodeURIComponent(rawSheet) : ''));
    if (CLASS_MODE) $('#where').textContent = '課堂模式（不記錄）';
    if (rawSheet && !sheetId) { notice(ic('warn') + ' 網址裡的試算表代碼看不懂。'); $('#loading').innerHTML = ''; return; }
    SheetLoader.load(sheetId, {
      timeoutSeconds: CONFIG.FETCH_TIMEOUT_SECONDS,
      tabNames: CONFIG.TABS.map(function (t) { return t + SUFFIX; }).concat([K.EXAM_TAB], CONFIG.TABS, [CONFIG.VERSION_TAB])
    }).then(function (res) {
      var books = [];
      res.tabs.forEach(function (t) {
        if (!t.csv) return;
        if (t.name === K.EXAM_TAB) data.words = K.parseWords(t.csv);
        else if (t.name.slice(-SUFFIX.length) === SUFFIX) books.push(K.parseWords(t.csv));
      });
      // 課本出現過的字：每次打開都重新比對，老師新增課本單字會自動更新
      data.tb = E.textbookSet(books);
      var seenTopic = {};
      data.words.forEach(function (w) {
        var k = keyOf(w);
        if (!data.byKey[k]) data.byKey[k] = w;
        if (!seenTopic[w.lesson]) { seenTopic[w.lesson] = 1; data.topics.push(w.lesson); }
      });
      start();
    }, function (err) {
      notice(ic('warn') + ' 讀不到試算表：' + esc(SheetLoader.errorMessage(err && err.code)) + ' <button type="button" class="ex-link" onclick="location.reload()">再試一次</button>');
      $('#loading').innerHTML = '';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  // 給自動測試用
  window.ExamApp = { _store: function () { return store; }, _run: function () { return run; }, _day: function () { return day; }, _data: data, today: today, INAPP: INAPP };
})();
