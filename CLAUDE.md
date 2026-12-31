# 專案背景（給 Claude 看的）

國中英文課文朗讀練習網站。學生用手機開啟，聽示範、點單字聽發音、用語音辨識檢查朗讀、錄音自己聽。
另有不規則動詞過去式（`verbs.html`，見下方「不規則動詞過去式」）、給低成就學生的「分段跟讀」和「句子重組」兩種練習模式（見下方「練習模式」）、「單字對戰」遊戲（`battle.html`，見下方「單字對戰」），以及打魔王前先學單字的「單字練習」（`vocab.html`，見下方「單字練習」）、給導師早自修考單字的「單字小考小幫手」（`quiz.html`，見下方「單字小考小幫手」）、學生每天背會考單字的「會考單字本」（`exam.html`，見下方「會考單字本」）。課堂模式（教室大螢幕用）可以用按鈕切換或網址 `?class=1`（見下方「課堂模式」）。
使用者是國中英文老師，不是工程師。

- 網站：https://iuxjimai-dev.github.io/english-reading/
- 儲存庫：iuxjimai-dev/english-reading，GitHub Pages 從 `main` 分支根目錄發布
- 給老師的操作說明在 `README.md`

## 和老師溝通

- 一律用**繁體中文、台灣用語**回覆，就算老師打的是簡體字也一樣。
- 說明操作時寫出點哪裡、選什麼，一步一步來；少用技術名詞。
- 一般小修改：老師要求直接推送到 `main`，不用開分支或 PR。
- **依《English-Hub-Final-Spec》分階段修改時（2026-12 起）**：每個階段在獨立的測試分支（例如 `claude/stage0-1-maintenance`）上做，每個修正一個 commit、可以單獨 `git revert`；**老師驗收同意後才合併到 `main`**，不自己合併、不部署、不改試算表、不搬資料。完成報告要寫基準 SHA、commit SHA、修改清單、測試結果（通過和失敗）、預覽方式、限制和回復方式。

## 測試站（Cloudflare Pages，2026-12 起）

- 測試站只發布 **`preview` 分支**（Cloudflare Pages 專案 `english-hub-preview`）；正式網站（GitHub Pages）只發布 `main`，兩邊互不影響。測試站是另一個網域，學習紀錄自動和正式網站分開。
- `preview` 分支＝某個測試分支＋一個「測試站專用」commit（`_headers` noindex、`404.html`、`_preview/`、每頁的 noindex 和左下角「測試站 PREVIEW｜階段｜commit」標籤；805 虛擬教室不加）。**`preview` 分支和這些檔案絕對不可以合併到 `main`**，也不要從 `preview` 開新分支做功能。
- 更新：`git checkout preview && git pull`，`python3 _preview/build.py <測試分支> "<階段文字>"`，`git push -f origin preview`（說明在 preview 分支的 `_preview/README.md`）。每次都從測試分支重新產生，網址不變。

## 維護分工（重要）

| 範圍 | 誰維護 | 規則 |
|------|--------|------|
| 主網站（`index.html`、`app.js`、`vocab`、`battle`、`exam`、`quiz`、`teacher`、共用的 `config.js`／`sheet.js`／`words.js`／`icons.js`…、`monster/`、`tests/`） | Claude Code／Duet | 照本檔案的規則改 |
| `classroom805.html`（805 虛擬教室） | Claude Code／Duet（2026-12-24 起，之前是 ChatGPT） | 以儲存庫裡的版本為準，**不要再拿 ChatGPT 的檔案整檔替換**。改動先放測試站給老師試玩，**老師同意後才合併到 `main`**，不和主網站的改動混在同一個 commit。網址固定 `classroom805.html`。 |

- `classroom805.html` 完全獨立：不載入主網站任何 JS／CSS，只用自己的 localStorage key（`a722ButtonCap`、`a722RunToggle`、`a722Span`、`a722Touch`、`class805.book.v1`），所以主網站改共用程式不會影響它。它會**讀** `enReadingPractice.learner.tab`、`enReadingPractice.learners.v1`（目前學習者）和 `enReadingPractice.classMode.v1`（課堂模式），只讀不寫；改這三個 key 的格式時要一起改 805。
- `monster/index.html`（答單字打怪）**依賴主網站的共用程式**，改這些介面之前要先確認打怪還能用（見下方「共用程式的依賴」）。兩款單字遊戲（單字對戰、答單字打怪）各自維持，不合併、不重做。

### 共用程式的依賴（改了要測打怪）

打怪載入 `../config.js`、`../sheet.js`、`../words.js`，用到這些介面（名稱、參數、回傳格式都不能改；要改就同時改打怪並測試）：

- `CONFIG.SHEET_ID`、`CONFIG.TABS`、`CONFIG.VERSION_TAB`、`CONFIG.WORD_TAB_SUFFIX`
- `SheetLoader.load`、`SheetLoader.parseCSV`、`SheetLoader.versions`、`SheetLoader.bookLabel`、`SheetLoader.errorMessage`、`SheetLoader.extractSheetId`
- `WordKit.parseWords`（打怪的 `parseExtra` 依**相同的列篩選條件、相同順序**對齊多出來的欄位，所以 `parseWords` 收哪些列的規則改了，打怪的提示會對錯字）、`WordKit.distractors`、`WordKit.EXAM_TAB`
- 網址參數 `?sheet=`、`?tab=`、`?lesson=`（逗號分隔）
- `quest-core.js` 的 `QuestCore.pickDeck`、`createRun`、`trickyOptions`（沒有時打怪改用自己的簡單規則）；`WordKit.Stars.info`／`add`、`WordKit.CLASS_MODE`、`WordKit.link`；`Learner.pref`／`setPref`（`monster.job`）、`Learner.classMode`、`Learner.needAsk`

改 `config.js`、`sheet.js`、`words.js` 後，至少跑 `tests/run.js` 裡的 `stage1-navigation`（含打怪開啟、選課）、`monster` 和相關測試。

## 帳號規則（重要）

- 這個專案的 Google 檔案一律放在老師的 **AI 專用 Google 帳號**，**不要**放在私人主帳號。
- 曾經發生過：Google Drive 連接器連的是 AI 帳號，Google 試算表連接器卻連到私人主帳號，結果讀得到舊檔、改不了新檔。如果工具回「Permission denied」或找不到檔案，先懷疑連接器連錯帳號，請老師到 https://claude.ai/customize/connectors 用 AI 帳號重新連接，再開新的工作階段。
- 曾經遇過 Google 試算表連接器不能編輯主試算表（寫入回 Permission denied）。老師已經用 AI 帳號重新連接，**現在可以用 Google 試算表連接器編輯主試算表**（寫入句子、新增或改名分頁）。如果又出現 Permission denied，先請老師確認連接器是不是連到 AI 帳號。

## 資料來源：Google 試算表

- 預設試算表：https://docs.google.com/spreadsheets/d/1BFH_UDhkpYkuMEqFUBIeBNCQq5MccfkbcEyFREYWR68/edit（已設為「知道連結的任何人可檢視」）
- **一冊一個分頁**：七上、七下、八上、八下、九上、九下（`CONFIG.TABS`）。畫面只顯示有句子的分頁；不在清單裡但有句子的分頁照原名排在最後。
- **課本版本**：`CONFIG.VERSION_TAB`（「版本設定」）分頁，欄位 `冊別`、`版本`、`備註`（前 5 列要有「冊別」「版本」）。`SheetLoader.versions(tabs)` 回傳 `{ 七上: '康軒' }`，`SheetLoader.bookLabel(名稱, versions)` 回傳「七上・康軒版」（版本已經以「版」結尾就不再加），沒填就是原名。**只用在畫面**（朗讀頁、對戰頁的冊別按鈕和標題，老師專區的表格和冊別選單）；進度 key、網址 `tab`、`lastTab`／`lastBook`、MP3 路徑、對戰紀錄 key 一律用原本的分頁名稱。這個分頁沒有「英文句子」「單字」欄，所以不會被當成句子或單字分頁。三個頁面呼叫 `SheetLoader.load` 時 `tabNames` 都要加 `CONFIG.VERSION_TAB`，讀不到分頁清單（改用名稱讀取）時才讀得到。
- 讀不到分頁清單、改用名稱讀取時，試算表的**第一個分頁**和「不存在的分頁」內容完全一樣（2026-12 實測：gviz 的 CSV、JSON 的 `sig`、標題列都分不出來）。`probeByName` 的做法：和 sentinel 內容相同的名稱裡，依標題列判斷種類（`英文句子`＝句子、`單字`＝單字、`冊別`＋`版本`＝版本設定），只把這份內容給**一個**種類對得上的名稱（標 `guessed: true`），優先選「同一冊的另一種分頁有讀到」的（有「八上」就猜「八上單字」），否則選清單裡最前面的（通常是七上）。所以第一個分頁不會再被丟掉，但萬一第一個分頁是「八上」而「七上」不存在，可能被當成七上（只有改用名稱讀取時才會發生）。單字對戰、單字練習的 `tabNames` 也帶句子分頁名稱，就是為了這個判斷。
- 欄位：`課次`、`編號`、`分類`、`英文句子`、`中文翻譯`、`小提醒`，以及選用的 `分段`（`row.seg`）。依標題文字找欄位，前 5 列裡要有「英文句子」，否則整個分頁當成沒有句子。**多出來的欄位（例如「考點」）會被忽略**。
- `編號` 請全部填數字。gviz 遇到同一欄數字和文字混在一起，可能會把少數類型的值讀成空白。
- **加句子、改句子只要改試算表，不用改程式。**
- **換出版社或換版本（每年五月選書）不要覆蓋原本的分頁**：所有紀錄用「試算表 ID＋分頁名稱＋課次＋編號」對應，不看句子內容，覆蓋後舊紀錄會被當成新教材的同一句。請另開一份新的試算表（或用新的分頁名稱）。不同出版社＝不同試算表，紀錄自動分開（評估見 `docs/stage2c-release.md`「多出版社教材的擴充性評估」）。

### 讀取方式（`sheet.js`，學生頁面和老師專區共用）

0. 換頁不用重新等 Google（2026-12）：`SheetLoader.load` 的 `cache` 選項。`'fast'`（學生頁面）＝先用上次讀到的教材馬上顯示，背景向 Google 確認，內容不同時：學生還沒操作就直接重新載入；已經在操作就顯示「老師更新了教材」（`#sheetNew`，按「換成新的」才重新載入）；練習中、對戰中不提示；`'fallback'`（教師專區、小考）＝先讀 Google，讀不到才用上次的。沒帶 `cache` 就和原本一樣（`teacher.html` 檢查試算表、打怪單獨開時）。存在瀏覽器的 Cache Storage（`SheetLoader._cache`），**不是** localStorage，只存教材內容、不存學生資料；只有用分頁清單（`method: 'list'`）完整讀到、沒有任何分頁失敗時才存。

1. 讀 `https://docs.google.com/spreadsheets/d/{ID}/htmlview`：從 `<title>` 取得檔名（去掉「 - Google 雲端硬碟」之類的後綴），從 `items.push({name: "...", pageUrl: "...", gid: "..."})` 取得所有分頁的名稱和 gid。
2. 用 `gviz/tq?tqx=out:csv&gid=...` 逐一讀取每個分頁。
3. 如果 htmlview 的格式變了、找不到分頁清單，改用 `&sheet=名稱` 讀取 `tabNames` 裡的名稱，並和「一定不存在的分頁」的內容比對，內容相同就當成不存在（第一個分頁例外，見上面）。

已實測確認的 Google 行為（2026-12）：
- **gviz 用 `sheet=` 指定不存在的分頁名稱、或不存在的 gid 時，不會報錯，而是回傳第一個分頁**。所以不能用 `sheet=` 判斷分頁是否存在。
- docs.google.com 的 htmlview、gviz 都有 CORS（`access-control-allow-origin` 會照 Origin 回傳）。
- 沒有公開的試算表：curl 會拿到 401，但**瀏覽器會被 302 轉到 accounts.google.com，跨網域讀取失敗**。所以 `fetch` 用 `redirect: 'manual'`，遇到轉址（`opaqueredirect`）就當成「沒有開放共用」。
- 不存在的試算表 ID：404。

## 練習模式（`modes.js`、`segmenter.js`）

- 每一課上方的模式列 `#modes`：`read`（朗讀，原本的功能，**不要改它的行為**）、`chunk`（分段跟讀）、`puzzle`（句子重組）。選的模式存在設定的 `mode`。
- `app.js` 把共用功能放在 `api` 物件傳給 `PracticeModes.render(mode, rows, list, api)`；`modes.js` 要在 `app.js` 之前載入。
- 新模式用溫和回饋：不顯示分數、不用紅字，答錯只顯示「🙂 再試一次」。
- 朗讀成績（`evaluate`，2026-12）：`.miss-words`「點一下，再聽一次」列出沒念對的字（`missHtml`，最多 6 個，點了呼叫 `speakWord`）、通過時有「下一句 →」（`.btn-next`）；成績在畫面外時 `showResult` 捲到看得到的地方。計分和紀錄規則沒有改。
- 分段跟讀：一次只亮一段（其他段 `opacity .3`）。每段「聽一次」（電腦語音念那一段）、「我來念」用 `Matcher.bestResult` 比對該段，達到 `PASS_THRESHOLD` 就提早停止辨識並自動換下一段；全部段落過了念整句，整句過了才給星星。「聽整句示範」會標出正在念的段落：有 MP3 時依字數比例估算時間，沒有 MP3 時電腦語音一段一段念。
- 句子重組：`Segmenter.puzzlePieces`（6 個字以內用單字，否則用段落）＋ `Segmenter.shuffle`（保證打亂後不是正確順序，相同文字的字卡視為相同）。點錯的字卡加 `.shake`；點答案列的字卡會把它和後面的字卡退回。排對後自動播放整句、顯示中文和小提醒。
- 分段規則（`segmenter.js`，可用 Node `require` 測試）：`分段` 欄有填就用 `/` 切，但去掉 `/` 後必須和英文句子逐字相同，否則 `customInvalid` 並改用自動切分（老師專區會列出這些句子）。自動切：先依標點（縮寫如 a.m. 不切），超過 6 個字的段落用動態規劃挑整體最自然的切法（`splitCost` 是每個切點的不自然程度，`lengthCost` 偏好段數少、4 個字左右），合併只有 1 個字的段落。每段 2～6 個字；只有完全不能切時才會超過 6 個字。
- 不能切開的地方（`lock`）：`PHRASES` 裡的固定搭配（pay for、leave for、look for、wait for、get to、think/worry/talk about、listen to、show … around、shake hands with、spend … on、have/had/need/want to、be going to、be nice/friendly to、be＋形容詞＋to、in front of、an arm and a leg，動詞各種形態都算），以及「主詞片語」（the／my／everyone／人名開頭、中間有介系詞、後面接 be 動詞或助動詞，例如 the vendors along the railway）。老師要新增固定搭配，就加在 `PHRASES`。
- 其他軟性規則：不切開 the/my＋名詞片語、專有名詞、代名詞主詞＋動詞、check out 這類片語動詞；不停在 is/can/will 後面（There are 例外）；連接詞前面最好切。
- 改分段規則後，用 Node 對七上、八上所有句子跑一次，比對改前改後的切法，確認每段 2～6 個字、字沒有被改動。

## 單字對戰（`battle.html`、`battle.js`、`battle.css`）

