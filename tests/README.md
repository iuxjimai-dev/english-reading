# 自動化測試

給維護網站的 AI（Claude Code／Duet）和工程師用。老師平常不需要執行。

## 怎麼跑

```bash
node tests/fetch-real-data.js          # 第一次：唯讀下載真實的七上、八上分頁到 tests/.realdata/
NODE_PATH=$(npm root -g) node tests/run.js            # 全部
NODE_PATH=$(npm root -g) node tests/run.js stage1 exam   # 只跑檔名含這些字的
```

- 需要 Node 18 以上和 Playwright（雲端環境已預先安裝 Chromium）。
- `run.js` 自己開一個本機網站伺服器（隨機埠、不快取），逐一執行 `suites/*.js`，最後列出總表；有任何一項失敗就回傳錯誤碼 1。
- 每組的完整紀錄在 `tests/output/組名.log`，截圖也放在 `tests/output/`（不進 git）。

## 原則

- **不碰真的學生資料**：每組測試用自己的瀏覽器 context（localStorage 是空的、互不影響），需要舊紀錄時用 `addInitScript` 寫入假資料。
- **不寫試算表**：試算表一律用 `page.route('https://docs.google.com/**', ...)` 回傳假的 htmlview 和 CSV。
- `fetch-real-data.js` 只讀取老師公開試算表的幾個分頁（課本內容，不放進儲存庫，`.gitignore` 已排除 `tests/.realdata/`）。沒有下載時，用到真實資料的幾組（battle-fit、battle-pin、compat-old-devices、daily、daily-core、quiz、textbook-versions、vocab）會失敗。
- 語音合成、語音辨識在沙盒裡沒有，測試換成假的（記錄念的文字、依 `window.__say`／`__srNext` 回傳辨識結果）。真正的麥克風、手機實機、805 虛擬教室的 3D 效能都測不到，這些記在 `docs/verification-backlog.md`。

## 各組在測什麼

| 檔案 | 內容 |
|------|------|
| `stage1-navigation.js` | 階段 1：回朗讀頁帶冊課（單課、多課、全部、會考）、找不到範圍的提示、打怪入口帶課次並選到該課、課堂模式朗讀不讀寫個人紀錄、會考存檔失敗提示、首頁入口少了也不壞、作業連結收起入口（360×640、412×800、1366×768）、今日複習後的魔王範圍文字 |
| `read-modes.js` | 朗讀、分段跟讀、句子重組 |
| `class-mode.js` | 課堂模式開關、`?class=1`／`?class=0`、本班紀錄 |
| `class-mode-isolation.js` | 課堂模式不讀、不寫個人紀錄：放好 10 種個人紀錄後，用裝置開關和 `?class=1` 實際做朗讀、句子重組、單字學習、配對、對戰打贏、會考單字本，逐一比對個人紀錄沒變；另用個人模式對照 |
| `battle.js`、`battle-duel.js`、`battle-hidden-boss.js` | 單字對戰（單人、雙人、隱藏魔王） |
| `battle-fit.js`、`battle-pin.js`、`compat-old-devices.js` | 對戰版面縮放、釘住畫面、舊機種寫法 |
| `vocab.js` | 單字練習（學習、單字卡、配對、今日複習） |
| `quiz.js` | 單字小考小幫手 |
| `exam.js`、`exam-cloze-book-weekly-report.js`、`exam-screening.js` | 會考單字本 |
| `textbook-versions.js` | 課本版本標示 |
| `daily-core.js` | 階段 2a：今日英語練習的規則（Node，不開瀏覽器）。真實七上、八上每一課排完一輪：每天 1～3 句、依課文順序、沒念完的隔天先排、一課完成不換課、從頭再練一輪；單字配對（詞形變化、片語、one's、不會錯配）、必背先、星星只影響排序、不硬湊、沒有單字也能念；同一天沿用、換日、教材改變、紀錄壞掉、存不進去 |
| `daily.js` | 階段 2a：首頁改版和今日英語練習（Playwright，真實八上資料）。首頁版面和入口、完整流程（單字→念句子、拼字只做第 1 步、低分也算、聽示範不算、自己確認）、同一天和隔天、先念句子、中途離開、課堂模式、範例句子、存檔失敗、紀錄壞掉、一課練完、舊作業連結、自己的試算表、九年級、長名稱、360×640～1920×1080、課本複習、教師專區 |

這些測試是 2026-12 從開發時的測試檔整理進來的（`stage1-navigation.js`、`class-mode-isolation.js` 是新寫的）。更早的測試檔沒有留下來，這裡只包含上表這些。

## 已知的偶發失敗（先記錄，不改遊戲畫面）

| 日期 | 測試 | 失敗的項目 | 狀況 | 處理 |
|------|------|-----------|------|------|
| 2026-12-18 | `compat-old-devices.js` | 「412×700 角色被算成 36px 時，保險機制恢復成 109/109px」 | 階段 1 完整跑一次（15 組）時失敗 1 次；角色大小有恢復（109/109px），是同一項裡「選項在畫面內、不能捲動」或「保險機制有啟動」其中一個條件沒過。同一組單獨重跑 3 次都全部通過；改之前的 main 跑完整一次也通過。這部分的對戰程式（`fixSpriteSize`、`autoFit`）階段 1 沒有改動 | 判斷是電腦忙碌時的時間誤差。老師指示：**暫時不要為了這一項修改遊戲畫面**。之後如果又出現，把失敗那次的 `tests/output/compat-old-devices.log` 記在這裡，累積到可以判斷原因再處理 |
| 2026-12-18 | `compat-old-devices.js` | 同上（第 2 次） | 階段 2a（2279ecd）完整跑一次（18 組、1302 項）時失敗 1 次；單獨重跑 2 次都通過。2a 沒有改 `fixSpriteSize`、`autoFit` | 同上，繼續累積紀錄 |
| 2026-12-18 | `battle.js` | 「連擊後有出現拼字題」 | 階段 1 返回規則修正後完整跑一次（16 組）時失敗 1 次；同一組單獨重跑 3 次都全部通過。這一項要靠一場對戰剛好抽到拼字題（題型是隨機的，CLAUDE.md 也提醒不要靠一場對戰出題來測），這次修改沒有動到出題程式 | 判斷是隨機出題的偶發狀況，不改遊戲。之後如果常出現，再把這一項改成用 `BattleQuiz._pickType` 跑多次統計 |

## 新增一組

在 `suites/` 放一個 `.js`，用環境變數 `BASE`（網站網址）、`OUT`（輸出資料夾）、`REALDATA`（真實資料資料夾），最後一行印出 `通過 N，失敗 M`，失敗時 `process.exit(1)`。
