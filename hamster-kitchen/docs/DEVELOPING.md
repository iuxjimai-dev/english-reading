# 給維護的人

純 JavaScript（ES modules）＋ Three.js，用 esbuild 打包成一個檔案。沒有框架、沒有後端、執行時不連網。

```
src/
  core/       規則：食材、食譜、鍋具模擬、手作、評分。不碰畫面，可以用 Node 直接測
  engine/     3D 引擎：材質、模型工具、毛茸茸（sdf）、粒子、後製、聲音合成
  world/      場景、倉鼠、食材和料理的模型、家具、走路路徑
  stations/   每一個料理檯的畫面和手勢（冰箱、水槽、砧板、大碗、工作檯、爐臺、烤箱、裝盤）
  game/       流程：廚房狀態、步驟卡、營業、布置、等級、存檔、客人資料
  ui/         介面、視窗、圖示、3D 小圖
  portal.js   給外面的網頁用的窗口
  dev-*.js    單獨看模型用的頁面（node build.mjs --entry=dev-ham.js → dist/dev.html）
public/       圖示、manifest、_headers，打包時原樣複製
assets/       字型子集
tests/        core.test.mjs（規則）、e2e.mjs（真的瀏覽器）、bot.js（自動玩家）
tools/        font-subset.mjs（字型）、icons.mjs（圖示）、shots.mjs（說明文件截圖）
dist/         打包結果，直接拿去放上網路
```

## 常見的修改

**加一道食譜**：在 `src/core/recipes.js` 加一筆（需要的食材 `need`、調味 `sea`、步驟 `steps`、評分條件 `q`）。成品的樣子由料理形式決定（`src/world/dishmodels.js`），用現有的形式就不用做新模型。最後在 `tests/core.test.mjs` 的 `dishes` 加一段「怎麼煮」，`npm run test:core` 會檢查做得出來而且拿得到高分。

**加食材**：`src/core/ingredients.js` 加資料，`src/world/foodmodels.js` 加模型。

**加客人、成就、特別的日子、升級**：`src/game/content.js`。

**加家具**：`src/world/decor.js`。

**改了畫面上的文字**：如果出現沒收進字型的字（會變成系統字型），重跑 `node tools/font-subset.mjs Huninn.ttf`。

## 面板不能擋住要碰的東西

鏡頭會自己避開面板，手機、平板、直拿、橫拿都是同一套做法：

1. 每個料理檯的 `work()` 回傳「手一定要碰得到的點」（冰箱是每一樣食材，爐臺是鍋子的範圍……）。
2. `hud.arrange()` 排好面板，回傳每一塊面板的位置。放不下時依序變精簡：`dial-s`（細的火力鈕）→ `tight` → `tiny`；按鈕太多會排成兩排（`two`、`three`）。
3. `src/ui/fit.js` 找出「所有的點都不會被面板蓋住」的最大縮放和位置，`renderer.js` 照著移動鏡頭。

新增料理檯、把東西放到新的位置、加新面板時：記得改 `work()` 或 `arrange()`，再跑 `node tests/e2e.mjs 點得到`。這組測試會在 12 種螢幕大小檢查每一站都點得到、按鈕沒有疊在一起。

## 存檔

- key：`hamsterKitchen.save.v1`（進度）、`hamsterKitchen.settings.v1`（設定）、`hamsterKitchen.backup.v1` 和 `.good`（壞掉時的備份、每天打烊的備份）。
- 新增欄位：加進 `src/game/save.js` 的 `fresh()` 就好，舊存檔會自動補上預設值；種類對不上的欄位會用預設值。
- 格式有大改才增加 `SCHEMA`，並在 `parseSave` 寫轉換。食譜、家具、客人的 `id` 不要改名，改了就等於換了一個。

## 放進別的網站（例如家庭入口）

整個資料夾是獨立的，路徑都是相對的，放在 `/games/hamster-kitchen/` 之類的位置就能跑。網址參數：

| 參數 | 用途 |
|---|---|
| `?home=../index.html` | 標題畫面多一個「回家庭入口」。只接受同一個網站的網址 |
| `?profile=名字` | 分開存檔（英文、數字、`-`、`_`），一台平板給不同人玩 |
| `?embed=1` | 放在 iframe 裡時，用 `postMessage` 回報進度 |

同一個頁面可以用 `window.HamsterKitchen`：`getProgress()`、`exportSave()`、`importSave(碼)`、`pause()`、`resume()`、`on('saved', 函式)`。

iframe 的訊息格式（只接受同一個網站）：

```js
// 收：{ source: 'hamster-kitchen', type: 'ready' | 'progress', data: { level, coins, day, recipes, recipesTotal, achievements, … } }
// 送：
frame.contentWindow.postMessage({ target: 'hamster-kitchen', type: 'getProgress' /* pause、resume */ }, location.origin);
```

之後要做家長管理（例如遊玩時間），可以在入口用 `pause`／`resume` 和 `progress`，不用改遊戲本體。

## 效能的做法

- 場景的固定物件合併成幾個大模型，切好的食材用 InstancedMesh。
- 倉鼠的毛只在「精緻」畫質和近距離才畫比較多層。
- 開始玩以後會看實際的畫面更新速度自動升降畫質。
- 小圖（食譜、食材、客人）是在畫面空檔才拍，拍過的留著用。
