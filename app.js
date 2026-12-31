/* ============================================================
 *  學生頁面主程式（一般不需要修改）
 *  設定請改 config.js
 * ============================================================ */
(function () {
  'use strict';

  // 禁止兩指縮放（CSS 的 touch-action 之外，iPhone Safari 另外擋）
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var HAS_TTS = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  var STORE_KEY = 'enReadingPractice.v2';           // 進度：{ best: { "試算表ID|冊別|課次_編號": 最高分 } }
  var OLD_STORE_KEY = 'enReadingPractice.v1';       // 舊版進度：{ best: { "課次_編號": 最高分 } }
  var LEGACY_TAB = '七上';                           // 舊版進度一律當成「預設試算表的七上」
  var SET_KEY = 'enReadingPractice.settings.v1';
  var STARS_KEY = 'enReadingPractice.stars.v1';    // 新模式的星星：{ chunk: { "試算表ID|冊別|課次_編號": 1 }, puzzle: {...} }
  var MODES = [
    // ic：icons.js 的圖示（舊手機看不到 🪜、🧩 這類比較新的表情符號，會變成方塊）；icon 是沒有 icons.js 時的備用
    { id: 'read', ic: 'mic', icon: '🎤', label: '朗讀' },
    { id: 'chunk', ic: 'list', icon: '📶', label: '分段跟讀' },
    { id: 'puzzle', ic: 'shuffle', icon: '🔀', label: '句子重組' }
  ];
  var CAT_LABEL = { dialogue: '對話', reading: '閱讀', vocabulary: '單字', grammar: '文法', sentence: '句型', song: '歌曲' };

  function loadJSON(k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v || d; } catch (e) { return d; } }
  function saveJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 私密模式等情況存不了就算了 */ } }
  // 課堂模式（教室大螢幕、共用裝置）：朗讀分數和分段跟讀、句子重組的星星都只放在這次打開的頁面裡，
  // 不讀、也不寫這台裝置的個人紀錄（enReadingPractice.v2、stars.v1）。設定（語速、冊別…）照常保存。
  var CLASS_MODE = !!(window.WordKit && WordKit.CLASS_MODE);
  function saveRecord(k, v) { if (!CLASS_MODE) saveJSON(pk(k), v); }
  // 全站學習者（learner.js）：個人紀錄的 key。「我的學習」用原本的 key，其他學習者各自一份。
  var LR = window.Learner || null;
  function pk(k) { return LR ? LR.key(k) : k; }
  function isDefaultLearner() { return !LR || LR.isDefault(); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel, el) { return (el || document).querySelector(sel); }
  function $all(sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); }

  // 讀取進度；第一次使用新版時，把舊版進度搬成「預設試算表的七上」
  function loadStore() {
    if (CLASS_MODE) return { best: {} };
    var store = loadJSON(pk(STORE_KEY), null);
    if (store && store.best) return store;
    store = { best: {} };
    // 很舊的進度只屬於「我的學習」（新增的學習者從空白開始，不複製別人的紀錄）
    var old = isDefaultLearner() ? loadJSON(OLD_STORE_KEY, null) : null;
    if (old && old.best) {
      Object.keys(old.best).forEach(function (k) {
        store.best[CONFIG.SHEET_ID + '|' + LEGACY_TAB + '|' + k] = old.best[k];
      });
    }
    saveJSON(pk(STORE_KEY), store);
    return store;
  }

  function loadStars() {
    var s = CLASS_MODE ? {} : loadJSON(pk(STARS_KEY), {});
    if (!s || typeof s !== 'object') s = {};
    MODES.forEach(function (m) { if (m.id !== 'read' && (!s[m.id] || typeof s[m.id] !== 'object')) s[m.id] = {}; });
    return s;
  }

  var params = new URLSearchParams(location.search);
  var rawSheet = params.get('sheet');
  // 每日練習（階段 2a）：?daily=1 打開這一課的今日練習；&step=read 直接到念句子
  var DC = window.DailyCore || null;
  var wantDaily = params.get('daily') === '1';
  var wantDailyRead = wantDaily && params.get('step') === 'read';
  // 從首頁進單字練習、對戰，按返回回來時帶 home=1：留在首頁（不收起入口），冊別、課次照帶回來的。
  // 用過就從網址拿掉，學生重新整理、把網址傳出去時還是原本的樣子。
  var wantHome = params.get('home') === '1';
  if (wantHome) {
    try { var hu = new URL(location.href); hu.searchParams.delete('home'); history.replaceState(null, '', hu.pathname + hu.search + hu.hash); } catch (e) {}
  }
  var sheetId = rawSheet ? SheetLoader.extractSheetId(rawSheet) : CONFIG.SHEET_ID;

  var state = {
    sheetId: sheetId,
    isDefault: sheetId === CONFIG.SHEET_ID,
    sheetTitle: '',
    usingSample: false,
    tabs: [],              // 有句子的冊別分頁
    versions: {},          // 課本版本 { 七上: '康軒' }（「版本設定」分頁，畫面顯示用）
    tab: null,             // 目前的冊別
    rows: [],              // 目前冊別的句子
    lessons: [],
    current: null,         // 目前的課次
    cards: [],
    names: {},
    store: loadStore(),
    stars: loadStars(),
    settings: Object.assign({ hideZh: false, speed: 'normal', voiceURI: '', lastTab: {}, mode: 'read' }, loadJSON(SET_KEY, {})),
    wordTabs: {},          // 單字分頁的 CSV { 七上: csv }（每日練習挑單字用）
    wordCache: {},
    daily: null,           // 目前這一課今天的計畫 { scope, store, rec, plan }
    dailyRead: false,      // 正在「今日練習・念句子」
    dailySaveFail: false,  // 每日練習的進度存不進去（私密瀏覽、空間不夠）
    active: null,          // 目前正在進行的動作（播放、辨識、錄音）
    audioExists: {}        // 各句 MP3 是否存在：true / false / null(還不知道)
  };
  if (!state.settings.lastTab || typeof state.settings.lastTab !== 'object') state.settings.lastTab = {};
  if (!MODES.some(function (m) { return m.id === state.settings.mode; }) || !window.PracticeModes) state.settings.mode = 'read';

  function tabName() { return state.tab ? state.tab.name : ''; }
  // 上次用的冊別、課次（依學習者）：「我的學習」的冊別照舊存在 settings.v1 的 lastTab（退回舊版也看得到），
  // 其他學習者存在自己的 prefs；課次是新功能，每個人都存在自己的 prefs（我的學習＝enReadingPractice.prefs.v1）。
  function lastTabGet() {
    if (!isDefaultLearner()) return LR.pref('lastTab', state.sheetId);
    return state.settings.lastTab[state.sheetId];
  }
  function lastTabSet(name) {
    if (!isDefaultLearner()) { if (!CLASS_MODE) LR.setPref('lastTab', state.sheetId, name); return; }
    state.settings.lastTab[state.sheetId] = name;
    saveSettings();
  }
  function lastLessonGet(tab) { return LR && !CLASS_MODE ? LR.pref('lastLesson', state.sheetId + '|' + tab) : undefined; }
  function lastLessonSet(tab, lesson) { if (LR && !CLASS_MODE && !state.usingSample) LR.setPref('lastLesson', state.sheetId + '|' + tab, lesson); }
  // 畫面上顯示的冊別（加上課本版本）；進度、網址、MP3 路徑都還是用原本的分頁名稱
  function bookLabel(name) { return SheetLoader.bookLabel(name, state.versions); }
  function progKey(r) { return state.sheetId + '|' + tabName() + '|' + r.lesson + '_' + r.id; }
  function useAudioFiles() { return state.isDefault && !state.usingSample; }
  function audioUrl(r) {
    return CONFIG.AUDIO_FOLDER + encodeURIComponent(tabName()) + '/' + encodeURIComponent(r.lesson + '_' + r.id) + '.mp3';
  }
  function lessonLabel(l) { var m = /^L(\d+)$/i.exec(l); return m ? '第 ' + m[1] + ' 課' : l; }
  function lessonRows(l) {
    var rows = state.rows.filter(function (r) { return r.lesson === (l || state.current); });
    // 今日練習念句子時：只顯示今天的句子（依計畫的順序）
    if (!l && state.dailyRead && state.daily) {
      rows = state.daily.plan.sents.map(function (k) { return rows.filter(function (r) { return DC.sentKey(r) === k; })[0]; }).filter(Boolean);
    }
    return rows;
  }
  function bestOf(r) { var v = state.store.best[progKey(r)]; return typeof v === 'number' ? v : null; }
  function isPassed(r) { var b = bestOf(r); return b !== null && b >= CONFIG.PASS_THRESHOLD; }
  function mode() { return state.settings.mode; }
  function hasStar(m, r) { return !!(state.stars[m] && state.stars[m][progKey(r)]); }
  function setStar(m, r) {
    if (!state.stars[m]) state.stars[m] = {};
    state.stars[m][progKey(r)] = 1;
    // 存檔前先讀最新的（同一位學習者在另一個分頁拿到的星星也留著）
    if (CLASS_MODE) return;
    var disk = loadJSON(pk(STARS_KEY), {});
    if (disk && typeof disk === 'object') {
      Object.keys(disk).forEach(function (mm) {
        if (!disk[mm] || typeof disk[mm] !== 'object') return;
        if (!state.stars[mm] || typeof state.stars[mm] !== 'object') state.stars[mm] = {};
        Object.keys(disk[mm]).forEach(function (kk) { if (disk[mm][kk]) state.stars[mm][kk] = disk[mm][kk]; });
      });
    }
    saveRecord(STARS_KEY, state.stars);
  }
  // 朗讀最高分：存檔前先讀最新的，每一句取較高的分數（同一位學習者開兩個分頁時，不會蓋掉另一邊的分數）
  function saveStoreMerged() {
    if (CLASS_MODE) return;
    var disk = loadJSON(pk(STORE_KEY), null);
    if (disk && disk.best && typeof disk.best === 'object') {
      Object.keys(disk.best).forEach(function (kk) {
        var v = disk.best[kk];
        if (typeof v === 'number' && !(state.store.best[kk] >= v)) state.store.best[kk] = v;
      });
      Object.keys(disk).forEach(function (f) { if (f !== 'best' && !(f in state.store)) state.store[f] = disk[f]; });
    }
    saveRecord(STORE_KEY, state.store);
  }
  // 目前模式下，這一句算不算完成（朗讀看分數，其他模式看星星）
  function isDone(r) { return mode() === 'read' ? isPassed(r) : hasStar(mode(), r); }

  /* ---------------- 提示訊息 ---------------- */
  var MSG = {
    unsupported: '😢 這個瀏覽器不支援語音辨識，「我來念」沒辦法使用。\n請改用 Chrome（Android）或 Safari（iPhone）開啟。',
    offline: '📶 目前沒有網路。「我來念」的語音辨識需要網路，請連上 Wi-Fi 或行動網路後再試一次。',
    micDenied: '🎤 沒有麥克風權限，請先允許網站使用麥克風：\n・Android（Chrome）：點網址列左邊的圖示 →「權限」→ 麥克風 → 允許，再重新整理。\n・iPhone（Safari）：點網址列左邊的「大小」(aA) 圖示 →「網站設定」→ 麥克風 → 允許，再重新整理。\n・也可以到手機「設定」裡，確認瀏覽器可以使用麥克風。',
    serviceDenied: '🎤 語音辨識沒有開啟或沒有權限：\n・iPhone：請到「設定 → 一般 → 鍵盤」打開「啟用聽寫」，並允許 Safari 使用麥克風（點網址列「大小」(aA) →「網站設定」→ 麥克風 → 允許）。\n・Android：請允許 Chrome 使用麥克風後重新整理。',
    noSpeech: '🤫 沒有聽到聲音。\n請把手機靠近嘴巴、大聲一點，按下「我來念」之後再開始念喔！',
    noMic: '🎙️ 找不到麥克風，或麥克風正在被其他 App 使用（例如通話、錄音、視訊）。\n請關掉其他 App 後再試一次。',
    network: '📶 網路連線有問題，語音辨識需要網路。\n請確認 Wi-Fi 或行動網路正常後再試一次。',
    noRecorder: '😢 這個瀏覽器不支援錄音。\n請改用 Chrome（Android）或 Safari（iPhone）開啟。',
    insecure: '🔒 這個網址不是 https，瀏覽器不允許使用麥克風。請用 GitHub Pages 的 https 網址開啟。',
    noTTS: '😢 這個瀏覽器不支援朗讀功能，請改用 Chrome（Android）或 Safari（iPhone）開啟。',
    aiSwitch: '🔁 這支手機的語音辨識用不了，已經換成 AI 幫你聽。\n請再按一次「我來念」。',
    aiQuota: '😴 今天的 AI 額度用完了，明天早上 8 點以後就可以再用。\n現在可以先按「聽示範」跟著念，或用「錄音自己聽」。',
    aiDevice: '🙂 這台裝置今天已經請 AI 聽很多次了，明天再來！\n現在可以先按「聽示範」跟著念，或用「錄音自己聽」。',
    aiBusy: '⏳ 現在很多人同時在用 AI，請等一下再按一次「我來念」。',
    aiTooLong: '✂️ 這次錄得太長了，請只念這一句，念完停一下就好。',
    aiFailed: '😵 AI 這次沒有聽清楚，請再按一次「我來念」試試看。',
    aiNetwork: '📶 網路連線有問題，AI 沒有收到你的聲音。請確認網路正常後再試一次。'
  };
  function aiErrorMsg(e) {
    switch (e && e.code) {
      case 'mic': return micErrorMsg(e.cause);
      case 'unsupported': case 'off': return MSG.unsupported;
      case 'quota': return MSG.aiQuota;
      case 'busy': return MSG.aiBusy;
      case 'too-long': return MSG.aiTooLong;
      case 'network': case 'timeout': return MSG.aiNetwork;
      default: return MSG.aiFailed;
    }
  }

  function recErrorMsg(code) {
    switch (code) {
      case 'not-allowed': return MSG.micDenied;
      case 'service-not-allowed': return MSG.serviceDenied;
      case 'no-speech': return MSG.noSpeech;
      case 'audio-capture': return MSG.noMic;
      case 'network': return MSG.network;
      case 'language-not-supported': return '😢 這個瀏覽器不支援英文語音辨識。\n請改用 Chrome（Android）或 Safari（iPhone）開啟。';
      default: return '😵 語音辨識發生問題（' + code + '），請再按一次「我來念」試試看。';
    }
  }
  function micErrorMsg(err) {
    var n = err && err.name;
    if (n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError') return MSG.micDenied;
    if (n === 'NotFoundError' || n === 'OverconstrainedError' || n === 'DevicesNotFoundError') return MSG.noMic;
    if (n === 'NotReadableError' || n === 'TrackStartError' || n === 'AbortError') return MSG.noMic;
    return '😵 麥克風開啟失敗（' + (n || '未知原因') + '），請重新整理後再試一次。';
  }

  function notice(html, opts) {
    opts = opts || {};
    if (opts.id) { var old = document.getElementById('notice-' + opts.id); if (old) old.remove(); }
    var div = document.createElement('div');
    div.className = 'notice' + (opts.warn ? ' warn' : '');
    if (opts.id) div.id = 'notice-' + opts.id;
    div.innerHTML = html + '<button type="button" class="x" aria-label="關閉">✕</button>';
    $('.x', div).addEventListener('click', function () { div.remove(); });
    $('#notices').appendChild(div);
    return div;
  }
  function removeNotice(id) { var n = document.getElementById('notice-' + id); if (n) n.remove(); }

  function showMsg(card, text, info) {
    var m = $('.msg', card.el);
    m.textContent = text;
    m.className = 'msg' + (info ? ' info' : '');
    m.hidden = false;
    if (!info) dailyTrouble(card);
  }
  function clearMsg(card) { $('.msg', card.el).hidden = true; }

  /* ---------------- 電腦語音（speechSynthesis） ---------------- */
  // 聲音清單在 voices.js（和單字對戰共用）
  var voiceCache = [];
  function englishVoices() { return EnVoices.list(); }

  function currentVoice() {
    if (!voiceCache.length) voiceCache = englishVoices();
    return EnVoices.pick(state.settings.voiceURI, voiceCache);
  }

  function fillVoiceSelect() {
    voiceCache = englishVoices();
    var sel = $('#voiceSelect');
    if (!HAS_TTS) { sel.innerHTML = '<option>不支援朗讀</option>'; sel.disabled = true; return; }
    sel.innerHTML = EnVoices.optionsHtml(voiceCache, '⭐ ');
    var exists = voiceCache.some(function (v) { return v.voiceURI === state.settings.voiceURI; });
    sel.value = exists ? state.settings.voiceURI : '';
  }

  function setupVoices() {
    fillVoiceSelect();
    if (!HAS_TTS) return;
    if (speechSynthesis.addEventListener) speechSynthesis.addEventListener('voiceschanged', fillVoiceSelect);
    else speechSynthesis.onvoiceschanged = fillVoiceSelect;
    setTimeout(fillVoiceSelect, 600);
    setTimeout(fillVoiceSelect, 2000);
    $('#voiceSelect').addEventListener('change', function (e) {
      state.settings.voiceURI = e.target.value;
      saveSettings();
      stopAll();
      speak("Hello! Let's read together.", rateTTS());
    });
  }

  function saveSettings() { saveJSON(SET_KEY, state.settings); }
  function rateTTS() { return state.settings.speed === 'slow' ? CONFIG.SLOW_RATE : CONFIG.NORMAL_RATE; }

  function speak(text, rate, onend) {
    if (!HAS_TTS) { if (onend) onend(new Error('no tts')); return false; }
    try { speechSynthesis.cancel(); } catch (e) { /* 忽略 */ }
    var u = new SpeechSynthesisUtterance(text);
    var v = currentVoice();
    if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = 'en-US'; }
    u.rate = rate;
    var called = false;
    function end() { if (!called) { called = true; if (onend) onend(); } }
    u.onend = end;
    u.onerror = end;
    speechSynthesis.speak(u);
    // Chrome 有時會卡在暫停狀態
    if (speechSynthesis.paused) speechSynthesis.resume();
    return true;
  }

  // iPhone 要在第一次點擊時先「喚醒」語音，之後才能自動改用電腦語音
  function unlockTTSOnce() {
    if (!HAS_TTS) return;
    var done = false;
    function unlock() {
      if (done) return;
      done = true;
      try {
        if (!speechSynthesis.speaking) {
          var u = new SpeechSynthesisUtterance(' ');
          u.volume = 0;
          speechSynthesis.speak(u);
        }
      } catch (e) { /* 忽略 */ }
      document.removeEventListener('touchend', unlock, true);
      document.removeEventListener('click', unlock, true);
    }
    document.addEventListener('touchend', unlock, true);
    document.addEventListener('click', unlock, true);
  }

  /* ---------------- 共用：停止目前所有動作 ---------------- */
  function stopAll() {
    var a = state.active;
    state.active = null;
    if (a) { try { a.stop(); } catch (e) { console.warn(e); } }
    if (HAS_TTS) { try { speechSynthesis.cancel(); } catch (e) { /* 忽略 */ } }
    $all('.w.speaking').forEach(function (w) { w.classList.remove('speaking'); });
  }

  function setBtn(btn, icon, label, on) {
    btn.innerHTML = '<span class="ic" aria-hidden="true">' + icon + '</span><span>' + label + '</span>';
    btn.classList.toggle('on', !!on);
  }

  /* ---------------- 1. 點單字念單字 ---------------- */
  function speakWord(card, idx, span) {
    if (!HAS_TTS) { showMsg(card, MSG.noTTS); return; }
    var w = card.words[idx];
    if (!w) return;
    stopAll();
    span.classList.add('speaking');
    speak(w.speak, Math.min(rateTTS(), 0.85), function () { span.classList.remove('speaking'); });
  }

  /* ---------------- 2. 聽示範 ---------------- */
  function playDemo(card) {
    if (state.active && state.active.type === 'listen' && state.active.card === card) { stopAll(); return; }
    stopAll();
    clearMsg(card);
    var r = card.row, slow = state.settings.speed === 'slow';
    var url = useAudioFiles() ? audioUrl(r) : null;
    var btn = $('.btn-listen', card.el);
    var audio = null, fell = false;
    var me = {
      type: 'listen', card: card,
      stop: function () {
        if (audio) { try { audio.pause(); } catch (e) { /* 忽略 */ } audio = null; }
        setBtn(btn, '🔊', '聽示範');
      }
    };
    function done() {
      if (state.active !== me) return;
      state.active = null;
      audio = null;
      setBtn(btn, '🔊', '聽示範');
    }
    function useTTS() {
      if (state.active !== me) return;
      audio = null;
      if (!speak(r.en, rateTTS(), done)) { done(); showMsg(card, MSG.noTTS); }
    }
    state.active = me;
    setBtn(btn, '⏹️', '停止', true);

    if (!url || state.audioExists[url] === false) { useTTS(); return; }

    audio = new Audio(url);
    audio.preload = 'auto';
    var rate = slow ? CONFIG.AUDIO_SLOW_RATE : 1;
    try { audio.preservesPitch = true; audio.webkitPreservesPitch = true; audio.mozPreservesPitch = true; } catch (e) { /* 忽略 */ }
    audio.playbackRate = rate;
    function fallback() {
      if (fell || state.active !== me) return;
      fell = true;
      state.audioExists[url] = false;
      useTTS();
    }
    audio.addEventListener('playing', function () { if (audio) audio.playbackRate = rate; state.audioExists[url] = true; });
    audio.addEventListener('loadedmetadata', function () { if (audio) audio.playbackRate = rate; });
    audio.addEventListener('ended', done);
    audio.addEventListener('error', fallback);
    var p = audio.play();
    if (p && p.catch) p.catch(function (err) { if (!err || err.name !== 'AbortError') fallback(); });
  }

  // 事先檢查每一句有沒有 MP3，點下去時就能直接用對的方式播放。
  // 先只問每一課的第 1 句：沒有就當成這一課都沒有 MP3（不再一句一句問，省下十幾個沒用的連線，
  // iPhone 也不會因為等 MP3 失敗才改用電腦語音而沒聲音）；第 1 句有，才檢查這一課的其他句子
  function headAudio(url, cb) {
    state.audioExists[url] = null;
    fetch(url, { method: 'HEAD', cache: 'no-cache' })
      .then(function (res) {
        var type = res.headers.get('content-type') || '';
        state.audioExists[url] = res.ok && !/text\/html/i.test(type);
        if (cb) cb(state.audioExists[url]);
      })
      .catch(function () { state.audioExists[url] = null; });
  }
  function probeAudio(rows) {
    if (!useAudioFiles() || location.protocol === 'file:' || !window.fetch) return;
    var seen = {};
    rows.forEach(function (r) {
      if (seen[r.lesson]) return;
      seen[r.lesson] = true;
      var all = lessonRows(r.lesson), lead = all[0];
      if (!lead) return;
      var rest = rows.filter(function (x) { return x.lesson === r.lesson && x !== lead; });
      function others(has) {
        rest.forEach(function (x) {
          var url = audioUrl(x);
          if (url in state.audioExists && state.audioExists[url] !== null) return;
          if (has) headAudio(url); else state.audioExists[url] = false;
        });
      }
      var leadUrl = audioUrl(lead);
      if (leadUrl in state.audioExists) { if (state.audioExists[leadUrl] !== null) others(state.audioExists[leadUrl]); return; }
      headAudio(leadUrl, others);
    });
  }

  /* ---------------- 3. 我來念（語音辨識） ---------------- */
  function startSpeak(card) {
    if (state.active && (state.active.type === 'rec' || state.active.type === 'ai') && state.active.card === card) { state.active.finish(); return; }
    if (useAi()) { startAi(card); return; }   // 手機不支援語音辨識時，改用 AI 聽（見 3b）
    stopAll();
    clearMsg(card);
    if (!SR) { showMsg(card, MSG.unsupported); return; }
    if (!window.isSecureContext && location.hostname !== 'localhost') { showMsg(card, MSG.insecure); return; }
    if (navigator.onLine === false) { showMsg(card, MSG.offline); return; }

    var btn = $('.btn-speak', card.el);
    var live = $('.live', card.el);
    var rec;
    try { rec = new SR(); } catch (e) { aiFallback(card, MSG.unsupported); return; }
    rec.lang = 'en-US';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 5;

    var finals = [], interim = '', error = null, aborted = false, timer = null;
    function reset() {
      clearTimeout(timer);
      setBtn(btn, '🎤', '我來念');
      live.hidden = true;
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
      var shown = finals.map(function (a) { return a[0]; }).join(' ') + interim;
      live.textContent = '👂 聽到：' + shown.trim();
    };
    rec.onerror = function (e) { error = e.error || 'unknown'; };
    rec.onend = function () {
      if (aborted) return;
      if (state.active === me) state.active = null;
      reset();
      if (!finals.length && interim.trim()) finals = [[interim.trim()]];
      if (!finals.length) {
        if (error === 'aborted') return;
        if (SR_BROKEN[error]) { aiFallback(card, recErrorMsg(error)); return; }
        showMsg(card, recErrorMsg(error || 'no-speech'));
        return;
      }
      evaluate(card, finals);
    };

    state.active = me;
    setBtn(btn, '⏹️', '念完了', true);
    live.hidden = false;
    live.textContent = '👂 請開始念英文句子…念完按「念完了」';
    $('.result', card.el).hidden = true;
    clearWordMarks(card);
    try {
      rec.start();
    } catch (err) {
      state.active = null;
      reset();
      aiFallback(card, '😵 語音辨識啟動失敗，請稍等一下再按一次「我來念」。');
      return;
    }
    timer = setTimeout(function () { me.finish(); }, CONFIG.MAX_LISTEN_SECONDS * 1000);
  }

  // 把各段辨識結果組合成多個候選句子
  function buildCandidates(finals) {
    var maxAlt = 0;
    finals.forEach(function (a) { maxAlt = Math.max(maxAlt, a.length); });
    var list = [];
    for (var j = 0; j < maxAlt; j++) {
      list.push(finals.map(function (a) { return a[Math.min(j, a.length - 1)]; }).join(' ').replace(/\s+/g, ' ').trim());
    }
    return list;
  }

  function clearWordMarks(card) {
    card.spans.forEach(function (s) { s.classList.remove('ok', 'bad', 'name', 'name-ok'); });
  }

  var CHEER_PASS = ['🎉 太棒了！念得很清楚！', '👏 好厲害！繼續保持！', '⭐ 很棒喔！發音越來越好了！', '💯 讚！下一句也一起加油！'];
  var CHEER_GREAT = ['🏆 幾乎完美！你是朗讀高手！', '🌟 哇！念得超標準！'];
  var CHEER_FAIL = ['💪 差一點點！再試一次，你可以的！', '🙂 先按「聽示範」，再跟著念一次看看～', '🔁 紅色的字多練幾次，下次一定更好！'];
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function evaluate(card, finals, src) {
    var res = Matcher.bestResult(card.words, buildCandidates(finals));
    if (!res) { showMsg(card, MSG.noSpeech); return; }
    dailyMark(card, 'sr');   // 今日練習：有開口念就算完成（分數高低都算）
    var hasName = false;
    card.spans.forEach(function (s, i) {
      s.classList.remove('ok', 'bad', 'name', 'name-ok');
      var st = res.status[i];
      if (st === 'ok' || st === 'bad' || st === 'name' || st === 'name-ok') s.classList.add(st);
      if (st === 'name' || st === 'name-ok') hasName = true;
    });
    var pass = res.percent >= CONFIG.PASS_THRESHOLD;
    var cheer = pass ? (res.percent >= 95 ? pick(CHEER_GREAT) : pick(CHEER_PASS)) : pick(CHEER_FAIL);
    var out = $('.result', card.el);
    out.innerHTML =
      '<div class="score ' + (pass ? 'pass' : 'fail') + '">' +
        '<div class="pct">' + res.percent + '%</div>' +
        '<div>念對 <b>' + res.correct + '</b> 個字 / 共 <b>' + res.total + '</b> 個字<br>' +
        (pass ? '✅ 通過！' : '通過標準：' + CONFIG.PASS_THRESHOLD + '%') + '</div>' +
      '</div>' +
      '<p class="cheer">' + cheer + '</p>' +
      '<p class="heard">' + (src === 'ai' ? '☁️' : '🤖') + ' AI 聽到的是：<q lang="en">' + esc(res.heard) + '</q></p>' +
      '<p class="legend"><span><i class="l-ok"></i>綠色＝念對</span><span><i class="l-bad"></i>紅色＝沒念到或念錯</span>' +
      (hasName ? '<span><i class="l-name"></i>灰色虛線＝人名地名，不計分</span>' : '') + '</p>' +
      missHtml(card, res.status) +
      (pass && nextCard(card) ? '<button type="button" class="btn-next">下一句 →</button>' : '');
    out.hidden = false;
    showResult(card);

    var k = progKey(card.row);
    var prev = bestOf(card.row);
    if (prev === null || res.percent > prev) {
      state.store.best[k] = res.percent;
      saveStoreMerged();
    }
    updateBadge(card);
    updateProgress();
  }

  // 沒念對的字列出來，點一下就聽發音（同一個字只列一次，最多 6 個）
  function missHtml(card, status) {
    var seen = {}, list = [];
    card.words.forEach(function (w, i) {
      var k = String(w.speak).toLowerCase();
      if (status[i] !== 'bad' || seen[k] || list.length >= 6) return;
      seen[k] = 1;
      list.push('<button type="button" class="miss-w" data-w="' + i + '" lang="en">' + esc(String(w.raw).replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9.]+$|\.$/g, '')) + '</button>');
    });
    return list.length ? '<p class="miss-words"><span>點一下，再聽一次：</span>' + list.join('') + '</p>' : '';
  }
  function nextCard(card) { return state.cards[state.cards.indexOf(card) + 1] || null; }
  function smooth() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'; } catch (e) { return 'auto'; } }
  function scrollBySoft(y) { try { window.scrollBy({ top: y, behavior: smooth() }); } catch (e) { window.scrollBy(0, y); } }
  function topBarHeight() { var n = $('.sticky'); return n && n.offsetParent ? n.offsetHeight : 0; }
  // 成績出現在畫面外面時，捲到看得到的地方（句子本身盡量也留在畫面上）
  function showResult(card) {
    var out = $('.result', card.el), score = $('.score', out);
    var over = Math.min(out.getBoundingClientRect().bottom + 12 - window.innerHeight, card.el.getBoundingClientRect().top - topBarHeight() - 8);
    over = Math.max(over, score.getBoundingClientRect().bottom + 12 - window.innerHeight);
    if (over > 4) scrollBySoft(over);
  }
  function resultClick(card, e) {
    var w = e.target.closest('.miss-w');
    if (w) { var i = +w.getAttribute('data-w'); speakWord(card, i, card.spans[i]); return; }
    if (e.target.closest('.btn-next')) {
      var n = nextCard(card);
      if (n) scrollBySoft(n.el.getBoundingClientRect().top - topBarHeight() - 22);
    }
  }

  /* ---------------- 3b. AI 幫忙聽（測試中：錄音交給 Cloudflare Workers AI 的 Whisper，見 ai-asr.js、functions/api/asr.js） ---------------- */
  // 平常照舊用手機內建的語音辨識（不用額度）。只有內建辨識不能用時（LINE 等內建瀏覽器、部分 iPhone、Firefox、舊平板），
  // 「我來念」才改成錄音交給 AI 聽。網站沒有 /api/asr（GitHub Pages）時完全沒有這個功能，和原本一樣。
  var AI = { ready: false, info: null, prefer: false };
  // 這幾種錯誤代表手機的辨識本身用不了（不是沒念、不是麥克風被拒），可以改用 AI
  var SR_BROKEN = { 'service-not-allowed': 1, 'language-not-supported': 1, 'network': 1 };
  function aiProbe() {
    if (!window.AiAsr || !CONFIG.AI_ASR_URL) return Promise.resolve(false);
    return AiAsr.probe(CONFIG.AI_ASR_URL).then(function (info) {
      if (!info || info.ai === false) return false;
      AI.ready = true; AI.info = info;
      return true;
    });
  }
  function useAi() { return AI.ready && (!SR || AI.prefer); }
  function canSpeak() { return !!SR || AI.ready; }
  // 一打開就知道不支援語音辨識：先問網站有沒有 AI，有的話拿掉「不支援」的提醒
  function aiSetup() {
    if (SR) return;
    aiProbe().then(function (ok) {
      if (!ok) return;
      removeNotice('sr');
      if (state.daily) state.cards.forEach(paintDailyLine);
    });
  }
  // 內建辨識失敗：網站有 AI 就換成 AI（要學生再按一次，iPhone 才能開麥克風），沒有就顯示原本的訊息
  function aiFallback(card, msg) {
    aiProbe().then(function (ok) {
      if (ok) { AI.prefer = true; showMsg(card, MSG.aiSwitch, true); }
      else showMsg(card, msg);
    });
  }
  function startAi(card) {
    stopAll();
    clearMsg(card);
    if (!window.isSecureContext && location.hostname !== 'localhost') { showMsg(card, MSG.insecure); return; }
    if (navigator.onLine === false) { showMsg(card, MSG.offline); return; }
    var why = AiAsr.limitReason(+CONFIG.AI_ASR_DAILY_LIMIT || 0);
    if (why) { showMsg(card, why === 'quota' ? MSG.aiQuota : MSG.aiDevice); return; }

    var btn = $('.btn-speak', card.el), live = $('.live', card.el);
    var rec, ctl = null, sending = false;
    try { rec = AiAsr.record({ maxSeconds: +CONFIG.AI_ASR_MAX_SECONDS || 12 }); }
    catch (e) { showMsg(card, aiErrorMsg(e)); return; }
    function reset() { btn.classList.remove('wait'); setBtn(btn, '🎤', '我來念'); live.hidden = true; }
    var me = {
      type: 'ai', card: card,
      stop: function () { rec.cancel(); if (ctl) try { ctl.abort(); } catch (e) { /* 忽略 */ } reset(); },
      finish: function () { if (!sending) rec.stop(); }
    };
    state.active = me;
    setBtn(btn, '⏹️', '念完了', true);
    live.hidden = false;
    live.textContent = '👂 請開始念英文句子…念完停一下，或按「念完了」';
    $('.result', card.el).hidden = true;
    clearWordMarks(card);

    rec.done.then(function (r) {
      if (state.active !== me) return null;
      if (!r.voiced) { state.active = null; reset(); showMsg(card, MSG.noSpeech); return null; }
      sending = true;
      setBtn(btn, '⏳', 'AI 正在聽…', true);
      btn.classList.add('wait');
      live.textContent = '☁️ AI 正在聽你剛剛念的句子，等一下下…';
      AiAsr.count();
      ctl = window.AbortController ? new AbortController() : null;
      return AiAsr.send(CONFIG.AI_ASR_URL, r.wav, (+CONFIG.AI_ASR_TIMEOUT_SECONDS || 20) * 1000, ctl).then(function (res) {
        if (state.active !== me) return;
        state.active = null;
        reset();
        if (!res.text.trim()) { showMsg(card, MSG.noSpeech); return; }
        evaluate(card, [[res.text]], 'ai');
      });
    }).catch(function (e) {
      if (e && e.code === 'cancelled') return;
      if (state.active !== me) return;
      state.active = null;
      reset();
      showMsg(card, aiErrorMsg(e));
    });
  }

  /* ---------------- 4. 錄音自己聽 ---------------- */
  function toggleRecord(card) {
    if (state.active && state.active.type === 'record' && state.active.card === card) { state.active.finish(); return; }
    stopAll();
    clearMsg(card);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      showMsg(card, window.isSecureContext === false ? MSG.insecure : MSG.noRecorder);
      return;
    }
    var btn = $('.btn-rec', card.el);
    var pb = $('.playback', card.el);
    var player = $('audio', pb);
    var stream = null, recorder = null, tick = null, sec = 0, autoplay = true, chunks = [], mime = '';

    function resetBtn() { clearInterval(tick); setBtn(btn, '⏺️', '錄音自己聽'); }
    function stopStream() { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); }
    function finishRec() {
      clearInterval(tick);
      if (recorder && recorder.state !== 'inactive') { try { recorder.stop(); } catch (e) { stopStream(); resetBtn(); } }
      else { stopStream(); resetBtn(); }
    }
    var me = {
      type: 'record', card: card,
      stop: function () { autoplay = false; finishRec(); },
      finish: finishRec
    };
    state.active = me;
    setBtn(btn, '⏳', '開麥克風…', true);
    try { player.pause(); } catch (e) { /* 忽略 */ }

    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then(function (s) {
        stream = s;
        if (state.active !== me) { stopStream(); resetBtn(); return; }
        var types = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'];
        if (MediaRecorder.isTypeSupported) {
          for (var i = 0; i < types.length; i++) { if (MediaRecorder.isTypeSupported(types[i])) { mime = types[i]; break; } }
        }
        try { recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); }
        catch (e) { recorder = new MediaRecorder(stream); }
        recorder.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        recorder.onstop = function () {
          stopStream();
          resetBtn();
          if (state.active === me) state.active = null;
          if (!chunks.length) { showMsg(card, '🤔 沒有錄到聲音，請再錄一次。'); return; }
          var blob = new Blob(chunks, { type: recorder.mimeType || mime || 'audio/webm' });
          if (card.recUrl) URL.revokeObjectURL(card.recUrl);
          card.recUrl = URL.createObjectURL(blob);
          player.src = card.recUrl;
          pb.hidden = false;
          if (autoplay) { var p = player.play(); if (p && p.catch) p.catch(function () { /* 讓學生自己按播放 */ }); }
        };
        recorder.start();
        setBtn(btn, '⏹️', '停止錄音 0 秒', true);
        tick = setInterval(function () {
          sec++;
          setBtn(btn, '⏹️', '停止錄音 ' + sec + ' 秒', true);
          if (sec >= CONFIG.MAX_RECORD_SECONDS) finishRec();
        }, 1000);
      })
      .catch(function (err) {
        if (state.active === me) state.active = null;
        resetBtn();
        showMsg(card, micErrorMsg(err));
      });
  }

  /* ---------------- 畫面：標題、冊別、課次、進度 ---------------- */
  function siteName() {
    return state.isDefault ? CONFIG.SITE_TITLE : (state.sheetTitle || CONFIG.SITE_TITLE);
  }

  function updateTitle(where) {
    if (where === undefined) where = state.tab ? bookLabel(state.tab.name) + (state.current ? ' ' + state.current : '') : '';
    var name = siteName();
    $('#siteName').textContent = name;
    $('#where').textContent = where ? '｜' + where : '';
    document.title = name + (where ? '｜' + where : '');
  }

  function renderModes() {
    var box = $('#modes');
    box.innerHTML = MODES.map(function (m) {
      var on = m.id === mode();
      return '<button type="button" class="mode" data-mode="' + m.id + '" aria-pressed="' + on + '">' +
        '<span class="ic" aria-hidden="true">' + ((window.Icons && Icons.svg(m.ic)) || m.icon) + '</span><span>' + m.label + '</span></button>';
    }).join('');
  }

  function selectMode(id) {
    if (id === mode()) return;
    stopAll();
    releaseCards();
    state.settings.mode = id;
    saveSettings();
    renderModes();
    renderList();
    updateProgress();
  }

  function renderBooks() {
    var box = $('#books');
    if (!state.tabs.length) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = state.tabs.map(function (t) {
      var on = state.tab && state.tab.name === t.name;
      return '<button type="button" class="book" data-book="' + esc(t.name) + '" aria-pressed="' + on + '">' + esc(bookLabel(t.name)) + '</button>';
    }).join('');
  }

  function renderTabs() {
    var tabs = $('#tabs');
    tabs.innerHTML = state.lessons.map(function (l) {
      var rows = lessonRows(l);
      var allPassed = rows.length && rows.every(isDone);
      return '<button type="button" class="tab" role="tab" data-lesson="' + esc(l) + '" aria-selected="' + (l === state.current) + '">' +
        esc(lessonLabel(l)) + (allPassed ? '<span class="star" aria-label="全部通過">⭐</span>' : '') + '</button>';
    }).join('');
    var on = $('.tab[aria-selected="true"]', tabs);
    if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  }

  function updateProgress() {
    var rows = lessonRows();
    var passed = rows.filter(isDone).length;
    var pct = rows.length ? Math.round(passed / rows.length * 100) : 0;
    var all = rows.length > 0 && passed === rows.length;
    var read = mode() === 'read';
    $('#progressText').textContent = (all ? (read ? '🎉 全部通過！' : '🎉 全部完成！') : (read ? '已通過 ' : '⭐ 已完成 ')) + passed + ' / ' + rows.length;
    $('#progressFill').style.width = pct + '%';
    $('#progressBar').setAttribute('aria-valuenow', pct);
    $('.progress').classList.toggle('done', all);
    renderTabs();
  }

  function updateBadge(card) {
    var b = $('.badge', card.el);
    var best = bestOf(card.row);
    var passed = isPassed(card.row);
    b.className = 'badge' + (passed ? ' ok' : '');
    b.textContent = passed ? '✅ 已通過（最佳 ' + best + '%）' : (best !== null ? '最佳 ' + best + '%' : '');
    card.el.classList.toggle('passed', passed);
  }

  function renderList() {
    var list = $('#list');
    list.innerHTML = '';
    state.cards = [];
    var rows = lessonRows();
    if (!rows.length) { list.innerHTML = '<p class="loading">這一課還沒有句子。</p>'; return; }
    if (mode() !== 'read') { window.PracticeModes.render(mode(), rows, list, api); decorateDaily(); return; }
    rows.forEach(function (r, n) {
      var words = Matcher.buildWords(r.en, state.names);
      var el = document.createElement('article');
      el.className = 'card';
      var cat = r.cat ? (CAT_LABEL[r.cat.toLowerCase()] || r.cat) : '';
      el.innerHTML =
        '<div class="card-head"><span class="num">第 ' + esc(r.id || n + 1) + ' 句</span>' +
          (cat ? '<span class="tag">' + esc(cat) + '</span>' : '') + '<span class="badge"></span></div>' +
        '<p class="en" lang="en">' + words.map(function (w, i) {
          return '<span class="w" role="button" tabindex="0" data-i="' + i + '" aria-label="念出 ' + esc(w.speak) + '">' + esc(w.raw) + '</span>';
        }).join(' ') + '</p>' +
        (r.zh ? '<p class="zh"><span class="zh-text">' + esc(r.zh) + '</span><button type="button" class="zh-peek">👀 點這裡看中文</button></p>' : '') +
        (r.tip ? '<p class="tip">💡 ' + esc(r.tip) + '</p>' : '') +
        '<div class="actions">' +
          '<button type="button" class="btn btn-listen"></button>' +
          '<button type="button" class="btn btn-speak"></button>' +
          '<button type="button" class="btn btn-rec"></button>' +
        '</div>' +
        '<div class="live" hidden aria-live="polite"></div>' +
        '<div class="result" hidden aria-live="polite"></div>' +
        '<div class="msg" hidden role="alert"></div>' +
        '<div class="playback" hidden><span>🎧 我的錄音（按播放鍵聽聽看）</span><audio controls playsinline preload="auto"></audio></div>';
      setBtn($('.btn-listen', el), '🔊', '聽示範');
      setBtn($('.btn-speak', el), '🎤', '我來念');
      setBtn($('.btn-rec', el), '⏺️', '錄音自己聽');
      var card = { row: r, words: words, el: el, spans: $all('.w', el), recUrl: null };
      el._card = card;
      $('.result', el).addEventListener('click', function (e) { resultClick(card, e); });
      state.cards.push(card);
      list.appendChild(el);
      updateBadge(card);
    });
    probeAudio(rows);
    decorateDaily();
  }

  function setUrl(changes) {
    try {
      var u = new URL(location.href);
      Object.keys(changes).forEach(function (k) {
        if (changes[k] == null) u.searchParams.delete(k);
        else u.searchParams.set(k, changes[k]);
      });
      history.replaceState(null, '', u.toString());
    } catch (e) { /* 忽略 */ }
  }

  function releaseCards() {
    state.cards.forEach(function (c) { if (c.recUrl) URL.revokeObjectURL(c.recUrl); });
  }

  // 「單字對戰」「單字練習」入口：帶著同一份試算表和冊別過去
  // 首頁各入口的網址：每個入口各自檢查，少了哪一個都不影響其他入口
  function updateBattleLink() {
    var a = document.getElementById('battleLink');
    var q = [];
    if (rawSheet && state.sheetId) q.push('sheet=' + encodeURIComponent(state.sheetId));
    if (state.tab && !state.usingSample) q.push('tab=' + encodeURIComponent(state.tab.name));
    if (state.current && !state.usingSample) q.push('lesson=' + encodeURIComponent(state.current));
    var qs = q.length ? '?' + q.join('&') : '';
    var link = window.WordKit ? WordKit.link : function (u) { return u; };   // 課堂模式（?class=1）要帶過去
    // 從首頁進去的單字練習、對戰：加 from=home，按返回回到首頁（不是整課朗讀）。
    // 首頁入口收起時（作業連結）不加，維持原本「回朗讀頁」的規則。
    var hubEl = document.getElementById('hub');
    var fq = hubEl && !hubEl.hidden ? (qs ? qs + '&' : '?') + 'from=home' : qs;
    if (a) a.href = link('battle.html' + fq);
    var v = document.getElementById('vocabLink');
    if (v) v.href = link('vocab.html' + fq);
    // 文法練習
    var gr = document.getElementById('grammarLink');
    if (gr) gr.href = link('grammar.html' + fq);
    // 不規則動詞過去式（不用試算表；帶冊課只是為了返回時回到原本的地方）
    var vb = document.getElementById('verbLink');
    if (vb) vb.href = link('verbs.html' + fq);
    // 課本複習：單字練習的「今日複習」（從整冊挑比較不熟的字）
    var rv = document.getElementById('reviewLink');
    if (rv) rv.href = link('vocab.html' + (fq ? fq + '&' : '?') + 'review=1');
    var ex = document.getElementById('examLink');
    if (ex) ex.href = link('exam.html' + (rawSheet && state.sheetId ? '?sheet=' + encodeURIComponent(state.sheetId) : ''));
    // 單字小考：只帶試算表（它自己的 class 參數是班級，不能加課堂模式的 class=1）
    var z = document.getElementById('quizLink');
    if (z) z.href = 'quiz.html' + (rawSheet && state.sheetId ? '?sheet=' + encodeURIComponent(state.sheetId) : '');
    // 答單字打怪：帶試算表、冊別、課次和課堂模式（打怪本身看得懂 tab、lesson；直接打開打怪時照它原本的預設）
    var mo = document.getElementById('monsterLink');
    if (mo) mo.href = link('monster/' + qs);
    // 教師專區：帶著目前的試算表、冊別、課次（產生連結時預先選好）
    var tl = document.getElementById('teacherLink');
    if (tl) tl.href = 'teacher-zone.html' + qs;
    // 我的學習紀錄（階段 2a+）：帶試算表、冊別、課次（返回時回到這裡）；課堂模式不顯示
    ['recordLink', 'recordLink2'].forEach(function (id) {
      var r = document.getElementById(id);
      if (!r) return;
      r.href = 'record.html' + qs;
      if (id === 'recordLink2') r.hidden = CLASS_MODE;
    });
  }

  function selectLesson(lesson, updateUrl) {
    stopAll();
    releaseCards();
    if (state.current !== lesson || state.tab !== state.dailyTab) { state.daily = null; leaveDailyUI(); }
    state.current = lesson;
    state.dailyTab = state.tab;
    lastLessonSet(tabName(), lesson);
    renderList();
    updateProgress();
    updateTitle();
    updateBattleLink();
    renderLessonSel();
    placeExam();
    renderDailyCard();
    if (updateUrl) {
      setUrl({ tab: tabName(), lesson: lesson });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function naturalSort(a, b) { return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }); }

  // 作業連結（網址有指定、而且找得到的課次）：收起首頁入口區，讓學生一打開就看到句子；#hubShow 可以再打開
  function collapseHub(on) {
    var hub = document.getElementById('hub'), btn = document.getElementById('hubShow');
    if (!hub || !btn) return;
    hub.hidden = !!on;
    btn.hidden = !on;
    document.body.classList.toggle('hub-collapsed', !!on);
    btn.setAttribute('aria-expanded', on ? 'false' : 'true');
    updateBattleLink();   // 入口連結的 from=home 跟著首頁是否顯示
  }

  // 切換冊別；wantLesson 是網址指定的課次（只在第一次打開時使用）
  // useMemory：沒有指定課次時，打開這位學習者上次在這一冊用的課次（網址有指定冊別時不用，維持舊連結的規則）
  function selectTab(tab, updateUrl, wantLesson, useMemory) {
    stopAll();
    state.tab = tab;
    state.rows = tab.rows;
    var seen = {};
    state.lessons = [];
    state.rows.forEach(function (r) { if (!seen[r.lesson]) { seen[r.lesson] = 1; state.lessons.push(r.lesson); } });
    state.lessons.sort(naturalSort);
    lastTabSet(tab.name);
    $('.sticky').hidden = false;
    $('.toolbar').hidden = false;
    $('#modes').hidden = !window.PracticeModes;

    var lesson = null;
    if (wantLesson) {
      var w = String(wantLesson).trim().toLowerCase();
      lesson = state.lessons.filter(function (l) { return l.toLowerCase() === w; })[0] || null;
      // 每日練習的連結（daily=1）留在首頁、顯示今日練習；一般作業連結收起入口、直接看句子
      if (lesson) { if (!wantDaily && !wantHome) collapseHub(true); }
      else notice('🔍「' + esc(bookLabel(tab.name)) + '」裡找不到「' + esc(wantLesson) + '」這一課，先顯示最新的一課。', { id: 'lesson' });
    }
    if (!lesson && !wantLesson && useMemory) {
      var mem = lastLessonGet(tab.name);
      if (mem && state.lessons.indexOf(mem) >= 0) lesson = mem;
    }
    renderBooks();
    selectLesson(lesson || state.lessons[state.lessons.length - 1], !!updateUrl);
    if (wantDailyRead && lesson && dailyOn()) enterDailyRead(false);
    wantDaily = wantDailyRead = wantHome = false;   // 只在第一次打開時使用
  }

  function bookButtons() {
    return state.tabs.map(function (t) {
      return '<button type="button" class="book" data-book="' + esc(t.name) + '">' + esc(bookLabel(t.name)) + '</button>';
    }).join('');
  }

  // 網址指定的冊別不存在
  function showTabMissing(name) {
    state.tab = null;
    renderBooks();
    $('.sticky').hidden = true;
    $('.toolbar').hidden = true;
    $('#modes').hidden = true;
    updateTitle('找不到「' + name + '」');
    $('#list').innerHTML =
      '<section class="panel">' +
        '<h2>📕 找不到「' + esc(name) + '」這一冊</h2>' +
        '<p>這份試算表裡沒有名稱是「' + esc(name) + '」而且有句子的分頁。請選擇要練習的冊別：</p>' +
        '<div class="panel-books">' + bookButtons() + '</div>' +
        '<p class="hint">👩‍🏫 老師請檢查：試算表下方的分頁名稱要和網址裡的 tab= 完全一樣（包含上、下），而且分頁裡要有句子。</p>' +
      '</section>';
  }

  // 整份試算表讀不到
  function showFatal(title, message) {
    state.tab = null;
    state.tabs = [];
    renderBooks();
    $('.sticky').hidden = true;
    $('.toolbar').hidden = true;
    $('#modes').hidden = true;
    updateTitle('');
    $('#list').innerHTML =
      '<section class="panel">' +
        '<h2>' + esc(title) + '</h2>' +
        '<p>' + esc(message) + '</p>' +
        '<p><button type="button" class="act reload">🔄 重新讀取</button></p>' +
        '<p class="hint">👩‍🏫 老師可以到「<a href="teacher.html' + (rawSheet ? '?sheet=' + encodeURIComponent(state.sheetId || rawSheet) : '') + '">老師專區</a>」檢查試算表的設定。</p>' +
      '</section>';
  }

  /* ---------------- 首頁：課次選單、會考單字本的位置 ---------------- */
  function ic(name) { return window.Icons ? Icons.svg(name) : ''; }
  function renderLessonSel() {
    var row = document.getElementById('lessonRow'), sel = document.getElementById('lessonSel');
    if (!row || !sel) return;
    row.hidden = !state.lessons.length;
    sel.innerHTML = state.lessons.map(function (l) {
      return '<option value="' + esc(l) + '"' + (l === state.current ? ' selected' : '') + '>' + esc(lessonLabel(l)) + '</option>';
    }).join('');
  }
  // 九年級（冊別名稱「九」開頭）：會考單字本搬到自由練習下面，比較顯眼；其他年級放在「延伸學習」
  function placeExam() {
    var ex = document.getElementById('examLink'), spot = document.getElementById('examSpot'), more = document.getElementById('moreBtns');
    if (!ex || !spot || !more) return;
    var target = /^九/.test(tabName()) ? spot : more;
    if (ex.parentNode !== target) target.insertBefore(ex, target.firstChild);
  }

  /* ---------------- 今日英語練習（階段 2a） ---------------- */
  // 規則在 daily-core.js；紀錄 enReadingPractice.daily.v1，課堂模式、範例句子不讀也不寫
  function dailyOn() { return !!DC && !CLASS_MODE && !state.usingSample && !!state.tab && !!state.current && lessonRows(state.current).length > 0; }
  function dailyToday() { return window.__DAILY_TODAY || DC.ymd(new Date()); }
  var memLS = { getItem: function () { return null; }, setItem: function () { throw new Error('no storage'); } };
  function ls() { try { return window.localStorage || memLS; } catch (e) { return memLS; } }
  function lessonWords(book, lesson) {
    if (!state.wordCache[book]) {
      var csv = state.wordTabs[book];
      try { state.wordCache[book] = csv && window.WordKit ? WordKit.parseWords(csv) : []; } catch (e) { state.wordCache[book] = []; }
    }
    return state.wordCache[book].filter(function (w) { return w.lesson === lesson; });
  }
  function dailyScope() { return DC.scopeKey(state.sheetId, tabName(), state.current); }
  function dailyInput() {
    var book = tabName();
    return {
      rows: lessonRows(state.current), words: lessonWords(book, state.current), today: dailyToday(),
      stars: function (w) { try { return WordKit.Stars.get(state.sheetId, book, w); } catch (e) { return 0; } }
    };
  }
  // 只看不寫：首頁顯示今天的計畫（學生按開始才存）
  function dailyPeek() {
    if (state.daily && state.daily.scope === dailyScope()) return state.daily;
    var store = DC.load(ls());
    var r = DC.ensure(store, dailyScope(), dailyInput());
    return { scope: dailyScope(), store: store, rec: r.rec, plan: r.plan, peek: true };
  }
  // 存檔：先重新讀一次再合併（降低另一個分頁剛存的被蓋掉的機會），然後改用合併後的紀錄
  function dailySave() {
    var d = state.daily, r = DC.commit(ls(), d.store, d.scope);
    d.store = r.store;
    if (r.store.lessons[d.scope]) { d.rec = r.store.lessons[d.scope]; d.plan = d.rec.plan || d.plan; }
    if (!r.ok) state.dailySaveFail = true;
    else askPersist();
    return r.ok;
  }
  // 第一次存檔時請瀏覽器盡量保留紀錄（不保證，瀏覽器可以不答應）
  var persistAsked = false;
  function askPersist() {
    if (persistAsked) return;
    persistAsked = true;
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) {}
  }
  // 開始（或繼續）今天的練習：存下今天的計畫
  function dailyCommit() {
    if (state.daily && state.daily.scope === dailyScope() && !state.daily.peek) return state.daily;
    var store = DC.load(ls());
    var r = DC.ensure(store, dailyScope(), dailyInput());
    state.daily = { scope: dailyScope(), store: store, rec: r.rec, plan: r.plan };
    dailySave();
    return state.daily;
  }
  function pageQs(extra) {
    var q = [];
    if (rawSheet && state.sheetId) q.push('sheet=' + encodeURIComponent(state.sheetId));
    q.push('tab=' + encodeURIComponent(tabName()), 'lesson=' + encodeURIComponent(state.current));
    return '?' + q.concat(extra || []).join('&');
  }
  function dailyVocabUrl() { return 'vocab.html' + pageQs(['daily=1']); }
  function saveWarnHtml() {
    return state.dailySaveFail ? '<p class="dc-warn" role="alert">這台裝置沒辦法儲存今天的進度（可能是私密瀏覽或空間不夠），練習照常可以做。</p>' : '';
  }
  function progItems(pr) {
    return '<div class="dc-prog">' +
      '<span class="dc-item' + (pr.wTotal && !pr.wLeft ? ' done' : '') + '">' + ic(pr.wTotal && !pr.wLeft ? 'check' : 'cards') + '單字<b>' + pr.wDone + '</b>/&nbsp;' + pr.wTotal + '</span>' +
      '<span class="dc-item' + (pr.sentencesDone ? ' done' : '') + '">' + ic(pr.sentencesDone ? 'check' : 'mic') + '句子<b>' + pr.sDone + '</b>/&nbsp;' + pr.sTotal + '</span>' +
    '</div>';
  }
  // 首頁的「我的學習紀錄」：直接顯示本月有學習幾天、完成每日任務幾天（只讀，不寫紀錄）
  function renderRecordLink() {
    var a = document.getElementById('recordLink'), sum = document.getElementById('recordSum');
    if (!a) return;
    if (!DC || CLASS_MODE || !state.sheetId) { a.hidden = true; return; }
    a.hidden = false;
    if (!sum) return;
    var t = dailyToday(), m;
    try { m = DC.monthStats(DC.load(ls()), state.sheetId, t.slice(0, 7), t); } catch (e) { m = null; }
    sum.innerHTML = m && m.learn
      ? '本月有學習 <b>' + m.learn + '</b> 天・完成每日任務 <b>' + m.full + '</b> 天'
      : '這個月還沒有紀錄，完成今日練習就會記下來';
  }
  function renderDailyCard() {
    renderRecordLink();
    var box = document.getElementById('dailyCard');
    if (!box) return;
    if (!DC || !state.tab || !state.current || state.usingSample || !lessonRows(state.current).length) { box.hidden = true; return; }
    box.hidden = false;
    var where = esc(bookLabel(tabName()) + ' ' + lessonLabel(state.current));
    if (CLASS_MODE) {
      var link = window.WordKit ? WordKit.link : function (u) { return u; };
      box.className = 'daily-card dc-class';
      box.innerHTML = '<div class="dc-head"><h2>全班一起練習</h2><span class="dc-where">' + where + '</span></div>' +
        '<p class="dc-msg">課堂模式：不排每日練習，也不記錄個人進度。可以全班一起學單字、念課文。</p>' +
        '<div class="dc-btns"><a class="dc-main" href="' + esc(link('vocab.html' + pageQs())) + '">' + ic('cards') + '單字學習</a>' +
        '<a class="dc-main" href="#readStart">' + ic('mic') + '課文朗讀</a></div>';
      return;
    }
    box.className = 'daily-card';
    var d = dailyPeek(), plan = d.plan, pr = DC.progress(plan), title = '今日英語練習', msg, btns;
    var vocabBtn = function (label) { return '<a class="dc-main" id="dailyGo" data-act="vocab" href="' + esc(dailyVocabUrl()) + '">' + ic('next') + label + '</a>'; };
    var readBtn = function (label, cls) { return '<button type="button" class="' + (cls || 'dc-main') + '" id="' + (cls ? 'dailyReadAlt' : 'dailyGo') + '" data-act="read">' + (cls ? '' : ic('mic')) + label + '</button>'; };
    if (pr.lessonDone) {
      title = '這一課練過一輪了';
      msg = '這一課的句子都已經排進今日練習了。可以從頭再練一輪，或在上面換一課。';
      btns = '<button type="button" class="dc-main" id="dailyGo" data-act="restart">' + ic('repeat') + '從頭再練一輪</button>' +
        '<a class="dc-alt" href="#readStart">整課朗讀</a>';
    } else if (pr.done) {
      title = '今天練完了';
      msg = '今天的 ' + pr.wTotal + ' 個單字、' + pr.sTotal + ' 個句子都練過了。明天會接著念下面的句子。';
      btns = readBtn('再念一次今天的句子');
    } else if (pr.sentencesDone) {
      title = '今天的句子念完了';
      msg = '很棒！今天的 ' + pr.sTotal + ' 個句子都開口念過了。還有 ' + pr.wLeft + ' 個單字沒練，想練再練。';
      btns = vocabBtn('練剩下的單字') + readBtn('再念一次今天的句子', 'dc-alt');
    } else {
      if (pr.started) msg = '繼續練習：還剩 ' + (pr.wLeft ? pr.wLeft + ' 個單字、' : '') + pr.sLeft + ' 個句子。';
      else if (pr.wTotal) msg = '先學今天句子裡的 ' + pr.wTotal + ' 個單字，再開口念 ' + pr.sTotal + ' 個句子。';
      else msg = '今天的句子沒有要先學的單字，直接開口念 ' + pr.sTotal + ' 個句子。';
      var label = pr.started ? '繼續練習' : '開始今日練習';
      btns = pr.wLeft ? vocabBtn(label) + readBtn('先念句子', 'dc-alt') : readBtn(label);
    }
    box.innerHTML = '<div class="dc-head"><h2>' + title + '</h2><span class="dc-where">' + where + (pr.lessonDone ? '' : '・約 10 分鐘') + '</span></div>' +
      (pr.lessonDone ? '' : progItems(pr)) +
      '<p class="dc-msg">' + msg + '</p><div class="dc-btns">' + btns + '</div>' + saveWarnHtml();
  }
  function dailyCardClick(e) {
    var b = e.target.closest && e.target.closest('[data-act]');
    if (!b || !dailyOn()) return;
    var act = b.getAttribute('data-act');
    if (act === 'vocab') { dailyCommit(); return; }   // 存好今天的計畫，連結照常打開單字練習
    if (act === 'read') { dailyCommit(); enterDailyRead(true); return; }
    if (act === 'restart') {
      var store = DC.load(ls());
      var r = DC.restart(store, dailyScope(), dailyInput());
      state.daily = { scope: dailyScope(), store: store, rec: r.rec, plan: r.plan };
      dailySave();
      renderDailyCard();
    }
  }

  // 念句子：只顯示今天的句子，每張卡片上面有完成狀況
  function enterDailyRead(updateUrl) {
    if (!dailyOn()) return;
    var d = dailyCommit();
    if (d.plan.lessonDone || !d.plan.sents.length) { renderDailyCard(); return; }
    stopAll();
    releaseCards();
    state.dailyRead = true;
    document.body.classList.add('daily-read');
    var hub = document.getElementById('hub'), hs = document.getElementById('hubShow'), bar = document.getElementById('dailyBar');
    if (hub) hub.hidden = true;
    if (hs) hs.hidden = true;
    if (bar) bar.hidden = false;
    if (updateUrl) setUrl({ daily: '1', step: 'read' });
    renderList();
    updateProgress();
    window.scrollTo(0, 0);
  }
  function leaveDailyUI() {
    if (!state.dailyRead) return;
    state.dailyRead = false;
    document.body.classList.remove('daily-read');
    var bar = document.getElementById('dailyBar');
    if (bar) bar.hidden = true;
    collapseHub(false);
    setUrl({ step: null });
  }
  function exitDailyRead() {
    stopAll();
    releaseCards();
    leaveDailyUI();
    renderList();
    updateProgress();
    renderDailyCard();
    window.scrollTo(0, 0);
  }
  function decorateDaily() {
    if (!state.dailyRead || !state.daily) return;
    state.cards.forEach(function (c) {
      var line = document.createElement('div');
      line.className = 'daily-line';
      c.el.insertBefore(line, c.el.firstChild);
      c.dailyLine = line;
      paintDailyLine(c);
    });
    var end = document.createElement('section');
    end.id = 'dailyEnd';
    end.className = 'daily-end';
    $('#list').appendChild(end);
    paintDailyEnd();
  }
  function paintDailyLine(c) {
    if (!c.dailyLine || !state.daily) return;
    var how = state.daily.plan.sd[DC.sentKey(c.row)];
    var text;
    if (how === 'sr') text = '已練習：有聽到你開口念這一句';
    else if (how === 'self') text = '已練習（你確認自己念過了）';
    else if (c.mode === 'puzzle') text = '句子重組是暖身。換到「朗讀」或「分段跟讀」，開口念整句就算完成';
    else if (c.mode === 'chunk') text = '一段一段念完，最後按「我來念」念整句，就算完成';
    else text = '先聽示範，再按「我來念」開口念整句，就算完成（分數不用很高）';
    var trouble = !canSpeak() || c.dailyTrouble;
    c.dailyLine.className = 'daily-line' + (how ? ' done' : '');
    c.dailyLine.innerHTML = ic(how ? 'check' : 'mic') + '<span class="dl-text">' + text + '</span>' +
      '<button type="button" class="daily-self"' + (how || !trouble ? ' hidden' : '') + '>我已經念過了</button>';
  }
  function paintDailyEnd() {
    var end = document.getElementById('dailyEnd'), bar = document.getElementById('dailyBarProg');
    if (!state.daily) return;
    var pr = DC.progress(state.daily.plan);
    if (bar) bar.textContent = '句子 ' + pr.sDone + ' / ' + pr.sTotal + (pr.wTotal ? '・單字 ' + pr.wDone + ' / ' + pr.wTotal : '');
    if (!end) return;
    var html;
    if (pr.done) {
      html = '<h2>' + ic('party') + ' 今天練完了！</h2><p>今天的單字和句子都練過了。明天會接著念下面的句子。</p>' +
        '<div class="dc-btns"><button type="button" class="dc-main" data-end="home">' + ic('home') + '回首頁</button></div>';
    } else if (pr.sentencesDone) {
      html = '<h2>' + ic('check') + ' 今天的句子念完了！</h2><p>很棒，今天的 ' + pr.sTotal + ' 個句子都開口念過了。還有 ' + pr.wLeft + ' 個單字沒練，想練再練。</p>' +
        '<div class="dc-btns"><a class="dc-main" href="' + esc(dailyVocabUrl()) + '">' + ic('cards') + '練剩下的單字</a>' +
        '<button type="button" class="dc-alt" data-end="home">回首頁</button></div>';
    } else {
      html = '<p>今天的句子：已練習 ' + pr.sDone + ' / ' + pr.sTotal + '，還有 ' + pr.sLeft + ' 句要開口念。</p>' +
        '<div class="dc-btns"><button type="button" class="dc-alt" data-end="home">回首頁</button></div>';
    }
    end.innerHTML = html + saveWarnHtml();
  }
  function dailyMark(card, how) {
    if (!state.dailyRead || !state.daily || !card || !card.row) return;
    var k = DC.sentKey(card.row);
    if (state.daily.plan.sents.indexOf(k) < 0) return;
    DC.markSentLog(state.daily.store, state.daily.scope, state.daily.rec, k, how, dailyToday());
    dailySave();
    paintDailyLine(card);
    paintDailyEnd();
  }
  function dailyTrouble(card) {
    if (!card || !card.dailyLine) return;
    card.dailyTrouble = true;
    paintDailyLine(card);
  }

  /* ---------------- 工具列與事件 ---------------- */
  function applySettings() {
    document.body.classList.toggle('hide-zh', !!state.settings.hideZh);
    var t = $('#toggleZh');
    t.textContent = state.settings.hideZh ? '👀 顯示中文' : '🙈 隱藏中文';
    t.setAttribute('aria-pressed', String(!!state.settings.hideZh));
    $all('.seg button').forEach(function (b) {
      var on = b.getAttribute('data-speed') === state.settings.speed;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
  }

  function findTab(name) {
    return state.tabs.filter(function (t) { return t.name === name; })[0] || null;
  }

  function bindUI() {
    var lessonSel = document.getElementById('lessonSel');
    if (lessonSel) lessonSel.addEventListener('change', function () { if (lessonSel.value !== state.current) selectLesson(lessonSel.value, true); });
    var gameBtn = document.getElementById('gameBtn'), gamePanel = document.getElementById('gamePanel');
    if (gameBtn && gamePanel) gameBtn.addEventListener('click', function () {
      var open = gamePanel.hidden;
      gamePanel.hidden = !open;
      gameBtn.setAttribute('aria-expanded', String(open));
    });
    var dc = document.getElementById('dailyCard');
    if (dc) dc.addEventListener('click', dailyCardClick);
    var dh = document.getElementById('dailyHome');
    if (dh) dh.addEventListener('click', exitDailyRead);
    // 今日練習念句子：「我已經念過了」、最下面的「回首頁」
    $('#list').addEventListener('click', function (e) {
      if (e.target.closest('[data-end="home"]')) { exitDailyRead(); return; }
      var b = e.target.closest('.daily-self');
      if (!b) return;
      var card = state.cards.filter(function (c) { return c.el.contains(b); })[0];
      if (card) dailyMark(card, 'self');
    });
    var hubShow = document.getElementById('hubShow');
    if (hubShow) hubShow.addEventListener('click', function () { collapseHub(false); window.scrollTo(0, 0); });
    $('#toggleZh').addEventListener('click', function () {
      state.settings.hideZh = !state.settings.hideZh;
      $all('.zh.peek').forEach(function (z) { z.classList.remove('peek'); });
      saveSettings();
      applySettings();
    });
    $all('.seg button').forEach(function (b) {
      b.addEventListener('click', function () {
        state.settings.speed = b.getAttribute('data-speed');
        saveSettings();
        applySettings();
      });
    });
    $('#modes').addEventListener('click', function (e) {
      var b = e.target.closest('.mode');
      if (b) selectMode(b.getAttribute('data-mode'));
    });
    $('#tabs').addEventListener('click', function (e) {
      var t = e.target.closest('.tab');
      if (t && t.getAttribute('data-lesson') !== state.current) selectLesson(t.getAttribute('data-lesson'), true);
    });
    // 冊別按鈕（上方的一排，以及「找不到這一冊」提示裡的按鈕）
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.book');
      if (!b) return;
      var tab = findTab(b.getAttribute('data-book'));
      if (tab && tab !== state.tab) { removeNotice('lesson'); selectTab(tab, true, null, true); }
    });
    var list = $('#list');
    list.addEventListener('click', function (e) {
      if (e.target.closest('.reload')) { location.reload(); return; }
      var cardEl = e.target.closest('.card');
      if (!cardEl || !cardEl._card) return;
      var card = cardEl._card;
      var w = e.target.closest('.w');
      if (w) { speakWord(card, +w.getAttribute('data-i'), w); return; }
      if (e.target.closest('.zh-peek')) { e.target.closest('.zh').classList.add('peek'); return; }
      if (e.target.closest('.btn-listen')) { playDemo(card); return; }
      if (e.target.closest('.btn-speak')) { startSpeak(card); return; }
      if (e.target.closest('.btn-rec')) { toggleRecord(card); return; }
    });
    list.addEventListener('keydown', function (e) {
      var w = e.target.closest && e.target.closest('.w');
      if (w && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); w.click(); }
    });
    // 播放自己的錄音時，停止其他聲音
    list.addEventListener('play', function (e) {
      if (e.target.closest && e.target.closest('.playback')) {
        if (state.active && state.active.type !== 'record') stopAll();
      }
    }, true);

    window.addEventListener('offline', function () {
      notice('📶 目前沒有網路。「我來念」的語音辨識需要網路，請連上網路後再試。', { id: 'offline', warn: true });
    });
    window.addEventListener('online', function () { removeNotice('offline'); });
    // 切到別的 App 時，停止錄音和辨識
    document.addEventListener('visibilitychange', function () { if (document.hidden) stopAll(); });
  }

  function checkEnvironment() {
    var ua = navigator.userAgent || '';
    if (/FBAN|FBAV|Instagram|Messenger|MicroMessenger/i.test(ua)) {
      notice('⚠️ 你正在 App 的內建瀏覽器裡，麥克風可能不能用。<br>請點右上角選單，選「用瀏覽器開啟」，或改用 Chrome（Android）／Safari（iPhone）開啟。', { id: 'inapp', warn: true });
    } else if (!SR && !AI.ready) {
      notice('⚠️ 這個瀏覽器不支援語音辨識，「我來念」沒辦法使用。<br><b>請改用 Chrome（Android）或 Safari（iPhone）開啟。</b>', { id: 'sr', warn: true });
    }
    if (navigator.onLine === false) {
      notice('📶 目前沒有網路。「我來念」的語音辨識需要網路，請連上網路後再試。', { id: 'offline', warn: true });
    }
  }

  /* ---------------- 啟動 ---------------- */
  function start(result) {
    state.sheetTitle = result.title || '';
    var suffix = CONFIG.WORD_TAB_SUFFIX || '單字';
    (result.tabs || []).forEach(function (t) {
      if (t && t.csv && t.name.length > suffix.length && t.name.slice(-suffix.length) === suffix) state.wordTabs[t.name.slice(0, -suffix.length)] = t.csv;
    });
    // 文法練習：這份試算表有「文法題庫」分頁才顯示入口
    var gl = document.getElementById('grammarLink');
    if (gl) gl.hidden = !(result.tabs || []).some(function (t) { return t && t.name === CONFIG.GRAMMAR_TAB && t.csv && !t.error; });
    state.versions = SheetLoader.versions(result.tabs);
    state.tabs = SheetLoader.usableTabs(result.tabs, CONFIG.TABS);
    if (!state.tabs.length) {
      showFatal('📭 試算表裡還沒有句子',
        '找不到有句子的分頁。請老師確認：分頁名稱是「' + CONFIG.TABS.join('、') + '」其中之一，第一列的欄位名稱有「英文句子」，而且下面有填句子。');
      return;
    }
    var all = [];
    state.tabs.forEach(function (t) { all = all.concat(t.rows.map(function (r) { return r.en; })); });
    state.names = Matcher.collectNames(all);

    var urlTab = (params.get('tab') || '').trim();
    var urlLesson = params.get('lesson');
    if (urlTab) {
      var t = findTab(urlTab);
      if (t) selectTab(t, false, urlLesson);
      else showTabMissing(urlTab);
      return;
    }
    var chosen = findTab(lastTabGet()) || findTab(CONFIG.DEFAULT_TAB) || state.tabs[0];
    selectTab(chosen, false, urlLesson, true);
  }

  // 預設試算表讀不到時，先用內建範例練習
  function startWithSample(code) {
    state.usingSample = true;
    var why = SheetLoader.errorMessage(code);
    var n = notice('📄 讀不到老師的試算表：' + esc(why) + '<br>先用內建的範例句子練習。<br><button type="button" class="act">🔄 重新讀取</button>', { id: 'sheet', warn: true });
    $('.act', n).addEventListener('click', function () { location.reload(); });
    start({ title: '', tabs: [{ name: CONFIG.DEFAULT_TAB, rows: SAMPLE_DATA.slice() }] });
  }

  // 給 modes.js（分段跟讀、句子重組）使用的共用功能
  var api = {
    state: state, SR: SR, HAS_TTS: HAS_TTS, MSG: MSG, CAT_LABEL: CAT_LABEL,
    esc: esc, $: $, $all: $all, recErrorMsg: recErrorMsg,
    speak: speak, rateTTS: rateTTS, stopAll: stopAll, setBtn: setBtn, buildCandidates: buildCandidates,
    useAudioFiles: useAudioFiles, audioUrl: audioUrl, progKey: progKey,
    hasStar: hasStar, setStar: setStar, updateProgress: updateProgress,
    // 今日練習：分段跟讀念整句（whole）算一次朗讀；辨識出問題時顯示「我已經念過了」
    onAttempt: function (card, whole) { if (whole) dailyMark(card, 'sr'); },
    onTrouble: function (card) { dailyTrouble(card); }
  };

  function init() {
    if (window.Icons) Icons.fill();
    aiSetup();
    if (window.WordKit) {   // 課堂模式：右下角小標籤、頁尾的開關
      WordKit.showClassBadge();
      WordKit.mountClassToggle(document.getElementById('classToggleHost'));
    }
    if (LR && LR.ui) {   // 全站學習者：首頁的學習者列、念句子時上方的名字
      LR.ui.setup({ sheetId: state.sheetId, onSwitch: function () {
        // 換人：回到首頁、不帶冊別課次，打開這位學習者自己上次的冊別和課次
        location.href = 'index.html' + (rawSheet && state.sheetId ? '?sheet=' + encodeURIComponent(state.sheetId) : '');
      } });
      LR.ui.mountBar(document.getElementById('learnerBar'));
      LR.ui.mountTag(document.getElementById('learnerTag'));
      LR.ui.boot();
    }
    renderModes();
    applySettings();
    setupVoices();
    unlockTTSOnce();
    bindUI();
    checkEnvironment();
    updateTitle('');
    // 教材還沒讀完就按「答單字打怪」：先帶上網址裡的試算表、冊別、課次和課堂模式（讀完後 updateBattleLink 會更新）
    var mo = document.getElementById('monsterLink');
    if (mo && window.WordKit) {
      var mq = [];
      if (rawSheet && sheetId) mq.push('sheet=' + encodeURIComponent(sheetId));
      ['tab', 'lesson'].forEach(function (k) { if (params.get(k)) mq.push(k + '=' + encodeURIComponent(params.get(k))); });
      mo.href = WordKit.link('monster/' + (mq.length ? '?' + mq.join('&') : ''));
    }
    if (rawSheet && !sheetId) {
      showFatal('🔗 網址裡的試算表不對', SheetLoader.errorMessage('badid'));
      return;
    }
    if (!state.isDefault) {
      $('#subTitle').textContent = '英文朗讀練習・老師的句子';
      var tl = $('#teacherLink');
      if (tl) tl.href = 'teacher-zone.html?sheet=' + encodeURIComponent(state.sheetId);
    }
    SheetLoader.load(state.sheetId, {
      cache: 'fast',
      timeoutSeconds: CONFIG.FETCH_TIMEOUT_SECONDS,
      tabNames: CONFIG.TABS.concat([params.get('tab') || '', CONFIG.VERSION_TAB],
        CONFIG.TABS.map(function (t) { return t + (CONFIG.WORD_TAB_SUFFIX || '單字'); }))
    }).then(start, function (err) {
      console.warn('讀取試算表失敗：', err);
      if (state.isDefault) { startWithSample(err.code); return; }
      showFatal('😢 讀不到這份試算表', SheetLoader.errorMessage(err.code));
    });
  }

  /* ---------------- 先把下一頁的檔案抓好 ----------------
   * 首頁閒下來時，先抓單字練習和單字對戰的程式；打開「遊戲挑戰」時才抓答單字打怪（檔案比較大）。
   * 手機開了「節省數據」或網路很慢時不抓。 */
  function prefetch(files) {
    var c = navigator.connection || {};
    if (c.saveData || /2g/.test(c.effectiveType || '')) return;
    files.forEach(function (f) {
      if ($('link[data-next="' + f + '"]')) return;
      var l = document.createElement('link');
      l.rel = 'prefetch'; l.href = f; l.setAttribute('data-next', f);
      document.head.appendChild(l);
    });
  }
  window.addEventListener('load', function () {
    setTimeout(function () {
      var go = function () { prefetch(['vocab.css', 'battle.css', 'quest-core.js', 'practice-fx.js', 'vocab.js', 'battle-art.js', 'battle-fx.js', 'battle.js', 'grammar.css', 'grammar-core.js', 'grammar.js', 'verbs.css', 'verbs-core.js', 'verbs.js']); };
      if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 4000 }); else go();
    }, 1500);
    var g = $('#gameBtn');
    if (g) g.addEventListener('click', function () { prefetch(['monster/']); }, { once: true });
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
