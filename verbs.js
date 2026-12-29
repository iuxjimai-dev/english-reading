/* ============================================================
 *  不規則動詞過去式練習（verbs.html）主程式（一般不需要修改）
 *  動詞、分組、出題規則在 verbs-core.js；不用讀試算表。
 *  紀錄 enReadingPractice.verbs.v1（依學習者分開；課堂模式不讀也不寫）。
 * ============================================================ */
(function () {
  'use strict';

  var REC_KEY = 'enReadingPractice.verbs.v1';
  var SET_KEY = 'enReadingPractice.verbs.settings.v1';     // 音效（共用、不分人）
  var READ_SET_KEY = 'enReadingPractice.settings.v1';
  var V = VerbsCore, K = WordKit, CLASS_MODE = K.CLASS_MODE;
  var HAS_TTS = !!window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined';
  var loadJSON = K.loadJSON, saveJSON = K.saveJSON;
  var REVIEW_MAX = 10;
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $all(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function ic(name) { return Icons.svg(name); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function today() {
    if (window.__VERBS_TODAY) return window.__VERBS_TODAY;
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  var params = new URLSearchParams(location.search);
  var fromHome = params.get('from') === 'home';
  var set = Object.assign({ sound: true }, loadJSON(SET_KEY, {}));
  var LR = window.Learner || null;
  function pk(k) { return LR ? LR.key(k) : k; }

  /* ================= 紀錄（課堂模式只放在記憶體） ================= */
  var memStore = V.clean({});
  function store() { return CLASS_MODE ? memStore : V.clean(loadJSON(pk(REC_KEY), {})); }
  // 每次存檔前先重新讀，才不會蓋掉另一個分頁寫的
  function save(fn) { var s = store(); fn(s); if (!CLASS_MODE) saveJSON(pk(REC_KEY), s); }
  function range() { var r = store().range; return r == null || isNaN(+r) ? V.maxAt() : +r; }

  /* ================= 音效、念 ================= */
  var Snd = {
    ctx: null, out: null, paused: false, busyUntil: 0,
    ensure: function () {
      if (!set.sound) return null;
      if (!this.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { this.ctx = new AC(); this.out = this.ctx.createGain(); this.out.connect(this.ctx.destination); } catch (e) { this.ctx = null; return null; }
      }
      if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) { /* 忽略 */ } }
      return this.ctx;
    },
    busyMs: function () { return Math.max(0, this.busyUntil - Date.now()); },
    vol: function (v) { if (this.out && this.ctx) { try { this.out.gain.setValueAtTime(v, this.ctx.currentTime); } catch (e) { /* 忽略 */ } } },
    pause: function () { this.paused = true; this.vol(0); },
    resume: function () { this.paused = false; this.vol(1); },
    tone: function (f, dur, type, vol, delay) {
      var c = this.ensure(); if (!c) return;
      var t = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.out); o.start(t); o.stop(t + dur + 0.02);
      this.busyUntil = Math.max(this.busyUntil, Date.now() + ((delay || 0) + dur + 0.05) * 1000);
    },
    play: function (name) {
      if (!set.sound || this.paused) return;
      var s = this;
      ({
        ok: function () { s.tone(660, 0.12, 'triangle', 0.14); s.tone(990, 0.16, 'triangle', 0.14, 0.09); },
        soft: function () { s.tone(330, 0.18, 'sine', 0.1); },
        pick: function () { s.tone(740, 0.05, 'triangle', 0.07); },
        flip: function () { s.tone(520, 0.08, 'triangle', 0.08); },
        done: function () { [523, 659, 784, 1047].forEach(function (f, i) { s.tone(f, 0.22, 'triangle', 0.14, i * 0.12); }); }
      })[name]();
    }
  };
  // 美式發音（read 的過去式念 [rɛd]）
  function pickVoice() {
    if (!HAS_TTS) return null;
    var us = EnVoices.list().filter(function (v) { return /^en[-_]us$/i.test(String(v.lang || '')); });
    return EnVoices.pick((loadJSON(READ_SET_KEY, {}) || {}).voiceURI || '', us) || null;
  }
  var speaker = K.makeSpeaker(Snd, pickVoice);
  function say(t, rate) { return speaker.say(t, rate || CONFIG.WORD_RATE || 0.8); }
  function hush() { speaker.stop(); }
  // 原形、過去式各念一次
  function sayPair(v) {
    var my = run;
    return say(V.sayBase(v)).then(function () { return wait(350); }).then(function () {
      if (run === my) return say(V.sayPast(v));
    });
  }
  function wakeTTS() {
    if (HAS_TTS) { try { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* iPhone 要先喚醒語音 */ } }
  }

  /* ================= 畫面切換 ================= */
  var run = null;
  function inPractice() { return document.body.classList.contains('in-practice'); }
  function fitHeight() {
    var vv = window.visualViewport, h = vv ? Math.round(vv.height * vv.scale) : window.innerHeight;
    document.documentElement.style.setProperty('--app-h', h + 'px');
  }
  function show(id) {
    ['setup', 'practice'].forEach(function (s) { $('#' + s).hidden = s !== id; });
    document.body.classList.toggle('in-practice', id === 'practice');
    document.documentElement.classList.toggle('in-practice', id === 'practice');
    fitHeight();
    window.scrollTo(0, 0);
  }
  function setTop(title, sub, frac) {
    $('#pTitle').textContent = title;
    $('#pSub').textContent = sub || '';
    $('#pFill').style.width = Math.max(0, Math.min(1, frac || 0)) * 100 + '%';
  }
  function stage(html) { var s = $('#stage'); s.innerHTML = html; s.scrollTop = 0; return s; }
  function quit() {
    hush();
    var g = run && run.gid;
    run = null;
    renderSetup();
    show('setup');
    if (g) focusGroup(g);
  }
  function backUrl() {
    var u = new URL('index.html', location.href), tab = params.get('tab') || '', lesson = params.get('lesson') || '', sheet = params.get('sheet');
    if (sheet) u.searchParams.set('sheet', sheet);
    if (tab) u.searchParams.set('tab', tab);
    if (tab && lesson) u.searchParams.set('lesson', lesson.split(',')[0]);
    if (fromHome) u.searchParams.set('home', '1');
    return K.link(u.pathname.split('/').pop() + u.search);
  }

  /* ================= 選組別 ================= */
  function pairHtml(v) { return '<span class="vb-pair" lang="en">' + esc(v.b) + ' → ' + esc(v.p) + '</span>'; }
  function groupHtml(g, s, lim) {
    var words = V.groupWords(g.id, lim), lv = V.levelOf(s, g.id), all = lv >= V.MAX_LV, nextLv = all ? 1 : lv + 1;
    var dots = V.LEVELS.map(function (L) {
      var done = !CLASS_MODE && L.n <= lv, open = V.unlocked(s, g.id, L.n, CLASS_MODE), now = !CLASS_MODE && !all && L.n === nextLv;
      return '<button type="button" class="vb-lv' + (done ? ' done' : '') + (now ? ' now' : '') + '" data-g="' + g.id + '" data-lv="' + L.n + '"' + (open ? '' : ' disabled') +
        ' aria-label="第 ' + L.n + ' 關 ' + L.name + (done ? '（過關了）' : open ? '' : '（先過前一關）') + '"><b>' + L.n + '</b><small>' + L.name + '</small></button>';
    }).join('');
    return '<section class="vb-group' + (!CLASS_MODE && all ? ' done' : '') + '" data-g="' + g.id + '">' +
      '<div class="vb-ghead"><h3>' + esc(g.name) + '</h3><span class="vb-n">' + words.length + ' 個字</span>' +
      (!CLASS_MODE && all ? '<span class="g-badge">' + ic('badge') + ' 6 關都過了</span>' : '') + '</div>' +
      '<p class="vb-pairs">' + words.map(pairHtml).join('') + '</p>' +
      '<div class="vb-lvs" role="group" aria-label="關卡">' + dots + '</div>' +
      '<button type="button" class="g-btn main vb-go" data-g="' + g.id + '" data-lv="' + nextLv + '">' + ic('play') + ' ' +
      (CLASS_MODE ? '從第 1 關開始' : all ? '全部過關了！從第 1 關再練' : lv ? '接著練第 ' + nextLv + ' 關：' + V.LEVELS[nextLv - 1].name : '開始第 1 關：翻卡') + '</button></section>';
  }
  function renderSetup() {
    var s = store(), lim = range();
    $('#rangeSel').innerHTML = V.ranges().map(function (r) {
      return '<option value="' + r.v + '"' + (r.v === lim ? ' selected' : '') + '>' + esc(r.label) + '</option>';
    }).join('');
    var n = V.VERBS.filter(function (v) { return V.inRange(v, lim); }).length;
    $('#rangeCount').textContent = n + ' 個動詞';
    $('#classNote').hidden = !CLASS_MODE;
    var wrong = CLASS_MODE ? [] : V.wrongWords(s, lim), rb = $('#reviewBtn');
    rb.hidden = !wrong.length;
    rb.innerHTML = ic('repeat') + ' 練錯過的字（' + wrong.length + ' 個）';
    $('#groupList').innerHTML = V.groupsIn(lim).map(function (g) { return groupHtml(g, s, lim); }).join('');
    $('#where').textContent = '';
  }
  function focusGroup(id) {
    var el = $('.vb-group[data-g="' + id + '"]');
    if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'center' }); } catch (e) { /* 忽略 */ } }
  }

  /* ================= 一關 ================= */
  function startLevel(gid, lv) {
    var words = V.groupWords(gid, range());
    if (!words.length) return;
    var list = lv === 1 ? words.slice() : V.order(words, store());
    run = { kind: 'level', gid: gid, lv: lv, list: list.map(function (v) { return { v: v, lv: lv }; }), i: 0, total: list.length, first: {}, again: {}, place: K.placer() };
    show('practice');
    if (lv === 1) renderIntro(); else renderItem();
  }
  function startReview() {
    var s = store(), words = V.order(V.wrongWords(s, range()), s).slice(0, REVIEW_MAX);
    if (!words.length) return;
    // 每個字用它那一組「還沒過的那一關」來考（至少選擇題、最多聽寫）
    run = {
      kind: 'review', gid: null, lv: 0, i: 0, total: words.length, first: {}, again: {}, place: K.placer(),
      list: words.map(function (v) { return { v: v, lv: Math.min(5, Math.max(2, V.levelOf(s, v.g) + 1)) }; })
    };
    show('practice');
    renderItem();
  }
  function cur() { return run.list[run.i]; }
  function titleOf() { return run.kind === 'review' ? '練錯過的字' : V.groupOf(run.gid).name; }
  function subOf(it) {
    var L = V.LEVELS[it.lv - 1];
    return (run.kind === 'review' ? '' : '第 ' + run.lv + ' 關・') + L.name + '・' + Math.min(run.i + 1, run.list.length) + ' / ' + run.list.length;
  }
  function top(it) {
    var done = Object.keys(run.first).length;
    setTop(titleOf(), subOf(it), run.lv === 1 ? run.i / run.total : done / run.total);
  }
  function atTag(v) { return '<span class="vb-at">' + esc(V.atLabel(v.at)) + '</span>'; }
  function baseHtml(v) {
    return '<div class="vb-base"><span class="vb-lab">原形</span><b lang="en">' + esc(v.b) + '</b><span class="vb-zh">' + esc(v.zh) + '</span>' + atTag(v) + '</div>';
  }
  function chg(v) { return esc(V.marked(v, '\u0001', '\u0002')).replace(/\u0001/g, '<mark>').replace(/\u0002/g, '</mark>'); }

  /* ---------- 第 1 關：翻卡 ---------- */
  function renderIntro() {
    var g = V.groupOf(run.gid);
    setTop(titleOf(), '第 1 關・翻卡', 0);
    stage('<div class="learn-card vb-tipcard"><p class="step-tip">' + ic('bulb') + ' 這一組的規律</p><h3>' + esc(g.name) + '</h3><p class="g-tip">' + esc(g.tip) + '</p>' +
      '<p class="vb-pairs big">' + run.list.map(function (it) { return '<span class="vb-pair" lang="en">' + esc(it.v.b) + ' → ' + chg(it.v) + '</span>'; }).join('') + '</p></div>' +
      '<div class="stage-actions"><button type="button" class="big-btn" id="goCards">' + ic('cards') + ' 一張一張看</button></div>');
    $('#goCards').addEventListener('click', function () { wakeTTS(); renderItem(); });
  }
  function renderCard(it) {
    var v = it.v;
    run.flipped = false;
    stage('<div class="vb-flip" id="flip" role="button" tabindex="0" aria-label="翻過來看過去式">' +
      '<div class="face front"><span class="vb-lab">原形</span><b class="vb-word" lang="en">' + esc(v.b) + '</b><span class="vb-zh">' + esc(v.zh) + '</span>' + atTag(v) +
      '<span class="flip-hint">點一下，翻過來看過去式</span></div>' +
      '<div class="face back"><span class="vb-lab">過去式</span><b class="vb-word" lang="en">' + chg(v) + '</b><span class="vb-from" lang="en">' + esc(v.b) + ' → ' + esc(v.p) + '</span>' +
      (v.alt ? '<span class="vb-alt">也可以寫 <b lang="en">' + esc(v.alt.join('、')) + '</b></span>' : '') +
      (v.sp ? '<span class="vb-alt">念起來像 <b lang="en">' + esc(v.sp) + '</b></span>' : '') + '</div></div>' +
      '<div class="stage-actions two"><button type="button" class="big-btn ghost" id="hear">' + ic('sound') + ' 再聽一次</button>' +
      '<button type="button" class="big-btn" id="nextCard" disabled>' + ic('next') + ' ' + (run.i + 1 < run.list.length ? '下一張' : '看完了') + '</button></div>');
    function flip() {
      var f = $('#flip');
      if (!f) return;
      if (!run.flipped) { run.flipped = true; f.classList.add('flipped'); Snd.play('flip'); $('#nextCard').disabled = false; try { $('#nextCard').focus({ preventScroll: true }); } catch (e) { /* 忽略 */ } }
      sayPair(v);
    }
    $('#flip').addEventListener('click', flip);
    $('#flip').addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
    $('#hear').addEventListener('click', function () { if (run.flipped) sayPair(v); else say(V.sayBase(v)); });
    $('#nextCard').addEventListener('click', function () { hush(); next(); });
    say(V.sayBase(v));
  }

  /* ---------- 第 2～6 關 ---------- */
  function renderItem() {
    hush();
    var it = cur();
    run.locked = false;
    top(it);
    if (it.lv === 1) return renderCard(it);
    if (it.lv === 2) return renderChoose(it);
    if (it.lv === 3) return renderFill(it);
    return renderType(it);
  }
  function againTag(it) { return run.again[it.v.key] && run.first[it.v.key] === false ? '<span class="g-again">再試一次</span>' : ''; }
  function kind(it, text) { return '<p class="step-tip">' + text + againTag(it) + '</p>'; }

  function renderChoose(it) {
    var v = it.v, opts = run.place([v.p].concat(V.distractors(v)), v.p, v.key, function (a, b) { return V.norm(a) === V.norm(b); });
    stage('<div class="learn-card">' + kind(it, ic('check') + ' 哪一個是過去式？') + baseHtml(v) +
      '<div class="vb-opts" id="opts">' + opts.map(function (o) { return '<button type="button" class="opt" lang="en" data-o="' + esc(o) + '">' + esc(o) + '</button>'; }).join('') + '</div>' +
      '<div id="after"></div></div><div class="stage-actions" id="acts"></div>');
    $all('#opts .opt').forEach(function (b) {
      b.addEventListener('click', function () {
        if (run.locked) return;
        var ok = V.isRight(v, b.getAttribute('data-o'));
        $all('#opts .opt').forEach(function (x) {
          x.disabled = true;
          if (V.isRight(v, x.getAttribute('data-o'))) x.classList.add('right'); else if (x === b) x.classList.add('miss');
        });
        finish(ok, '');
      });
    });
    say(V.sayBase(v));
  }

  function renderFill(it) {
    var v = it.v, pos = V.blanks(v), bank = V.bank(v, pos);
    run.sp = { pos: pos, bank: bank, fill: pos.map(function () { return -1; }) };
    stage('<div class="learn-card spell">' + kind(it, ic('letters') + ' 補上缺少的字母') + baseHtml(v) +
      '<p class="vb-lab vb-mid">過去式</p><div class="slots" id="slots" lang="en"></div><div class="bank" id="bank" lang="en"></div>' +
      '<div id="after"></div></div><div class="stage-actions" id="acts"></div>');
    drawFill();
    $('#slots').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.slot') : null;
      if (!b || run.locked) return;
      var k = +b.getAttribute('data-k');
      if (run.sp.fill[k] >= 0) { run.sp.fill[k] = -1; Snd.play('pick'); drawFill(); }
    });
    $('#bank').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.tile') : null;
      if (!b || b.disabled || run.locked) return;
      putLetter(+b.getAttribute('data-t'));
    });
    say(V.sayBase(v));
  }
  function putLetter(t) {
    var sp = run.sp, k = sp.fill.indexOf(-1);
    if (k < 0 || sp.fill.indexOf(t) >= 0) return;
    sp.fill[k] = t;
    Snd.play('pick');
    drawFill();
    if (sp.fill.indexOf(-1) < 0) {
      var v = cur().v, ok = sp.pos.every(function (p, i) { return sp.bank[sp.fill[i]] === v.p[p].toLowerCase(); });
      $('#slots').classList.add(ok ? 'right' : 'miss');
      finish(ok, '');
    }
  }
  function drawFill() {
    var sp = run.sp, p = cur().v.p, html = '';
    for (var i = 0; i < p.length; i++) {
      var k = sp.pos.indexOf(i);
      if (k < 0) html += p[i] === ' ' ? '<span class="gap"></span>' : '<span class="fixed">' + esc(p[i]) + '</span>';
      else {
        var t = sp.fill[k];
        html += '<button type="button" class="slot' + (t >= 0 ? ' filled' : '') + (k === sp.fill.indexOf(-1) ? ' next' : '') + '" data-k="' + k + '" aria-label="' + (t >= 0 ? '拿掉 ' + esc(sp.bank[t]) : '空格') + '">' + (t >= 0 ? esc(sp.bank[t]) : '') + '</button>';
      }
    }
    $('#slots').innerHTML = html;
    $('#bank').innerHTML = sp.bank.map(function (c, t) {
      return '<button type="button" class="tile" data-t="' + t + '"' + (sp.fill.indexOf(t) >= 0 || run.locked ? ' disabled' : '') + '>' + esc(c) + '</button>';
    }).join('');
  }

  // 第 4 關整個拼、第 5 關聽寫、第 6 關句子：自己打字
  function inputHtml(label) {
    return '<form class="vb-type" id="typeForm" autocomplete="off"><label class="vb-lab" for="typed">' + label + '</label>' +
      '<input id="typed" class="vb-input" type="text" lang="en" inputmode="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="done">' +
      '<button type="submit" class="big-btn vb-check" id="checkBtn">' + ic('check') + ' 對答案</button></form>';
  }
  function renderType(it) {
    var v = it.v, html;
    if (it.lv === 4) html = kind(it, ic('pencil') + ' 拼出過去式') + baseHtml(v) + inputHtml('過去式');
    else if (it.lv === 5) {
      html = kind(it, ic('ear') + ' 聽寫：聽過去式，拼出來') +
        '<div class="vb-listen"><button type="button" class="say-btn big" id="hear" aria-label="再聽一次">' + ic('sound') + '</button>' +
        '<button type="button" class="vb-slow" id="slow">' + ic('turtle') + ' 慢一點</button></div>' +
        '<p class="vb-hint">意思：<b>' + esc(v.zh) + '</b>（的過去式）</p>' + inputHtml('聽到的字');
    } else {
      var s = V.sentence(v);
      html = kind(it, ic('book') + ' 填上過去式') +
        '<p class="vb-sent" lang="en">' + esc(s.before) + '<span class="g-blank" id="blank">&nbsp;</span><span class="vb-paren">(' + esc(s.base) + ')</span>' + esc(s.after) + '</p>' +
        '<p class="vb-sz">' + esc(v.sz) + '</p>' + inputHtml('空格填');
    }
    stage('<div class="learn-card">' + html + '<div id="after"></div></div><div class="stage-actions" id="acts"></div>');
    var inp = $('#typed');
    $('#typeForm').addEventListener('submit', function (e) {
      e.preventDefault();
      if (run.locked) return;
      var t = inp.value;
      if (!V.norm(t)) { inp.focus(); return; }
      checkTyped(it, t);
    });
    inp.addEventListener('focus', function () {
      setTimeout(function () { try { $('#checkBtn').scrollIntoView({ block: 'nearest' }); } catch (e) { /* 忽略 */ } }, 300);
    });
    if (it.lv === 5) {
      $('#hear').addEventListener('click', function () { say(V.sayPast(v)); });
      $('#slow').addEventListener('click', function () { say(V.sayPast(v), 0.55); });
      say(V.sayPast(v));
    } else if (it.lv === 4) say(V.sayBase(v));
    try { inp.focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
  }
  function checkTyped(it, text) {
    var v = it.v, ok = V.isRight(v, text), inp = $('#typed');
    inp.disabled = true; $('#checkBtn').disabled = true;
    inp.classList.add(ok ? 'right' : 'miss');
    if (it.lv === 6) { var b = $('#blank'); b.textContent = ok ? V.norm(text) : v.p; b.className = 'g-blank ok'; }
    var msg = ok ? '' : '你寫的是 <b lang="en">' + esc(V.norm(text)) + '</b>';
    if (!ok && it.lv === 5 && v.sp) msg += '<br><small>念起來像 ' + esc(v.sp) + '，寫法和原形一樣。</small>';
    finish(ok, msg);
  }

  // 一題結束：說明、念、下一題。第一次作答才算紀錄；答錯的字放到後面再考一次
  function finish(ok, extra) {
    var it = cur(), v = it.v, key = v.key;
    run.locked = true;
    var first = !(key in run.first);
    if (first) {
      run.first[key] = ok;
      save(function (s) { V.mark(s, key, ok, today()); });
    }
    if (!ok) { run.again[key] = 1; run.list.push({ v: v, lv: it.lv }); }
    if (ok) { Snd.play('ok'); PracticeFX.yay($('#stage .learn-card'), false); } else Snd.play('soft');
    var s = it.lv === 6 ? V.sentence(v) : null;
    $('#after').innerHTML = '<div class="g-result' + (ok ? ' good' : '') + '"><b class="t">' + (ok ? ic('check') + ' 答對了！' : '正確答案是 <span lang="en">' + esc(v.p) + '</span>') + '</b>' +
      (extra ? '<span class="vb-extra">' + extra + '</span>' : '') +
      '<span class="full" lang="en">' + (s ? esc(s.full) : esc(v.b) + ' → ' + chg(v)) + '</span>' + (s ? '<span class="vb-sz">' + esc(v.sz) + '</span>' : '') + '</div>';
    var last = run.i + 1 >= run.list.length;
    $('#acts').innerHTML = '<button type="button" class="big-btn" id="nextQ">' + ic('next') + ' ' + (last ? '看結果' : '下一題') + '</button>';
    $('#nextQ').addEventListener('click', next);
    try { $('#nextQ').focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
    var st = $('#stage'), a = $('#acts');
    if (a.getBoundingClientRect().bottom > st.getBoundingClientRect().bottom) st.scrollTop = st.scrollHeight;
    top(it);
    if (s) say(s.full, 0.85); else sayPair(v);
  }
  function next() {
    if (!run) return;
    if (run.lv !== 1 && !run.locked) return;
    hush();
    run.i++;
    if (run.i < run.list.length) return renderItem();
    result();
  }

  /* ================= 一關完成 ================= */
  function result() {
    var r = run, right = 0, miss = [];
    Object.keys(r.first).forEach(function (k) { if (r.first[k]) right++; else miss.push(V.byKey(k)); });
    var total = Object.keys(r.first).length, lv = r.lv;
    if (r.kind === 'level') save(function (s) { V.passLevel(s, r.gid, lv, today()); });
    run = { kind: 'end', gid: r.gid, lv: lv };
    var g = r.gid ? V.groupOf(r.gid) : null, more = r.kind === 'level' && lv < V.MAX_LV;
    var leftWrong = CLASS_MODE ? 0 : V.wrongWords(store(), range()).length;
    setTop(r.kind === 'review' ? '練錯過的字' : g.name, r.kind === 'review' ? '練完了' : '第 ' + lv + ' 關完成', 1);
    var all = lv === 1 || !miss.length;
    stage('<div class="result-card vb-end"><h2 class="win">' + (all ? ic('trophy') : ic('party')) + ' ' +
      (r.kind === 'review' ? '練完了！' : lv === V.MAX_LV ? '這一組 6 關都過了！' : '第 ' + lv + ' 關過關！') + '</h2>' +
      (lv === 1 ? '<p class="vb-note">' + r.total + ' 張都看過了。下一關開始作答。</p>' :
        '<div class="stats one"><div><span>第一次就答對</span><b>' + right + ' / ' + total + '</b></div></div>') +
      (miss.length ? '<h3>再看一眼</h3><ul class="g-miss">' + miss.map(function (v) {
        return '<li><b lang="en">' + esc(v.b) + ' → ' + chg(v) + '</b><small>' + esc(v.zh) + '</small></li>';
      }).join('') + '</ul>' : '') +
      (r.kind === 'review' && leftWrong ? '<p class="vb-note">還有 ' + leftWrong + ' 個字等著再練。</p>' : '') +
      '<div class="result-actions">' +
      (more ? '<button type="button" class="big-btn" id="nextLv">' + ic('next') + ' 下一關：' + V.LEVELS[lv].name + '</button>' : '') +
      (r.kind === 'review' && leftWrong ? '<button type="button" class="big-btn" id="moreReview">' + ic('repeat') + ' 再練錯過的字</button>' : '') +
      '<button type="button" class="big-btn ghost" id="again">' + ic('repeat') + ' ' + (r.kind === 'review' ? '回到組別' : '這一關再練一次') + '</button>' +
      (r.kind === 'level' ? '<button type="button" class="big-btn ghost" id="toList">' + ic('list') + ' 選別組</button>' : '') + '</div></div>');
    Snd.play('done');
    if (all && lv > 1) PracticeFX.celebrate($('#practice'));
    if ($('#nextLv')) $('#nextLv').addEventListener('click', function () { startLevel(r.gid, lv + 1); });
    if ($('#moreReview')) $('#moreReview').addEventListener('click', startReview);
    $('#again').addEventListener('click', function () { if (r.kind === 'review') quit(); else startLevel(r.gid, lv); });
    if ($('#toList')) $('#toList').addEventListener('click', quit);
    try { $('.result-actions .big-btn').focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
  }

  /* ================= 啟動 ================= */
  function applySound() {
    var b = $('#soundBtn');
    b.innerHTML = ic(set.sound ? 'sound' : 'mute') + '<span class="lbl">&nbsp;' + (set.sound ? '音效開' : '音效關') + '</span>';
    b.title = set.sound ? '音效開' : '音效關';
    b.setAttribute('aria-pressed', String(!!set.sound));
  }
  function bindPage() {
    $('#quitBtn').addEventListener('click', quit);
    $('#soundBtn').addEventListener('click', function () { set.sound = !set.sound; saveJSON(SET_KEY, set); applySound(); if (set.sound) Snd.play('ok'); });
    $('#rangeSel').addEventListener('change', function () {
      var v = +$('#rangeSel').value;
      save(function (s) { s.range = v; });
      renderSetup();
    });
    $('#reviewBtn').addEventListener('click', function () { wakeTTS(); startReview(); });
    $('#groupList').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-lv]') : null;
      if (!b || b.disabled) return;
      wakeTTS();
      startLevel(b.getAttribute('data-g'), +b.getAttribute('data-lv'));
    });
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });   // iPhone Safari 兩指縮放
    document.addEventListener('touchmove', function (e) {
      if (!inPractice()) return;
      if (e.target && e.target.closest && e.target.closest('.scrollable')) return;
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    window.addEventListener('resize', fitHeight);
    if (window.visualViewport) visualViewport.addEventListener('resize', fitHeight);
    // 電腦（教室大螢幕）：數字鍵選答案、字母鍵補字母、空白鍵翻卡、右鍵下一題
    document.addEventListener('keydown', function (e) {
      if (!run || !inPractice() || e.ctrlKey || e.metaKey || e.altKey || $('#cmDialog')) return;
      if (e.target && e.target.id === 'typed') return;
      var it = run.list && run.list[run.i];
      if (run.kind === 'end') return;
      if (run.locked || (it && it.lv === 1 && run.flipped)) { if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); next(); } return; }
      if (!it) return;
      if (it.lv === 1 && (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowRight')) { e.preventDefault(); $('#flip').click(); return; }
      if (it.lv === 2 && /^[1-3]$/.test(e.key)) { var o = $all('#opts .opt')[+e.key - 1]; if (o) o.click(); return; }
      if (it.lv === 3 && /^[a-z]$/i.test(e.key)) {
        var sp = run.sp, l = e.key.toLowerCase();
        for (var t = 0; t < sp.bank.length; t++) if (sp.bank[t] === l && sp.fill.indexOf(t) < 0) { putLetter(t); return; }
      }
      if (it.lv === 3 && e.key === 'Backspace') {
        var k = -1; run.sp.fill.forEach(function (x, i) { if (x >= 0) k = i; });
        if (k >= 0) { run.sp.fill[k] = -1; drawFill(); }
      }
    });
  }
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
    if (LR && LR.ui) { LR.ui.mountTag(document.getElementById('learnerTag')); LR.ui.boot(); }
    applySound();
    bindPage();
    fitHeight();
    $('#backLink').href = backUrl();
    if (fromHome) { $('#backLink .lbl').innerHTML = '&nbsp;首頁'; $('#backLink').setAttribute('aria-label', '回首頁'); }
    renderSetup();
    show('setup');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  // 給自動測試用
  window.VerbsPractice = { _run: function () { return run; }, _store: store, core: V };
})();
