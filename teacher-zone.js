/* ============================================================
 *  教師專區（teacher-zone.html）：給學生的連結（朗讀作業／每日練習＋QR Code）、
 *  課堂模式開關、單字小考、用自己的試算表。一般不需要修改。
 * ============================================================ */
(function () {
  'use strict';
  function $(s) { return document.querySelector(s); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var params = new URLSearchParams(location.search);
  var rawSheet = params.get('sheet');
  var sheetId = rawSheet ? SheetLoader.extractSheetId(rawSheet) : CONFIG.SHEET_ID;
  var isDefault = sheetId === CONFIG.SHEET_ID;
  var K = window.WordKit;
  var state = { tabs: [], versions: {} };

  function lessonLabel(l) { var m = /^L(\d+)$/i.exec(l); return m ? '第 ' + m[1] + ' 課' : l; }
  function naturalSort(a, b) { return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }); }
  function sheetQs() { return !isDefault && sheetId ? '?sheet=' + encodeURIComponent(sheetId) : ''; }
  function siteDir() { return location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, ''); }

  // 學生網址：朗讀作業＝?tab=&lesson=（打開直接看整課句子）；每日練習再加 daily=1
  function studentUrl() {
    var u = new URL('./', siteDir());   // 和 teacher.js 的學生網址同樣格式
    if (!isDefault) u.searchParams.set('sheet', sheetId);
    u.searchParams.set('tab', $('#tzBook').value);
    u.searchParams.set('lesson', $('#tzLesson').value);
    if (type() === 'daily') u.searchParams.set('daily', '1');
    return u.toString();
  }
  function type() { var r = document.querySelector('input[name="tzType"]:checked'); return r ? r.value : 'read'; }

  // QR Code（和老師專區 teacher.js 同樣的畫法：下面加一行文字，方便貼在聯絡簿、投影片）
  function drawQR(url, label) {
    var qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    var n = qr.getModuleCount(), cell = Math.max(4, Math.floor(560 / (n + 8))), margin = cell * 4, size = n * cell + margin * 2, labelH = label ? 64 : 0;
    var canvas = document.createElement('canvas');
    canvas.width = size; canvas.height = size + labelH;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.isDark(r, c)) ctx.fillRect(margin + c * cell, margin + r * cell, cell, cell);
    if (label) {
      ctx.fillStyle = '#1f362d'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var fs = 28, font = function () { ctx.font = 'bold ' + fs + 'px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif'; };
      font();
      while (ctx.measureText(label).width > size - 24 && fs > 14) { fs -= 2; font(); }
      ctx.fillText(label, size / 2, size + labelH / 2 - 10);
    }
    return canvas.toDataURL('image/png');
  }

  function update() {
    var url = studentUrl();
    $('#tzUrl').value = url;
    $('#tzOpen').href = url;
    $('#tzCopyMsg').textContent = '';
    var book = $('#tzBook').value, lesson = $('#tzLesson').value;
    var label = SheetLoader.bookLabel(book, state.versions) + ' ' + lessonLabel(lesson) + (type() === 'daily' ? ' 每日練習' : ' 朗讀');
    try {
      var data = drawQR(url, label);
      $('#tzQr').src = data;
      $('#tzQrDl').href = data;
      $('#tzQrDl').setAttribute('download', (type() === 'daily' ? '每日練習' : '朗讀作業') + 'QRCode_' + book + '_' + lesson + '.png');
    } catch (e) { /* QR Code 畫不出來就只給網址 */ }
  }
  function fillLessons() {
    var t = state.tabs.filter(function (x) { return x.name === $('#tzBook').value; })[0];
    var seen = {}, lessons = [];
    (t ? t.rows : []).forEach(function (r) { if (!seen[r.lesson]) { seen[r.lesson] = 1; lessons.push(r.lesson); } });
    lessons.sort(naturalSort);
    $('#tzLesson').innerHTML = lessons.map(function (l) { return '<option value="' + esc(l) + '">' + esc(lessonLabel(l)) + '</option>'; }).join('');
    if (lessons.length) $('#tzLesson').value = lessons[lessons.length - 1];
  }
  function copy() {
    var url = $('#tzUrl').value, msg = $('#tzCopyMsg');
    function ok() { msg.textContent = '已複製！可以貼到 LINE、Google Classroom 或聯絡簿。'; }
    function fallback() {
      var input = $('#tzUrl');
      input.focus(); input.select();
      try { input.setSelectionRange(0, url.length); } catch (e) { /* 忽略 */ }
      var done = false;
      try { done = document.execCommand('copy'); } catch (e) { done = false; }
      if (done) ok(); else msg.textContent = '沒辦法自動複製，請長按上面的網址，手動選取後複製。';
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, fallback);
    else fallback();
  }

  function classState() {
    var on = K && K.CLASS_MODE;
    $('#tzClassState').innerHTML = on
      ? '<b class="tz-on">這台裝置現在是：課堂模式（開）</b>' + (K.CLASS_FROM_URL ? '<br><small>（是網址的 class=1 打開的，只有這次有效）</small>' : '')
      : '<b>這台裝置現在是：一般模式（課堂模式關）</b>';
  }

  function init() {
    if (window.Icons) Icons.fill();
    if (K) { K.showClassBadge(); K.mountClassToggle($('#classToggleHost')); }
    classState();
    $('#quizLink').href = 'quiz.html' + sheetQs();   // 小考的 class 參數是班級，不加課堂模式
    $('#sheetLink').href = 'teacher.html' + sheetQs();
    $('#homeLink').href = 'index.html' + sheetQs();
    if (rawSheet && !sheetId) { $('#tzLoad').textContent = '網址裡的試算表代碼看不懂，請從學生練習頁面的「教師專區」重新進來。'; return; }
    SheetLoader.load(sheetId, {
      cache: 'fallback',
      timeoutSeconds: CONFIG.FETCH_TIMEOUT_SECONDS,
      tabNames: CONFIG.TABS.concat([CONFIG.VERSION_TAB])
    }).then(function (res) {
      state.versions = SheetLoader.versions(res.tabs);
      state.tabs = SheetLoader.usableTabs(res.tabs, CONFIG.TABS);
      if (!isDefault && res.title) $('#tzSub').textContent = '試算表：' + res.title;
      if (!state.tabs.length) { $('#tzLoad').textContent = '試算表裡還沒有句子，所以還不能產生連結。'; return; }
      $('#tzBook').innerHTML = state.tabs.map(function (t) {
        return '<option value="' + esc(t.name) + '">' + esc(SheetLoader.bookLabel(t.name, state.versions)) + '</option>';
      }).join('');
      var want = params.get('tab');
      if (want && state.tabs.some(function (t) { return t.name === want; })) $('#tzBook').value = want;
      fillLessons();
      if (params.get('lesson')) $('#tzLesson').value = params.get('lesson');
      if (!$('#tzLesson').value && $('#tzLesson').options.length) $('#tzLesson').selectedIndex = $('#tzLesson').options.length - 1;
      $('#tzLoad').hidden = true;
      $('#linkForm').hidden = false;
      update();
    }, function (err) {
      $('#tzLoad').textContent = '讀不到試算表：' + SheetLoader.errorMessage(err && err.code) + '（其他功能照常可以用）';
    });
    $('#tzBook').addEventListener('change', function () { fillLessons(); update(); });
    $('#tzLesson').addEventListener('change', update);
    Array.prototype.forEach.call(document.querySelectorAll('input[name="tzType"]'), function (r) { r.addEventListener('change', update); });
    $('#tzCopy').addEventListener('click', copy);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  window.TeacherZone = { studentUrl: studentUrl };
})();