- 單人打魔王＋雙人搶答（見下面），**不做排行榜**。設定在 `config.js` 的「單字對戰」區塊（`WORD_TAB_SUFFIX`、`BATTLE_SECONDS`、`BATTLE_SECONDS_HARD`、`BATTLE_SECONDS_EXTREME`、`BATTLE_SPEEDUP_*`、`BATTLE_MIN_SECONDS`、`HERO_HP`、`BOSS_HP`、`BASE_DAMAGE`、`BOSS_DAMAGE`、`SHOW_ANSWER_SECONDS`、`HIDDEN_*`）。battle.js 讀新設定時用 `cfgNum(值, 預設)`，老師的 config.js 少了也不會壞。
- 難度（`bset.difficulty`：easy／normal／hard／extreme，`DIFFS`、`DIFF_ORDER`）取代舊的「輕鬆模式」勾選；舊設定 `easy: true` 載入時搬成 easy（`bset.easy` 仍同步寫入）。秒數：`baseSeconds(d)`；挑戰、極限 `speedSeconds(d, combo)`＝基本秒數 − 0.5 × floor(連擊 / 3)，最少 2.5（答錯連擊歸零就恢復），加速時 `speedPop` 顯示「加速！」。**秒數、血量、傷害不能改變**（舊的最快紀錄才能繼續比；出題規則 2026-12 體驗升級時改過，見下面「出題」），`g.diff` 在開戰時決定。選課畫面 `#diffPick`（`.diff-btn[data-diff]`）、`#diffNote`。紀錄 key 後綴：一般不加、輕鬆 `|輕鬆`（和舊版相同，舊紀錄沿用）、挑戰 `|挑戰`、極限 `|極限`；`bestHtml` 顯示目前難度的紀錄，其他難度列在 `.best-others`。
- 隱藏魔王：只選一課（`oneLesson()`）、難度不是輕鬆、打贏（不是複習、不是範例單字）→ `unlockAfterWin` 寫入 `unlocked[課次]`。選課畫面 `#hiddenEntry`（沒打倒前只顯示剪影 `boss.shadow` 和「？？？已出現」，不露名字）、課次按鈕 `.chip-mark`（`ic-mystery`／`ic-badge`）、`#badgeCard` 徽章欄（有解鎖過才顯示）。`startBattle(words, review, hidden)`：`hiddenWords()`＝這一課全部單字（不管必背）、`pickType` 一開始就有全部題型且拼字權重 5、血量 × `HIDDEN_BOSS_HP_RATE`、答錯扣 `HIDDEN_BOSS_DAMAGE`、正確答案顯示 `HIDDEN_SHOW_ANSWER_SECONDS`；難度照樣有效；紀錄 key `試算表|冊別|課次|隱藏[難度後綴]`（不分必背）。打倒隱藏魔王（任何難度）→ `badges[課次]`；一冊 `state.lessons` 全部有徽章 → `heroes.guardian`，新角色「星光守護者」（`HEROES.guardian`，`locked: true`，投射物 `PROJ.badge`）出現在角色欄（沒解鎖時是 `silhouette()` 剪影、disabled）。`currentHero()` 會擋掉沒解鎖的角色。
- 隱藏魔王造型 `HIDDEN_TYPES`（6 種）× `HIDDEN_COLORS`（7 組深色＋發光色），`hiddenBossFor(lessons, 課次)`，背後有 `aura()` 光芒；對戰時 `#bossSprite.hidden-boss`（SVG 發光動畫，reduced-motion 關掉）、`#arena.hidden-fight`（深色戰場）。都是原創，不要畫成現有遊戲或卡通的角色。
- 雙人搶答（`bset.mode`＝`'solo'`／`'duel'`，`#modePick`；選課畫面 `#setup.duel` 時 `.solo-only` 隱藏、`.duel-only` 顯示）：`bset.duel.players`＝`[{ name, hero }, { name, hero }]`（0 紅、1 藍，記住），讓分 `handicap`（none／red／blue）只放在記憶體、每次載入從不讓分開始。`startDuel(words)` 建 `dg`（`p[i]`：`name`、`hero`、`hp`、`max`、`correct`、`streak`、`wrongQ`、`lockUntil`），`show('duel')`（`#duel` 也加 `in-battle` 釘住，另加 `body.in-duel`）。`duelNext`：題型 `duelType`（en2zh 3、zh2en 2、listen 2，**沒有拼字**），選項用 `WordKit.distractors`，兩邊 `duelOrders` 給不同順序（`.dopt[data-p][data-i]`，`data-i` 是 `q.options` 的位置）。秒數 `baseSeconds(難度)`（不加速），輕鬆不計時；`duelStartTimer` 在 `rotateBlocked()`（直放手機 `(orientation: portrait) and (max-width: 599px)`，`#rotateHint` 用 CSS 顯示）、ⓘ、切到背景時暫停。`duelAnswer(pi, oi, btn)`：答對 → `resolved`、`duelAttack`（投射物從自己飛向對方，傷害 `damageFor(連續搶到次數)`）；答錯 → 該方 `lockUntil` = 現在＋`DUEL_LOCK_SECONDS`、`.locked`＋`.shake`、該選項 disabled，鎖完還能再搶；兩方都 `wrongQ` 或時間到 → `duelNoWinner`（顯示答案、念、換題、不扣血）。作答用 `pointerdown`（舊瀏覽器 `touchstart` 逐一處理 `changedTouches`＋`mousedown`），**不要改成 click**（兩人同時按時第二根手指不一定有 click）。鍵盤 `duelKey`：紅 1234、藍 7890（依畫面位置）。結束 `duelFinish` → `renderDuelResult`（贏家暱稱、角色、雙方答對、`#duelAgain`、`#duelSwap` 交換 `players` 和讓分）。**不呼叫 `Stars.add`、不寫紀錄**。版面：`.duel-bars`（雙方血條、題數、離開）→ `.duel-q`（題目、計時條，正中間）→ `#duelField` 左右兩個 `.duel-side`（`.dsprite`＋2×2 `.dopts`，藍方 row-reverse、角色 `scaleX(-1)` 面向對方）；`autoFit` 在雙人時改用 `duelFit`（`#duel.tight-1`／`tight-2`）。CSS 不用 flex gap（直接 margin），grid 有 `grid-gap`。設定 `DUEL_HP`、`DUEL_HANDICAP_RATE`、`DUEL_LOCK_SECONDS`。測試：完整版 Chromium＋CDP `Input.dispatchTouchEvent` 一次送兩個觸控點模擬兩人同時按；740×360、640×360、1180×820、1920×1080 確認 8 個選項都在畫面內、題目置中、紅左藍右、不捲動；360×740 直放要出現提示且計時不動；`window.BattleQuiz._dg()` 取狀態。
- 單字分頁名稱＝冊別＋`單字`（例如「八上單字」），欄位：`課次`、`編號`、`單字`、`詞性`、`中文`、`必背`、`備註`。前 5 列要有「單字」；`單字`、`中文` 都有才算一筆；`課次` 留白沿用上一列；`必背` 有填就算（「否、N、0、X、-」不算）。用 `SheetLoader.load` 讀，再用 `parseWords(tab.csv)` 解析，所以這些分頁不會出現在朗讀頁面。
- 讀不到試算表、網址的 sheet 看不懂、或沒有單字分頁：用 `SAMPLE_WORDS`（10 個，冊別名稱「範例」）並顯示提示。
- 網址參數：`?sheet=`、`?tab=`（冊別，不含「單字」）、`?lesson=`（可用逗號分隔多課）。朗讀頁面的 `#battleLink` 由 `app.js` 的 `updateBattleLink` 帶入目前的 sheet／tab／lesson。
- 回朗讀頁（`#backLink`；對戰 `backUrl()`、單字練習 `indexUrl()`，規則相同）：帶 `tab` 和 `lesson`。`state.origin`＝網址帶來、找得到的冊別＋**網址的第一課**（多課時）。同一冊時：只選一課就回**那一課**（和標題「八上 L5」一致，學生在功能裡換課也回換過的課）；選多課時出發課在裡面就回出發課，否則回自然排序第一課；選「全部」回出發課，沒有出發課只帶冊別。瀏覽器的返回鍵是回到離開前的朗讀頁（瀏覽紀錄），不受這個規則影響。
  **依進入來源（階段 2a）**：首頁 `#hub` 顯示時，`updateBattleLink` 給單字學習、課本複習、單字對戰的連結加 `from=home`（`collapseHub` 時重算；作業連結收起入口時不加）。單字練習、對戰看到 `from=home`（`fromHome`）：返回網址多 `home=1`、按鈕字改「首頁」，兩頁互相的連結（`pageUrl`、`vocabUrl`）也帶著 `from=home`；`index.html` 看到 `home=1`（`wantHome`）就不收起入口，並馬上從網址拿掉 `home`。冊別、課次照上面的規則。沒有 `from`（舊作業連結、老師給的單字練習連結）照原本回朗讀頁。今日練習的單字頁返回＝`dailyIndexUrl()`（首頁的今日卡片）。會考單字本的返回只帶 `sheet`，本來就回首頁（按鈕字是「首頁」）。打怪、805 教室沒有自己的返回鍵。會考單字本沒有課文：有出發課回出發的冊課，否則回 `index.html` 不帶 `tab`（不會出現「找不到會考」）。範例單字不帶冊課。
- 出題（2026-12 體驗升級，`quest-core.js` 的 `QuestCore`，和答單字打怪共用，Node 可 `require`）：
  - 一場只練 `CONFIG.BATTLE_DECK_SIZE`（7）個字（隱藏魔王 `HIDDEN_DECK_SIZE` 10），不是整課隨機抽。`pickDeck` 依熟練度星星和上次練習時間分類（`kindOf`：weak 要加強、fresh 沒遇過、fade 快忘記、solid 熟了），先挑要加強的、沒遇過的（必背優先），再配一兩個熟的；這次打開網頁剛答對過的字排後面，所以連打幾場會把整課練過一輪。
  - 同一個字由簡單到難再出現（`createRun`，`MAX_LV` 3）：0 看英文選中文 → 1 看中文選英文／聽發音 → 2 拼一個字母 → 3 拼兩個字母（多給 `BATTLE_SPELL2_BONUS_SECONDS` 秒）。熟的字從難一點開始（`startLevel`），答錯降一級、過兩題再考。備註含「認識字彙」、`spellSlots` 挖不出來的字不出拼字題。
  - 看中文選英文的選項混進拼法像的字（`trickyOptions`／`lookalikes`），湊不滿就用原本的 `distractors`。打怪（2 顆星以上）、單字練習（1 顆星以上）的看中文選英文也用它。
  - 熟練度：一個字一場**最多加一顆星**（第一次就答對才加），答錯減一顆（一場一次），時間到不加不減。
  - 絕招：每連擊 5 次放一次。改出題規則後跑 `tests/suites/quest-core.js`，並用 Node 模擬不同答對率的勝率（目前：答對率 35% 勝率約 90%，55% 以上 100%，一場 11～16 題）。
- 選項（`distractors`）依序從「同課同詞性 → 同課 → 同詞性 → 全部」挑，而且和題目、其他選項不能太像（`closeness`）：2＝英文互相包含（字依序出現，複數 s 算同一字）、中文某個意思相同、去掉「去在的一下…」後相同、或在 `CONFIG.BATTLE_SAME_MEANING` 同一組；1＝中文一個是另一個的子序列（星期／星期一）。先排除 ≥1，不夠才只排除 2，單字真的太少才不管。`window.BattleQuiz` 是給測試用的。改出題規則後，用真的七上、八上單字分頁跑一次，列出被擋下的組合檢查。
- 傷害：`BASE_DAMAGE × min(2.2, 1 + 0.2 × (連擊-1))`。魔王血量 `clamp(單字數×12, 50, BOSS_HP)`。調整數值時，用 Node 模擬不同答對率的勝率和時間（README 有目前的結果）。
- 美術和特效（2026-12 重畫）：`battle-art.js`（`BattleArt`：角色、魔王、隱藏魔王、場景、投射物、台詞，全部內嵌 SVG，分成披風／身體／頭／手，表情 `.f-n`／`.f-h`／`.f-w`）、`battle-fx.js`（`BattleFX` canvas 粒子、`BattleMusic` Web Audio 即時合成的原創背景音樂，念單字時自動變小聲，選課畫面可關，設定 `bset.music`）。`prefers-reduced-motion` 和很慢的手機（`BattleFX` 的 low）會自動減少特效。
- **`battle.css` 也被 `vocab.html`、`exam.html`、`quiz.html` 載入**：新增 class 時不要用太普通的名稱（例如 `.stage` 會把單字練習的畫面變藍底；對戰的舞台卡叫 `.vs-stage`）。
- 角色（`HEROES`，4 個）和魔王（`BOSS_TYPES`，6 種 × 8 種顏色，依課次在冊別裡的順序決定；多課／全部加皇冠成為大魔王）都是原創 SVG，**不要畫成任何現有遊戲或卡通的角色**。
- 打擊感：出招（`.atk`）、投射物（Web Animations API）、受擊閃爍（`.hurt`）、畫面震動（`.shake-1~3` 依連擊）、傷害數字（`.pop`）、連擊光圈（`.burst`）。音效全部用 Web Audio 即時合成（`Snd`），右上角可關閉。`prefers-reduced-motion` 會關掉大部分動畫。
- 對戰畫面剛好一個螢幕高、不能捲動（`body.in-battle`：`height: 100dvh`，不支援時 `fitHeight()` 用 `innerHeight`；底部加 `env(safe-area-inset-bottom)`）。版面由上到下：標題列 → 戰鬥區 `.arena`（`flex: 1`，空間不夠時只縮它）→ 狀態列 `.status-row`（第幾題、計時條、離開）→ 題目和選項 `.qbox`（固定高度，永遠完整顯示）。**不要用 vh 算區塊高度**。答錯時的正確答案 `.reveal` 疊在題目上，不增加高度。聽發音的喇叭固定 68px（不超過 80px），只跳兩下，旁邊有「點喇叭再聽一次」。畫面不夠高時 `autoFit` 依序加 `body.fit-1`（戰鬥區只剩名字、血條和 48px 小頭像）、`fit-2`（字和按鈕變小，選項 48px）、`fit-3`（再更小，選項至少 44px）：判斷 `#battle` 的 `scrollHeight` 是否超過 `clientHeight`，戰鬥區被擠到 150px 以下也用 `fit-1`。手機橫著拿（寬 ≥640、高 ≤520、寬高比 >1.5）先用 `body.side`（左邊戰場、右邊計時和題目），放不下加 `side-s`（字和按鈕小一點），還是放不下才回到上下排的 `fit-1～3`。雙人的選項字太長時 `fitOptions()` 縮字，不從一個字中間斷開；高度 ≤460 不顯示鍵盤提示。換題時只會更精簡、不會變回去（避免忽大忽小），視窗大小改變（含全螢幕切換）才重新判斷。標題列「🔍 縮小畫面」（`bset.compact`，`body.compact`）＝至少 `fit-2`；「⛶ 全螢幕」用 Fullscreen API，不支援就隱藏。「離開」旁的 ⓘ 顯示視窗、visualViewport（含 scale）、devicePixelRatio、userAgent 等，打開時計時暫停。改版面後用 Playwright 測 960×470、1097×540、800×420、360×640、412×700、390×664、1366×768、1920×1080，確認選項、計時條、離開、ⓘ 都在畫面內、`scrollHeight` 不超過畫面。
- 頁首（`.battle-head`，單字練習共用）：選課、結果畫面（不在 `in-battle`／`in-practice`）`flex-wrap: wrap`，`h1` 至少 6.5em，放不下時 `.head-tools` 自動換到第二行置中（auto margin）；對戰中、練習中維持一行省略的寫法。改頁首後跑 `tests/suites/layout.js`。
- 對戰時「釘住」（安卓 Chrome 單指一滑會讓網址列收起一半、頁面被推上去）：`show('battle')` 在 html、body 加 `in-battle`；`html.in-battle` 和 `body.in-battle` 都 `overflow: hidden; overscroll-behavior: none`，body 是 `position: fixed` 的容器，高度 `var(--app-h)`＝`fitHeight()` 依 `visualViewport.height × scale` 設定。`touchmove`（`passive: false`）在對戰中一律 `preventDefault`，`.scrollable`（ⓘ 面板 `.info-card`）除外，所以 body **不要**設 `touch-action: none`（會讓面板也不能捲）。`scroll`、`resize`、visualViewport 的 `resize`／`scroll` 發生時，`unscroll()` 把 scrollY 拉回 0，再 `fitHeight` + `autoFit(true)`。按「開始對戰」時 `showFsHint()`：支援全螢幕、還沒全螢幕、`bset.fsHintOff` 沒開才顯示，12 秒後自動收起。測試：完整版 Chromium＋CDP `Input.dispatchTouchEvent` 在對戰中滑動，確認 touchmove 的 `defaultPrevented`、scrollY 0、選項在畫面內；在 html 下加一個很高的元素再 `scrollTo(0, 100)`，確認會被拉回 0；`setViewportSize` 改高度模擬網址列；朗讀頁滑動要能捲、`scrollTo` 不會被拉回。
- 禁止縮放：`index.html`、`battle.html`、`vocab.html`、`exam.html` 的 `<html class="no-zoom">`，`style.css` 讓 html、body `touch-action: pan-x pan-y`、可點的元素 `manipulation`；另外擋 `gesturestart`（iPhone Safari）。老師專區沒有加。測試要用完整版 Chromium（`chromium.launch({channel:'chromium'})`）和 CDP `Input.dispatchTouchEvent` 送兩指觸控，headless shell 和 `synthesizePinchGesture` 沒有反應，量不出差別；拿掉 `no-zoom` 對照時兩指張開 scale 會變 5。
- 計時用 requestAnimationFrame，切到別的 App（`document.hidden`）時暫停。難度「輕鬆」不計時。
- 聲音：`voices.js`（`EnVoices.list/pick/optionsHtml`）是朗讀頁和對戰頁共用的聲音清單和自動挑選規則。對戰頁選課畫面有 `#voiceSelect`，存到 `enReadingPractice.settings.v1` 的 `voiceURI`（讀出整個物件再改這一個欄位，不要蓋掉其他設定）。
- 念單字（`say`，回傳 Promise）：`stopSpeech()` 先 `cancel()`，再等「`SPEAK_AFTER_CANCEL_MS`（100）和音效剩餘時間（`Snd.busyMs()`，最多 800）較大者」才 `speak()`；念的時候 `Snd.pause()`（`Snd.play` 不出聲、總音量 0），`onend`／`onerror`／逾時後 `Snd.resume()`。語速 `CONFIG.WORD_RATE`（0.8）。答錯：先播「答錯」和「被打」音效，300 毫秒後 `say`，正確答案至少顯示 `SHOW_ANSWER_SECONDS` 而且等念完（最多多等 2.5 秒）才換題。作答時先 `stopSpeech()`，出招音效才出得來。開戰時那個音量 0 的 `' '` 是喚醒 iPhone 語音用的，不算念單字。
- 舊機種：**不要在畫面上用表情符號**（舊型安卓顯示成方塊），圖示一律用 `icons.js`（`Icons.svg(名稱)`；HTML 寫 `<i data-ic="名稱"></i>`，`init` 時 `Icons.fill()`）。朗讀頁和 `config.js` 的訊息不在此限。`battle.css` 用到新語法時先寫舊寫法：`clamp()` 前面先寫固定的 `font-size`、不用 `inset`／`min()`／`translate` 屬性做版面（`bob` 動畫的 `translate` 不支援就只是不晃）、`env()` 前面先寫固定值、grid 的 `gap` 前面加 `grid-gap`。flex 的 `gap`（Chrome 84 以前不支援）由 `battle.js` 偵測，不支援就在 html 加 `no-flexgap`，CSS 改用 margin。角色大小的保險：`fixSpriteSize()` 在精簡等級 0 時量出戰鬥區可放角色的空間，SVG 明顯比較小就用像素指定（html 加 `sprite-fixed`）；`fit-1`／`fit-3` 的 SVG 直接寫 px。測試：用 `page.route` 把 battle.css 的新語法宣告拿掉、強制 `no-flexgap`，或加 `.sprite svg { width: 36px; height: 36px }` 模擬角色變很小，比較角色大小；掃描畫面文字、title、aria-label、::before/::after 確認沒有表情符號。
- 測試：`page.route` 回傳含「八上單字」分頁的假試算表，`speechSynthesis.speak` 換成記錄文字；依 `BattleQuiz._q()` 的答案點選，測勝利、答錯、時間到、輸、複習、紀錄、各難度秒數和加速、範例單字、1920×1080 投影版面。不計時的測試點 `.diff-btn[data-diff="easy"]`（或 localStorage 設定 `difficulty: 'easy'`）。隱藏魔王：用 `BattleQuiz._pickType` 跑幾千次看題型比例（不要靠一場對戰剛好出幾題拼字，會不穩），測解鎖流程、徽章、新角色、課堂模式分開存、360×640／412×700／1920×1080 版面、舊寫法（no-flexgap）。

