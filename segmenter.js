/* ============================================================
 *  句子切分（分段跟讀、句子重組用，一般不需要修改）
 *
 *  - 試算表「分段」欄有填：照 / 切。切出來的字和英文句子不一致時，改用自動切分。
 *  - 自動切分：
 *    1. 先在標點（, . ; : ! ? …）後面切開
 *    2. 超過 6 個字的段落，盡量在介系詞或連接詞前面切開、兩邊差不多長；
 *       不在 a / the / my 等字和介系詞後面切，也不在 of 前面切
 *    3. 只有 1 個字的段落，併到旁邊比較短的段落（不跨過句號、問號、驚嘆號），
 *       併完超過 6 個字就再切一次
 *  - 英文句子本身不會被修改，只是決定在哪裡切。
 * ============================================================ */
(function (root) {
  'use strict';

  var MAX_WORDS = 6;
  var SPLIT_BEFORE = {};
  ['to', 'for', 'at', 'on', 'in', 'with', 'from', 'and', 'but', 'or', 'because', 'when', 'so', 'if',
    'after', 'before', 'while', 'until', 'about', 'into', 'by', 'than', 'during', 'between', 'along', 'across']
    .forEach(function (w) { SPLIT_BEFORE[w] = 1; });
  var ABBR = /^(?:[ap]\.m\.|mr\.|mrs\.|ms\.|dr\.|st\.|u\.s\.|u\.k\.)$/i;

  function words(text) { return String(text || '').trim().split(/\s+/).filter(Boolean); }
  function bare(w) { return w.toLowerCase().replace(/[^a-z']/g, ''); }

  // 這個字後面要不要切（標點）
  function breaksAfter(w, isLast) {
    if (isLast) return false;
    var core = w.replace(/["'’”)\]]+$/, '');
    if (/[,;:!?…]$/.test(core)) return true;
    if (/\.$/.test(core)) return !ABBR.test(core) || /\.\.$/.test(core);
    return false;
  }
  // 這個字是不是一句話的結尾（句號、問號、驚嘆號）
  function endsSentence(w) {
    var core = w.replace(/["'’”)\]]+$/, '');
    return /[.!?…]$/.test(core) && !ABBR.test(core);
  }

  // 這些字後面不要切（a / the / my … 和介系詞要跟著後面的字）
  var GLUE = {};
  ['a', 'an', 'the', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these', 'those',
    'some', 'any', 'very', 'too', 'of', 'around', 'like', 'no', 'every', 'each', 'many', 'much', 'more', 'most']
    .forEach(function (w) { GLUE[w] = 1; });
  for (var k in SPLIT_BEFORE) GLUE[k] = 1;

  function glued(ws, i) { return GLUE[bare(ws[i - 1])] && !/[,;:.!?\u2026]$/.test(ws[i - 1]); }

  // 從哪裡切：先找介系詞、連接詞，在它前面切（兩邊盡量一樣長）；
  // 都沒有的話從中間附近切，但不要切開 a / the 和後面的字，也不要在 of 前面切
  function splitLong(ws) {
    if (ws.length <= MAX_WORDS) return [ws];
    var best = -1, bestScore = Infinity, i, sc;
    for (i = 2; i <= ws.length - 2; i++) {
      if (!SPLIT_BEFORE[bare(ws[i])] || glued(ws, i)) continue;
      sc = Math.max(i, ws.length - i);
      if (sc < bestScore) { bestScore = sc; best = i; }
    }
    if (best < 0) {
      for (i = 2; i <= ws.length - 2; i++) {
        sc = Math.max(i, ws.length - i);
        if (glued(ws, i)) sc += 10;
        if (bare(ws[i]) === 'of') sc += 10;
        if (/ing$/.test(bare(ws[i]))) sc -= 1;
        if (sc < bestScore) { bestScore = sc; best = i; }
      }
    }
    return splitLong(ws.slice(0, best)).concat(splitLong(ws.slice(best)));
  }

  function mergeSingles(chunks) {
    var changed = true;
    while (changed && chunks.length > 1) {
      changed = false;
      for (var i = 0; i < chunks.length; i++) {
        if (chunks[i].length !== 1) continue;
        var prev = chunks[i - 1], next = chunks[i + 1];
        var canPrev = prev && !endsSentence(prev[prev.length - 1]);
        var canNext = next && !endsSentence(chunks[i][0]);
        if (!canPrev && !canNext) { canPrev = !!prev; canNext = !prev && !!next; }
        var toPrev = canPrev && (!canNext || prev.length < next.length);
        if (toPrev) { chunks[i - 1] = prev.concat(chunks[i]); chunks.splice(i, 1); }
        else if (canNext) { chunks[i + 1] = chunks[i].concat(next); chunks.splice(i, 1); }
        else continue;
        changed = true;
        break;
      }
    }
    return chunks;
  }

  function autoSegments(sentence) {
    var ws = words(sentence);
    if (!ws.length) return [];
    var chunks = [], cur = [];
    ws.forEach(function (w, i) {
      cur.push(w);
      if (breaksAfter(w, i === ws.length - 1)) { chunks.push(cur); cur = []; }
    });
    if (cur.length) chunks.push(cur);
    var out = [];
    chunks.forEach(function (c) { out = out.concat(splitLong(c)); });
    // 併完單字後如果超過 6 個字，再切一次（不會切出 1 個字的段落）
    var final = [];
    mergeSingles(out).forEach(function (c) { final = final.concat(splitLong(c)); });
    return final.map(function (c) { return c.join(' '); });
  }

  // 老師在「分段」欄寫的切法；和英文句子對不上就回傳 null
  function customSegments(sentence, segText) {
    if (!segText || segText.indexOf('/') < 0) return null;
    var parts = String(segText).split('/').map(function (p) { return words(p).join(' '); }).filter(Boolean);
    if (parts.join(' ') !== words(sentence).join(' ')) return null;
    return parts;
  }

  // 取得分段結果：{ segments: [...], source: 'custom' | 'auto', customInvalid: 老師有填但對不上 }
  function segment(sentence, segText) {
    var hasCustom = !!(segText && String(segText).trim());
    var custom = hasCustom ? customSegments(sentence, segText) : null;
    return {
      segments: custom || autoSegments(sentence),
      source: custom ? 'custom' : 'auto',
      customInvalid: hasCustom && !custom
    };
  }

  // 句子重組的字卡：6 個字以內用單字，比較長就用分段
  function puzzlePieces(sentence, segments) {
    var ws = words(sentence);
    return ws.length <= MAX_WORDS ? ws : segments.slice();
  }

  // 打亂順序，而且打亂後的文字順序不能剛好是正確答案
  function shuffle(pieces, rand) {
    rand = rand || Math.random;
    var idx = pieces.map(function (_, i) { return i; });
    var same = function (order) { return order.every(function (k, i) { return pieces[k] === pieces[i]; }); };
    if (pieces.length < 2 || same(idx.slice().reverse()) && same(idx.slice(1).concat(idx[0]))) return idx;
    for (var tries = 0; tries < 30; tries++) {
      var a = idx.slice();
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(rand() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      if (!same(a)) return a;
    }
    var rot = idx.slice(1).concat(idx[0]);
    return same(rot) ? idx.slice().reverse() : rot;
  }

  var api = { segment: segment, autoSegments: autoSegments, customSegments: customSegments, puzzlePieces: puzzlePieces, shuffle: shuffle, words: words };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Segmenter = api;
})(typeof window !== 'undefined' ? window : this);
