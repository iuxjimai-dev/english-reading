/* ============================================================
 *  句子切分（分段跟讀、句子重組用，一般不需要修改）
 *
 *  - 試算表「分段」欄有填：照 / 切。切出來的字和英文句子不一致時，改用自動切分。
 *  - 自動切分：
 *    1. 先在標點（, . ; : ! ? …）後面切開
 *    2. 超過 6 個字的段落，在所有切法裡挑最自然的一組：盡量在介系詞或連接詞前面切開；
 *       不在 a / the / my 等字和介系詞後面切，也不在 of 前面切
 *    3. 不切開「固定搭配」（PHRASES，例如 pay for、have to、in front of）
 *       和「主詞片語」（例如 the vendors along the railway are… 的主詞）
 *    4. 只有 1 個字的段落，併到旁邊比較短的段落（不跨過句號、問號、驚嘆號），
 *       併完超過 6 個字就再切一次
 *  - 英文句子本身不會被修改，只是決定在哪裡切。
 * ============================================================ */
(function (root) {
  'use strict';

  var MAX_WORDS = 6;
  function set(list) { var o = {}; list.forEach(function (w) { o[w] = 1; }); return o; }

  var PREPS = ['to', 'for', 'at', 'on', 'in', 'with', 'from', 'about', 'into', 'by', 'than', 'during', 'between', 'along', 'across',
    'outside', 'inside', 'behind', 'near', 'under', 'through'];
  var CONJS = ['and', 'but', 'or', 'because', 'when', 'so', 'if', 'after', 'before', 'while', 'until'];
  var SPLIT_BEFORE = set(PREPS.concat(CONJS));
  var CONJ_SET = set(CONJS);
  // 時間副詞前面也適合切（I went to the store / last Sunday）
  var GOOD_SPLIT = set(PREPS.concat(CONJS, ['last', 'next', 'yesterday', 'tomorrow', 'tonight']));
  var PREP_SET = set(PREPS.concat(['of', 'around', 'past', 'near', 'under', 'behind', 'next']));
  var ABBR = /^(?:[ap]\.m\.|mr\.|mrs\.|ms\.|dr\.|st\.|u\.s\.|u\.k\.)$/i;

  function words(text) { return String(text || '').trim().split(/\s+/).filter(Boolean); }
  function bare(w) { return w.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z']/g, ''); }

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
  function hasPunct(w) { return /[,;:.!?…]["'’”)\]]*$/.test(w); }

  // 這些字後面不要切（a / the / my … 和介系詞要跟著後面的字）
  var GLUE = set(['a', 'an', 'the', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these', 'those',
    'some', 'any', 'very', 'too', 'of', 'around', 'like', 'no', 'every', 'each', 'many', 'much', 'more', 'most',
    'enough', 'few', 'little', 'several', 'other', 'another'].concat(PREPS));
  var DET = set(['a', 'an', 'the', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these', 'those']);
  var TIME = set(['morning', 'afternoon', 'evening', 'night', 'week', 'weekend', 'month', 'year', 'summer', 'winter', 'spring', 'fall',
    'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'day', 'time']);
  // 前面幾個字內有 the / my …，名詞片語還沒結束（a lot of different / things 不要切）
  function detBefore(ws, info, s, i) {
    for (var k = i - 2; k >= Math.max(s, i - 4); k--) {
      var b = info.bs[k];
      if (hasPunct(ws[k])) return false;
      if (DET[b] || QUANT[b]) return true;
      if (b !== 'of' && (SPLIT_BEFORE[b] || isVerbMark(b))) return false;
    }
    return false;
  }
  var PARTICLE = set(['out', 'up', 'down', 'off', 'away', 'back', 'there', 'here', 'home']);
  var WH = set(['how', 'what', 'where', 'when', 'who', 'why', 'which', 'whose']);
  var QUANT = set(['some', 'any', 'many', 'much', 'enough', 'few', 'several', 'no', 'every', 'each', 'all']);
  var PRONOUN = set(['i', 'you', 'he', 'she', 'it', 'we', 'they']);
  // 後面接 and / but 的時候，前面的 inside、there 是副詞，可以切（Come inside / and meet…）
  function glued(ws, i) { return GLUE[bare(ws[i - 1])] && !hasPunct(ws[i - 1]) && !CONJ_SET[bare(ws[i])]; }

  /* ---------- 動詞的各種形態 ---------- */
  var BE = set(['am', 'is', 'are', 'was', 'were', 'be', 'been', 'being', "isn't", "aren't", "wasn't", "weren't", "ain't"]);
  function isBe(b) { return !!BE[b] || /^[a-z]+'(m|re|s)$/.test(b) && b !== "let's"; }
  var IRREG = {
    pay: ['paid'], leave: ['left'], get: ['got', 'gotten'], think: ['thought'], show: ['shown'],
    shake: ['shook', 'shaken'], spend: ['spent'], have: ['has', 'had', "haven't", "hasn't", "hadn't"]
  };
  function forms(v) {
    var out = [v, v + 's', v + 'ed', v + 'ing'];
    if (/e$/.test(v)) out.push(v + 'd', v.slice(0, -1) + 'ing');
    if (/[^aeiou]y$/.test(v)) out.push(v.slice(0, -1) + 'ies', v.slice(0, -1) + 'ied');
    if (/^(get|shop|stop)$/.test(v)) out.push(v + v.slice(-1) + 'ing');
    return set(out.concat(IRREG[v] || []));
  }
  var FORM_CACHE = {};
  // 比對一個字：'be' 是 be 動詞；'~x' 是動詞 x 的各種形態；其他是一模一樣的字
  function wordIs(b, pat) {
    if (pat === 'be') return isBe(b);
    if (pat.charAt(0) === '~') { var v = pat.slice(1); return !!(FORM_CACHE[v] || (FORM_CACHE[v] = forms(v)))[b]; }
    return b === pat;
  }

  /* ---------- 固定搭配：裡面不切開 ----------
   * '*' 中間可以夾 0～4 個字（show you around、spend money on）
   * '?' 中間可以夾 0～1 個副詞（is really nice to）
   * '@' 任何一個形容詞之類的字（are quick to、It's easy to）
   * end: 'obj' 後面接受詞，真的太長時可以在後面切；'particle' 後面可以直接切 */
  var ADVS = set(['very', 'really', 'so', 'too', 'always', 'not', 'quite', 'also', 'still', 'just', 'never', 'often', 'usually']);
  var PHRASES = [
    ['~pay for', 'obj'], ['~leave for', 'obj'], ['~look for', 'obj'], ['~wait for', 'obj'], ['~get to', 'obj'],
    ['~think about', 'obj'], ['~worry about', 'obj'], ['~talk about', 'obj'], ['~listen to', 'obj'],
    ['~show * around', 'particle'], ['~shake hands with', 'obj'], ['~spend * on', 'obj'],
    ['~have to'], ['~need to'], ['~want to'], ['be going to'], ['be ? nice to', 'obj'], ['be ? friendly to', 'obj'], ['be ? @ to'],
    ['in front of'], ['an arm and a leg']
  ].map(function (p) { return { parts: p[0].split(' '), end: p[1] || '' }; });

  // 從第 i 個字開始比對 parts[k]，成功就回傳最後一個字的位置，否則回傳 -1
  function matchFrom(bs, i, parts, k) {
    if (k >= parts.length) return i - 1;
    var p = parts[k];
    if (p === '*' || p === '?') {
      var maxGap = p === '*' ? 4 : 1;
      for (var g = 0; g <= maxGap && i + g <= bs.length; g++) {
        if (p === '?' && g === 1 && !ADVS[bs[i]]) break;
        if (g > 0 && hasPunctAt(bs, i + g - 1)) break;
        var r = matchFrom(bs, i + g, parts, k + 1);
        if (r >= 0) return r;
      }
      return -1;
    }
    if (p === '@') {
      if (i >= bs.length || DET[bs[i]] || SPLIT_BEFORE[bs[i]] || isBe(bs[i]) || bs[i] === 'going' || hasPunctAt(bs, i)) return -1;
      return matchFrom(bs, i + 1, parts, k + 1);
    }
    if (i >= bs.length || !wordIs(bs[i], p)) return -1;
    if (k < parts.length - 1 && hasPunctAt(bs, i)) return -1; // 標點後面不算同一個搭配
    return matchFrom(bs, i + 1, parts, k + 1);
  }
  var PUNCT_FLAGS = null;
  function hasPunctAt(bs, i) { return PUNCT_FLAGS && PUNCT_FLAGS[i]; }

  /* ---------- 主詞片語：開頭是 the / my / everyone / 人名…，中間有介系詞，後面接動詞 ---------- */
  var SUBJ_START = set(['the', 'a', 'an', 'my', 'your', 'his', 'her', 'our', 'their', 'this', 'that', 'these', 'those',
    'every', 'each', 'some', 'many', 'most', 'all', 'everyone', 'everybody', 'someone', 'somebody', 'nobody', 'people']);
  var LEAD = set(CONJS.concat(['then', 'also']));
  var NOT_SUBJ = set(['i', 'you', 'he', 'she', 'it', 'we', 'they', 'there', 'here', 'what', 'where', 'when', 'who', 'why', 'how',
    'which', 'do', 'does', 'did', 'can', 'will', 'let\'s', 'please', 'go', 'come', 'oh', 'ok', 'well', 'yes', 'no']);
  var VERB_MARK = set(['can', 'could', 'will', 'would', 'shall', 'should', 'may', 'might', 'must', 'do', 'does', 'did',
    'has', 'have', 'had', "can't", "won't", "don't", "doesn't", "didn't", "couldn't", "wouldn't", "shouldn't"]);
  function isVerbMark(b) { return isBe(b) || !!VERB_MARK[b]; }

  function subjectLock(ws, bs, s, e, lock) {
    while (s < e && LEAD[bs[s]]) s++;
    if (s >= e) return;
    var first = bs[s];
    var cap = /^[A-Z]/.test(ws[s]) && !NOT_SUBJ[first];
    if (!SUBJ_START[first] && !cap) return;
    var sawPrep = false;
    for (var v = s + 1; v < e && v - s <= 6; v++) {
      if (isVerbMark(bs[v])) {
        if (sawPrep && v - s >= 3) for (var k = s + 1; k < v; k++) lock[k] = true;
        return;
      }
      if (PREP_SET[bs[v]]) sawPrep = true;
      if (hasPunct(ws[v])) return;
    }
  }

  // 找出每個位置能不能切：lock[i] = 第 i 個字前面不能切；after[i] = 固定搭配在 i 前面結束的種類
  function analyzeSentence(ws) {
    var bs = ws.map(bare);
    var lock = ws.map(function () { return false; });
    var after = ws.map(function () { return ''; });
    PUNCT_FLAGS = ws.map(hasPunct);
    for (var i = 0; i < ws.length; i++) {
      PHRASES.forEach(function (ph) {
        var j = matchFrom(bs, i, ph.parts, 0);
        if (j <= i) return;
        for (var k = i + 1; k <= j; k++) lock[k] = true;
        if (j + 1 < ws.length && ph.end && !after[j + 1]) after[j + 1] = ph.end;
      });
    }
    PUNCT_FLAGS = null;
    // 每個標點段落（以及連接詞後面）找主詞片語
    var s = 0;
    for (i = 0; i < ws.length; i++) {
      if (breaksAfter(ws[i], i === ws.length - 1) || i === ws.length - 1) { subjectLock(ws, bs, s, i + 1, lock); s = i + 1; }
    }
    return { bs: bs, lock: lock, after: after };
  }

  // 在第 i 個字前面切開的「不自然程度」；不能切就回傳 Infinity
  function splitCost(ws, info, s, i) {
    if (info.lock[i]) return Infinity;
    var b = info.bs[i], sc = 0;
    // out of the way、this morning 前面也可以切
    var good = GOOD_SPLIT[b] || b === 'out' && info.bs[i + 1] === 'of' || (b === 'this' || b === 'every') && TIME[info.bs[i + 1]];
    // 連接詞前面最好切；介系詞、時間副詞、名詞主詞後面的 is / will 前面也不錯；其他地方比較不自然
    if (!good && isVerbMark(b) && !PRONOUN[info.bs[i - 1]] && !WH[info.bs[s]]) sc += 0.5;
    else if (!good) sc += 2;
    else if (!CONJ_SET[b]) sc += 0.5;
    if (glued(ws, i)) sc += info.after[i] === 'particle' ? 0 : info.after[i] === 'obj' ? 2 : 10;
    // 不要切開主詞代名詞和動詞（but I / had to、can we / spend）
    if (PRONOUN[info.bs[i - 1]] && (i - 1 === s || LEAD[info.bs[i - 2]] || isVerbMark(info.bs[i - 2]) || hasPunct(ws[i - 2]))) sc += 3;
    // 不要切開名詞片語（my favorite / pocket monster），後面是介系詞、連接詞、動詞或 -ing 就沒關係
    if (!good && !isVerbMark(b) && !/ing$/.test(b) && !hasPunct(ws[i - 1]) && detBefore(ws, info, s, i)) sc += 6;
    if (/^[A-Z]/.test(ws[i]) && /^[A-Z]/.test(ws[i - 1]) && i - 1 > s) sc += 10; // 不要切開專有名詞（Maeklong / Railway Market）
    if (b === 'of') sc += 10;
    if (PARTICLE[b] && !good) sc += 3; // 不要切開 check / out、hurry / up
    if (isVerbMark(info.bs[i - 1]) && !hasPunct(ws[i - 1]) && info.bs[i - 2] !== 'there') sc += 4; // 不要停在 is / can / will 後面（There are 例外）
    if (/ing$/.test(b) && b.length > 4) sc -= 1;
    if (i - s === 2 && PRONOUN[info.bs[s]]) sc += 1.5; // 不要只留下「I went」「She is」
    return sc;
  }

  // 每一段的長度分數：段數越少越好，4 個字左右最好，超過 6 個字要付很大的代價（只有完全不能切時才會發生）
  function lengthCost(len) {
    var c = 1.5 + 0.3 * (len - 4) * (len - 4);
    if (len === 2) c += 0.5;
    if (len > MAX_WORDS) c += 50 * (len - MAX_WORDS);
    return c;
  }

  // 把 [s, e) 切成每段 2～6 個字，挑整體最自然的切法（動態規劃）
  function splitLong(ws, info, s, e) {
    var n = e - s;
    if (n <= MAX_WORDS) return [[s, e]];
    var best = [0], from = [-1];
    for (var j = 1; j <= n; j++) {
      best[j] = Infinity;
      for (var i = 0; i <= j - 2; i++) {
        if (best[i] === Infinity || (i > 0 && i < 2)) continue;
        var cut = i === 0 ? 0 : splitCost(ws, info, s, s + i);
        if (cut === Infinity) continue;
        var c = best[i] + cut + lengthCost(j - i);
        if (c < best[j]) { best[j] = c; from[j] = i; }
      }
    }
    if (best[n] === Infinity) return [[s, e]];
    var out = [], k = n;
    while (k > 0) { out.unshift([s + from[k], s + k]); k = from[k]; }
    return out;
  }

  function mergeSingles(ws, chunks) {
    var changed = true;
    function len(c) { return c[1] - c[0]; }
    while (changed && chunks.length > 1) {
      changed = false;
      for (var i = 0; i < chunks.length; i++) {
        if (len(chunks[i]) !== 1) continue;
        var prev = chunks[i - 1], next = chunks[i + 1];
        var canPrev = prev && !endsSentence(ws[prev[1] - 1]);
        var canNext = next && !endsSentence(ws[chunks[i][0]]);
        if (!canPrev && !canNext) { canPrev = !!prev; canNext = !prev && !!next; }
        var toPrev = canPrev && (!canNext || len(prev) < len(next));
        if (toPrev) { chunks[i - 1] = [prev[0], chunks[i][1]]; chunks.splice(i, 1); }
        else if (canNext) { chunks[i + 1] = [chunks[i][0], next[1]]; chunks.splice(i, 1); }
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
    var info = analyzeSentence(ws);
    var chunks = [], s = 0;
    ws.forEach(function (w, i) {
      if (breaksAfter(w, i === ws.length - 1)) { chunks.push([s, i + 1]); s = i + 1; }
    });
    if (s < ws.length) chunks.push([s, ws.length]);
    var out = [];
    chunks.forEach(function (c) { out = out.concat(splitLong(ws, info, c[0], c[1])); });
    // 併完單字後如果超過 6 個字，再切一次（不會切出 1 個字的段落）
    var final = [];
    mergeSingles(ws, out).forEach(function (c) { final = final.concat(splitLong(ws, info, c[0], c[1])); });
    return final.map(function (c) { return ws.slice(c[0], c[1]).join(' '); });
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