## 答單字打怪（`monster/index.html`）

- 對象是程度弱、低動機的學生：能順利打完一輪、願意玩第二輪。畫面文字**不要出現「簡單、困難、補救、程度」這類字眼**，題數和職業都不貼程度標籤。不做帳號、排行榜、地圖、世界 Boss、寵物、裝備。
- 設定都在 `GAME`：`JOBS`（`id`、`name`、`lives`、`hints`、`seconds` 0＝不計時、`healAll`、`combo`、`note`，`{秒}` 會換成秒數）、`LISTEN_EXTRA`（聽力題多給幾秒）、`ROUNDS`（`q` 幾題、`deck` 幾個字，字不夠用 `deckSize` 縮）、`DEFAULT_ROUND`。騎士 5 心 3 提示；祭司 3 心 2 提示 `healAll`；刺客 2 心 1 提示 12 秒 `combo`。**三個職業加星星的規則相同**，刺客只多特效（`comboPop`、`comboArcs`，`prefers-reduced-motion` 不加）。
- 職業記在 `Learner.setPref('monster', 'job', id)`（每位學習者分開）；`canPref()`＝有 `Learner`、不是課堂模式、不需要先選人。題數只記在這次打開的網頁。
- 流程：開始畫面 `#pick`（職業 `.job[data-job]` → 題數 `[data-round]` → 冊別 → 課次，`.stickbar` 的 `#startBtn` 固定在卡片最下面）→ `openReady(words)`「先看這局的單字」（`#readyList .wrow` 點了念，`#goBtn`「直接開打」；再玩一次、只練這幾個字也會先看）→ 題目 → 學習卡 → 結算。
- 計時（刺客）：`clock`、`setTimer`／`startTimer`／`stopTimer`，畫面 `#timer`、`body.timed`；切到別的 App（`document.hidden`）暫停；時間到＝`answer(-1)`。
- 學習卡：答對 → `#skipBtn`「下一題」可以直接按，`#goSpell`「來拼字」自由選，不偷看且一次拼對 → 下一擊 `POWER_DAMAGE`。答錯或時間到 → 只有 `#goSpell`，拼完一次 `#nextBtn` 才能按（`#peekBtn`「再看一次」、`#modeBtn` 打字／按字母）；不偷看且一次拼對救回一顆心，祭司（`healAll`）拼完就補。心用完再站起來一局一次（`S.revived`）；祭司每次都補滿那一顆，所以平常不會用完。
- 星星（`track(w, ok, late, hinted)`）：第一次就答對 +1（一個字一局最多一顆）；答錯 −1（一局一次）；**時間到不加不扣**（老師決定）；**用提示才答對不加不扣**，那個字這一局之後再答對也不加。不加不扣時仍 `Stars.add(…, 0)` 記下練過的時間。用提示的字下一局優先再出現。
- 結算：`#firstNum`「第一次就答對 X 個字」（用提示的不算）、`#againList` 要再練的字（答錯過、時間到、用過提示）、`#goodList`、`#missBtn`「只練這 N 個字」、`#againBtn`、`#rangeBtn`。
- 對戰中 body 加 `in-battle`（不跳出「老師更新了教材」）。角色外觀看 `body.dataset.hero`（不要用 `data-job`，會和職業按鈕混在一起）。`window.MonsterGame`（`_s`、`_d`、`_g3`、`_clock`）給測試用。
- 測試：`node tests/run.js -j2 monster`（`monster.js` 玩法、`monster-layout.js` 9 種螢幕和 3D，共用 `tests/lib/monster.js`，`ONLY=段落` 只跑一部分）。改版面要看 360×640、390×664、640×360、1366×650、1920×1080，按鈕不能被擋住。

## 單字練習（`vocab.html`、`vocab.js`、`vocab.css`）

- 和單字對戰用同一份單字分頁；`?sheet=`、`?tab=`、`?lesson=`（逗號分隔多課）和對戰相同。也讀句子分頁（`tabNames` 含 `CONFIG.TABS`），用來找**課文例句**（`exampleFor`：同一課優先，最後一個字可以加 s/es/d/ed/ing，括號、sb/sth 會去掉，`/` 分開的寫法都試）。選課畫面同對戰（冊別、課次複選、只練必背、念單字的聲音），設定存 `enReadingPractice.vocab.settings.v1`（`mustOnly`、`zhFirst`、`sound`、`lastBook`），和對戰的設定分開。
- 網址的冊別或課次找不到（單字練習、對戰相同）：`start()` 最後呼叫 `checkWanted(want)`，用 `showNotice` 明確提示。冊別找不到：「找不到「九下」這一冊，先打開「七上」。請在下面重新選課。」；課次找不到（比對網址的 `lesson` 和最後的 `state.sel`）：「在「七上」找不到「第 9 課」。」，再說明「已經先選好找得到的課次」或「目前選的是「全部」，請在下面重新選課」。停在選課畫面，不會自動開始。用範例單字時不提示（另有範例的提示）。
- 共用程式在 `words.js`（`WordKit`）：`parseWords`、`isMust`、`recognizeOnly`、`spellSlots`、`spellable`、`letterSlots`、`closeness`、`zhMeanings`、`distractors(w, field, n, pool)`、`makeSpeaker(snd, pickVoice)`（念單字和音效錯開的邏輯，對戰也用它）、`Stars`、課堂模式。`battle.js` 的同名函式現在都是指向 `WordKit` 的別名，**改出題規則改 `words.js`**。
- 熟練度：`WordKit.Stars`，存在 `enReadingPractice.wordStars.v1`＝`{ "試算表ID|冊別": { "單字小寫|中文": { s: 0~4, t: 上次練習時間 } } }`。學習模式每個單字每個階段（選擇題、拼字）：第一次就答對 +1，每答錯一次 -1，答錯後再答對不加。對戰一個字一場最多 +1（見「單字對戰」的出題，範例單字不記）。單字卡、配對不改。`Stars.avg` 是選課畫面每個課次的平均（小數一位）；`Stars.review` 是今日複習（星星少→最久沒練，`CONFIG.VOCAB_REVIEW_COUNT` 個，從整冊挑、照只練必背）。
- 接著上次的組學（2026-12）：選課畫面 `#groupRow`（`#groupPick`、`#groupTip`），`learnGroups` 把目前範圍依順序分組，`renderGroups` 預設選第一個「一半以上的字還沒有星星」的組，學生可以改選；課堂模式從第 1 組開始、不顯示熟練度。
- 小動畫 `practice-fx.js`（`PracticeFX.yay`／`celebrate`／`bindSwipe`，會考單字本共用，樣式在 `vocab.css`，`prefers-reduced-motion` 時不出現）。單字卡可以左右滑（右＝會、左＝還不會），上下滑照常捲動，滑不到 60px 不算。拼字可以直接用電腦鍵盤打（字母、Backspace）；星星 3 顆以上而且這次沒錯過的字，拼字從第 1 步直接到第 3 步（每日練習不受影響，照舊只做第 1 步）。
- 學習模式：`CONFIG.VOCAB_GROUP_SIZE`（5）個一組，階段 `intro`（自動念兩次 `sayTwice`、例句）→ `say`（語音辨識，`Matcher.buildWords` + `bestResult` ≥ `PASS_THRESHOLD`；沒有 SpeechRecognition 或不是安全連線就不排這一步；麥克風被拒時 `run.noMic` 讓之後的組都跳過）→ `quiz`（聽發音選中文、看中文選英文交錯，答錯的字換題型放到隊伍最後，直到答對）→ `spell`（只有必背且 `spellable`；第 1 步挖 `spellSlots` 的一個字母＋3 個干擾字母，第 2 步挖 `letterSlots` 的一半（至少 2 個），第 3 步全部字母打亂；拼錯同一步重來）→ `result`（這組結果，最後一組有「去打魔王！」連到 `battle.html` 同一冊同一課；今日複習完改成 `bossLabel`「用「第 2 課」（或「整冊」）的單字去打魔王」，下面 `.boss-scope` 說明今日複習是從整冊挑的字、對戰用選課畫面的範圍）。
- 單字卡：星星少的先出現，背面有例句（`.flash-ex`）；「還不會」插回第 3 張之後，全部按「會」才結束；`zhFirst` 時正面中文、翻面才念英文。配對：`pickPairs` 挑 `CONFIG.MATCH_PAIRS` 個彼此 `closeness` < 2、中文不重複的字，「再玩一次」優先換沒玩過的字（`played`）；連續配對顯示「連續 N 組！」，配錯過的字在結果頁標「再看一眼」；配錯加 `MATCH_PENALTY_SECONDS`；紀錄 `enReadingPractice.vocab.v1`＝`{ match: { best: { "試算表ID|冊別|課次選法[|必背][|N組]": { ms, date } } } }`（N組只在不足 `MATCH_PAIRS` 時加）。
- 回饋一律溫和：答錯選項加 `.miss`（灰藍虛線框），正確答案放在 `.gentle`（淡黃底），**不用紅字**，並念出正確答案。音效 `Snd` 是輕柔的提示音，和對戰一樣有 `busyMs/pause/resume` 給 `makeSpeaker` 用。
- 練習畫面釘住，做法和對戰相同（`html.in-practice`、`body.in-practice` position fixed、`--app-h`、touchmove 擋下但 `.scrollable` 除外、scroll/resize 時 `unscroll`）。差別是題目區 `#stage` 本身是 `.scrollable`、可以捲動（內容長也不會被切掉），所以不需要 `autoFit`。選課畫面照常捲動。
- 圖示一律 `icons.js`（star0、mic、stop、check、cards、match、next、school、calendar），不要用表情符號。
- `window.VocabPractice` 是給測試用的（`_run()`、`_state`、`exampleFor`、`pickPairs`）。測試：假試算表含「七上」句子＋「七上單字」（含認識字彙、不是必背、太短的字），`SpeechRecognition` 換成依 `window.__srNext` 回傳文字的假物件，依 `_run().q.answer`、`_run().sp` 作答；測完整學習流程、星星數、沒有語音辨識、今日複習排序、單字卡、配對紀錄、對戰加星、課堂模式、360×640～1920×1080 版面、釘住。

## 單字小考小幫手（`quiz.html`、`quiz.js`、`quiz.css`）

