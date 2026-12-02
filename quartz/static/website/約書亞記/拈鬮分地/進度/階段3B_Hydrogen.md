# 階段 3B 實作與全站驗收回報（Hydrogen）

## 完成摘要

1. **整理區（[`src/ui/Archive.ts`](src/ui/Archive.ts)）**
   - **名冊（`#archive-directory`）**：改由 `SPEC_PLACES` 動態讀入全部 **443** 筆地名與自然地理，支援地名、異名（`aliases`）、所屬支派／類別、經節（`allRefs`）與備註搜尋；右側依 `getPlaceCertainty()` 顯示「位置較確定／大概在這一帶／可能有好幾說／還找不到」。同名不同支派（如兩座「迦特臨門」）各自成列；表格包於可捲動容器（`.jld-table-wrap--scroll`），點擊任一筆開下方 Peek 小卡而不跳頁，按「到地圖看」才捲回地圖並顯示「↑ 回到剛才讀的地方」。
   - **各支派城邑清單（`#archive-cities`）**：依 `CITY_GROUPS` 原序按支派分群；經文自報總數（`statedCountValue`）與逐名列出座數不符時直接標示差異並提供前往 `#problem-city-counts` 的連結；已定位城邑可點擊開 Peek。
   - **利未 48 城與代上 6 對照表（`#archive-levite`）**：表格上方接入 `CONTENT['levite-table-intro']` 摘要卡片與知識庫條目連結；48 列保留「對應不確定／代上6 沒有列」徽章，其中 18 筆「對應不確定」列皆可用 `<details class="jld-lev-expand">` 展開看《書21》／《代上6》原文經節與對讀依據（`m.basis`），西布倫組四城與雅雜並附連至 `#problem-chronicles-levites`。
   - **疆界與地名難題（`#archive-problems`）**：接齊全部 7 張 `problem-*` 卡片（`id="problem-..."`）與知識庫條目外連（6 題存在於 `entries.json`；`problem-city-counts` 依無對應條目而不顯示連結）。
   - **關於這張地圖（`#archive-about`／`#about`）**：接入 `CONTENT['about']`（含經文、四套註釋、STEP Bible、OpenBible、Pleiades、From Villages to Empires、Terrain Tiles、Natural Earth、ESA WorldCover、NASA、信望愛地圖署名）及「查看重建版本與資料來源」按鈕。

2. **新手教學（[`src/ui/Coach.ts`](src/ui/Coach.ts)、[`src/ui/Cards.ts`](src/ui/Cards.ts)）**
   - `Coach.ts` 改從 `CONTENT['tutorial'].paragraphs[0..8]` 讀取 9 步提示語、回應語與 3 段小結。
   - 修正 `Cards.ts` 工作台「土地怎麼分」分頁的城邑卡片，補上 `details[data-layer="voices"]`（「各家怎麼說」）與摺疊外可見的「看加拿河界段」按鈕，使第 2、第 3 步高亮與完成偵測一致。
   - 修正 `Coach.ts` 第 8 步開啟版本來源視窗並關閉後的完成判定（`visitedVersionInStep8`），避免關閉彈窗後無法按「下一步」。
   - 第 9 步當名冊搜尋框 `#jld-archive-search` 在視窗外時，跳轉按鈕顯示「↓ 捲到名冊」並在跳轉後聚焦搜尋框。

3. **〈關於〉圖面主張與「另一說」實測（[`src/map/MapView.ts`](src/map/MapView.ts)）**
   - 修正工作台選中 `place-debir`（底璧）及其餘具 `alternatives` 座標之 `multi` 城時，`renderWorkbench()` 直接依安全碰撞檢測（`canPlaceAlt`，避開自身核心圈與其他標籤）繪製虛線「另一說」圓圈與連接線；於全圖縮放下實測開啟 `#place-debir` 可見 `另一說：Tell Beit Mirsim` 標記與虛線。
   - 相鄰群聚城點光暈以徑向漸層疊於獨立群組內，呈現連續無硬邊分布。

