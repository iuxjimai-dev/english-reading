/* ============================================================
 *  不規則動詞過去式練習的資料和規則（verbs.html 用，一般不需要修改）
 *  只有資料和規則，不碰畫面；Node 可以 require 來測試。
 *
 *  動詞：115 國中英語第三冊（八上）後附錄 3「第一〜三冊不規則動詞與助動詞過去式變化表」
 *    at：冊次課次（101＝第一冊第 1 課＝七上 L1；305＝八上 L5；0＝國小學過）
 *  依「怎麼變」分組（不照字母），每組 3～7 個字，一組一組練。
 *  每組六關：1 翻卡 → 2 選對的 → 3 補字母 → 4 整個拼 → 5 聽寫 → 6 用在句子裡
 *  例句是這個網站自己寫的（不是課本原文）。
 * ============================================================ */
var VerbsCore = (function () {
  'use strict';

  /* ---------- 分組（照順序顯示） ---------- */
  var GROUPS = [
    { id: 'same', name: '長得一樣', tip: '原形和過去式一模一樣，不用改。read 寫法一樣，念法變成 [rɛd]（和 red 一樣）。' },
    { id: 'ought', name: '變成 ought／aught', tip: '後面都換成 ought 或 aught，念 [ɔt]。catch、teach 用 aught，其他用 ought。' },
    { id: 'ee', name: 'ee、ea 變成一個 e', tip: '兩個母音變成一個 e：meet → met、lead → led。feel、keep、sleep 後面再加 t。mean 直接加 t，念 [mɛnt]。' },
    { id: 't', name: '尾巴變成 t', tip: '最後的 d 換成 t：build → built。leave → left、lose → lost 也是 t 結尾。' },
    { id: 'ia', name: '中間的 i 變 a', tip: '中間的 i 換成 a：sing → sang。run 的 u 也換成 a。' },
    { id: 'ae', name: '變成 a＋子音＋e', tip: 'come、give 中間換成 a，後面的 e 留著。become 跟 come 一樣。eat → ate 念 [et]。' },
    { id: 'ew', name: '變成 ew', tip: '後面換成 ew，念 [u] 或 [ju]。know 的 k 不念，knew 和 new 念法一樣。' },
    { id: 'io', name: 'i 變 o，e 留著', tip: '中間的 i 換成 o，最後的 e 留著：drive → drove、write → wrote。' },
    { id: 'o', name: '母音變成 o', tip: '中間的 a、ea、oo、e 都換成 o：wake → woke、speak → spoke。forget 跟 get 一樣。' },
    { id: 'oo', name: '變成 oo 或 old', tip: 'take、shake、stand 變成 oo；sell、tell 變成 old。' },
    { id: 'd', name: '結尾變成 d', tip: '最後都是 d。pay → paid、say → said（y 變 i 再加 d）。said 念 [sɛd]。' },
    { id: 'odd', name: '長得不一樣，要特別記', tip: '這幾個沒有規律，多念幾次就記得。learn 寫 learned 或 learnt 都可以。' },
    { id: 'aux', name: 'be 動詞和助動詞', tip: 'am、is → was；are → were。could、would 的 l 不念。must 沒有過去式，用 had to。' }
  ];

  /* ---------- 動詞 ----------
   * b 原形、p 過去式（alt：也算對的寫法）、zh 字義、at 冊次課次、g 組別
   * s 例句（___ 是空格，括號是原形）、sz 例句中文
   * sb／sp：念的時候用的字（read 的過去式念 red）
   * d：選擇題的錯誤選項（沒寫就自動產生） */
  var VERBS = [
    // 長得一樣
    { b: 'cost', p: 'cost', zh: '花費（金錢）', at: 305, g: 'same', s: 'This bag ___ (cost) me 300 dollars last week.', sz: '這個包包上週花了我三百元。', d: ['costed', 'costs'] },
    { b: 'hit', p: 'hit', zh: '擊；打；襲擊', at: 201, g: 'same', s: 'The ball ___ (hit) my head yesterday.', sz: '球昨天打到我的頭。', d: ['hitted', 'hits'] },
    { b: 'hurt', p: 'hurt', zh: '疼痛；弄傷', at: 302, g: 'same', s: 'I ___ (hurt) my leg last Sunday.', sz: '我上週日弄傷了腿。', d: ['hurted', 'hurts'] },
    { b: 'let', p: 'let', zh: '讓', at: 103, g: 'same', s: 'Mom ___ (let) me play games last night.', sz: '媽媽昨晚讓我玩遊戲。', d: ['letted', 'lets'] },
    { b: 'put', p: 'put', zh: '放置', at: 106, g: 'same', s: 'I ___ (put) my bag on the desk this morning.', sz: '我今天早上把書包放在桌上。', d: ['putted', 'puts'] },
    { b: 'read', p: 'read', zh: '閱讀', at: 0, g: 'same', sp: 'red', s: 'I ___ (read) a story book last night.', sz: '我昨晚讀了一本故事書。', d: ['readed', 'red'] },
    { b: 'set', p: 'set', zh: '設定；布置', at: 202, g: 'same', s: 'We ___ (set) the table for dinner yesterday.', sz: '我們昨天擺好了晚餐的餐桌。', d: ['setted', 'sets'] },
    // ought／aught
    { b: 'bring', p: 'brought', zh: '帶來', at: 206, g: 'ought', s: 'She ___ (bring) her lunch to school yesterday.', sz: '她昨天帶午餐到學校。' },
    { b: 'buy', p: 'bought', zh: '買', at: 206, g: 'ought', s: 'I ___ (buy) a new pen yesterday.', sz: '我昨天買了一支新筆。' },
    { b: 'fight', p: 'fought', zh: '對抗；打架', at: 304, g: 'ought', s: 'The two dogs ___ (fight) yesterday.', sz: '那兩隻狗昨天打架了。' },
    { b: 'think', p: 'thought', zh: '想起；思考；認為', at: 106, g: 'ought', s: 'I ___ (think) about you last night.', sz: '我昨晚想到你。' },
    { b: 'catch', p: 'caught', zh: '罹患（病）', at: 302, g: 'ought', s: 'He ___ (catch) a cold last week.', sz: '他上週感冒了。' },
    { b: 'teach', p: 'taught', zh: '教', at: 204, g: 'ought', s: 'Ms. Lin ___ (teach) us a new song last week.', sz: '林老師上週教我們一首新歌。' },
    // ee、ea 變成一個 e
    { b: 'meet', p: 'met', zh: '遇見', at: 101, g: 'ee', s: 'I ___ (meet) Amy at the station yesterday.', sz: '我昨天在車站遇到 Amy。' },
    { b: 'lead', p: 'led', zh: '領導', at: 206, g: 'ee', sb: 'leed', s: 'The teacher ___ (lead) us to the library yesterday.', sz: '老師昨天帶我們去圖書館。', d: ['leaded', 'lead'] },
    { b: 'feel', p: 'felt', zh: '感覺', at: 301, g: 'ee', s: 'I ___ (feel) tired last night.', sz: '我昨晚覺得很累。' },
    { b: 'keep', p: 'kept', zh: '保留；保持', at: 206, g: 'ee', s: 'He ___ (keep) quiet in class yesterday.', sz: '他昨天上課保持安靜。' },
    { b: 'sleep', p: 'slept', zh: '睡覺', at: 0, g: 'ee', s: 'The baby ___ (sleep) for ten hours last night.', sz: '寶寶昨晚睡了十個小時。' },
    { b: 'mean', p: 'meant', zh: '意指', at: 106, g: 'ee', s: 'I said "yes," but I ___ (mean) "no."', sz: '我說「好」，但我的意思是「不要」。', d: ['meaned', 'ment'] },
    // 尾巴變成 t
    { b: 'build', p: 'built', zh: '建造', at: 301, g: 't', s: 'They ___ (build) a new park last year.', sz: '他們去年蓋了一座新公園。' },
    { b: 'send', p: 'sent', zh: '寄；送', at: 302, g: 't', s: 'I ___ (send) a card to my friend last week.', sz: '我上週寄了一張卡片給朋友。' },
    { b: 'spend', p: 'spent', zh: '花費（金錢；時間）', at: 305, g: 't', s: 'I ___ (spend) 100 dollars on books last week.', sz: '我上週花了一百元買書。' },
    { b: 'leave', p: 'left', zh: '離開；留下', at: 305, g: 't', s: 'He ___ (leave) home at seven this morning.', sz: '他今天早上七點離開家。' },
    { b: 'lose', p: 'lost', zh: '輸掉（比賽）；失去', at: 201, g: 't', s: 'Our team ___ (lose) the game last night.', sz: '我們的隊伍昨晚輸了比賽。' },
    // 中間的 i 變 a
    { b: 'begin', p: 'began', zh: '開始', at: 206, g: 'ia', s: 'The class ___ (begin) at eight yesterday.', sz: '昨天八點開始上課。', d: ['beginned', 'begun'] },
    { b: 'sing', p: 'sang', zh: '唱歌', at: 304, g: 'ia', s: 'We ___ (sing) a song in class yesterday.', sz: '我們昨天在課堂上唱了一首歌。', d: ['singed', 'sung'] },
    { b: 'drink', p: 'drank', zh: '喝', at: 0, g: 'ia', s: 'I ___ (drink) a lot of water after the game yesterday.', sz: '我昨天比賽後喝了很多水。', d: ['drinked', 'drunk'] },
    { b: 'swim', p: 'swam', zh: '游泳', at: 206, g: 'ia', s: 'We ___ (swim) in the sea last summer.', sz: '我們去年夏天在海裡游泳。', d: ['swimmed', 'swum'] },
    { b: 'sit', p: 'sat', zh: '坐', at: 104, g: 'ia', s: 'I ___ (sit) next to Ben yesterday.', sz: '我昨天坐在 Ben 旁邊。' },
    { b: 'run', p: 'ran', zh: '跑步', at: 0, g: 'ia', s: 'He ___ (run) to school this morning.', sz: '他今天早上跑步去學校。' },
    // 變成 a＋子音＋e
    { b: 'come', p: 'came', zh: '來', at: 0, g: 'ae', s: 'My uncle ___ (come) to see us last Sunday.', sz: '我叔叔上週日來看我們。' },
    { b: 'become', p: 'became', zh: '變成', at: 301, g: 'ae', s: 'They ___ (become) good friends last year.', sz: '他們去年變成好朋友。' },
    { b: 'give', p: 'gave', zh: '給', at: 204, g: 'ae', s: 'Grandma ___ (give) me a red envelope last year.', sz: '奶奶去年給了我一個紅包。' },
    { b: 'eat', p: 'ate', zh: '吃', at: 0, g: 'ae', s: 'We ___ (eat) noodles for lunch yesterday.', sz: '我們昨天午餐吃麵。' },
    // 變成 ew
    { b: 'know', p: 'knew', zh: '知道', at: 201, g: 'ew', s: 'I ___ (know) the answer, but I was too shy to say it.', sz: '我知道答案，但是太害羞不敢說。' },
    { b: 'throw', p: 'threw', zh: '扔', at: 206, g: 'ew', s: 'He ___ (throw) the ball to me a minute ago.', sz: '他一分鐘前把球丟給我。' },
    { b: 'fly', p: 'flew', zh: '飛行；駕駛（飛機）', at: 303, g: 'ew', s: 'The bird ___ (fly) away a minute ago.', sz: '那隻鳥一分鐘前飛走了。' },
    { b: 'draw', p: 'drew', zh: '畫', at: 0, g: 'ew', s: 'Amy ___ (draw) a cat yesterday.', sz: 'Amy 昨天畫了一隻貓。' },
    // i 變 o，e 留著
    { b: 'drive', p: 'drove', zh: '駕駛（車）', at: 306, g: 'io', s: 'Dad ___ (drive) us to school this morning.', sz: '爸爸今天早上開車載我們上學。' },
    { b: 'ride', p: 'rode', zh: '騎（車；馬）', at: 306, g: 'io', s: 'We ___ (ride) our bikes to the beach last Sunday.', sz: '我們上週日騎腳踏車去海邊。' },
    { b: 'write', p: 'wrote', zh: '寫', at: 0, g: 'io', s: 'I ___ (write) a letter to Grandpa last week.', sz: '我上週寫了一封信給爺爺。' },
    { b: 'rise', p: 'rose', zh: '上升', at: 105, g: 'io', s: 'The sun ___ (rise) at six this morning.', sz: '今天早上太陽六點升起。' },
    { b: 'shine', p: 'shone', zh: '照耀；發光', at: 105, g: 'io', s: 'The sun ___ (shine) all day yesterday.', sz: '昨天太陽照了一整天。' },
    // 母音變成 o
    { b: 'wake', p: 'woke', zh: '醒來', at: 105, g: 'o', s: 'I ___ (wake) up at six this morning.', sz: '我今天早上六點醒來。' },
    { b: 'break', p: 'broke', zh: '打破', at: 202, g: 'o', s: 'Tom ___ (break) the window yesterday.', sz: 'Tom 昨天打破了窗戶。' },
    { b: 'speak', p: 'spoke', zh: '說話；講', at: 302, g: 'o', s: 'She ___ (speak) English to the tourist yesterday.', sz: '她昨天和那位觀光客說英文。' },
    { b: 'choose', p: 'chose', zh: '選擇', at: 103, g: 'o', s: 'I ___ (choose) the red one yesterday.', sz: '我昨天選了紅色那個。' },
    { b: 'wear', p: 'wore', zh: '穿；戴', at: 106, g: 'o', s: 'She ___ (wear) a red dress to the party last night.', sz: '她昨晚穿紅色洋裝去派對。' },
    { b: 'get', p: 'got', zh: '獲得', at: 103, g: 'o', s: 'I ___ (get) a gift on my birthday last year.', sz: '我去年生日收到一份禮物。' },
    { b: 'forget', p: 'forgot', zh: '忘記', at: 301, g: 'o', s: 'I ___ (forget) my homework yesterday.', sz: '我昨天忘了帶作業。' },
    // 變成 oo 或 old
    { b: 'take', p: 'took', zh: '拿走', at: 104, g: 'oo', s: 'Someone ___ (take) my pen yesterday.', sz: '昨天有人拿走了我的筆。' },
    { b: 'shake', p: 'shook', zh: '搖動', at: 306, g: 'oo', s: 'He ___ (shake) hands with me yesterday.', sz: '他昨天和我握手。' },
    { b: 'stand', p: 'stood', zh: '站', at: 104, g: 'oo', s: 'We ___ (stand) in line for an hour yesterday.', sz: '我們昨天排隊站了一個小時。' },
    { b: 'sell', p: 'sold', zh: '賣；出售', at: 305, g: 'oo', s: 'They ___ (sell) their old car last month.', sz: '他們上個月把舊車賣掉了。' },
    { b: 'tell', p: 'told', zh: '講；告訴', at: 304, g: 'oo', s: 'He ___ (tell) me a funny story yesterday.', sz: '他昨天跟我講了一個好笑的故事。' },
    // 結尾變成 d
    { b: 'have', p: 'had', zh: '有', at: 0, g: 'd', s: 'We ___ (have) a good time last weekend.', sz: '我們上週末玩得很開心。' },
    { b: 'make', p: 'made', zh: '製造', at: 104, g: 'd', s: 'Mom ___ (make) a cake for me yesterday.', sz: '媽媽昨天幫我做了一個蛋糕。' },
    { b: 'pay', p: 'paid', zh: '付錢', at: 305, g: 'd', s: 'Dad ___ (pay) for the tickets last night.', sz: '爸爸昨晚付了票錢。' },
    { b: 'say', p: 'said', zh: '說', at: 105, g: 'd', s: 'She ___ (say) "hello" to me yesterday.', sz: '她昨天跟我說「哈囉」。' },
    // 長得不一樣
    { b: 'go', p: 'went', zh: '去', at: 0, g: 'odd', s: 'Yesterday I ___ (go) to the park.', sz: '我昨天去了公園。' },
    { b: 'see', p: 'saw', zh: '看', at: 0, g: 'odd', s: 'I ___ (see) a movie last night.', sz: '我昨晚看了一部電影。' },
    { b: 'do', p: 'did', zh: '做；是', at: 0, g: 'odd', s: 'I ___ (do) my homework last night.', sz: '我昨晚寫了作業。' },
    { b: 'fall', p: 'fell', zh: '掉落', at: 301, g: 'odd', s: 'The leaves ___ (fall) from the tree last week.', sz: '上週葉子從樹上掉下來。' },
    { b: 'find', p: 'found', zh: '找到；發現', at: 106, g: 'odd', s: 'I ___ (find) my keys under the bed yesterday.', sz: '我昨天在床底下找到鑰匙。' },
    { b: 'win', p: 'won', zh: '贏', at: 201, g: 'odd', s: 'Our class ___ (win) the game last Friday.', sz: '我們班上週五贏了比賽。' },
    { b: 'learn', p: 'learned', alt: ['learnt'], zh: '學習；得知', at: 205, g: 'odd', s: 'I ___ (learn) a new song last week.', sz: '我上週學了一首新歌。', d: ['learn', 'lerned'] },
    // be 動詞和助動詞
    { b: 'am / is', p: 'was', zh: '是', at: 0, g: 'aux', sb: 'am, is', s: 'I ___ (am) sick yesterday.', sz: '我昨天生病了。', d: ['were', 'is'] },
    { b: 'are', p: 'were', zh: '是', at: 0, g: 'aux', s: 'They ___ (are) at home last night.', sz: '他們昨晚在家。', d: ['was', 'are'] },
    { b: 'can', p: 'could', zh: '會；能；可以', at: 104, g: 'aux', s: 'I ___ (can) ride a bike when I was six.', sz: '我六歲時就會騎腳踏車。', d: ['can', 'coud'] },
    { b: 'may', p: 'might', zh: '也許；可能', at: 202, g: 'aux', s: 'He said it ___ (may) rain.', sz: '他說可能會下雨。', d: ['may', 'mayed'] },
    { b: 'must', p: 'had to', zh: '一定；必須', at: 201, g: 'aux', s: 'I ___ (must) get up early yesterday.', sz: '我昨天必須早起。', d: ['must', 'musted'] },
    { b: 'will', p: 'would', zh: '將', at: 305, g: 'aux', s: 'She said she ___ (will) call me.', sz: '她說她會打電話給我。', d: ['will', 'woud'] }
  ];
  VERBS.forEach(function (v) { v.key = v.b.toLowerCase().replace(/\s+/g, ''); });

  var LEVELS = [
    { n: 1, name: '翻卡', tip: '看原形，翻過來看過去式，聽兩個怎麼念。' },
    { n: 2, name: '選對的', tip: '三個裡面挑出正確的過去式。' },
    { n: 3, name: '補字母', tip: '補上缺少的字母。' },
    { n: 4, name: '整個拼', tip: '看原形，自己拼出過去式。' },
    { n: 5, name: '聽寫', tip: '聽過去式怎麼念，把它拼出來。' },
    { n: 6, name: '用在句子裡', tip: '在句子裡填上過去式。' }
  ];
  var MAX_LV = LEVELS.length;

  /* ---------- 範圍（冊次課次） ---------- */
  var BOOKS = { 1: '七上', 2: '七下', 3: '八上', 4: '八下', 5: '九上', 6: '九下' };
  function atLabel(at) {
    if (!at) return '國小';
    return (BOOKS[Math.floor(at / 100)] || '第 ' + Math.floor(at / 100) + ' 冊') + ' L' + (at % 100);
  }
  // 範圍選單：國小學過的 → 到七上 → 到七下 → 到八上第 1～6 課（看資料裡有哪些課自動產生）
  function ranges() {
    var ats = VERBS.map(function (v) { return v.at; }).filter(function (a) { return a; });
    var max = Math.max.apply(null, ats), out = [{ v: 0, label: '國小學過的' }], books = {};
    ats.forEach(function (a) { books[Math.floor(a / 100)] = 1; });
    Object.keys(books).map(Number).sort(function (a, b) { return a - b; }).forEach(function (b) {
      if (b === Math.floor(max / 100)) {
        var ls = {};
        ats.forEach(function (a) { if (Math.floor(a / 100) === b) ls[a] = 1; });
        Object.keys(ls).map(Number).sort(function (x, y) { return x - y; }).forEach(function (a) {
          out.push({ v: a, label: a === max ? '全部（到' + atLabel(a).replace(' L', '第 ') + ' 課）' : '到' + atLabel(a).replace(' L', '第 ') + ' 課' });
        });
      } else out.push({ v: b * 100 + 99, label: '到' + (BOOKS[b] || '第 ' + b + ' 冊') });
    });
    return out;
  }
  function maxAt() { return Math.max.apply(null, VERBS.map(function (v) { return v.at; })); }
  function inRange(v, limit) { return limit == null || v.at <= limit; }
  function groupWords(gid, limit) { return VERBS.filter(function (v) { return v.g === gid && inRange(v, limit); }); }
  function groupsIn(limit) { return GROUPS.filter(function (g) { return groupWords(g.id, limit).length; }); }
  function byKey(k) { for (var i = 0; i < VERBS.length; i++) if (VERBS[i].key === k) return VERBS[i]; return null; }
  function groupOf(id) { for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i].id === id) return GROUPS[i]; return null; }

  /* ---------- 答案 ---------- */
  function norm(s) { return String(s == null ? '' : s).replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase(); }
  function answers(v) { return [v.p].concat(v.alt || []).map(norm); }
  function isRight(v, text) { return answers(v).indexOf(norm(text)) >= 0; }
  function sayBase(v) { return v.sb || v.b; }
  function sayPast(v) { return v.sp || v.p; }

  // 原形和過去式不一樣的地方（過去式裡的位置，閉區間）。一樣時回傳 null
  function changed(v) {
    var a = v.b.toLowerCase(), b = v.p.toLowerCase();
    if (a === b || v.g === 'aux') return v.g === 'aux' && a !== b ? { from: 0, to: b.length - 1 } : null;
    var pre = 0;
    while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
    var suf = 0;
    while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
    if (pre + suf >= b.length) { var at = Math.max(0, Math.min(pre, b.length) - 1); return { from: at, to: at }; }   // 少了字母（meet → met、choose → chose）：標它前面那個
    return { from: pre, to: b.length - 1 - suf };
  }
  // 畫面用：把變的字母包起來（mark 由畫面決定）
  function marked(v, open, close) {
    var c = changed(v), p = v.p;
    if (!c) return p;
    return p.slice(0, c.from) + open + p.slice(c.from, c.to + 1) + close + p.slice(c.to + 1);
  }

  /* ---------- 第 2 關：選對的（錯誤選項） ---------- */
  var CVC = { hit: 1, let: 1, put: 1, set: 1, sit: 1, run: 1, swim: 1, win: 1, get: 1, begin: 1, forget: 1 };
  // 照一般動詞的規則加 ed（學生最常寫錯的樣子）
  function regular(b) {
    b = b.toLowerCase();
    if (CVC[b]) return b + b.slice(-1) + 'ed';
    if (/e$/.test(b)) return b + 'd';
    if (/[^aeiou]y$/.test(b)) return b.slice(0, -1) + 'ied';
    return b + 'ed';
  }
  function swapOught(p) {
    if (/aught$/.test(p)) return p.replace(/aught$/, 'ought');
    if (/ought$/.test(p)) return p.replace(/ought$/, 'aught');
    return '';
  }
  // 兩個錯誤選項（和答案、彼此都不同）
  function distractors(v) {
    var ok = answers(v), out = [];
    function add(x) { x = norm(x); if (x && ok.indexOf(x) < 0 && out.indexOf(x) < 0) out.push(x); }
    (v.d || []).forEach(add);
    add(regular(v.b));
    if (v.g === 'ought') add(swapOught(v.p));
    add(v.g === 'same' ? v.b + 's' : v.b);
    add(v.p + 'ed');
    return out.slice(0, 2);
  }

  /* ---------- 第 3 關：補字母 ---------- */
  var VOWELS = 'aeiou', CONS = 'bcdfghklmnprstwy';
  function letterIdx(s) { var a = []; for (var i = 0; i < s.length; i++) if (/[a-z]/i.test(s[i])) a.push(i); return a; }
  // 挖掉 1～2 個字母：優先挖「變了的地方」；長得一樣的字挖一個母音
  function blanks(v, rnd) {
    rnd = rnd || Math.random;
    var p = v.p, c = changed(v), idx = letterIdx(p), pos;
    if (c) {
      var reg = idx.filter(function (i) { return i >= c.from && i <= c.to; });
      if (reg.length <= 2) pos = reg;
      else { var st = Math.floor(rnd() * (reg.length - 1)); pos = [reg[st], reg[st + 1]]; }
    } else {
      var vow = idx.filter(function (i) { return VOWELS.indexOf(p[i].toLowerCase()) >= 0; });
      var from = vow.length ? vow : idx;
      pos = [from[Math.floor(rnd() * from.length)]];
    }
    if (!pos.length) pos = [idx[idx.length - 1]];
    return pos.sort(function (a, b) { return a - b; });
  }
  function shuffle(a, rnd) {
    rnd = rnd || Math.random; a = a.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  // 字母按鈕：缺的字母＋同類（母音／子音）的干擾字母，共 5 個
  function bank(v, pos, rnd) {
    var need = pos.map(function (i) { return v.p[i].toLowerCase(); }), out = need.slice(), pool = '';
    need.forEach(function (l) { pool += VOWELS.indexOf(l) >= 0 ? VOWELS : CONS; });
    var extra = shuffle(pool.split('').filter(function (l, i, a) { return a.indexOf(l) === i && need.indexOf(l) < 0; }), rnd);
    while (out.length < Math.max(4, need.length + 3) && extra.length) out.push(extra.shift());
    var b = shuffle(out, rnd);
    for (var t = 0; t < 5 && b.slice(0, need.length).join('') === need.join('') && b.length > 1; t++) b = shuffle(out, rnd);
    return b;
  }

  /* ---------- 第 6 關：句子 ---------- */
  function sentence(v) {
    var m = /^(.*?)___\s*\(([^)]*)\)(.*)$/.exec(v.s);
    if (!m) return null;
    return { before: m[1], base: m[2], after: m[3], full: m[1] + v.p + m[3] };
  }

  /* ---------- 出題順序：錯過的字先 ---------- */
  function order(words, rec, rnd) {
    var w = (rec && rec.w) || {};
    var mixed = shuffle(words, rnd);
    return mixed.map(function (v, i) { return { v: v, i: i, m: (w[v.key] && w[v.key].w) ? 1 : 0 }; })
      .sort(function (a, b) { return b.m - a.m || a.i - b.i; }).map(function (x) { return x.v; });
  }

  /* ---------- 紀錄 ----------
   * { v: 1, range: 上限, g: { 組別: { lv: 過了第幾關, d: 日期 } }, w: { 字: { w: 1＝最近錯過, m: 錯過幾次, t: 日期 } } } */
  function clean(s) {
    s = s && typeof s === 'object' ? s : {};
    if (!s.g || typeof s.g !== 'object') s.g = {};
    if (!s.w || typeof s.w !== 'object') s.w = {};
    s.v = 1;
    return s;
  }
  function levelOf(s, gid) { var g = s && s.g && s.g[gid]; return g && +g.lv > 0 ? Math.min(MAX_LV, +g.lv) : 0; }
  function passLevel(s, gid, lv, date) {
    clean(s);
    var g = s.g[gid] || (s.g[gid] = { lv: 0 });
    if (lv > (+g.lv || 0)) g.lv = Math.min(MAX_LV, lv);
    g.d = date;
    return g.lv;
  }
  // 第一次作答的結果：錯 → 標起來（下次先練）；對 → 拿掉標記
  function mark(s, key, ok, date) {
    clean(s);
    var r = s.w[key] || (s.w[key] = { w: 0, m: 0 });
    if (ok) r.w = 0; else { r.w = 1; r.m = (+r.m || 0) + 1; }
    r.t = date;
    return r;
  }
  function wrongWords(s, limit) {
    var w = (s && s.w) || {};
    return VERBS.filter(function (v) { return inRange(v, limit) && w[v.key] && w[v.key].w; });
  }
  // 可以玩的關：課堂模式全部開；其他人要先過前一關
  function unlocked(s, gid, lv, all) { return all || lv <= levelOf(s, gid) + 1; }

  return {
    GROUPS: GROUPS, VERBS: VERBS, LEVELS: LEVELS, MAX_LV: MAX_LV,
    atLabel: atLabel, ranges: ranges, maxAt: maxAt, inRange: inRange, groupWords: groupWords, groupsIn: groupsIn, byKey: byKey, groupOf: groupOf,
    norm: norm, answers: answers, isRight: isRight, sayBase: sayBase, sayPast: sayPast, changed: changed, marked: marked,
    regular: regular, distractors: distractors, blanks: blanks, bank: bank, shuffle: shuffle, sentence: sentence, order: order,
    clean: clean, levelOf: levelOf, passLevel: passLevel, mark: mark, wrongWords: wrongWords, unlocked: unlocked
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = VerbsCore;
