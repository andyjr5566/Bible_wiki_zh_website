# 階段 3（B）：Gemini Hydrogen — 整理區、新手教學、暗色、直達連結、無障礙

你是 Gemini Hydrogen。工作目錄是本站。先讀 `GOAL.md` 第 5、8（階段 3）節、`設計稿.md`（第 3、6、7、10 節）、`進度.md`、`進度/階段3A_Sonnet.md`、`進度/階段3A_Sol.md`。先跑 `npm run content`。

## 要做的

1. **整理區**（頁面最下面，`Claude.md` 4.1 第 4 項）：
   - **名冊**：`spec/places.yaml` 全部 443 個地名都可以搜尋（名稱、別名、支派、經節）；每筆顯示屬於哪個支派、經節、位置（三種確定程度，或「還找不到」）；能定位的點一下到地圖看（開小卡，按「到地圖看」才捲，留「回到剛才讀的地方」）。同名不同地分開列。
   - **各支派城邑清單**：照 `spec/lists/cities.yaml` 經文次序；經文寫的總數與列出的數目不同時照列。
   - **利未城對照表**：書21 的四十八城與代上6 對照（資料在 `spec/samples.json` 的 `leviteCities[].chronicles`），上方放 `content/levite-table-intro`；「對應不確定」照寫並可展開各家原句。
   - **疆界與地名難題**：`content/problem-*` 七張卡。
   - **關於這張地圖**：`content/about`。
2. **新手教學**：照 `content/tutorial`（三段九步）。每一步先請讀者做事，偵測到讀者真的做了才說明；不替讀者捲動。**介面名稱要和教學文字一致**（搜尋框、各家怎麼說、人怎麼住、哥轄其餘的子孫、實際取得多少、約書亞死後（士師記第1章）、捲到名冊、到地圖看）；如果介面上的名稱不同，改介面或在 `REQUESTS.md` 列出要改的教學句子。
3. **〈關於〉裡描述的功能都要真的做到**：「點開那座城，地圖會用淡淡的圓標出另一說的位置」「相鄰的光暈連成一片」。做不到就列在 `REQUESTS.md`。
4. **暗色模式**：頂列加開關（記在 localStorage，讀寫包 try/catch），用 `public/relief/relief-dark.webp` 與設計稿的暗色色票；所有文字對比照設計稿。
5. **知識庫條目連結**：用 Sol 做的 `src/data/entries.json`，卡片最後放「查看完整條目（另開網頁）」；網址前綴可用 `VITE_WIKI_BASE` 覆寫。
6. **直達網址**完整：`#scene-N`、`#tab-split`／`#tab-live`／`#tab-taken`、`#place-<id>`、`#tribe-<id>`、`#lot-N`、`#problem-<id>`、`#about`。打開時定位一次；其他時候不自動捲頁。
7. **鍵盤與讀屏**：地圖上的城與界段能用 Tab 到並以 Enter 選取（或提供等效的清單操作）；焦點樣式清楚；`aria-live` 只在需要時播報。
8. **維持全站檢查歸零**：做完跑 `tools/qa/fullsite-audit.mjs`，所有類別維持 0（新加的整理區畫面若有新的重疊或遮蓋也要修）。

## 範圍與交件

範圍同前（`index.html`、`src/main.ts`、`src/map/`、`src/story/`、`src/ui/`、`src/styles/`、`REQUESTS.md`、`tools/out/P3B/`、你的回報）。不改資料、文字、`tools/qa/`。

截圖到 `tools/out/P3B/`：桌機與手機的名冊（搜尋「迦特臨門」）、利未城對照表、一張難題卡、〈關於〉、新手教學第一步與最後一步、暗色模式的第 2 幕與實際取得多少。回報寫到 `進度/階段3B_Hydrogen.md`，附全站檢查數字。
