# Hamster Kitchen｜倉鼠幸福小廚房

3D 微縮模型風格的料理遊戲：打開冰箱拿食材、洗、切、攪拌、開火、調味、裝盤，再端給倉鼠客人。
可以照食譜學、可以自由亂煮，也可以經營和布置自己的小餐廳。

- 平板橫著拿最好玩（iPad、三星平板）。手機直著拿、橫著拿也能從頭玩到尾，電腦用滑鼠或鍵盤。
- 沒有廣告、沒有付費、沒有抽卡、沒有倒數扣分；煮壞了也能端出去。
- 不用帳號，不會連到任何外部網站。存檔只在這台裝置的瀏覽器裡。

![標題](docs/images/01-title.jpg)

| | |
|---|---|
| ![廚房](docs/images/02-kitchen.jpg) | ![冰箱](docs/images/03-fridge.jpg) |
| ![切菜](docs/images/04-chop.jpg) | ![炒飯](docs/images/05-stove.jpg) |
| ![裝盤](docs/images/06-plate.jpg) | ![營業](docs/images/07-restaurant.jpg) |
| ![試吃](docs/images/08-taste.jpg) | ![食譜書](docs/images/09-recipes.jpg) |
| ![圖鑑](docs/images/10-dex.jpg) | ![布置](docs/images/11-decorate.jpg) |

手機直著拿：訂單和步驟卡排在托盤上面，鏡頭會自己避開，不會擋住食材。

![手機直拿](docs/images/13-phone.jpg)

- 功能、41 道食譜、客人和家具清單：[docs/FEATURES.md](docs/FEATURES.md)
- 測試結果、已知限制、下一版建議：[docs/TESTING.md](docs/TESTING.md)
- 程式架構、怎麼加食譜、放進別的網站：[docs/DEVELOPING.md](docs/DEVELOPING.md)

## 馬上玩

最簡單：用瀏覽器打開 **`dist/hamster-kitchen-standalone.html`**。整個遊戲都在這一個檔案裡，不用安裝，也不用網路。

平板建議用網址玩（見下面「放上網路」）。直接在平板的「檔案」App 裡點開單一檔案時，有些瀏覽器不會記住存檔。

## 怎麼操作

| 想做的事 | 平板／手機 | 電腦 |
|---|---|---|
| 走路 | 左下搖桿，或點地板 | WASD／方向鍵，或點地板 |
| 轉視角、拉近拉遠 | 拖曳畫面、兩指開合 | 拖曳、滾輪 |
| 使用料理檯 | 點冰箱、砧板、爐臺…… | 相同；靠近時按空白鍵或 E |
| 拿食材 | 點架上的東西，會放到下面托盤。也可以直接點步驟卡上的食材 | 相同 |
| 料理時移動畫面 | 冰箱、儲藏櫃按住拖曳；其他料理檯用兩指移動、放大。按「回正」恢復 | 滾輪放大 |
| 步驟卡太大 | 按右上角的「－」縮小，再點一下打開 | 相同 |
| 放食材 | 點托盤，或直接拖到鍋子、碗裡 | 相同 |
| 洗 | 在食材上搓一搓 | 拖曳 |
| 切 | 手指往下劃；「轉個方向」再切就變成丁 | 拖曳 |
| 攪拌、揉麵 | 畫圈圈；揉麵往前推 | 拖曳 |
| 翻面 | 在食物上往上快速一滑 | 相同，或按「翻面」 |
| 調火力 | 轉左下的旋鈕，或按＋－ | 相同 |
| 調味 | 選瓶子，按住搖一搖／倒 | 相同 |
| 暫停 | 右上角 | Esc |

**看熟度靠眼睛和耳朵**：顏色變化、滋滋聲、冒煙、泡泡。上方小木牌會說出現在的樣子，不顯示進度條。

第一次玩建議：開始做菜 → 照著左上角的步驟卡煎一顆荷包蛋 → 回廚房按「開店營業」。

### 設定（右上角暫停 → 設定）

- **慢慢煮**：鍋子和烤箱慢一點，比較不會焦。
- **畫質**：自動／順暢／標準／精緻。覺得卡就選「順暢」。
- **英文名稱**：料理和食材旁邊多顯示英文，不會有考試。
- **慣用手**：左撇子可以把搖桿和旋鈕換邊。
- **全螢幕**、音樂、音效、小提示、震動。
- **備份和搬家**：產生「存檔碼」，貼到另一台裝置就能接著玩（相簿照片不會跟著搬）。
- **重新開始**：要確認兩次才會清掉。

## 存檔放在哪裡

瀏覽器的 localStorage，key 都以 `hamsterKitchen.` 開頭，不會和同一個網站的其他遊戲混在一起。

- 自動存檔，隨時可以關掉。離開多久都不會有懲罰。
- 清除瀏覽器資料、換裝置、用無痕模式，都看不到原本的進度。重要的進度請先產生存檔碼。
- iPad 的 Safari 可能會清掉很久沒開的網站資料。用「加入主畫面」打開比較不會被清掉。

## 放上網路

遊戲只有靜態檔案，全部在 `dist/`，用的都是相對路徑，放在哪個資料夾都能跑。

**Cloudflare Workers**（設定在 `wrangler.jsonc`，只有靜態檔案，不用付費功能）：

```bash
cd hamster-kitchen
npm install
npx wrangler login      # 第一次：用自己的 Cloudflare 帳號登入
npm run deploy          # 打包後發布，會顯示 https://hamster-kitchen.你的帳號.workers.dev
```

**Cloudflare Pages（拖拉上傳）**：後台 Workers & Pages → Create → Pages → Upload assets → 把 `dist` 資料夾拖進去。

**其他地方**：把 `dist/` 裡的檔案整包複製過去就可以。

`dist/_headers` 會請搜尋引擎不要收錄（試玩階段用）。要正式公開時刪掉 `public/_headers` 裡的 `X-Robots-Tag` 那一行再打包。

## 改程式

```bash
npm install
npm run dev      # 打包並開啟 http://localhost:8123
npm run build    # 產生 dist/
npm test         # 規則測試＋真的瀏覽器從頭玩一遍（需要 Playwright 和 Chromium）
```

## 授權

- 3D 模型、倉鼠、圖示、貼圖、音樂、音效：全部由這個專案的程式即時產生，沒有使用別人的素材。
- [Three.js](https://threejs.org/) 0.179（MIT）。
- 字型 [jf 粉圓](https://github.com/justfont/open-huninn-font)（SIL Open Font License 1.1，授權全文在 `assets/OFL-Huninn.txt`），只收進遊戲用到的字。
