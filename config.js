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

  // 範本試算表：給其他老師「建立副本」用。
  // 貼上範本試算表的網址或 ID 都可以，程式會自動改成「建立副本」的網址。
  // 留空白的話，老師專區的「建立副本」按鈕會顯示「範本還沒設定」。
  TEMPLATE_SHEET: '',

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
  FETCH_TIMEOUT_SECONDS: 12
};

// 預設試算表讀不到時，暫時使用的範例句子（會當成預設冊別顯示）
var SAMPLE_DATA = [
  { lesson: 'L5', id: '1', cat: 'Dialogue', en: 'Wake up, Nick. Time for school. What are you doing?', zh: '醒來，Nick。該上學了。你正在做什麼？', tip: 'Time for + 名詞＝該做某事了；問「正在做什麼」用 What are you doing?' },
  { lesson: 'L5', id: '3', cat: 'Dialogue', en: "It's seven twenty. Hurry up.", zh: '七點二十分。快一點。', tip: '回答現在幾點：It\'s + 時間，不加 at' },
  { lesson: 'L5', id: '5', cat: 'Dialogue', en: "What time is the meeting? It's at 9 p.m.", zh: '會議是在幾點？在晚上九點。', tip: '活動「在幾點」舉行，時間前面要加 at' }
];
