/* ============================================================
 *  新的練習模式：分段跟讀、句子重組（一般不需要修改）
 *  句子一樣從試算表讀；「分段」欄有填就照著切，沒填就自動切（segmenter.js）
 *  共用功能（念句子、停止、星星…）由 app.js 透過 api 提供
 * ============================================================ */
(function () {
  'use strict';

  var A = null; // app.js 傳進來的共用功能
  var GOOD = ['👍 很好！', '👏 好棒！', '🙌 念得不錯！', '😊 很好喔！'];
  var RETRY = '🙂 再試一次';
  var NEXT_DELAY = 900; // 這一段過了以後，等多久換下一段（毫秒）

  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function $(s, el) { return A.$(s, el); }
  function esc(s) { return A.esc(s); }

  /* ---------------- 共用小工具 ---------------- */
  function headHtml(r, n) {
    var cat = r.cat ? (A.CAT_LABEL[r.cat.toLowerCase()] || r.cat) : '';
    return '<div class="card-head"><span class="num">第 ' + esc(r.id || n + 1) + ' 句</span>' +
      (cat ? '<span class="tag">' + esc(cat) + '</span>' : '') + '<span class="badge"></span></div>';
  }

  function updateStar(card) {
    var done = A.hasStar(card.mode, card.row);
    var b = $('.badge', card.el);
    b.className = 'badge' + (done ? ' star-on' : '');
    b.textContent = done ? '⭐ 完成' : '☆';
    b.setAttribute('aria-label', done ? '已完成' : '還沒完成');
    card.el.classList.toggle('starred', done);
  }

  function earnStar(card) {
    A.setStar(card.mode, card.row);
    updateStar(card);
    var b = $('.badge', card.el);
    b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop');
    A.updateProgress();
  }

  // 溫和的回饋：不顯示分數、不用紅字
  function feedback(card, text, kind) {
    var f = $('.fb', card.el);
    f.textContent = text;
    f.className = 'fb' + (kind ? ' ' + kind : '');
    f.hidden = !text;
  }

  function showMsg(card, text) {
    var m = $('.msg', card.el);
    m.textContent = text;
    m.className = 'msg info';
    m.hidden = false;
    if (A.onTrouble) A.onTrouble(card);
  }
  function clearMsg(card) { $('.msg', card.el).hidden = true; }

  /* ---------------- 播放句子（可標出正在念的那一段） ----------------
   * opts.segs + opts.onSeg：要標段落時給
   * 預設試算表有 MP3 就用 MP3，依播放進度估算正在念哪一段；
   * 沒有 MP3 就用電腦語音一段一段念。 */
  function playSentence(card, btn, opts) {
    opts = opts || {};
    var idle = opts.idle || ['🔊', '聽示範'];
    if (A.state.active && A.state.active.type === 'listen' && A.state.active.card === card && A.state.active.btn === btn) { A.stopAll(); return; }
    A.stopAll();
    clearMsg(card);
    var r = card.row, segs = opts.segs, onSeg = opts.onSeg || function () {};
    var url = A.useAudioFiles() ? A.audioUrl(r) : null;
    var audio = null, fell = false;
    var me = {
      type: 'listen', card: card, btn: btn,
      stop: function () {
        if (audio) { try { audio.pause(); } catch (e) { /* 忽略 */ } audio = null; }
        onSeg(-1);
        if (btn) A.setBtn(btn, idle[0], idle[1]);
      }
    };
    function done() {
      if (A.state.active !== me) return;
      A.state.active = null;
      audio = null;
      onSeg(-1);
      if (btn) A.setBtn(btn, idle[0], idle[1]);
      if (opts.onend) opts.onend();
    }
    function useTTS() {
      if (A.state.active !== me) return;
      audio = null;
      if (!A.HAS_TTS) { done(); showMsg(card, A.MSG.noTTS); return; }
      if (!segs || segs.length < 2) { onSeg(segs ? 0 : -1); A.speak(r.en, A.rateTTS(), done); return; }
      var i = 0;
      (function next() {
        if (A.state.active !== me) return;
        if (i >= segs.length) { done(); return; }
        onSeg(i);
        A.speak(segs[i], A.rateTTS(), function () { i++; next(); });
      })();
    }
    A.state.active = me;
    if (btn) A.setBtn(btn, '⏹️', '停止', true);

    if (!url || A.state.audioExists[url] === false) { useTTS(); return; }

    audio = new Audio(url);
    var rate = A.state.settings.speed === 'slow' ? CONFIG.AUDIO_SLOW_RATE : 1;
    try { audio.preservesPitch = true; audio.webkitPreservesPitch = true; } catch (e) { /* 忽略 */ }
    audio.playbackRate = rate;
    // 依字數比例估算每一段的開始時間
    var bounds = null;
    if (segs && segs.length > 1) {
      var total = 0;
      bounds = segs.map(function (s) { total += s.length + 1; return total; });
      bounds = bounds.map(function (b) { return b / total; });
    }
    function fallback() {
      if (fell || A.state.active !== me) return;
      fell = true;
      A.state.audioExists[url] = false;
      useTTS();
    }
    audio.addEventListener('playing', function () { if (audio) audio.playbackRate = rate; A.state.audioExists[url] = true; });
    audio.addEventListener('timeupdate', function () {
      if (!audio || !bounds || !audio.duration) return;
      var f = audio.currentTime / audio.duration, k = 0;
      while (k < bounds.length - 1 && f > bounds[k]) k++;
      onSeg(k);
    });
    audio.addEventListener('ended', done);
    audio.addEventListener('error', fallback);
    var p = audio.play();
    if (p && p.catch) p.catch(function (err) { if (!err || err.name !== 'AbortError') fallback(); });
  }

  // 只念一小段（電腦語音）
  function speakPiece(card, btn, text, idle, onstart, onend) {
    if (A.state.active && A.state.active.type === 'listen' && A.state.active.card === card && A.state.active.btn === btn) { A.stopAll(); return; }
    A.stopAll();
    clearMsg(card);
    if (!A.HAS_TTS) { showMsg(card, A.MSG.noTTS); return; }
    var me = {
      type: 'listen', card: card, btn: btn,
      stop: function () { if (btn) A.setBtn(btn, idle[0], idle[1]); if (onend) onend(); }
    };
    A.state.active = me;
    if (btn) A.setBtn(btn, '⏹️', '停止', true);
    if (onstart) onstart();
    A.speak(text, A.rateTTS(), function () {
      if (A.state.active !== me) return;
      A.state.active = null;
      me.stop();
    });
  }

  /* ---------------- 語音辨識（用和「朗讀」一樣的比對邏輯） ----------------
   * 達到通過門檻就馬上停止，不用等學生按「念完了」 */
  function listen(card, btn, words, onPass, onFail) {
    if (A.state.active && A.state.active.type === 'rec' && A.state.active.card === card) { A.state.active.finish(); return; }
    A.stopAll();
    clearMsg(card);
    feedback(card, '');
    var SR = A.SR;
    if (!SR) { showMsg(card, A.MSG.unsupported); return; }
    if (!window.isSecureContext && location.hostname !== 'localhost') { showMsg(card, A.MSG.insecure); return; }
    if (navigator.onLine === false) { showMsg(card, A.MSG.offline); return; }

    var live = $('.live', card.el);
    var rec;
    try { rec = new SR(); } catch (e) { showMsg(card, A.MSG.unsupported); return; }
    rec.lang = 'en-US';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 5;

    var finals = [], interim = '', error = null, aborted = false, passed = false, timer = null;
    function reset() {
      clearTimeout(timer);
      A.setBtn(btn, '🎤', '我來念');
      live.hidden = true;
    }
    function check() {
      var list = finals.slice();
      if (interim.trim()) list.push([interim.trim()]);
      if (!list.length) return null;
      return Matcher.bestResult(words, A.buildCandidates(list));
    }
    var me = {
      type: 'rec', card: card,
      stop: function () { aborted = true; try { rec.abort(); } catch (e) { /* 忽略 */ } reset(); },
      finish: function () { try { rec.stop(); } catch (e) { /* 忽略 */ } }
    };
    rec.onresult = function (e) {
      finals = []; interim = '';
      for (var i = 0; i < e.results.length; i++) {
        var res = e.results[i];
        if (res.isFinal) {
          var alts = [];
          for (var j = 0; j < res.length; j++) alts.push(res[j].transcript);
          finals.push(alts);
        } else {
          interim += ' ' + res[0].transcript;
        }
      }
      live.textContent = '👂 聽到：' + (finals.map(function (a) { return a[0]; }).join(' ') + interim).trim();
      var r = check();
      if (r && r.percent >= CONFIG.PASS_THRESHOLD && !passed) { passed = true; me.finish(); }
    };
    rec.onerror = function (e) { error = e.error || 'unknown'; };
    rec.onend = function () {
      if (aborted) return;
      if (A.state.active === me) A.state.active = null;
      reset();
      var r = check();
      if (!r) {
        if (error === 'aborted') return;
        if (!error || error === 'no-speech') { feedback(card, '🤫 沒聽到聲音，' + RETRY.replace('🙂 ', ''), 'retry'); if (A.onTrouble) A.onTrouble(card); }
        else showMsg(card, A.recErrorMsg(error));
        return;
      }
      if (A.onAttempt) A.onAttempt(card, words === card.wholeWords);   // 今日練習：念整句算一次朗讀
      if (passed || r.percent >= CONFIG.PASS_THRESHOLD) onPass(r); else onFail(r);
    };

    A.state.active = me;
    A.setBtn(btn, '⏹️', '念完了', true);
    live.hidden = false;
    live.textContent = '👂 請開始念…';
    try {
      rec.start();
    } catch (err) {
      A.state.active = null;
      reset();
      showMsg(card, '😵 語音辨識啟動失敗，請稍等一下再按一次「我來念」。');
      return;
    }
    timer = setTimeout(function () { me.finish(); }, CONFIG.MAX_LISTEN_SECONDS * 1000);
  }

  /* ================= 分段跟讀 ================= */
  function chunkCard(r, n) {
    var segs = Segmenter.segment(r.en, r.seg).segments;
    var el = document.createElement('article');
    el.className = 'card mode-card chunk-card';
    el.innerHTML = headHtml(r, n) +
      '<p class="chunks" lang="en">' + segs.map(function (s, i) {
        return '<span class="chunk" role="button" tabindex="0" data-i="' + i + '">' + esc(s) + '</span>';
      }).join(' ') + '</p>' +
      (r.zh ? '<p class="zh"><span class="zh-text">' + esc(r.zh) + '</span><button type="button" class="zh-peek">👀 點這裡看中文</button></p>' : '') +
      '<p class="step-label" aria-live="polite"></p>' +
      '<div class="actions two">' +
        '<button type="button" class="btn btn-listen"></button>' +
        '<button type="button" class="btn btn-speak"></button>' +
      '</div>' +
      '<div class="live" hidden aria-live="polite"></div>' +
      '<div class="fb" hidden aria-live="polite"></div>' +
      '<div class="msg" hidden role="alert"></div>' +
      '<div class="sub-actions">' +
        '<button type="button" class="act-small btn-demo"></button>' +
        '<button type="button" class="act-small btn-again" hidden>🔁 再練一次</button>' +
      '</div>';
    var card = {
      mode: 'chunk', row: r, el: el, segs: segs, step: 0, finished: false, recUrl: null,
      chunkEls: A.$all('.chunk', el),
      segWords: segs.map(function (s) { return Matcher.buildWords(s, A.state.names); }),
      wholeWords: Matcher.buildWords(r.en, A.state.names)
    };
    A.setBtn($('.btn-demo', el), '🎧', '聽整句示範');
    chunkStep(card, 0);
    updateStar(card);

    $('.btn-listen', el).addEventListener('click', function () {
      var btn = this;
      if (card.step >= card.segs.length) { playWhole(card, btn, ['🔊', '聽一次']); return; }
      var i = card.step;
      speakPiece(card, btn, card.segs[i], ['🔊', '聽一次'],
        function () { markPlaying(card, i); }, function () { markPlaying(card, -1); });
    });
    $('.btn-speak', el).addEventListener('click', function () {
      var whole = card.step >= card.segs.length;
      listen(card, this, whole ? card.wholeWords : card.segWords[card.step], function () {
        if (whole) {
          card.finished = true;
          feedback(card, '🌟 整句念完了！點亮一顆星！', 'good');
          earnStar(card);
          chunkStep(card, card.segs.length);
          return;
        }
        feedback(card, pick(GOOD), 'good');
        card.chunkEls[card.step].classList.add('passed');
        var at = card.step;
        setTimeout(function () {
          if (card.step !== at || !card.el.isConnected) return;
          feedback(card, '');
          chunkStep(card, at + 1);
        }, NEXT_DELAY);
      }, function () { feedback(card, RETRY, 'retry'); });
    });
    $('.btn-demo', el).addEventListener('click', function () { playWhole(card, this, ['🎧', '聽整句示範']); });
    $('.btn-again', el).addEventListener('click', function () {
      A.stopAll();
      card.finished = false;
      feedback(card, '');
      chunkStep(card, 0);
    });
    el.addEventListener('click', function (e) {
      var c = e.target.closest('.chunk');
      if (c) {
        var i = +c.getAttribute('data-i');
        speakPiece(card, null, card.segs[i], null, function () { markPlaying(card, i); }, function () { markPlaying(card, -1); });
        return;
      }
      if (e.target.closest('.zh-peek')) e.target.closest('.zh').classList.add('peek');
    });
    el.addEventListener('keydown', function (e) {
      var c = e.target.closest && e.target.closest('.chunk');
      if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); c.click(); }
    });
    return card;
  }

  function playWhole(card, btn, idle) {
    playSentence(card, btn, { idle: idle, segs: card.segs, onSeg: function (i) { markPlaying(card, i); } });
  }

  function markPlaying(card, i) {
    card.chunkEls.forEach(function (c, k) { c.classList.toggle('playing', k === i); });
  }

  // 切到第 step 段；step 等於段數時是「最後念整句」
  function chunkStep(card, step) {
    card.step = step;
    var n = card.segs.length, whole = step >= n;
    var box = $('.chunks', card.el);
    box.classList.toggle('focus', !whole);
    card.chunkEls.forEach(function (c, k) {
      c.classList.toggle('now', k === step);
      c.classList.toggle('passed', k < step);
    });
    var label = $('.step-label', card.el);
    if (card.finished) label.innerHTML = '🌟 這一句完成了！';
    else if (whole) label.innerHTML = '🏁 每一段都過了！最後把<b>整句</b>念一次';
    else label.innerHTML = '第 <b>' + (step + 1) + '</b> 段 / 共 ' + n + ' 段' + dots(n, step);
    $('.actions', card.el).hidden = card.finished;
    $('.btn-again', card.el).hidden = !card.finished;
    A.setBtn($('.btn-listen', card.el), '🔊', '聽一次');
    A.setBtn($('.btn-speak', card.el), '🎤', '我來念');
    if (!card.finished) clearMsg(card);
  }

  function dots(n, step) {
    var s = '<span class="dots" aria-hidden="true">';
    for (var i = 0; i < n; i++) s += '<i class="' + (i < step ? 'd-ok' : i === step ? 'd-now' : '') + '"></i>';
    return s + '</span>';
  }

  /* ================= 句子重組 ================= */
  function puzzleCard(r, n) {
    var segs = Segmenter.segment(r.en, r.seg).segments;
    var el = document.createElement('article');
    el.className = 'card mode-card puzzle-card';
    el.innerHTML = headHtml(r, n) +
      '<div class="answer" lang="en" aria-label="答案列"></div>' +
      '<div class="pool" lang="en" aria-label="字卡"></div>' +
      '<div class="fb" hidden aria-live="polite"></div>' +
      '<div class="solved-info" hidden>' +
        (r.zh ? '<p class="zh-reveal">' + esc(r.zh) + '</p>' : '') +
        (r.tip ? '<p class="tip">💡 ' + esc(r.tip) + '</p>' : '') +
      '</div>' +
      '<div class="msg" hidden role="alert"></div>' +
      '<div class="actions two">' +
        '<button type="button" class="btn btn-listen btn-hint"></button>' +
        '<button type="button" class="btn btn-reset"></button>' +
      '</div>';
    var card = { mode: 'puzzle', row: r, el: el, pieces: Segmenter.puzzlePieces(r.en, segs), placed: [], order: null, solved: false, recUrl: null };
    A.setBtn($('.btn-hint', el), '💡', '提示：聽整句');
    A.setBtn($('.btn-reset', el), '🔀', '重新打亂');
    puzzleReset(card);
    updateStar(card);

    $('.btn-hint', el).addEventListener('click', function () { playSentence(card, this, { idle: ['💡', '提示：聽整句'] }); });
    $('.btn-reset', el).addEventListener('click', function () { A.stopAll(); puzzleReset(card); });
    $('.pool', el).addEventListener('click', function (e) {
      var b = e.target.closest('.piece');
      if (!b || card.solved || b.classList.contains('used')) return;
      var k = +b.getAttribute('data-k');
      var want = card.pieces[card.placed.length];
      if (card.pieces[k] === want) {
        card.placed.push(k);
        feedback(card, '');
        drawPuzzle(card);
        if (card.placed.length === card.pieces.length) puzzleSolved(card);
      } else {
        b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
        feedback(card, RETRY, 'retry');
      }
    });
    $('.answer', el).addEventListener('click', function (e) {
      var b = e.target.closest('.piece');
      if (!b || card.solved) return;
      // 退回這一張，以及排在它後面的字卡
      card.placed = card.placed.slice(0, +b.getAttribute('data-p'));
      feedback(card, '');
      drawPuzzle(card);
    });
    return card;
  }

  function puzzleReset(card) {
    card.order = Segmenter.shuffle(card.pieces);
    card.placed = [];
    card.solved = false;
    card.el.classList.remove('solved');
    $('.solved-info', card.el).hidden = true;
    feedback(card, '');
    drawPuzzle(card);
  }

  function drawPuzzle(card) {
    var ans = $('.answer', card.el);
    ans.innerHTML = card.placed.length
      ? card.placed.map(function (k, p) {
          return '<button type="button" class="piece in" data-p="' + p + '" aria-label="退回 ' + esc(card.pieces[k]) + '">' + esc(card.pieces[k]) + '</button>';
        }).join('')
      : '<span class="answer-hint">👇 依照順序點下面的字卡</span>';
    var used = {};
    card.placed.forEach(function (k) { used[k] = 1; });
    $('.pool', card.el).innerHTML = card.order.map(function (k) {
      return '<button type="button" class="piece' + (used[k] ? ' used' : '') + '" data-k="' + k + '"' +
        (used[k] ? ' tabindex="-1" aria-hidden="true"' : '') + '>' + esc(card.pieces[k]) + '</button>';
    }).join('');
  }

  function puzzleSolved(card) {
    card.solved = true;
    card.el.classList.add('solved');
    $('.solved-info', card.el).hidden = false;
    feedback(card, '🎉 排對了！', 'good');
    earnStar(card);
    var hint = $('.btn-hint', card.el);
    playSentence(card, hint, { idle: ['💡', '提示：聽整句'] });
  }

  /* ---------------- 給 app.js 呼叫 ---------------- */
  window.PracticeModes = {
    render: function (mode, rows, list, api) {
      A = api;
      rows.forEach(function (r, n) {
        var card = mode === 'chunk' ? chunkCard(r, n) : puzzleCard(r, n);
        A.state.cards.push(card);
        list.appendChild(card.el);
      });
    }
  };
})();