- 使用者是**不是英文老師的導師**，在教室電視或手機上操作：按鈕、字都要大，流程簡單。入口在教師專區 `#quizLink`（`teacher-zone.js` 只帶 `sheet`，**不能用 `WordKit.link`**，因為 quiz 的 `class` 參數是班級，不是課堂模式；`app.js` 的 `updateBattleLink` 對首頁的 `#quizLink` 也是同樣規則，目前首頁已經沒有這個入口）。老師專區 `#quizSection` 產生連結（`quizUrl()`，載入非預設試算表時加 `sheet=`）。
- 資料：`冊別 + CONFIG.QUIZ_TAB_SUFFIX`（「八上附錄」）分頁，欄位 `課次、編號、單字、詞性、中文、念法`（前 5 列要有「單字」）。`parseQuiz`、`buildBook`：課次照**試算表出現順序**（七上的 Get Ready 在 L1 前，不能自然排序），同課依編號數字排；單字 key＝`課次#編號`。念的文字＝念法 || 單字。和「八上單字」分頁無關，不要混用。
- 網址：`class`（班級，進度 key）、`book`、`mode`（en 念英文 3 次／zh 顯示中文＋詞性、不出聲）、`end`（next 跨課接著考／fill 本課剩不到 N 個時用本課已考過的字隨機補滿，`next` 跳到下一課開頭／loop 本課從頭再輪）、`sheet`。沒有 `class` → `#pick` 選班級（預填上次 `enReadingPractice.quiz.settings.v1` 或 `CONFIG.QUIZ_DEFAULT`），確定後轉到完整網址。
- 範圍 `plan = { items: [{ i, r, n }], next, nextRound, wrapped, kind: seq|manual|random, start, round }`：`planFrom(start, round)`、`prevPlan(plan)`（◀，回傳 `{ start, round }`）、`manualPlan`、`randomPlan`（不改進度）。`rangeLabel`：連續的字合併成「第 5 課 31～32、第 6 課 1～3」，複習補的字只寫「第 5 課複習 2 個」，第 2 輪以後寫「第 5 課（第 2 輪）1～4」。
- loop（`loopPlan`）：本課剩下的字＋從本課第 1 個依序補，每個字的 `n`＝第幾輪；`next`／`nextRound` 一直留在本課（不會自動換課）。比 N 個字少的課就整課考（Get Ready 4 個）。◀ 在本課往回、跨回上一輪；第 1 輪第 1 段再往前才到上一課最後一段。首頁 `#loopNote`「第 5 課第 2 輪」（`plan.round`）、`#nextLessonBtn`「換到第 6 課」（最後一課回到第一課）只在 loop 顯示。手動範圍選到課的最後一個字時，下一次從本課第 1 個、第 2 輪。
- 播放順序（`#orderSeg`，`seq`／`rand`，預設 rand，存在 `enReadingPractice.quiz.settings.v1` 的 `order`；這個 key 用 `setLast` 只改部分欄位，不要整個蓋掉）：`startQuiz` 用 `playOrder(items)` 決定 `R.seq` 一次（隨機盡量不和原本順序相同），之後 `curWord`、上一題（`#backBtn`、←）、再念一次、`state.finished.seq`、答案表（「第 1 題…」）都照 `R.seq`。進度、範圍只看 `plan.items`，和順序無關。
- 進度 `enReadingPractice.quiz.v1`＝`{ "試算表ID|冊別|班級": { plan: { items: [{ k, r, n }], next: key, wrapped, end, round, nextRound }, date } }`：**存的是下一次的完整範圍（含隨機抽到的複習字）**，所以答案頁的「下次考」和下次打開一定相同。只有走到「考完了」（`finishQuiz`）才寫入；中途結束不寫。`end` 改了或 key 找不到 → 從同一個位置重算。
- 考試（`R`）：開始鍵先送音量 0 的 `' '` 喚醒語音、`wakeLock`；en：`readStep` 念 `QUIZ_REPEAT` 次（間隔 `QUIZ_GAP_SECONDS`，語速 `QUIZ_RATE`），再倒數 `QUIZ_ANSWER_SECONDS`（`tick` 每 100ms，`document.hidden` 或確認框開著時不動）後自動下一題。暫停保留倒數；再念一次＝念 1 次後重新倒數。`#run` 時 html、body 加 `in-quiz` 釘住（做法同對戰）。「結束」要按兩次。對答案用頁面內 `#qConfirm`。
- 圖示用 `icons.js`（新增 play、pause、eye、left、right、shuffle、pencil），不用表情符號；CSS 不用 flex gap（用 margin）、clamp() 前先寫固定值。
- `window.QuizHelper`（`_state`、`_R()`、`planFrom`、`rangeLabel`…）給測試用。測試：假試算表放真的七上、八上附錄 CSV，`config.js` 用 route 把秒數改短；測範圍文字、◀ ▶、next／fill／loop 在一課剩 1 個、剩 3 個時的範圍和再下一次、loop 的輪數和換課、隨機順序時答案順序＝念的順序（看中文也測）、上一題和再念一次念同一個字、念 3 次和念法、暫停、再念、自動換題、確認後才顯示答案、下次考＝重新打開的範圍、中途結束不推進、隨機複習、看中文、選班級、360×740／412×700／1920×1080。

## 會考單字本（`exam.html`、`exam.js`、`exam.css`、`exam-core.js`）

- 對象是普通班、低動機的學生：畫面簡單、一次一點點、回饋溫和（不用紅字、不責備）。入口：首頁 `#examLink`（延伸學習裡；九年級在自由練習下面；`app.js` 的 `updateBattleLink` 用 `link('exam.html' + sheet)`）、單字練習和單字對戰標題列的 `#examLink`。
- 資料：`CONFIG.EXAM_TAB`（「會考單字」）分頁，欄位同單字分頁再加 `例句`、`例句翻譯`、選用的 `不要當選項`（`parseWords` 回傳 `ex`、`exZh`、`noOpt`；只用在例句填空的干擾選項，看英文選中文、聽發音不受影響）；`課次` 欄放**主題**，照試算表出現順序（不自然排序）。`中文` 空白的字 `parseWords` 本來就不收。`必背` 打勾＝基本 1200，留白＝進階 800。
- 這個分頁也以「單字」結尾，所以單字練習、對戰把它當成冊別「會考」（`WordKit.EXAM_BOOK`），畫面名稱用 `WordKit.bookLabel` 改成「會考單字本」（`isExamBook` 時不自然排序課次）。三頁的 `tabNames` 都要加 `WordKit.EXAM_TAB`。
- 課本出現過的字：每次打開都把所有其他「…單字」分頁 `parseWords` 後交給 `ExamCore.textbookSet`，比對用 `normEn`（小寫、去括號內容、去 `…`、只留字母 `' -`）＋ `variants`（整個、用 `/ ， ; ；` 切開的每一段），所以老師新增課本單字會自動更新。
- `exam-core.js`（`ExamCore`，不碰畫面，Node 可 `require`）：日期 `ymd`／`addDays`／`diffDays`（字串 YYYY-MM-DD，用 UTC 算差）；單字 key `wordKey`＝`英文小寫|詞性小寫`（**不分冊別**）。
  - 盒子：`learn`（第一次出現：b1、明天複習）、`grade(ok)`：答對 b+1，間隔 `EXAM_INTERVALS[b-1]`，b≥4 → `st:'k'`（已學會），第 6 盒再答對 `m:1`（熟記）；答錯 b1、`st:'r'`（錯題本）、`x++`、`c=0`、明天。回傳 `{ rec, grad, mastered }`。錯題本的字答對 `c++`，`c ≥ EXAM_BOOK_PASS`（2）→ `st:''`、`grad: true`（畫面 `#gradToast`「畢業了！」）。`mark('known')` → b=max(b,3)、7 天後；`mark('review')` → b1、`st:'r'`、今天（自己加入錯題本，`x` 不加）；`mark('none')` → 清掉 st。`starsOf`：m→4，否則 `[0,0,1,2,3,3,4][b]`。
  - 今日任務 `makeDay`／`ensureDay`：`missed`＝距離上次打開隔了幾天；到期字 `dueList`（due 早的先、盒子小的先）超過 `EXAM_REVIEW_MAX` → `pause`（只複習前 30 個、沒有新字）；`missed ≥ 2` → `comeback`（只複習 `EXAM_COMEBACK_REVIEW` 個、沒有新字）；新字 `newCandidates`＝（先學的主題）→ 課本字 → 其他，只挑沒出現過（`stu.w` 沒有）且 `inScope`（必背或開了進階）的字。一天的計畫建好就固定（`refreshNew` 只在新字還沒開始學時重挑）。`checkDone` 回傳 true＝剛打卡。
  - 打卡：`days[日期].done`；`streak`（今天做完從今天算，否則從昨天算）、`longest`、`broken`（昨天沒打卡且有過紀錄）、`dayNumber`（今天以前有幾天的紀錄）。`progress`、`week`（未來 7 天，過期的算在今天）、`suggest`（會考倒數：`examYear(grade, today)`＝8 月起算新學年，九年級考學年結束那年、八年級 +1、七年級 +2；`examDate` 從 `CONFIG.EXAM_DATES` 找那一年，沒有就用 5 月 15 日；目標日 `target`＝會考前 `EXAM_FINISH_BEFORE_DAYS`（30）天；`phase`：learn（`perDay`＝ceil(範圍內有中文、還沒學過的字 / 離**目標日**的天數)）、final（目標日當天起，`perDay` 0，`review`＝需複習字數，首頁鼓勵清掉並有 `.go-review` 打開單字表的錯題本）、done（都學過）、over（會考當天起））。首頁 `#suggestLine` 和設定 `#sSuggest` 第一行 `.ex-count`「距離會考還有 N 天・建議 M 月 D 日 前背完」。對戰用 `todayKeys`、`reviewKeys`（＝`bookKeys`，st 'r'）。
  - 每天統計 `statDay(stu, 日期)`＝`stats[日期] = { n 新學, q 題數, c 答對, ck 打卡, m 熟記, sc 快速篩選通過, sq 快速篩選題數 }`：`learn` 第一次 n++、`grade` 熟記 m++、`tally`（`answered` 第一次作答，睡前閃卡不算）、`checkin`（打卡時）。
  - 例句填空：`clozeFind(w)` 依序找 原形（`baseOf`，含 sb/sth/…/~/_ 的不出、括號去掉、`/` 每段）→ 規則變化（`looseForms`）→ 括號裡的寫法（`parenForms`；名詞用 `pluralLike` 判斷是不是不規則複數（children、men、wolves、teeth），不是就當同義字 cat ''（refrigerator (fridge)）；其他 irr）→ 備註不規則形（`noteForms`，關鍵字 `NOTE_CAT`：過去式／過去分詞→ed、複數／第三人稱→s、比較級 er、最高級 est、現在分詞／動名詞 ing；**只讀關鍵字後面緊接的英文**，「did（過去式）」「過去式；Would…」不算），回傳 `{ index, text, cat, base }` 或 null（**找不到不硬出**）。`inflectWord(字, cat)`：s/x/z/ch/sh+es、子音+y→ies/ied、ie→ying、去 e+ing、CVC 重複字尾；不規則（`IRREG_ED`、`IRREG_S`、`NO_CHANGE_SET`）、o／f 結尾的複數、多音節拿不準要不要重複字尾（`unsureDouble`）、er/est 一律回 null；`STRESS_END`（prefer、control、regret、omit…重音在最後）確定重複字尾；quiz 的 qu 不算母音（quizzes）。`inflectPhrase` 動詞片語改第一個字、其他改最後一個字。`formFor(x, cat)` 先用備註同類的寫法。`clozeQuestion(w, found, pool, isLearned, rank)`：同詞性、不同原形，**不同主題（`lesson`）的先**、同一層裡學過的先（2026-12-26：同主題的字最容易放進句子也說得通，老師遇過 girl 題出現 woman）；不同主題湊不到 3 個（先試同變化、再試原形）才把同主題的字排在後面補；`不要當選項` 欄（`w.noOpt`，`noOptList` 用 、，,；;／/ 換行分開、括號裡的逗號不算、`normEn` 比對；`noOptBlocks` 兩個方向都擋，對得上單字欄每種寫法、括號變化形、備註不規則形）列的字一律不挑；`rank`＝畫面的 `WordKit.distractors`（`rank.close`＝closeness，兩兩 ≥2 不同時出現）；先套同樣的變化，不夠 3 個（或答案是 irr）改用原形，再不夠回 null；句首大寫時選項也大寫。答案是 -ed／-ing 只挑動詞；答案是 -s 時名詞挑名詞（只挑 `countable`：不是 `UNCOUNT` 不可數、不是大寫字、不是數字／顏色／國家等主題、不是本來就是複數的字（-s 結尾、-ies、jeans））、動詞挑動詞、n./v. 兩種都是就挑兩種都是的字（多字的 n./v. 不挑）。
  - 測試：`tests/suites/exam-cloze-topic.js`（Node：不同主題優先、同主題補位、`不要當選項` 的分隔和雙向；Playwright：沒有這一欄、這一欄放最後或中間都讀得到）。
  - 試算表「會考單字」的 `備註` 已補上所有不規則動詞（`過去式 X，過去分詞 Y`）、不規則複數（`複數 X`）、不規則比較級（`比較級 X，最高級 Y`）。改出題規則後，用真的會考單字跑一次 clozeFind＋clozeQuestion（全部 2005 字），抽看干擾選項。
  - 每週挑戰：`isWeekend`、`weekStart`（週一）、`weeklyPick(stu, words, today, n)`＝錯題本＋本週 `seen` 的字，不夠用以前學的字（`t || seen` 最舊的先）補，回傳 `{ keys, main, fill, week, book }`；`weekRecord`＝`weeks[週一] = { best, plays, date（第一次完成）, last }`，回傳 `{ rec, isBest }`。
  - 快速篩選（`EXAM_SCREEN_COUNT` 10、`EXAM_SCREEN_PASS` 9）：`topicLeft(stu, words, 主題, tb)`＝範圍內（`inScope`）、`stu.w` 沒有的字，分成課本字 `tb`／其他 `rest`；`screenPick` 兩組各自隨機、課本字在前，回傳 `{ keys（前 N 個）, rest（同主題沒抽到的）}`；`screenPass`＝`{ b:3, st:'', due:+7 天, sc:1 }`、`stats.sc++`（如果是今天剛 `learn`、還沒作答過的字，`stats.n--`，所以「這個我會」不算新學字數）；`screenMiss`＝`{ b:1, st:'r', x:1, c:0, due:明天, sx:1 }`；`screenPassed(對, 題數)`＝滿 N 題對 ≥ PASS，不足 N 題要全對；`screenFinish(stu, {key:對錯}, rest, today)` 過關就把 rest 都 `screenPass`，回傳 `{ right, total, pass, added }`；`screenCleanDay` 把今天 `new` 裡還沒學、已經篩過（sc／sx）的字拿掉並用 `moreNew` 補（exam.js 的 `ensureDay` 每次都呼叫，中途離開也沒問題）；`swapNew(stu, words, today, tb, key)` 把 key 換成下一個候選字（沒有就刪掉），回傳新 key 或 null（沒得換時設 `d.sc`）。`screenCleanDay` 拿掉字時也設 `d.sc = 1`；`checkDone` 在 `d.sc` 而且 `rd`、`nd` 都是空的時回 false——**只做快速篩選不算打卡**。畫面的 `screenEnd`、`knowCheck` 不呼叫 `finishCheck`。題數：快速篩選和「這個我會」呼叫 `screenTally`（`stats.sq++`），**不呼叫 `tally`**，所以練習題數、答對率只算平常的學習、複習、每週挑戰。`suggest` 本來就只算 `stu.w` 沒有的字，篩選過的自動扣掉。
  - 月成績單：`monthStats(stu, 'YYYY-MM')`＝`{ ck, n, m, q, c, sc, sq, acc, wk, wkBest, longest, has, days }`（打卡看 `stats.ck` 或 `days.done`，每週挑戰依第一次完成的日期算月份）、`prevMonth`。
