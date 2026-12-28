/* ============================================================
 *  ⚙️ 設定區（老師可以直接修改這個檔案）
 *  學生頁面（index.html）和老師專區（teacher.html）共用這些設定。
 * ============================================================ */
var CONFIG = {
  // 網站名稱，會顯示在畫面標題，例如「英文朗讀練習｜七上 L5」
  SITE_TITLE: '英文朗讀練習',

  // 預設的 Google 試算表 ID（試算表網址中 /d/ 和 /edit 中間那一長串）
  // 學生網址沒有帶 ?sheet= 時，就讀這一份
  SHEET_ID: '1BFH_UDhkpYkuMEqFUBIeBNCQq5MccfkbcEyFREYWR68',

  // 冊別分頁的名稱和排列順序（試算表裡一冊一個分頁）
  // 畫面上只會顯示試算表裡真的有句子的分頁
  TABS: ['七上', '七下', '八上', '八下', '九上', '九下'],

  // 學生網址沒有帶 ?tab= 時，預設打開哪一冊
  DEFAULT_TAB: '七上',

  // 課本版本：試算表裡這個名稱的分頁（欄位：冊別、版本、備註）。
  // 有填的冊別，按鈕和標題會顯示「七上・康軒版」；沒有這個分頁或沒填，就只顯示冊別
  VERSION_TAB: '版本設定',

  // 範本試算表：給其他老師「建立副本」用。
  // 貼上範本試算表的網址或 ID 都可以，程式會自動改成「建立副本」的網址。
  // 留空白的話，老師專區的「建立副本」按鈕會顯示「範本還沒設定」。
  TEMPLATE_SHEET: '18RdE0-4xHswjWrTmmTYuZP3Y9WyG5yJY2cXqia28OIc',   // 「英文朗讀練習－範本（給其他老師複製）」，在老師的 AI 帳號

  // 通過門檻（百分比）：念對的字達到這個比例就算通過，例如 60 代表 60%
  PASS_THRESHOLD: 60,

  // 示範音檔的資料夾。檔名規則：audio/冊別/課次_編號.mp3，例如 audio/七上/L5_1.mp3
  // （只有預設試算表會使用這些 MP3；其他老師的試算表一律用電腦語音）
  AUDIO_FOLDER: 'audio/',

  // 電腦語音（沒有 MP3 時使用）的語速：慢速、正常（1 是原速）
  SLOW_RATE: 0.7,
  NORMAL_RATE: 0.95,

  // MP3 示範音檔慢速播放的倍率
  AUDIO_SLOW_RATE: 0.75,

  // 「錄音自己聽」最長錄幾秒
  MAX_RECORD_SECONDS: 30,

  // 「我來念」最長聽幾秒
  MAX_LISTEN_SECONDS: 20,

  // 讀取試算表最多等幾秒
  FETCH_TIMEOUT_SECONDS: 12,

  /* ---------- AI 幫忙聽（測試中，Cloudflare Workers AI） ---------- */
  // 平常「我來念」用手機內建的語音辨識（不用額度）。只有手機不支援語音辨識時（例如從 LINE 打開），
  // 「我來念」才改成錄音交給 Cloudflare 的 AI（Whisper）聽，一樣標出沒念清楚的字。
  // AI 的轉接程式放在 Cloudflare 測試站（english-hub-preview）上，正式網站（GitHub Pages）也呼叫它。
  // 測試站沒有轉接程式或 AI 沒開時，「我來念」和原本一樣（不支援就顯示不支援）。
  // 改成空白 '' 就完全關掉這個功能。
  AI_ASR_URL: 'https://english-hub-preview.pages.dev/api/asr',
  // 一句最長錄幾秒（念完停一下會自動結束）
  AI_ASR_MAX_SECONDS: 12,
  // 一台裝置一天最多用幾次（免費額度是全站共用的，避免一個人用光）。0＝不限制
  AI_ASR_DAILY_LIMIT: 60,
  // 等 AI 回答最多幾秒
  AI_ASR_TIMEOUT_SECONDS: 20,

  /* ---------- 文法練習（grammar.html） ---------- */
  // 題庫的分頁名稱（欄位：冊別、課次、文法點、題號、題型、題目、選項、答案、解析）。沒有這個分頁，首頁就不顯示「文法練習」
  GRAMMAR_TAB: '文法題庫',
  // 教學卡的分頁名稱（欄位：冊別、課次、文法點、卡片、變化、積木句、中文、重點）。沒有也可以，只是不能「看重點」
  GRAMMAR_CARD_TAB: '文法教學',
  // 一局每種題型出幾題（加起來就是一局的題數）：two 二選一、order 重組、culprit 抓兇手、four 四選一
  GRAMMAR_ROUND: { two: 4, order: 2, culprit: 1, four: 1 },

  /* ---------- 會考單字本（exam.html） ---------- */
  // 試算表的分頁名稱（欄位：課次（填主題）、編號、單字、詞性、中文、必背（基本 1200 字打勾）、備註、例句、例句翻譯，
  //   選用的「不要當選項」：例句填空時放進句子也說得通的字，用「、」分開）
  EXAM_TAB: '會考單字',
  // 每一屆的會考日期（大約日期就好，公布正式日期後再改）。學生選年級後，自動找到自己那一屆：
  // 8 月起算新學年，例如 2026 年 9 月的九年級考 2027 年、八年級考 2028 年、七年級考 2029 年。
  // 每年記得在最後加上新的一屆；沒列到的年份會用「那一年的 5 月 15 日」估算
  EXAM_DATES: ['2027-05-15', '2028-05-13', '2029-05-19'],
  // 背完目標提前幾天：建議在會考前這麼多天把單字背完，剩下的時間總複習
  EXAM_FINISH_BEFORE_DAYS: 30,
  EXAM_DAILY_OPTIONS: [5, 10, 15, 20],   // 每天新字數的選項
  EXAM_DAILY_DEFAULT: 5,                 // 預設每天幾個新字
  EXAM_INTERVALS: [1, 2, 4, 7, 15, 30],  // 6 個複習盒子：答對後隔幾天再複習
  EXAM_REVIEW_MAX: 30,                   // 每天最多複習幾個字；待複習超過這個數字時，先暫停新字
  EXAM_COMEBACK_REVIEW: 5,               // 好幾天沒來時，今天先複習幾個就好
  EXAM_GROUP_SIZE: 5,                    // 新字幾個一組學
  EXAM_BOOK_PASS: 2,                     // 錯題本：不同的兩次作答都答對（連續幾次）就「畢業」
  EXAM_WEEKLY_COUNT: 20,                 // 每週挑戰（週六、週日開放）幾題
  EXAM_SCREEN_COUNT: 10,                 // 快速篩選：每個主題測幾題
  EXAM_SCREEN_PASS: 9,                   // 快速篩選：答對幾題以上，就把這個主題剩下的字也一起放進複習

  /* ---------- 單字小考小幫手（quiz.html，給導師早自修考單字用） ---------- */
  // 單字來自「冊別＋附錄」分頁（例如「八上附錄」），欄位：課次、編號、單字、詞性、中文、念法
  // 「念法」有填就念念法（例如 P M、autumn, fall），沒填就念單字。這些分頁和「八上單字」無關
  QUIZ_TAB_SUFFIX: '附錄',
  QUIZ_COUNT: 5,              // 一次考幾個字
  QUIZ_REPEAT: 3,             // 每個字念幾次
  QUIZ_GAP_SECONDS: 3,        // 每次念完停幾秒再念下一次
  QUIZ_ANSWER_SECONDS: 20,    // 念完之後給學生寫的秒數（倒數完自動下一題）
  QUIZ_RATE: 0.75,            // 念單字的語速（1 是正常速度，越小越慢）
  // 網址沒帶設定時預設的班級、冊別、考法（en＝聽英文、zh＝看中文）、一課剩不到 5 個字時（next＝接著考下一課、fill＝用本課複習補滿）
  QUIZ_DEFAULT: { class: '809', book: '八上', mode: 'en', end: 'next' },

  /* ---------- 單字對戰（battle.html） ---------- */
  // 單字分頁的名稱＝冊別＋這幾個字，例如「八上單字」
  WORD_TAB_SUFFIX: '單字',

  // 每一題的作答秒數；「聽發音」的題目會再多給幾秒
  // 難度：輕鬆（不計時）、一般（BATTLE_SECONDS）、挑戰（BATTLE_SECONDS_HARD）、極限（BATTLE_SECONDS_EXTREME）
  BATTLE_SECONDS: 10,
  BATTLE_SECONDS_HARD: 6,
  BATTLE_SECONDS_EXTREME: 4,
  BATTLE_LISTEN_BONUS_SECONDS: 3,
  // 挑戰、極限會越打越快：連擊每多 BATTLE_SPEEDUP_COMBO 次，秒數少 BATTLE_SPEEDUP_SECONDS 秒，
  // 最少 BATTLE_MIN_SECONDS 秒；答錯（連擊歸零）就恢復原本的秒數。輕鬆、一般不會加速
  BATTLE_SPEEDUP_COMBO: 3,
  BATTLE_SPEEDUP_SECONDS: 0.5,
  BATTLE_MIN_SECONDS: 2.5,

  // 隱藏魔王：在「一般」以上的難度打倒某一課的魔王，就會出現這一課的隱藏魔王
  // 題目用這一課所有單字（不只必背），一開始就出拼字題
  HIDDEN_BOSS_HP_RATE: 1.5,        // 魔王血量是一般魔王的幾倍
  HIDDEN_BOSS_DAMAGE: 10,          // 答錯或時間到，學生扣幾滴血（一般魔王是 BOSS_DAMAGE）
  HIDDEN_SHOW_ANSWER_SECONDS: 1,   // 答錯時，正確答案顯示幾秒

  // 一場對戰只練幾個字（不是整課隨機抽）：先挑比較不熟的、還沒練過的（必背優先），再配一兩個熟的字；
  // 連打幾場會換不同的字。同一個字會由簡單到難再出現：看英文 → 看中文／聽發音 → 拼一個字母 → 拼兩個字母
  BATTLE_DECK_SIZE: 7,
  HIDDEN_DECK_SIZE: 10,            // 隱藏魔王一場練幾個字
  BATTLE_SPELL2_BONUS_SECONDS: 2,  // 要拼兩個字母的題目多給幾秒
  EASY_ANSWER_MORE_SECONDS: 1,     // 「輕鬆」答錯時，正確答案多顯示幾秒

  // 血量：學生比魔王多，答錯扣得少，讓每個學生都打得贏
  // 魔王的血量會依單字數調整（單字很少時打得比較快），最多就是 BOSS_HP
  HERO_HP: 160,
  BOSS_HP: 120,
  BASE_DAMAGE: 8,          // 答對一題，魔王扣幾滴血（連擊越多，傷害越高，最多 2.2 倍）
  BOSS_DAMAGE: 7,          // 答錯或時間到，學生扣幾滴血

  // 答錯時，正確答案顯示幾秒
  SHOW_ANSWER_SECONDS: 1.5,

  // 雙人搶答（同一台裝置兩人比賽）：每題秒數照選的難度；先答對的人攻擊對方
  DUEL_HP: 100,               // 兩邊的血量（答對一題扣對方 BASE_DAMAGE，連續搶到會越打越痛）
  DUEL_HANDICAP_RATE: 0.3,    // 讓分時，被讓的一方血量多幾成（0.3＝多 30%）
  DUEL_LOCK_SECONDS: 1,       // 答錯的一方選項鎖住幾秒

  // 單字對戰念單字的語速（1 是正常速度，越小越慢）
  WORD_RATE: 0.8,
  // 停掉上一個語音後，隔多久（毫秒）才念下一個，避免單字開頭被吃掉
  SPEAK_AFTER_CANCEL_MS: 100,

  // 意思幾乎一樣、不要同時當選項的中文（一組一行，寫試算表「中文」欄裡的寫法，分號隔開的每個意思都算）
  // 中文完全一樣、只差「去、在、的、一下」這類字（休息／休息一下），網站會自己判斷，不用寫在這裡
  BATTLE_SAME_MEANING: [
    ['尋找', '找到', '發現'],
    ['美好的', '極好的', '很棒的'],
    ['大的', '巨大的'],
    ['大量的', '許多的', '很多的'],
    ['說', '談話', '告訴'],
    ['旅行', '旅遊', '旅遊行程'],
    ['醒來', '起床', '快起床']
  ],

  /* ---------- 單字練習（vocab.html） ---------- */
  // 學習模式一組幾個單字（認識 → 跟著念 → 選擇題 → 拼字，一組做完再換下一組）
  VOCAB_GROUP_SIZE: 5,
  // 「今日複習」一次幾個單字（挑星星最少、最久沒練的）
  VOCAB_REVIEW_COUNT: 10,
  // 配對遊戲一次幾組（英文、中文各幾張）；配錯一次加幾秒
  MATCH_PAIRS: 6,
  MATCH_PENALTY_SECONDS: 1,
  // 認識單字時念例句的語速
  SENTENCE_RATE: 0.85
};

