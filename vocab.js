/* ============================================================
 *  單字練習（vocab.html）主程式（一般不需要修改）
 *  設定請改 config.js 的「單字練習」區塊
 *  和單字對戰用同一份單字分頁（冊別＋單字，例如「八上單字」）
 * ============================================================ */
(function () {
  'use strict';

  var VSET_KEY = 'enReadingPractice.vocab.settings.v1';   // 只練必背、單字卡先看中文、音效、上次的冊別
  var VBEST_KEY = 'enReadingPractice.vocab.v1';           // 配對遊戲最快紀錄：{ match: { best: { "試算表ID|冊別|課次…": { ms, date } } } }
  var READ_SET_KEY = 'enReadingPractice.settings.v1';     // 朗讀頁面的設定（借用學生選的聲音）
  var ALL = '__all__';
  var K = WordKit, Stars = K.Stars, CLASS_MODE = K.CLASS_MODE;
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var SR_OK = !!SR && (window.isSecureContext || location.hostname === 'localhost');
  var HAS_TTS = !!window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined';

  var loadJSON = K.loadJSON, saveJSON = K.saveJSON, shuffle = K.shuffle, rand = K.rand;
  var place = K.placer ? K.placer() : function (o) { return shuffle(o); };  // 選項位置：打亂，答案平均分到每個位置
  var naturalSort = K.naturalSort, lessonLabel = K.lessonLabel, norm = K.norm;
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $all(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function ic(name, cls) { return Icons.svg(name, cls); }
  function fmtSec(ms) { return (Math.round(ms / 100) / 10).toFixed(1) + ' 秒'; }

  var params = new URLSearchParams(location.search);
  // 從首頁進來（from=home）：返回鍵回首頁（index.html 加 home=1，不收起入口）；沒有 from 時照原本回朗讀頁
  var fromHome = params.get('from') === 'home';
  var rawSheet = params.get('sheet');
  var sheetId = rawSheet ? SheetLoader.extractSheetId(rawSheet) : CONFIG.SHEET_ID;
  var vset = Object.assign({ mustOnly: false, zhFirst: false, sound: true, lastBook: {} }, loadJSON(VSET_KEY, {}));
  if (!vset.lastBook || typeof vset.lastBook !== 'object') vset.lastBook = {};
  function saveSet() { saveJSON(VSET_KEY, vset); }
  // 全站學習者（learner.js）：個人紀錄的 key；「我的學習」用原本的 key 和 vset.lastBook，其他學習者各自一份
  var LR = window.Learner || null;
  function pk(k) { return LR ? LR.key(k) : k; }
  function lastBookGet() { return LR && !LR.isDefault() ? LR.pref('vocabBook', sheetId) : vset.lastBook[sheetId]; }
  function lastBookSet(name) {
    if (LR && !LR.isDefault()) { if (!CLASS_MODE) LR.setPref('vocabBook', sheetId, name); return; }
    vset.lastBook[sheetId] = name; saveSet();
  }

  var state = {
    sheetId: sheetId, usingSample: false,
    books: [], book: null, lessons: [], sel: [ALL], versions: {},
    daily: null   // 今日練習（?daily=1）：{ book, lesson, store, scope, rec, plan, byKey, fill, saveFail }
  };
  var DC = window.DailyCore || null;

  /* ================= 紀錄（配對遊戲） ================= */
  // 課堂模式：存成「本班紀錄」，和個人紀錄分開
  function matchStore() {
    if (CLASS_MODE) { var c = K.classStore(); return (c.match && c.match.best) ? c.match : { best: {} }; }
    var s = loadJSON(pk(VBEST_KEY), {});
    return (s.match && s.match.best) ? s.match : { best: {} };
  }
  function saveMatchStore(m) {
    if (CLASS_MODE) { var c = K.classStore(); c.match = m; K.saveClassStore(c); return; }
    var s = loadJSON(pk(VBEST_KEY), {}); if (!s || typeof s !== 'object') s = {};
    s.match = m; saveJSON(pk(VBEST_KEY), s);
  }
  var REC_NAME = CLASS_MODE ? '本班紀錄' : '你的最快紀錄';

  /* ================= 音效（Web Audio，輕柔的提示音） ================= */
  var Snd = {
    ctx: null, out: null, paused: false, busyUntil: 0,
    ensure: function () {
      if (!vset.sound) return null;
      if (!this.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { this.ctx = new AC(); this.out = this.ctx.createGain(); this.out.connect(this.ctx.destination); } catch (e) { this.ctx = null; return null; }
      }
      if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) { /* 忽略 */ } }
      return this.ctx;
    },
    busyMs: function () { return Math.max(0, this.busyUntil - Date.now()); },
    pause: function () {
      this.paused = true;
      if (this.out && this.ctx) { try { this.out.gain.cancelScheduledValues(this.ctx.currentTime); this.out.gain.setValueAtTime(0, this.ctx.currentTime); } catch (e) { /* 忽略 */ } }
    },
    resume: function () {
      this.paused = false;
      if (this.out && this.ctx) { try { this.out.gain.cancelScheduledValues(this.ctx.currentTime); this.out.gain.setValueAtTime(1, this.ctx.currentTime); } catch (e) { /* 忽略 */ } }
    },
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
    play: function (name, up) {
      if (!vset.sound || this.paused) return;
      var s = this;
      ({
        ok: function () { var k = Math.pow(1.0595, Math.min(7, Math.max(0, up || 0))); s.tone(660 * k, 0.12, 'triangle', 0.14); s.tone(990 * k, 0.16, 'triangle', 0.14, 0.09); },
        soft: function () { s.tone(330, 0.18, 'sine', 0.1); },
        flip: function () { s.tone(880, 0.05, 'sine', 0.06); },
        pick: function () { s.tone(740, 0.05, 'triangle', 0.07); },
        done: function () { [523, 659, 784, 1047].forEach(function (f, i) { s.tone(f, 0.22, 'triangle', 0.14, i * 0.12); }); }
      })[name]();
    }
  };

  /* ================= 念單字 ================= */
  function readSettings() { return loadJSON(READ_SET_KEY, {}) || {}; }
  function pickVoice() { return HAS_TTS ? EnVoices.pick(readSettings().voiceURI || '') : null; }
  var speaker = K.makeSpeaker(Snd, pickVoice);
  var say = speaker.say, stopSpeech = speaker.stop;
  // 念兩次（中間停一下）；換畫面時 token 會變，就不念第二次
  var sayTok = 0;
  function sayTwice(text) {
    var my = ++sayTok;
    return say(text).then(function () { return my === sayTok ? wait(450) : null; })
      .then(function () { return my === sayTok ? say(text) : null; });
  }
  function hush() { sayTok++; stopSpeech(); stopRec(); }

  function fillVoiceSelect() {
    var sel = $('#voiceSelect'), row = $('#voiceRow');
    if (!HAS_TTS) { row.hidden = true; return; }
    var voices = EnVoices.list(), want = readSettings().voiceURI || '';
    sel.innerHTML = EnVoices.optionsHtml(voices, '');
    sel.value = voices.some(function (v) { return v.voiceURI === want; }) ? want : '';
  }
  function setupVoices() {
    fillVoiceSelect();
    if (!HAS_TTS) return;
    if (speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', fillVoiceSelect);
    else speechSynthesis.onvoiceschanged = fillVoiceSelect;
    setTimeout(fillVoiceSelect, 600);
    setTimeout(fillVoiceSelect, 2000);
    $('#voiceSelect').addEventListener('change', function (e) {
      var st = readSettings(); st.voiceURI = e.target.value; saveJSON(READ_SET_KEY, st);
      say('Hello!');
    });
    $('#voiceTest').addEventListener('click', function () { var w = selectedWords()[0]; say(w ? w.en : 'Hello!'); });
  }
  function wakeTTS() {
    if (HAS_TTS) { try { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch (e) { /* iPhone 要先喚醒語音 */ } }
  }

  /* ================= 例句（朗讀頁的句子裡有這個單字） ================= */
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function wordRegex(en) {
    var core = String(en).replace(/（[^）]*）|\([^)]*\)/g, ' ').replace(/\b(sb|sth|someone|something|one's)\b\.?/gi, ' ');
    var list = [];
    core.split(/\s*[\/／]\s*/).forEach(function (alt) {
      var toks = alt.trim().split(/\s+/).filter(function (t) { return /[a-z]/i.test(t); });
      if (!toks.length) return;
      var pat = toks.map(function (t, i) {
        t = t.replace(/[,.!?;:]+$/, '');
        return escRe(t) + (i === toks.length - 1 && /^[a-z]+$/i.test(t) ? '(?:s|es|d|ed|ing)?' : '');
      }).join('\\s+');
      list.push(new RegExp('(^|[^A-Za-z])(' + pat + ')(?![A-Za-z])', 'i'));
    });
    return list;
  }
  function exampleFor(w) {
    if (w.ex) {   // 會考單字本：試算表有填「例句」就用它
      var hit = null;
      wordRegex(w.en).some(function (re) { var m = re.exec(w.ex); if (m) hit = { at: m.index + m[1].length, len: m[2].length }; return !!m; });
      return { en: w.ex, zh: w.exZh, label: '例句',
        html: hit ? esc(w.ex.slice(0, hit.at)) + '<mark>' + esc(w.ex.substr(hit.at, hit.len)) + '</mark>' + esc(w.ex.slice(hit.at + hit.len)) : esc(w.ex) };
    }
    var rows = (state.book && state.book.sentences) || [];
    if (!rows.length) return null;
    var res = wordRegex(w.en), found = null;
    var ordered = rows.filter(function (r) { return r.lesson === w.lesson; }).concat(rows.filter(function (r) { return r.lesson !== w.lesson; }));
    for (var i = 0; i < ordered.length && !found; i++) {
      for (var j = 0; j < res.length; j++) {
        var m = res[j].exec(ordered[i].en);
        if (m) { found = { r: ordered[i], at: m.index + m[1].length, len: m[2].length }; break; }
      }
    }
    if (!found) return null;
    var en = found.r.en;
    return {
      en: en, zh: found.r.zh,
      html: esc(en.slice(0, found.at)) + '<mark>' + esc(en.substr(found.at, found.len)) + '</mark>' + esc(en.slice(found.at + found.len))
    };
  }

  /* ================= 讀取 ================= */
  function bookOrder(a, b) {
    var pa = CONFIG.TABS.indexOf(a.name), pb = CONFIG.TABS.indexOf(b.name);
    return (pa < 0 ? 1000 : pa) - (pb < 0 ? 1000 : pb);
  }
  function useSample(reason) {
    state.usingSample = true;
    state.books = [{ name: '範例', words: SAMPLE_WORDS.slice(), sentences: [] }];
    showNotice(ic('cards') + ' ' + reason + '<br>先用內建的 10 個範例單字練習。');
  }
  function showNotice(html) { var n = $('#vocabNotice'); n.innerHTML = html; n.hidden = false; }
  // 網址指定的冊別、課次找不到：明確告訴學生，不默默換成別的範圍（選課畫面不會自動開始）
  function checkWanted(want) {
    if (state.usingSample || !state.book) return;
    var asked = (params.get('lesson') || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    var where = '「' + esc(bookLabel(state.book.name)) + '」', msg = [];
    if (want && state.book.name !== want) {
      msg.push('找不到「' + esc(want) + '」這一冊，先打開' + where + '。');
      if (asked.length) msg.push('請在下面重新選課。');
    } else {
      var bad = asked.filter(function (l) { return state.sel.indexOf(l) < 0; });
      if (bad.length) {
        msg.push('在' + where + '找不到' + bad.map(function (l) { return '「' + esc(lessonLabel(l)) + '」'; }).join('、') + '。');
        msg.push(state.sel[0] !== ALL ? '已經先選好找得到的課次。' : '目前選的是「全部」，請在下面重新選課。');
      }
    }
    if (msg.length) showNotice(ic('warn') + ' ' + msg.join('<br>'));
  }
  function bookLabel(name) { return K.bookLabel(name, state.versions); }

  /* ================= 選課畫面 ================= */
  function selectedWords() {
    if (!state.book) return [];
    var all = state.sel[0] === ALL;
    return state.book.words.filter(function (w) {
      return (all || state.sel.indexOf(w.lesson) >= 0) && (!vset.mustOnly || w.must);
    });
  }
  function selLabel() { return state.sel[0] === ALL ? '全部' : state.sel.slice().sort(naturalSort).join('、'); }
  function selKey() { return state.sel[0] === ALL ? '全部' : state.sel.slice().sort(naturalSort).join('+'); }
  function updateTitle(where) {
    document.title = '單字練習' + (where ? '｜' + where : '');
    $('#where').textContent = where || '';
  }
  function pageUrl(page, withLessons) {
    var u = new URL(page, location.href);
    if (rawSheet) u.searchParams.set('sheet', state.sheetId);
    if (state.book && !state.usingSample) {
      u.searchParams.set('tab', state.book.name);
      if (withLessons && state.sel[0] !== ALL) u.searchParams.set('lesson', state.sel.slice().sort(naturalSort).join(','));
    }
    if (fromHome) u.searchParams.set('from', 'home');   // 從首頁來的，去對戰後返回也回首頁
    return K.link(u.pathname.split('/').pop() + u.search);
  }
  function battleUrl() { return pageUrl('battle.html', true); }
  // 回朗讀頁的網址：帶回冊別和課次，避免學生回去時被換到最新一課。
  // 課次：畫面上選的是哪一課就回哪一課（和標題「八上 L5」一致）；選多課時，出發課在裡面就回出發課，
  // 否則回選的第一課；選「全部」時回出發課（同一冊時），沒有出發課就只帶冊別。
  // 會考單字本沒有課文：有出發的冊課就回那裡，否則只回首頁（朗讀頁照「上次的冊別、最新一課」的規則）。
  function indexUrl() {
    var u = new URL('index.html', location.href);
    if (rawSheet) u.searchParams.set('sheet', state.sheetId);
    if (state.book && !state.usingSample) {
      var name = state.book.name, o = state.origin, lesson = '';
      if (K.isExamBook(name)) {
        if (o) { name = o.book; lesson = o.lesson; } else name = '';
      } else if (state.sel[0] !== ALL) {
        var sel = state.sel.slice().sort(naturalSort);
        lesson = o && o.book === name && sel.indexOf(o.lesson) >= 0 ? o.lesson : sel[0];
      } else if (o && o.book === name) lesson = o.lesson;
      if (name) u.searchParams.set('tab', name);
      if (name && lesson) u.searchParams.set('lesson', lesson);
    }
    if (fromHome) u.searchParams.set('home', '1');
    return K.link(u.pathname.split('/').pop() + u.search);
  }

  function selectBook(book) {
    state.book = book;
    var seen = {};
    state.lessons = [];
    book.words.forEach(function (w) { if (!seen[w.lesson]) { seen[w.lesson] = 1; state.lessons.push(w.lesson); } });
    if (!K.isExamBook(book.name)) state.lessons.sort(naturalSort);   // 會考單字本的主題照試算表順序
    state.sel = [ALL];
    lastBookSet(book.name);
    renderSetup();
  }

  // 課次按鈕下面顯示這一課的平均熟練度（課堂模式不顯示）
  function lessonStars(lesson) {
    if (CLASS_MODE || state.usingSample) return '';
    var words = state.book.words.filter(function (w) { return (lesson === ALL || w.lesson === lesson) && (!vset.mustOnly || w.must); });
    if (!words.length) return '';
    var a = Stars.avg(state.sheetId, state.book.name, words);
    return '<span class="chip-stars">' + K.starsHtml(a, 'mini') + '<small>' + a.toFixed(1) + '</small></span>';
  }

  function renderSetup() {
    $('#bookPick').innerHTML = state.books.map(function (b) {
      return '<button type="button" class="book" data-book="' + esc(b.name) + '" aria-pressed="' + (b === state.book) + '">' + esc(bookLabel(b.name)) + '</button>';
    }).join('');
    var chips = '<button type="button" class="chip-l" data-lesson="' + ALL + '" aria-pressed="' + (state.sel[0] === ALL) + '"><span>全部</span>' + lessonStars(ALL) + '</button>';
    chips += state.lessons.map(function (l) {
      return '<button type="button" class="chip-l" data-lesson="' + esc(l) + '" aria-pressed="' + (state.sel.indexOf(l) >= 0) + '"><span>' + esc(lessonLabel(l)) + '</span>' + lessonStars(l) + '</button>';
    }).join('');
    $('#lessonPick').innerHTML = chips;
    $('#mustOnly').checked = !!vset.mustOnly;
    $('#zhFirst').checked = !!vset.zhFirst;
    var words = selectedWords(), info = $('#wordCount');
    if (!words.length) {
      info.innerHTML = ic('warn') + (vset.mustOnly ? ' 選的課次裡沒有標「必背」的單字，請取消「只練必背」或換一課。' : ' 選的課次裡沒有單字。');
      info.className = 'word-count warn';
    } else {
      info.innerHTML = ic('books') + ' 共 ' + words.length + ' 個單字' + (vset.mustOnly ? '（只練必背）' : '');
      info.className = 'word-count';
    }
    $all('.mode-card').forEach(function (b) { b.disabled = !words.length || (b.getAttribute('data-mode') === 'match' && words.length < 2); });
    // 今日複習：整冊（照「只練必背」）挑星星最少、最久沒練的；課堂模式不顯示
    var bookWords = reviewPool();
    $('#reviewBtn').hidden = CLASS_MODE || state.usingSample;
    $('#reviewBtn').disabled = !bookWords.length;
    $('#reviewInfo').textContent = '整冊挑 ' + Math.min(CONFIG.VOCAB_REVIEW_COUNT, bookWords.length) + ' 個最需要練的單字';
    var rec = matchStore().best[matchKey(Math.min(CONFIG.MATCH_PAIRS, words.length))];
    $('#matchBest').innerHTML = rec ? ic('medal') + ' 配對遊戲' + REC_NAME + '：<b>' + fmtSec(rec.ms) + '</b>' : '';
    $('#classNote').hidden = !CLASS_MODE;
    renderGroups(words);
    updateTitle(bookLabel(state.book.name) + ' ' + selLabel());
    $('#backLink').href = indexUrl();
    backLabel(fromHome);
    $('#battleLink').href = battleUrl();
    $('#examLink').href = K.link('exam.html' + (rawSheet ? '?sheet=' + encodeURIComponent(state.sheetId) : ''));
  }
  // 學習模式的分組：同一個範圍每次分法都一樣，學生可以從上次還不熟的那一組接著學
  function learnGroups(words) {
    return chunk(words.slice().sort(function (a, b) { return naturalSort(a.lesson, b.lesson); }), CONFIG.VOCAB_GROUP_SIZE || 5);
  }
  function renderGroups(words) {
    var gs = learnGroups(words), sel = $('#groupPick'), personal = !CLASS_MODE && !state.usingSample, first = -1;
    $('#groupRow').hidden = gs.length < 2;
    var avg = gs.map(function (g, i) {
      // 一半以上的字還沒有星星，就是還沒學好的組
      var weak = g.filter(function (w) { return !Stars.get(state.sheetId, state.book.name, w); }).length;
      if (first < 0 && weak >= Math.ceil(g.length / 2)) first = i;
      return Stars.avg(state.sheetId, state.book.name, g);
    });
    if (!personal) first = 0;
    sel.innerHTML = gs.map(function (g, i) {
      return '<option value="' + i + '">第 ' + (i + 1) + ' 組：' + esc(g.slice(0, 2).map(function (w) { return w.en; }).join('、')) + (g.length > 2 ? '…' : '') +
        (personal && avg[i] ? '（熟練度 ' + avg[i].toFixed(1) + '）' : '') + '</option>';
    }).join('');
    sel.value = String(Math.max(0, first));
    $('#groupTip').textContent = !personal || first === 0 ? '共 ' + gs.length + ' 組，每組 ' + (CONFIG.VOCAB_GROUP_SIZE || 5) + ' 個字'
      : first < 0 ? '每一組都學過了，可以挑熟練度低的再練' : '前面的學過了，從第 ' + (first + 1) + ' 組接著學（共 ' + gs.length + ' 組）';
  }
  function reviewPool() {
    return state.book ? state.book.words.filter(function (w) { return !vset.mustOnly || w.must; }) : [];
  }

  function bindSetup() {
    $('#bookPick').addEventListener('click', function (e) {
      var b = e.target.closest('.book'); if (!b) return;
      var book = state.books.filter(function (x) { return x.name === b.getAttribute('data-book'); })[0];
      if (book && book !== state.book) selectBook(book);
    });
    $('#lessonPick').addEventListener('click', function (e) {
      var b = e.target.closest('.chip-l'); if (!b) return;
      var l = b.getAttribute('data-lesson');
      if (l === ALL) state.sel = [ALL];
      else {
        var s = state.sel[0] === ALL ? [] : state.sel.slice(), k = s.indexOf(l);
        if (k >= 0) s.splice(k, 1); else s.push(l);
        state.sel = s.length ? s : [ALL];
      }
      renderSetup();
    });
    $('#mustOnly').addEventListener('change', function (e) { vset.mustOnly = e.target.checked; saveSet(); renderSetup(); });
    $('#zhFirst').addEventListener('change', function (e) { vset.zhFirst = e.target.checked; saveSet(); });
    $all('.mode-card').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = b.getAttribute('data-mode'), words = selectedWords();
        if (!words.length) return;
        Snd.ensure(); wakeTTS();
        if (m === 'learn') startLearn(words, false, false, +$('#groupPick').value || 0);
        else if (m === 'cards') startCards(words);
        else startMatch(words);
      });
    });
    $('#reviewBtn').addEventListener('click', function () {
      var words = Stars.review(state.sheetId, state.book.name, reviewPool(), CONFIG.VOCAB_REVIEW_COUNT);
      if (!words.length) return;
      Snd.ensure(); wakeTTS();
      startLearn(words, true);
    });
  }

  /* ================= 練習畫面（釘住，不會被滑動推走） ================= */
  function inPractice() { return document.body.classList.contains('in-practice'); }
  function fitHeight() {
    var vv = window.visualViewport;
    var h = vv ? Math.round(vv.height * (vv.scale || 1)) : window.innerHeight;
    document.documentElement.style.setProperty('--app-h', (h || window.innerHeight) + 'px');
  }
  function unscroll() {
    if (!inPractice()) return false;
    var se = document.scrollingElement || document.documentElement;
    if (window.scrollY || window.scrollX || se.scrollTop || document.body.scrollTop) {
      window.scrollTo(0, 0); se.scrollTop = 0; document.body.scrollTop = 0;
      return true;
    }
    return false;
  }
  function show(id) {
    ['setup', 'practice', 'loading'].forEach(function (s) { $('#' + s).hidden = s !== id; });
    document.body.classList.toggle('in-practice', id === 'practice');
    document.documentElement.classList.toggle('in-practice', id === 'practice');
    fitHeight();
    window.scrollTo(0, 0);
  }
  var run = null;   // 目前的練習 { mode, ... }
  function setTop(title, sub, frac) {
    $('#pTitle').textContent = title;
    $('#pSub').innerHTML = sub || '';
    $('#pFill').style.width = Math.max(0, Math.min(1, frac || 0)) * 100 + '%';
  }
  function stage(html) {
    var s = $('#stage');
    s.innerHTML = html;
    s.scrollTop = 0;
    return s;
  }
  function quit() {
    hush();
    if (state.daily) { run = null; location.href = dailyIndexUrl(); return; }   // 今日練習：回首頁的今日練習
    if (run && run.mode === 'match') stopMatchTimer();
    run = null;
    renderSetup();
    show('setup');
  }
  function starNote(w) { return CLASS_MODE || state.usingSample ? '' : K.starsHtml(Stars.get(state.sheetId, state.book.name, w)); }
  function addStar(w, d) { if (state.usingSample) return 0; return Stars.add(state.sheetId, state.book.name, w, d); }
  function posHtml(w) { return w.pos ? '<span class="pos">' + esc(w.pos) + '</span>' : ''; }

  /* ================= 學習模式 ================= */
  var PHASES = { intro: '認識', say: '跟著念', quiz: '選擇題', spell: '拼字' };
  function chunk(list, n) { var out = []; for (var i = 0; i < list.length; i += n) out.push(list.slice(i, i + n)); return out; }
  function spellWord(w) { return w.must && K.spellable(w); }

  function startLearn(words, review, daily, from) {
    var groups = review || daily ? chunk(words.slice(), CONFIG.VOCAB_GROUP_SIZE || 5) : learnGroups(words);
    run = { mode: 'learn', review: review, daily: !!daily, words: words, groups: groups, gi: Math.min(from || 0, groups.length - 1), noMic: false, streak: 0 };
    show('practice');
    startGroup();
  }
  function groupPhases(group) {
    var p = ['intro'];
    if (SR_OK && !run.noMic) p.push('say');
    p.push('quiz');
    if (group.some(spellWord)) p.push('spell');
    return p;
  }
  function startGroup() {
    var group = run.groups[run.gi];
    run.group = group;
    run.res = group.map(function () { return { wrong: 0, gained: {} }; });
    run.phases = groupPhases(group);
    run.pi = -1;
    nextPhase();
  }
  function nextPhase() {
    hush();
    run.pi++;
    var p = run.phases[run.pi];
    if (p === 'say' && (run.noMic || !SR_OK)) return nextPhase();
    if (!p) return groupResult();
    run.phase = p;
    run.i = 0;
    if (p === 'intro') showIntro();
    else if (p === 'say') showSay();
    else if (p === 'quiz') startQuiz();
    else startSpell();
  }
  function phaseDots() {
    return '<span class="phase-dots">' + run.phases.map(function (p, i) {
      return '<span class="dot' + (i === run.pi ? ' on' : i < run.pi ? ' done' : '') + '">' + (i + 1) + ' ' + PHASES[p] + '</span>';
    }).join('') + '</span>';
  }
  function learnTop(frac) {
    var title = run.daily ? '今日練習・單字' + (run.groups.length > 1 ? '（第 ' + (run.gi + 1) + ' / ' + run.groups.length + ' 組）' : '')
      : (run.review ? '今日複習' : '學習模式') + '・第 ' + (run.gi + 1) + ' / ' + run.groups.length + ' 組';
    setTop(title, phaseDots(), (run.gi + (run.pi + Math.min(1, frac || 0)) / run.phases.length) / run.groups.length);
  }
  function idxOf(w) { return run.group.indexOf(w); }
  // 每個單字在每個階段：第一次就答對 +1 顆星，每答錯一次 -1 顆星
  function learnRight(w) {
    var r = run.res[idxOf(w)];
    var up = !r.gained[run.phase] && !r['miss_' + run.phase];
    if (up) { var had = Stars.get(state.sheetId, state.book.name, w); up = !state.usingSample && addStar(w, 1) > had; }
    r.gained[run.phase] = true;
    run.streak = (run.streak || 0) + 1;
    yay(up);
  }
  function yay(star) { PracticeFX.yay($('#stage .learn-card'), star); }
  function celebrate() { PracticeFX.celebrate($('#practice')); }
  function learnWrong(w) {
    var r = run.res[idxOf(w)];
    r.wrong++;
    r['miss_' + run.phase] = true;
    run.streak = 0;
    addStar(w, -1);
  }

  // ① 認識
  function showIntro() {
    var w = run.group[run.i], n = run.group.length;
    learnTop(run.i / n);
    var ex = exampleFor(w);
    var note = w.note ? '<p class="note">' + esc(w.note) + '</p>' : '';
    stage('<div class="learn-card intro">' +
      '<p class="step-tip">' + ic('bulb') + ' 認識新單字（' + (run.i + 1) + ' / ' + n + '）</p>' +
      (run.daily && state.daily.fill[DC.wordKey(w)] ? '<p class="fill-tag">本課其他重要單字</p>' : '') +
      '<div class="big-word" lang="en">' + esc(w.en) + '</div>' +
      '<div class="meaning">' + posHtml(w) + '<span class="zh">' + esc(w.zh) + '</span></div>' + note +
      '<div class="card-stars">' + starNote(w) + '</div>' +
      '<button type="button" class="round-btn" id="replay" aria-label="再聽一次">' + ic('sound') + '<span>再聽一次</span></button>' +
      (ex ? '<button type="button" class="example" id="exBtn"><span class="ex-label">' + ic('book') + ' ' + (ex && ex.label || '課文例句') + '（點一下聽）</span><span class="ex-en" lang="en">' + ex.html + '</span>' +
        (ex.zh ? '<span class="ex-zh">' + esc(ex.zh) + '</span>' : '') + '</button>' : '') +
      '</div>' +
      '<div class="stage-actions"><button type="button" class="big-btn" id="nextBtn">' + ic('next') + ' ' + (run.i + 1 < n ? '下一個' : '我認識了，開始練習') + '</button></div>');
    $('#replay').addEventListener('click', function () { sayTok++; say(w.en); });
    if (ex) $('#exBtn').addEventListener('click', function () { sayTok++; say(ex.en, CONFIG.SENTENCE_RATE); });
    $('#nextBtn').addEventListener('click', function () {
      hush();
      run.i++;
      if (run.i < n) showIntro(); else nextPhase();
    });
    sayTwice(w.en);
  }

  // ② 跟著念（語音辨識，比對規則和朗讀頁相同：Matcher）
  var recNow = null;
  function stopRec() { if (recNow) { var r = recNow; recNow = null; r.abort(); } }
  function showSay() {
    var w = run.group[run.i], n = run.group.length;
    learnTop(run.i / n);
    run.tries = 0;
    stage('<div class="learn-card say">' +
      '<p class="step-tip">' + ic('mic') + ' 跟著念（' + (run.i + 1) + ' / ' + n + '）</p>' +
      '<div class="big-word" lang="en">' + esc(w.en) + '</div>' +
      '<div class="meaning">' + posHtml(w) + '<span class="zh">' + esc(w.zh) + '</span></div>' +
      '<div class="say-row"><button type="button" class="round-btn" id="listenBtn" aria-label="聽一次">' + ic('sound') + '<span>聽一次</span></button>' +
      '<button type="button" class="round-btn mic" id="micBtn">' + ic('mic') + '<span>我來念</span></button></div>' +
      '<p class="live" id="live" hidden></p><p class="feedback" id="sayFb" aria-live="polite"></p>' +
      '</div>' +
      '<div class="stage-actions"><button type="button" class="big-btn ghost" id="skipBtn">' + ic('next') + ' 跳過這個字</button></div>');
    $('#listenBtn').addEventListener('click', function () { stopRec(); sayTok++; say(w.en); });
    $('#micBtn').addEventListener('click', function () { if (recNow) { recNow.finish(); return; } listen(w); });
    $('#skipBtn').addEventListener('click', nextSay);
    say(w.en);
  }
  function nextSay() {
    hush();
    run.i++;
    if (run.i < run.group.length) showSay(); else nextPhase();
  }
  function buildCandidates(finals) {
    var maxAlt = 0;
    finals.forEach(function (a) { maxAlt = Math.max(maxAlt, a.length); });
    var list = [];
    for (var j = 0; j < maxAlt; j++) {
      list.push(finals.map(function (a) { return a[Math.min(j, a.length - 1)]; }).join(' ').replace(/\s+/g, ' ').trim());
    }
    return list;
  }
  function listen(w) {
    hush();
    var fb = $('#sayFb'), live = $('#live'), btn = $('#micBtn');
    var rec;
    try { rec = new SR(); } catch (e) { micFail('unsupported'); return; }
    rec.lang = 'en-US'; rec.continuous = false; rec.interimResults = true; rec.maxAlternatives = 5;
    var words = Matcher.buildWords(w.en, {});
    var finals = [], interim = '', error = null, aborted = false, passed = false, timer = 0;
    function check() {
      var list = finals.slice();
      if (interim.trim()) list.push([interim.trim()]);
      return list.length ? Matcher.bestResult(words, buildCandidates(list)) : null;
    }
    function reset() {
      clearTimeout(timer);
      if (btn.isConnected) { btn.classList.remove('on'); btn.innerHTML = ic('mic') + '<span>我來念</span>'; }
    }
    var me = {
      abort: function () { aborted = true; try { rec.abort(); } catch (e) { /* 忽略 */ } reset(); },
      finish: function () { try { rec.stop(); } catch (e) { /* 忽略 */ } }
    };
    rec.onresult = function (e) {
      finals = []; interim = '';
      for (var i = 0; i < e.results.length; i++) {
        var res = e.results[i];
        if (res.isFinal) { var alts = []; for (var j = 0; j < res.length; j++) alts.push(res[j].transcript); finals.push(alts); }
        else interim += ' ' + res[0].transcript;
      }
      live.hidden = false;
      live.textContent = '聽到：' + (finals.map(function (a) { return a[0]; }).join(' ') + interim).trim();
      var r = check();
      if (r && r.percent >= CONFIG.PASS_THRESHOLD && !passed) { passed = true; me.finish(); }
    };
    rec.onerror = function (e) { error = e.error || 'unknown'; };
    rec.onend = function () {
      if (aborted) return;
      if (recNow === me) recNow = null;
      reset();
      if (!fb.isConnected) return;
      var r = check();
      if (!r) {
        if (error === 'not-allowed' || error === 'service-not-allowed' || error === 'audio-capture') return micFail(error);
        if (error === 'aborted') return;
        fb.className = 'feedback retry';
        fb.innerHTML = '沒聽到聲音，再按一次「我來念」試試看。';
        return;
      }
      run.tries++;
      if (passed || r.percent >= CONFIG.PASS_THRESHOLD) {
        fb.className = 'feedback good';
        fb.innerHTML = ic('check') + ' 念得很好！';
        Snd.play('ok');
        setTimeout(function () { if (fb.isConnected) nextSay(); }, 900);
      } else {
        fb.className = 'feedback retry';
        fb.innerHTML = '再試一次，或先按「聽一次」再跟著念。' + (run.tries >= 2 ? '<br>念不出來也沒關係，可以先跳過。' : '');
        Snd.play('soft');
      }
    };
    recNow = me;
    btn.classList.add('on');
    btn.innerHTML = ic('stop') + '<span>念完了</span>';
    fb.className = 'feedback'; fb.textContent = '';
    live.hidden = false; live.textContent = '請念出這個單字…';
    try { rec.start(); } catch (err) { recNow = null; reset(); fb.className = 'feedback retry'; fb.textContent = '語音辨識啟動失敗，請稍等一下再按一次。'; return; }
    timer = setTimeout(function () { me.finish(); }, 8000);
  }
  // 麥克風不能用：這次學習都跳過「跟著念」
  function micFail(code) {
    run.noMic = true;
    var fb = $('#sayFb');
    if (!fb) return;
    fb.className = 'feedback retry';
    fb.innerHTML = (code === 'unsupported' ? '這個瀏覽器不能用語音辨識。' : '麥克風不能用（可能沒有允許使用麥克風）。') + '<br>沒關係，這次先跳過「跟著念」。';
    $('#skipBtn').innerHTML = ic('next') + ' 繼續';
    $('#skipBtn').onclick = function () { hush(); nextPhase(); };
  }

  // ③ 選擇題：聽發音選中文、看中文選英文，答錯的字在這一組裡再出一次，直到答對
  function startQuiz() {
    run.queue = shuffle(run.group).map(function (w, i) { return { w: w, type: HAS_TTS && i % 2 === 0 ? 'listen' : 'zh2en' }; });
    run.done = 0;
    showQuiz();
  }
  function showQuiz() {
    var item = run.queue[0];
    if (!item) return nextPhase();
    var w = item.w, n = run.group.length;
    learnTop(run.done / n);
    var q = { w: w, type: item.type };
    if (item.type === 'listen') {
      q.answer = w.zh; q.options = place(K.distractors(w, 'zh', 3, state.book.words).concat(w.zh), w.zh, w.en + '|zh');
    } else {
      // 已經有星星的字：混一個拼法長得像的字，不能只看開頭就猜
      var tricky = Stars.get(state.sheetId, state.book.name, w) > 0 && window.QuestCore ? QuestCore.trickyOptions(w, state.book.words, K, 1) : null;
      q.answer = w.en; q.options = place((tricky || K.distractors(w, 'en', 3, state.book.words)).concat(w.en), w.en, w.en + '|en');
    }
    run.q = q; run.locked = false;
    var prompt = item.type === 'listen'
      ? '<p class="step-tip">' + ic('ear') + ' 聽發音，選出中文意思</p><div class="prompt listen"><button type="button" class="say-btn big" id="qSay" aria-label="再聽一次">' + ic('sound') + '</button><span class="replay-hint">點喇叭再聽一次</span></div>'
      : '<p class="step-tip">' + ic('en') + ' 哪一個是這個意思？</p><div class="prompt"><span class="word zh">' + esc(w.zh) + '</span>' + posHtml(w) + '</div>';
    stage('<div class="learn-card quiz">' + prompt +
      '<div class="options' + (item.type === 'zh2en' ? ' en' : '') + '" id="qOpts">' + q.options.map(function (o, i) {
        return '<button type="button" class="opt" data-i="' + i + '"' + (item.type === 'zh2en' ? ' lang="en"' : '') + '>' + esc(o) + '</button>';
      }).join('') + '</div><div class="gentle" id="qReveal" hidden></div></div>');
    if ($('#qSay')) $('#qSay').addEventListener('click', function () { say(w.en); });
    $('#qOpts').addEventListener('click', function (e) { var b = e.target.closest('.opt'); if (b && !b.disabled) answerQuiz(b); });
    if (item.type === 'listen') say(w.en);
  }
  function answerQuiz(btn) {
    if (run.locked) return;
    run.locked = true;
    stopSpeech();
    var q = run.q, w = q.w, chosen = q.options[+btn.getAttribute('data-i')];
    var item = run.queue.shift();
    var ok = norm(chosen) === norm(q.answer);
    $all('#qOpts .opt').forEach(function (b) { b.disabled = true; if (norm(q.options[+b.getAttribute('data-i')]) === norm(q.answer)) b.classList.add('right'); });
    if (ok) {
      learnRight(w);
      if (run.daily && !spellWord(w)) dailyDone(w);   // 今日練習：不用拼字的字，選擇題答對就算練過
      run.done++;
      Snd.play('ok', run.streak - 1);
      (q.type === 'zh2en' ? say(w.en) : wait(0)).then(function () { return wait(500); }).then(function () { if (run && run.q === q) showQuiz(); });
    } else {
      learnWrong(w);
      btn.classList.add('miss');
      Snd.play('soft');
      var r = $('#qReveal');
      r.innerHTML = '正確答案是 <b lang="en">' + esc(w.en) + '</b> ' + posHtml(w) + ' ' + esc(w.zh) + '<br><small>等一下會再考一次這個字</small>';
      r.hidden = false;
      // 答錯的字放到後面再考一次（換另一種題型）
      run.queue.push({ w: w, type: item.type === 'listen' || !HAS_TTS ? 'zh2en' : 'listen' });
      if (run.queue.length > 1 && run.queue[0].w === w) run.queue.push(run.queue.shift());
      var my = q;
      Promise.all([wait(1800), wait(250).then(function () { return run && run.q === my ? say(w.en) : null; })]).then(function () {
        if (run && run.q === my) showQuiz();
      });
    }
  }

  // ④ 拼字：必背、而且不是「認識字彙」的單字。少一個字母 → 少一半 → 全部字母重組
  var VOWELS = 'aeiou', CONS = 'bcdfghklmnprstvwy';
  function startSpell() {
    run.spellList = run.group.filter(spellWord);
    run.si = 0; run.step = 1;
    showSpell();
  }
  function spellBlanks(w, step) {
    var en = w.en;
    if (step === 1) {
      var cand = K.spellSlots(en);
      var vow = cand.filter(function (i) { return VOWELS.indexOf(en[i].toLowerCase()) >= 0; });
      var from = vow.length && Math.random() < 0.6 ? vow : cand;
      return [from[rand(from.length)]];
    }
    var all = K.letterSlots(en);
    if (step === 3) return all;
    var half = Math.max(2, Math.ceil(all.length / 2));
    return shuffle(all).slice(0, Math.min(half, all.length)).sort(function (a, b) { return a - b; });
  }
  function spellBank(w, blanks, step) {
    var letters = blanks.map(function (i) { return w.en[i]; });
    if (step === 1) {
      var l = letters[0].toLowerCase(), group = VOWELS.indexOf(l) >= 0 ? VOWELS : CONS;
      letters = letters.concat(shuffle(group.split('').filter(function (c) { return c !== l; })).slice(0, 3));
    }
    var bank = shuffle(letters);
    // 打亂後不要剛好是正確順序
    for (var t = 0; t < 5 && letters.length > 1 && bank.join('').toLowerCase() === letters.join('').toLowerCase(); t++) bank = shuffle(letters);
    return bank;
  }
  function showSpell() {
    var w = run.spellList[run.si];
    if (!w) return nextPhase();
    var n = run.spellList.length;
    learnTop((run.si + (run.step - 1) / 3) / n);
    var blanks = spellBlanks(w, run.step), bank = spellBank(w, blanks, run.step);
    run.sp = { w: w, blanks: blanks, bank: bank, fill: blanks.map(function () { return -1; }), locked: false };
    var stepName = ['', '補上缺少的字母', '補上一半的字母', '把字母排成這個單字'][run.step];
    stage('<div class="learn-card spell">' +
      '<p class="step-tip">' + ic('letters') + ' 拼字（' + (run.si + 1) + ' / ' + n + '）・' + stepName + '</p>' +
      (run.daily ? '' : '<div class="steps3">' + [1, 2, 3].map(function (s) { return '<i class="' + (s < run.step ? 'done' : s === run.step ? 'on' : '') + '"></i>'; }).join('') + '</div>') +
      '<div class="meaning">' + posHtml(w) + '<span class="zh">' + esc(w.zh) + '</span><button type="button" class="say-btn" id="spSay" aria-label="聽發音">' + ic('sound') + '</button></div>' +
      '<div class="slots" id="slots" lang="en"></div>' +
      '<div class="bank" id="bank" lang="en"></div>' +
      '<div class="gentle" id="spReveal" hidden></div></div>');
    renderSpell();
    $('#spSay').addEventListener('click', function () { say(w.en); });
    $('#slots').addEventListener('click', function (e) {
      var b = e.target.closest('.slot'); if (!b || run.sp.locked) return;
      var k = +b.getAttribute('data-k');
      if (run.sp.fill[k] >= 0) { run.sp.fill[k] = -1; Snd.play('pick'); renderSpell(); }
    });
    $('#bank').addEventListener('click', function (e) {
      var b = e.target.closest('.tile'); if (!b || b.disabled || run.sp.locked) return;
      var sp = run.sp, t = +b.getAttribute('data-t'), k = sp.fill.indexOf(-1);
      if (k < 0) return;
      sp.fill[k] = t;
      Snd.play('pick');
      renderSpell();
      if (sp.fill.indexOf(-1) < 0) checkSpell();
    });
    if (run.step === 1) say(w.en);
  }
  function renderSpell() {
    var sp = run.sp, en = sp.w.en, html = '';
    for (var i = 0; i < en.length; i++) {
      var k = sp.blanks.indexOf(i);
      if (k < 0) html += en[i] === ' ' ? '<span class="gap"></span>' : '<span class="fixed">' + esc(en[i]) + '</span>';
      else {
        var t = sp.fill[k];
        html += '<button type="button" class="slot' + (t >= 0 ? ' filled' : '') + (k === sp.fill.indexOf(-1) ? ' next' : '') + '" data-k="' + k + '" aria-label="' + (t >= 0 ? '拿掉 ' + esc(sp.bank[t]) : '空格') + '">' + (t >= 0 ? esc(sp.bank[t]) : '') + '</button>';
      }
    }
    $('#slots').innerHTML = html;
    $('#bank').innerHTML = sp.bank.map(function (c, t) {
      var used = sp.fill.indexOf(t) >= 0;
      return '<button type="button" class="tile" data-t="' + t + '"' + (used ? ' disabled' : '') + '>' + esc(c) + '</button>';
    }).join('');
  }
  function checkSpell() {
    var sp = run.sp, w = sp.w;
    sp.locked = true;
    var ok = sp.blanks.every(function (pos, k) { return sp.bank[sp.fill[k]].toLowerCase() === w.en[pos].toLowerCase(); });
    if (ok) {
      $('#slots').classList.add('right');
      if (run.step === 3 || run.daily) learnRight(w); else yay(false);
      Snd.play('ok', run.step === 3 || run.daily ? run.streak - 1 : run.step - 1);
      // 今日練習的拼字只做第 1 步（補一個字母）；自由練習照原本三步
      if (run.daily) dailyDone(w);
      var skip = !run.daily && run.step === 1 && !run.res[idxOf(w)].miss_spell && Stars.get(state.sheetId, state.book.name, w) >= 3;   // 熟的字：不用再拼一半
      say(w.en).then(function () { return wait(400); }).then(function () {
        if (!run || run.sp !== sp) return;
        if (run.daily) { run.si++; run.step = 1; }
        else if (run.step < 3) run.step += skip ? 2 : 1;
        else { run.si++; run.step = 1; }
        showSpell();
      });
    } else {
      learnWrong(w);
      $('#slots').classList.add('miss');
      Snd.play('soft');
      var r = $('#spReveal');
      r.innerHTML = '正確拼法是 <b lang="en">' + esc(w.en) + '</b>，再拼一次看看！';
      r.hidden = false;
      Promise.all([wait(1800), wait(250).then(function () { return run && run.sp === sp ? say(w.en) : null; })]).then(function () {
        if (run && run.sp === sp) showSpell();   // 同一個步驟重來（字母重新打亂）
      });
    }
  }

  // 今日複習完的「去打魔王」：題目是選課畫面選的範圍，不是剛複習的字，按鈕上寫清楚
  function bossLabel(review) {
    if (!review) return '去打魔王！';
    var scope = state.sel[0] === ALL ? '整冊' : state.sel.slice().sort(naturalSort).map(lessonLabel).join('、');
    return '用「' + scope + '」的單字去打魔王';
  }
  // 一組做完：這一組的結果
  /* ================= 今日練習（階段 2a，?daily=1） =================
   * 首頁的「今日英語練習」帶來：今天句子裡的單字用學習模式練一次（必背字的拼字只做第 1 步），
   * 練完接著回朗讀頁念句子。規則和紀錄在 daily-core.js（enReadingPractice.daily.v1）；課堂模式、範例單字不用。 */
  var memLS = { getItem: function () { return null; }, setItem: function () { throw new Error('no storage'); } };
  // 返回鍵的字：回首頁或回朗讀練習（看從哪裡來）
  function backLabel(home) {
    var b = $('#backLink'), l = b && b.querySelector('.lbl');
    if (!b) return;
    b.setAttribute('aria-label', home ? '回首頁' : '回朗讀練習');
    if (l) l.innerHTML = '&nbsp;' + (home ? '首頁' : '朗讀練習');
  }
  function dailyLS() { try { return window.localStorage || memLS; } catch (e) { return memLS; } }
  function dailyToday() { return window.__DAILY_TODAY || DC.ymd(new Date()); }
  function dailyIndexUrl(step) {
    var d = state.daily, u = new URL('index.html', location.href);
    if (rawSheet) u.searchParams.set('sheet', state.sheetId);
    u.searchParams.set('tab', d.book.name);
    u.searchParams.set('lesson', d.lesson);
    u.searchParams.set('daily', '1');
    if (step) u.searchParams.set('step', step);
    return u.pathname.split('/').pop() + u.search;
  }
  function dailyWarnHtml() {
    return state.daily && state.daily.saveFail ? '<p class="gentle daily-warn" role="alert">這台裝置沒辦法儲存今天的進度（可能是私密瀏覽或空間不夠），練習照常可以做。</p>' : '';
  }
  function startDaily(book, lesson) {
    var rows = (book.sentences || []).filter(function (r) { return r.lesson === lesson; });
    if (!rows.length) return false;
    var words = book.words.filter(function (w) { return w.lesson === lesson; });
    var store = DC.load(dailyLS()), scope = DC.scopeKey(state.sheetId, book.name, lesson);
    var r = DC.ensure(store, scope, {
      rows: rows, words: words, today: dailyToday(),
      stars: function (w) { return Stars.get(state.sheetId, book.name, w); }
    });
    var d = { book: book, lesson: lesson, store: store, scope: scope, rec: r.rec, plan: r.plan, byKey: {}, fill: {}, saveFail: false };
    words.forEach(function (w) { d.byKey[DC.wordKey(w)] = w; });
    r.plan.words.forEach(function (x) { if (!x.s) d.fill[x.k] = 1; });
    state.daily = d;
    dailyCommitSave(d);
    updateTitle(bookLabel(book.name) + ' ' + lesson);
    $('#backLink').href = dailyIndexUrl();
    backLabel(true);
    var skip = $('#dailySkip');
    if (skip) skip.href = dailyIndexUrl('read');
    showDailyGate();
    return true;
  }
  // 存檔：先重新讀一次再合併（另一個分頁剛存的不會被蓋掉），然後改用合併後的紀錄
  var persistAsked = false;
  function dailyCommitSave(d) {
    var r = DC.commit(dailyLS(), d.store, d.scope);
    d.store = r.store;
    if (r.store.lessons[d.scope]) { d.rec = r.store.lessons[d.scope]; d.plan = d.rec.plan || d.plan; }
    if (!r.ok) { d.saveFail = true; return; }
    if (!persistAsked) {
      persistAsked = true;
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) {}
    }
  }
  function dailyLeft() {
    var d = state.daily, p = d.plan;
    return p.words.filter(function (x) { return !p.wd[x.k] && d.byKey[x.k]; }).map(function (x) { return d.byKey[x.k]; });
  }
  // 開始前的畫面（也讓手機的語音在學生按下按鈕後才開始念）
  function showDailyGate() {
    var d = state.daily, p = d.plan, left = dailyLeft();
    run = { mode: 'gate' };
    show('practice');
    setTop('今日練習・單字', esc(bookLabel(d.book.name) + ' ' + lessonLabel(d.lesson)), p.words.length ? (p.words.length - left.length) / p.words.length : 1);
    var readBtn = '<a class="big-btn" id="toRead" href="' + esc(dailyIndexUrl('read')) + '">' + ic('mic') + ' 下一步：開口念句子</a>';
    var home = '<a class="big-btn ghost" id="toHome" href="' + esc(dailyIndexUrl()) + '">' + ic('home') + ' 回首頁</a>';
    var html;
    if (p.lessonDone) {
      html = '<h2 class="win">' + ic('check') + ' 這一課的句子都練過一輪了</h2><p>回首頁可以從頭再練一輪，或換一課。</p><div class="result-actions">' + home + '</div>';
    } else if (!left.length && dailySentsDone()) {
      html = '<h2 class="win">' + ic('party') + ' 今天練完了！</h2><p>今天的單字和句子都練過了。明天會接著念下面的句子。</p>' +
        '<div class="result-actions">' + home.replace('big-btn ghost', 'big-btn') + '</div>';
    } else if (!left.length) {
      html = '<h2 class="win">' + ic('check') + ' ' + (p.words.length ? '今天的單字練完了！' : '今天的句子沒有要先學的單字') + '</h2>' +
        '<p>接著開口念今天的句子吧！</p><div class="result-actions">' + readBtn + home + '</div>';
    } else {
      var done = p.words.length - left.length;
      html = '<h2>' + ic('cards') + ' 今天要練 ' + left.length + ' 個單字' + (done ? '（已練 ' + done + ' 個）' : '') + '</h2>' +
        (dailySentsDone() ? '<p class="daily-sents-done">' + ic('check') + ' 今天的句子已經念完了，單字想練再練。</p>' : '') +
        '<p class="daily-how">這些字都在今天要念的句子裡。認識 → 跟著念 → 選擇題' + (left.some(spellWord) ? ' → 必背字補一個字母' : '') + '。</p>' +
        '<ul class="daily-words">' + left.map(function (w) {
          return '<li><b lang="en">' + esc(w.en) + '</b>' + posHtml(w) + '<span class="zh">' + esc(w.zh) + '</span>' +
            (d.fill[DC.wordKey(w)] ? '<span class="fill-tag">本課其他重要單字</span>' : '') + '</li>';
        }).join('') + '</ul>' +
        '<div class="result-actions"><button type="button" class="big-btn" id="dailyGo">' + ic('next') + ' 開始練單字</button>' +
        (dailySentsDone() ? '<a class="big-btn ghost" id="dailyHomeAlt" href="' + esc(dailyIndexUrl()) + '">' + ic('home') + ' 回首頁</a>'
          : '<a class="big-btn ghost" id="dailyRead" href="' + esc(dailyIndexUrl('read')) + '">' + ic('mic') + ' 先念句子</a>') + '</div>';
    }
    dailySkipShow();
    stage('<div class="result-card daily-gate">' + html + dailyWarnHtml() + '</div>');
    if ($('#dailyGo')) $('#dailyGo').addEventListener('click', function () {
      Snd.ensure(); wakeTTS();
      startLearn(dailyLeft(), false, true);
    });
  }
  // 一個字練過了（選擇題答對；必背字是拼字第 1 步拼對）
  function dailyDone(w) {
    var d = state.daily;
    if (!d) return;
    DC.markWordLog(d.store, d.scope, d.rec, DC.wordKey(w), dailyToday());
    dailyCommitSave(d);
  }
  // 上方的「先念句子」：句子已經念完就不顯示
  function dailySkipShow() {
    var skip = $('#dailySkip');
    if (skip) skip.hidden = dailySentsDone();
  }
  // 今天的句子是不是都念過了（學生可能先念句子、後練單字）
  function dailySentsDone() {
    var d = state.daily;
    return !!(d && d.plan && !d.plan.lessonDone && DC.progress(d.plan).sentencesDone);
  }
  function dailyResult(list, perfect) {
    var all = dailySentsDone() && !dailyLeft().length;   // 句子先念完了：單字也練完＝今天練完了
    var acts = all
      ? '<a class="big-btn" id="toHome" href="' + esc(dailyIndexUrl()) + '">' + ic('home') + ' 回首頁</a>'
      : '<a class="big-btn" id="toRead" href="' + esc(dailyIndexUrl('read')) + '">' + ic('mic') + ' 下一步：開口念句子</a>' +
        '<a class="big-btn ghost" id="toHome" href="' + esc(dailyIndexUrl()) + '">' + ic('home') + ' 回首頁</a>';
    stage('<div class="result-card group-result">' +
      '<h2 class="win">' + ic(all ? 'party' : 'trophy') + (all ? ' 今天練完了！' : ' 今天的單字練完了！') + '</h2>' +
      (all ? '<p class="daily-all">今天的單字和句子都練過了。明天會接著念下面的句子。</p>' : '') +
      '<p>' + (perfect ? ic('sparkle') + ' 全部一次就答對！' : '標「再練練」的單字，點一下聽發音，多念幾次。') + '</p>' +
      '<ul class="wrong-list">' + list + '</ul>' +
      '<div class="result-actions">' + acts + '</div>' + dailyWarnHtml() + '</div>');
    var g = run.group;
    $all('#stage .say-word').forEach(function (b) { b.addEventListener('click', function () { say(g[+b.getAttribute('data-i')].en); }); });
  }

  function groupResult() {
    hush();
    run.phase = 'result';
    var last = run.gi + 1 >= run.groups.length;
    learnTop(1);
    setTop((run.review ? '今日複習' : '學習模式') + '・第 ' + (run.gi + 1) + ' / ' + run.groups.length + ' 組完成', '', (run.gi + 1) / run.groups.length);
    Snd.play('done');
    celebrate();
    var list = run.group.map(function (w, i) {
      var r = run.res[i];
      return '<li><button type="button" class="say-word" data-i="' + i + '"><span class="ic-wrap">' + ic('sound') + '</span><b lang="en">' + esc(w.en) + '</b>' +
        posHtml(w) + '<span class="zh">' + esc(w.zh) + '</span><span class="mark ' + (r.wrong ? 'again' : 'good') + '">' + (r.wrong ? '再練練' : ic('check') + ' 一次就對') + '</span>' + starNote(w) + '</button></li>';
    }).join('');
    var perfect = run.res.every(function (r) { return !r.wrong; });
    if (last && run.daily) return dailyResult(list, perfect);
    var head = last
      ? '<h2 class="win">' + ic('trophy') + ' ' + (run.review ? '今日複習完成！' : '這次的單字都學完了！') + '</h2>'
      : '<h2 class="win">' + ic('party') + ' 第 ' + (run.gi + 1) + ' 組完成！</h2>';
    var actions = last
      ? '<a class="big-btn boss-btn" id="toBoss" href="' + esc(battleUrl()) + '">' + ic('sword') + ' ' + bossLabel(run.review) + '</a>' +
        (run.review ? '<p class="boss-scope">今日複習是從整冊挑的字；對戰用的是選課畫面選的範圍。</p>' : '') +
        '<button type="button" class="big-btn ghost" id="again">' + ic('repeat') + ' 再學一次</button>' +
        '<button type="button" class="big-btn ghost" id="toSetup">' + ic('books') + ' 回選課</button>'
      : '<button type="button" class="big-btn" id="nextGroup">' + ic('next') + ' 下一組（第 ' + (run.gi + 2) + ' / ' + run.groups.length + ' 組）</button>' +
        '<button type="button" class="big-btn ghost" id="toSetup">' + ic('books') + ' 先休息，回選課</button>';
    stage('<div class="result-card group-result">' + head +
      '<p>' + (perfect ? ic('sparkle') + ' 全部一次就答對，太厲害了！' : '標「再練練」的單字，點一下聽發音，多念幾次。') + '</p>' +
      '<ul class="wrong-list">' + list + '</ul>' +
      '<div class="result-actions">' + actions + '</div></div>');
    var g = run.group;
    $all('#stage .say-word').forEach(function (b) { b.addEventListener('click', function () { say(g[+b.getAttribute('data-i')].en); }); });
    if ($('#nextGroup')) $('#nextGroup').addEventListener('click', function () { run.gi++; startGroup(); });
    if ($('#again')) $('#again').addEventListener('click', function () { startLearn(run.words, run.review); });
    $('#toSetup').addEventListener('click', quit);
  }

  /* ================= 單字卡 ================= */
  function startCards(words) {
    // 比較不熟的字先出現（一樣熟的隨機）
    var deck = shuffle(words).map(function (w) { return { w: w, s: CLASS_MODE || state.usingSample ? 0 : Stars.get(state.sheetId, state.book.name, w) }; });
    deck.sort(function (a, b) { return a.s - b.s; });
    run = { mode: 'cards', words: words, deck: deck.map(function (x) { return x.w; }), known: 0, total: words.length, flipped: false };
    show('practice');
    showCard();
  }
  function cardsTop() { setTop('單字卡', '已經會 <b>' + run.known + '</b> / ' + run.total, run.known / run.total); }
  function showCard() {
    hush();
    var w = run.deck[0];
    cardsTop();
    if (!w) return cardsDone();
    run.flipped = false;
    var zhFirst = !!vset.zhFirst, ex = exampleFor(w);
    var front = zhFirst
      ? '<div class="face front"><span class="zh big-zh">' + esc(w.zh) + '</span>' + posHtml(w) + '</div>'
      : '<div class="face front"><span class="big-word" lang="en">' + esc(w.en) + '</span></div>';
    var back = '<div class="face back"><span class="big-word" lang="en">' + esc(w.en) + '</span><div class="meaning">' + posHtml(w) + '<span class="zh">' + esc(w.zh) + '</span></div>' +
      (w.note ? '<p class="note">' + esc(w.note) + '</p>' : '') +
      (ex ? '<p class="flash-ex"><span lang="en">' + ex.html + '</span>' + (ex.zh ? '<small>' + esc(ex.zh) + '</small>' : '') + '</p>' : '') + '</div>';
    stage('<div class="flash-wrap">' +
      '<label class="check small-check"><input type="checkbox" id="zhFirst2"' + (zhFirst ? ' checked' : '') + '><span>先看中文</span></label>' +
      '<button type="button" class="flash" id="flash" aria-label="翻面">' + front + back + '<span class="flip-hint">' + ic('repeat') + ' 點卡片翻面</span></button>' +
      '<button type="button" class="say-btn" id="cardSay" aria-label="聽發音">' + ic('sound') + '</button>' +
      '<p class="left-info">還剩 ' + run.deck.length + ' 張<span class="swipe-tip">　往左滑：還不會　往右滑：會</span></p></div>' +
      '<div class="stage-actions two"><button type="button" class="big-btn ghost" id="notYet">' + ic('repeat') + ' 還不會</button>' +
      '<button type="button" class="big-btn" id="gotIt">' + ic('check') + ' 會</button></div>');
    $('#flash').addEventListener('click', flipCard);
    PracticeFX.bindSwipe($('#flash'), cardAnswer);   // 往右滑＝會、往左滑＝還不會
    $('#cardSay').addEventListener('click', function () { say(w.en); });
    $('#zhFirst2').addEventListener('change', function (e) { vset.zhFirst = e.target.checked; saveSet(); showCard(); });
    $('#gotIt').addEventListener('click', function () { cardAnswer(true); });
    $('#notYet').addEventListener('click', function () { cardAnswer(false); });
    if (!zhFirst) say(w.en);
  }
  function flipCard() {
    var f = $('#flash'), w = run.deck[0];
    run.flipped = !run.flipped;
    f.classList.toggle('flipped', run.flipped);
    Snd.play('flip');
    if (run.flipped && vset.zhFirst) say(w.en);
  }
  function cardAnswer(know) {
    var w = run.deck.shift();
    if (!w) return;
    if (know) run.known++;
    else run.deck.splice(Math.min(3, run.deck.length), 0, w);   // 還不會：過幾張再出現
    Snd.play(know ? 'ok' : 'flip');
    showCard();
  }
  function cardsDone() {
    Snd.play('done');
    celebrate();
    stage('<div class="result-card"><h2 class="win">' + ic('trophy') + ' 全部都會了！</h2><p>' + run.total + ' 張單字卡都選了「會」。</p>' +
      '<div class="result-actions"><button type="button" class="big-btn" id="toLearn">' + ic('bulb') + ' 用學習模式再練一次</button>' +
      '<a class="big-btn ghost boss-btn" href="' + esc(battleUrl()) + '">' + ic('sword') + ' 去打魔王！</a>' +
      '<button type="button" class="big-btn ghost" id="again">' + ic('repeat') + ' 再翻一次</button>' +
      '<button type="button" class="big-btn ghost" id="toSetup">' + ic('books') + ' 回選課</button></div></div>');
    var words = run.words;
    $('#toLearn').addEventListener('click', function () { startLearn(words, false); });
    $('#again').addEventListener('click', function () { startCards(words); });
    $('#toSetup').addEventListener('click', quit);
  }

  /* ================= 配對遊戲 ================= */
  function matchKey(n) {
    return state.sheetId + '|' + (state.book ? state.book.name : '') + '|' + selKey() + (vset.mustOnly ? '|必背' : '') + (n !== CONFIG.MATCH_PAIRS ? '|' + n + '組' : '');
  }
  // 挑出彼此不太像的單字（英文、中文都不能重複）
  // played：這次打開網頁玩過幾次，沒玩過的字先出來，再玩一次就會換字
  function pickPairs(words, n, played) {
    var out = [], list = shuffle(words);
    if (played) list.sort(function (a, b) { return (played[a.en + '|' + a.zh] || 0) - (played[b.en + '|' + b.zh] || 0); });
    list.forEach(function (w) {
      if (out.length >= n) return;
      if (out.some(function (x) { return K.closeness(x, w) >= 2 || norm(x.zh) === norm(w.zh); })) return;
      out.push(w);
    });
    return out;
  }
  var played = {};
  function startMatch(words) {
    var pairs = pickPairs(words, CONFIG.MATCH_PAIRS || 6, played);
    pairs.forEach(function (w) { var k = w.en + '|' + w.zh; played[k] = (played[k] || 0) + 1; });
    var cards = [];
    pairs.forEach(function (w, i) { cards.push({ kind: 'en', i: i, text: w.en }); cards.push({ kind: 'zh', i: i, text: w.zh }); });
    run = { mode: 'match', words: words, pairs: pairs, cards: shuffle(cards), left: pairs.length, sel: -1, penalty: 0, start: 0, raf: 0, over: false, row: 0, miss: {} };
    show('practice');
    setTop('配對遊戲', '把英文和中文配成一對', 0);
    stage('<div class="match-top"><span class="match-time" id="mTime">0.0 秒</span><span class="match-left" id="mLeft"></span></div>' +
      '<div class="match-grid n' + run.cards.length + '" id="mGrid">' + run.cards.map(function (c, k) {
        var long = c.kind === 'en' ? c.text.length >= 8 : c.text.length >= 6;   // 長的字用小一點的字，避免從中間斷開
        return '<button type="button" class="mcard ' + c.kind + (long ? ' long' : '') + '" data-k="' + k + '"' + (c.kind === 'en' ? ' lang="en"' : '') + '><span>' + esc(c.text) + '</span></button>';
      }).join('') + '</div><div class="match-pop" id="mPop" aria-live="polite"></div>');
    $('#mGrid').addEventListener('click', function (e) { var b = e.target.closest('.mcard'); if (b && !b.disabled) tapMatch(b); });
    updateMatchLeft();
    run.start = performance.now();
    var my = run;
    (function tick() {
      if (run !== my || my.over) return;
      $('#mTime').textContent = fmtSec(performance.now() - my.start + my.penalty);
      my.raf = requestAnimationFrame(tick);
    })();
  }
  function stopMatchTimer() { if (run && run.raf) cancelAnimationFrame(run.raf); }
  function updateMatchLeft() { $('#mLeft').textContent = '還剩 ' + run.left + ' 組'; setTop('配對遊戲', '把英文和中文配成一對', 1 - run.left / run.pairs.length); }
  function tapMatch(b) {
    var k = +b.getAttribute('data-k'), c = run.cards[k];
    if (c.kind === 'en') say(c.text);
    if (run.sel === k) { run.sel = -1; b.classList.remove('sel'); return; }
    var prev = run.sel >= 0 ? run.cards[run.sel] : null;
    if (!prev || prev.kind === c.kind) {
      $all('#mGrid .mcard.sel').forEach(function (x) { x.classList.remove('sel'); });
      run.sel = k; b.classList.add('sel'); Snd.play('pick');
      return;
    }
    var pb = $('#mGrid .mcard[data-k="' + run.sel + '"]');
    run.sel = -1;
    if (prev.i === c.i) {
      [pb, b].forEach(function (x) { x.classList.remove('sel'); x.classList.add('gone'); x.disabled = true; });
      Snd.play('ok', run.row);
      run.row++;
      if (run.row >= 2) matchPop('連續 ' + run.row + ' 組！', true);
      run.left--;
      updateMatchLeft();
      if (!run.left) finishMatch();
    } else {
      run.penalty += (CONFIG.MATCH_PENALTY_SECONDS || 1) * 1000;
      Snd.play('soft');
      run.row = 0;
      run.miss[prev.i] = run.miss[c.i] = 1;
      [pb, b].forEach(function (x) { x.classList.remove('sel'); x.classList.remove('miss'); void x.offsetWidth; x.classList.add('miss'); });
      matchPop('+' + (CONFIG.MATCH_PENALTY_SECONDS || 1) + ' 秒', false);
    }
  }
  function matchPop(text, good) {
    var pop = $('#mPop');
    pop.textContent = text;
    pop.classList.toggle('good', !!good);
    pop.classList.remove('show'); void pop.offsetWidth; pop.classList.add('show');
  }
  function finishMatch() {
    run.over = true;
    stopMatchTimer();
    var ms = Math.round(performance.now() - run.start + run.penalty), n = run.pairs.length;
    var st = matchStore(), key = matchKey(n), rec = st.best[key], isNew = !rec || ms < rec.ms;
    if (isNew) { st.best[key] = { ms: ms, date: new Date().toISOString().slice(0, 10) }; saveMatchStore(st); rec = st.best[key]; }
    Snd.play('done');
    var my = run;
    setTimeout(function () {
      if (run !== my) return;
      if (isNew || !my.penalty) celebrate();
      stage('<div class="result-card group-result"><h2 class="win">' + ic('trophy') + ' 配對完成！</h2>' +
        '<div class="stats"><div><span>用時</span><b>' + fmtSec(ms) + '</b></div><div><span>配錯加的時間</span><b>' + fmtSec(my.penalty) + '</b></div></div>' +
        (isNew ? '<p class="best new">' + ic('party') + ' 新紀錄！' + REC_NAME + '：<b>' + fmtSec(rec.ms) + '</b></p>'
          : '<p class="best">' + ic('medal') + ' ' + REC_NAME + '：<b>' + fmtSec(rec.ms) + '</b></p>') +
        '<ul class="wrong-list">' + my.pairs.map(function (w, i) {
          return '<li><button type="button" class="say-word" data-i="' + i + '"><span class="ic-wrap">' + ic('sound') + '</span><b lang="en">' + esc(w.en) + '</b>' + posHtml(w) + '<span class="zh">' + esc(w.zh) + '</span>' + (my.miss[i] ? '<span class="mark again">再看一眼</span>' : '') + '</button></li>';
        }).join('') + '</ul>' +
        '<div class="result-actions"><button type="button" class="big-btn" id="again">' + ic('repeat') + (my.words.length > my.pairs.length ? ' 再玩一次（換其他的字）' : ' 再玩一次') + '</button>' +
        '<button type="button" class="big-btn ghost" id="toSetup">' + ic('books') + ' 回選課</button></div></div>');
      $all('#stage .say-word').forEach(function (b) { b.addEventListener('click', function () { say(my.pairs[+b.getAttribute('data-i')].en); }); });
      $('#again').addEventListener('click', function () { startMatch(my.words); });
      $('#toSetup').addEventListener('click', quit);
    }, 500);
  }

  /* ================= 啟動 ================= */
  function applySound() {
    var b = $('#soundBtn');
    b.innerHTML = ic(vset.sound ? 'sound' : 'mute') + '<span class="lbl">&nbsp;' + (vset.sound ? '音效開' : '音效關') + '</span>';
    b.title = vset.sound ? '音效開' : '音效關';
    b.setAttribute('aria-pressed', String(!!vset.sound));
  }
  function bindPage() {
    $('#quitBtn').addEventListener('click', quit);
    $('#soundBtn').addEventListener('click', function () { vset.sound = !vset.sound; saveSet(); applySound(); if (vset.sound) Snd.play('ok'); });
    // iPhone Safari 不一定遵守 touch-action，另外擋掉兩指縮放
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    // 練習中：頁面不能被滑動推走（可以捲動的區塊除外）
    document.addEventListener('touchmove', function (e) {
      if (!inPractice()) return;
      if (e.target && e.target.closest && e.target.closest('.scrollable')) return;
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    function onMove() { if (unscroll() || inPractice()) fitHeight(); }
    window.addEventListener('scroll', function () { unscroll(); });
    window.addEventListener('resize', onMove);
    if (window.visualViewport) { visualViewport.addEventListener('resize', onMove); visualViewport.addEventListener('scroll', onMove); }
    document.addEventListener('keydown', function (e) {
      if (!run || !inPractice()) return;
      if (run.mode === 'learn' && run.phase === 'quiz' && !run.locked) {
        var n = { '1': 0, '2': 1, '3': 2, '4': 3 }[e.key];
        if (n !== undefined) { var b = $all('#qOpts .opt')[n]; if (b && !b.disabled) answerQuiz(b); }
      } else if (run.mode === 'learn' && run.phase === 'spell' && run.sp && !run.sp.locked && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // 電腦：直接打字母，Backspace 拿掉上一個
        if (/^[a-z]$/i.test(e.key)) {
          var tile = $all('#bank .tile').filter(function (x) { return !x.disabled && x.textContent.toLowerCase() === e.key.toLowerCase(); })[0];
          if (tile) tile.click();
        } else if (e.key === 'Backspace') {
          var filled = $all('#slots .slot.filled');
          if (filled.length) { e.preventDefault(); filled[filled.length - 1].click(); }
        }
      } else if (run.mode === 'cards' && run.deck.length) {
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flipCard(); }
        else if (e.key === 'ArrowRight') cardAnswer(true);
        else if (e.key === 'ArrowLeft') cardAnswer(false);
      }
    });
  }
  function start() {
    state.books.sort(bookOrder);
    var want = (params.get('tab') || '').trim();
    var book = state.books.filter(function (b) { return b.name === want; })[0] ||
      state.books.filter(function (b) { return b.name === lastBookGet(); })[0] ||
      state.books.filter(function (b) { return b.name === CONFIG.DEFAULT_TAB; })[0] || state.books[0];
    selectBook(book);
    var asked = (params.get('lesson') || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
    var wantLesson = book.name === want || !want ? asked.filter(function (l) { return state.lessons.indexOf(l) >= 0; }) : [];
    if (!state.usingSample) {
      // 從朗讀頁（或對戰頁）帶來的冊課：回朗讀頁時回到這裡
      if (want && book.name === want && wantLesson.length && !K.isExamBook(want)) state.origin = { book: want, lesson: wantLesson[0] };
    }
    if (wantLesson.length) state.sel = wantLesson;
    // 今日練習：網址 daily=1、找得到這一冊的這一課（課堂模式、範例單字不用）
    if (params.get('daily') === '1' && DC && !CLASS_MODE && !state.usingSample && book.name === want && wantLesson.length === 1 &&
        startDaily(book, wantLesson[0])) return;
    renderSetup();
    show('setup');
    checkWanted(want);
    // 首頁「課本複習」：打開就指到「今日複習」（要學生自己按，手機的語音才念得出來）
    if (params.get('review') === '1' && !CLASS_MODE && !state.usingSample && !$('#reviewBtn').disabled) {
      showNotice(ic('calendar') + ' 課本複習：按下面的「今日複習」開始，會從整冊挑比較不熟的單字。');
      $('#reviewBtn').classList.add('pulse');
      setTimeout(function () { try { $('#reviewBtn').scrollIntoView({ block: 'center' }); } catch (e) { /* 忽略 */ } }, 50);
    }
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
  function init() {
    detectFlexGap();
    Icons.fill();
    K.showClassBadge();
    K.mountClassToggle($('#classToggleHost'));
    if (LR && LR.ui) { LR.ui.mountTag(document.getElementById('learnerTag')); LR.ui.boot(); }
    applySound();
    bindSetup();
    bindPage();
    setupVoices();
    fitHeight();
    if (rawSheet && !sheetId) { useSample('網址裡的試算表代碼看不懂。'); start(); return; }
    var suffix = CONFIG.WORD_TAB_SUFFIX;
    SheetLoader.load(state.sheetId, {
      cache: 'fast',
      timeoutSeconds: CONFIG.FETCH_TIMEOUT_SECONDS,
      tabNames: CONFIG.TABS.map(function (t) { return t + suffix; }).concat(CONFIG.TABS, [CONFIG.VERSION_TAB, K.EXAM_TAB])
    }).then(function (res) {
      state.versions = SheetLoader.versions(res.tabs);
      var sentences = {};
      res.tabs.forEach(function (t) { if (t.rows && t.rows.length) sentences[t.name] = t.rows; });
      res.tabs.forEach(function (t) {
        if (t.name.slice(-suffix.length) !== suffix || !t.csv) return;
        var words = K.parseWords(t.csv), name = t.name.slice(0, -suffix.length) || t.name;
        if (words.length) state.books.push({ name: name, words: words, sentences: sentences[name] || [] });
      });
      if (!state.books.length) useSample('試算表裡還沒有單字分頁（分頁名稱要像「八上' + suffix + '」，欄位有「課次、編號、單字、詞性、中文、必背、備註」）。');
      start();
    }, function (err) {
      useSample('讀不到試算表：' + esc(SheetLoader.errorMessage(err && err.code)));
      start();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  // 給自動測試用
  window.VocabPractice = {
    _run: function () { return run; }, _state: state, exampleFor: exampleFor, wordRegex: wordRegex, pickPairs: pickPairs, SR_OK: SR_OK
  };
})();