- 紀錄 `enReadingPractice.exam.v1`＝`{ v:1, cur, students: { id: { name, created, last, set:{daily,adv,spell,grade,focus,method}, screenAsked, w:{key:{b,st,due,seen,m,md,t,x,c,sc,sx}}, days:{日期:{rev,new,rd,nd,night,done,missed,pause,comeback,due}}, stats:{日期:{n,q,c,ck,m}}, weeks:{週一:{best,plays,date,last}} } } }`（`t` 上次作答日、`x` 錯幾次、`c` 錯題本連續答對、`md` 熟記日、`sc` 快速篩選通過、`sx` 快速篩選答錯；`screenAsked` 第一次提示問過了；舊資料沒有 stats／weeks 也能讀），和 `wordStars` 分開。之後要做「備份碼」就把一個學生物件序列化。`enReadingPractice.exam.device.v1`＝`{ a2hs: 1 }`（看過加入主畫面教學）。
- `exam.js` 畫面：`#who`（沒有 `Learner` 時：問名字、換人、刪除用 `WordKit.confirmBox`；有 `Learner` 時是選「哪一份會考紀錄是你的」，見「全站學習者」）→ `#home`（今天、打卡月曆、統計、倒數建議）／`#progress`／`#list`（每頁 100 個，`[data-mark]` 互斥按鈕）／`#settings`，上方 `#examNav` 分頁、`#whoBtn` 目前學生。練習 `#practice` 版面和釘住做法同 vocab（`in-practice`）。`run.kind`：`review`（第一次作答 `grade`、`addDone(rd)`）、`new`（5 個一組：`intro` 念兩次＋例句、呼叫 `learn` → 選的方式練到全對 → 拼字挑戰（`set.spell`）；答對 `addDone(nd)`）、`night`（同一批新字用閃卡，`day.night`，不改盒子）、`free`（單字表的小測驗，`grade`）。方式 `cards`／`self`／`quiz`：第一次的結果算數，不熟的字插回去（閃卡插第 3 張後，其他放最後），全部答對才結束。小測驗題型 `assignTypes`：能出填空的字（`clozeOk`：不是 new／night、學過、`clozeFor` 有結果）一半出 `cloze`，其他 en2zh／listen 輪流；選項 `WordKit.distractors(w,'zh',3,全部會考單字)`（同主題優先）。填空題 `#czSent`／`#czBlank`、翻譯 `#czZh` **作答前就顯示**（2026-12-26：例句太短時只看英文會有好幾個答案；`clozeFor` 在 `exZh` 空白時回 false，不出填空），作答後填入答案並念整句。`clozeQuestion` 的 `pick` 先拿掉套不了變化的字，每群只排前 `RANK_N`（12）個（整群上千字一起排在手機上要好幾秒）。答錯一律 `explainHtml` 顯示備註、例句、翻譯（`.gentle`，不用紅字）。`run.kind` 另有 `weekly`（`startWeekly`：`weeklyPick` 20 題、第一次作答 `grade`、答錯放 `run.retry` 最後再考一次 `retryPhase`、`weeklyEnd` 分數＝第一次答對 ×100／題數、`.wk-badge`）和 `free` 的「練錯題」（`startBook`，最多 20 個）。首頁 `#weeklyCard`（平日預告、週末 `#weeklyBtn`）、`#bookBox`（錯題本字數、`.go-book`、`.go-review`）；單字表錯題本的列顯示 `.w-miss`「錯 N 次／自己加入」，`#lPractice` 變「練錯題（N 個）」。快速篩選：`run.kind` `screen`（`startScreen(主題, seq)`：`screenPick`、題型全部 en2zh、每個字只考一次（`answered` 不放回）、不計時，`onFirst` → `screenPass`／`screenMiss`；`screenEnd` 呼叫 `screenFinish`＋`screenCleanDay`，過關顯示 `.screen-pass`「這個主題你大概都會了！之後複習時再確認」，`seq`（從第一次提示進來）有 `#scNext` 測下一個還有沒學字的主題，從進度頁進來有 `#scAgain` 再測剩下的）；進度頁 `#topicBars` 每個主題 `.tp-screen[data-t=主題索引]`（還有沒學的字才顯示）；首頁 `#screenAsk`（非課堂模式、沒問過、`stu.w` 是空的才顯示，`#screenYes`／`#screenNo` 都設 `screenAsked`）；學新字 `showIntro` 的 `#knowBtn`「這個我會」→ `knowCheck`：一題看英文選中文，答對 `screenPass`＋`swapNew` 換掉 `run.group[ii]`（沒得換就刪掉，組空了換下一組），答錯顯示答案和 `#knowBack`「繼續學這個字」，`run.triedKnow` 記住不再顯示按鈕。月成績單有篩選過（sc 或 sq）才多一列「快速篩選」（`tr.rp-sc`，格子「測了 N 題／通過 M 個字」，`cell` 收到月統計物件時這樣顯示，不比進步）。月成績單 `#report`（`go('report')`，`#reportBtn` 首頁、`#reportBtn2` 進度頁，`#rpBack` 回到原本畫面；課堂模式隱藏），360×640 一個畫面放得下。發音固定美式：`pickVoice` 只從 `EnVoices.list()` 的 en-US 裡挑（沒有就 null，讓瀏覽器決定），不看朗讀頁的聲音設定。
- 換日用 `today()`＝`window.__EXAM_TODAY || ExamCore.ymd(new Date())`（測試用 addInitScript 設定）。
- 紀錄不要不見：`INAPP` 正規式（LINE、FBAN/FBAV、Instagram、微信、KakaoTalk、Threads、TikTok）→ `#inappBar` 每次打開都顯示、可關；第一次（沒有 `device.v1.a2hs`、不是 standalone）顯示 `#a2hs` 教學，設定裡 `#a2hsBtn` 可再開；第一次 `save()` 時呼叫 `navigator.storage.persist()`。
- 課堂模式：store 只放在記憶體（臨時學生「課堂模式」），不問名字、不跳教學、不寫 localStorage、不呼叫 persist。
- 存檔失敗（`ExamCore.save` 回 false：手機空間不夠、私密瀏覽）：`save()` 呼叫 `saveWarn(true)`，畫面下方固定 `#saveWarn.save-warn`（role=alert）「這次沒辦法儲存紀錄…」；下次存成功就藏起來。每答一題都會存，所以有 `#saveWarnOk`「知道了」：按了之後這次打開網頁就不再顯示（`saveWarnClosed`），避免一直擋住按鈕。
- 單字對戰：`battle.js` 的 `SPECIAL`（`__today__` 今天學的字、`__review__` 錯題本）只在會考單字本＋非課堂模式＋有目前學生時出現（`.chip-special`，和主題互斥），用 `ExamCore.todayKeys`／`reviewKeys` 篩字；`battle.html` 載入 `exam-core.js`。
- `window.ExamApp`（`_store()`、`_run()`、`_day()`、`_data`、`today`、`INAPP`、`clozeQ`、`pickVoice`）給測試用。測試：假試算表「七上單字」（含 `Apple`、`child (children)`）＋「會考單字」4 主題 80 字（60 必背、有例句、一個沒中文）；Node 測盒子間隔、課本比對、12 天新字不重複、積壓 40 個、打卡和中斷；Playwright 測問名字、加入主畫面、課本字優先、打卡、睡前、第 2 天複習（自測）、中斷和回來訊息、單字表標記、進度、設定、多位學生和刪除、積壓暫停、FB／IG 提醒、standalone、課堂模式不寫入、對戰和單字練習的冊別名稱與特別範圍、360×640／1920×1080。第二份測試（假資料：動詞含備註 `過去式 stole`、`be (am, is, are)`、`child (children)`、`ice cream`、`a lot`）：Node 測 clozeFind 各種找法和找不到、inflectWord 拼字表、干擾選項字尾一致與退回原形、錯題本加入／畢業、weeklyPick 補題、weekRecord 最高分、monthStats 跨月；Playwright 用 `__fakeToday` 測填空題（只出學過的字、念整句）、答錯說明、錯題本列表和畢業提示、週五預告／週六開放／重玩保留最高分、月成績單數字和箭頭／「—」／跨年／兩位學生分開／360×640 放得下、每天統計、課堂模式不顯示、美式聲音（`getVoices` 假清單時要連 `SpeechSynthesisUtterance` 一起換掉，否則設定 voice 會丟錯）。第三份測試（快速篩選，假資料：食物 12 基本＋2 進階、課本有 3 個；動物 6；學校 12）：Node 測抽題範圍（基本／進階）、課本字優先、隨機、9 題門檻、不足 10 題全對、剩下的字一併放入／沒過不放、答錯進錯題本、重測只抽沒學的、「這個我會」扣回新字數和換字、`screenCleanDay`、只做篩選不打卡（篩光、這個我會拿光、學完其他字才打卡）、sq 不算進 q／acc、monthStats 的 sc、suggest 剩餘字數；Playwright 測第一次提示（好／先跳過）、依序測下一個主題、進度頁按鈕、再測、這個我會答對／答錯／沒得換、月成績單（只篩選時練習題數 0、答對率 —、打卡 0 天；本月上月並排、沒有箭頭）和 360×640、課堂模式不寫入。

## 文法練習（`grammar.html`、`grammar.js`、`grammar-core.js`、`grammar.css`）

- 對象是普通班、低動機的學生。流程：選文法點 → 看重點（`mode: 'card'`）→ 一局 8 題（`mode: 'quiz'`）→ 結果（`mode: 'end'`）。一次一題、溫和回饋（不用紅字）、不用表情符號，答完一定有說明並念整句。
- 資料在主試算表的「文法題庫」（gid 900910）、「文法教學」（gid 900911）分頁，格式說明在 README「十四」。名稱在 `config.js`：`GRAMMAR_TAB`、`GRAMMAR_CARD_TAB`；一局的組成 `GRAMMAR_ROUND`。`G.parse` 在前 5 列找標題列；寫錯的題目跳過並 `console.warn`。
- **首頁入口 `#grammarLink` 預設 `hidden`**，`app.js` 的 `start` 看到試算表有「文法題庫」分頁才顯示（別的老師的試算表沒有就不出現）。網址由 `updateBattleLink` 帶 `sheet`、`tab`、`lesson`、`from=home`、`class=1`。
- 規則全部在 `grammar-core.js`（Node 可 `require`）：`toQuestion`、`parseBlocks`（顏色→角色、`//` 換行、【】底線）、`pick`（同題型內挑題：上次答錯 → 沒做過 → 最久沒做；挑好之後同題型內的出題順序打亂，題型照 `TYPE_ORDER` 由簡單到難）、`placer`（選項位置，見下）、`checkOrder`（**比對文字，不比對索引**：句子裡有兩個 I 時對調也算對）、`speech`（不念中文提示和 A:、B:）、`progress`（八成算學會）。
- 選項位置（2026-12-29）：`placer()`（`grammar-core.js` 和 `words.js` 各一份，內容相同，改一份要一起改）每次打亂，一輪裡正確答案平均分到每個位置（用得比最少的位置多 2 次以上才避開，所以不是固定輪流、猜不到），同一題再出現（答錯再練）時答案換位置；對錯一律比文字。單字練習、會考單字本、單字對戰（單人）的選擇題也用 `WordKit.placer`。局末重練答錯的題目時順序也打亂；會考單字本的複習、閃卡、自測順序每次打亂。
- 重組錯了：對的留下、錯的退回，第 3 次直接公布；抓兇手錯 2 次公布。只有**第一次作答就對**才記 1；局末重練答錯的，不改這次的紀錄。
- 紀錄 `enReadingPractice.grammar.v1`（經 `Learner.key`，在 `learner.js` 的 `PERSONAL`）＝`{ v: 1, sheets: { 試算表ID: { '冊別|課次|文法點': { q: { 題號: [1|0, 時間] }, n: 局數, d: 最後日期 } } } }`。每次存檔先重新讀再寫。課堂模式不讀不寫。上次的冊別用 `Learner.setPref('grammarBook', 試算表ID, …)`；音效 `enReadingPractice.grammar.settings.v1`（共用、不分人）。
- 改文法點名稱、課次、題號＝換了紀錄的 key，學生的進度會重新算。
- `window.GrammarPractice`（`_run()`、`_state`、`_store()`）給測試用。

## 不規則動詞過去式（`verbs.html`、`verbs.js`、`verbs-core.js`、`verbs.css`，2026-12-29）

- 資料寫死在 `verbs-core.js`（`VERBS` 72 個：八上後附錄 3 的 be 動詞、助動詞、66 個一般動詞；`at`＝冊次課次，101＝七上 L1、305＝八上 L5、0＝國小），**不讀試算表**。只用附錄裡的字和字義。例句 `s`／`sz` 是自己寫的（不是課本原文）。`sp`／`sb` 是念的字（read 的過去式念 red、lead 念 leed）；`d` 是選擇題的錯誤選項（沒寫就 `distractors` 自動產生：規則加 ed、ought／aught 對調、原形、長得一樣的組用 +s）；`alt` 也算對（learnt）。
- 分組 `GROUPS`（13 組，照變化規律，不照字母），每組一句 `tip`。改分組或加字後跑 `tests/suites/verbs-core.js`（每組 4～7 個字、錯誤選項不是答案、補字母的位置）。
- 六關 `LEVELS`：1 翻卡（`renderIntro` 先看規律，`renderCard` 翻面念原形和過去式）→ 2 選對的（`K.placer` 排位置）→ 3 補字母（`blanks` 挖「變了的地方」`changed` 的 1～2 個字母，`bank` 加同類干擾字母）→ 4 整個拼 → 5 聽寫（只給中文，念 `sayPast`，有「慢一點」）→ 6 句子（`sentence`，答完念整句）。答錯：放到最後再考（`run.list.push`），第一次作答才 `mark`。要先過前一關（`unlocked`），課堂模式全部開。
- 錯題優先：`order` 把 `w[字].w` 的字排前面；`wrongWords` → 選組畫面 `#reviewBtn`「練錯過的字」（最多 10 個，每個字用那一組還沒過的關，2～5）。範圍 `#rangeSel`（`ranges()`，存在紀錄的 `range`）。
- 紀錄 `enReadingPractice.verbs.v1`（經 `Learner.key`，在 `learner.js` 的 `PERSONAL`）＝`{ v:1, range, g:{ 組別:{ lv 過了第幾關, d } }, w:{ 字 key:{ w 最近錯過 0/1, m 錯過幾次, t } } }`；字 key＝原形小寫去空白（`am/is`）。課堂模式只放在記憶體。音效 `enReadingPractice.verbs.settings.v1`（共用）。
- 首頁入口 `#verbLink`（`free-grid`，一直顯示；`updateBattleLink` 帶 `fq`，返回同文法練習）。CSS：`.verb-entry` 沒有文法練習時一整排，有時兩個並排。樣式借用 `battle.css`、`vocab.css`、`grammar.css`（g-tip、g-result、g-miss）。
- `window.VerbsPractice`（`_run()`、`_store()`）給測試用；`window.__VERBS_TODAY` 改日期。測試：`tests/suites/verbs-core.js`（Node）、`tests/suites/verbs.js`（Playwright：入口、範圍、一組六關、答錯再考、錯題練習、read 念 red、鍵盤、學習者分開、課堂模式、320～1920 每一關）。

## AI 幫忙聽（`ai-asr.js`、`functions/api/asr.js`）

- 2026-12-27 老師用 Android 試過：內建辨識和 AI 差不多，所以**沒有另外的按鈕**。朗讀模式的「我來念」（`startSpeak`）平常照舊用內建 `SR`；只有 `useAi()`＝`AI.ready && (!SR || AI.prefer)` 時改走 `startAi(card)`（同一顆 `.btn-speak`）。
- `aiSetup()`：只在 `!SR` 時於 `init` 用 `AiAsr.probe(CONFIG.AI_ASR_URL)` GET 一次（不花額度），回 `{ ok, service: 'en-asr', ai: true }` 才 `AI.ready`，並拿掉 `#notice-sr`、重畫今日練習的「我已經念過了」（`canSpeak()`）。內建辨識正常的手機完全不呼叫 `/api/asr`。內建辨識失敗（`new SR` 丟錯、`start` 丟錯、`SR_BROKEN`：service-not-allowed、language-not-supported、network）→ `aiFallback`：網站有 AI 就 `AI.prefer = true`，顯示 `MSG.aiSwitch`「已經換成 AI，請再按一次」（要學生再按，iPhone 的 AudioContext 才能開），沒有就顯示原本的訊息。`AI_ASR_URL` 是測試站的完整網址 `https://english-hub-preview.pages.dev/api/asr`，正式網站（GitHub Pages）跨網域呼叫（`ALLOW` 有 github.io，`onRequestOptions` 處理預檢）；找不到或 AI 沒開就和原本一樣。**`preview` 分支一定要有 `functions/`**，否則正式網站的 AI 備用會不見（會退回顯示不支援，不會壞）。分段跟讀（`modes.js`）沒有改，只用內建辨識。
- `startAi(card)`：`AiAsr.record`（getUserMedia＋ScriptProcessor 收 PCM，背景聲音＝最安靜那一格 ×3，念完停 1.6 秒自動結束，剪掉前後空白、降成 16 kHz、太小聲放大，編成 WAV）→ 沒聲音不送 → `AiAsr.send`（POST audio/wav）→ `evaluate(card, [[text]], 'ai')`（和內建辨識同一套 `Matcher` 計分、紀錄、今日練習完成判定，`heard` 開頭 ☁️）。錄音中再按＝念完了；按別的按鈕或切到背景 `stopAll` 會取消錄音或中斷送出。**`record` 一定要在 click 裡同步呼叫**（iPhone 的 AudioContext）。
- 這台裝置的次數 `enReadingPractice.aiAsr.v1`＝`{ d: 日期, n: 次數, q: 額度用完到什麼時候（ms） }`，不分學習者、不是個人紀錄。額度用完（429 quota）記到下一個 UTC 0 點，不再送。
- `functions/api/asr.js` 是 Cloudflare **Pages Function**（只有 Cloudflare Pages 會執行；GitHub Pages 當成一般檔案，不會執行）。用 Pages 專案的 Workers AI 綁定 `env.AI`（老師在後台加，見 README「十五」），沒有 API 權杖。模型 `@cf/openai/whisper-large-v3-turbo`（audio 傳 base64）。只收 16 位元單聲道 WAV、最長 15 秒、同網域或 `ALLOW` 名單的 Origin、同一個 IP 每分鐘 40 次（只在記憶體）。不存任何東西。錯誤碼：`off`（沒綁定）、`quota`（4006）、`busy`、`too-long`、`bad-audio`、`forbidden`、`ai-failed`。
- 2026-12-28 老師同意上線（她不想再測），用上面的完整網址讓正式網站也有 AI 備用。
- 測試：`tests/suites/ai-asr.js`（Node 測轉接程式；Playwright 用 `--use-file-for-fake-audio-capture` 假麥克風、`page.route` 假 `/api/asr`，`sr`：none／ok／broken 模擬沒有、正常、壞掉的內建辨識）。沒有 Playwright 內建 Chromium 時用環境變數 `CHROME_PATH`。真正的麥克風、Whisper 的準確度、iPhone 只能實機驗。