// 單字對戰讀不到試算表（或試算表裡還沒有單字分頁）時，用這 10 個範例單字試玩
// 欄位：課次、編號、單字、詞性、中文、必背（true＝必背）、備註
var SAMPLE_WORDS = [
  { lesson: 'L5', id: '1', en: 'trip', pos: 'n.', zh: '旅行', must: true, note: '' },
  { lesson: 'L5', id: '2', en: 'vacation', pos: 'n.', zh: '假期', must: true, note: '' },
  { lesson: 'L5', id: '3', en: 'group', pos: 'n.', zh: '團體；群組', must: true, note: '' },
  { lesson: 'L5', id: '4', en: 'decide', pos: 'v.', zh: '決定', must: true, note: '' },
  { lesson: 'L5', id: '5', en: 'cost', pos: 'v.', zh: '花費（金錢）', must: true, note: '' },
  { lesson: 'L5', id: '6', en: 'market', pos: 'n.', zh: '市場', must: false, note: '' },
  { lesson: 'L5', id: '7', en: 'railway', pos: 'n.', zh: '鐵路', must: false, note: '' },
  { lesson: 'L5', id: '8', en: 'cash', pos: 'n.', zh: '現金', must: true, note: '' },
  { lesson: 'L6', id: '1', en: 'convenient', pos: 'adj.', zh: '方便的', must: true, note: '' },
  { lesson: 'L6', id: '2', en: 'wonderful', pos: 'adj.', zh: '極好的', must: false, note: '' }
];

// 預設試算表讀不到時，暫時使用的範例句子（會當成預設冊別顯示）
var SAMPLE_DATA = [
  { lesson: 'L5', id: '1', cat: 'Dialogue', en: 'Wake up, Nick. Time for school. What are you doing?', zh: '醒來，Nick。該上學了。你正在做什麼？', tip: 'Time for + 名詞＝該做某事了；問「正在做什麼」用 What are you doing?' },
  { lesson: 'L5', id: '3', cat: 'Dialogue', en: "It's seven twenty. Hurry up.", zh: '七點二十分。快一點。', tip: '回答現在幾點：It\'s + 時間，不加 at' },
  { lesson: 'L5', id: '5', cat: 'Dialogue', en: "What time is the meeting? It's at 9 p.m.", zh: '會議是在幾點？在晚上九點。', tip: '活動「在幾點」舉行，時間前面要加 at' }
];
