/* ============================================================
 *  我的學習紀錄（階段 2a+）：今日英語練習的學習日曆和本月統計
 *  只讀 enReadingPractice.daily.v1（目前學習者的那一份，見 learner.js；規則在 daily-core.js 的 dayView／monthStats），不寫任何紀錄。
 *  只看目前這份試算表（網址的 sheet，沒帶就是預設試算表）；課堂模式不讀個人紀錄。
 * ============================================================ */
(function () {
  'use strict';
  var DC = window.DailyCore;
  var CLASS_MODE = !!(window.WordKit && WordKit.CLASS_MODE);
  var params = new URLSearchParams(location.search);
  var rawSheet = params.get('sheet');
  var sheetId = rawSheet ? (window.SheetLoader ? SheetLoader.extractSheetId(rawSheet) : null) : (window.CONFIG && CONFIG.SHEET_ID);
  var WEEK = ['日', '一', '二', '三', '四', '五', '六'];
  var view = { ym: '', sel: '' };

  function $(s) { return document.querySelector(s); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(n) { return window.Icons ? Icons.svg(n) : ''; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { return window.__DAILY_TODAY || DC.ymd(new Date()); }
  var memLS = { getItem: function () { return null; } };
  function ls() { try { return window.localStorage || memLS; } catch (e) { return memLS; } }
  function load() { try { return DC.load(ls()); } catch (e) { return { v: 1, lessons: {} }; } }
  function prevYm(ym) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1; if (!m) { m = 12; y--; } return y + '-' + pad(m); }
  function nextYm(ym) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7) + 1; if (m > 12) { m = 1; y++; } return y + '-' + pad(m); }
  function ymLabel(ym) { return (+ym.slice(0, 4)) + ' 年 ' + (+ym.slice(5, 7)) + ' 月'; }
  function dateLabel(d) {
    var w = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)).getDay();
    return (+d.slice(5, 7)) + ' 月 ' + (+d.slice(8, 10)) + ' 日（' + WEEK[w] + '）';
  }
  function lessonLabel(l) { var m = /^L(\d+)$/i.exec(l); return m ? '第 ' + m[1] + ' 課' : l; }
  // 紀錄裡的課：「試算表|冊別|課次」
  function scopeParts(sc) { var p = sc.split('|'); return { book: p[1] || '', lesson: p.slice(2).join('|') }; }
  function scopeLabel(sc) { var p = scopeParts(sc); return p.book + ' ' + lessonLabel(p.lesson); }
  function sortScopes(keys) {
    return keys.sort(function (a, b) {
      var x = scopeParts(a), y = scopeParts(b);
      if (x.book !== y.book) return x.book < y.book ? -1 : 1;
      var nx = +(/\d+/.exec(x.lesson) || [0])[0], ny = +(/\d+/.exec(y.lesson) || [0])[0];
      return nx - ny || (x.lesson < y.lesson ? -1 : x.lesson > y.lesson ? 1 : 0);
    });
  }
  // 單字 key＝「英文小寫|中文」
  function wordText(k) { var i = k.indexOf('|'); return i < 0 ? { en: k, zh: '' } : { en: k.slice(0, i), zh: k.slice(i + 1) }; }
  function sentNo(k) { var m = /_(\d+)$/.exec(k); return m ? +m[1] : null; }

  // 返回首頁：帶回原本的試算表、冊別、課次，首頁入口保持打開（home=1）
  function homeUrl(extra) {
    var q = [];
    ['sheet', 'tab', 'lesson'].forEach(function (k) { var v = params.get(k); if (v) q.push(k + '=' + encodeURIComponent(v)); });
    q.push('home=1');
    if (extra) q.push(extra);
    var url = 'index.html?' + q.join('&');
    return window.WordKit && WordKit.link ? WordKit.link(url) : url;
  }

  /* ---------------- 今天 ---------------- */
  function renderToday(store) {
    var t = today(), v = DC.dayView(store, sheetId, t, t), st = DC.dayStatus(v), keys = sortScopes(Object.keys(v));
    var title = { full: '今天完成每日任務了！', part: '今天已經有練習了！', none: '今天還沒開始練習' }[st];
    var msg = { full: '很棒，今天排的單字和句子都練完了。', part: '每練一個字、念一個句子都會記下來，繼續加油！', none: '到首頁按「開始今日練習」，大約 10 分鐘。' }[st];
    var rows = keys.map(function (sc) {
      var e = v[sc];
      return '<li><b>' + esc(scopeLabel(sc)) + '</b><span>單字 ' + e.w.length + (e.wt ? ' / ' + e.wt : '') + '・句子 ' + e.s.length + (e.st ? ' / ' + e.st : '') + '</span>' +
        (e.full ? '<em class="rt-full">' + ic('check') + '完成</em>' : '') + '</li>';
    }).join('');
    $('#recToday').className = 'rec-card rec-today st-' + st;
    $('#recToday').innerHTML = '<h2>' + ic(st === 'full' ? 'party' : st === 'part' ? 'sparkle' : 'calendar') + ' ' + title + '</h2>' +
      '<p class="rt-date">' + esc(dateLabel(t)) + '</p>' +
      (rows ? '<ul class="rt-list">' + rows + '</ul>' : '') +
      '<p class="rt-msg">' + msg + '</p>' +
      (st === 'full' ? '' : '<a class="dc-main rt-go" href="' + esc(homeUrl()) + '">' + ic('next') + (st === 'part' ? '繼續今日練習' : '去今日練習') + '</a>');
  }

  /* ---------------- 月曆和統計 ---------------- */
  function renderMonth(store) {
    var t = today(), ym = view.ym, m = DC.monthStats(store, sheetId, ym, t);
    var y = +ym.slice(0, 4), mo = +ym.slice(5, 7), first = new Date(y, mo - 1, 1).getDay(), n = DC.monthDays(ym);
    $('#recTitle').textContent = ymLabel(ym);
    var h = WEEK.map(function (w) { return '<span class="rc-h" role="columnheader">' + w + '</span>'; }).join('');
    for (var i = 0; i < first; i++) h += '<span class="rc-d empty" aria-hidden="true"></span>';
    for (var d = 1; d <= n; d++) {
      var ds = ym + '-' + pad(d), st = m.days[ds] || 'none', future = ds > t;
      var label = mo + ' 月 ' + d + ' 日：' + (future ? '還沒到' : st === 'full' ? '完成每日任務' : st === 'part' ? '有練習（部分完成）' : '還沒練習');
      h += '<button type="button" class="rc-d ' + (future ? 'future' : st) + (ds === t ? ' today' : '') + (ds === view.sel ? ' sel' : '') + '" data-date="' + ds + '"' +
        (future ? ' disabled' : '') + ' aria-label="' + label + '">' +
        '<i class="rc-n">' + d + '</i>' + (st === 'full' ? ic('check') : st === 'part' ? '<em></em>' : '') + '</button>';
    }
    $('#recGrid').innerHTML = h;
    $('#recStats').innerHTML =
      tile('有學習', m.learn, '天', 'learn') + tile('完成每日任務', m.full, '天', 'full') +
      tile('單字練習', m.w, '個（次）', 'w') + tile('句子朗讀', m.s, '句（次）', 's');
    var since = store.since && /^\d{4}-\d{2}-\d{2}$/.test(store.since) ? store.since : '';
    $('#recPrev').disabled = !since || ym <= since.slice(0, 7);
    $('#recNext').disabled = ym >= t.slice(0, 7);
  }
  function tile(label, n, unit, cls) {
    return '<div class="rs rs-' + cls + '"><span class="rs-l">' + label + '</span><b>' + n + '</b><span class="rs-u">' + unit + '</span></div>';
  }

  /* ---------------- 點日期：當天各課的完成情況 ---------------- */
  function renderDay(store) {
    var box = $('#recDay');
    if (!view.sel) { box.hidden = true; return; }
    var t = today(), v = DC.dayView(store, sheetId, view.sel, t), st = DC.dayStatus(v), keys = sortScopes(Object.keys(v));
    var stText = { full: '完成每日任務', part: '有練習（部分完成）', none: '還沒練習' }[st];
    var body = keys.filter(function (sc) { return v[sc].w.length || v[sc].s.length; }).map(function (sc) {
      var e = v[sc], nos = e.s.map(sentNo).filter(function (x) { return x != null; }).sort(function (a, b) { return a - b; });
      return '<div class="rd-lesson"><h3>' + esc(scopeLabel(sc)) + (e.full ? '<em class="rt-full">' + ic('check') + '完成每日任務</em>' : '') + '</h3>' +
        '<p>' + ic('cards') + '單字：完成 <b>' + e.w.length + '</b> 個' + (e.wt ? '（當天排了 ' + e.wt + ' 個）' : '') + '</p>' +
        (e.w.length ? '<ul class="rd-words">' + e.w.map(function (k) { var x = wordText(k); return '<li><span lang="en">' + esc(x.en) + '</span>' + (x.zh ? '<small>' + esc(x.zh) + '</small>' : '') + '</li>'; }).join('') + '</ul>' : '') +
        '<p>' + ic('mic') + '句子：念完 <b>' + e.s.length + '</b> 句' + (e.st ? '（當天排了 ' + e.st + ' 句）' : '') +
        (nos.length ? '：第 ' + nos.join('、') + ' 句' : '') + '</p></div>';
    }).join('');
    box.hidden = false;
    box.innerHTML = '<div class="rd-head"><h2>' + esc(dateLabel(view.sel)) + '</h2><span class="rd-st st-' + st + '">' + stText + '</span>' +
      '<button type="button" id="recDayClose" class="rd-close" aria-label="關閉"><i>' + ic('close') + '</i></button></div>' +
      (body || '<p class="rd-empty">這一天沒有今日練習的紀錄。</p>');
  }

  function renderSince(store) {
    var s = store.since && /^\d{4}-\d{2}-\d{2}$/.test(store.since) ? store.since : '';
    $('#recSince').innerHTML = s
      ? ic('flag') + ' 紀錄從 <b>' + (+s.slice(0, 4)) + ' 年 ' + (+s.slice(5, 7)) + ' 月 ' + (+s.slice(8, 10)) + ' 日</b>開始（第一次完成今日練習的那天）。更早的練習沒有記在日曆上。'
      : ic('flag') + ' 還沒有紀錄。完成今日英語練習的單字或句子後，就會從那天開始記錄。';
  }

  function render() {
    var store = load();
    renderToday(store);
    renderMonth(store);
    renderDay(store);
    renderSince(store);
  }

  function classView() {
    $('#recMain').innerHTML = '<section class="rec-card rec-class"><h2>' + ic('school') + ' 課堂模式</h2>' +
      '<p>課堂模式是全班一起用的，不顯示個人的學習紀錄。</p>' +
      '<p>要看自己的紀錄，請用自己的手機打開網站。</p>' +
      '<a class="dc-main" href="' + esc(homeUrl()) + '">' + ic('home') + '回首頁</a></section>';
  }

  function init() {
    if (window.Icons) Icons.fill();
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    $('#recBack').href = homeUrl();
    if (window.WordKit && WordKit.showClassBadge) WordKit.showClassBadge();
    // 全站學習者：兩位以上時顯示是誰的紀錄（可以在這裡換人，換了就重新載入這一頁）
    if (window.Learner && Learner.ui && !CLASS_MODE) {
      Learner.ui.setup({ sheetId: sheetId });
      Learner.ui.mountTag(document.getElementById('learnerTag'), { switchable: true });
      Learner.ui.boot();
    }
    var INAPP = /\bLine\/|FBAN|FBAV|FB_IAB|FBIOS|Instagram|MicroMessenger|KAKAOTALK|Threads|Barcelona|TikTok|musical_ly|BytedanceWebview/i;
    if (INAPP.test(navigator.userAgent || '')) $('#inappBar').hidden = false;
    $('#inappClose').addEventListener('click', function () { $('#inappBar').hidden = true; });
    if (CLASS_MODE) { classView(); return; }
    if (!DC || !sheetId) {
      $('#recMain').innerHTML = '<section class="rec-card"><p>網址裡的試算表看不懂，沒辦法顯示紀錄。</p><a class="dc-main" href="index.html">' + ic('home') + '回首頁</a></section>';
      return;
    }
    view.ym = today().slice(0, 7);
    var want = params.get('month');   // 例如 month=2026-11（不能超過這個月）
    if (want && /^\d{4}-\d{2}$/.test(want) && want <= view.ym) view.ym = want;
    $('#recPrev').addEventListener('click', function () { view.ym = prevYm(view.ym); view.sel = ''; render(); });
    $('#recNext').addEventListener('click', function () { if (view.ym < today().slice(0, 7)) { view.ym = nextYm(view.ym); view.sel = ''; render(); } });
    $('#recGrid').addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.rc-d[data-date]');
      if (!b || b.disabled) return;
      view.sel = view.sel === b.getAttribute('data-date') ? '' : b.getAttribute('data-date');
      render();
      if (view.sel) { var box = $('#recDay'); if (box.scrollIntoView) box.scrollIntoView({ block: 'nearest' }); }
    });
    $('#recDay').addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#recDayClose')) { view.sel = ''; render(); } });
    // 另一個分頁練完回來、或從上一頁回來：重新讀紀錄
    document.addEventListener('visibilitychange', function () { if (!document.hidden) render(); });
    window.addEventListener('pageshow', function (e) { if (e.persisted) render(); });
    render();
  }
  window.RecordPage = { render: render, _view: view, sheetId: function () { return sheetId; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
