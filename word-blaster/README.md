# 桌上大對戰

用 Three.js 做的網頁射擊遊戲，搭配英文單字學習。純靜態網頁，不需要建置。

目前進度：階段 2（1V1 到 5V5、回合、小地圖、8 把武器）。

## 在自己電腦上執行

    python3 -m http.server 8000

在 word-blaster 資料夾裡執行，然後開啟 http://localhost:8000 。直接點兩下 index.html 無法執行。

## 檔案

| 檔案 | 內容 |
|---|---|
| js/main.js | 啟動、選單、畫面資訊 |
| js/game.js | 回合、移動、射擊、鏡頭 |
| js/world.js | 場地、碰撞、尋路 |
| js/character.js | 角色模型和動作 |
| js/bot.js | 電腦對手和難度 |
| js/input.js | 觸控、鍵盤、滑鼠 |
| js/weapons.js | 武器數值，要調強弱改這裡 |
| js/models.js | 武器和子彈造型、選槍圖示 |
| js/minimap.js | 小地圖 |
| vendor/ | Three.js（MIT 授權） |
| data/words/ | 單字表，一課一個檔案，index.json 是課次清單（階段 3 才會用到） |

## 替換或加入單字

1. 在 data/words/ 新增或修改一課的 json 檔。
2. 在 data/words/index.json 登記檔名、冊次、課次和單字數。

每個單字的欄位：id（不可重複）、en、zh（詞性和中文）、note（課本附註，可省略）、type（應用或認識）。
