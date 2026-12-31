/* ============================================================
 *  全站學習者（家裡共用手機時，每個孩子的紀錄分開；一般不需要修改）
 *
 *  不是帳號、沒有密碼，只是把「這個瀏覽器裡」的紀錄分開存。
 *
 *  名單 localStorage「enReadingPractice.learners.v1」：
 *    { v: 1, last: 上次用的學習者ID, ask: 每次打開先問是誰,
 *      order: [ID…],
 *      list: { ID: { name: 暱稱, created: 日期, exam: 對應的會考學生ID 或 null, archived: 封存日期 } } }
 *
 *  紀錄放哪裡：
 *    - 預設學習者「me」（我的學習）＝原本的 key，完全不動（升級不用搬資料，退回舊版也看得到）。
 *    - 其他人＝原本的 key 加上 ID：enReadingPractice.daily.v1 → enReadingPractice.u.<ID>.daily.v1
 *    各頁讀寫個人紀錄時一律用 Learner.key(原本的 key)。暱稱不是識別碼，改名不影響紀錄。
 *
 *  「現在是誰」：每個分頁打開時決定一次，記在這個分頁的 sessionStorage，之後這一頁的存檔一律寫給他。
 *    另一個分頁換人不影響這個分頁；換人＝重新載入頁面（舊頁面的語音、計時器跟著結束，不會晚一步寫錯人）。
 *    網址不帶學習者（作業連結、轉傳的連結不會指定是誰）。
 * ============================================================ */
