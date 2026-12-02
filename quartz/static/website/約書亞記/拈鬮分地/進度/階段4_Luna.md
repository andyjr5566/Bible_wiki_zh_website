# 階段 4：Codex Luna — 發布前建置與瀏覽器檢查

日期：2026-12-02
瀏覽器視窗：桌機 1440×900
Chrome user-data-dir 前綴：`jld-shoot-`；本次啟動的 Chrome 均已關閉。

## 1. 建置

- 站外暫存副本：`npm ci` exit 0。`npm run build` exit 1；`typecheck` 通過。Vitest 在收集測試前失敗，訊息為 `Cannot read directory "../../../..": Access is denied`，並無法載入暫存副本的 `vite.config.ts`。測試收集 0、通過 0；略過數未產生，站外略過行為未能核實。
- P4 隔離副本：`npm ci` exit 0；`npm run build` exit 0。TypeScript errors 0；Vitest 7 個檔案、45 項通過、0 項略過。`dist/index.html` 為 1,739,388 bytes（gzip 816,915 bytes）。
- 全站稽核 JSON 的 `metadata.build` 仍記為 5 個測試檔、41 項測試及 2,233.19 kB；以上建置數字取自本次 `npm run build` 輸出。

## 2. file:// 載入

- `file://` 頁面載入完成，標題為「拈鬮分地」，主應用存在；首次載入主控台錯誤 0。
- 請求共 82 次：本機 HTML 1 次；Google Fonts 81 次（`fonts.googleapis.com` 1 次、`fonts.gstatic.com` 80 次）；其他外部網域 0 次；請求失敗 0 次。Google Fonts 回應狀態皆為 200。
- 截圖：`offline-file.png`。

## 3. 直達網址

| URL | 定位結果 | 桌機截圖 |
|---|---|---|
| `#scene-1` | 第 1 幕，目標上緣 y=56 px | `scene-1.png` |
| `#scene-10` | 第 10 幕，目標上緣 y=64 px | `scene-10.png` |
| `#scene-21` | 第 21 幕，目標上緣 y=64 px | `scene-21.png` |
| `#tab-split` | 地圖工作台；「土地怎麼分」作用中，y=56 px | `tab-split.png` |
| `#tab-live` | 地圖工作台；「人怎麼住」作用中，y=56 px | `tab-live.png` |
| `#tab-taken` | 地圖工作台；「實際取得多少」作用中，y=56 px | `tab-taken.png` |
| `#place-gezer` | 地圖工作台選中基色，y=56 px | `place-gezer.png` |
| `#tribe-allot-ephraim` | 地圖工作台選中以法蓮，y=56 px | `tribe-allot-ephraim.png` |
| `#lot-3` | 地圖工作台選中西布倫，y=56 px | `lot-3.png` |
| `#problem-shihor` | 難題整理區目標上緣 y=64 px | `problem-shihor.png` |
| `#about` | 關於區目標上緣 y=64 px | `about.png` |

總覽截圖：`direct-routes-contact.png`。

## 4. 暗色模式與 localStorage

- 可用儲存情況：淺色切換至深色；重新整理後仍為深色，`jld-theme` 值為 `dark`；主控台錯誤 0。截圖：`dark-mode-toggled.png`。
- 注入 `SecurityError` 讓 `localStorage` 無法讀寫：頁面載入、深淺色切換與重新整理均正常；重新整理後回到系統預設深色；主控台錯誤 0。截圖：`localstorage-disabled.png`。

## 5. 關閉動態

- 透過開關先切至「動態：開」，再切回「動態：關」；`data-motion=off`。
- 第 7–10 幕均有文字；每幕相隔 500 ms 的兩次畫面截取內容相同（4/4）。
- 截圖：`motion-off-scene-07.png`、`motion-off-scene-08.png`、`motion-off-scene-09.png`、`motion-off-scene-10.png`。

## 6. 鍵盤操作

- 從頁面起點按 Tab 208 次，到達地圖城點「基色」；其中第 3 次 Tab 到頂列第一個按鈕，從頂列起共 206 次 Tab。按 Enter 1 次選取基色。
- 城點取得焦點時 `:focus-visible=true`，外框 3 px。按 Enter 後地點選取成功，焦點回到 `body`。
- 截圖：`keyboard-map-city-focus.png`（按 Enter 前，焦點框可見）、`keyboard-map-city-selected.png`（按 Enter 後）。

## 7. `tools/qa/fullsite-audit.mjs` 總數

稽核輸出：`QA/qa-report.json`；123 張稽核截圖位於 `QA/desktop-1440x900/`、`QA/mobile-390x844/`、`QA/mobile-landscape-844x390/`。

| 量測 | 總數 |
|---|---:|
| 截圖 | 123 |
| 地圖文字／符號重疊配對 | 0 |
| 支派名重疊／被蓋 | 0／0 |
| 選取地點重疊／被蓋 | 0／0 |
| 面板遮擋地圖地物 | 0 |
| 經文／說明重複片段 | 3 |
| 一般滾輪量測／無反應 | 15／0 |
| Ctrl+滾輪量測／位移超過 0.5 px | 3／0 |
| 自然地物樣式差異 | 0 |
| 主控台錯誤 | 3 |
| 橫向溢出畫面 | 0 |
| 可見裁切文字元素 | 0 |
