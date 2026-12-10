/* ============================================================
 *  老師專區（一般不需要修改；設定請改 config.js）
 * ============================================================ */
(function () {
  'use strict';

  function $(sel) { return document.querySelector(sel); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  var current = null; // { id, title, tabs }

  /* ---------- 步驟 1：建立副本按鈕 ---------- */
  function renderCopyBox() {
    var url = SheetLoader.copyUrl(CONFIG.TEMPLATE_SHEET);
    $('#copyBox').innerHTML = url
      ? '<a class="big-btn" href="' + esc(url) + '" target="_blank" rel="noopener">📄 建立範本副本</a>' +
        '<span class="hint">按下去後選「建立副本」，副本會存到你的 Google 雲端硬碟。</span>'
      : '<span class="notice-inline">⚠️ 範本試算表還沒設定。你也可以自己新增一份 Google 試算表，照步驟 3 的格式建立分頁和欄位。</span>';
  }

  /* ---------- 步驟 4：讀取試算表 ---------- */
  function lessonCount(rows) {
    var seen = {}, n = 0;
    rows.forEach(function (r) { if (!seen[r.lesson]) { seen[r.lesson] = 1; n++; } });
    return n;
  }

  function showFail(html) {
    $('#checkResult').innerHTML = '<div class="result-box fail">' + html + '</div>';
    $('#linkSection').hidden = true;
  }

  var CAUSES = {
    private: ['<b>還沒開放共用</b>：請照步驟 2，把「一般存取權」改成「知道連結的任何人」。'],
    notfound: ['<b>網址貼錯</b>：請到試算表的網址列，重新複製完整的網址。', '試算表可能已經被刪除。'],
    badid: ['<b>網址貼錯</b>：網址應該長得像 https://docs.google.com/spreadsheets/d/一長串英數字/edit'],
    offline: ['目前沒有網路，請連上網路後再試。'],
    network: ['網路連線有問題，請稍後再試。', '如果用的是學校網路，可能擋住了 Google 試算表，可以改用手機網路試試。'],
    timeout: ['讀取太久沒有回應，可能是網路太慢，請稍後再試。'],
    http: ['Google 試算表暫時無法讀取，請稍後再試。']
  };

  function check() {
    var input = $('#sheetInput').value;
    var id = SheetLoader.extractSheetId(input);
    if (!input.trim()) { showFail('<p>請先貼上試算表的網址。</p>'); return; }
    if (!id) {
      showFail('<p class="big">❌ 看不懂這個網址</p><ul><li>' + CAUSES.badid.join('</li><li>') + '</li></ul>');
      return;
    }
    var btn = $('#checkBtn');
    btn.disabled = true;
    btn.textContent = '⏳ 讀取中…';
    $('#checkResult').innerHTML = '<p class="hint">正在讀取試算表，請稍等…</p>';
    SheetLoader.load(id, { timeoutSeconds: CONFIG.FETCH_TIMEOUT_SECONDS, tabNames: CONFIG.TABS.concat([CONFIG.VERSION_TAB]) })
      .then(function (res) { report(id, res); }, function (err) {
        var causes = CAUSES[err.code] || CAUSES.http;
        showFail('<p class="big">❌ 讀不到這份試算表</p><p>可能的原因：</p><ul><li>' + causes.join('</li><li>') + '</li></ul>');
      })
      .then(function () { btn.disabled = false; btn.textContent = '🔍 讀取試算表'; });
  }

  function report(id, res) {
    var usable = SheetLoader.usableTabs(res.tabs, CONFIG.TABS);
    var notes = [];
    var vers = SheetLoader.versions(res.tabs), hasVerTab = res.tabs.some(function (t) { return t.name === CONFIG.VERSION_TAB && t.csv; });
    if (hasVerTab && !Object.keys(vers).length) notes.push('「' + esc(CONFIG.VERSION_TAB) + '」分頁找不到「冊別」「版本」這兩個欄位，或還沒有填，學生頁面只會顯示冊別。');
    Object.keys(vers).forEach(function (b) {
      if (!usable.some(function (t) { return t.name === b; }) && !res.tabs.some(function (t) { return t.name === b + CONFIG.WORD_TAB_SUFFIX; })) {
        notes.push('「' + esc(CONFIG.VERSION_TAB) + '」填了「' + esc(b) + '」，但試算表裡沒有這一冊的句子或單字分頁（名稱要完全一樣）。');
      }
    });
    res.tabs.forEach(function (t) {
      if (t.name === CONFIG.VERSION_TAB) return;   // 課本版本，不是句子分頁
      if (t.rows.length) {
        if (CONFIG.TABS.indexOf(t.name) < 0) notes.push('分頁「' + esc(t.name) + '」不是標準的冊別名稱（' + esc(CONFIG.TABS.join('、')) + '），學生頁面會照原名顯示，排在最後面。');
      } else if (t.error) {
        notes.push('分頁「' + esc(t.name) + '」讀取失敗，學生頁面不會顯示。');
      } else if (!t.hasHeader) {
        if (CONFIG.TABS.indexOf(t.name) >= 0) notes.push('分頁「' + esc(t.name) + '」的前幾列找不到「英文句子」這個欄位名稱，學生頁面不會顯示。');
      } else if (CONFIG.TABS.indexOf(t.name) >= 0) {
        notes.push('分頁「' + esc(t.name) + '」還沒有句子，學生頁面不會顯示。');
      }
    });
    // 「分段」欄填了，但和英文句子對不起來
    var badSeg = [];
    res.tabs.forEach(function (t) {
      t.rows.forEach(function (r) {
        if (r.seg && Segmenter.segment(r.en, r.seg).customInvalid) badSeg.push(t.name + ' ' + r.lesson + ' 第 ' + r.id + ' 句');
      });
    });
    if (badSeg.length) {
      notes.push('「分段」欄和英文句子對不起來，會改用自動切分：' + esc(badSeg.slice(0, 10).join('、')) + (badSeg.length > 10 ? ' 等 ' + badSeg.length + ' 句' : '') +
        '。請確認「分段」欄只是在英文句子裡加上 /，其他字和標點都一樣。');
    }
    if (res.method === 'name') notes.push('只檢查了名稱是「' + esc(CONFIG.TABS.join('、')) + '」的分頁。');

    if (!usable.length) {
      var found = res.tabs.length ? res.tabs.map(function (t) { return '「' + esc(t.name) + '」'; }).join('、') : '（沒有找到）';
      showFail('<p class="big">❌ 試算表讀得到，但找不到有句子的分頁</p>' +
        '<p>目前的分頁：' + found + '</p><p>可能的原因：</p><ul>' +
        '<li><b>分頁名稱不對</b>：分頁名稱要是「' + esc(CONFIG.TABS.join('、')) + '」其中之一。</li>' +
        '<li><b>欄位名稱不對</b>：第一列要有「課次、編號、分類、英文句子、中文翻譯、小提醒」。</li>' +
        '<li><b>還沒填句子</b>：「課次」和「英文句子」都要填才算一句。</li></ul>' +
        (notes.length ? '<p class="hint">' + notes.join('<br>') + '</p>' : ''));
      return;
    }

    var totalLessons = 0, totalRows = 0;
    var rowsHtml = usable.map(function (t) {
      var l = lessonCount(t.rows);
      totalLessons += l;
      totalRows += t.rows.length;
      return '<tr><td>' + esc(t.name) + '</td><td>' + (vers[t.name] ? esc(SheetLoader.bookLabel(t.name, vers).split('・')[1]) : '<span class="hint">（沒填）</span>') + '</td><td>' + l + ' 課</td><td>' + t.rows.length + ' 句</td></tr>';
    }).join('');
    $('#checkResult').innerHTML =
      '<div class="result-box ok">' +
        '<p class="big">✅ 讀取成功' + (res.title ? '：《' + esc(res.title) + '》' : '') + '</p>' +
        '<p>共 <b>' + usable.length + '</b> 冊、<b>' + totalLessons + '</b> 課、<b>' + totalRows + '</b> 句</p>' +
        '<table class="summary"><thead><tr><th>冊別</th><th>版本</th><th>課數</th><th>句數</th></tr></thead><tbody>' + rowsHtml + '</tbody></table>' +
        (notes.length ? '<p class="hint">ℹ️ ' + notes.join('<br>ℹ️ ') + '</p>' : '') +
      '</div>';

    current = { id: id, title: res.title, tabs: usable };
    var sel = $('#tabSelect');
    var def = usable.some(function (t) { return t.name === CONFIG.DEFAULT_TAB; }) ? CONFIG.DEFAULT_TAB : usable[0].name;
    sel.innerHTML = usable.map(function (t) {
      return '<option value="' + esc(t.name) + '"' + (t.name === def ? ' selected' : '') + '>' + esc(SheetLoader.bookLabel(t.name, vers)) + '</option>';
    }).join('');
    $('#linkSection').hidden = false;
    updateLink();
    updateQuizLink();
    $('#linkSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ---------- 步驟 5：學生網址與 QR Code ---------- */
  function studentUrl() {
    var u = new URL('./', location.href);
    if (current.id !== CONFIG.SHEET_ID) u.searchParams.set('sheet', current.id);
    u.searchParams.set('tab', $('#tabSelect').value);
    return u.toString();
  }

  function updateLink() {
    if (!current) return;
    var url = studentUrl();
    $('#studentUrl').value = url;
    $('#openLink').href = url;
    $('#copyMsg').textContent = '';
    drawQR(url, (current.title ? current.title + '｜' : '') + $('#tabSelect').value);
  }

  function drawQR(url, label) {
    var qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    var n = qr.getModuleCount();
    var cell = Math.max(4, Math.floor(560 / (n + 8)));
    var margin = cell * 4;
    var size = n * cell + margin * 2;
    var labelH = label ? 64 : 0;
    var canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size + labelH;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000';
    for (var r = 0; r < n; r++) {
      for (var c = 0; c < n; c++) {
        if (qr.isDark(r, c)) ctx.fillRect(margin + c * cell, margin + r * cell, cell, cell);
      }
    }
    if (label) {
      ctx.fillStyle = '#1f362d';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var fontSize = 28;
      ctx.font = 'bold ' + fontSize + 'px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
      while (ctx.measureText(label).width > size - 24 && fontSize > 14) {
        fontSize -= 2;
        ctx.font = 'bold ' + fontSize + 'px "PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif';
      }
      ctx.fillText(label, size / 2, size + labelH / 2 - 10);
    }
    var data = canvas.toDataURL('image/png');
    $('#qrImg').src = data;
    $('#qrDownload').href = data;
    $('#qrDownload').setAttribute('download', '學生網址QRCode_' + $('#tabSelect').value + '.png');
  }

  function copyLink() { copyFrom('#studentUrl', '#copyMsg', '✅ 已複製！可以貼到 LINE、Google Classroom 或聯絡簿。'); }

  function copyFrom(inputSel, msgSel, okText) {
    var url = $(inputSel).value;
    function ok() { $(msgSel).textContent = okText; }
    function fallback() {
      var input = $(inputSel);
      input.focus();
      input.select();
      input.setSelectionRange(0, url.length);
      var done = false;
      try { done = document.execCommand('copy'); } catch (e) { done = false; }
      if (done) ok();
      else $(msgSel).textContent = '⚠️ 沒辦法自動複製，請長按上面的網址，手動選取後複製。';
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(ok, fallback);
    } else {
      fallback();
    }
  }

  /* ---------- 單字小考連結（quiz.html） ---------- */
  function quizUrl() {
    var u = new URL('quiz.html', location.href);
    if (current && current.id !== CONFIG.SHEET_ID) u.searchParams.set('sheet', current.id);
    u.searchParams.set('class', $('#qzClass').value.trim() || ((CONFIG.QUIZ_DEFAULT || {}).class || '809'));
    u.searchParams.set('book', $('#qzBook').value);
    u.searchParams.set('mode', $('#qzMode').value);
    u.searchParams.set('end', $('#qzEnd').value);
    return u.toString();
  }
  function updateQuizLink() {
    var url = quizUrl();
    $('#quizUrl').value = url;
    $('#quizOpen').href = url;
    $('#quizCopyMsg').textContent = '';
  }
  function initQuiz() {
    var D = CONFIG.QUIZ_DEFAULT || {};
    $('#qzClass').value = D.class || '';
    $('#qzBook').innerHTML = CONFIG.TABS.map(function (t) {
      return '<option value="' + esc(t) + '"' + (t === (D.book || '八上') ? ' selected' : '') + '>' + esc(t) + '（' + esc(t + (CONFIG.QUIZ_TAB_SUFFIX || '附錄')) + '分頁）</option>';
    }).join('');
    if (D.mode) $('#qzMode').value = D.mode;
    if (D.end) $('#qzEnd').value = D.end;
    ['#qzClass', '#qzBook', '#qzMode', '#qzEnd'].forEach(function (s) {
      $(s).addEventListener('input', updateQuizLink);
      $(s).addEventListener('change', updateQuizLink);
    });
    $('#quizCopyBtn').addEventListener('click', function () {
      copyFrom('#quizUrl', '#quizCopyMsg', '✅ 已複製！可以傳給導師，請他加入書籤。');
    });
    updateQuizLink();
  }

  function init() {
    initQuiz();
    renderCopyBox();
    $('#tabNames').textContent = CONFIG.TABS.join('、');
    $('#checkBtn').addEventListener('click', check);
    $('#sheetInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') check(); });
    $('#tabSelect').addEventListener('change', updateLink);
    $('#copyBtn').addEventListener('click', copyLink);
    var pre = new URLSearchParams(location.search).get('sheet');
    if (pre) {
      $('#sheetInput').value = pre;
      check();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
