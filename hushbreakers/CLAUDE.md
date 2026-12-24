# 破寂者 HUSHBREAKERS（給 Claude 看的）

這個資料夾是獨立專案，和上一層的朗讀網站沒有任何共用程式。給老師的說明在 `README.md`，和老師溝通的規則照上一層的 `CLAUDE.md`（繁體中文、台灣用語、步驟式）。

## 不能破壞的規則

**拿掉英文答題，就不能贏。** 改任何數值、道具、模式之後都要跑 `node tests/run.mjs rules`：三種難度下，不答題、永遠打不死但不答題、亂猜連點，勝率都必須是 0%；認真答題要有合理勝率。新增任何會給能量、傷害、分數的東西，都要先問「不答題的人拿得到嗎？」（字風暴以前就有這個漏洞，現在靠 `STORM.spoke` 擋住。）

**戰場要看得見。** 手機橫著拿，扣掉瀏覽器列只剩大約 760×290，不能只用 844×390 看。畫面的節奏是「裝填 → 出擊」：沒子彈（或聲量 < 42、失聲、倒下）題目才打開，裝滿 3 個字而且聲量 ≥ 50 就收起來（`game.js` 的 `gate()`）。改 HUD 後跑 `node tests/run.mjs layout flow`，裡面會量「畫面中間被蓋住多少」和「準心旁邊有沒有東西」，不是只看有沒有重疊。

## 對戰節奏（game.js）

- `rt` 是真實時間，`t` 是模擬時間；單人答題時 `ts` < 1（簡單 .38、普通 .6、困難不放慢），和作答有關的計時一律用 `rt`。每題最多放慢 6 秒，不能靠不答題拖時間；規則本身不變，只是播放變慢。多人不放慢。
- 題目收起來時呼叫 `host.view(id, false)`：不計時、不給提示、也不能作答；第一次打開才從 0 開始算（`q.seen` 之後不能再重算）。聲量照樣流失。
- 瞄準輔助 `assist()`、方向箭頭 `seek()`、鎖定框 `mark()`、一句話提示 `guide.js`（每種最多 3 次，存在 `hb.prefs` 的 `tips`）。
- 觸控裝置的鏡頭拉近、準心上移：`engine.view()` 和 CSS 的 `--cy` 要一起改（7% 對 43%）。

## 結構

| 位置 | 內容 |
|---|---|
| `src/shared/config.js` | 所有數值。前後端共用 |
| `src/shared/sim.js` | 對戰模擬 `Match`（30Hz 固定步長）。單人在瀏覽器跑、多人在 Durable Object 跑，**同一份程式** |
| `src/shared/{arena,physics,bots,quiz,bank}.js` | 場地產生、移動碰撞、電腦對手、出題、題庫清理和匯入解析。都不碰畫面，Node 可直接 import |
| `src/client/` | `main.js` 流程、`game.js` 對戰畫面、`guide.js` 提示、`tutorial.js` 新手訓練、`hosts.js`（LocalHost 單人／RemoteHost 多人）、`render/` three.js、`audio/` 合成音樂音效和語音、`ui/` HUD 和選單、`spectate.js` 大螢幕 |
| `src/teacher/` | 教師後台。`api.js` 的 RemoteApi／LocalApi 介面相同；沒有後端時自動用 LocalApi（只存 `localStorage` 的 `hb.bank`）並顯示「單機試用」 |
| `worker/index.js` | 路由、權限、Origin 檢查。`/api/t/*` 全部要登入 |
| `worker/store.js` | `Library` Durable Object：老師、登入、題庫、還原點、報表（SQLite） |
| `worker/room.js` | `Room` Durable Object：一房一個，等候室、分場、WebSocket、重連、觀戰 |
| `tools/` | 產生字型子集、立體字母、圖示、單機試玩版。產出的檔案已經放進儲存庫，平常不用跑 |

- 正解不送到瀏覽器（聽音題的文字例外）；`tests/room.mjs cheat` 會檢查。新增題型時確認 `quiz.js` 的公開欄位。
- 畫面標題字型 `HB Display` 是子集，只含用到的字；改了大標題的文字要跑 `node tools/bake-fonts.mjs`。
- 秘密只有 `SETUP_KEY`（Cloudflare Secret；本機放 `.dev.vars`，不進 git）。
- 學生資料：本機 `localStorage` 的 `hb.*`；伺服器只存報表（名稱＋答題統計）。

## 測試

`npm test` 跑全部；`node tests/run.mjs 名稱…` 跑部分。瀏覽器測試用 Playwright（全域安裝的），`?q=tiny` 是最低畫質，沙盒沒有顯示卡時用。真的語音、真手機的順暢度、真的 Cloudflare 延遲在沙盒裡測不到。