(function (root) {
  'use strict';

  var PREFIX = 'enReadingPractice.';
  var KEY = PREFIX + 'learners.v1';
  var BAK_KEY = PREFIX + 'learners.bak.v1';     // 名單壞掉時，原本的內容先備份在這裡（不覆蓋）
  var TAB_KEY = PREFIX + 'learner.tab';         // sessionStorage：這個分頁的學習者
  var PEND_KEY = PREFIX + 'learner.pending';    // sessionStorage：這個分頁剛新增、還沒確認在名單裡的學習者（兩個分頁同時新增時補回）
  var PREFS = PREFIX + 'prefs.v1';              // 個人的「上次用的冊別、課次」
  var EXAM_KEY = PREFIX + 'exam.v1';
  var DAILY_KEY = PREFIX + 'daily.v1';
  var DEF = 'me', DEF_NAME = '我的學習';
  var MAX = 6, NAME_MAX = 12;
  var ID_RE = /^l[a-z0-9]{4,30}$/;
  var U_RE = /^enReadingPractice\.u\.(l[a-z0-9]{4,30})\./;
  // 依學習者分開的紀錄（盤點見 CLAUDE.md「全站學習者」）。enReadingPractice.v1（很舊的朗讀進度）只屬於「我的學習」。
  var PERSONAL = ['v2', 'stars.v1', 'wordStars.v1', 'vocab.v1', 'battle.v1', 'battle.hidden.v1', 'daily.v1', 'prefs.v1', 'grammar.v1', 'verbs.v1']
    .map(function (k) { return PREFIX + k; });

  function memStore() {
    var m = {};
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
      setItem: function (k, v) { m[k] = String(v); },
      removeItem: function (k) { delete m[k]; },
      key: function (i) { return Object.keys(m)[i] || null; },
      get length() { return Object.keys(m).length; }
    };
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymdOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function chars(s) { return Array.from ? Array.from(s) : String(s).split(''); }
  // 暱稱：去掉前後空白、連續空白變一個、拿掉控制字元
  function cleanName(s) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\ufeff]/g, '').replace(/\s+/g, ' ').trim(); }
  function sameName(a, b) { return cleanName(a).toLowerCase() === cleanName(b).toLowerCase(); }
  function parse(raw) { try { return JSON.parse(raw); } catch (e) { return undefined; } }
  function isObj(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }

  function create(env) {
    env = env || {};
    var ls = env.ls || memStore(), ss = env.ss || memStore();
    var classMode = !!env.classMode;
    function today() { return env.today ? env.today() : ymdOf(new Date()); }
    function get(k) { try { return ls.getItem(k); } catch (e) { return null; } }
    function put(k, v) { try { ls.setItem(k, v); return true; } catch (e) { return false; } }

    function fresh() { return { v: 1, last: DEF, ask: false, order: [DEF], list: { me: { name: DEF_NAME, created: today(), exam: null } } }; }
    function fix(d) {
      if (!isObj(d.list[DEF])) d.list[DEF] = { name: DEF_NAME, created: today(), exam: null };
      if (!Array.isArray(d.order)) d.order = [];
      d.order = d.order.filter(function (id, i, a) { return typeof id === 'string' && isObj(d.list[id]) && a.indexOf(id) === i; });
      if (d.order.indexOf(DEF) < 0) d.order.unshift(DEF);
      Object.keys(d.list).forEach(function (id) { if (isObj(d.list[id]) && (id === DEF || ID_RE.test(id)) && d.order.indexOf(id) < 0) d.order.push(id); });
      if (typeof d.last !== 'string') d.last = DEF;
      d.v = d.v || 1;
      return d;
    }
    // 名單：ok／missing（還沒有）／broken（讀不懂：不覆蓋，先備份）
    function read() {
      var raw = get(KEY);
      if (raw == null) return { state: 'missing', data: fresh() };
      var d = parse(raw);
      if (!isObj(d) || !isObj(d.list)) return { state: 'broken', raw: raw, data: fresh() };
      return { state: 'ok', data: fix(d) };
    }
    function backup(raw) { if (raw != null && get(BAK_KEY) == null) put(BAK_KEY, raw); }

    var first = read(), listState = first.state, LIST = first.data;
    if (classMode) { /* 課堂模式：不建名單、不寫任何東西 */ }
    else if (listState === 'missing') listState = put(KEY, JSON.stringify(LIST)) ? 'ok' : 'mem';
    else if (listState === 'broken') backup(first.raw);

    function entry(id) { return isObj(LIST.list[id]) ? LIST.list[id] : null; }
    function validId(id) { return id === DEF || ID_RE.test(String(id)); }
    function isActive(id, d) {
      d = d || LIST;
      var e = isObj(d.list[id]) ? d.list[id] : null;
      return !!e && validId(id) && (id === DEF || !e.archived);
    }
    function ids(d, archived) {
      d = d || LIST;
      return d.order.filter(function (id) { return validId(id) && isObj(d.list[id]) && (archived ? (id !== DEF && !!d.list[id].archived) : isActive(id, d)); });
    }
    function nameOf(id, d) {
      d = d || LIST;
      var e = isObj(d.list[id]) ? d.list[id] : null;
      var n = e ? cleanName(e.name) : '';
      return n || (id === DEF ? DEF_NAME : '學習者');
    }

    // 兩個分頁幾乎同時新增學習者：瀏覽器在分頁之間同步 localStorage 有一點延遲，其中一位可能被另一個分頁的存檔蓋掉。
    // 新增時另外記在這個分頁（sessionStorage），下次這個分頁打開時發現名單裡沒有他，就補回名單（同名加數字、滿了就先封存）。
    (function () {
      if (classMode || listState !== 'ok') return;
      var p = null;
      try { p = parse(ss.getItem(PEND_KEY)); } catch (e) { p = null; }
      if (!isObj(p) || !ID_RE.test(String(p.id))) return;
      if (!isObj(LIST.list[p.id])) {
        update(function (d) {
          if (isObj(d.list[p.id])) return;
          var n = cleanName(p.name) || '學習者', name = n, k = 2;
          while (checkName(d, name) === 'dup' && k < 50) { name = chars(n).slice(0, NAME_MAX - 1 - String(k).length).join('') + '-' + k; k++; }
          if (checkName(d, name)) name = '找回的學習者' + k;
          d.list[p.id] = { name: name, created: p.created || today(), exam: null };
          if (ids(d).length >= MAX) d.list[p.id].archived = today();
          d.order.push(p.id);
        });
      }
      if (isObj(LIST.list[p.id])) { try { ss.removeItem(PEND_KEY); } catch (e) { /* 忽略 */ } }
    })();

    /* ---------- 這個分頁的學習者 ---------- */
    var tabId = null;
    try { tabId = ss.getItem(TAB_KEY); } catch (e) { tabId = null; }
    var hadTab = !!tabId, notice = null, cur;
    if (tabId && isActive(tabId)) cur = tabId;
    else {
      // 這個分頁原本的學習者被封存、或名單裡找不到：先用「我的學習」，並請使用者重新選（不自動寫給別人）
      if (tabId && tabId !== DEF) notice = entry(tabId) ? { kind: 'archived', name: nameOf(tabId) } : { kind: 'missing' };
      cur = !notice && isActive(LIST.last) ? LIST.last : DEF;
    }
    if (!classMode) { try { ss.setItem(TAB_KEY, cur); } catch (e) { /* 忽略 */ } }

    function keyFor(id, base) { return !id || id === DEF ? base : base.replace(/^enReadingPractice\./, PREFIX + 'u.' + id + '.'); }
    function key(base) { return keyFor(cur, base); }

    /* ---------- 改名單：每次都重新讀最新的再改（降低兩個分頁同時改名單時蓋掉的機會） ---------- */
    function update(fn) {
      if (classMode) return { ok: false, why: 'class' };
      var r = read();
      if (r.state === 'broken') backup(r.raw);
      var d = r.data, why = fn(d);
      if (why) return { ok: false, why: why };
      if (!put(KEY, JSON.stringify(d))) return { ok: false, why: 'save' };
      LIST = d; listState = 'ok';
      return { ok: true };
    }
    function checkName(d, name, except) {
      var n = cleanName(name);
      if (!n) return 'empty';
      if (chars(n).length > NAME_MAX) return 'long';
      var dup = Object.keys(d.list).some(function (id) { return id !== except && isObj(d.list[id]) && validId(id) && sameName(nameOf(id, d), n); });
      return dup ? 'dup' : '';
    }
    function newId(d) {
      var id;
      do { id = 'l' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); } while (d.list[id]);
      return id;
    }
    function add(name) {
      var out = null;
      var r = update(function (d) {
        var why = checkName(d, name);
        if (why) return why;
        if (ids(d).length >= MAX) return 'max';
        var id = newId(d);
        d.list[id] = { name: cleanName(name), created: today(), exam: null };
        d.order.push(id);
        out = id;
      });
      if (r.ok) { r.id = out; try { ss.setItem(PEND_KEY, JSON.stringify({ id: out, name: cleanName(name), created: today() })); } catch (e) { /* 忽略 */ } }
      return r;
    }
    function rename(id, name) {
      return update(function (d) {
        if (!isObj(d.list[id]) || !validId(id)) return 'none';
        var why = checkName(d, name, id);
        if (why) return why;
        d.list[id].name = cleanName(name);
      });
    }
    // 封存：不刪任何紀錄，只是不出現在清單；「我的學習」、這個分頁正在用的人不能封存
    function archive(id) {
      return update(function (d) {
        if (id === DEF) return 'default';
        if (id === cur) return 'current';
        if (!isActive(id, d)) return 'none';
        d.list[id].archived = today();
        if (d.last === id) d.last = DEF;
      });
    }
    function restore(id) {
      return update(function (d) {
        if (!isObj(d.list[id]) || !d.list[id].archived) return 'none';
        if (ids(d).length >= MAX) return 'max';
        delete d.list[id].archived;
      });
    }
    function setAsk(on) { return update(function (d) { d.ask = !!on; }); }
    function switchTo(id) {
      if (classMode || !isActive(id)) return false;
      try { ss.setItem(TAB_KEY, id); } catch (e) { /* 忽略 */ }
      update(function (d) { if (isActive(id, d)) d.last = id; });
      return true;
    }

    /* ---------- 會考單字本的對應（一份會考紀錄只能對應一位學習者；只依使用者選擇，不比對名字） ---------- */
    function examOf(id) { var e = entry(id || cur); return e && typeof e.exam === 'string' && e.exam ? e.exam : null; }
    function examOwner(examId, d) {
      d = d || LIST;
      var o = null;
      Object.keys(d.list).forEach(function (id) { if (validId(id) && isObj(d.list[id]) && d.list[id].exam === examId) o = id; });
      return o;
    }
    function linkExam(id, examId) {
      return update(function (d) {
        if (!isObj(d.list[id]) || !validId(id)) return 'none';
        var o = examOwner(examId, d);
        if (o && o !== id) return 'taken';
        if (d.list[id].exam && d.list[id].exam !== examId) return 'has';
        d.list[id].exam = examId;
        // 「我的學習」還是預設名字時，改用這份會考紀錄原本的名字（學生看到熟悉的名字；之後可以再改）
        if (id === DEF && cleanName(d.list[id].name) === DEF_NAME) {
          var es = examStore(), n = es && isObj(es.students[examId]) ? cleanName(es.students[examId].name) : '';
          if (n && !checkName(d, n, DEF)) d.list[id].name = n;
        }
      });
    }
    function unlinkExam(id, examId) {
      return update(function (d) {
        if (!isObj(d.list[id])) return 'none';
        if (examId && d.list[id].exam !== examId) return '';
        d.list[id].exam = null;
      });
    }
    function examStore() { var s = parse(get(EXAM_KEY)); return isObj(s) && isObj(s.students) ? s : null; }
    function examStudents() {
      var s = examStore();
      if (!s) return [];
      return Object.keys(s.students).filter(function (id) { return isObj(s.students[id]); }).map(function (id) {
        var st = s.students[id], days = isObj(st.days) ? st.days : {};
        return {
          id: id, name: cleanName(st.name) || '（沒有名字）', created: st.created || '', last: st.last || '',
          done: Object.keys(days).filter(function (k) { return days[k] && days[k].done; }).length,
          words: isObj(st.w) ? Object.keys(st.w).length : 0,
          owner: examOwner(id)
        };
      });
    }
    // 永久刪除一份「還沒有對應」的會考紀錄（管理畫面要先兩次確認）
    function deleteExam(examId) {
      if (classMode || examOwner(examId)) return false;
      var s = examStore();
      if (!s || !s.students[examId]) return false;
      delete s.students[examId];
      if (s.cur === examId) s.cur = Object.keys(s.students)[0] || null;
      return put(EXAM_KEY, JSON.stringify(s));
    }

    /* ---------- 個人設定（上次用的冊別、課次） ---------- */
    function prefs() { var p = parse(get(key(PREFS))); return isObj(p) ? p : {}; }
    function setPref(field, sub, value) {
      if (classMode) return false;
      var p = prefs();
      if (!isObj(p[field])) p[field] = {};
      p[field][sub] = value;
      return put(key(PREFS), JSON.stringify(p));
    }
    function pref(field, sub) { var p = prefs(); return isObj(p[field]) ? p[field][sub] : undefined; }

    /* ---------- 紀錄檢查、找回 ---------- */
    function count(raw, fn) { var o = parse(raw); if (!isObj(o)) return 0; try { return fn(o) || 0; } catch (e) { return 0; } }
    function size(o) { return isObj(o) ? Object.keys(o).length : 0; }
    function summary(id) {
      var g = function (b) { return get(keyFor(id, b)); };
      return {
        dailyDays: count(g(DAILY_KEY), function (o) { return size(o.days); }),
        dailyLessons: count(g(DAILY_KEY), function (o) { return size(o.lessons); }),
        read: count(g(PREFIX + 'v2'), function (o) { return size(o.best); }),
        modeStars: count(g(PREFIX + 'stars.v1'), function (o) { return size(o.chunk) + size(o.puzzle); }),
        wordStars: count(g(PREFIX + 'wordStars.v1'), function (o) { var n = 0; Object.keys(o).forEach(function (b) { n += size(o[b]); }); return n; }),
        battle: count(g(PREFIX + 'battle.v1'), function (o) { return size(o.best); }),
        badges: count(g(PREFIX + 'battle.hidden.v1'), function (o) { var n = 0; Object.keys(o.books || {}).forEach(function (b) { n += size(o.books[b].badges); }); return n; }),
        match: count(g(PREFIX + 'vocab.v1'), function (o) { return size(o.match && o.match.best); })
      };
    }
    // 有紀錄、但名單裡沒有的學習者（名單壞掉、被清掉時用來找回）
    function orphans() {
      var found = {}, n = 0;
      try { n = ls.length; } catch (e) { n = 0; }
      for (var i = 0; i < n; i++) {
        var k = null;
        try { k = ls.key(i); } catch (e) { k = null; }
        var m = k && U_RE.exec(k);
        if (m && !isObj(LIST.list[m[1]])) found[m[1]] = (found[m[1]] || 0) + 1;
      }
      return Object.keys(found).sort().map(function (id) { return { id: id, keys: found[id] }; });
    }
    function recover(id) {
      return update(function (d) {
        if (!ID_RE.test(id) || isObj(d.list[id])) return 'none';
        var base = '找回的學習者', name = base, i = 1;
        while (checkName(d, name) === 'dup') { i++; name = base + i; }
        d.list[id] = { name: name, created: today(), exam: null };
        if (ids(d).length >= MAX) d.list[id].archived = today();   // 名額滿了就先放在封存裡
        d.order.push(id);
      });
    }
    function monthLearn(id, sheetId, DC) {
      DC = DC || root.DailyCore;
      if (!DC || !sheetId) return null;
      var store = parse(get(keyFor(id, DAILY_KEY)));
      if (!isObj(store) || !isObj(store.lessons)) store = { v: 1, lessons: {} };
      try { var t = today(); return DC.monthStats(store, sheetId, t.slice(0, 7), t).learn; } catch (e) { return null; }
    }

    return {
      KEY: KEY, BAK_KEY: BAK_KEY, TAB_KEY: TAB_KEY, PREFS: PREFS, DEF: DEF, DEF_NAME: DEF_NAME, MAX: MAX, NAME_MAX: NAME_MAX, PERSONAL: PERSONAL,
      classMode: classMode,
      current: function () { return cur; },
      isDefault: function () { return cur === DEF; },
      name: function (id) { return nameOf(id || cur); },
      list: function () { return LIST; },
      state: function () { return listState; },
      ids: function () { return ids(); },
      archivedIds: function () { return ids(null, true); },
      isActive: function (id) { return isActive(id); },
      needAsk: function () { return !classMode && (!!notice || (!hadTab && !!LIST.ask && ids().length >= 2)); },
      notice: function () { return notice; },
      reload: function () { var r = read(); if (r.state === 'ok') LIST = r.data; return LIST; },
      key: key, keyFor: keyFor,
      add: add, rename: rename, archive: archive, restore: restore, setAsk: setAsk, switchTo: switchTo, checkName: function (n, ex) { return checkName(LIST, n, ex); },
      examOf: examOf, examOwner: function (x) { return examOwner(x); }, linkExam: linkExam, unlinkExam: unlinkExam,
      examStudents: examStudents, deleteExam: deleteExam,
      prefs: prefs, pref: pref, setPref: setPref,
      summary: summary, orphans: orphans, recover: recover, monthLearn: monthLearn
    };
  }

  /* ================= 瀏覽器：建立全站的 Learner，加上畫面 ================= */
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    if (typeof module !== 'undefined') module.exports = { create: create, cleanName: cleanName, memStore: memStore };
    return;
  }

  function safeStore(name) {
    try { var s = window[name]; var t = '__lr_test__'; s.setItem(t, '1'); s.removeItem(t); return s; } catch (e) { return null; }
  }
  // 課堂模式的判斷和 words.js 相同（learner.js 比 words.js 先載入，所以這裡自己看一次）
  function classOn() {
    try {
      var v = new URLSearchParams(location.search).get('class');
      if (v === '1') return true;
      if (v === '0') return false;
      return window.localStorage.getItem(PREFIX + 'classMode.v1') === '1';
    } catch (e) { return false; }
  }
  var L = create({
    ls: safeStore('localStorage') || memStore(),
    ss: safeStore('sessionStorage') || memStore(),
    classMode: classOn(),
    today: function () { return window.__DAILY_TODAY || window.__EXAM_TODAY || ymdOf(new Date()); }
  });

  /* ---------------- 畫面 ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ic(n) { return window.Icons ? Icons.svg(n) : ''; }
  function confirmBox(msg, ok, cancel, fn) {
    if (window.WordKit && WordKit.confirmBox) WordKit.confirmBox(msg, ok, cancel, fn);
    else if (window.confirm(msg)) fn();
  }
  var ERR = {
    empty: '請先輸入暱稱。',
    long: '暱稱最多 ' + NAME_MAX + ' 個字。',
    dup: '已經有這個名字了，換一個名字，才分得清楚。',
    max: '一台裝置最多 ' + MAX + ' 位學習者。可以先封存不用的人。',
    save: '沒有存進去（可能是手機空間不夠，或用了私密瀏覽），這次沒有成功。',
    current: '這個分頁正在用這位學習者，請先切換到別人再封存。',
    default: '「我的學習」承接這台裝置原本的紀錄，可以改名，不能封存。',
    taken: '這份會考紀錄已經對應給別人了。',
    has: '這位學習者已經有對應的會考紀錄，要先取消原本的對應。',
    class: '課堂模式不能管理學習者。',
    none: '找不到這位學習者，請重新打開這個畫面。'
  };
  function errText(why) { return ERR[why] || '這次沒有成功，請再試一次。'; }

  var opts = { sheetId: '', onSwitch: null };
  var bars = [], tags = [];
  function sheetId() { return opts.sheetId || (window.CONFIG && CONFIG.SHEET_ID) || ''; }

  function doSwitch(id) {
    if (id === L.current()) { closePanel(); return; }
    if (!L.switchTo(id)) { closePanel(); return; }
    if (opts.onSwitch) opts.onSwitch(id); else location.reload();
  }

  // 首頁的學習者列
  function paintBar(host) {
    if (L.classMode) { host.hidden = true; return; }
    var many = L.ids().length >= 2, warn = L.state() === 'broken' || L.orphans().length > 0;
    host.hidden = false;
    host.classList.toggle('has-many', many);
    host.innerHTML = '<button type="button" class="lr-bar-btn' + (many ? ' many' : '') + '" aria-haspopup="dialog">' +
      ic(many ? 'users' : 'user') +
      '<span class="lr-who"><b class="lr-name">' + esc(L.name()) + '</b>' + (many ? '<small>在練習</small>' : '') + '</span>' +
      '<span class="lr-act' + (warn ? ' warn' : '') + '">' + (warn ? '學習者名單要處理' : many ? '換人' : '家裡有人一起用？') + ic('next') + '</span></button>';
    host.querySelector('button').addEventListener('click', function () { openPanel(); });
  }
  // 各頁標題列的名字（兩位以上學習者才顯示；switchable 才能點開換人）
  function paintTag(t) {
    var host = t.host;
    var show = !L.classMode && (t.always || L.ids().length >= 2);
    host.hidden = !show;
    if (!show) { host.innerHTML = ''; return; }
    var inner = ic('user') + '<span class="lr-tag-name">' + esc(L.name()) + '</span>';
    host.innerHTML = t.switchable ? '<button type="button" class="lr-tag lr-tag-btn" aria-haspopup="dialog" aria-label="目前學習者：' + esc(L.name()) + '，換人">' + inner + '</button>'
      : '<span class="lr-tag" aria-label="目前學習者：' + esc(L.name()) + '">' + inner + '</span>';
    if (t.switchable) host.querySelector('button').addEventListener('click', function () { openPanel(); });
  }
  function repaint() { bars.forEach(paintBar); tags.forEach(paintTag); }

  /* ---------------- 學習者面板 ---------------- */
  var panel = null, forced = false, prevFocus = null, openMore = null;
  function closePanel() {
    if (!panel || forced) return;
    document.removeEventListener('keydown', onKey, true);
    if (panel.parentNode) panel.parentNode.removeChild(panel);
    panel = null; openMore = null;
    document.documentElement.classList.remove('lr-open');
    if (prevFocus && prevFocus.focus) { try { prevFocus.focus(); } catch (e) { /* 忽略 */ } }
  }
  function onKey(e) { if (e.key === 'Escape' && !forced) { e.stopPropagation(); closePanel(); } }

  function rowHtml(id) {
    var isCur = id === L.current(), m = L.monthLearn(id, sheetId());
    var sub = isCur ? '使用中' : '點一下換成他';
    if (m !== null) sub += '・本月學習 ' + m + ' 天';
    var h = '<div class="lr-row' + (isCur ? ' cur' : '') + '">' +
      '<button type="button" class="lr-pick" data-id="' + esc(id) + '"' + (isCur ? ' aria-current="true"' : '') + '>' + ic(isCur ? 'check' : 'user') +
      '<span><b>' + esc(L.name(id)) + '</b><small>' + esc(sub) + '</small></span></button>';
    if (!forced) h += '<button type="button" class="lr-more" data-id="' + esc(id) + '" aria-expanded="' + (openMore === id) + '" aria-label="管理「' + esc(L.name(id)) + '」">' + ic('pencil') + '</button>';
    h += '</div>';
    if (!forced && openMore === id) {
      h += '<div class="lr-edit" data-id="' + esc(id) + '">' +
        '<label class="lr-lbl" for="lrRename">改名字</label>' +
        '<div class="lr-line"><input id="lrRename" class="lr-input" maxlength="' + (NAME_MAX * 2) + '" value="' + esc(L.name(id)) + '" autocomplete="off">' +
        '<button type="button" class="lr-btn lr-rename" data-id="' + esc(id) + '">儲存</button></div>';
      if (id === L.DEF) h += '<p class="lr-note">「我的學習」承接這台裝置原本的紀錄，可以改名，不能封存。</p>';
      else if (isCur) h += '<p class="lr-note">這個分頁正在用這位學習者。要封存，請先切換到別人。</p>';
      else h += '<button type="button" class="lr-btn lr-ghost lr-archive" data-id="' + esc(id) + '">' + ic('archive') + ' 封存（紀錄保留，可以還原）</button>';
      h += '<p class="lr-err" role="alert"></p></div>';
    }
    return h;
  }
  function examHtml() {
    var list = L.examStudents(), cur = L.current(), mine = L.examOf(cur);
    if (!list.length) return '<p class="lr-note">這台裝置還沒有會考單字本紀錄。第一次打開會考單字本時會自動建立。</p>';
    var h = '<p class="lr-note">每一份會考紀錄只能對應一位學習者。取消對應不會刪除紀錄。</p>';
    list.forEach(function (s) {
      var owner = s.owner, info = '最後使用 ' + (s.last || '—') + '・打卡 ' + s.done + ' 天・學過 ' + s.words + ' 個字';
      h += '<div class="lr-exam"><div><b>' + esc(s.name) + '</b><small>' + esc(info) + '</small><small class="lr-own">' +
        (owner ? '對應：' + esc(L.name(owner)) + (L.isActive(owner) ? '' : '（已封存）') : '還沒有對應') + '</small></div><div class="lr-exam-act">';
      if (owner === cur) h += '<button type="button" class="lr-btn lr-ghost lr-unlink" data-x="' + esc(s.id) + '">' + ic('link') + ' 取消對應</button>';
      if (!owner && !mine) h += '<button type="button" class="lr-btn lr-link" data-x="' + esc(s.id) + '">' + ic('link') + ' 設為「' + esc(L.name(cur)) + '」的</button>';
      if (!owner) h += '<button type="button" class="lr-btn lr-ghost lr-delx" data-x="' + esc(s.id) + '" data-n="' + esc(s.name) + '">' + ic('trash') + ' 刪除</button>';
      h += '</div></div>';
    });
    return h;
  }
  function checkHtml() {
    var all = L.ids().concat(L.archivedIds());
    return all.map(function (id) {
      var s = L.summary(id), x = L.examOf(id), xs = null;
      if (x) L.examStudents().forEach(function (e) { if (e.id === x) xs = e; });
      return '<div class="lr-check"><b>' + esc(L.name(id)) + (L.isActive(id) ? '' : '（已封存）') + '</b><ul>' +
        '<li>今日練習紀錄 ' + s.dailyDays + ' 天（' + s.dailyLessons + ' 課）</li>' +
        '<li>單字星星 ' + s.wordStars + ' 個字、朗讀分數 ' + s.read + ' 句、分段跟讀和句子重組 ' + s.modeStars + ' 句</li>' +
        '<li>單字對戰紀錄 ' + s.battle + ' 筆、隱藏魔王徽章 ' + s.badges + ' 個、配對紀錄 ' + s.match + ' 筆</li>' +
        '<li>會考單字本：' + (xs ? esc(xs.name) + '（打卡 ' + xs.done + ' 天、學過 ' + xs.words + ' 個字）' : x ? '原本對應的紀錄已經不在了' : '還沒有對應') + '</li>' +
        '</ul></div>';
    }).join('') + '<p class="lr-note">這裡只顯示、不會改任何紀錄。</p>';
  }
  function recoverHtml() {
    var o = L.orphans(), h = '';
    if (L.state() === 'broken') h += '<p class="lr-warn">學習者名單讀不懂（可能被改壞了），網站先用「我的學習」。原本的名單內容已經另外備份，沒有被蓋掉。</p>';
    if (!o.length) return h + '<p class="lr-note">沒有找到其他學習者的紀錄。</p>';
    h += '<p class="lr-note">下面這些紀錄還在這台裝置，但名單裡沒有。按「找回」會加回名單（名字可以再改），紀錄不會變動。</p>';
    o.forEach(function (x) {
      var s = L.summary(x.id);
      h += '<div class="lr-exam"><div><b>紀錄 ' + esc(x.id.slice(-4)) + '</b><small>今日練習 ' + s.dailyDays + ' 天、單字星星 ' + s.wordStars + ' 個字</small></div>' +
        '<div class="lr-exam-act"><button type="button" class="lr-btn lr-recover" data-id="' + esc(x.id) + '">' + ic('undo') + ' 找回</button></div></div>';
    });
    return h;
  }
  function panelHtml(msg) {
    var act = L.ids(), arc = L.archivedIds(), orph = L.orphans(), broken = L.state() === 'broken';
    var h = '<div class="lr-head"><h2 id="lrTitle">' + ic('users') + (forced ? ' 今天是誰在練習？' : ' 誰在練習？') + '</h2>' +
      (forced ? '' : '<button type="button" class="lr-x" aria-label="關閉">' + ic('close') + '</button>') + '</div>';
    if (msg) h += '<p class="lr-msg" role="status">' + esc(msg) + '</p>';
    if (broken && !forced) h += '<p class="lr-warn">學習者名單有問題，請看下面的「找回學習者」。</p>';
    h += '<div class="lr-list">' + act.map(rowHtml).join('') + '</div>';
    h += '<div class="lr-add"><label class="lr-lbl" for="lrNew">' + ic('plus') + ' 新增學習者</label>' +
      '<div class="lr-line"><input id="lrNew" class="lr-input" maxlength="' + (NAME_MAX * 2) + '" placeholder="暱稱，例如：弟弟" autocomplete="off">' +
      '<button type="button" class="lr-btn lr-addbtn">新增</button></div>' +
      '<p class="lr-note">用暱稱就好，不要用真實姓名。新增的人從空白開始，不會拿到別人的紀錄。最多 ' + MAX + ' 位。</p><p class="lr-err" role="alert" id="lrAddErr"></p></div>';
    if (!forced) {
      if (arc.length) h += '<details class="lr-sec" id="lrArc"><summary>已封存的學習者（' + arc.length + '）</summary>' + arc.map(function (id) {
        return '<div class="lr-exam"><div><b>' + esc(L.name(id)) + '</b><small>封存於 ' + esc(L.list().list[id].archived) + '，紀錄都還在</small></div>' +
          '<div class="lr-exam-act"><button type="button" class="lr-btn lr-restore" data-id="' + esc(id) + '">' + ic('undo') + ' 還原</button></div></div>';
      }).join('') + '<p class="lr-err" role="alert"></p></details>';
      h += '<details class="lr-sec" id="lrExam"><summary>會考單字本紀錄</summary>' + examHtml() + '<p class="lr-err" role="alert"></p></details>';
      h += '<details class="lr-sec" id="lrCheck"><summary>紀錄檢查</summary>' + checkHtml() + '</details>';
      if (broken || orph.length) h += '<details class="lr-sec" id="lrRecover" open><summary>找回學習者</summary>' + recoverHtml() + '<p class="lr-err" role="alert"></p></details>';
      h += '<details class="lr-sec" id="lrAbout"><summary>共用裝置設定和說明</summary>' +
        '<label class="lr-ask"><input type="checkbox" id="lrAsk"' + (L.list().ask ? ' checked' : '') + '> 每次打開網站先問是誰（家裡共用手機時建議打開）</label>' +
        '<ul class="lr-notes">' +
        '<li>學習者只是把紀錄分開，不是帳號，沒有密碼；用這台裝置的人都可以切換。</li>' +
        '<li>紀錄只存在這台裝置的這個瀏覽器。換手機、清除瀏覽資料、用無痕模式，紀錄可能不見。</li>' +
        '<li>LINE、Facebook 裡面打開的網頁，和 Chrome、Safari 是不同的紀錄。請固定用同一個瀏覽器。</li>' +
        '<li>原本的紀錄都在「我的學習」裡。如果之前是兄弟姊妹一起用，舊紀錄沒辦法分開；新增學習者之後的紀錄才會分開。</li>' +
        '<li>這些紀錄是自己練習的參考，不是正式成績或作業繳交證明。</li>' +
        '</ul><p class="lr-err" role="alert"></p></details>';
    }
    return h;
  }
  function errIn(el, why) { var p = el && el.querySelector('.lr-err'); if (p) p.textContent = why ? errText(why) : ''; }
  function render(msg) {
    var sheet = panel.querySelector('.lr-sheet');
    var open = {};
    Array.prototype.forEach.call(sheet.querySelectorAll('details[id]'), function (d) { open[d.id] = d.open; });
    sheet.innerHTML = panelHtml(msg);
    Object.keys(open).forEach(function (id) { var d = sheet.querySelector('#' + id); if (d && open[id]) d.open = true; });
    repaint();
  }
  function openPanel(o) {
    o = o || {};
    if (L.classMode) return;
    if (panel) { forced = false; closePanel(); }
    L.reload();   // 別的分頁可能剛改過名單
    forced = !!o.forced;
    prevFocus = document.activeElement;
    panel = document.createElement('div');
    panel.className = 'lr-back' + (forced ? ' forced' : '');
    panel.id = 'lrPanel';
    panel.innerHTML = '<div class="lr-sheet scrollable" role="dialog" aria-modal="true" aria-labelledby="lrTitle"></div>';
    document.body.appendChild(panel);
    document.documentElement.classList.add('lr-open');
    render(o.message);
    panel.addEventListener('click', onClick);
    panel.addEventListener('change', onChange);
    panel.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      if (e.target.id === 'lrNew') { e.preventDefault(); doAdd(); }
      if (e.target.id === 'lrRename') { e.preventDefault(); var b = panel.querySelector('.lr-rename'); if (b) b.click(); }
    });
    document.addEventListener('keydown', onKey, true);
    var f = panel.querySelector('.lr-pick[aria-current]') || panel.querySelector('.lr-pick');
    if (f) f.focus();
  }
  function doAdd() {
    var inp = panel.querySelector('#lrNew'), r = L.add(inp.value);
    if (!r.ok) { panel.querySelector('#lrAddErr').textContent = errText(r.why); inp.focus(); return; }
    forced = false;
    doSwitch(r.id);   // 新增的人通常就是接下來要練習的人
  }
  function onChange(e) {
    if (e.target.id === 'lrAsk') {
      var r = L.setAsk(e.target.checked);
      if (!r.ok) { e.target.checked = !e.target.checked; errIn(panel.querySelector('#lrAbout'), r.why); }
    }
  }
  function onClick(e) {
    if (e.target === panel) { closePanel(); return; }
    var b = e.target.closest ? e.target.closest('button') : null;
    if (!b) return;
    var id = b.getAttribute('data-id'), x = b.getAttribute('data-x');
    if (b.classList.contains('lr-x')) closePanel();
    else if (b.classList.contains('lr-pick')) { forced = false; doSwitch(id); }
    else if (b.classList.contains('lr-addbtn')) doAdd();
    else if (b.classList.contains('lr-more')) { openMore = openMore === id ? null : id; render(); var i = panel.querySelector('#lrRename'); if (i) i.focus(); }
    else if (b.classList.contains('lr-rename')) {
      var r = L.rename(id, panel.querySelector('#lrRename').value);
      if (!r.ok) { errIn(b.closest('.lr-edit'), r.why); return; }
      openMore = null; render('已經改好名字了。');
    } else if (b.classList.contains('lr-archive')) {
      confirmBox('要封存「' + L.name(id) + '」嗎？封存後不會出現在清單，紀錄都還在，隨時可以在「已封存的學習者」還原。', '封存', '取消', function () {
        var r2 = L.archive(id);
        if (!r2.ok) { errIn(panel.querySelector('.lr-edit'), r2.why); return; }
        openMore = null; render('「' + L.name(id) + '」已經封存，紀錄都還在。');
      });
    } else if (b.classList.contains('lr-restore')) {
      var r3 = L.restore(id);
      if (!r3.ok) { errIn(panel.querySelector('#lrArc'), r3.why); return; }
      render('「' + L.name(id) + '」已經還原。');
    } else if (b.classList.contains('lr-link')) {
      var cur = L.current();
      confirmBox('要把這份會考單字本紀錄設為「' + L.name(cur) + '」的嗎？之後用「' + L.name(cur) + '」打開會考單字本，就會接著這份紀錄練習。', '設為我的', '取消', function () {
        var r4 = L.linkExam(cur, x);
        if (!r4.ok) { errIn(panel.querySelector('#lrExam'), r4.why); return; }
        render('已經對應好了。');
      });
    } else if (b.classList.contains('lr-unlink')) {
      confirmBox('要取消對應嗎？這份會考單字本紀錄不會刪除，之後可以再對應回來。', '取消對應', '先不要', function () {
        var r5 = L.unlinkExam(L.current(), x);
        if (!r5.ok) { errIn(panel.querySelector('#lrExam'), r5.why); return; }
        render('已經取消對應，紀錄還在。');
      });
    } else if (b.classList.contains('lr-delx')) {
      var n = b.getAttribute('data-n');
      confirmBox('要永久刪除「' + n + '」的會考單字本紀錄嗎？單字盒子、打卡、統計都會不見，不能復原。', '我確定要刪除', '取消', function () {
        confirmBox('再確認一次：真的要永久刪除「' + n + '」的會考單字本紀錄嗎？', '永久刪除', '不要刪', function () {
          var ok = L.deleteExam(x);
          render(ok ? '已經刪除。' : '這份紀錄已經對應給學習者，或已經不存在，沒有刪除。');
        });
      });
    } else if (b.classList.contains('lr-recover')) {
      var r6 = L.recover(id);
      if (!r6.ok) { errIn(panel.querySelector('#lrRecover'), r6.why); return; }
      render('已經找回，可以改名字。');
    }
  }

  // 返回快取：瀏覽器按「上一頁」可能直接還原舊頁面（記憶體裡是當時的學習者）。
  // 這個分頁的學習者已經換人時，重新載入，避免把練習寫給原本的人。
  window.addEventListener('pageshow', function (e) {
    if (!e.persisted || L.classMode) return;
    var t = null;
    try { t = window.sessionStorage.getItem(TAB_KEY); } catch (x) { t = null; }
    if (t && t !== L.current()) location.reload();
  });

  L.ui = {
    // opts：{ sheetId, onSwitch(id) }（onSwitch 沒給就重新載入這一頁）
    setup: function (o) { Object.keys(o || {}).forEach(function (k) { opts[k] = o[k]; }); },
    mountBar: function (host) { if (!host) return; bars.push(host); paintBar(host); },
    mountTag: function (host, o) { if (!host) return; var t = { host: host, switchable: !!(o && o.switchable), always: !!(o && o.always) }; tags.push(t); paintTag(t); },
    open: function (o) { openPanel(o); },
    close: closePanel,
    // 每頁一開始呼叫：要先問是誰（設定了每次問、或這個分頁原本的人被封存）時，先跳出選人畫面
    boot: function () {
      if (L.classMode || !L.needAsk()) return false;
      var n = L.notice();
      openPanel({ forced: true, message: n ? (n.kind === 'archived' ? '「' + n.name + '」已經封存了，請選擇現在是誰在練習。' : '找不到這個分頁原本的學習者，請選擇現在是誰在練習。') : '' });
      return true;
    },
    isOpen: function () { return !!panel; },
    repaint: repaint
  };
  root.Learner = L;
})(typeof window !== 'undefined' ? window : this);
