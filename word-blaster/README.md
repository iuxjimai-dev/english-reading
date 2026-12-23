# 桌上大對戰

用 Three.js 做的網頁射擊遊戲，搭配英文單字學習。純靜態網頁，不需要建置。

目前進度：階段 4（單字解鎖、單字護盾、音效、特效）。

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
| data/words/ | 單字表，一課一個檔案，index.json 是課次清單 |
| js/words.js | 讀單字、挑字、產生題目 |
| js/bubbles.js | 對戰中的單字泡泡 |
| js/quiz.js | 測驗畫面 |
| js/speech.js | 發音 |
| js/sound.js | 音效和背景音樂（程式即時合成，沒有音檔） |
| js/save.js | 存檔、錯字紀錄、備份碼 |

## 替換或加入單字

1. 在 data/words/ 新增或修改一課的 json 檔。
2. 在 data/words/index.json 登記檔名、冊次、課次和單字數。

每個單字的欄位：id（不可重複）、en、zh（詞性和中文）、note（課本附註，可省略）、type（應用或認識；認識字彙不考拼字）、audio（填 false 表示不出聽力題，例如 close 容易被唸成另一個音，可省略）。

遊戲的處理方式：`feel / felt` 只考 feel；`airplane (plane)` 只考 airplane；片語只考聽音選字。

## 出題規則

- 解鎖需要的單字數在 js/weapons.js 的 words，答對 8 成過關。
- 答錯的字會優先再出現，之後答對 2 次才移出。
- 對戰中每隔幾秒出現 3 顆單字泡泡，唸發音並顯示中文，打中正確的英文：補能量、對手護盾消失 8 秒、對手滑倒。答錯：我方全隊滑倒、扣能量。太久沒打：我方全隊扣能量、對手補能量。
- 對手平常有單字護盾，只受到約一成的傷害；時間到時，這回合沒答對過單字就算輸。
- 每答對 3 個單字放一次大招；每回合第一次被淘汰時，答對 1 題就復活。
- 以上數值都在 js/bubbles.js 最上面的 RULES，可以自己調整。
- 進度存在瀏覽器的 `wordBlaster.save.v1`，設定存在 `deskbattle.settings`，都不含個人資料。

## 更新後要做的事

改了程式或樣式，上傳前先執行 `./stamp.sh 版本數字`（比目前主選單下方的版本大）。玩家打開主選單時會自動換成新版。只換單字檔不用執行。
