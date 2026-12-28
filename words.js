/* ============================================================
 *  單字共用程式（一般不需要修改）
 *  單字對戰（battle.html）和單字練習（vocab.html）共用：
 *  讀單字分頁、選項「不能太像」的規則、拼字題挖哪些字母、
 *  念單字（和音效錯開）、熟練度星星、課堂模式。
 * ============================================================ */
var WordKit = (function () {
  'use strict';

  var WCOLS = { lesson: '課次', id: '編號', en: '單字', pos: '詞性', zh: '中文', must: '必背', note: '備註', ex: '例句', exZh: '例句翻譯', noOpt: '不要當選項' };
  var STARS_KEY = 'enReadingPractice.wordStars.v1';   // 熟練度：{ "試算表ID|冊別": { "單字|中文": { s: 0~4, t: 上次練習時間 } } }
  var CLASS_KEY = 'enReadingPractice.class.v1';       // 課堂模式的紀錄：{ battle: { best }, match: { best }, unlocks: {} }
  var MAX_STARS = 4;

  function loadJSON(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v || d; } catch (e) { return d; } }
  function saveJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 存不了就算了 */ } }
  function rand(n) { return Math.floor(Math.random() * n); }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = rand(i + 1), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function naturalSort(a, b) { return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }); }
  function lessonLabel(l) { var m = /^L(\d+)$/i.exec(l); return m ? '第 ' + m[1] + ' 課' : l; }
  function norm(s) { return String(s).trim().toLowerCase(); }

  /* ================= 讀取單字 ================= */
  function isMust(v) {
    v = String(v || '').trim();
    if (!v) return false;
    return !/^(否|不是?|no|n|0|false|x|×|✗|-)$/i.test(v);
  }

  // 把單字分頁的 CSV 轉成單字資料；前 5 列裡一定要有「單字」這個欄位名稱
  function parseWords(csv) {
    var table = SheetLoader.parseCSV(csv || ''), hi = -1, idx = {};
    for (var i = 0; i < Math.min(table.length, 5); i++) {
      if (table[i].some(function (c) { return String(c).trim() === WCOLS.en; })) { hi = i; break; }
    }
    if (hi < 0) return [];
    var head = table[hi].map(function (c) { return String(c).trim(); });
    Object.keys(WCOLS).forEach(function (k) { idx[k] = head.indexOf(WCOLS[k]); });
    var out = [], lastLesson = '';
    table.slice(hi + 1).forEach(function (r, n) {
      function g(k) { return idx[k] >= 0 ? String(r[idx[k]] == null ? '' : r[idx[k]]).trim() : ''; }
      var en = g('en'), zh = g('zh');
      if (!en || !zh) return;
      var lesson = g('lesson') || lastLesson || '全部';   // 課次留白就沿用上一列
      lastLesson = lesson;
      out.push({ lesson: lesson, id: g('id') || String(n + 1), en: en, pos: g('pos'), zh: zh, must: isMust(g('must')), note: g('note'), ex: g('ex'), exZh: g('exZh'), noOpt: g('noOpt') });
    });
    return out;
  }

  // 備註寫「認識字彙」的單字只要認得，不出拼字題
  function recognizeOnly(w) { return /認識字彙/.test(w.note || ''); }
  // 拼字題只挖「連續 3 個以上英文字母」裡的字母（不挖點、撇號、空格，a.m. 這種就不出拼字題）
  function spellSlots(en) {
    var out = [], re = /[a-z]{3,}/gi, m;
    while ((m = re.exec(en))) for (var i = 0; i < m[0].length; i++) out.push(m.index + i);
    return out;
  }
  function spellable(w) { return !recognizeOnly(w) && spellSlots(w.en).length > 0; }
  // 所有英文字母的位置（單字練習的拼字用）
  function letterSlots(en) {
    var out = [];
    for (var i = 0; i < en.length; i++) if (/[a-z]/i.test(en[i])) out.push(i);
    return out;
  }

  /* ================= 選項不能「太像」 ================= */
  // 英文互相包含（worry／worry about、friendly／be friendly to）或中文意思幾乎一樣的單字，不會同時當選項
  function enTokens(s) {
    return norm(s).split(/\s+/).map(function (t) { return t.replace(/^[^a-z]+|[^a-z]+$/g, ''); }).filter(Boolean);
  }
  function tokEq(a, b) { return a === b || a + 's' === b || b + 's' === a || a + 'es' === b || b + 'es' === a; }
  function enContains(a, b) {            // 短的每個字依序出現在長的裡面
    var A = enTokens(a), B = enTokens(b);
    if (!A.length || !B.length) return false;
    if (A.length > B.length) { var t = A; A = B; B = t; }
    var i = 0;
    for (var j = 0; j < B.length && i < A.length; j++) if (tokEq(A[i], B[j])) i++;
    return i === A.length;
  }
  var ZH_FILLER = /一下|一個|[去在的地用對很了著把]/g;
  function zhMeanings(s) {
    var raw = String(s || ''), body = raw.replace(/（[^）]*）|\([^)]*\)/g, '');
    if (!body.trim()) body = raw;
    return body.split(/[；;，,、／\/]/).map(function (m) {
      return m.replace(/……|…|\.{2,}|[\s～~]/g, '');
    }).filter(Boolean);
  }
  function isSubseq(a, b) { var i = 0; for (var j = 0; j < b.length && i < a.length; j++) if (a[i] === b[j]) i++; return i === a.length; }
  var SAME_GROUPS = ((typeof CONFIG !== 'undefined' && CONFIG.BATTLE_SAME_MEANING) || []).map(function (g) {
    return g.map(function (x) { return String(x).replace(/……|…|\s/g, ''); });
  });
  function sameGroup(m, k) {
    return SAME_GROUPS.some(function (g) { return g.indexOf(m) >= 0 && g.indexOf(k) >= 0; });
  }
  // 2＝一定不能同時出現；1＝最好不要（選項不夠時才放寬）；0＝沒問題
  function closeness(a, b) {
    if (norm(a.en) === norm(b.en) || enContains(a.en, b.en)) return 2;
    var level = 0, A = zhMeanings(a.zh), B = zhMeanings(b.zh);
    A.forEach(function (m) {
      B.forEach(function (k) {
        if (m === k || sameGroup(m, k)) { level = 2; return; }
        var cm = m.replace(ZH_FILLER, ''), ck = k.replace(ZH_FILLER, '');
        if (cm && cm === ck) { level = 2; return; }
        var s = cm.length <= ck.length ? cm : ck, l = s === cm ? ck : cm;
        if (s.length >= 2 && isSubseq(s, l)) level = Math.max(level, 1);
      });
    });
    return level;
  }

  // 選項：從 pool 裡優先挑同一課、同詞性的單字，而且彼此不能太像
  function distractors(w, field, n, pool) {
    var seen = {}, out = [], chosen = [w];
    seen[norm(w[field])] = 1;
    var tiers = [
      function (x) { return x.lesson === w.lesson && x.pos && x.pos === w.pos; },
      function (x) { return x.lesson === w.lesson; },
      function (x) { return x.pos && x.pos === w.pos; },
      function () { return true; }
    ];
    // 先挑完全不像的；不夠才放寬「有點像」；單字真的太少才什麼都用
    [1, 2, 3].forEach(function (limit) {
      tiers.forEach(function (t) {
        shuffle(pool.filter(t)).forEach(function (x) {
          if (out.length >= n) return;
          var v = norm(x[field]);
          if (!v || seen[v]) return;
          if (chosen.some(function (c) { return closeness(c, x) >= limit; })) return;
          seen[v] = 1; chosen.push(x); out.push(x[field]);
        });
      });
    });
    return out;
  }

  /* ================= 課堂模式 ================= */
  // 教室共用的大螢幕：不累積個人的熟練度，紀錄改存成「本班紀錄」，和學生自己手機上的分開。
  // 開啟方式：網址 ?class=1（只有這次，連結會一直帶著），或按「課堂模式」開關（這台裝置記住，存在 CLASS_ON_KEY）。
  // 網址 ?class=0 強制關閉，並清掉這台裝置記住的設定。切換只改這個開關，個人紀錄和本班紀錄都不會動。
  var CLASS_ON_KEY = 'enReadingPractice.classMode.v1';
  var CLASS_FROM_URL = false;
  var CLASS_MODE = (function () {
    var v = null;
    try { v = new URLSearchParams(location.search).get('class'); } catch (e) { /* 忽略 */ }
    if (v === '1') { CLASS_FROM_URL = true; return true; }
    if (v === '0') { try { localStorage.removeItem(CLASS_ON_KEY); } catch (e) { /* 忽略 */ } return false; }
    try { return localStorage.getItem(CLASS_ON_KEY) === '1'; } catch (e) { return false; }
  })();

  // 網址用 ?class=1 開的課堂模式：連到其他頁面時加上 class=1，才不會跑回個人模式
  // （用開關開的不用加，這台裝置本來就記住了）
  function link(url) {
    if (!CLASS_MODE || !CLASS_FROM_URL) return url;
    var hash = '', i = url.indexOf('#');
    if (i >= 0) { hash = url.slice(i); url = url.slice(0, i); }
    if (/[?&]class=1(&|$)/.test(url)) return url + hash;
    return url + (url.indexOf('?') >= 0 ? '&' : '?') + 'class=1' + hash;
  }

  function icon(name) { return typeof Icons !== 'undefined' ? Icons.svg(name) + ' ' : ''; }
  function escHtml(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // 頁面內的確認框（不用 alert／confirm）
  function confirmBox(msg, okText, cancelText, onOk) {
    var old = document.getElementById('cmDialog');
    if (old) old.parentNode.removeChild(old);
    var back = document.createElement('div');
    back.id = 'cmDialog';
    back.className = 'cm-dialog';
    back.innerHTML = '<div class="cm-card scrollable" role="dialog" aria-modal="true" aria-labelledby="cmMsg">' +
      '<p id="cmMsg" class="cm-msg">' + icon('school') + escHtml(msg) + '</p>' +
      '<div class="cm-actions"><button type="button" class="cm-btn cm-cancel" id="cmCancel">' + escHtml(cancelText) + '</button>' +
      '<button type="button" class="cm-btn cm-ok" id="cmOk">' + escHtml(okText) + '</button></div></div>';
    var prev = document.activeElement;
    function close() {
      document.removeEventListener('keydown', onKey, true);
      if (back.parentNode) back.parentNode.removeChild(back);
      if (prev && prev.focus) { try { prev.focus(); } catch (e) { /* 忽略 */ } }
    }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    back.addEventListener('click', function (e) { if (e.target === back) close(); });
    document.body.appendChild(back);
    back.querySelector('#cmCancel').addEventListener('click', close);
    back.querySelector('#cmOk').addEventListener('click', function () { close(); onOk(); });
    document.addEventListener('keydown', onKey, true);
    back.querySelector('#cmOk').focus();
  }

  // 切換後重新整理這一頁（網址的 class 參數拿掉，以這台裝置的設定為準）
  function reloadWithout() {
    try {
      var u = new URL(location.href);
      u.searchParams.delete('class');
      location.replace(u.toString());
    } catch (e) { location.reload(); }
  }
  function turnOn() {
    try { localStorage.setItem(CLASS_ON_KEY, '1'); } catch (e) { /* 忽略 */ }
    reloadWithout();
  }
  function turnOff() {
    try { localStorage.removeItem(CLASS_ON_KEY); } catch (e) { /* 忽略 */ }
    reloadWithout();
  }
  var ON_MSG = '這台裝置要切換成課堂模式嗎？課堂模式適合教室大螢幕：不記錄個人熟練度，紀錄是本班共用的。';
  var OFF_MSG = '要關閉課堂模式，恢復成個人模式嗎？（本班紀錄和個人紀錄都會保留）';
  function askOn() { confirmBox(ON_MSG, '切換成課堂模式', '取消', turnOn); }
  function askOff() { confirmBox(OFF_MSG, '關閉課堂模式', '取消', turnOff); }

  // 「課堂模式」開關按鈕，放進 host（選課畫面或頁尾）
  function mountClassToggle(host) {
    if (!host || host.querySelector('.class-toggle')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'class-toggle' + (CLASS_MODE ? ' on' : '');
    b.id = 'classToggle';
    b.setAttribute('aria-pressed', String(CLASS_MODE));
    b.innerHTML = icon('school') + '<span>課堂模式：<b>' + (CLASS_MODE ? '開' : '關') + '</b></span>';
    b.title = CLASS_MODE ? '按一下關閉課堂模式' : '教室大螢幕用：不記錄個人熟練度，紀錄是本班共用的';
    b.addEventListener('click', function () { if (CLASS_MODE) askOff(); else askOn(); });
    host.appendChild(b);
  }

  // 右下角的「課堂模式」小標籤：點了可以關閉課堂模式
  function showClassBadge() {
    if (!CLASS_MODE || document.getElementById('classBadge')) return;
    var b = document.createElement('button');
    b.type = 'button';
    b.id = 'classBadge';
    b.className = 'class-badge';
    b.innerHTML = icon('school') + '課堂模式';
    b.title = '課堂模式：不記錄個人熟練度，紀錄是本班共用的。點一下可以關閉';
    b.setAttribute('aria-label', '課堂模式（點一下可以關閉）');
    b.addEventListener('click', askOff);
    document.body.appendChild(b);
  }

  // 課堂模式的紀錄（本班紀錄、隱藏魔王解鎖等）存在這裡，和個人的分開
  function classStore() {
    var s = loadJSON(CLASS_KEY, {});
    if (!s || typeof s !== 'object') s = {};
    return s;
  }
  function saveClassStore(s) { saveJSON(CLASS_KEY, s); }

  /* ================= 熟練度星星（0～4 顆） ================= */
  function wordKey(w) { return norm(w.en) + '|' + String(w.zh || '').trim(); }
  var Stars = {
    max: MAX_STARS,
    _key: function () { return window.Learner ? Learner.key(STARS_KEY) : STARS_KEY; },   // 全站學習者：各自一份
    _all: function () { var a = loadJSON(this._key(), {}); return a && typeof a === 'object' ? a : {}; },
    get: function (sheetId, book, w) {
      var b = this._all()[sheetId + '|' + book] || {}, r = b[wordKey(w)];
      return r ? r.s || 0 : 0;
    },
    info: function (sheetId, book, w) {
      var b = this._all()[sheetId + '|' + book] || {};
      return b[wordKey(w)] || { s: 0, t: 0 };
    },
    // delta：+1 或 -1；課堂模式不記錄。回傳新的星星數
    add: function (sheetId, book, w, delta) {
      if (CLASS_MODE) return this.get(sheetId, book, w);
      var all = this._all(), k = sheetId + '|' + book;
      var b = all[k] || (all[k] = {}), r = b[wordKey(w)] || { s: 0, t: 0 };
      r.s = Math.max(0, Math.min(MAX_STARS, (r.s || 0) + delta));
      r.t = Date.now();
      b[wordKey(w)] = r;
      saveJSON(this._key(), all);
      return r.s;
    },
    // 平均幾顆星（小數一位）
    avg: function (sheetId, book, words) {
      if (!words.length) return 0;
      var b = this._all()[sheetId + '|' + book] || {}, sum = 0;
      words.forEach(function (w) { var r = b[wordKey(w)]; sum += r ? r.s || 0 : 0; });
      return Math.round(sum / words.length * 10) / 10;
    },
    // 今日複習：星星最少的優先，一樣少就挑最久沒練的
    review: function (sheetId, book, words, n) {
      var b = this._all()[sheetId + '|' + book] || {};
      return shuffle(words).map(function (w) {
        var r = b[wordKey(w)] || { s: 0, t: 0 };
        return { w: w, s: r.s || 0, t: r.t || 0 };
      }).sort(function (a, c) { return a.s - c.s || a.t - c.t; }).slice(0, n).map(function (x) { return x.w; });
    }
  };

  // 星星的圖示：n 顆實心＋(4-n) 顆空心
  function starsHtml(n, cls) {
    var out = '<span class="stars' + (cls ? ' ' + cls : '') + '" aria-label="熟練度 ' + n + ' / ' + MAX_STARS + '">';
    for (var i = 0; i < MAX_STARS; i++) out += Icons.svg(i < Math.round(n) ? 'star' : 'star0');
    return out + '</span>';
  }

  /* ================= 念單字（和音效錯開） ================= */
  // snd 要有 busyMs()、pause()、resume()。
  // 先等音效播完（最多等 0.8 秒），cancel() 之後至少隔 SPEAK_AFTER_CANCEL_MS 再 speak()，避免開頭被吃掉；
  // 念的時候音效暫停，念完（或逾時）再恢復。say 回傳 Promise，念完才 resolve。
  function makeSpeaker(snd, pickVoice) {
    var HAS_TTS = !!window.speechSynthesis && typeof SpeechSynthesisUtterance !== 'undefined';
    var S = { token: 0, timer: 0, guard: 0, done: null };
    function stop() {
      S.token++;
      clearTimeout(S.timer); clearTimeout(S.guard);
      if (HAS_TTS) { try { speechSynthesis.cancel(); } catch (e) { /* 忽略 */ } }
      snd.resume();
      if (S.done) { var d = S.done; S.done = null; d(); }
    }
    function say(text, rate) {
      stop();
      if (!HAS_TTS || !text) return Promise.resolve();
      var my = S.token;
      return new Promise(function (resolve) {
        S.done = resolve;
        var waitMs = Math.max(CONFIG.SPEAK_AFTER_CANCEL_MS || 100, Math.min(800, snd.busyMs()));
        S.timer = setTimeout(function () {
          if (my !== S.token) return;
          snd.pause();
          var u = new SpeechSynthesisUtterance(text), v = pickVoice();
          if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'en-US';
          u.rate = rate || CONFIG.WORD_RATE || 0.8;
          var finish = function () {
            if (my !== S.token) return;
            clearTimeout(S.guard);
            snd.resume();
            if (S.done === resolve) S.done = null;
            resolve();
          };
          u.onend = finish; u.onerror = finish;
          // 有些瀏覽器不會觸發 onend：最多等這麼久就恢復音效
          S.guard = setTimeout(finish, 2500 + text.length * 150);
          try { speechSynthesis.speak(u); } catch (e) { finish(); }
        }, waitMs);
      });
    }
    return { say: say, stop: stop, HAS_TTS: HAS_TTS };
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

  /* ================= 會考單字本 ================= */
  // 「會考單字」分頁也以「單字」結尾，在單字練習、單字對戰會被當成一冊（冊別名稱「會考」），畫面上改叫「會考單字本」
  var EXAM_TAB = (typeof CONFIG !== 'undefined' && CONFIG.EXAM_TAB) || '會考單字';
  var WSUF = (typeof CONFIG !== 'undefined' && CONFIG.WORD_TAB_SUFFIX) || '單字';
  var EXAM_BOOK = EXAM_TAB.slice(-WSUF.length) === WSUF ? EXAM_TAB.slice(0, -WSUF.length) : EXAM_TAB;
  function isExamBook(name) { return name === EXAM_BOOK; }
  function bookLabel(name, versions) { return isExamBook(name) ? '會考單字本' : SheetLoader.bookLabel(name, versions); }

  return {
    EXAM_TAB: EXAM_TAB, EXAM_BOOK: EXAM_BOOK, isExamBook: isExamBook, bookLabel: bookLabel, confirmBox: confirmBox,
    parseWords: parseWords, isMust: isMust, recognizeOnly: recognizeOnly,
    spellSlots: spellSlots, spellable: spellable, letterSlots: letterSlots,
    closeness: closeness, zhMeanings: zhMeanings, distractors: distractors,
    shuffle: shuffle, placer: placer, rand: rand, naturalSort: naturalSort, lessonLabel: lessonLabel, norm: norm,
    loadJSON: loadJSON, saveJSON: saveJSON,
    CLASS_MODE: CLASS_MODE, CLASS_FROM_URL: CLASS_FROM_URL, link: link, showClassBadge: showClassBadge, mountClassToggle: mountClassToggle, askClassOn: askOn, askClassOff: askOff, classStore: classStore, saveClassStore: saveClassStore,
    Stars: Stars, starsHtml: starsHtml, wordKey: wordKey,
    makeSpeaker: makeSpeaker
  };
})();
