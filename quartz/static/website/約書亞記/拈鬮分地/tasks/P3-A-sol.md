# 階段 3（A）：Codex Sol — 條目連結、單檔瘦身、README

你是 Codex（gpt-6.2-sol）。工作目錄是本站。先讀 `GOAL.md` 第 4、5、9、10 節與 `進度.md`。

## 範圍

只寫 `scripts/`、`src/data/*.json`（產生物）、`package.json`、`README.md`、`素材來源.md`、`進度/階段3A_Sol.md`；可以刪除本站裡**確定沒有被任何程式引用**的舊產物（`public/relief/relief-v0.*`、`src/data/geometry-v0.json`、`src/data/examples.json` 等），刪之前用搜尋確認沒有引用，並寫進回報。不改 `src/` 底下的 .ts（那是 Hydrogen 的）。不要 git 寫入。

## 要做的

1. **知識庫條目連結** `src/data/entries.json`：地名（`spec/places.yaml` 的 `entry`）與卡片（`content/` 的 id，例如插曲 `episode-caleb` → 〈迦勒求得希伯崙〉、`taken-summary` → 〈未得之地〉、支派卡 → 各支派條目、利未城 → 〈利未人的四十八座城〉）對應到 `link_folder/<類型>/<條目>.md`。**每一筆都要確認檔案真的存在**，不存在就不放。網址格式：`https://andyjr5566.github.io/Bible_wiki_zh_website/link_folder/<類型>/<條目>`，前端可用 `VITE_WIKI_BASE` 覆寫。加一道閘門（vault 內檢查檔案存在、沒有 `obsidian://`；vault 外略過）。
2. **單檔瘦身**：現在 `dist/index.html` 約 2.25 MB。目標 1.5 MB 以下。做法：座標小數取 4 位、河線與界線再簡化（容差 30–50 公尺）、去掉前端用不到的欄位、重複的資料只留一份。**所有幾何閘門仍要通過**（以河為界的段落離河線 ≤ 300 公尺、斷口保留、不落水、不越過約但河）。回報前後大小。
3. **`README.md`**：怎麼建置、頁面有哪些、資料與出處、地圖怎麼重建（本站經文重建圖第 1 版）、直達網址、閘門列表。寫給接手的人看，可以有檔名。
4. **`素材來源.md`**：每一份外部資料的網址、版本或日期、授權、取了哪一部分、本站怎麼改動（CC BY 要標明「有改動」）。
5. 回報寫到 `進度/階段3A_Sol.md`。