4. **深色模式（[`src/ui/store.ts`](src/ui/store.ts)、[`src/ui/TopBar.ts`](src/ui/TopBar.ts)、[`src/map/MapView.ts`](src/map/MapView.ts)、[`src/map/symbols.ts`](src/map/symbols.ts)、[`src/styles/map.css`](src/styles/map.css)、[`src/styles/ui.css`](src/styles/ui.css)）**
   - 頂列與抽屜雙向切換深色／淺色，並以 `try/catch` 寫入 `localStorage`（`jld-theme`）。
   - `MapView` 依主題即時切換內嵌之 `public/relief/relief-light.webp` 與 `public/relief/relief-dark.webp`，水域多邊形改以 `.jld-water-poly` 套用深色模式填色；`symbols.ts`（會幕、勘地人員、候補點與未得之城標記）與 `.jld-btn--primary`、`.jld-caution-banner`、`.jld-badge-pill.is-uncertain` 等全數切換為高對比深色語意色票。

5. **知識庫連結、直達 Hash 與鍵盤／報讀（[`src/ui/data.ts`](src/ui/data.ts)、[`src/ui/PeekReturn.ts`](src/ui/PeekReturn.ts)、[`src/ui/Workbench.ts`](src/ui/Workbench.ts)、[`src/main.ts`](src/main.ts)）**
   - `data.ts` 接入 `src/data/entries.json`（271 筆）並提供 `entryUrlForId()`（支援 `VITE_WIKI_BASE`）。
   - `main.ts` 補齊 `#scene-N`、`#tab-*`、`#place-<id>`、`#tribe-<id>`／`#allot-*`、`#lot-N`、`#problem-<id>`、`#about`／`#archive-*` 之載入與 `hashchange` 定位。
   - `Workbench.ts` 搜尋清單新增 `ArrowDown`／`ArrowUp`／`Escape` 鍵盤操作，`map.css` 補上 SVG `tabindex` 元素 `:focus-visible` 高對比外框。

## 驗證結果

- `npm.cmd run verify`（`tsc --noEmit` 與 `vitest run`）：`tsc --noEmit` 通過；**7 個測試檔、45 項測試全部通過**（無跳過）。
- `node scripts/build-site.mjs`（透過 `npm.cmd run build` 執行 `vite build`）：成功產出完整單檔 `dist/index.html`（`1,736,567 bytes`；`gzip 816,111 bytes`）；`scripts/build-site.mjs` 原設 `< 1,500,000 bytes` 上限檢查回傳 exit code 1（因階段 3A+3B 納入 `public/relief/relief-dark.webp` 約 224.7 KB base64、`entries.json` 約 77.0 KB 與 10 張新增內容卡，超出工作範圍外之舊上限，已於 [`REQUESTS.md`](REQUESTS.md) 與下文列出）。
- `node tools/qa/fullsite-audit.mjs`（最後一次編輯後重跑，涵蓋 3 種視窗、123 張截圖）：
  - `mapOverlapPairs`: **0**
  - `tribeNameOverlapPairs`: **0**
  - `tribeNameCoveredPairs`: **0**
  - `selectedPlaceOverlapPairs`: **0**
  - `selectedPlaceCoveredPairs`: **0**
  - `panelOcclusions`: **0**
  - `panelCoversTribeNames`: **0**
  - `panelCoversSelectedPlaces`: **0**
  - `panelCoversSurveyors`: **0**
  - `wheelNoReaction`: **0**（15 次實測）
  - `ctrlWheelDriftOverHalfPixel`: **0**（3 次實測）
  - `naturalStyleVariations`: **0**
  - `consoleErrors`: **0**
  - `horizontalOverflowScreens`: **0**
  - `clippedTextElements`: **0**
  - `verseRepetitions`: **3**（沿自階段 2C `content.json` 第 2 幕既有資料，非介面重覆）