## 課堂模式

- `WordKit.CLASS_MODE` 在載入時決定：網址 `class=1` → 開（`CLASS_FROM_URL`，不改裝置設定）；`class=0` → 關，並刪掉 `enReadingPractice.classMode.v1`；沒帶 → 看 `enReadingPractice.classMode.v1` 是不是 `'1'`（這台裝置記住的）。
- 開關：`WordKit.mountClassToggle(host)` 放一個 `#classToggle`（朗讀頁頁尾 `#classToggleHost`、對戰和單字練習選課畫面最下面）。開啟時 `confirmBox`（頁面內的 `#cmDialog`，**不用 alert／confirm**，Esc、點背景可關）顯示「這台裝置要切換成課堂模式嗎？課堂模式適合教室大螢幕：不記錄個人熟練度，紀錄是本班共用的。」確定後寫入 `classMode.v1='1'`，拿掉網址的 `class` 參數再重新載入。關閉：右下角 `#classBadge`（現在是按鈕）或開著的 `#classToggle` → 確認框「關閉課堂模式」→ 刪掉設定、拿掉網址 `class` 再重新載入。對戰／練習中（`in-battle`、`in-practice`）標籤 `pointer-events: none`。切換**只動 `classMode.v1`**，個人紀錄和 `class.v1` 都不能清。
- 答單字打怪（2026-12-31 起）在課堂模式不讀不寫個人的星星和職業，開始畫面顯示 `#classNote`；沒有自己的開關，回首頁的連結用 `WordKit.link`。
- 三個頁面都會 `WordKit.showClassBadge()`（右下角 `.class-badge`，對戰／練習中移到上方中間；樣式在 `style.css`）。
- 不累積熟練度：`Stars.add` 在課堂模式直接不寫入。單字練習的選課畫面不顯示星星和今日複習，改顯示 `#classNote`。
- 朗讀頁（朗讀、分段跟讀、句子重組）在課堂模式**不讀也不寫**個人紀錄：`app.js` 的 `CLASS_MODE`（＝`WordKit.CLASS_MODE`）時 `loadStore()` 回空的、`loadStars` 回 `{}`，`saveRecord` 不寫 `enReadingPractice.v2`、`stars.v1`；分數和星星只留在這次的畫面。設定（`settings.v1`）照常存。
- 紀錄另外存在 `enReadingPractice.class.v1`＝`{ battle: { best: {...} }, match: { best: {...} }, hidden: {...} }`，key 格式和個人紀錄相同，畫面顯示「本班紀錄」。隱藏魔王的解鎖、徽章、新角色存在 `hidden`（格式同 `enReadingPractice.battle.hidden.v1`），和個人的分開。寫入前先 `WordKit.classStore()` 重新讀，避免蓋掉另一頁寫的。
- 網址 `class=1` 開的課堂模式，連結要帶著 `class=1`（用開關開的不用帶，`link` 只在 `CLASS_FROM_URL` 時加）：一律用 `WordKit.link(url)` 包起來（朗讀頁的 `#battleLink`、`#vocabLink`，對戰頁的返回和 `#vocabLink`，單字練習的返回、`#battleLink`、「去打魔王！」）。朗讀頁 `setUrl` 只改 tab／lesson，所以 class 會保留。

## 首頁（`index.html` 的 `#hub`，階段 2a 改版）

- 由上到下：`#books`（冊別，在 `#hub` 外面）→ `#hub`：`#lessonRow`／`#lessonSel`（課次選單，`renderLessonSel`）→ `#dailyCard`（今日英語練習，`renderDailyCard`）→ 自由練習 `.free-grid` 2×2（`#vocabLink` 單字學習、`#readLink` 課文朗讀＝錨點 `#readStart`、`#reviewLink` 課本複習＝`vocab.html?…&review=1`、`#gameBtn` 遊戲挑戰 → 展開 `#gamePanel` 裡的 `#battleLink`、`#monsterLink`）→ `#examSpot`（九年級時 `placeExam` 把 `#examLink` 搬到這裡）→ `<details id="moreBox">` 延伸學習（`#examLink`、`#classroomLink`）。頁尾 `#teacherLink` → `teacher-zone.html`（非預設試算表帶 `sheet`）。原本的 `#quizLink` 搬到教師專區。
- `updateBattleLink` 每個入口各自檢查存不存在（`if (a)`），少了任何一個非必要入口都不會壞。`#monsterLink` 帶 `sheet`、`tab`、`lesson`，和其他入口一樣用 `WordKit.link`（課堂模式會帶 `class=1`）；教材還沒讀完時，`init` 先用網址的範圍設好一次。
- 先抓好下一頁：首頁閒下來時 `prefetch` 單字練習、對戰的程式，打開「遊戲挑戰」才抓 `monster/`（檔案大）；`navigator.connection.saveData` 或 2g 時不抓。新增或改名單字練習、對戰的檔案時，記得改 `app.js` 最下面的清單。
- 首頁圖示用 `<i data-ic>`（`init` 呼叫 `Icons.fill()`）；新寫的首頁元素不用表情符號（朗讀卡片裡原本的不在此限）。舊瀏覽器：新 CSS 不用 flex gap（用 margin），grid 有 `grid-gap`。
- 版面要求：360×640 第一個畫面看得到冊別、課次、今日卡片和它的主按鈕（`tests/suites/daily.js` 檢查）。

## 今日英語練習（階段 2a，`daily-core.js`）

- 定位：以聽說朗讀為核心、單字為基礎。每天依課文順序排句子（預設 3 句，`DailyCore.DEF`：`sentences` 3、`words` 5、`extra` 2（單字不夠時最多補幾個本課必背字）、`longWords` 40（今天句子的總字數上限，至少 1 句））。昨天沒念完的句子先排回來；一課排完 `plan.lessonDone`（**不自動換課**），首頁「從頭再練一輪」＝`DailyCore.restart`（`round`+1）。**句子不產生、不改寫**。
- 單字＝今天句子裡出現的本課單字（`findSpan`：大小寫、標點、字的邊界、規則變化、`IRR` 不規則表、備註的變化形（過去式／複數…）、be 動詞＋縮寫、sb/sth 可以是 1～3 個字、one's 換成所有格代名詞、`/` 的替代寫法；**不會把 day 配到 Thursday、tour 配到 tourist**）。排序：必背先 → 最近沒在每日練習練過的先 → 星星少的先 → 出現順序；不夠時補本課必背字（`s: ''`，畫面標「本課其他重要單字」），不硬湊。星星只影響排序。
- 一天的計畫建好就固定（`ensure` 同一天沿用；教材刪了句子就拿掉，全部不見才重排；上次最後一句被刪掉時從第一個沒念過的句子接著排）。
- 紀錄 `enReadingPractice.daily.v1`＝`{ v:1, lessons: { "試算表ID|冊別|課次": { cur, last, round, wseen:{單字key:日期}, sdone:{句子key:日期}, plan:{ date, round, sents:[L6_1…], words:[{k, s}], wd:{k:1}, sd:{句子key:'sr'|'self'}, lessonDone? } } } }`。單字 key＝`WordKit` 同樣的 `英文小寫|中文`、句子 key＝`課次_編號`。日期用裝置的本地日期（`DailyCore.ymd`；測試用 `window.__DAILY_TODAY`）。`load` 壞掉當成空的、`save` 失敗回 false（畫面顯示「沒辦法儲存」提醒，照常練）。**不改任何既有紀錄的格式**。
- 首頁 `renderDailyCard`：只看不寫（`dailyPeek` 在複本上 `ensure`），按「開始今日練習」「先念句子」才 `dailyCommit` 存檔。狀態：沒開始／繼續練習（還剩 N 個單字、M 個句子）／句子念完但單字沒練（標題「今天的句子念完了」，正向回饋＋「還有 N 個單字沒練，想練再練」，主按鈕「練剩下的單字」，不算今天練完）／今天練完了／這一課練過一輪了。念句子頁最下面 `paintDailyEnd` 用同樣的文字。主按鈕：還有單字就去 `vocab.html?…&daily=1`，否則念句子。**沒有連續天數、點數、解鎖**。課堂模式：卡片變成「全班一起練習」，不讀不寫 daily 紀錄；範例句子（讀不到試算表）不顯示卡片。
- 念句子（`enterDailyRead`，網址 `&daily=1&step=read`）：`body.daily-read`，收起 `#hub` 和 `.sticky`，顯示 `#dailyBar`（回首頁、進度）；`lessonRows()` 只回傳計畫的句子；`decorateDaily` 在每張卡片最上面加 `.daily-line`（完成狀況、`.daily-self`「我已經念過了」）、最下面 `#dailyEnd`。完成＝**真的開口念**：朗讀的 `evaluate` 有結果（分數高低都算）、分段跟讀念**整句**（`modes.js` 的 `A.onAttempt(card, whole)`）→ `'sr'`；聽示範、句子重組、分段念一段不算。沒有語音辨識，或出現錯誤／沒聽到（`showMsg`、`A.onTrouble`）時才顯示「我已經念過了」→ `'self'`（`'sr'` 不會被蓋掉）。
- 單字練習 `vocab.html?tab=&lesson=&daily=1`（`startDaily`，課堂模式、範例單字、找不到這一課時照一般流程）：先顯示開始畫面（列出今天的字；學生按按鈕後語音才念得出來），`startLearn(剩下的字, false, true)`：`run.daily` 時拼字只做第 1 步、不用拼字的字選擇題答對就 `dailyDone`、必背字拼字第 1 步拼對才算；結果頁主按鈕「下一步：開口念句子」（不出現打魔王）；**句子已經先念完**（`dailySentsDone()`）時：開始畫面多一行「今天的句子已經念完了」、單字練完的結果頁和開始畫面都顯示「今天練完了」＋回首頁，上方 `#dailySkip`「先念句子」也藏起來（`dailySkipShow`）；離開回首頁的今日練習。`?review=1`：選課畫面提示並標出「今日複習」（不自動開始，因為手機語音要使用者按過按鈕）。
- 單字的完成判定和續練（2026-12-18 老師確認維持）：一組字一起走各步驟，非必背字選擇題答對、必背字拼字第 1 步拼對才寫入 `wd`；中途離開時已存的字不再排，沒做到最後一步的字再進來從「認識」重來。**不要為了續練降低必背字的完成標準或拿掉拼字**；步驟級續練（記住階段和題目位置，進度和完成判定分開存）是 2b 候選 7。
- 用語：已練習、今天練完了、繼續練習。**已練習不等於已學會**，畫面不寫「學會」「精熟」。
- 測試：`tests/suites/daily-core.js`（Node，真實七上、八上所有課：句子順序、配對、必背先、星星、補字、長句、換日、教材改變、紀錄壞掉、存不進去）、`tests/suites/daily.js`（Playwright：首頁、完整流程、先念句子再練單字的完成提示、中途離開、同一天再打開、隔幾天沒念完的句子排回來、課堂模式、範例、存檔失敗、一課練完、舊作業連結、自己的試算表、九年級、各種螢幕、教師專區、不影響會考單字本／小考／對戰／本班紀錄、課堂模式不動學生的每日紀錄）。改配對規則後用真實資料列出每個字配到的寫法檢查。

## 每日學習紀錄（階段 2a+，`record.html`、`record.js`、`record.css`）

- 自動打卡：**沒有打卡按鈕**。今日練習完成一個單字（`vocab.js` 的 `dailyDone` → `DC.markWordLog`）或句子（`app.js` 的 `dailyMark` → `DC.markSentLog`）時，同時寫進每日紀錄。完成標準完全沿用 2a，不另外判定。只開網站、遊戲、805、自由練習、作業連結、會考單字本都不記。
- 資料：在 `enReadingPractice.daily.v1` **新增** `since`（第一次記錄的日期）和 `days`＝`{ "YYYY-MM-DD": { "試算表|冊別|課次": { w:[單字key], s:[句子key], wt, st, full } } }`。`lessons` 的格式**不變**，版本號不變；2a 和正式版都會留著這兩個欄位（2a 的 `load` 整份讀、整份存）。日期＝**實際完成**的日期。`w`／`s` 同一天不重複；`wt`／`st`／`full` 只在 `plan.date`＝那一天時寫（`syncPlan`），所以昨天的計畫過了午夜才做完：完成的項目算今天有練習、不算今天完整完成、也不補算昨天。
- 讀：`dayView(store, sheetId, date, today)` 只看這份試算表的課；**今天**另外併入 `plan.date === today` 的計畫已完成的項目（2a 升級上來當天練的、另一個分頁剛練的都看得到；過去的日子不推算）。`dayStatus`：`full`（至少一課 full）／`part`（有任何 w 或 s）／`none`。`dayCounts`：單字 key 跨課去重、句子以「課＋句子 key」計。`monthStats(store, sheetId, 'YYYY-MM', today)`＝`{ learn, full, w, s, days }`（未來日期不算）。
- 存檔：`DC.commit(ls, store, scope)` 先重新讀一次再合併（其他課用最新讀到的；這一課計畫日期新的優先、同一天同一輪同樣的句子取聯集、`sr` 不會被 `self` 蓋掉；days 取聯集；不認識的欄位保留），回傳 `{ ok, store }`，呼叫的地方要改用合併後的 `store`／`rec`／`plan`（`app.js` 的 `dailySave`、`vocab.js` 的 `dailyCommitSave`）。第一次存成功時呼叫 `navigator.storage.persist()`（不保證）。限制：兩個分頁在**同一毫秒**存檔仍可能蓋掉；同一天「從頭再練一輪」時舊一輪的分頁存檔以新一輪為準。
- 首頁 `#recordLink`（今日卡片下面，`renderRecordLink` 在 `renderDailyCard` 時更新：「本月有學習 N 天・完成每日任務 M 天」）（2026-12-28 拿掉延伸學習裡重複的 `#recordLink2`；`app.js` 找不到它時照常運作）；網址 `record.html` + sheet／tab／lesson（`updateBattleLink`）。課堂模式隱藏。
- `record.html`：`#recToday`（今天各課進度）→ 月曆 `#recGrid`（`.rc-d.full`／`.part`／`.future`／`.today`／`.sel`，按鈕、未來 disabled）、`#recPrev`／`#recNext`（最早到 `since` 的月份、最晚到這個月；網址 `month=YYYY-MM` 可指定）、`#recStats` 四格、`.rec-how` 算法說明 → `#recDay` 點日期的細節（各課完成的單字 en／zh、第幾句）→ `#recNote`（紀錄開始日期、只算今日練習、只存在這個瀏覽器、換裝置清資料、共用手機、不是正式成績）。`#inappBar` 在 LINE／FB 等內建瀏覽器時提醒。**只讀不寫**；所有紀錄內容都 `esc` 後才放進畫面。課堂模式顯示 `.rec-class`，不讀個人紀錄。`window.RecordPage` 給測試用。
- 會考單字本的打卡、連續天數、月成績單**沒有改**，兩邊的紀錄和規則各自獨立。
- 測試：`tests/suites/daily-log.js`（Node 規則）、`record.js`（畫面、自動記錄、極端操作）、`compat-upgrade.js`（正式版／2a／2a+ 同網址輪流上線的升級、退回）。改每日紀錄的格式或存檔方式後三組都要跑。

