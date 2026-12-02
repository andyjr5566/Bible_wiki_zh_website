# 階段 4（G）：Codex Sol — 刪掉不再使用的檔案

你是 Codex（gpt-6.2-sol）。工作目錄是本站。使用者要求：刪掉沒有再用的檔案。

## 規則

- **要留**：重出現行資料所需的一切（`npm run verses / content / entries / geometry / relief / hydro` 這些步驟真正會跑到的程式與輸入）、建置與測試、`tools/qa/`、`tools/shoot.mjs`／`cdp.mjs`、型別宣告（`*.d.ts`）、文件與紀錄（`Claude.md`、`GOAL.md`、`HANDOFF.md`、`位置考證.md`、`設計稿.md`、`素材來源.md`、`進度*`、`tasks/`、`討論/`、`audit/`、`示意稿/`、`evidence/` 的證據包與 `位置候選.json`）。
- **要刪**：前端與重出流程都不再用到的舊資料與舊程式。已知候選：
  - `src/data/examples.json`、`src/data/geometry-v0.json`：前端已不讀；`scripts/build-geometry-v1.mjs` 只用到其中幾塊（加拿河試算的 `robustness`、`old.unconquered`、`old.survey`）。把這幾塊搬到一個名字說得清楚的輸入檔（例如 `spec/` 底下），改程式改讀它，再刪兩個舊檔；`scripts/sync-example-places.mjs`、`scripts/build-examples.py` 與 `package.json` 的 `examples` 指令若只為了舊檔存在，一起刪。
  - `scripts/build-geometry.py`、`content/_example.yaml`、`evidence/_check.py`、`scripts/review-city-evidence.py`、`REQUESTS.md` 等：逐一查有沒有被現行流程、測試或文件指示使用；只在一次性階段用過、現在不會再跑的才刪。判斷不了的列出來，不刪。
  - 其他你掃到的同類檔案，照同一標準。
- 刪之前用搜尋確認沒有任何引用（程式、`package.json`、測試、`index.html`、`vite.config.ts`）。
- **驗收**：重出 `geometry-v1.json` 後與現在的檔案逐位元組相同（或只差你說得清楚的欄位順序，最好完全相同）；`npm run build` 通過、測試數不少於現在（51）；`npm run content` 結果不變。

## 交件

回報寫到 `進度/階段4G_Sol清理.md`：刪了哪些檔（每個一句理由）、搬了什麼、哪些判斷不了而保留、驗收結果。範圍：本站內；不要 git 寫入。