- 字碼損毀掃描（`???`／`\uFFFD`）：`src/`、`REQUESTS.md`、`index.html` 皆為 **0**。

## 階段 3B 驗證截圖（`tools/out/P3B/`）

- 桌機名冊搜尋「迦特臨門」與 Peek 小卡：[`01-dir-gathrimmon-desktop.png`](tools/out/P3B/01-dir-gathrimmon-desktop.png)
- 手機名冊搜尋「迦特臨門」（深色）：[`02-dir-gathrimmon-mobile.png`](tools/out/P3B/02-dir-gathrimmon-mobile.png)
- 利未 48 城對照表與展開之「對應不確定」列：[`03-levite-table.png`](tools/out/P3B/03-levite-table.png)
- 疆界與地名難題卡片：[`04-problem-card.png`](tools/out/P3B/04-problem-card.png)
- 關於這張地圖：[`05-about.png`](tools/out/P3B/05-about.png)
- 新手教學第 1 步：[`06-coach-step1.png`](tools/out/P3B/06-coach-step1.png)
- 新手教學第 9 步（含「↓ 捲到名冊」按鈕）：[`07-coach-step9.png`](tools/out/P3B/07-coach-step9.png)
- 深色模式第 2 幕（`relief-dark.webp`）：[`08-dark-scene02.png`](tools/out/P3B/08-dark-scene02.png)
- 深色模式「實際取得多少」＋「約書亞死後」對照：[`09-dark-tab-taken.png`](tools/out/P3B/09-dark-tab-taken.png)
- 底璧 `#place-debir` 點開顯示「另一說：Tell Beit Mirsim」：[`10-debir-alt-sites.png`](tools/out/P3B/10-debir-alt-sites.png)

## 留存協調／範圍外事項（不改動受限檔案）

- **`scripts/build-site.mjs` 單檔大小上限（1,500,000 bytes）**：現行單檔加入階段 3A 新增之 `relief-dark.webp`、`entries.json` 與內容卡後為 `1,736,567 bytes`（gzip 後僅 `816,111 bytes`）。`scripts/` 屬本次禁止修改範圍，建議後續由協調端評估放寬上限（例如 `2,000,000 bytes`）或重壓底圖 WebP。
- **利未 48 城其餘 13 筆「對應不確定」註釋書原句卡**：目前 18 筆「對應不確定」皆可展開看《書21》與《代上6》原文經節與 `m.basis`，西布倫組 4 城與雅雜另對應 `problem-chronicles-levites` 四家註釋原句；其餘 13 筆尚未在 `content.json` 建置個別註釋引文卡，已記於 [`REQUESTS.md`](REQUESTS.md)。

## C 修正