## 全站學習者（階段 2c，`learner.js`、`learner.css`）

- 目的：家裡共用一支手機時把個人紀錄分開。**不是帳號**：沒有密碼、不同步、不上傳。名字只是顯示用（最多 `NAME_MAX` 12 個字，`Array.from` 計算；`cleanName` 去掉控制字元和零寬字元、合併空白；大小寫不分不能重複），紀錄一律用 **ID** 對應，改名不影響紀錄。最多 `MAX` 6 位（只算沒封存的）。
- 名單 `enReadingPractice.learners.v1`＝`{ v:1, last, ask, order:[id], list:{ id:{ name, created, exam, archived? } } }`。`me`＝「我的學習」，**用原本的 key**（不搬移、不複製）；其他學習者 ID `l` + 亂碼（`ID_RE`），個人紀錄 key 改成 `enReadingPractice.u.<id>.<原本的後綴>`（`Learner.key(原本的 key)`／`keyFor(id, key)`）。名單壞掉（讀不懂）：**不覆蓋**，第一次看到就把原文備份到 `enReadingPractice.learners.bak.v1`（已經有備份就不再寫），網站先用「我的學習」，面板顯示「找回學習者」。`update(fn)` 每次改名單前都重新讀最新的。
- 這個分頁的學習者：sessionStorage `enReadingPractice.learner.tab`（每個分頁各自記；網址**不帶**學習者）。新分頁用名單的 `last`。分頁原本的人被封存或找不到：先用「我的學習」並強制選人（`needAsk`、`notice`），**不會寫給別人**。`ask: true`＋兩位以上＋新分頁 → 強制選人。兩個分頁同時新增時（瀏覽器在分頁之間同步 localStorage 有延遲）可能有一位被蓋掉：`add` 另外記在 sessionStorage `enReadingPractice.learner.pending`，那個分頁下次打開時補回名單（同名加 `-2`，已滿就先封存）。
- 個人紀錄（分開存）：`v2`、`stars.v1`、`wordStars.v1`、`vocab.v1`、`battle.v1`、`battle.hidden.v1`、`daily.v1`、`grammar.v1`，以及新的 `verbs.v1`、`prefs.v1`（`grammarBook`、`lastTab`、`lastLesson`（`試算表|冊別` → 課次）、`vocabBook`、`battleBook`、`monster: { job }` 打怪的職業；「我的學習」的上次冊別仍存在原本的 `settings.v1`／`vocab.settings.v1`／`battle.settings.v1`）。**共用、不分人**：`settings.v1` 的其他設定（語速、聲音、模式）、`battle.settings.v1`、`vocab.settings.v1`、`class.v1`、`classMode.v1`、`quiz.*`、`exam.device.v1`。舊的 `v1` → `v2` 搬移只對「我的學習」做。各頁怎麼取 key：`app.js` 的 `pk()`、`saveRecord`；`words.js` 的 `Stars._key()`；`daily-core.js` 的 `curKey()`；`vocab.js`、`battle.js` 的 `pk()`。`app.js`、`battle.js` 存檔時先重新讀再合併（朗讀分數取高、對戰取快）。
- 冊課記憶：首頁沒帶 `tab` 時用這位學習者上次的冊別和**課次**（`selectTab(tab, updateUrl, wantLesson, useMemory)`；點冊別按鈕也會回到那一冊上次的課）。網址帶了 `tab`／`lesson` 一律照網址（舊作業連結規則不變）。
- 換人＝重新載入：首頁 → `index.html?sheet`（不帶冊課，讓新的人用自己的）、會考單字本 → `exam.html?sheet`、其他頁重新整理。練習中不能換人（念句子頁 `body.daily-read` 藏起學習者列；單字練習、對戰的標題只顯示名字 `mountTag` 不能點）。返回快取：`pageshow` 的 `persisted` 時這個分頁的學習者已經不同就重新載入。
- 畫面 `Learner.ui`：`setup({ sheetId, onSwitch })`、`mountBar(host)`（首頁 `#learnerBar`：一位「我的學習・家裡有人一起用？」、兩位以上 `has-many`「X 在練習・換人」、名單有問題「學習者名單要處理」；`body.hub-collapsed`（作業連結收起入口）時一位學習者不顯示）、`mountTag(host, { switchable })`（只有一位時不顯示）、`open`／`close`／`boot`（每頁一開始呼叫，需要時跳出強制選人）。面板 `#lrPanel`：`.lr-pick`、`.lr-more`（改名 `#lrRename`、封存 `.lr-archive`）、新增 `#lrNew`／`.lr-addbtn`／`#lrAddErr`、`#lrArc`（還原）、`#lrExam`（會考紀錄：`.lr-link`、`.lr-unlink`、`.lr-delx`）、`#lrCheck`（紀錄檢查，只看）、`#lrRecover`（找回）、`#lrAbout`（`#lrAsk` 每次先問、隱私提醒）。強制選人時沒有關閉和管理功能。確認用 `WordKit.confirmBox`（`html.lr-open .cm-dialog` 的 z-index 比面板高）。名字一律 `esc` 後才放進畫面。
- 課堂模式、教師專區、小考：`Learner` 不建名單、不寫任何東西、不顯示（`learner.js` 自己判斷 `class=1`／`classMode.v1`，因為它比 `words.js` 先載入）。
- **會考單字本**：每位學習者對應**一份**會考紀錄（`list[id].exam`＝`exam.v1` 的學生 ID；一份紀錄只能對應一位）。`exam.js` 的 `linkStart`：已對應就用；沒有會考紀錄就 `createLinked`（用學習者的名字建立）；有沒對應的紀錄就 `renderLink`（`#who` 畫面 `.who-link`：名字、最後使用、連續打卡、學過幾個字，`#addBtn`「都不是，幫我建立新的」）。**只依學生選擇，不依名字自動合併**。「我的學習」名字還是預設時，對應後改用會考紀錄的名字。取消對應、改名、封存、還原都**不刪會考紀錄**；面板只能刪「沒對應」的紀錄（兩次確認）；設定頁 `#sDelMine` 刪自己的（兩次確認、刪完解除對應）。對應的紀錄被刪掉時自動解除對應再重新選。對戰的特別範圍讀**目前學習者對應的**會考紀錄。
- 會考紀錄合併存檔 `ExamCore.commit(store, id, base, ls, keepCur)`：重新讀檔，對這位學生做三方合併（`w`、`weeks` 逐個 key；`days` 逐天，兩邊都改時 `rd`／`nd` 取聯集、`done` 取或；`stats` 兩邊都改時＝原本＋兩邊各自的增量；其他欄位這個分頁沒改就用檔案的），其他學生一律用檔案的；檔案的 `cur` 固定寫成「我的學習」對應的那一份（退回舊版時打開的是「我的學習」的紀錄；「我的學習」還沒對應、別人在用時 `keepCur` 傳 `false`，檔案原本的 `cur` 不動），這個分頁記憶體裡的 `cur` 是自己的（測試要看 `ExamApp._store().cur`，不要看檔案的 `cur`）。**限制**：同一個字兩個分頁都答時，以後存的為準；`storage` 事件發現別的分頁改了同一位學生時顯示「只留一個分頁練習」提醒。
- 退回舊版（2a+、2a、正式版）：舊版只讀原本的 key，所以只看得到「我的學習」；其他學習者的 `u.*` 紀錄和名單不會被動到，再升級回來都在（`tests/suites/compat-learners.js`）。
- 測試：`tests/suites/learner-core.js`（Node 規則和合併存檔）、`learners.js`（畫面、多分頁、會考對應、課堂模式、存檔失敗、版面）、`compat-learners.js`（正式版／2a／2a+ 和新版同網址輪流上線的升級、退回、再升級）。改個人紀錄的 key 或會考存檔方式後三組都要跑，另外跑 `compat-upgrade.js`（main／2a／2a+ 之間的基準）。

## 教師專區（`teacher-zone.html`、`teacher-zone.js`）

- 首頁頁尾 `#teacherLink` 進來。給學生的連結：冊別、課次、種類（朗讀作業＝`?tab=&lesson=`，每日練習再加 `daily=1`），複製、打開、QR Code（畫法同 `teacher.js` 的 `drawQR`，複製一份在 `teacher-zone.js`，**`teacher.js` 沒改**）。課堂模式狀態和 `WordKit.mountClassToggle`。其他工具：`quiz.html`（只帶 `sheet`，quiz 的 `class` 參數是班級）、`teacher.html`（用自己的試算表）。`window.TeacherZone.studentUrl` 給測試用。

## 網址參數（`index.html`）

- `?sheet=`：試算表 ID 或完整網址；沒帶就用 `CONFIG.SHEET_ID`。看不懂的值顯示錯誤，不會改讀預設試算表。
- `?tab=`：冊別。有帶時以網址為準；找不到這一冊（或沒有句子）就顯示錯誤提示框和可選的冊別，**不會改讀第一個分頁**。沒帶時依序用：學生上次選的冊別 → `CONFIG.DEFAULT_TAB` → 第一個有句子的冊別。
- `?lesson=`：課次，只在第一次打開時使用；沒有就打開最後一課。
- `?daily=1`：打開這一課的今日英語練習（留在首頁、不收起入口）；`&step=read` 直接到念句子（課堂模式、範例不理會）。
- **作業連結收起入口**：網址的 `lesson` 找得到、而且沒有 `daily=1` 時（`selectTab` 裡），`collapseHub(true)` 把 `#hub` 藏起來、顯示 `#hubShow`「回首頁：顯示全部練習」（`aria-expanded`），讓學生一打開就看到句子（360×640、412×800 第一張句子卡在第一個畫面）；按下去 `collapseHub(false)` 並捲回最上面。沒帶課次、課次找不到時不收起（首頁照舊）。從單字練習、對戰按「朗讀練習」回來（會帶課次）也會收起。
- 切換冊別或課次時，用 `history.replaceState` 更新 `tab`、`lesson`，保留 `sheet`。
- `openExternalBrowser=1`：LINE 內建瀏覽器的轉址（所有學生頁面、教師專區、`monster/index.html`、`classroom805.html` 的 `<head>` 裡都有；新增頁面時記得加）。

## 標題

- 預設試算表：`CONFIG.SITE_TITLE｜七上 L5`。
- 其他老師的試算表：`試算表檔名｜七上 L5`，副標題改成「英文朗讀練習・老師的句子」。
- 連結預覽（LINE、Facebook 分享）：讀的是 HTML 裡寫死的 `<title>`、`og:title`、`og:description`（不會執行 JavaScript，所以上面那些執行時改的標題不影響預覽）。`index.html` 的 `<title>`、`og:title`＝「國中英文練習：朗讀・單字・會考單字本」；`vocab`、`battle`、`quiz`、`exam` 的 `<title>` 保留各自的名稱，`og:title`＝「頁名｜國中英文練習：朗讀・單字・會考單字本」。五頁的 `og:description` 都是「課文朗讀、單字遊戲，加上會考 2000 單字本，用手機每天練一點。」（`index.html` 的 `description` 也是）。另有 `og:type`、`og:locale` zh_TW、`og:site_name`「國中英文練習」、`og:image`（正式網站的 `icon-512.png`，絕對網址）。改網站內容時記得一起看這裡。LINE、Facebook 會快取預覽，改完要等一段時間（Facebook 可用「分享偵錯工具」重新抓取）。

## 學生資料（localStorage）

- `enReadingPractice.v2`：`{ best: { "試算表ID|冊別|課次_編號": 最高分 } }`。
- `enReadingPractice.v1`：舊版進度 `{ best: { "課次_編號": 最高分 } }`。第一次載入新版時（還沒有 v2），會把它複製成「`CONFIG.SHEET_ID` 的七上」（`app.js` 的 `LEGACY_TAB`），v1 保留不刪。
- `enReadingPractice.settings.v1`：隱藏中文、語速、聲音、練習模式 `mode`，以及 `lastTab: { 試算表ID: 冊別 }`。
- `enReadingPractice.stars.v1`：新模式的星星 `{ chunk: { "試算表ID|冊別|課次_編號": 1 }, puzzle: {...} }`，和朗讀的 v2 分開，不會影響朗讀進度。上方進度和課次分頁的 ⭐ 依目前模式計算。
- `enReadingPractice.battle.v1`：單字對戰最快紀錄 `{ best: { "試算表ID|冊別|課次選法[|必背][|輕鬆／|挑戰／|極限]": { ms, combo, correct, total, date } } }`，課次選法是「L5」「L5+L6」或「全部」；隱藏魔王是「試算表ID|冊別|L5|隱藏[難度後綴]」。只在打贏、而且不是「只練錯的字」時記錄。
- `enReadingPractice.battle.settings.v1`：角色、音效、難度 `difficulty`（舊的 `easy` 也保留）、只練必背、模式 `mode`（solo／duel）、雙人的暱稱和角色 `duel.players`、`lastBook: { 試算表ID: 冊別 }`。
- `enReadingPractice.battle.hidden.v1`：隱藏魔王 `{ books: { "試算表ID|冊別": { unlocked: { L5: 日期 }, badges: { L5: 日期 } } }, heroes: { guardian: { date, sheet, book } } }`。寫入前先 `loadHidden()` 重新讀。
- `enReadingPractice.wordStars.v1`：單字熟練度星星（見「單字練習」）。
- `enReadingPractice.vocab.v1`、`enReadingPractice.vocab.settings.v1`：單字練習的配對紀錄、設定。
- `enReadingPractice.class.v1`：課堂模式的本班紀錄（對戰、配對），和個人紀錄分開。
- `enReadingPractice.classMode.v1`：這台裝置是否記住課堂模式（`'1'`）。
- `enReadingPractice.exam.v1`：會考單字本（學生→單字，見「會考單字本」）；`enReadingPractice.exam.device.v1`：這台裝置看過加入主畫面教學。
- `enReadingPractice.daily.v1`：今日英語練習（見「今日英語練習」），依「試算表|冊別|課次」分開；階段 2a+ 在同一份裡加了 `since`、`days`（見「每日學習紀錄」）。
- `enReadingPractice.learners.v1`：全站學習者名單；`enReadingPractice.learners.bak.v1`：名單壞掉時的備份；`enReadingPractice.prefs.v1`：個人的上次冊別、課次、打怪的職業；`enReadingPractice.u.<學習者ID>.<後綴>`：「我的學習」以外的學習者的個人紀錄（見「全站學習者」）。sessionStorage `enReadingPractice.learner.tab`、`enReadingPractice.learner.pending`：這個分頁的學習者。
- `enReadingPractice.verbs.v1`：不規則動詞過去式（見「不規則動詞過去式」）；`enReadingPractice.verbs.settings.v1`：音效。
- `enReadingPractice.quiz.v1`：單字小考每一班的下一次範圍（見「單字小考小幫手」）；`enReadingPractice.quiz.settings.v1`：上次用的班級、冊別、考法。
- 改了 `CONFIG.SHEET_ID`，學生在舊試算表的進度不會帶過去。改 key 的格式前，要先寫好搬移舊資料的程式。

## MP3

- 路徑：`audio/冊別/課次_編號.mp3`（例如 `audio/七上/L5_1.mp3`），6 個冊別資料夾已經建好（裡面有 `.gitkeep`）。
- **只有預設試算表會使用 MP3**（其他老師的句子不同）；讀不到試算表、改用範例時也不用。
- 載入時先用 HEAD 檢查 MP3 是否存在，沒有就用 speechSynthesis。**只先問每一課的第 1 句**（`probeAudio`／`headAudio`）：第 1 句沒有就把這一課其他句都當成沒有（不發請求），有才逐句檢查。所以老師放 MP3 時第 1 句一定要有（README 有寫）。

