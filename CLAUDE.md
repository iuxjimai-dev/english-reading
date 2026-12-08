# 專案背景（給 Claude 看的）

國中英文課文朗讀練習網站。學生用手機開啟，聽示範、點單字聽發音、用語音辨識檢查朗讀、錄音自己聽。
使用者是國中英文老師，不是工程師。

- 網站：https://iuxjimai-dev.github.io/english-reading/
- 儲存庫：iuxjimai-dev/english-reading，GitHub Pages 從 `main` 分支根目錄發布
- 給老師的操作說明在 `README.md`

## 和老師溝通

- 一律用**繁體中文、台灣用語**回覆，就算老師打的是簡體字也一樣。
- 說明操作時寫出點哪裡、選什麼，一步一步來；少用技術名詞。
- 老師要求直接推送到 `main`，不用開分支或 PR。

## 帳號規則（重要）

- 這個專案的 Google 檔案一律放在老師的 **AI 專用 Google 帳號**，**不要**放在私人主帳號。
- 曾經發生過：Google Drive 連接器連的是 AI 帳號，Google 試算表連接器卻連到私人主帳號，結果讀得到舊檔、改不了新檔。
- 如果 Google 試算表、文件工具回「Permission denied」或找不到檔案，先懷疑連接器連錯帳號。請老師到 https://claude.ai/customize/connectors 用 AI 帳號重新連接，再開新的工作階段。

## 資料來源：Google 試算表

- 試算表：https://docs.google.com/spreadsheets/d/1BFH_UDhkpYkuMEqFUBIeBNCQq5MccfkbcEyFREYWR68/edit
  - 已設為「知道連結的任何人可檢視」。網站用 `gviz/tq?tqx=out:csv&sheet=分頁名稱` 讀取。
- 欄位：`課次`、`編號`、`分類`、`英文句子`、`中文翻譯`、`小提醒`。程式依標題文字找欄位，**多出來的欄位（例如「考點」）會被忽略**。
- `編號` 請全部填數字。gviz 遇到同一欄數字和文字混在一起，可能會把少數類型的值讀成空白。
- 目前只有一個分頁，名稱是自動產生的「Untitled」。`CONFIG.SHEET_NAME` 設為 `句子`，讀不到指定分頁時會改讀第一個分頁（`app.js` 的 `loadData`）。
- 讀不到試算表時，改用 `app.js` 裡的 `SAMPLE_DATA`（3 句範例）並顯示提示。
- **加句子、改句子只要改試算表，不用改程式。** 只有改功能才需要動程式碼。

## 檔案結構

| 檔案 | 內容 |
|------|------|
| `index.html` | 主頁；`<head>` 裡有 LINE 內建瀏覽器改用外部瀏覽器開啟的轉址（`openExternalBrowser=1`） |
| `app.js` | 最上方是給老師改的 `CONFIG` 設定區（中文註解），接著是 `SAMPLE_DATA`，然後是程式本體 |
| `matcher.js` | 朗讀比對邏輯，可以用 Node 直接 `require` 測試 |
| `style.css` | 黑板綠＋粉筆黃的教室風格，卡片做成作業紙，手機優先 |
| `audio/` | 示範 MP3，檔名 `課次_編號.mp3`（例如 `L5_1.mp3`）。沒有檔案就改用 speechSynthesis |
| `docs/project-instructions.md` | 給 claude.ai「專案」用的指示，負責選句、做講義、寫入試算表 |

## 開發規則

- 純 HTML/CSS/JavaScript，**不用框架、不用建置工具**。GitHub Pages 直接發布。
- 手機優先，按鈕要大；介面文字用繁體中文、台灣用語。
- 新增的設定放進 `app.js` 最上方的 `CONFIG`，並加中文註解，讓老師自己改得動。
- 改了老師會用到的設定或流程，要同步更新 `README.md`。
- 學生進度存在 localStorage：`enReadingPractice.v1` 存每句的最高分，`enReadingPractice.settings.v1` 存隱藏中文、語速、聲音。改變 key 的格式會讓學生的進度歸零，要小心。

### 比對規則（matcher.js）

- 忽略大小寫和標點；縮寫會展開（It's → it is，`its` 也當成 it is）；數字和時間會轉成英文字（7:20 → seven twenty；`720` 會另外產生一個 7:20 的候選）；p.m./PM/pm 一律當成 pm；o'clock 當成 oclock；同音字視為相同。
- 用 LCS 對齊。長度 5 以上的字差 1 個字母也算對。人名地名不計分。
- 人名地名的判斷：句中首字母大寫的字，加上句首但在其他句子中間出現過的大寫字。星期、月份、I 仍然計分。
- 有多個辨識候選結果時，取分數最高的。

### 測試

- 比對邏輯：`node -e "const M=require('./matcher.js'); ..."`。
- 畫面：用 Playwright 開手機尺寸（例如 `devices['Pixel 7']`），先用 `python3 -m http.server` 在本機開網站。
- 模擬語音辨識時，`window.SpeechRecognition` 和 `window.webkitSpeechRecognition` **都要**換掉，因為新版 Chromium 有內建不加前綴的版本。
- 雲端沙盒連不到 docs.google.com，要用 `page.route('https://docs.google.com/**', ...)` 回傳假的 CSV。
- 真正的麥克風、語音辨識、MP3、錄音在沙盒裡測不到。上線後要請老師用 Android Chrome 和 iPhone Safari 實際試。

## 規劃中：支援多個年級（尚未實作）

和老師討論過的做法，老師還沒說要開始做：
1. 試算表**一個年級一個分頁**：「七年級」、「八年級」……
2. `CONFIG` 加年級清單（年級代號 → 分頁名稱），以後新增年級只要加一行。
3. 畫面最上方加年級切換按鈕，並記住學生上次選的年級；網址支援 `?grade=8&lesson=L3`。
4. MP3 改成依年級分資料夾：`audio/7/L5_1.mp3`。
5. localStorage 的進度 key 加上年級，避免七、八年級的同一個課次互相覆蓋。現有七年級的進度要能沿用（例如沒有年級的舊 key 當成七年級）。
6. 拿掉「讀不到就改讀第一個分頁」的備援，以免把別的年級的句子顯示出來；改成顯示錯誤提示。分頁名稱必須由老師自己改好（這裡的工具不能改分頁名稱）。
