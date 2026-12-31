# 測試站（Cloudflare Pages）

**這個資料夾和 `_headers`、`404.html`、每個網頁裡標著「測試站專用」的兩行，只存在 `preview` 分支，絕對不可以合併到 `main`。**

- 測試站網址：見 `version.json` 旁的說明或老師提供的書籤（Cloudflare Pages 專案 `english-hub-preview`）
- Cloudflare Pages 只發布 `preview` 分支（其他分支不發布）；GitHub Pages 正式網站只發布 `main`，兩邊互不影響
- 測試站是另一個網域，瀏覽器的學習紀錄和正式網站自動分開
- 805 虛擬教室（classroom805.html）沒有加標籤，內容和測試分支完全相同

## 更新測試站

```bash
git checkout preview && git pull
python3 _preview/build.py <測試分支> "<階段文字>"   # 例："階段 1"、"階段 2"
git push -f origin preview
```

推送後 Cloudflare 會在 1～2 分鐘內自動更新，網址不變。網頁左下角的標籤會顯示「測試站 PREVIEW｜階段｜commit 短碼」，`/_preview/version.json` 有完整資訊。

## 退回上一版

- Cloudflare 後台 → 這個 Pages 專案 → 部署 → 找到上一版 →「回復」；或
- 用上一個測試版本重新執行 build.py 再推送。

## 標籤

- 左下角、10px、半透明，`pointer-events: none`（點擊直接穿過，不會擋到任何按鈕）
- 會考單字本的「存不進去」提示、課堂模式標籤也在下方；標籤很小，不擋操作
