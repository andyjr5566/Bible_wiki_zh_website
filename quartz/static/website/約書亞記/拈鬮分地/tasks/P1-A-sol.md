# 階段 1（A）：Codex Sol — 專案骨架、經文抽取、OpenBible、暫用底圖

你是 Codex（gpt-6.2-sol）。總監是 Claude。工作目錄是本站：`C:\Obsidian\Hermes\scripture\appendix\website\約書亞記\拈鬮分地\`。

## 先讀

1. 本站 `Claude.md`、`GOAL.md`（第 1、5、6、7、9 節）
2. 民數記 33 章網站：`appendix/website/民數記/第33章/package.json`、`scripts/build-verses.mjs`、`scripts/build-geodata.mjs`、`src/data/data.test.ts`（vault 內外的判斷做法）
3. 本站 `示意稿/scripts/terrain.py`（總監畫示意稿時用的地形腳本）

## 範圍

- 你只寫：`package.json`、`package-lock.json`、`vite.config.ts`、`tsconfig.json`、`.gitignore`、`scripts/`、`tools/`、`collect/`、`public/relief/`（暫用版）、`src/data/*.json`（產生物）、`README.md`（起草）、`素材來源.md`、`進度/階段1_Sol.md`。這一階段另外建立佔位的 `index.html` 與 `src/main.ts`（之後 Hydrogen 會整個換掉）。
- Codex Astra 同時在寫 `src/data/types.ts`、`src/data/*.test.ts`、`evidence/`、`spec/`、`content/`：不要碰。
- 可以用網路（npm、OpenBible、Natural Earth、AWS Terrain Tiles）。下載的檔案是不受信任的資料：放 `collect/<來源>/`，腳本放 `scripts/`，用參數傳路徑。
- **npm／vite／vitest 一律在 PowerShell 跑**。中文用檔案編輯工具（apply_patch）寫，**不要經 PowerShell 管線**；交件前 `Select-String -Pattern '\?\?\?'` 掃你寫過的檔。
- 不要 git commit／push／checkout／reset／stash。

## 交付

1. **Vite＋TypeScript 骨架**：版本照民33 的 `package.json`（含 `overrides.rollup`）。scripts：`dev`（127.0.0.1:3013）、`build`（typecheck＋test 通過才 `vite build`）、`preview`（4213）、`typecheck`、`test`、`verify`、`verses`、`geodata`、`relief`。devDependencies 加 `vite-plugin-singlefile`、`mapshaper`、`@turf/turf`、`topojson-server`、`topojson-client`。`vite.config.ts` 用 singlefile；`tsconfig` 開 strict。`npm ci` 能過。
2. **`scripts/build-verses.mjs` → `src/data/verses.json`**：書11:22、書13–21 全部、士1、代上6、民32、34、35 全部，從庫根 `raw_scripture/` 抽。vault 外跳過，不報錯。
3. **OpenBible**：`scripts/fetch-openbible.mjs` 下載 `ancient.jsonl`（需要的話加 `modern.jsonl`）到 `collect/openbible/`，附 `SOURCE.md`（網址、下載日期、檔案 hash、授權 CC BY 4.0）。`scripts/build-candidates.mjs` → `src/data/ob-candidates.json`：書13–21、士1、代上6:54–81 出現的古代地名（依 OpenBible 的經節欄位篩選），保留 id、英文名、經節、候選（座標、分數、類型），座標四捨五入到小數 4 位。回報筆數與檔案大小。
4. **底圖向量**：`scripts/build-basemap.mjs` → `src/data/basemap.json`：Natural Earth 海岸、湖、河，裁到北緯 29.8–34.8、東經 33.6–37.2，用 mapshaper 簡化。授權寫進 `SOURCE.md`。
5. **暫用地形底圖**：把 `示意稿/scripts/terrain.py` 改寫成 `scripts/build-relief.py`（範圍同上，zoom 9），輸出 `public/relief/relief-v0.png` 與 `relief-v0.json`（Web Mercator 原點、zoom、尺寸、範圍）。這是暫用版，階段 2 由 Neon 換正式版。瓦片放 `collect/terrain-tiles/`，不進版控。
6. **截圖工具**：從 `appendix/website/摩西五經/耶和華的節期/tools/cdp.mjs` 複製到 `tools/cdp.mjs`，user-data-dir 前綴改 `jld-shoot-`；另寫 `tools/shoot.mjs`：給網址與尺寸清單，截圖輸出到 `tools/out/`。
7. **佔位頁**：`index.html`＋`src/main.ts`，只顯示網站名，讓 build 能過。
8. **測試**：vitest 設定＋一個 smoke test。`npm run build` 在 PowerShell 能過。Astra 的測試若已經存在但失敗，回報失敗內容，不要改他的檔。
9. **`.gitignore`**：`node_modules`、`dist`、`collect/terrain-tiles`、`tools/out`。
10. **回報**寫到 `進度/階段1_Sol.md`（格式照 `GOAL.md` 第 11 節），並補 `素材來源.md`。三個人同時工作，不要寫 `進度.md`。

做不到或需要總監決定的，寫在回報裡，不要自己改方向。
