/* 念給 AI 聽（測試中）：錄一句話 → 轉成 16 kHz WAV → 傳到 functions/api/asr.js（Cloudflare Workers AI 的 Whisper）→ 拿回文字。
 * 只有網站有 /api/asr（Cloudflare Pages）時按鈕才會出現；GitHub Pages 沒有，按鈕不出現，朗讀頁和原本一樣。
 * 不存錄音：錄音只放在記憶體，傳完就丟。這台裝置只記「今天用了幾次」（enReadingPractice.aiAsr.v1），不分學習者。
 * window.AiAsr：probe、record、send、usage、count、markQuota、limitReason、encodeWav、resample（後兩個給測試用） */
(function () {
  'use strict';
  var KEY = 'enReadingPractice.aiAsr.v1';
  var TARGET_RATE = 16000;

  function ymd(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function load() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; }
  }
  function store(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* 存不進去就算了，只是次數 */ } }
  function today() { return window.__AI_TODAY || ymd(); }

  // 今天這台裝置用了幾次
  function usage() { var o = load(); return o.d === today() ? (+o.n || 0) : 0; }
  function count() { var o = load(); var t = today(); if (o.d !== t) { o.d = t; o.n = 0; } o.n = (+o.n || 0) + 1; store(o); return o.n; }
  // 全站的免費額度用完：記到下一次台灣早上 8 點（UTC 0 點）額度重新開始為止
  function markQuota() {
    var now = Date.now(), d = new Date(now);
    var next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
    var o = load(); o.q = next; store(o);
  }
  function limitReason(dailyLimit) {
    var o = load();
    if (o.q && Date.now() < o.q) return 'quota';
    if (dailyLimit > 0 && usage() >= dailyLimit) return 'device';
    return '';
  }

  // 網站有沒有 /api/asr（GitHub Pages 會回 404，就不顯示按鈕）
  var probed = {};
  function probe(url) {
    if (!url || !window.fetch || location.protocol === 'file:') return Promise.resolve(null);
    if (probed[url]) return probed[url];
    var ctl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, 6000);
    probed[url] = fetch(url, { method: 'GET', cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { clearTimeout(t); return j && j.ok && j.service === 'en-asr' ? j : null; })
      .catch(function () { clearTimeout(t); return null; });
    return probed[url];
  }

  // 降成 16 kHz（取平均，順便去掉高頻雜音）
  function resample(buf, from, to) {
    if (from === to) return buf;
    var ratio = from / to, n = Math.floor(buf.length / ratio), out = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      var s = Math.floor(i * ratio), e = Math.min(buf.length, Math.floor((i + 1) * ratio)), sum = 0, c = 0;
      for (var j = s; j < e; j++) { sum += buf[j]; c++; }
      out[i] = c ? sum / c : buf[s] || 0;
    }
    return out;
  }
  function encodeWav(samples, rate) {
    var len = samples.length, buf = new ArrayBuffer(44 + len * 2), dv = new DataView(buf);
    function str(o, s) { for (var i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); }
    str(0, 'RIFF'); dv.setUint32(4, 36 + len * 2, true); str(8, 'WAVE');
    str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, rate, true); dv.setUint32(28, rate * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
    str(36, 'data'); dv.setUint32(40, len * 2, true);
    for (var i = 0; i < len; i++) {
      var v = Math.max(-1, Math.min(1, samples[i]));
      dv.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
    }
    return buf;
  }

  function err(code, cause) { var e = new Error(code); e.code = code; e.cause = cause; return e; }

  /* 錄音：record({ maxSeconds, silenceSeconds, onLevel }) → { stop(), cancel(), done: Promise }
   * done 得到 { wav: Blob, seconds, voiced }（voiced=false 代表幾乎沒有聲音，不用送給 AI）
   * 一定要在按鈕的 click 裡直接呼叫（iPhone 要在按下去的當下開 AudioContext） */
  function record(opts) {
    opts = opts || {};
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw err('unsupported');
    var maxSec = opts.maxSeconds || 12, silenceSec = opts.silenceSeconds || 1.6, quietSec = opts.quietSeconds || 7;
    var ctx = new AC();
    try { if (ctx.resume) ctx.resume(); } catch (e) { /* 忽略 */ }
    var rate = ctx.sampleRate, chunks = [], total = 0, stream = null, src = null, proc = null;
    var floor = -1, first = -1, last = -1, peak = 0, frames = [], ended = false, resolveFn, rejectFn;
    var done = new Promise(function (res, rej) { resolveFn = res; rejectFn = rej; });

    function cleanup() {
      try { if (proc) { proc.onaudioprocess = null; proc.disconnect(); } } catch (e) { /* 忽略 */ }
      try { if (src) src.disconnect(); } catch (e) { /* 忽略 */ }
      if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
      try { if (ctx.close) ctx.close(); } catch (e) { /* 忽略 */ }
    }
    // 背景聲音（最安靜的那一格）的 3 倍算有在說話；背景很吵時最多用 0.05
    function threshold() { return Math.max(0.012, Math.min(0.05, (floor < 0 ? 0 : floor) * 3)); }
    function finish() {
      if (ended) return;
      ended = true;
      cleanup();
      if (!total) { resolveFn({ wav: null, seconds: 0, voiced: false }); return; }
      var all = new Float32Array(total), o = 0;
      chunks.forEach(function (c) { all.set(c, o); o += c.length; });
      chunks = [];
      // 用整段錄音裡最安靜的地方當背景聲音，重新找開始和結束
      var th = threshold();
      first = -1; last = -1; peak = 0;
      frames.forEach(function (f) { if (f.rms > th && f.at >= rate * 0.1) { if (first < 0) first = f.at; last = f.end; if (f.mx > peak) peak = f.mx; } });
      var voiced = first >= 0;
      // 前後只留一點點空白（少送一點，省額度）
      var s = voiced ? Math.max(0, first - Math.round(rate * 0.35)) : 0;
      var e = voiced ? Math.min(total, last + Math.round(rate * 0.5)) : total;
      var part = all.subarray(s, e);
      var out = resample(part, rate, TARGET_RATE);
      // 聲音太小時放大（最多 6 倍），AI 比較聽得清楚
      var gain = peak > 0 ? Math.min(6, 0.9 / peak) : 1;
      if (gain > 1.05) for (var i = 0; i < out.length; i++) out[i] *= gain;
      resolveFn({ wav: new Blob([encodeWav(out, TARGET_RATE)], { type: 'audio/wav' }), seconds: out.length / TARGET_RATE, voiced: voiced });
    }

    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
      .then(function (s) {
        stream = s;
        if (ended) { cleanup(); return; }
        src = ctx.createMediaStreamSource(s);
        proc = ctx.createScriptProcessor(4096, 1, 1);
        proc.onaudioprocess = function (ev) {
          if (ended) return;
          var d = ev.inputBuffer.getChannelData(0), copy = new Float32Array(d.length), sum = 0, mx = 0;
          for (var i = 0; i < d.length; i++) { copy[i] = d[i]; sum += d[i] * d[i]; var a = d[i] < 0 ? -d[i] : d[i]; if (a > mx) mx = a; }
          var rms = Math.sqrt(sum / d.length);
          chunks.push(copy);
          var at = total;
          total += d.length;
          frames.push({ at: at, end: total, rms: rms, mx: mx });
          if (at >= rate * 0.1) floor = floor < 0 ? rms : Math.min(floor, rms);
          if (rms > threshold() && at >= rate * 0.1) { if (first < 0) first = at; last = total; }
          if (opts.onLevel) { try { opts.onLevel(Math.min(1, rms / 0.15)); } catch (e) { /* 忽略 */ } }
          var secs = total / rate;
          if (secs >= maxSec) finish();
          else if (first >= 0 && (total - last) / rate >= silenceSec) finish();     // 念完停一下就自動結束
          else if (first < 0 && secs >= quietSec) finish();                          // 一直沒聲音
        };
        src.connect(proc);
        proc.connect(ctx.destination);   // 有些瀏覽器要接到輸出才會開始處理（輸出是靜音）
      })
      .catch(function (e) { ended = true; cleanup(); rejectFn(err('mic', e)); });

    return {
      stop: finish,
      cancel: function () { if (ended) return; ended = true; cleanup(); rejectFn(err('cancelled')); },
      done: done
    };
  }

  // 傳給 AI；回傳 { text }，失敗時丟出 { code }
  function send(url, wav, timeoutMs, signalCtl) {
    var ctl = signalCtl || (window.AbortController ? new AbortController() : null);
    var timedOut = false;
    var t = setTimeout(function () { timedOut = true; if (ctl) ctl.abort(); }, timeoutMs || 20000);
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'audio/wav' }, body: wav, cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          clearTimeout(t);
          if (r.ok && j && j.ok) return { text: String(j.text || '') };
          var code = (j && j.error) || (r.status === 429 ? 'busy' : 'ai-failed');
          if (code === 'quota') markQuota();
          throw err(code);
        });
      }, function (e) {
        clearTimeout(t);
        throw err(timedOut ? 'timeout' : (e && e.name === 'AbortError' ? 'cancelled' : 'network'), e);
      });
  }

  window.AiAsr = {
    KEY: KEY, probe: probe, record: record, send: send,
    usage: usage, count: count, markQuota: markQuota, limitReason: limitReason,
    encodeWav: encodeWav, resample: resample
  };
})();