1. **套用 `spec/ui-copy.yaml` 全數 50 條介面字與額外清理**
   - 已逐字套用 44 條介面元件置換（涵蓋 [Archive.ts](src/ui/Archive.ts)、[Cards.ts](src/ui/Cards.ts)、[MapView.ts](src/map/MapView.ts)、[StoryController.ts](src/story/StoryController.ts)、[scenes.ts](src/story/scenes.ts)、[TopBar.ts](src/ui/TopBar.ts)、[VersionModal.ts](src/ui/VersionModal.ts)、[Workbench.ts](src/ui/Workbench.ts)、[data.ts](src/ui/data.ts)、[main.ts](src/main.ts)、[Coach.ts](src/ui/Coach.ts)）。
   - 不改動 `spec/samples.json`，於 [data.ts](src/ui/data.ts) 新增 `leviteBasisText()` 執行期對照表，將 `samples.json` 的 6 條 `basis` 原字串轉換後顯示於 [Archive.ts](src/ui/Archive.ts) 利未城對照表與 [Cards.ts](src/ui/Cards.ts) 城卡（實測四種狀態皆已顯示新字且無舊字殘留）。
   - **清單外掃描一併清理項目**（掃描全站 `.ts`／`.html` 無同類生硬字殘留）：
     - [src/main.ts](src/main.ts)：Hash 路由 `seg-kanah` 宣告文字 `加拿河界段` → `加拿河的界線`。
     - [src/ui/store.ts](src/ui/store.ts)：`selectSegment` 報讀文字 `已選取界段：` → `已選取界線：`。
     - [src/story/scenes.ts](src/story/scenes.ts)：第 20 幕 `nextHint` `結語・進入工作台（書21:43–45）` → `結語・全地賜給以色列人（書21:43–45）`；第 21 幕 `nextHint` `進入下方地圖工作台` → `進入下方互動地圖`。
     - [src/ui/TopBar.ts](src/ui/TopBar.ts)：抽屜群組標題 `地圖工作台` → `互動地圖`；連結 `利未城與代上 6 對照表` → `利未四十八城與代上 6 對照`。
     - [src/ui/Workbench.ts](src/ui/Workbench.ts)：分頁列 `aria-label` `工作台主題` → `地圖分頁`、區塊 `aria-label` `地圖工作台` → `互動地圖`；自然地形搜尋副標 `地形／水系` → `自然地形`；快捷鈕與提示字 `西緬城群` → `西緬的城邑`、`加拿河界段` → `加拿河的界線`。
     - [src/ui/Cards.ts](src/ui/Cards.ts)：西緬卡標題 `西緬城群` → `西緬的城邑`；`DRAWING_DISPLAY` 保留兼容鍵並補齊 `河谷的兩種走法`。
     - [src/ui/Archive.ts](src/ui/Archive.ts)：展開列標籤 `對讀依據：` → `依據：`；難題卡下方 `逐名列出則是` 配合清單改為 `名單上列了`；連結鈕 `看知識庫對照表條目 ↗` → `看知識庫條目 ↗`。

2. **新手教學面板防遮擋（[Coach.ts](src/ui/Coach.ts)、[ui.css](src/styles/ui.css)）**
   - 嚴格保持桌機／橫式停靠左欄、手機直式停靠下方，絕不跨入 `.jld-map-frame` 遮住地圖（硬性避開所有可見 `.jld-map-frame`）。
   - 新增 `.is-below-tabs`（避開上方 `.jld-tabs`、搜尋框與底部 `.jld-archive-nav a` 按鈕）與 `.is-compact` 收小樣式，並監聽頁面與內層 `.jld-workbench-panel` 捲動（`capture: true`）及 `resize`，即時計算最佳不重疊位置，確保目標操作元件完整可見（實測第 1 步與第 9 步切換為 `is-below-tabs`，`overlapsTarget: false`、`overlapsArchiveNavBtn: false`）。

3. **階段 3C 驗證與重拍結果**
   - `npm.cmd run content`：通過（`content.json：70 張卡。`）。
   - `npm.cmd run build`：通過（exit code **0**；`tsc --noEmit` 通過、Vitest **7 檔 / 45 項全數通過**；單檔 `dist/index.html` 為 `1,739,388 bytes`，`gzip 816,915 bytes`）。
   - `node tools/qa/fullsite-audit.mjs`（最後一次編輯後重跑，123 張截圖 / 3 種視窗）：`mapOverlapPairs`、`tribeNameOverlapPairs`、`tribeNameCoveredPairs`、`selectedPlaceOverlapPairs`、`selectedPlaceCoveredPairs`、`panelOcclusions`、`panelCoversTribeNames`、`panelCoversSelectedPlaces`、`panelCoversSurveyors`、`wheelNoReaction`（15 次）、`ctrlWheelDriftOverHalfPixel`（3 次）、`naturalStyleVariations`、`consoleErrors`、`horizontalOverflowScreens`、`clippedTextElements` 全數為 **0**（`verseRepetitions`: 3）。
   - `tools/out/P3B/` 已依最新建置重拍全部 10 張並逐張目視核對無誤。
