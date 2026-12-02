# 階段 4：Codex Luna — 發布前的建置與瀏覽器檢查

你是 Codex（gpt-6-luna）。照清單做，只量數字與截圖，不改網站程式、資料、文字。只寫 `tools/out/P4/`、`進度/階段4_Luna.md`。PowerShell 跑 npm；Chrome user-data-dir 前綴 `jld-shoot-`，只關自己開的。

1. **vault 外建置**：把本站（不含 `node_modules`、`dist`、`collect/terrain-tiles`、`tools/out`）複製到你自己的暫存資料夾，在那裡 `npm ci && npm run build`。記錄：成功與否、測試通過與略過的數量（需要 vault 的檢查應自動略過）、`dist/index.html` 大小。
2. **離線開啟**：用 `file://` 開暫存資料夾建出的 `dist/index.html`，記錄主控台錯誤數、有沒有任何網路請求（本機檔案、外部網址；Google Fonts 例外要列出）。
3. **直達網址**：逐一打開 `#scene-1`、`#scene-10`、`#scene-21`、`#tab-split`、`#tab-live`、`#tab-taken`、`#place-gezer`、`#tribe-allot-ephraim`（若格式不同照 `src/main.ts`）、`#lot-3`、`#problem-shihor`、`#about`，各截一張桌機圖，記錄是否定位到正確位置。
4. **暗色模式**：開關切換後重新整理，設定是否保留；`localStorage` 不能用時（例如無痕模式下拋錯）頁面是否仍正常。
5. **動態關閉**：關掉動態後開場第 7–10 幕各截一張，確認是靜止畫面且文字照常。
6. **鍵盤**：只用 Tab／Enter 能不能從頂列走到地圖上的城並選取，記錄需要按幾次、焦點是否看得見（截圖）。
7. 重跑 `tools/qa/fullsite-audit.mjs`，貼上總數。
8. 回報寫到 `進度/階段4_Luna.md`：每一項的結果與截圖檔名，只列事實。
