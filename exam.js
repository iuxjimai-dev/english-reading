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
  var place = K.placer ? K.placer() : function (o) { return shuffle(o); };  // 選項位置：打亂，答案平均分到每個位置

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
  // 全站學習者（learner.js）：會考單字本的學生由「目前的學習者」決定（學習者名單裡記著對應的會考學生 ID）。
  // 還沒對應之前不用 store.cur（那是舊版「最後選的學生」，不一定是這位學習者）；start() 再決定。
  var LR = !CLASS_MODE && window.Learner && Learner.ui ? Learner : null;
  var stuBase = null;   // 合併存檔用：這個分頁上次讀到／存進去的這位學生（E.commit 的 base）
  if (LR) store.cur = null;
  var persistAsked = false;
  // 存不進去（手機空間不夠、私密瀏覽、瀏覽器擋下）：明確告訴學生，不假裝存好了；下次存成功就收起來。
  // 每答一題都會存，所以按「知道了」之後，這次打開網頁就不再跳出來（避免一直擋住按鈕）。
  var saveWarnClosed = false;
  function saveWarn(on) {
    var el = document.getElementById('saveWarn');
    if (!on || saveWarnClosed) { if (el) el.hidden = true; return; }
    if (!el) {
      el = document.createElement('div');
      el.id = 'saveWarn'; el.className = 'save-warn'; el.setAttribute('role', 'alert');
      el.innerHTML = '<p>' + Icons.svg('warn') + ' 這次沒辦法儲存紀錄（可能是手機空間不夠，或用了私密瀏覽）。可以繼續練習，但關掉網頁後，今天的進度可能不見。</p>' +
        '<button type="button" id="saveWarnOk" class="save-warn-ok">知道了</button>';
      document.body.appendChild(el);
      document.getElementById('saveWarnOk').addEventListener('click', function () { saveWarnClosed = true; el.hidden = true; });
    }
    el.hidden = false;
  }
  function save() {
    if (CLASS_MODE) return;
    if (LR) {
      if (!store.cur) return;
      var r = E.commit(store, store.cur, stuBase, null, keepCur());
      stuBase = r.base;
      saveWarn(!r.ok);
    } else saveWarn(!E.save(store));
    if (!persistAsked) {
      persistAsked = true;
      // 請瀏覽器不要在空間不夠時自動清掉這個網站的資料
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) { /* 忽略 */ }
    }
  }
  function stu() { return E.current(store); }
  // 畫面上的名字：用全站學習者的暱稱（會考紀錄裡原本的名字不改，退回舊版時看到的還是原本的名字）
  function stuName() { return LR ? LR.name() : (stu() ? stu().name : ''); }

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
  // 發音固定美式：只用 en-US 的聲音（朗讀頁選的聲音是美式才沿用）；沒有美式聲音就交給瀏覽器用 en-US
  function pickVoice() {
    if (!HAS_TTS) return null;
    var us = EnVoices.list().filter(function (v) { return /^en[-_]us$/i.test(String(v.lang || '')); });
    return EnVoices.pick((loadJSON(READ_SET_KEY, {}) || {}).voiceURI || '', us) || null;
  }
  var speaker = K.makeSpeaker(Snd, pickVoice);
  var sayTok = 0;
  function say(text, rate) { return speaker.say(text, rate || CONFIG.WORD_RATE); }
  function sayTwice(text) {
    var my = ++sayTok;
    return say(text).then(function () { return my === sayTok ? wait(450) : null; }).then(function () { return my === sayTok ? say(text) : null; });
  }
  function hush() { sayTok++; speaker.stop(); }

  /* ================= 畫面切換、釘住 ================= */
  var SCREENS = ['loading', 'who', 'home', 'practice', 'progress', 'list', 'settings', 'report'];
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
    document.body.classList.toggle('on-report', id === 'report');
    $all('#examNav button').forEach(function (b) { b.setAttribute('aria-current', b.getAttribute('data-go') === id ? 'page' : 'false'); });
    var s = stu();
    $('#whoBtn').hidden = CLASS_MODE || !s || id === 'who' || id === 'loading';
    if (s) $('#whoName').textContent = stuName();
    fitHeight();
    window.scrollTo(0, 0);
  }
  function go(id) {
    if (id === 'home') renderHome();
    else if (id === 'progress') renderProgress();
    else if (id === 'list') renderList(true);
    else if (id === 'settings') renderSettings();
    else if (id === 'report') { if (CLASS_MODE) return; if (screenNow !== 'report') reportFrom = screenNow === 'progress' ? 'progress' : 'home'; renderReport(); }
    show(id);
  }
  var reportFrom = 'home';
  /* ================= 月成績單（一個手機畫面放得下，方便截圖） ================= */
  function renderReport() {
    var s = stu(), t = today(), ym = t.slice(0, 7), pm = E.prevMonth(ym);
    var A = E.monthStats(s, ym), B = E.monthStats(s, pm), now = new Date();
    var mon = function (x) { return (+x.slice(5, 7)) + ' 月'; };
    function hh(n) { return (n < 10 ? '0' : '') + n; }
    $('#rpName').textContent = stuName();
    $('#rpMonth').textContent = (+ym.slice(0, 4)) + ' 年 ' + mon(ym) + '成績單';
    $('#rpTime').textContent = t.replace(/-/g, '/') + ' ' + hh(now.getHours()) + ':' + hh(now.getMinutes());
    var rows = [
      ['打卡天數', A.ck, B.ck, '天'],
      ['新學字數', A.n, B.n, '個'],
      ['熟記字數', A.m, B.m, '個'],
      ['練習題數', A.q, B.q, '題'],
      ['答對率', A.acc, B.acc, '%'],
      ['每週挑戰', A.wk, B.wk, '次', A.wkBest, B.wkBest],
      ['最長連續', A.longest, B.longest, '天']
    ];
    // 快速篩選通過的字不算「新學字數」，另外一列（有篩選過才顯示、不比進步）
    if (A.sc || B.sc || A.sq || B.sq) rows.splice(2, 0, ['快速篩選', A, B, '', null, null, 'sc']);
    function cell(v, unit, best, has) {
      if (!has) return '—';
      if (v && v.ym) return '測了 <b>' + v.sq + '</b> 題<br>通過 <b>' + v.sc + '</b> 個字';   // 快速篩選
      if (v == null) return '—';
      return '<b>' + v + '</b>' + unit + (best != null ? '<small>最高 ' + best + ' 分</small>' : '');
    }
    $('#rpTable').innerHTML = '<thead><tr><th></th><th>' + mon(ym) + '（本月）</th><th>' + mon(pm) + '</th></tr></thead><tbody>' + rows.map(function (r) {
      var up = !r[6] && B.has && r[1] != null && r[2] != null && (r[1] > r[2] || (r[4] != null && r[1] === r[2] && r[4] > (r[5] == null ? -1 : r[5])));
      return '<tr' + (r[6] ? ' class="rp-' + r[6] + '"' : '') + '><th>' + r[0] + '</th><td class="now">' + cell(r[1], r[3], r[4], true) + (up ? '<span class="rp-up" aria-label="進步">' + ic('up') + '</span>' : '') + '</td><td>' + cell(r[2], r[3], r[5], B.has) + '</td></tr>';
    }).join('') + '</tbody>';
    // 本月打卡小日曆
    var y = +ym.slice(0, 4), m = +ym.slice(5, 7), first = new Date(y, m - 1, 1).getDay(), n = new Date(y, m, 0).getDate(), h = '';
    for (var i = 0; i < first; i++) h += '<i class="e"></i>';
    for (var d = 1; d <= n; d++) {
      var ds = ym + '-' + hh(d);
      h += '<i class="' + (A.days.indexOf(ds) >= 0 ? 'on' : '') + (ds === t ? ' today' : '') + '" data-date="' + ds + '">' + d + '</i>';
    }
    $('#rpCal').innerHTML = h;
  }
  function notice(html) { var n = $('#examNotice'); n.innerHTML = html; n.hidden = !html; }

  /* ================= 全站學習者：對應這位學習者的會考紀錄 ================= */
  // 第一次用某位學習者打開會考單字本：這支手機有「還沒對應」的會考紀錄時，請學生自己選哪一份是他的
  // （只依學生選擇，不比對名字）；都不是、或沒有，就建立新的。一份紀錄只能對應一位學習者。
  var linkMode = false;
  // 寫進檔案的 cur（退回舊版時舊版打開的學生）：「我的學習」對應的那一份；「我的學習」還沒對應時，
  // 「我的學習」自己在用就是這一份，別人在用就保留檔案原本的（不要讓舊版打開別人的紀錄）
  function keepCur() { return LR.examOf(LR.DEF) || (LR.isDefault() ? null : false); }
  function freeExamIds() { return Object.keys(store.students).filter(function (id) { return !LR.examOwner(id); }); }
  function useStudent(id) {
    store.cur = id;
    stuBase = E.snapshot(store, id);
    linkMode = false;
    enterHome();
  }
  function createLinked() {
    var id = E.addStudent(store, LR.name(), today());
    stuBase = null;
    var r = E.commit(store, id, null, null, keepCur());
    stuBase = r.base;
    if (!r.ok) { saveWarn(true); }
    var lk = LR.linkExam(LR.current(), id);
    if (!lk.ok && lk.why !== 'save') { notice(ic('warn') + ' 對應會考紀錄時出了問題，請重新整理再試一次。'); return; }
    useStudent(id);
  }
  function renderLink() {
    var free = freeExamIds();
    linkMode = true;
    $('#whoTitle').textContent = '這是你的會考單字本紀錄嗎？';
    $('#whoSub').textContent = '這支手機已經有下面的會考單字本紀錄。如果有一份是「' + LR.name() + '」以前練的，請點它，接著練習；都不是，就建立新的。';
    $('#whoList').innerHTML = free.map(function (id) {
      var x = store.students[id], words = x.w ? Object.keys(x.w).length : 0;
      return '<div class="who-row"><button type="button" class="who-pick who-link" data-id="' + esc(id) + '">' + ic('user') +
        '<b>' + esc(x.name || '（沒有名字）') + '</b><small>最後使用 ' + esc(x.last || '—') + '・連續打卡 ' + E.streak(x, today()) + ' 天・學過 ' + words + ' 個字</small></button></div>';
    }).join('');
    $('#newName').hidden = true;
    $('#addLbl').textContent = '都不是，幫我建立新的';
    show('who');
  }
  function linkStart() {
    var x = LR.examOf();
    if (x && store.students[x]) return useStudent(x);
    if (x) LR.unlinkExam(LR.current(), x);   // 原本對應的紀錄已經不在了（被刪除）：解除對應，重新選
    if (!freeExamIds().length) return createLinked();
    renderLink();
  }
  function pickLinked(id) {
    var x = store.students[id];
    if (!x) return;
    K.confirmBox('確定「' + (x.name || '（沒有名字）') + '」這份會考紀錄是「' + LR.name() + '」的嗎？之後用「' + LR.name() + '」打開會考單字本，就會接著這份紀錄練習。選錯了，可以在首頁的學習者管理「取消對應」。', '是我的', '再看看', function () {
      var r = LR.linkExam(LR.current(), id);
      if (!r.ok) {
        store = E.load(); store.cur = null;
        notice(ic('warn') + ' ' + (r.why === 'taken' ? '這份紀錄剛剛已經對應給別人了，請重新選。' : '沒有成功，請再試一次。'));
        return renderLink();
      }
      notice('');
      useStudent(id);
    });
  }
  // 設定頁：刪除「我的」會考紀錄（兩次確認；刪除後解除對應，下次打開會重新建立或選擇）
  function deleteMine() {
    var name = stuName();
    K.confirmBox('要永久刪除「' + name + '」的會考單字本紀錄嗎？單字盒子、打卡、連續天數、每週挑戰和統計都會不見，不能復原。課本英語的學習紀錄不受影響。', '我確定要刪除', '取消', function () {
      K.confirmBox('再確認一次：真的要永久刪除「' + name + '」的會考單字本紀錄嗎？', '永久刪除', '不要刪', function () {
        var id = store.cur, disk = E.load();
        delete disk.students[id];
        if (disk.cur === id) disk.cur = Object.keys(disk.students)[0] || null;
        if (!E.save(disk)) { saveWarn(true); return; }
        LR.unlinkExam(LR.current(), id);
        location.reload();
      });
    });
  }

  // 另一個分頁也在練同一位學生的會考單字本：提醒（合併存檔會盡量保留兩邊的進度，但同一個字兩邊都答時以後存的為準）
  var otherTabWarned = false;
  function onOtherTab(e) {
    if (otherTabWarned || !e || e.key !== E.KEY || !store.cur || !stuBase) return;
    var d = null;
    try { d = JSON.parse(e.newValue); } catch (x) { d = null; }
    var other = d && d.students && d.students[store.cur];
    if (!other || JSON.stringify(other) === JSON.stringify(stuBase)) return;
    otherTabWarned = true;
    notice(ic('warn') + ' 另一個分頁也在用「' + esc(stuName()) + '」的會考單字本。為了避免進度互相蓋掉，請只留一個分頁練習。');
  }

  /* ================= 誰在用 ================= */
  function renderWho() {
    if (LR) { LR.ui.open(); return; }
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
      var lk = e.target.closest('.who-link');
      if (lk) { pickLinked(lk.getAttribute('data-id')); return; }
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
      if (LR && linkMode) { createLinked(); return; }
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
    E.screenCleanDay(s, data.words, today(), data.tb);   // 快速篩選中途離開：已經篩過的字不再當今天的新字
    // 試算表改過、找不到的字就跳過
    ['rev', 'new'].forEach(function (f) { day[f] = day[f].filter(function (k) { return !!W(k); }); });
    E.checkDone(day);
    if (day.done) E.checkin(s, today());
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
    renderBookBox();
    renderWeeklyCard();
    $('#reportBtn').hidden = CLASS_MODE;
    // 第一次使用（還沒學過任何字）：問要不要先快速篩選
    $('#screenAsk').hidden = !(!CLASS_MODE && !s.screenAsked && !Object.keys(s.w).length && firstScreenTopic());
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
  // 錯題本（首頁）：幾個字、練錯題
  function renderBookBox() {
    var n = bookWords().length;
    $('#bookBox').innerHTML = ic('note') + ' 錯題本：<b>' + n + '</b> 個字' +
      (n ? '<button type="button" class="ex-link go-book">' + ic('repeat') + ' 練錯題</button><button type="button" class="ex-link go-review">' + ic('list') + ' 看錯題本</button>' : '<span class="ex-soft-note">（答錯的字會自動放進來，連續答對 2 次就畢業）</span>');
  }
  // 每週挑戰：週六、日開放；平日預告
  function renderWeeklyCard() {
    var t = today(), s = stu(), pick = E.weeklyPick(s, data.words, t), mon = E.weekStart(t);
    var rec = s.weeks && s.weeks[mon], btn = $('#weeklyBtn');
    if (E.isWeekend(t)) {
      $('#weeklyTitle').innerHTML = ic('trophy') + ' 每週挑戰開放中！';
      $('#weeklyText').innerHTML = pick.keys.length
        ? pick.keys.length + ' 題：本週學的字 ' + pick.week + ' 個・錯題本 ' + pick.book + ' 個' + (pick.fill ? '・以前的字 ' + pick.fill + ' 個' : '') + '。答錯的最後會再考一次。' +
          (rec ? '<br>' + ic('badge') + ' 本週已完成・最高 <b>' + rec.best + '</b> 分（可以再挑戰，紀錄留最高分）' : '')
        : '先學幾個字，就能挑戰囉！';
      btn.hidden = !pick.keys.length;
      btn.innerHTML = ic('trophy') + (rec ? ' 再挑戰一次' : ' 開始挑戰');
    } else {
      $('#weeklyTitle').innerHTML = ic('calendar') + ' 週末有每週挑戰';
      $('#weeklyText').innerHTML = '週六、週日開放 ' + E.WEEKLY_N + ' 題，考這週學的字和錯題本。本週已學 <b>' + pick.week + '</b> 個新字，加油！';
      btn.hidden = true;
    }
  }
  function scopeName() { return stu().set.adv ? '基本＋進階單字' : '基本 1200 字'; }
  function mdLabel(d) { return (+d.slice(5, 7)) + ' 月 ' + (+d.slice(8, 10)) + ' 日'; }
  // 會考倒數：第一行同時寫會考和背完目標日，第二行是建議
  function suggestText(sg) {
    if (sg.phase === 'over') return ic('target') + ' 會考加油！已經背過的字，複習就是最好的準備。';
    var head = '<span class="ex-count">' + ic('target') + ' <span class="nw">距離會考還有 <b>' + sg.left + '</b> 天</span>・<span class="nw">建議 <b>' + mdLabel(sg.target) + '</b> 前背完</span></span>';
    if (sg.phase === 'final') {
      return head + ic('flag') + ' 進入總複習階段！新字不用再趕，' +
        (sg.review ? '先把錯題本的 <b>' + sg.review + '</b> 個字清掉，每清掉一個都是分數。<button type="button" class="ex-link go-review">' + ic('list') + ' 看錯題本</button>' : '錯題本清空了，太棒了！每天把到期的字複習完就好。');
    }
    if (sg.phase === 'done') return head + ic('trophy') + ' ' + scopeName() + '都學過了！接下來每天複習就好。';
    return head + '每天背 <b>' + sg.perDay + '</b> 個字，就能在目標日前把' + scopeName() + '背完（建議，不勉強）。';
  }


  function bindHome() {
    // 總複習階段的「看需複習的字」：打開單字表、篩選需複習
    [$('#suggestLine'), $('#sSuggest'), $('#bookBox')].forEach(function (el) {
      el.addEventListener('click', function (e) {
        if (e.target.closest('.go-book')) return startBook();
        if (!e.target.closest('.go-review')) return;
        listState.topic = ''; listState.filter = 'review'; go('list');
      });
    });
    $('#weeklyBtn').addEventListener('click', startWeekly);
    $('#reportBtn').addEventListener('click', function () { go('report'); });
    $('#screenYes').addEventListener('click', function () { stu().screenAsked = 1; save(); var t = firstScreenTopic(); if (t) startScreen(t, true); else renderHome(); });
    $('#screenNo').addEventListener('click', function () { stu().screenAsked = 1; save(); renderHome(); });
    $('#topicBars').addEventListener('click', function (e) {
      var b = e.target.closest('.tp-screen');
      if (b) startScreen(data.topics[+b.getAttribute('data-t')], false);
    });
    $('#reportBtn2').addEventListener('click', function () { go('report'); });
    $('#rpBack').addEventListener('click', function () { go(reportFrom); });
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
      onFirst: function (w, ok) { var g = E.grade(s, keyOf(w), ok, t); E.addDone(day.rd, keyOf(w)); finishCheck(); save(); return g; },
      onDone: function () {}, after: sessionEnd };
    show('practice');
    startPractice(words);
  }
  // 新字：一組 GROUP 個：認識 → 練習（選好的方式）→（拼字挑戰）
  function startNew() {
    var words = left(day.new, day.nd).map(W).filter(Boolean), groups = [];
    for (var i = 0; i < words.length; i += GROUP) groups.push(words.slice(i, i + GROUP));
    run = { kind: 'new', title: '學新字', words: words, groups: groups, gi: 0, method: stu().set.method, triedKnow: {},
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
  function startFree(words, title) {
    var t = today(), s = stu();
    run = { kind: 'free', title: title || '練習', words: words, method: 'quiz',
      onFirst: function (w, ok) { var g = E.grade(s, keyOf(w), ok, t); save(); return g; }, onDone: function () {}, after: sessionEnd };
    show('practice');
    startPractice(words);
  }
  // 每週挑戰（週六、日）：錯題本＋本週學的字，不夠用以前的字補；三種題型混合；答錯的最後再考一次
  function startWeekly() {
    var t = today(), s = stu(), pick = E.weeklyPick(s, data.words, t);
    var words = shuffle(pick.keys.map(W).filter(Boolean));
    if (!words.length) return;
    run = { kind: 'weekly', title: '每週挑戰', words: words, method: 'quiz', retry: [], retryPhase: false,
      onFirst: function (w, ok) { return E.grade(s, keyOf(w), ok, t); }, onDone: function () {}, after: weeklyEnd };
    show('practice');
    run.queue = assignTypes(words);
    run.first = {}; run.doneN = 0; run.totalN = words.length;
    nextItem();
  }
  function weeklyEnd() {
    hush();
    var r = run, s = stu(), t = today();
    var right = r.words.filter(function (w) { return r.first[keyOf(w)] === true; }).length;
    var score = Math.round(right * 100 / r.words.length), rec = E.weekRecord(s, t, score);
    save();
    Snd.play('done');
    var list = r.words.map(function (w, i) {
      var ok = r.first[keyOf(w)];
      return '<li><button type="button" class="say-word" data-i="' + i + '"><span class="ic-wrap">' + ic('sound') + '</span><b lang="en">' + esc(w.en) + '</b>' + posHtml(w) +
        '<span class="zh">' + esc(w.zh) + '</span>' + (ok ? '<span class="mark good">' + ic('check') + ' 答對</span>' : '<span class="mark again">再練練</span>') + '</button></li>';
    }).join('');
    stage('<div class="result-card weekly-result"><div class="wk-badge">' + ic('badge') + '<span>本週挑戰完成</span></div>' +
      '<p class="ex-big">答對 <b>' + right + '</b> / ' + r.words.length + ' 題・<b>' + score + '</b> 分</p>' +
      '<p>' + (rec.isBest && rec.rec.plays > 1 ? ic('up') + ' 刷新本週最高分！' : '本週最高分：' + rec.rec.best + ' 分') + '</p>' +
      '<ul class="wrong-list">' + list + '</ul><div class="result-actions">' +
      '<button type="button" class="big-btn ghost" id="wkAgain">' + ic('repeat') + ' 再挑戰一次</button>' +
      '<button type="button" class="big-btn" id="toHome">' + ic('home') + ' 回到今天</button></div></div>');
    setTop(r.title, '完成', 1);
    $all('#stage .say-word').forEach(function (b) { b.addEventListener('click', function () { say(r.words[+b.getAttribute('data-i')].en); }); });
    $('#wkAgain').addEventListener('click', startWeekly);
    $('#toHome').addEventListener('click', quit);
  }
  function bookWords() { return E.bookKeys(stu()).map(W).filter(Boolean); }
  function startBook() { var l = bookWords().slice(0, 20); if (l.length) startFree(shuffle(l), '練錯題'); }

  var justChecked = false;
  function finishCheck() { if (E.checkDone(day)) { justChecked = true; E.checkin(stu(), today()); } }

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
      '</div><div class="stage-actions"><button type="button" class="big-btn" id="nextBtn">' + ic('next') + ' ' + (run.ii + 1 < n ? '下一個' : '我認識了，開始練習') + '</button>' +
      (run.triedKnow[keyOf(w)] ? '' : '<button type="button" class="big-btn ghost know-btn" id="knowBtn">' + ic('check') + ' 這個我會</button>') + '</div>');
    if ($('#knowBtn')) $('#knowBtn').addEventListener('click', function () { knowCheck(w); });
    $('#replay').addEventListener('click', function () { hush(); say(w.en); });
    bindEx(w);
    $('#nextBtn').addEventListener('click', function () {
      hush();
      run.ii++;
      if (run.ii < n) showIntro(); else startPractice(run.group);
    });
    sayTwice(w.en);
  }

  // 「這個我會」：先考一題看英文選中文。答對 → 第 3 盒、換下一個新字（不算進今天的新字數）；答錯 → 繼續學這個字
  function knowCheck(w) {
    hush();
    var k = keyOf(w), opts = place(K.distractors(w, 'zh', 3, data.words).concat(w.zh), w.zh, k + '|zh'), locked = false;
    run.triedKnow[k] = 1;
    stage('<div class="learn-card quiz"><p class="step-tip">' + ic('check') + ' 真的會嗎？選出意思</p><div class="prompt"><span class="word" lang="en">' + esc(w.en) + '</span>' + posHtml(w) + '</div>' +
      '<div class="options" id="qOpts">' + opts.map(function (o, i) { return '<button type="button" class="opt" data-i="' + i + '">' + esc(o) + '</button>'; }).join('') +
      '</div><div class="gentle" id="qReveal" hidden></div></div><div class="stage-actions" id="knowAct"></div>');
    var mine = run;
    $('#qOpts').addEventListener('click', function (e) {
      var b = e.target.closest('.opt'); if (!b || locked) return;
      locked = true;
      var ok = norm(opts[+b.getAttribute('data-i')]) === norm(w.zh), s = stu(), t = today();
      $all('#qOpts .opt').forEach(function (x) { x.disabled = true; if (norm(opts[+x.getAttribute('data-i')]) === norm(w.zh)) x.classList.add('right'); });
      E.screenTally(s, t);   // 「這個我會」算快速篩選的題數
      if (ok) {
        Snd.play('ok');
        E.screenPass(s, k, t);
        var nk = E.swapNew(s, data.words, t, data.tb, k);
        save();
        $('#qReveal').innerHTML = ic('sparkle') + ' 好厲害！這個字 7 天後複習時再確認。' + (nk ? '換下一個新字。' : '');
        $('#qReveal').hidden = false;
        say(w.en).then(function () { return wait(500); }).then(function () {
          if (run !== mine) return;
          var wi = run.words.indexOf(w);
          if (nk && W(nk)) { run.group[run.ii] = W(nk); if (wi >= 0) run.words[wi] = W(nk); }
          else { run.group.splice(run.ii, 1); if (wi >= 0) run.words.splice(wi, 1); }
          if (!run.group.length) { run.groups.splice(run.gi, 1); run.gi--; return nextGroup(); }
          if (run.ii >= run.group.length) startPractice(run.group); else showIntro();
        });
      } else {
        Snd.play('soft');
        b.classList.add('miss');
        save();
        $('#qReveal').innerHTML = '<b lang="en">' + esc(w.en) + '</b> ' + posHtml(w) + ' 是「' + esc(w.zh) + '」。沒關係，我們一起學它！';
        $('#qReveal').hidden = false;
        $('#knowAct').innerHTML = '<button type="button" class="big-btn" id="knowBack">' + ic('next') + ' 繼續學這個字</button>';
        $('#knowBack').addEventListener('click', function () { if (run === mine) showIntro(); });
        say(w.en);
      }
    });
  }

  /* ---------- 快速篩選：一個主題抽 10 題看英文選中文，不計時 ---------- */
  function topicLeftN(topic) { return E.topicLeft(stu(), data.words, topic, data.tb).n; }
  function firstScreenTopic() { for (var i = 0; i < data.topics.length; i++) if (topicLeftN(data.topics[i])) return data.topics[i]; return null; }
  function nextScreenTopic(topic) {
    for (var i = data.topics.indexOf(topic) + 1; i < data.topics.length; i++) if (topicLeftN(data.topics[i])) return data.topics[i];
    return null;
  }
  function startScreen(topic, seq) {
    var s = stu(), t = today(), pick = E.screenPick(s, data.words, topic, data.tb);
    var words = pick.keys.map(W).filter(Boolean);
    if (!words.length) return go('progress');
    run = { kind: 'screen', title: '快速篩選・' + topic, topic: topic, seq: seq, rest: pick.rest, words: words, method: 'quiz',
      onFirst: function (w, ok) { if (ok) E.screenPass(s, keyOf(w), t); else E.screenMiss(s, keyOf(w), t); }, onDone: function () {}, after: screenEnd };
    show('practice');
    run.queue = words.map(function (w) { return { w: w, type: 'en2zh' }; });
    run.first = {}; run.doneN = 0; run.totalN = words.length;
    nextItem();
  }
  function screenEnd() {
    hush();
    var r = run, s = stu(), t = today();
    var res = E.screenFinish(s, r.first, r.rest, t);
    E.screenCleanDay(s, data.words, t, data.tb);
    ensureDay(); save();   // 只做快速篩選不會打卡（checkDone 會擋）
    Snd.play('done');
    var list = r.words.map(function (w, i) {
      var ok = r.first[keyOf(w)];
      return '<li><button type="button" class="say-word" data-i="' + i + '"><span class="ic-wrap">' + ic('sound') + '</span><b lang="en">' + esc(w.en) + '</b>' + posHtml(w) +
        '<span class="zh">' + esc(w.zh) + '</span>' + (ok ? '<span class="mark good">' + ic('check') + ' 答對</span>' : '<span class="mark again">再練練</span>') + '</button></li>';
    }).join('');
    var msg = res.pass
      ? '<p class="screen-pass">' + ic('sparkle') + ' 這個主題你大概都會了！之後複習時再確認</p>' + (res.added ? '<p>同主題另外 <b>' + res.added + '</b> 個沒抽到的字，也一起放進複習了。</p>' : '')
      : '<p>答對的字 7 天後複習時再確認；答錯的字放進錯題本；這個主題其他的字照正常進度學。</p>';
    var nt = r.seq ? nextScreenTopic(r.topic) : null, again = topicLeftN(r.topic);
    var actions = (nt ? '<button type="button" class="big-btn" id="scNext">' + ic('next') + ' 測下一個主題（' + esc(nt) + '）</button>' : '') +
      (!r.seq && again ? '<button type="button" class="big-btn ghost" id="scAgain">' + ic('repeat') + ' 再測這個主題（還沒學 ' + again + ' 個）</button>' : '') +
      '<button type="button" class="big-btn' + (nt ? ' ghost' : '') + '" id="toHome">' + ic('home') + ' 回到今天</button>';
    stage('<div class="result-card screen-result"><h2 class="win">' + ic('target') + ' ' + esc(r.topic) + ' 測完了</h2>' +
      '<p class="ex-big">答對 <b>' + res.right + '</b> / ' + res.total + ' 題</p>' + msg +
      '<ul class="wrong-list">' + list + '</ul><div class="result-actions">' + actions + '</div></div>');
    setTop(r.title, '完成', 1);
    $all('#stage .say-word').forEach(function (b) { b.addEventListener('click', function () { say(r.words[+b.getAttribute('data-i')].en); }); });
    if ($('#scNext')) $('#scNext').addEventListener('click', function () { startScreen(nt, true); });
    if ($('#scAgain')) $('#scAgain').addEventListener('click', function () { startScreen(r.topic, false); });
    $('#toHome').addEventListener('click', quit);
  }

  // ② 練習：閃卡、自測、小測驗都一樣：第一次的結果算數（onFirst），答對才算完成（onDone），不熟的字等一下再出現
  // 題型：看英文選中文、聽發音選中文輪流；學過一次以上的字（不是學新字的時候）再加例句填空
  function clozeOk(w) { return run.kind !== 'new' && run.kind !== 'night' && !!stu().w[keyOf(w)] && !!clozeFor(w); }
  function typeFor(w, i) {
    var cycle = clozeOk(w) ? ['en2zh', 'listen', 'cloze'] : ['en2zh', 'listen'];
    var t = cycle[i % cycle.length];
    return t === 'listen' && !HAS_TTS ? 'en2zh' : t;
  }
  // 小測驗的題型：能出填空的字一半出填空，其他題看英文選中文、聽發音輪流
  function assignTypes(words) {
    var c = 0, n = 0;
    return words.map(function (w) {
      if (clozeOk(w) && c++ % 2 === 0) return { w: w, type: 'cloze' };
      return { w: w, type: typeFor(w, n++ % 2) };
    });
  }
  function startPractice(words) {
    run.queue = run.method === 'quiz' ? assignTypes(words) : words.map(function (w) { return { w: w, type: 'en2zh' }; });
    run.queue = shuffle(run.queue);  // 每次出題順序都不一樣（要複習哪些字不變）
    run.first = {};
    run.doneN = 0;
    run.totalN = words.length;
    nextItem();
  }
  function practiceTop() {
    var base = run.kind === 'night' ? run.base : 0, total = run.kind === 'night' ? run.total : run.totalN;
    if (run.kind === 'screen') return setTop(run.title, '第 ' + Math.min(run.doneN + 1, run.totalN) + ' / ' + run.totalN + ' 題', run.doneN / run.totalN);
    if (run.kind === 'weekly') {
      return setTop(run.title, run.retryPhase ? '再考一次答錯的題目・剩 ' + run.queue.length + ' 題' : '第 ' + Math.min(run.doneN + 1, run.totalN) + ' / ' + run.totalN + ' 題', run.retryPhase ? 1 : run.doneN / run.totalN);
    }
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
    if (!(k in run.first)) {
      run.first[k] = ok;
      if (run.kind === 'screen') E.screenTally(stu(), today());   // 快速篩選另外算
      else if (run.kind !== 'night') E.tally(stu(), today(), ok);   // 月成績單：練習題數、答對題數（平常的學習、複習、每週挑戰）
      var g = run.onFirst(item.w, ok);
      if (g && g.grad) gradToast(item.w);
      save();
    }
    run.queue.shift();
    var again = { w: item.w, type: item.type === 'listen' || !HAS_TTS ? 'en2zh' : 'listen' };
    if (run.kind === 'screen') { run.doneN++; return; }   // 快速篩選：每個字只考一次
    if (run.kind === 'weekly') {
      // 每週挑戰：每題只考一次，答錯的最後再考一次
      if (!run.retryPhase && !ok) run.retry.push(again);
      if (!run.queue.length && !run.retryPhase && run.retry.length) { run.retryPhase = true; run.queue = run.retry; }
      run.doneN++;
      return;
    }
    if (ok) { run.doneN++; run.onDone(item.w); }
    else if (run.method === 'cards') run.queue.splice(Math.min(3, run.queue.length), 0, again);
    else run.queue.push(again);
  }
  // 錯題本畢業：溫和的提示，2.5 秒後自己消失
  function gradToast(w) {
    var t = $('#gradToast');
    if (!t) { t = document.createElement('div'); t.id = 'gradToast'; t.className = 'grad-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.innerHTML = ic('medal') + ' 畢業了！<b lang="en">' + esc(w.en) + '</b> 離開錯題本';
    t.hidden = false;
    clearTimeout(gradToast.timer);
    gradToast.timer = setTimeout(function () { t.hidden = true; }, 2500);
    Snd.play('done');
  }
  // 答錯時的說明：備註、例句和翻譯（有填才顯示）
  function explainHtml(w, noEx) {
    return (w.note ? '<span class="ex-note">' + ic('bulb') + ' ' + esc(w.note) + '</span>' : '') +
      (!noEx && w.ex ? '<span class="ex-sent" lang="en">' + esc(w.ex) + '</span>' + (w.exZh ? '<span class="ex-sent-zh">' + esc(w.exZh) + '</span>' : '') : '');
  }

  function showCard(item) {
    var w = item.w;
    stage('<div class="flash-wrap">' +
      '<button type="button" class="flash" id="flash" aria-label="翻面"><div class="face front"><span class="big-word" lang="en">' + esc(w.en) + '</span></div>' +
      '<div class="face back"><span class="big-word" lang="en">' + esc(w.en) + '</span><div class="meaning">' + posHtml(w) + '<span class="zh">' + esc(w.zh) + '</span></div>' +
      (w.note ? '<p class="note">' + esc(w.note) + '</p>' : '') +
      (w.ex ? '<p class="note" lang="en">' + esc(w.ex) + (w.exZh ? '<br><span lang="zh-Hant">' + esc(w.exZh) + '</span>' : '') + '</p>' : '') + '</div>' +
      '<span class="flip-hint">' + ic('repeat') + ' 點卡片翻面</span></button>' +
      '<button type="button" class="say-btn" id="cardSay" aria-label="聽發音">' + ic('sound') + '</button>' +
      '<div class="card-stars">' + starsOf(w) + '</div><p class="left-info"><span class="swipe-tip">往左滑：還不熟　往右滑：會了</span></p></div>' +
      '<div class="stage-actions two"><button type="button" class="big-btn ghost" id="notYet">' + ic('repeat') + ' 還不熟</button>' +
      '<button type="button" class="big-btn" id="gotIt">' + ic('check') + ' 會了</button></div>');
    $('#flash').addEventListener('click', function () { $('#flash').classList.toggle('flipped'); Snd.play('flip'); });
    PracticeFX.bindSwipe($('#flash'), function (know) { if (run && run.queue[0] === item) { Snd.play(know ? 'ok' : 'flip'); answered(item, know); nextItem(); } });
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
      '<div id="selfAns" class="self-ans" hidden><div class="meaning">' + posHtml(w) + '<span class="zh">' + esc(w.zh) + '</span></div>' + (w.note ? '<p class="note">' + esc(w.note) + '</p>' : '') + exHtml(w) + '</div>' +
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

  // 例句填空：找得到目標字、而且有例句翻譯才出（快取在單字上）；選項每次重新挑
  // 翻譯在作答前就顯示：很多例句太短（He is ___.），只看英文好幾個選項都說得通，看了中文就只有一個答案
  function clozeFor(w) {
    if (w._cz === undefined) w._cz = (String(w.exZh || '').trim() && E.clozeFind(w)) || false;
    return w._cz;
  }
  var rankDistractors = function (w, list, n) {
    var ens = K.distractors(w, 'en', n, list), by = {};
    list.forEach(function (x) { if (!by[x.en]) by[x.en] = x; });
    return ens.map(function (e) { return by[e]; }).filter(Boolean);
  };
  rankDistractors.close = K.closeness;
  function clozeQ(w) {
    var s = stu();
    return E.clozeQuestion(w, clozeFor(w), data.words, function (x) { return !!s.w[keyOf(x)]; }, rankDistractors);
  }
  // 小測驗：看英文選中文、聽發音選中文、例句填空；干擾選項從同一個主題優先挑
  function showQuiz(item) {
    var w = item.w, cz = item.type === 'cloze' ? clozeQ(w) : null;
    if (item.type === 'cloze' && !cz) item.type = 'en2zh';
    var q = cz ? { item: item, cz: cz, answer: cz.answer, options: place(cz.options, cz.answer, keyOf(w) + '|cz') }
      : { item: item, answer: w.zh, options: place(K.distractors(w, 'zh', 3, data.words).concat(w.zh), w.zh, keyOf(w) + '|zh') };
    run.q = q; run.locked = false;
    var prompt = cz
      ? '<p class="step-tip">' + ic('pencil') + ' 例句填空：看中文，選出空格裡的字</p><p class="cloze" id="czSent" lang="en">' + esc(cz.before) + '<span class="blank" id="czBlank">______</span>' + esc(cz.after) + '</p><p class="cloze-zh" id="czZh">' + esc(w.exZh || '') + '</p>'
      : item.type === 'listen'
        ? '<p class="step-tip">' + ic('ear') + ' 聽發音，選出中文意思</p><div class="prompt listen"><button type="button" class="say-btn big" id="qSay" aria-label="再聽一次">' + ic('sound') + '</button><span class="replay-hint">點喇叭再聽一次</span></div>'
        : '<p class="step-tip">' + ic('en') + ' 這個字是什麼意思？</p><div class="prompt"><span class="word" lang="en">' + esc(w.en) + '</span>' + posHtml(w) + '</div>';
    stage('<div class="learn-card quiz' + (cz ? ' cloze-card' : '') + '">' + prompt + '<div class="options' + (cz ? ' en-opts' : '') + '" id="qOpts">' + q.options.map(function (o, i) {
      return '<button type="button" class="opt" data-i="' + i + '"' + (cz ? ' lang="en"' : '') + '>' + esc(o) + '</button>';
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
    if (!ok) { btn.classList.add('miss'); Snd.play('soft'); } else { Snd.play('ok'); PracticeFX.yay($('#stage .learn-card')); }
    var r = $('#qReveal'), again = run.kind === 'screen' ? '沒關係，這個字放進錯題本，之後會慢慢練' : run.kind === 'weekly' ? (run.retryPhase ? '' : '沒關係，最後會再考一次') : '沒關係，等一下會再出現一次';
    if (q.cz) {
      // 作答後：把答案填進句子、念整句（翻譯一開始就顯示了）
      $('#czBlank').textContent = q.answer;
      $('#czBlank').classList.add(ok ? 'filled' : 'filled-gentle');
      if (!ok) {
        r.innerHTML = '答案是 <b lang="en">' + esc(q.answer) + '</b>（' + esc(w.en) + ' ' + posHtml(w) + ' ' + esc(w.zh) + '）' + explainHtml(w, true) + (again ? '<small>' + again + '</small>' : '');
        r.hidden = false;
      }
      Promise.all([wait(ok ? 900 : 2200), wait(200).then(function () { return run && run.q === q ? say(w.ex, CONFIG.SENTENCE_RATE) : null; })])
        .then(function () { if (run && run.q === q) nextItem(); });
      return;
    }
    if (ok) {
      (q.item.type === 'en2zh' ? say(w.en) : wait(0)).then(function () { return wait(450); }).then(function () { if (run && run.q === q) nextItem(); });
    } else {
      r.innerHTML = '<b lang="en">' + esc(w.en) + '</b> ' + posHtml(w) + ' 是「' + esc(w.zh) + '」' + explainHtml(w) + (again ? '<small>' + again + '</small>' : '');
      r.hidden = false;
      Promise.all([wait(w.note || w.ex ? 3000 : 1800), wait(250).then(function () { return run && run.q === q ? say(w.en) : null; })]).then(function () { if (run && run.q === q) nextItem(); });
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
      $('#slots').classList.add('right'); Snd.play('ok'); PracticeFX.yay($('#stage .learn-card'));
      say(w.en).then(function () { return wait(400); }).then(function () { if (run && run.sp === sp) { run.si++; showSpell(); } });
    } else {
      $('#slots').classList.add('miss'); Snd.play('soft');
      $('#spReveal').innerHTML = '正確拼法是 <b lang="en">' + esc(w.en) + '</b>，再拼一次看看！' + explainHtml(w); $('#spReveal').hidden = false;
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
    if (checked || (r.words.length && r.words.every(function (w) { return r.first && r.first[keyOf(w)] === true; }))) PracticeFX.celebrate($('#practice'));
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
    $('#reportBtn2').hidden = CLASS_MODE;
    $('#progMaster').innerHTML = ic('medal') + ' 真正熟記（第 6 盒又答對）：<b>' + p.mastered + '</b> 個・範圍：' + scopeName() + ' ' + p.total + ' 個';
    $('#tbLine').innerHTML = p.tb.total
      ? '課本學過的字：已學會 <b>' + p.tb.known + '/' + p.tb.total + '</b>' + (p.tb.learned > p.tb.known ? '（學習中 ' + (p.tb.learned - p.tb.known) + ' 個）' : '')
      : '試算表的課本單字分頁還沒有和會考單字相同的字。';
    $('#weekBox').innerHTML = E.week(s, data.words, today()).map(function (x) {
      return '<div class="wk"><span>' + dateLabel(x.date).replace(/^\d+月/, '') + '</span><b>' + x.n + '</b></div>';
    }).join('');
    $('#topicBars').innerHTML = p.topics.map(function (t) {
      var nl = topicLeftN(t.name), ti = data.topics.indexOf(t.name);
      var kp = t.total ? t.known / t.total * 100 : 0, lp = t.total ? (t.learned - t.known) / t.total * 100 : 0;
      return '<div class="tp"><div class="tp-head"><b>' + esc(t.name) + '</b><span>' + t.known + ' / ' + t.total + '</span></div>' +
        '<div class="tp-bar"><i class="k" style="width:' + kp + '%"></i><i class="l" style="width:' + lp + '%"></i></div>' +
        (nl && ti >= 0 ? '<button type="button" class="tp-screen" data-t="' + ti + '">' + ic('target') + '我可能都會了，測一下<small>（還沒學 ' + nl + ' 個）</small></button>' : '') + '</div>';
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
      '<span class="w-zh">' + posHtml(w) + esc(w.zh) + '</span>' + (st === 'review' ? '<span class="w-miss">' + (r.x ? '錯 ' + r.x + ' 次' : '自己加入') + '</span>' : '') + '<span class="w-stars">' + K.starsHtml(E.starsOf(r)) + '</span>' +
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
    $('#lPractice').innerHTML = listState.filter === 'review' ? ic('repeat') + ' 練錯題（' + Math.min(20, list.length) + ' 個）' : ic('check') + ' 用小測驗練習這些字' + (list.length > 20 ? '（前 20 個）' : '');
  }
  function bindList() {
    $('#lTopic').addEventListener('change', function (e) { listState.topic = e.target.value; renderList(true); });
    $('#lFilter').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { listState.filter = b.getAttribute('data-v'); renderList(true); } });
    $('#lMore').addEventListener('click', function () { listState.limit += 100; renderList(false); });
    $('#lPractice').addEventListener('click', function () {
      var l = listWords();
      if (listState.filter === 'review') l = shuffle(l);
      l = l.slice(0, 20);
      if (l.length) startFree(l, listState.filter === 'review' ? '練錯題' : '練習');
    });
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
    if (LR) return linkStart();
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
    if (LR) {
      // 換人：重新打開會考單字本（用新的學習者對應的紀錄）；設定頁的「學生」卡片改成全站學習者
      LR.ui.setup({ sheetId: sheetId, onSwitch: function () { location.href = 'exam.html' + (rawSheet ? '?sheet=' + encodeURIComponent(rawSheet) : ''); } });
      $('#stuCard').innerHTML = '<h2>' + ic('user') + ' 學習者</h2>' +
        '<p class="ex-sub">會考單字本的紀錄跟著全站的學習者：在首頁或這裡換人，兩邊都會一起換。每個人的會考紀錄分開記。</p>' +
        '<button type="button" id="sWho" class="big-btn ghost">' + ic('users') + ' 換人或新增學習者</button>' +
        '<button type="button" id="sDelMine" class="big-btn ghost ex-danger">' + ic('trash') + ' 刪除我的會考單字本紀錄…</button>';
      $('#sDelMine').addEventListener('click', deleteMine);
      window.addEventListener('storage', onOtherTab);
      LR.ui.boot();
    }
    bindKeep(); bindWho(); bindHome(); bindList(); bindSettings(); bindPage();
    fitHeight();
    $('#backLink').href = K.link('index.html' + (rawSheet ? '?sheet=' + encodeURIComponent(rawSheet) : ''));
    if (CLASS_MODE) $('#where').textContent = '課堂模式（不記錄）';
    if (rawSheet && !sheetId) { notice(ic('warn') + ' 網址裡的試算表代碼看不懂。'); $('#loading').innerHTML = ''; return; }
    SheetLoader.load(sheetId, {
      cache: 'fast',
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
  window.ExamApp = { _store: function () { return store; }, _run: function () { return run; }, _day: function () { return day; }, _data: data, today: today, INAPP: INAPP, clozeQ: clozeQ, pickVoice: pickVoice, _save: function () { save(); }, _go: function (v) { go(v); } };
})();
