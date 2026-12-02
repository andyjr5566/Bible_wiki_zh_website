# 階段 1（B）：Codex Sol — 文字轉檔與閘門、暫用幾何、三個實例的位置

你是 Codex（gpt-6.2-sol）。工作目錄是本站。先讀 `進度.md`（總監驗收）、你自己的 `進度/階段1_Sol.md`、Astra 的 `src/data/types.ts`、`spec/content-format.md`、`spec/samples.json`、`spec/boundaries.yaml`，以及 `設計稿.md` 第 4.2 節（21 人的 `SURVEY_SPOTS`）。

## 範圍

- 你只寫 `scripts/`、`src/data/*.json`（產生物）、`package.json`（加相依套件）、`README.md`、`素材來源.md`、`進度/階段1B_Sol.md`。
- Claude Sonnet 同時在寫 `content/*.yaml`；Gemini Hydrogen 稍後會依你產出的 JSON 做畫面。不要碰 `content/`、`src/` 底下的 .ts、`spec/`、`evidence/`、`設計稿.md`。
- 規則同前：npm 在 PowerShell 跑；中文用檔案編輯工具寫；交件前掃 `???`；不要 git 寫入。

## 交付

1. **`scripts/build-content.mjs` → `src/data/content.json`**：讀 `content/*.yaml`（底線開頭的檔略過），照 `spec/content-format.md` 轉成 JSON，以 `id` 為鍵。Sonnet 還在寫，做成可重跑；`npm run content` 指令。
2. **文字閘門 `scripts/content.test.ts`**（加入 `npm test`）：
   - vault 內：每個 `quote` 必須是 `file` 第 `line` 行的連續原字串；`source: GT` 的 `subsource` 必須等於同一段段末的署名（同一段＝到下一個空行或下一個【】／●標題為止；無署名必須是 `null`）；`evidenceIds` 都要在 `spec/samples.json` 的 evidence 或 `evidence/*.md` 的四級標題裡找得到；英文來源要有 `translation`、中文來源不可有。
   - 任何地方：`text` 片段裡不可出現「」（逐字引文必須放 `quote`）；不可出現內部字眼（json、yaml、證據包、佔位、資料尚未、已核對、TODO）。
   - vault 外略過需要原檔的項目。
3. **暫用幾何 `src/data/geometry-v0.json`**：把 `示意稿/scripts/scenes.py` 裡的手畫示意資料（`T`、`CLUSTERS`、`UNCONQ`、`PLACES`、`LEVITE`、`RIVERS`）轉成下面的格式。這是階段 1 樣張用的**示意版**，階段 2 會被正式重建取代。
   ```
   {
     "version": "v0-schematic",
     "tribes": { "<allot-id>": { "name": "猶大", "kind": "polygon" | "cluster",
                 "ring": [[lon,lat],...], "points": [[lon,lat],...], "label": [lon,lat] } },
     "unconquered": [ { "id": "...", "name": "...", "ring": [[lon,lat],...], "label": [lon,lat], "ref": "書13:2" } ],
     "places": { "<place-id>": { "name": "基色", "lon": 0, "lat": 0 } },
     "levite": [ { "grantId": "...", "name": "...", "clan": "亞倫子孫", "refuge": false, "lon": null, "lat": null } ],
     "rivers": [ { "name": "約但河", "line": [[lon,lat],...] } ],
     "survey": [[lon,lat], ... 21 個，取自 設計稿.md 4.2 的 SURVEY_SPOTS]
   }
   ```
   支派 id 用 `spec/samples.json` 的 `allotments[].id`（例如 `allot-judah`）；利未城的 `grantId`、`clan` 用 `leviteCities`；地名 id 用 Astra 的 `place-*` 命名。示意資料裡沒有座標的利未城，`lon`／`lat` 填 `null`。
4. **三個實例的位置 `src/data/examples.json`**：依 `spec/boundaries.yaml`：
   - 每個地名用 STEP 英文名＋經節，對到 `src/data/ob-candidates.json` 的候選；位置照 `Claude.md` 5.2（可信候選跨距 ≤ 25 公里才取分數加權中間值；> 25 公里不取中點，只放分數最高或規格指定的一說，其他列為替代）；對不到就標「找不到」，不要猜。
   - 加拿河：試算谷線。用 AWS Terrain Tiles 的高程（Terrarium 解碼；zoom 9 太粗，加拿河一帶另外下載 zoom 12 的瓦片到 `collect/terrain-tiles/`），在局部投影裡算流向與匯流量，在兩端點之間做受限的最低成本路徑；換兩組合理參數各算一次，若結果跳到別的谷，那一段標為「改畫虛線」。輸出每一段的線、方法、參數與穩健性結果。
   - 西緬：十三城與四城的定位結果（點）；不要產生外框。
   - 底璧：各候選的位置、分數與來源，以及依規格選用的一說。
   - 在 `進度/階段1B_Sol.md` 裡寫一節「對位報告」：每個地名對到哪一筆、為什麼、有疑問的列出來給總監裁決。
5. **回報**寫到 `進度/階段1B_Sol.md`（格式照 `GOAL.md` 第 11 節）。