## 檔案結構

| 檔案 | 內容 |
|------|------|
| `config.js` | 給老師改的 `CONFIG` 設定（中文註解）、`SAMPLE_DATA`（範例句子）和 `SAMPLE_WORDS`（範例單字），各頁面共用 |
| `index.html` / `app.js` | 學生頁面 |
| `battle.html` / `battle.js` / `battle.css` | 單字對戰 |
| `vocab.html` / `vocab.js` / `vocab.css` | 單字練習（學習模式、單字卡、配對遊戲） |
| `quiz.html` / `quiz.js` / `quiz.css` | 單字小考小幫手（導師早自修用） |
| `grammar.html` / `grammar.js` / `grammar.css` / `grammar-core.js` | 文法練習（`grammar-core.js` 是規則，Node 可測） |
| `verbs.html` / `verbs.js` / `verbs.css` / `verbs-core.js` | 不規則動詞過去式（動詞表和規則在 `verbs-core.js`，Node 可測） |
| `exam.html` / `exam.js` / `exam.css` / `exam-core.js` | 會考單字本（`exam-core.js` 是規則，Node 可測） |
| `ai-asr.js` / `functions/api/asr.js` | AI 幫忙聽（測試中）：手機不支援語音辨識時，「我來念」錄音轉 WAV、送給 Cloudflare Pages Function，用 Workers AI 的 Whisper 轉文字 |
| `quest-core.js` | 單字遊戲的出題規則（`QuestCore`：挑字、由簡單到難、拼法像的選項），對戰、打怪、單字練習共用，Node 可 `require` |
| `battle-art.js` / `battle-fx.js` | 單字對戰的角色、魔王、場景（SVG）／特效和背景音樂 |
| `practice-fx.js` | 單字練習、會考單字本共用的小動畫和左右滑卡片（`PracticeFX`） |
| `words.js` | 單字共用程式（`WordKit`）：讀單字、選項規則、拼字挖空、念單字、熟練度、課堂模式；`index.html`、`battle.html`、`vocab.html` 都載入 |
| `daily-core.js` | 今日英語練習的規則（`DailyCore`：選句、選字、配對、紀錄），不碰畫面，Node 可 `require`；`index.html`、`vocab.html` 載入 |
| `learner.js` / `learner.css` | 全站學習者（階段 2c）：名單、這個分頁的學習者、個人紀錄 key、會考紀錄對應、學習者列和面板（`Learner`，核心 Node 可 `require`）；`index`、`vocab`、`battle`、`record`、`exam` 都載入（在 `words.js` 前面） |
| `record.html` / `record.js` / `record.css` | 我的學習紀錄（階段 2a+）：今日練習的學習日曆、本月統計，只讀不寫 |
| `about.html` | 給家長的說明（2026-12-28）：學習紀錄只存在手機、語音辨識（瀏覽器內建→Google／Apple；不支援時送 Cloudflare Workers AI、網站不存錄音）、錄音自己聽不上傳、會連到的服務。靜態頁，只載入 `style.css`、`icons.js`。入口：首頁頁尾 `#aboutLink`、學習紀錄的提醒、教師專區的說明。**改了紀錄、語音或連線方式要一起改這一頁** |
| `teacher-zone.html` / `teacher-zone.js` | 教師專區：學生連結（朗讀作業／每日練習＋QR）、課堂模式、小考和自己的試算表入口 |
| `teacher.html` / `teacher.js` | 用自己的試算表（原本的老師專區）：讀取並檢查試算表、統計冊數課數句數、產生學生網址、複製網址、下載 QR Code（含檔名和冊別文字） |
| `sheet.js` | 讀取試算表（`SheetLoader`）：`extractSheetId`、`copyUrl`、`load`、`usableTabs`、`errorMessage` |
| `matcher.js` | 朗讀比對邏輯，可以用 Node 直接 `require` 測試 |
| `segmenter.js` | 切段落、字卡、打亂（`Segmenter`），可以用 Node 直接 `require` 測試 |
| `voices.js` | 英文聲音清單和自動挑選（`EnVoices`），`index.html`、`battle.html` 共用 |
| `icons.js` | 單字對戰、單字練習的內嵌 SVG 圖示（`Icons`），取代表情符號；朗讀頁也載入（課堂模式標籤用） |
| `modes.js` | 分段跟讀、句子重組（`PracticeModes`） |
| `style.css` | 黑板綠＋粉筆黃的教室風格，兩個頁面共用 |
| `vendor/qrcode.js` | qrcode-generator 2.0.4（MIT，Kazuhiko Arase），全域函式 `qrcode` |
| `audio/` | 示範 MP3 |
| `icon-32.png`／`icon-180.png`／`icon-192.png`／`icon-512.png` | 網站圖示（瀏覽器分頁、加入主畫面的 apple-touch-icon、LINE 分享預覽的 og:image＝正式網站的 `icon-512.png`）。學生頁面、教師專區、打怪的 `<head>` 都有；805 教室沒有加 |
| `docs/project-instructions.md` | 給 claude.ai「專案」用的指示，負責選句、做講義、寫入試算表 |
| `docs/ui-backlog.md` | 後續介面改版清單：實機驗收發現、暫不影響功能的介面問題（只記錄，改版階段再處理） |
| `docs/verification-backlog.md` | 自動化測試做不到、要實機或老師確認的項目（各階段累積，驗完要更新狀態） |
| `docs/maintenance-backlog.md` | 後續維護清單（不屬於功能階段、老師同意之後再處理的項目，例如著作權聲明、隱私說明、分支保護、儲存庫公開狀態；**還沒執行**）。已決定**不做**程式碼壓縮、混淆、禁止右鍵／開發者工具 |
| `docs/experience-upgrade-release.md` | 體驗升級（2026-12-24，流暢度、單字遊戲、練習頁）發布前準備（**還沒發布，測試站試用中**） |
| `docs/stage2c-release.md` | 階段 2c（全站學習者＋2a、2a+ 一起發布）發布紀錄：版本、資料結構、相容性和測試結果、限制、回復方式（**2026-12-20 已發布，`main`＝`333d180`**） |
| `docs/stage2a-plus-release.md` | 階段 2a+（每日學習紀錄）部署前準備（**2026-12-20 和 2c 一起發布**） |
| `docs/stage2a-release.md` | 階段 2a 部署前準備（**2026-12-20 和 2c 一起發布**） |
| `docs/whats-new-2026-12.md` | 2026-12 新功能說明（給學生、家長看的，可以直接轉貼） |
| `docs/stage2b-candidates.md` | 階段 2b 候選項目（老師提出、只記錄，**還沒開發**；不做的項目也寫在裡面） |
| `classroom805.html` | 805 虛擬教室：老師提供的 three.js 單一檔案 3D 教室。**任務玩法、圖鑑、鏡頭、操作的說明在 `docs/classroom805-guide.md`，改 805 之前先看那一份**。three.js 是第一個大 `<script>` 裡的一行（約 67 萬字），不要改、不要整行印出來。以下是場景和舊遊戲的說明：**門**（`makeDoor`、`setDoor`、`toggleDoor`、`doorBlocks`、`DOOR_OPEN_DEG`）前後門往教室內開，點門（或英文學習的卡片「開門／關門」）就開關，有轉動動畫；前門只開 52 度、開的時候抬高 0.155 避開講台，後門 60 度（再大會撞到書架、畚箕、掃把）；門板碰撞是門板上 4 個點；`item.at` 跟著門板中心移動；`doors` 陣列是之後接走廊或其他空間用的。`highlight`／`pqMark` 的原色存在 `material.userData.base`（共用材質不會一直變色）。**方位題**（八上 L6）：CSS 接在 `</style>` 前（`#posQuiz`），JS 是倒數第二個 `<script>`（`POS_QUESTIONS` 題目、`POS_PHRASES` 片語、`pq*` 函式）；選單「Where is it? 方位題」按鈕（`mode = 3`），點物件改成念單字。每題用物件真實位置：`stand` 站點、`pqSolve` 依面板位置微調鏡頭讓目標露出來，`pqMark` 黃色＝目標、藍色＝參考物件。成績頁有名字（`gNameBox`，只放記憶體、不存）、答對題數、作答秒數（`pq.ms`，只算看題目到按答案）、這次打開網頁後的最佳（`gScoreCard`，先比答對、同分比秒數）。**小遊戲**（最後一個 `<script>`，`mode = 4`，選單「Mini games 小遊戲」，`G` 狀態，共用 `pq.box` 面板，找東西時加 `.g-bar` 變成上方橫條、`body.game-on`）：英文尋寶（`FIND_WORDS`、`FIND_LEVELS` 簡單／普通／挑戰、`FIND_COUNTS`；點錯念「That's a/an X. Try again!」，冠詞由 `gNoun` 決定：教室裡只有一個的用 the）、找找看（`HIDE_ITEMS` 手機／便當／鑰匙／遙控器，`PROP_SHAPES` 造型，`HIDE_SPOTS` 句子和位置 `at`、提示的參考物件 `ref`；東西放在 `hide` 圖層，外面包一顆看不見的球 r 0.17 方便點，不玩時圖層隱藏）、收集挑戰（`COLLECT_STYLES` 選擇 1 分 60 秒／挖空 2 分 90 秒／全拼 3 分 120 秒，`COLLECT_SKIP` 不出題；計時在切到背景時暫停、彈出題目時照走；每樣東西只答一次）。三個遊戲沒用提示、第一次點對才算答對，計時只算找的時間。測試：`node tests/run.js -j3 classroom805`（三組）。首頁 `#classroomLink` 是入口（純連結，`app.js` 不處理） |
| `monster/index.html` | 答單字打怪：單一檔案（CSS、JS 都內嵌），首頁「玩著學」的 `#monsterLink` 連過來。載入 `../config.js`、`../sheet.js`、`../learner.js`、`../words.js`、`../quest-core.js` 讀試算表的「冊別＋單字」分頁（不含會考單字），用 `WordKit.parseWords`＋自己的 `parseExtra` 讀多出來的欄位 `記憶提示`、`搭配詞`、`搭配詞中文`（同樣的列篩選條件，順序對齊；八上 L5、L6 已填，提示開頭【標籤】顯示成 `.tag`）；錯誤選項 `WordKit.distractors(raw, 'zh', 3, 同冊)`；例句 `exampleFor` 從同名句子分頁找（同 vocab.js 的 `wordRegex`，`<mark>` 標出）。網址 `?sheet=&tab=&lesson=L5,L6`；沒帶 lesson 用 `GAME.DEFAULT_LESSONS`，再沒有就選有記憶提示的課。開始畫面 `#pick` 選冊別、課次（`D`）；結束畫面「換課次、職業」`#rangeBtn`。拼字 `normSpell`／`spellTargets`（不分大小寫、彎撇號、多空白、括號、`/`）。共用程式不存在（雙擊用 file:// 開啟）或讀不到試算表時用最上面的內建 `WORDS`（`BUILTIN`），數值在 `GAME`。**玩法規則見「答單字打怪」一節**。手機直拿時戰場用剩下的高度、題目區永遠完整；手機橫拿（高 ≤500）左邊戰場右邊題目。3D 用內嵌的 three.js r159 `build/three.min.js`（開頭的 `console.warn(...),` 換成 `void `；在 `<!-- three.js r159 ... -->` 下面那一行，不要改），`createArena()` 用基本形狀組出騎士和魔龍（`VARIANTS` 熔岩／冰霜／劇毒，換色含天空、霧、地面裂紋、環境反射）、粒子、劍氣、火球；動作用 `tw()` 補間＋狀態物件 `ms`／`hs`，每格 `animate()` 算姿勢。音效 `Snd` 用 Web Audio 合成，右上角可靜音。WebGL 不能用時 `G3` 是 null，改用 2D SVG（`.flat-only`）。不用表情符號，圖示用內嵌 SVG。測試：Playwright 加 `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader` 才有 WebGL；`--disable-3d-apis` 測 2D 備用。 |

`CONFIG.TEMPLATE_SHEET`（範本試算表，給「建立範本副本」按鈕）＝ AI 帳號的「英文朗讀練習－範本（給其他老師複製）」`18RdE0-4xHswjWrTmmTYuZP3Y9WyG5yJY2cXqia28OIc`（2026-12-28 建立；6 冊分頁＋七上單字＋版本設定＋使用說明，範例句子是自己寫的、不放課本原文）。要開放「知道連結的任何人可檢視」其他老師才複製得到。

## 開發規則

- 純 HTML/CSS/JavaScript，**不用框架、不用建置工具**。GitHub Pages 直接發布。第三方程式放 `vendor/`，不要從 CDN 載入。
- 手機優先，按鈕要大；介面文字用繁體中文、台灣用語。
- 新增的設定放進 `config.js`，並加中文註解，讓老師自己改得動。
- 改了老師會用到的設定或流程，要同步更新 `README.md`。

### 比對規則（matcher.js）

- 忽略大小寫和標點；縮寫會展開（It's → it is，`its` 也當成 it is）；數字和時間會轉成英文字（7:20 → seven twenty；`720` 會另外產生一個 7:20 的候選）；p.m./PM/pm 一律當成 pm；o'clock 當成 oclock；同音字視為相同。
- 用 LCS 對齊。長度 5 以上的字差 1 個字母也算對。人名地名不計分。
- 人名地名的判斷：句中首字母大寫的字，加上句首但在其他句子中間出現過的大寫字（範圍是整份試算表所有冊別的句子）。星期、月份、I 仍然計分。
- 有多個辨識候選結果時，取分數最高的。

### 測試

- **自動化測試在 `tests/`**（說明見 `tests/README.md`）：`NODE_PATH=$(npm root -g) node tests/run.js -j3`（全部，3 組同時跑，約 10 分鐘）或 `node tests/run.js stage1 exam`（只跑名稱含這些字的）。`run.js` 自己開一個靜態伺服器（隨機埠、不快取），逐一執行 `tests/suites/*.js`，紀錄和截圖放 `tests/output/`（不進 git）。每個測試用自己的瀏覽器 context（localStorage 互不影響），試算表一律 `page.route` 回傳假資料，**不碰真的學生資料、不寫試算表**。
- 有幾組（battle-fit、battle-pin、compat-old-devices、quiz、textbook-versions、vocab）要用真的七上／八上 CSV：先 `node tests/fetch-real-data.js`（唯讀下載到 `tests/.realdata/`，不進 git，因為是課本內容）。
- 改共用程式（`config.js`、`sheet.js`、`words.js`）一定要跑 `stage1-navigation`（含打怪）。
- 雲端環境請用名為 **english-reading** 的環境，它允許連到 docs.google.com，可以讀取真的試算表。預設環境連不到，只能用 `page.route('https://docs.google.com/**', ...)` 回傳假資料。
- 比對邏輯：`node -e "const M=require('./matcher.js'); ..."`。
- 畫面：先在本機用 `python3 -m http.server` 開網站，再用 Playwright 開手機尺寸（例如 `devices['Pixel 7']`）。
- 測新模式時，用 `page.route` 回傳假的 htmlview 和 CSV（含「分段」欄），並把 `speechSynthesis.speak` 換成記錄文字、稍後呼叫 `onend` 的假函式（沙盒的 Chromium 沒有語音）。
- 模擬語音辨識時，`window.SpeechRecognition` 和 `window.webkitSpeechRecognition` **都要**換掉，因為新版 Chromium 有內建不加前綴的版本。
- 測試舊進度搬移：用 `page.route('**/config.js', ...)` 把 `SHEET_ID` 換成有「七上」分頁的試算表，並在 `addInitScript` 裡寫入 `enReadingPractice.v1`。
- 可以用 `npm i jsqr pngjs`（裝在暫存資料夾）解碼老師專區產生的 QR Code 圖片，確認內容。
- 真正的麥克風、語音辨識、MP3、錄音在沙盒裡測不到。上線後要請老師用 Android Chrome 和 iPhone Safari 實際試。
