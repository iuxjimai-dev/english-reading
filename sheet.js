/* ============================================================
 *  讀取 Google 試算表（學生頁面和老師專區共用，一般不需要修改）
 *
 *  做法：
 *  1. 先讀試算表的 htmlview 頁面，取得「檔名」和「所有分頁的名稱、代號（gid）」
 *  2. 再用代號逐一讀取每個分頁的 CSV
 *  注意：用「分頁名稱」讀取時，如果名稱不存在，Google 不會報錯，而是回傳第一個分頁，
 *  所以盡量用代號讀取。萬一 htmlview 的格式改變、找不到分頁清單，才改用名稱讀取，
 *  並和「一定不存在的分頁」的內容比對，排除被 Google 換成第一個分頁的情況。
 * ============================================================ */
var SheetLoader = (function () {
  'use strict';

  var BASE = 'https://docs.google.com/spreadsheets/d/';
  var COLS = { lesson: '課次', id: '編號', cat: '分類', en: '英文句子', zh: '中文翻譯', tip: '小提醒', seg: '分段' }; // 「分段」是選用欄位

  // 從「試算表網址」或「試算表 ID」取出 ID；看不懂就回傳 null
  function extractSheetId(input) {
    var s = String(input || '').trim();
    if (!s) return null;
    var m = /\/spreadsheets\/(?:u\/\d+\/)?d\/([a-zA-Z0-9_-]{20,})/.exec(s);
    if (m) return m[1];
    if (/^[a-zA-Z0-9_-]{20,}$/.test(s)) return s;
    return null;
  }

  function copyUrl(input) {
    var id = extractSheetId(input);
    return id ? BASE + id + '/copy' : '';
  }

  function parseCSV(text) {
    var rows = [], row = [], field = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  // 把 CSV 表格轉成句子資料；前 5 列裡一定要有「英文句子」這個欄位名稱
  function tableToData(table) {
    var idx = {}, hi = -1;
    for (var i = 0; i < Math.min(table.length, 5); i++) {
      if (table[i].some(function (c) { return String(c).trim() === COLS.en; })) { hi = i; break; }
    }
    if (hi < 0) return { rows: [], hasHeader: false };
    var head = table[hi].map(function (c) { return String(c).trim(); });
    Object.keys(COLS).forEach(function (k) { idx[k] = head.indexOf(COLS[k]); });
    var out = [], counter = {};
    table.slice(hi + 1).forEach(function (r) {
      function g(k) { return idx[k] >= 0 ? String(r[idx[k]] || '').trim() : ''; }
      var lesson = g('lesson'), en = g('en');
      if (!lesson || !en) return;
      counter[lesson] = (counter[lesson] || 0) + 1;
      var id = g('id').replace(/\.0+$/, '') || String(counter[lesson]);
      out.push({ lesson: lesson, id: id, cat: g('cat'), en: en, zh: g('zh'), tip: g('tip'), seg: g('seg') });
    });
    return { rows: out, hasHeader: true };
  }

  function makeError(code, status) {
    var e = new Error(code);
    e.code = code;
    e.status = status;
    return e;
  }

  function fetchText(url, ms) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timedOut = false;
    var timer = setTimeout(function () { timedOut = true; if (ctrl) ctrl.abort(); }, ms);
    // redirect: 'manual'：沒有開放共用的試算表會被轉到 Google 登入頁，
    // 登入頁不允許跨網站讀取，所以不跟著轉址，直接當成「沒有開放共用」
    return fetch(url, { cache: 'no-store', credentials: 'omit', redirect: 'manual', signal: ctrl ? ctrl.signal : undefined })
      .then(function (res) {
        if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
          clearTimeout(timer);
          return { status: 401, text: '', redirected: true };
        }
        return res.text().then(function (text) {
          clearTimeout(timer);
          return { status: res.status, text: text };
        });
      }, function () {
        clearTimeout(timer);
        if (timedOut) throw makeError('timeout');
        throw makeError(navigator.onLine === false ? 'offline' : 'network');
      });
  }

  function decodeJsString(s) {
    try { return JSON.parse('"' + s.replace(/\\x([0-9a-fA-F]{2})/g, '\\u00$1') + '"'); } catch (e) { return s; }
  }
  function decodeHtml(s) {
    var t = document.createElement('textarea');
    t.innerHTML = s;
    return t.value;
  }

  function parseHtmlview(html) {
    var tabs = [], seen = {}, m;
    var re = /items\.push\(\{name:\s*"((?:[^"\\]|\\.)*)",\s*pageUrl:\s*"(?:[^"\\]|\\.)*",\s*gid:\s*"(\d+)"/g;
    while ((m = re.exec(html))) {
      if (seen[m[2]]) continue;
      seen[m[2]] = 1;
      tabs.push({ name: decodeJsString(m[1]).trim(), gid: m[2] });
    }
    var t = /<title>([^<]*)<\/title>/i.exec(html);
    var title = t ? decodeHtml(t[1]).replace(/\s+-\s+Google\s+[^-]*$/, '').trim() : '';
    return { title: title, tabs: tabs };
  }

  function csvUrl(id, tab) {
    return BASE + encodeURIComponent(id) + '/gviz/tq?tqx=out:csv' +
      (tab.gid != null ? '&gid=' + encodeURIComponent(tab.gid) : '&sheet=' + encodeURIComponent(tab.name));
  }

  function readTab(id, tab, ms) {
    return fetchText(csvUrl(id, tab), ms).then(function (res) {
      if (res.status === 401 || res.status === 403) throw makeError('private', res.status);
      if (res.status === 404) throw makeError('notfound', res.status);
      if (res.status !== 200 || /^\s*</.test(res.text)) throw makeError('http', res.status);
      var d = tableToData(parseCSV(res.text));
      return { name: tab.name, gid: tab.gid, rows: d.rows, hasHeader: d.hasHeader, csv: res.text };
    });
  }

  // 用分頁名稱讀取（備用方法）
  function probeByName(id, names, ms) {
    var list = [];
    names.forEach(function (n) { n = String(n || '').trim(); if (n && list.indexOf(n) < 0) list.push(n); });
    var sentinel = { name: '__不存在的分頁_' + Math.random().toString(36).slice(2) };
    return Promise.all([readTab(id, sentinel, ms)].concat(list.map(function (n) {
      return readTab(id, { name: n }, ms).catch(function () { return null; });
    }))).then(function (all) {
      // gviz 遇到不存在的名稱會回傳「第一個分頁」，所以和 sentinel 內容相同的，
      // 可能是不存在，也可能就是第一個分頁本身。分不出來，只好猜：
      // 把這份內容給「最前面一個、而且種類和標題列對得上」的名稱（句子／單字／版本設定），其他的當成不存在。
      // 同種類有好幾個候選時，優先選「同一冊的另一種分頁有讀到」的（例如有「八上」就猜「八上單字」）
      var fallbackCsv = all[0].csv, kind = csvKind(fallbackCsv);
      var tabs = all.slice(1).filter(Boolean);
      var found = tabs.filter(function (t) { return t.csv !== fallbackCsv; }).map(function (t) { return bookOf(t.name); });
      var cand = kind ? tabs.filter(function (t) { return t.csv === fallbackCsv && nameKind(t.name) === kind; }) : [];
      var pick = cand.filter(function (t) { return kind !== 'version' && found.indexOf(bookOf(t.name)) >= 0; })[0] || cand[0];
      if (pick) pick.guessed = true;
      return tabs.filter(function (t) { return t.csv !== fallbackCsv || t === pick; });
    });
  }

  // 依標題列判斷分頁種類：sentence（英文句子）、word（單字）、version（冊別＋版本）
  function csvKind(csv) {
    var table = parseCSV(csv || '');
    for (var i = 0; i < Math.min(5, table.length); i++) {
      var head = table[i].map(function (c) { return String(c).trim(); });
      if (head.indexOf('英文句子') >= 0) return 'sentence';
      if (head.indexOf('單字') >= 0) return 'word';
      if (head.indexOf('冊別') >= 0 && head.indexOf('版本') >= 0) return 'version';
    }
    return '';
  }
  function bookOf(name) {
    var suf = (typeof CONFIG !== 'undefined' && CONFIG.WORD_TAB_SUFFIX) || '單字';
    return nameKind(name) === 'word' ? name.slice(0, -suf.length) : name;
  }
  function nameKind(name) {
    var C = typeof CONFIG !== 'undefined' ? CONFIG : {};
    if (name === (C.VERSION_TAB || '版本設定')) return 'version';
    var suf = C.WORD_TAB_SUFFIX || '單字';
    if (name.length > suf.length && name.slice(-suf.length) === suf) return 'word';
    return 'sentence';
  }

  /**
   * 讀取整份試算表。
   * 成功：{ title: 檔名, tabs: [{ name, gid, rows, hasHeader }], method: 'list' | 'name' }
   * 失敗：Promise reject，error.code 是 private / notfound / network / offline / timeout / http
   */
  function load(id, opts) {
    opts = opts || {};
    var ms = (opts.timeoutSeconds || 12) * 1000;
    return fetchText(BASE + encodeURIComponent(id) + '/htmlview', ms)
      .then(function (res) {
        if (res.status === 401 || res.status === 403) throw makeError('private', res.status);
        if (res.status === 404) throw makeError('notfound', res.status);
        if (res.status !== 200) throw makeError('http', res.status);
        return parseHtmlview(res.text);
      })
      .catch(function (err) {
        // htmlview 讀不到但原因不明（例如網路被擋）：改用 CSV 確認試算表的狀態
        if (err.code === 'private' || err.code === 'notfound' || err.code === 'offline') throw err;
        return { title: '', tabs: [], htmlviewError: err };
      })
      .then(function (info) {
        if (info.tabs.length) {
          return Promise.all(info.tabs.map(function (t) {
            return readTab(id, t, ms).catch(function (e) {
              return { name: t.name, gid: t.gid, rows: [], hasHeader: false, error: e.code };
            });
          })).then(function (tabs) {
            var allFailed = tabs.every(function (t) { return t.error; });
            if (allFailed) throw makeError(tabs[0].error || 'http');
            return { title: info.title, tabs: tabs, method: 'list' };
          });
        }
        return probeByName(id, opts.tabNames || [], ms).then(function (tabs) {
          return { title: info.title, tabs: tabs, method: 'name' };
        });
      });
  }

  // 只留下有句子的分頁，並照 order（冊別順序）排列；不在 order 裡的分頁排在後面
  function usableTabs(tabs, order) {
    order = order || [];
    var list = tabs.filter(function (t) { return t.rows && t.rows.length; });
    return list.map(function (t, i) { return { t: t, i: i }; }).sort(function (a, b) {
      var pa = order.indexOf(a.t.name), pb = order.indexOf(b.t.name);
      if (pa < 0) pa = 1000 + a.i;
      if (pb < 0) pb = 1000 + b.i;
      return pa - pb;
    }).map(function (x) { return x.t; });
  }

  // 「版本設定」分頁：欄位「冊別」「版本」（「備註」不用）→ { 七上: '康軒', ... }
  // 沒有這個分頁、欄位對不起來、或讀取失敗，都回傳空的 {}，網站照常只顯示冊別
  function versions(tabs, tabName) {
    tabName = tabName || (typeof CONFIG !== 'undefined' && CONFIG.VERSION_TAB) || '版本設定';
    var out = {};
    var tab = (tabs || []).filter(function (t) { return t && t.name === tabName && t.csv; })[0];
    if (!tab) return out;
    var table = parseCSV(tab.csv), hi = -1, bi = -1, vi = -1;
    for (var i = 0; i < Math.min(5, table.length); i++) {
      var head = table[i].map(function (c) { return String(c).trim(); });
      if (head.indexOf('冊別') >= 0 && head.indexOf('版本') >= 0) { hi = i; bi = head.indexOf('冊別'); vi = head.indexOf('版本'); break; }
    }
    if (hi < 0) return out;
    table.slice(hi + 1).forEach(function (r) {
      var b = String(r[bi] || '').trim(), v = String(r[vi] || '').trim();
      if (b && v && !out[b]) out[b] = v;
    });
    return out;
  }

  // 畫面上顯示的冊別名稱：「七上・康軒版」；沒有填版本就只顯示「七上」
  function bookLabel(name, map) {
    var v = map && map[name];
    if (!v) return name;
    return name + '・' + (/版$/.test(v) ? v : v + '版');
  }

  var MESSAGES = {
    private: '這份試算表還沒有開放共用。請老師打開試算表，點右上角「共用」，把「一般存取權」改成「知道連結的任何人」＋「檢視者」。',
    notfound: '找不到這份試算表，網址可能貼錯了，或試算表已經被刪除。',
    badid: '網址裡的試算表代碼不完整，請重新複製完整的試算表網址。',
    offline: '目前沒有網路，讀不到試算表。請連上網路後重新整理。',
    network: '網路連線有問題，讀不到試算表。請確認網路後重新整理。',
    timeout: '讀取試算表太久沒有回應，可能是網路太慢。請稍後重新整理。',
    http: 'Google 試算表暫時無法讀取，請稍後再試。'
  };
  function errorMessage(code) { return MESSAGES[code] || MESSAGES.http; }

  return {
    extractSheetId: extractSheetId,
    copyUrl: copyUrl,
    load: load,
    usableTabs: usableTabs,
    errorMessage: errorMessage,
    parseCSV: parseCSV,
    tableToData: tableToData,
    parseHtmlview: parseHtmlview,
    versions: versions,
    bookLabel: bookLabel
  };
})();
