/* ============================================================
 *  朗讀比對工具（一般不需要修改）
 *  把「課文句子」和「語音辨識聽到的內容」整理成相同格式後逐字比對。
 *  - 忽略大小寫、標點
 *  - 縮寫展開：It's = It is、I'm = I am、isn't = is not …
 *  - 數字與時間：9 = nine、7:20 = seven twenty、9 p.m. = 9 PM、o'clock
 *  - 人名地名不計分（星期、月份仍計分）
 *  - 多個辨識候選結果時取分數最高的
 * ============================================================ */
(function (root) {
  'use strict';

  var ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  var TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

  function numToWords(n) {
    n = Number(n);
    if (!isFinite(n) || n < 0) return '';
    if (n < 20) return ONES[n];
    if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
    if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + numToWords(n % 100) : '');
    if (n < 1000000) return numToWords(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + numToWords(n % 1000) : '');
    return String(n).split('').map(function (d) { return ONES[+d]; }).join(' ');
  }

  var ORD_IRREG = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
  function toOrdinal(words) {
    var parts = words.split(' ');
    var last = parts.pop();
    if (ORD_IRREG[last]) last = ORD_IRREG[last];
    else if (/y$/.test(last)) last = last.slice(0, -1) + 'ieth';
    else last += 'th';
    parts.push(last);
    return parts.join(' ');
  }

  function timeToWords(h, m) {
    h = +h; m = +m;
    var hw = numToWords(h);
    if (m === 0) return hw + ' oclock';
    if (m < 10) return hw + ' oh ' + numToWords(m);
    return hw + ' ' + numToWords(m);
  }

  // 's 後面當作 is 的字（其他的 's 當作所有格）
  var S_IS = { it: 1, he: 1, she: 1, that: 1, what: 1, where: 1, who: 1, there: 1, here: 1, how: 1, when: 1, why: 1, this: 1 };

  // 沒有撇號的縮寫（語音辨識常常寫成這樣）
  var PLAIN = {
    its: 'it is', im: 'i am', isnt: 'is not', arent: 'are not', wasnt: 'was not', werent: 'were not',
    dont: 'do not', doesnt: 'does not', didnt: 'did not', cant: 'can not', cannot: 'can not', wont: 'will not',
    whats: 'what is', thats: 'that is', theres: 'there is', wheres: 'where is', whos: 'who is', hows: 'how is',
    hes: 'he is', shes: 'she is', youre: 'you are', theyre: 'they are', ive: 'i have', youve: 'you have',
    weve: 'we have', theyve: 'they have', havent: 'have not', hasnt: 'has not', couldnt: 'could not',
    shouldnt: 'should not', wouldnt: 'would not', youll: 'you will', theyll: 'they will',
    ok: 'okay', mum: 'mom', gonna: 'going to', wanna: 'want to'
  };

  // 同音字：念對了但辨識寫成另一個字，不扣分
  var HOMO = {
    too: 'to', two: 'to', four: 'for', fore: 'for', their: 'there', won: 'one', buy: 'by', bye: 'by',
    ate: 'eight', know: 'no', write: 'right', hear: 'here', sea: 'see', son: 'sun', knew: 'new',
    hour: 'our', meat: 'meet', weak: 'week', hole: 'whole', blew: 'blue', flour: 'flower', deer: 'dear',
    tale: 'tail', pear: 'pair', piece: 'peace', male: 'mail', eye: 'i', bee: 'be', wood: 'would',
    plane: 'plain', wait: 'weight', way: 'weigh', rode: 'road', sail: 'sale', cent: 'sent', scent: 'sent',
    knight: 'night', knot: 'not', weather: 'whether'
  };
  function normalizeTokens(text) {
    var s = ' ' + String(text || '').toLowerCase() + ' ';
    s = s.replace(/[‘’ʼ`´]/g, "'").replace(/[“”]/g, '"');
    s = s.replace(/(\d),(?=\d{3}(?!\d))/g, '$1');                       // 1,000 → 1000
    s = s.replace(/(^|[^a-z])([ap])\.\s?m\b\.?/g, '$1 $2m ');           // p.m. / a.m. → pm / am
    s = s.replace(/(\d)\s*([ap])m(?![a-z])/g, '$1 $2m');                // 9pm → 9 pm
    s = s.replace(/(^|[^a-z])o\s*'?\s*clock(?![a-z])/g, '$1 oclock ');  // o'clock / o clock
    s = s.replace(/(\d{1,2}):(\d{2})/g, function (_, h, m) { return ' ' + timeToWords(h, m) + ' '; });
    s = s.replace(/\$\s?(\d+(?:\.\d+)?)/g, '$1 dollars');
    s = s.replace(/(\d+)\s?%/g, '$1 percent');
    s = s.replace(/(\d+)(st|nd|rd|th)(?![a-z])/g, function (_, n) { return ' ' + toOrdinal(numToWords(n)) + ' '; });
    s = s.replace(/(\d+)\.(\d+)/g, function (_, a, b) {
      return ' ' + numToWords(a) + ' point ' + b.split('').map(function (d) { return ONES[+d]; }).join(' ') + ' ';
    });
    s = s.replace(/\d+/g, function (n) { return ' ' + numToWords(n) + ' '; });
    // 縮寫
    s = s.replace(/\bwon't\b/g, 'will not').replace(/\bcan't\b/g, 'can not')
      .replace(/\bshan't\b/g, 'shall not').replace(/\bain't\b/g, 'is not');
    s = s.replace(/n't\b/g, ' not');
    s = s.replace(/'re\b/g, ' are').replace(/'m\b/g, ' am').replace(/'ll\b/g, ' will')
      .replace(/'ve\b/g, ' have').replace(/'d\b/g, ' would');
    s = s.replace(/\blet's\b/g, 'let us');
    s = s.replace(/\b([a-z]+)'s\b/g, function (_, w) { return S_IS[w] ? w + ' is' : w + 's'; });
    // 去掉標點
    s = s.replace(/[^a-z\s]/g, ' ');

    var out = [];
    s.split(/\s+/).forEach(function (t) {
      if (!t) return;
      var exp = PLAIN[t];
      (exp ? exp.split(' ') : [t]).forEach(function (x) { out.push(HOMO[x] || x); });
    });
    return out;
  }

  function lev(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }

  function tokEq(target, heard, isName) {
    if (target === heard) return true;
    var longer = Math.max(target.length, heard.length);
    if (isName) return lev(target, heard) <= Math.max(1, Math.floor(longer / 3));
    // 長一點的字，差一個字母也算對（辨識常把 s、ed 聽漏）
    return Math.min(target.length, heard.length) >= 5 && lev(target, heard) <= 1;
  }

  /* ---------- 人名地名判斷 ---------- */
  var NOT_NAMES = {};
  ['i', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
    'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september',
    'october', 'november', 'december', 'ok', 'okay'].forEach(function (w) { NOT_NAMES[w] = 1; });
  var ABBR = { 'mr.': 1, 'mrs.': 1, 'ms.': 1, 'dr.': 1, 'st.': 1 };

  function baseOf(raw) {
    return raw.replace(/^[^A-Za-z]+/, '').split(/['’]/)[0].replace(/[^A-Za-z].*$/, '').toLowerCase();
  }
  function isCapitalized(raw) {
    var w = raw.replace(/^[^A-Za-z0-9]+/, '');
    if (!/^[A-Z]/.test(w)) return false;
    var letters = w.replace(/[^A-Za-z]/g, '');
    if (letters.length <= 3 && letters === letters.toUpperCase() && letters.length > 1) return false; // OK、TV、PE
    return true;
  }
  function isSentenceStart(words, k) {
    if (k === 0) return true;
    var prev = words[k - 1];
    if (ABBR[prev.toLowerCase()]) return false;
    return /[.!?:"“]$/.test(prev);
  }

  // 從所有句子找出「出現在句子中間、首字母大寫」的字，當作人名地名
  function collectNames(sentences) {
    var set = {};
    (sentences || []).forEach(function (sen) {
      var words = String(sen).trim().split(/\s+/);
      words.forEach(function (raw, k) {
        if (!isCapitalized(raw) || isSentenceStart(words, k)) return;
        var b = baseOf(raw);
        if (b && !NOT_NAMES[b]) set[b] = 1;
      });
    });
    return set;
  }

  // 把句子切成一個一個顯示用的字
  function buildWords(sentence, nameSet) {
    nameSet = nameSet || {};
    var words = String(sentence).trim().split(/\s+/).filter(Boolean);
    return words.map(function (raw, k) {
      var b = baseOf(raw);
      var isName = !!b && isCapitalized(raw) && !NOT_NAMES[b] && (!isSentenceStart(words, k) || !!nameSet[b]);
      var tokens = normalizeTokens(raw);
      var speak = /^[ap]\.m\.?$/i.test(raw.replace(/[,!?;:"')\]]+$/, '')) ? raw.replace(/[,!?;:"')\]]+$/, '')
        : raw.replace(/^[^A-Za-z0-9$]+/, '').replace(/[^A-Za-z0-9%]+$/, '');
      return { raw: raw, speak: speak || raw, tokens: tokens, isName: isName, scored: !isName && tokens.length > 0 };
    });
  }

  // 比對一個辨識結果
  function analyze(words, heardText) {
    var target = [];
    words.forEach(function (w, wi) {
      w.tokens.forEach(function (t) { target.push({ t: t, wi: wi, name: w.isName }); });
    });
    var heard = normalizeTokens(heardText);
    var n = target.length, m = heard.length, i, j;
    var dp = [];
    for (i = 0; i <= n; i++) { dp.push(new Array(m + 1).fill(0)); }
    for (i = n - 1; i >= 0; i--) {
      for (j = m - 1; j >= 0; j--) {
        var best = Math.max(dp[i + 1][j], dp[i][j + 1]);
        if (tokEq(target[i].t, heard[j], target[i].name)) {
          best = Math.max(best, (target[i].name ? 1 : 2) + dp[i + 1][j + 1]);
        }
        dp[i][j] = best;
      }
    }
    var matched = new Array(n).fill(false);
    i = 0; j = 0;
    while (i < n && j < m) {
      var w = target[i].name ? 1 : 2;
      if (tokEq(target[i].t, heard[j], target[i].name) && dp[i][j] === w + dp[i + 1][j + 1]) {
        matched[i] = true; i++; j++;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        i++;
      } else {
        j++;
      }
    }
    var hit = words.map(function () { return 0; });
    target.forEach(function (tk, idx) { if (matched[idx]) hit[tk.wi]++; });

    var correct = 0, total = 0, tokenHits = 0;
    var status = words.map(function (w, wi) {
      if (!w.tokens.length) return 'skip';
      if (w.isName) return hit[wi] > 0 ? 'name-ok' : 'name';
      total++;
      tokenHits += hit[wi];
      var need = w.tokens.length - (w.tokens.length >= 3 ? 1 : 0);
      if (hit[wi] >= need) { correct++; return 'ok'; }
      return 'bad';
    });
    var percent = total ? Math.round(correct / total * 100) : (heard.length ? 100 : 0);
    return { status: status, correct: correct, total: total, percent: percent, tokenHits: tokenHits, heard: heardText };
  }

  // 「720」可能是 7:20，多產生一個候選
  function expandCandidates(list) {
    var out = [];
    (list || []).forEach(function (t) {
      t = String(t || '').trim();
      if (!t) return;
      if (out.indexOf(t) < 0) out.push(t);
      var alt = t.replace(/\b(\d{1,2})(\d{2})\b/g, function (all, h, m) {
        return (+h >= 1 && +h <= 12 && +m < 60) ? h + ':' + m : all;
      });
      if (alt !== t && out.indexOf(alt) < 0) out.push(alt);
    });
    return out;
  }

  // 多個候選結果取分數最高的
  function bestResult(words, transcripts) {
    var best = null;
    expandCandidates(transcripts).forEach(function (t) {
      var r = analyze(words, t);
      if (!best || r.percent > best.percent ||
        (r.percent === best.percent && r.tokenHits > best.tokenHits)) best = r;
    });
    return best;
  }

  var api = {
    normalizeTokens: normalizeTokens,
    collectNames: collectNames,
    buildWords: buildWords,
    analyze: analyze,
    bestResult: bestResult,
    numToWords: numToWords
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Matcher = api;
})(typeof window !== 'undefined' ? window : this);
