/* ============================================================
 *  文法練習（grammar.html）主程式（一般不需要修改）
 *  題目和教學卡在試算表的「文法題庫」「文法教學」分頁；設定在 config.js 的「文法練習」區塊。
 *  出題、對答案、進度的規則在 grammar-core.js。
 * ============================================================ */
(function () {
  'use strict';

  var REC_KEY = 'enReadingPractice.grammar.v1';            // 個人紀錄（依學習者分開）
  var SET_KEY = 'enReadingPractice.grammar.settings.v1';   // 音效
  var READ_SET_KEY = 'enReadingPractice.settings.v1';      // 朗讀頁面的設定（借用學生選的聲音）
  var MAP = '__map__';
  var G = GrammarCore, K = WordKit, CLASS_MODE = K.CLASS_MODE;
  var HAS_TTS = !!window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined';
  var loadJSON = K.loadJSON, saveJSON = K.saveJSON;
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $all(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function ic(name) { return Icons.svg(name); }

  var params = new URLSearchParams(location.search);
  var fromHome = params.get('from') === 'home';
  var rawSheet = params.get('sheet');
  var sheetId = rawSheet ? SheetLoader.extractSheetId(rawSheet) : CONFIG.SHEET_ID;
  var set = Object.assign({ sound: true }, loadJSON(SET_KEY, {}));
  var LR = window.Learner || null;
  function pk(k) { return LR ? LR.key(k) : k; }

  var state = { points: [], bad: [], book: MAP, versions: {}, books: [] };
  var run = null;      // 目前的畫面 { mode: 'card' | 'quiz' | 'end', point, ... }

  /* ================= 紀錄（課堂模式不讀也不寫） ================= */
  function store() { return CLASS_MODE ? G.clean({}) : G.clean(loadJSON(pk(REC_KEY), {})); }
  function rec(p) { return G.recOf(store(), sheetId, p.key); }
  // 每次存檔前先重新讀，才不會蓋掉另一個分頁寫的
  function save(fn) { if (CLASS_MODE) return; var s = store(); fn(s); saveJSON(pk(REC_KEY), s); }

  /* ================= 音效、念句子 ================= */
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
        done: function () { [523, 659, 784, 1047].forEach(function (f, i) { s.tone(f, 0.22, 'triangle', 0.14, i * 0.12); }); }
      })[name]();
    }
  };
  function pickVoice() { return HAS_TTS ? EnVoices.pick((loadJSON(READ_SET_KEY, {}) || {}).voiceURI || '') : null; }
  var speaker = K.makeSpeaker(Snd, pickVoice);
  function say(t) { return speaker.say(t, CONFIG.NORMAL_RATE ? Math.min(0.9, CONFIG.NORMAL_RATE) : 0.85); }
  function hush() { speaker.stop(); }
  function wakeTTS() {
    if (HAS_TTS) { try { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* iPhone 要先喚醒語音 */ } }
  }

  /* ================= 畫面切換 ================= */
  function inPractice() { return document.body.classList.contains('in-practice'); }
  function fitHeight() {
    var vv = window.visualViewport, h = vv ? Math.round(vv.height * vv.scale) : window.innerHeight;
    document.documentElement.style.setProperty('--app-h', h + 'px');
  }
  function show(id) {
    ['setup', 'practice', 'loading'].forEach(function (s) { $('#' + s).hidden = s !== id; });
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
  function showNotice(html) { var n = $('#grammarNotice'); n.innerHTML = html; n.hidden = !html; }
  function quit() {
    hush();
    var p = run && run.point;
    run = null;
    renderSetup();
    show('setup');
    if (p) focusPoint(p.key);
  }

  /* ================= 選文法點 ================= */
  function bookLabel(b) { return SheetLoader.bookLabel(b, state.versions); }
  function lessonLabel(l) { return K.lessonLabel(l); }
  function pointsOf(b) { return state.points.filter(function (p) { return b === MAP || p.book === b; }); }
  // 回朗讀頁（或首頁）：帶回原本的冊別和課次
  function backUrl() {
    var u = new URL('index.html', location.href), tab = params.get('tab') || '', lesson = params.get('lesson') || '';
    if (rawSheet) u.searchParams.set('sheet', sheetId || rawSheet);
    if (tab) u.searchParams.set('tab', tab);
    if (tab && lesson) u.searchParams.set('lesson', lesson.split(',')[0]);
    if (fromHome) u.searchParams.set('home', '1');
    return K.link(u.pathname.split('/').pop() + u.search);
  }
  function pointHtml(p, i, now) {
    var g = G.progress(p, rec(p)), pct = Math.round(g.got / g.total * 100);
    return '<section class="g-point' + (now ? ' now' : '') + (!CLASS_MODE && g.done ? ' done' : '') + '" data-key="' + esc(p.key) + '" aria-label="' + esc(p.name) + '">' +
      '<div class="g-head"><span class="g-lesson">' + esc(lessonLabel(p.lesson)) + '</span><h3 class="g-name">' + esc(p.name) + '</h3>' +
      (!CLASS_MODE && g.done ? '<span class="g-badge">' + ic('badge') + ' 學會了</span>' : '') + '</div>' +
      (CLASS_MODE ? '' : '<div class="g-prog"><span class="g-bar"><i style="width:' + pct + '%"></i></span><span>學會 ' + g.got + ' / ' + g.total + ' 題</span></div>') +
      '<div class="g-btns">' +
      (p.cards.length ? '<button type="button" class="g-btn" data-act="card" data-i="' + i + '">' + ic('bulb') + ' 看重點</button>' : '') +
      '<button type="button" class="g-btn main" data-act="quiz" data-i="' + i + '">' + ic('pencil') + ' 練 ' + Math.min(roundSize(), p.qs.length) + ' 題</button></div></section>';
  }
  function roundCfg() { return CONFIG.GRAMMAR_ROUND || G.DEF_ROUND; }
  function roundSize() { var r = roundCfg(); return G.TYPE_ORDER.reduce(function (n, t) { return n + (+r[t] || 0); }, 0) || 8; }
  function renderSetup() {
    var tab = params.get('tab') || '', lesson = (params.get('lesson') || '').split(',')[0];
    $('#bookPick').innerHTML = state.books.map(function (b) {
      return '<button type="button" class="book" data-book="' + esc(b) + '" aria-pressed="' + (b === state.book) + '">' + esc(bookLabel(b)) + '</button>';
    }).join('') + (state.books.length > 1 ? '<button type="button" class="book" data-book="' + MAP + '" aria-pressed="' + (state.book === MAP) + '">文法地圖（全部）</button>' : '');
    var last = '';
    $('#pointList').innerHTML = state.points.map(function (p, i) {
      if (state.book !== MAP && p.book !== state.book) return '';
      var head = state.book === MAP && p.book !== last ? '<h2 class="g-book">' + esc(bookLabel(p.book)) + '</h2>' : '';
      last = p.book;
      return head + pointHtml(p, i, p.book === tab && p.lesson === lesson);
    }).join('');
    $('#pickTitle').textContent = state.book === MAP ? '文法地圖：挑不熟的來練' : '選一個文法點';
    $('#classNote').hidden = !CLASS_MODE;
    var where = state.book === MAP ? '文法地圖' : bookLabel(state.book);
    $('#where').textContent = where;
    document.title = '文法練習｜' + where;
  }
  function focusPoint(key) {
    var el = $all('.g-point').filter(function (x) { return x.getAttribute('data-key') === key; })[0];
    if (el && el.scrollIntoView) { try { el.scrollIntoView({ block: 'center' }); } catch (e) { /* 忽略 */ } }
  }
  function title(p) { return p.name; }
  function sub(p) { return bookLabel(p.book) + ' ' + lessonLabel(p.lesson); }

  /* ================= 看重點（積木卡） ================= */
  function startCards(p) {
    run = { mode: 'card', point: p, i: 0, v: 0, prev: null };
    show('practice');
    renderCard();
  }
  function kw(t) { return esc(t).replace(/【(.+?)】/g, '<u>$1</u>'); }
  function blocksHtml(v, prev) {
    var old = {};
    if (prev) prev.blocks.forEach(function (b) { var k = b.t.toLowerCase() + b.role; old[k] = (old[k] || 0) + 1; });
    return '<div class="g-blocks" lang="en">' + v.blocks.map(function (b, i) {
      var k = b.t.toLowerCase() + b.role, isNew = !!prev && !old[k];
      if (prev && old[k]) old[k]--;
      return (b.br ? '<span class="g-br"></span>' : '') + '<span class="g-cell' + (isNew ? ' new' : '') + '"><span class="g-blk g-' + b.role + '">' + kw(b.t) + '</span>' +
        (i === v.blocks.length - 1 ? '<span class="g-end">' + esc(v.end) + '</span>' : '') +
        '<span class="g-lab" lang="zh-Hant">' + (esc(b.zh) || '&nbsp;') + '</span></span>';
    }).join('') + '</div>';
  }
  function renderCard() {
    var p = run.point, c = p.cards[run.i], v = c.vars[run.v], n = p.cards.length, roles = {};
    v.blocks.forEach(function (b) { roles[b.role] = 1; });
    setTop(title(p), sub(p) + '・重點 ' + (run.i + 1) + ' / ' + n, (run.i + 1) / n);
    stage('<div class="learn-card g-card"><h3>' + esc(c.title) + '</h3>' +
      (c.vars.length > 1 ? '<div class="g-vars" role="group" aria-label="換一種說法">' + c.vars.map(function (x, i) {
        return '<button type="button" class="g-var" data-v="' + i + '" aria-pressed="' + (i === run.v) + '">' + esc(x.label) + '</button>';
      }).join('') + '</div>' : '') +
      blocksHtml(v, run.prev) +
      (v.zh ? '<p class="g-zh">' + esc(v.zh) + '</p>' : '') +
      (v.tip ? '<p class="g-tip">' + ic('bulb') + ' ' + esc(v.tip) + '</p>' : '') +
      '<div class="g-foot"><p class="g-legend" aria-label="顏色">' + Object.keys(G.ROLE_NAMES).filter(function (r) { return roles[r]; }).map(function (r) {
        return '<span class="g-' + r + '">' + G.ROLE_NAMES[r] + '</span>';
      }).join('') + '</p>' +
      (HAS_TTS ? '<button type="button" class="round-btn" id="hear">' + ic('sound') + '<span>聽一次</span></button>' : '') +
      '</div></div><div class="stage-actions' + (run.i ? ' two' : '') + '">' +
      (run.i ? '<button type="button" class="big-btn ghost" id="cardBack">' + ic('back') + ' 上一張</button>' : '') +
      '<button type="button" class="big-btn" id="cardNext">' + (run.i + 1 < n ? ic('next') + ' 下一張' : ic('pencil') + ' 開始練習') + '</button></div>');
    run.prev = null;
    $all('.g-var').forEach(function (b) {
      b.addEventListener('click', function () {
        var i = +b.getAttribute('data-v');
        if (i === run.v) return;
        var top = $('#stage').scrollTop;
        run.prev = c.vars[run.v]; run.v = i;
        Snd.play('pick');
        renderCard();
        $('#stage').scrollTop = top;
        var nb = $('.g-var[data-v="' + i + '"]'); if (nb) nb.focus({ preventScroll: true });
        say(G.blockText(c.vars[i]));
      });
    });
    if ($('#hear')) $('#hear').addEventListener('click', function () { say(G.blockText(v)); });
    if ($('#cardBack')) $('#cardBack').addEventListener('click', function () { hush(); run.i--; run.v = 0; renderCard(); });
    $('#cardNext').addEventListener('click', function () {
      hush();
      if (run.i + 1 < n) { run.i++; run.v = 0; renderCard(); } else startQuiz(p);
    });
  }

  /* ================= 練習 ================= */
  var KIND = { two: '選出對的', four: '挑戰題', order: '把句子排好', culprit: '抓兇手：有一塊寫錯了' };
  function startQuiz(p) {
    var list = G.pick(p, rec(p), roundCfg());
    run = { mode: 'quiz', point: p, list: list, i: 0, total: list.length, first: {}, again: [], redo: false, place: G.placer() };
    show('practice');
    renderQ();
  }
  function cur() { return run.list[run.i]; }
  function qTop() {
    var done = Object.keys(run.first).length;
    setTop(title(run.point), run.redo ? '再練一次剛剛沒對的：' + (run.i + 1) + ' / ' + run.list.length : sub(run.point) + '・第 ' + (run.i + 1) + ' / ' + run.total + ' 題',
      run.redo ? 1 : done / run.total);
  }
  function kindHtml(q) { return '<p class="g-kind">' + KIND[q.type] + (run.redo ? '<span class="g-again">再試一次</span>' : '') + '</p>'; }
  function textHtml(q, ans) {
    var L = G.lines(q.text), a = ans == null ? null : String(ans).split(/\s*;\s*/), i = 0;
    var talk = L.list.length > 1;
    return '<p class="g-q' + (talk ? ' talk' : '') + '" lang="en">' + L.list.map(function (l) {
      var h = esc(l).replace(/_{3,}/g, function () {
        if (a == null) return '<span class="g-blank">&nbsp;</span>';
        return '<span class="g-blank ok">' + esc(a.length > 1 ? a[i++] : ans) + '</span>';
      });
      return talk ? '<span class="l">' + h + '</span>' : h;
    }).join('') + (L.hint ? '<span class="hint" lang="zh-Hant">' + esc(L.hint) + '</span>' : '') + '</p>';
  }
  function renderQ() {
    hush();
    var q = cur();
    run.miss = 0; run.locked = false;
    qTop();
    if (q.type === 'order') return renderOrder(q);
    if (q.type === 'culprit') return renderCulprit(q);
    var opts = run.place(q.options, q.answer, q.id, G.same), long = opts.some(function (o) { return o.length > 15; });
    stage('<div class="learn-card">' + kindHtml(q) + '<div id="qText">' + textHtml(q) + '</div>' +
      '<div class="g-opts' + (long ? ' one' : '') + '" id="qOpts">' + opts.map(function (o) {
        return '<button type="button" class="opt" lang="en" data-o="' + esc(o) + '">' + esc(o.replace(/\s*;\s*/g, ' … ')) + '</button>';
      }).join('') + '</div><div id="after"></div></div><div class="stage-actions" id="acts"></div>');
    $all('#qOpts .opt').forEach(function (b) { b.addEventListener('click', function () { answer(b); }); });
  }
  function answer(b) {
    if (run.locked) return;
    var q = cur(), ok = G.same(b.getAttribute('data-o'), q.answer);
    $all('#qOpts .opt').forEach(function (x) {
      x.disabled = true;
      if (G.same(x.getAttribute('data-o'), q.answer)) x.classList.add('right');
      else if (x === b) x.classList.add('miss');
    });
    $('#qText').innerHTML = textHtml(q, q.answer);
    finish(ok, ok ? '' : '這格放 ' + q.answer.replace(/\s*;\s*/g, ' … '));
  }
  // 一題結束：說明、念整句、下一題
  function finish(ok, msg, full) {
    var q = cur();
    run.locked = true;
    if (!run.redo) {
      run.first[q.id] = ok;
      save(function (s) { G.mark(s, sheetId, run.point.key, q.id, ok); });
    }
    if (!ok) run.again.push(q);
    if (ok) { Snd.play('ok'); PracticeFX.yay($('#stage .learn-card'), false); } else Snd.play('soft');
    $('#after').innerHTML = '<div class="g-result' + (ok ? ' good' : '') + '"><b class="t">' + (ok ? ic('check') + ' 答對了！' : esc(msg)) + '</b>' +
      (full ? '<span class="full" lang="en">' + esc(full) + '</span>' : '') + (q.why ? esc(q.why) : '') + '</div>';
    var last = run.i + 1 >= run.list.length;
    $('#acts').innerHTML = '<button type="button" class="big-btn" id="nextQ">' + ic('next') + ' ' + (!last ? '下一題' : run.again.length ? '再練沒對的' : '看結果') + '</button>';
    $('#nextQ').addEventListener('click', next);
    try { $('#nextQ').focus({ preventScroll: true }); } catch (e) { /* 忽略 */ }
    var st = $('#stage'), a = $('#acts');
    if (a.getBoundingClientRect().bottom > st.getBoundingClientRect().bottom) st.scrollTop = st.scrollHeight;
    if (run.redo) qTop(); else setTop($('#pTitle').textContent, $('#pSub').textContent, Object.keys(run.first).length / run.total);
    say(G.speech(q));
  }
  function next() {
    if (!run || !run.locked) return;
    run.i++;
    if (run.i < run.list.length) return renderQ();
    if (run.again.length) { run.list = G.shuffle(run.again); run.again = []; run.i = 0; run.redo = true; return renderQ(); }
    result();
  }

  // 句尾標點跟著最後一塊，不要自己掉到下一行
  function withDot(list, end) {
    var a = list.slice(), last = a.pop();
    return a.join('') + '<span class="g-lastcell">' + last + '<span class="g-dot">' + esc(end) + '</span></span>';
  }

  /* ---------- 重組 ---------- */
  function renderOrder(q) {
    run.slots = q.parts.map(function () { return null; });
    run.fixed = q.parts.map(function () { return false; });
    run.tray = G.mix(q.parts);
    stage('<div class="learn-card">' + kindHtml(q) + '<p class="g-ask">' + esc(q.text) + '</p>' +
      '<div class="g-line" id="line" lang="en"></div><p class="g-say" id="msg" aria-live="polite">照順序點下面的字卡。</p><div class="g-tray" id="tray" lang="en"></div>' +
      '<div id="after"></div></div><div class="stage-actions" id="acts"></div>');
    drawOrder();
  }
  function drawOrder() {
    var q = cur(), nx = run.slots.indexOf(null);
    $('#line').innerHTML = withDot(run.slots.map(function (v, i) {
      return '<button type="button" class="g-slot' + (v != null ? ' full' : '') + (run.fixed[i] ? ' right' : '') + (i === nx ? ' next' : '') + '" data-s="' + i + '"' +
        (v == null || run.fixed[i] || run.locked ? ' disabled' : '') + ' aria-label="' + (v == null ? '第 ' + (i + 1) + ' 格' : esc(q.parts[v])) + '">' + (v == null ? '&nbsp;' : esc(q.parts[v])) + '</button>';
    }), q.end);
    $('#tray').innerHTML = run.tray.map(function (v) { return '<button type="button" class="g-tile" data-t="' + v + '">' + esc(q.parts[v]) + '</button>'; }).join('');
    $('#tray').hidden = !run.tray.length;
    $all('#tray .g-tile').forEach(function (b) { b.addEventListener('click', function () { place(+b.getAttribute('data-t')); }); });
    $all('#line .g-slot').forEach(function (b) { b.addEventListener('click', function () { takeBack(+b.getAttribute('data-s')); }); });
  }
  function place(v) {
    if (run.locked) return;
    var at = run.slots.indexOf(null);
    if (at < 0) return;
    run.slots[at] = v;
    run.tray = run.tray.filter(function (x) { return x !== v; });
    Snd.play('pick');
    if (run.slots.indexOf(null) < 0) checkOrder(); else drawOrder();
  }
  function takeBack(i) {
    if (run.locked || run.fixed[i] || run.slots[i] == null) return;
    run.tray.push(run.slots[i]); run.slots[i] = null;
    drawOrder();
  }
  function checkOrder() {
    var q = cur(), ok = G.checkOrder(q, run.slots), all = ok.every(Boolean);
    if (all) {
      run.locked = true;
      run.fixed = ok; drawOrder(); $('#msg').textContent = '';
      return finish(run.miss === 0, '排好了！', run.miss ? G.solved(q) : '');
    }
    run.miss++;
    if (run.miss >= 3) {      // 試了三次還是不對：直接給看
      run.locked = true;
      run.slots = q.parts.map(function (_, i) { return i; }); run.tray = []; run.fixed = q.parts.map(function () { return true; });
      drawOrder(); $('#msg').textContent = '';
      return finish(false, '看一下正確的順序');
    }
    // 放對的留著，其他的退回去
    run.slots.forEach(function (v, i) { if (!ok[i]) { run.tray.push(v); run.slots[i] = null; } });
    run.fixed = ok;
    Snd.play('soft');
    drawOrder();
    $('#msg').textContent = ok.some(Boolean) ? '綠色的放對了，其他的再試一次。' : q.end === '?' ? '再試一次。這是問句，想想誰要搬到最前面。' : '再試一次，先想好第一塊放誰。';
    $('#line').classList.add('shake');
    setTimeout(function () { var l = $('#line'); if (l) l.classList.remove('shake'); }, 400);
  }

  /* ---------- 抓兇手 ---------- */
  function renderCulprit(q) {
    stage('<div class="learn-card">' + kindHtml(q) + (q.hint ? '<p class="g-ask">' + esc(q.hint) + '</p>' : '') + '<p class="g-say" id="msg" aria-live="polite">點出寫錯的那一塊。</p>' +
      '<div class="g-line" id="line" lang="en">' + withDot(q.parts.map(function (t, i) {
        return '<button type="button" class="g-tile" data-c="' + i + '">' + esc(t) + '</button>';
      }), q.end) + '</div><div id="after"></div></div><div class="stage-actions" id="acts"></div>');
    $all('#line .g-tile').forEach(function (b) { b.addEventListener('click', function () { accuse(b); }); });
  }
  function accuse(b) {
    if (run.locked) return;
    var q = cur(), i = +b.getAttribute('data-c');
    if (i !== q.wrong) {
      run.miss++;
      b.classList.add('clear'); b.disabled = true;
      Snd.play('soft');
      if (run.miss < 2) { $('#msg').textContent = i === 0 ? '主角沒問題，看看後面有沒有跟對，再找找看。' : '這塊沒問題，再找找看。'; return; }
    }
    run.locked = true;
    var w = $('#line .g-tile[data-c="' + q.wrong + '"]');
    w.classList.add('found');
    w.innerHTML = '<s>' + esc(q.parts[q.wrong]) + '</s>' + esc(q.fix);
    $all('#line .g-tile').forEach(function (x) { x.disabled = true; });
    $('#msg').textContent = '';
    finish(run.miss === 0, i === q.wrong ? '找到了！' : '兇手是這塊', G.solved(q));
  }

  /* ================= 一局完成 ================= */
  function today() { var d = new Date(); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); }
  function result() {
    var p = run.point, right = 0, miss = [];
    Object.keys(run.first).forEach(function (id) {
      if (run.first[id]) right++; else miss.push(p.qs.filter(function (q) { return q.id === id; })[0]);
    });
    save(function (s) { G.endRound(s, sheetId, p.key, today()); });
    var g = G.progress(p, rec(p)), all = !miss.length, name = LR && !LR.isDefault() ? LR.name() : '';
    run = { mode: 'end', point: p };
    setTop(title(p), sub(p) + '・練完了', 1);
    var total = right + miss.length;
    stage('<div class="result-card g-end-card"><h2 class="win">' + (all ? ic('trophy') + ' 全部答對！' : ic('party') + ' 練完了！') + '</h2>' +
      '<p class="g-shot"><b>' + esc(p.name) + '</b>' + esc((name ? name + '・' : '') + sub(p) + '・' + today()) + '</p>' +
      (!CLASS_MODE && g.done ? '<p class="g-learned">' + ic('badge') + ' 這個文法點學會了！</p>' : '') +
      '<div class="stats' + (CLASS_MODE ? ' one' : '') + '"><div><span>第一次就答對</span><b>' + right + ' / ' + total + '</b></div>' +
      (CLASS_MODE ? '' : '<div><span>學會的題目</span><b>' + g.got + ' / ' + g.total + '</b></div>') + '</div>' +
      (!CLASS_MODE && !g.done ? '<p class="g-left">再學會 ' + (g.need - g.got) + ' 題，這個文法點就過關。</p>' : '') +
      (miss.length ? '<h3>再看一眼</h3><ul class="g-miss">' + miss.map(function (q) {
        return '<li><b lang="en">' + esc(G.speech(q)) + '</b><small>' + esc(q.why) + '</small></li>';
      }).join('') + '</ul>' : '') +
      '<div class="result-actions"><button type="button" class="big-btn" id="again">' + ic('repeat') + ' 再練一局</button>' +
      (p.cards.length ? '<button type="button" class="big-btn ghost" id="toCard">' + ic('bulb') + ' 看重點</button>' : '') +
      '<button type="button" class="big-btn ghost" id="toList">' + ic('list') + ' 選別的</button></div></div>');
    Snd.play('done');
    if (all || g.done) PracticeFX.celebrate($('#practice'));
    $('#again').addEventListener('click', function () { startQuiz(p); });
    if ($('#toCard')) $('#toCard').addEventListener('click', function () { startCards(p); });
    $('#toList').addEventListener('click', quit);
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
    $('#bookPick').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-book]') : null;
      if (!b) return;
      state.book = b.getAttribute('data-book');
      showNotice('');
      if (LR && !CLASS_MODE) LR.setPref('grammarBook', sheetId, state.book);
      renderSetup();
    });
    $('#pointList').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!b) return;
      wakeTTS();
      var p = state.points[+b.getAttribute('data-i')];
      if (b.getAttribute('data-act') === 'card') startCards(p); else startQuiz(p);
    });
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });   // iPhone Safari 兩指縮放
    document.addEventListener('touchmove', function (e) {
      if (!inPractice()) return;
      if (e.target && e.target.closest && e.target.closest('.scrollable')) return;
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    window.addEventListener('resize', fitHeight);
    if (window.visualViewport) visualViewport.addEventListener('resize', fitHeight);
    // 電腦（教室大螢幕）：數字鍵選答案或選字卡，左右鍵換教學卡
    document.addEventListener('keydown', function (e) {
      if (!run || !inPractice() || e.ctrlKey || e.metaKey || e.altKey || $('#cmDialog')) return;
      var n = /^[1-9]$/.test(e.key) ? +e.key - 1 : -1;
      if (run.mode === 'card') {
        if (e.key === 'ArrowRight') { var v = $all('.g-var')[run.v + 1]; if (v) v.click(); else $('#cardNext').click(); }
        else if (e.key === 'ArrowLeft') { var w = $all('.g-var')[run.v - 1]; if (w) w.click(); else if ($('#cardBack')) $('#cardBack').click(); }
      } else if (run.mode === 'quiz') {
        if (run.locked) { if (e.key === 'ArrowRight') next(); return; }
        if (n < 0) return;
        var b = $all('#qOpts .opt, #tray .g-tile, #line .g-tile')[n];
        if (b && !b.disabled) b.click();
      }
    });
  }
  // 舊版 Chrome（84 以前）flex 版面不支援 gap：加上 no-flexgap，讓 CSS 改用 margin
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
  function fail(msg) {
    $('#loading').innerHTML = '<div class="result-card"><p>' + ic('warn') + ' ' + esc(msg) + '</p><div class="result-actions"><button type="button" class="big-btn" id="retry">' + ic('repeat') + ' 再試一次</button></div></div>';
    $('#retry').addEventListener('click', function () { location.reload(); });
    show('loading');
  }
  function start(res) {
    var csv = {};
    res.tabs.forEach(function (t) { if (t.csv) csv[t.name] = t.csv; });
    state.versions = SheetLoader.versions(res.tabs);
    var d = G.parse(csv[CONFIG.GRAMMAR_TAB] ? SheetLoader.parseCSV(csv[CONFIG.GRAMMAR_TAB]) : [], csv[CONFIG.GRAMMAR_CARD_TAB] ? SheetLoader.parseCSV(csv[CONFIG.GRAMMAR_CARD_TAB]) : []);
    state.bad = d.bad;
    if (d.bad.length && window.console) console.warn('文法題庫有 ' + d.bad.length + ' 列讀不懂，先跳過：', d.bad);
    if (!d.points.length) { fail('這份試算表還沒有文法題目（要有「' + CONFIG.GRAMMAR_TAB + '」分頁）。'); return; }
    // 照冊別、課次排（同一課照試算表的順序）
    var order = CONFIG.TABS;
    function bi(b) { var i = order.indexOf(b); return i < 0 ? 1000 : i; }
    state.points = d.points.map(function (p, i) { return { p: p, i: i }; }).sort(function (a, b) {
      return bi(a.p.book) - bi(b.p.book) || K.naturalSort(a.p.lesson, b.p.lesson) || a.i - b.i;
    }).map(function (x) { return x.p; });
    state.points.forEach(function (p) { if (state.books.indexOf(p.book) < 0) state.books.push(p.book); });
    var want = (params.get('tab') || '').trim(), mem = LR && !CLASS_MODE ? LR.pref('grammarBook', sheetId) : '';
    if (want && state.books.indexOf(want) >= 0) state.book = want;
    else if (want) {      // 例如九上：還沒有這一冊的題目，打開整張地圖
      state.book = MAP;
      showNotice(ic('list') + ' 「' + esc(want) + '」還沒有文法題目。先用文法地圖複習以前學過的，挑不熟的來練。');
    } else state.book = state.books.indexOf(mem) >= 0 || mem === MAP ? mem : state.books[0];
    if (state.books.length < 2 && state.book === MAP) state.book = state.books[0];
    renderSetup();
    show('setup');
    var now = $('.g-point.now');
    if (now) focusPoint(now.getAttribute('data-key'));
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
    if (rawSheet && !sheetId) { fail(SheetLoader.errorMessage('badid')); return; }
    SheetLoader.load(sheetId, {
      cache: 'fast',
      timeoutSeconds: CONFIG.FETCH_TIMEOUT_SECONDS,
      tabNames: CONFIG.TABS.concat([CONFIG.VERSION_TAB, CONFIG.GRAMMAR_TAB, CONFIG.GRAMMAR_CARD_TAB])
    }).then(start, function (err) { fail(SheetLoader.errorMessage(err && err.code)); });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  // 給自動測試用
  window.GrammarPractice = { _run: function () { return run; }, _state: state, _store: store };
})();
