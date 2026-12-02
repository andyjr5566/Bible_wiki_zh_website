# 階段 5C 回報（Hydrogen）：勘地人範圍、約旦河直條紋、支派疆界清楚度與第 20 幕捲底顯示

- 日期：2026-12-02
- 工作目錄：`C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地`
- 依據任務：[tasks/P5-C-hydrogen.md](../tasks/P5-C-hydrogen.md) 與兩張使用者實機截圖（`tools/out/P5C/user-1-surveyors-east.jpg`、`tools/out/P5C/user-2-band-no-borders.jpg`）

---

## 一、三項問題根因與全站同類修正明細

### 1. 第 6–9 幕勘地 21 人（書 18:2–9）越入河東或水域
- **根因**：
  1. `buildGatherTargets`（`src/map/MapView.ts`）原先將 5–6–5–5 聚集方陣向右偏移 `offsetXCss = 35..41 px`，手機全覽尺度下示羅東側約 27 CSS px 即為約旦河，直接把逾半勘地人推過河東進入迦得地業。
  2. `placeSurveyorNonOverlapping` 避讓半徑高達 `220 CSS px` 且未檢查水域（大海、基尼烈海、鹽海）、河東邊界或未分七支派範圍，導致部分勘地人被標籤推擠跨越約旦河（流便、迦得、河東瑪拿西）或落入地中海。
  3. 第 7 幕散開與第 9 幕回程內插 `lerp` 未約束在西岸乾地，橫式或窄版視窗偶有行進點觸及水域／河東；且第 9 幕起點未設停留緩衝，剛離開第 8 幕便立刻脫離七支派範圍。
- **修正**：
  - 在 [MapView.ts](src/map/MapView.ts) 新增幾何邊界檢核（共用單一來源 `BANK_CLIP_RINGS_CACHE`、`WATER_POLYS_SVG` 與七個尚未分得支派光暈遮罩 ＋ 上加利利西岸陸域）：`isPointWaterSvg`、`isDryWestBankSvg`、`isSurveyorSpreadAllowedSvg` 與 `clampToDryWestBankSvg`。
  - 調整 `buildGatherTargets` 為 `offsetXCss = -34 / -36 / -38`、`offsetYCss = 0`、`dx = 4.8..6.0`、`dy = 6.4..7.8`，讓 21 人緊密聚在示羅會幕（含第 9 幕發光外環 `r = 16.7 px`）左側的西岸乾地，既與示羅符號保持間隙不交疊，也與約旦河維持寬裕距離，並逐點經過 `clampToDryWestBankSvg`。
  - 擴充 `placeSurveyorNonOverlapping` 支援 `constraintFn` 與 `maxRing = 42..48`；優先在目標允許範圍內避讓，若被極端擠滿則只在目標允許範圍內放寬同伴或標籤間距，絕不將任何勘地人擠入河東、水域或已分得之猶大／以法蓮／河西瑪拿西境內。
  - 第 7 幕散開後段與第 9 幕回程（`p <= 0.08` 停駐示羅散開處、`p = 0.08..0.85` 平順回示羅）所有行進點均經過 `clampToDryWestBankSvg` ＋ `isDryWestBankSvg` 檢核。

### 2. 約旦河西側縱貫人工垂直色帶
- **根因**：
  - `RELIEF_META.image_bbox`（`public/relief/relief-v1.json`）的座標順序為 **`[minLon, minLat, maxLon, maxLat]`**（`[33.5989, 29.7989, 37.2011, 34.8003]`）。
  - `buildBankClipRings()`（`src/map/MapView.ts`）誤解包為 `[minLat, minLon, maxLat, maxLon]`，將 `maxLon` 讀成 `34.8003`、`minLat` 讀成 `33.5989`，造出自相交的「蝴蝶結」裁切路徑，沿 `x ≈ 1331.37` 在約旦河西側切出貫穿全圖的垂直色帶，同時使東西岸裁切錯亂。
- **修正**：
  - 更正 `buildBankClipRings()` 解包順序為 `const [minLon, minLat, maxLon, maxLat] = RELIEF_META.image_bbox;`。
  - 北端延約旦河上游與南端亞拉巴谷採斜向自然河谷延伸點，避免裁切路徑自身在北部或南部出現長距離人工正南北／正東西直線段。

### 3. 重建支派疆界深淺雙模式對比、第 20 幕捲底遺失利未 48 城、斷口端點標示與圖例說明
- **深淺主題與弱線條對比（全站同類一併修正）**：
  - [tokens.css](src/styles/tokens.css)：在 `:root[data-theme='dark']` 補齊 13 支派的高明度描邊變數 `--jld-t-*-stroke` 與 `--jld-neutral-stroke`，解決原先僅用淺底深色描邊（如 `#1d3d2b`、`#352759`）在深色地形底圖上幾乎隱形的問題。
  - [MapView.ts](src/map/MapView.ts)（`drawTribeTerritory`）與 [map.css](src/styles/map.css)：改為讀取主題變數 `var(--jld-t-${st.cssKey}-stroke, ${st.stroke})`，並於 `strokeOpacity >= 0.45` 時加繪細緻襯底外框 `.jld-boundary-casing`（使用 `--jld-halo`）。
  - 提高各場景邊界清晰度同時保持正確層次：第 17 幕早先六支派 `0.45 → 0.78`、第 18 幕 `0.45 → 0.85`、第 19 幕 `0.45 → 0.85`、第 20 幕 `0.35 → 0.80`（填色維持極淡 `0.10` 且線寬設細 `1.7`，讓 48 座利未城符號保持主角）、第 21 幕 `0.78 → 0.94`；互動工作台 `taken`（實際取得）`0.34 → 0.78`、`live` 未勾選支派時 `0.20 → 0.62`、預設 `0.85 → 0.88`。
- **第 20 幕捲到底時（結語頁尾剛進入畫面）整圖利未城被清空**：
  - 根因：[StoryController.ts](src/story/StoryController.ts) 第 417 行手機直式觸發線原先設為地圖底緣下方 **`+ 84 px`**（`cachedMapBottom + 84`），當 `#scene-20` 底部的「↓ 下一幕：結語・全地賜給以色列人」尚在地圖下方時，`#scene-21` 頂緣已提前跨入該 84 px 預看帶，導致畫面提早跳成第 21 幕並清掉 48 座利未城。
  - 修正：將手機直式觸發線調整為地圖底緣下方 **`+ 16 px`**（同步調整 [mobile-scroll-audit.mjs](tools/qa/mobile-scroll-audit.mjs) 第 40 行為 `+ 16`）。在 [symbols.ts](src/map/symbols.ts) 的 `createLeviteMarker` 補上 `.jld-levite-marker` 類別便於自動化檢驗。
- **斷口端點記號碰撞避讓與永久圖例**：
  - 驗收修補：初版 `renderGapEndCapSvg` 於繪製支派疆界時直接寫入 `.jld-marker-group`，未等標籤與符號版面定案便先畫出，導致 `fullsite-audit.mjs` 出現 `mapOverlapPairs: 2376`、`tribeNameOverlapPairs: 197`（如第 2 幕「亞捫」壓在端點記號上、第 4 幕耶路撒冷重疊）、`panelOcclusions: 48`；此外聚集點設於示羅正下方時也與第 9 幕示羅發光圈產生 42 筆交疊。
  - 在 `MapView.ts` 以 `OPEN_GAP_ENDS_BY_TRIBE`（從 `PARTS_BY_TRIBE` 找出各支派內陸未閉合端點並排除水域／河岸自然終點）收集候選點至 `pendingGapEnds`（並於交叉淡出時跳過 `forceNeutral` 避免重疊），於 `layoutLabels`、`flushClusterDots` 與 `surveyorSpecs` 全部確定後才呼叫 **`flushGapEndCaps`**（`r = 3.6 / 2.6`、`capHalf = 4.2`），若與已配置之標籤、支派名、城點、叢集點、勘地人、地圖圖框或版本鈕／縮放／圖例／教學面板／地點小卡（`uiAllCss`）相撞即自動避讓略過；工作台加拿河斷開段（`seg-kanah-01`、`seg-kanah-04`）亦納入同一套 `pendingGapEnds` 避讓流程。
  - 在敘事圖例 `updateStoryLegend`（第 17、18、19、20、21 幕）與工作台圖例 `updateWorkbenchLegend`（`split`、`live`、`taken`）統一加入 `mkDisconnectLegendIcon()` 與既有文案「**斷開：中間的地方還找不到**」（沿用 `spec/ui-copy.yaml` 用詞，未另創無出處說明文字）。
- **給使用者的白話說明（可附於畫面／說明）**：
  > 地圖上沒有接起來、末尾帶有小空心圓點的邊界，表示聖經在這裡只記到某個地點就停了，中間怎麼連起來經文沒有寫。為了忠實照經文畫圖，我們把找不到接點的地方留著斷開，不用猜測去硬連成封閉國界。

### 4. 支派名（含鬮次標）不得越界／落水與第 17 幕七鬮全顯
- **根因**：
  1. [MapView.ts](src/map/MapView.ts) 原僅以固定點位 `t.label` 加上鬆散 `centerAnchor` 自由偏移 `±46 CSS px` 擺放支派名，在手機直式狹窄視窗下容易把河西小支派（如便雅憫、以薩迦）推過約旦河到河東、或落入鹽海／基尼烈海／地中海，也曾在部分工作台分頁出現 `0.003°` 的微幅越出上界（因 `makeTextBox` 垂直中心與 Chromium CJK 字體框差約 `0.09 × fontSize`）。
  2. 第 17 幕手機直式 `390×844` 下七鬮均帶下方鬮次膠囊（`第一鬮`～`第七鬮`），若先前幾支派先佔用過大縮放階（`1.0 / 0.82`）與固定留白，會壓縮後畫的窄長北疆／中疆支派（拿弗他利／第六鬮、以薩迦／第四鬮、但／第七鬮）致未能畫出。
  3. 手機直式第 7 幕勘地人行進途中 `placeSurveyorNonOverlapping` 備援 A 半徑上限 `42 CSS px` 不足時直接退入允許蓋標籤的備援 B，造成 1 名勘地人角隅與「以法蓮」相差僅 `0.74 px` 擦撞；而桌機第 17 幕「西緬」避開左下角圖例轉用備選錨點時，`data-anchor-x/y` 仍留在圖例底下的舊點位，造成遠距無引線警告（`edgeDistCss: 53.06`）。
- **修正（全站 21 幕與工作台 3 頁籤同類一併處理）**：
  - [MapView.ts](src/map/MapView.ts)：對每個支派從單一地理來源建立 `TERRITORY_POLYS_SVG`（西緬依經文書 19:1、9 允許落在自己與猶大境內；其餘支派嚴格限定己方填色或光暈輪廓）、同岸檢查 `isOnOwnBankSvg`、`isInsideTribeTerritorySvg`，並預採樣 14×14 網格、距邊界 ≥ 14 SVG 單位之 `TERRITORY_ANCHORS_SVG` 供備選；傳給標籤引擎 `containsCenterSvg`（同步檢查中心與 ±8 SVG 十字鄰點皆於己境內）與七鬮／重要支派 `mustPlace`。同時將 `placeSurveyorNonOverlapping` 備援 A 避讓半徑延伸至 `max(maxRing, 110)`，徹底防止行進勘地人落到任何標籤上。
  - [labels.ts](src/map/labels.ts)：對齊 CJK 文字盒實際上下緣（`ay - fs*1.08` 至 `ay + fs*0.22`）並等比縮放鬮次膠囊 X 留白；手機帶鬮次標改自 `[0.72, 0.62, 0.54, 0.46, 0.39]` 縮放階並支援三層降級間距與邊框緊縮；若採用 `altAnchorsSvg` 境內備選錨點擺放支派名且無須回指圖例外推線，同步更新 `anchorG` 的 `data-anchor-x/y` 與 `transform` 至該己境實點，使 `<text>` 與其所屬境內錨點距離維持在 ≤ 38 CSS px。
  - [tools/qa/p5c-audit.mjs](tools/qa/p5c-audit.mjs)：擴充 Part D 跨三種視窗全 21 幕與工作台 3 頁籤自動化量測，新增 `tribeLabelOutsideOwnTerritory`（支派名中心須位於己境且不跨河、不落水）與 `scene17MissingLotTribes`（第 17 幕七鬮全齊）。

### 5. 嚴守 GOAL.md 第 5 節最小字級（全面取消縮字，擠不下改以細引線拉至同岸空地或大海水面，手機第 13–15／17 幕拉近視角）
- **根因**：
  1. 前一輪為讓手機直式第 15、17 幕全部七鬮塞進各自窄地，將 `labels.ts` 設了 `[0.72, 0.62, 0.54, 0.46, 0.39]` 縮放階，造成「拿弗他利／第六鬮」「以薩迦／第四鬮」等實際畫面字級縮到 ~6–9 px，低於 `GOAL.md` 第 5 節「支派名至少 15 px、地名手機至少 14 px／桌機至少 13 px」。
  2. 此外 [map.css](src/styles/map.css) 原先 `.jld-lot-pill-txt`（`12px`）、`.jld-map-label--river-path`（`12px`）、`--valley`（`12px`）、`--mtn`（`12.5px`），以及手機下 `--water`／`--region`／`--alt`（`13px`）亦低於 `GOAL.md` 第 5 節對應視窗的最小字級；將鬮次標提升為 `14px` 後若膠囊距離主字僅 `5 px` 也會引發主字與膠囊文字框 `0.8 px` 垂直重疊。
- **修正（全站同類一併修正）**：
  - [src/styles/map.css](src/styles/map.css)：桌機把 `--river-path`、`--valley`、`--mtn` 全面提升至 `13px`，鬮次標 `.jld-lot-pill-txt` 提升至 `14px`；手機（`@media (max-width: 1023px)`）將 `--unconq`、`--water`、`--river-path`、`--valley`、`--mtn`、`--region`、`--alt` 全部提升至 `14px`（`--city`／`--label-city-mentioned` `15px`、`--selected` `16px`、`--tribe` 維持 `16px`）。
  - [src/map/labels.ts](src/map/labels.ts)：**完全移除縮小階層**（固定 `1.0` 原字級、不再輸出 `<g transform="scale(...)">`），更新 `labelFontSize` 與鬮次膠囊幾何（`pillW = 62`、`pillH = 22`、`py = renderDy + 7.5`，確保與主字框垂直間距清朗 0 重疊）。當支派名於第 1 階段無法不引線直接塞進己境時，第 2 階段從己境錨點（`TERRITORY_ANCHORS_SVG`）拉出細引線（`leaderLayer` 並於己境起點繪製 `2.2 px` 小圓點 `.jld-leader-origin`）至**同岸（河西）空地或大海水面**，經 `boxIntersectsWater(..., allowMedSea = true)`（仍禁用基尼烈海／鹽海）與 `allowCalloutBoxSvg` 檢核確保絕不跨入約旦河東岸。
  - [src/map/MapView.ts](src/map/MapView.ts)：實作 `isTribeCalloutBoxAllowedSvg` 與各窄區支派優先方向 `PREFERRED_CALLOUT_ANGLES`（亞設、但優先朝西引出大海水面；以薩迦、便雅憫優先朝西側河西空地；拿弗他利朝北／西北空地），並將第 10–16 幕當幕主角支派 `priority` 設為 `1`。
  - [src/story/scenes.ts](src/story/scenes.ts) 與 [src/story/StoryController.ts](src/story/StoryController.ts)：新增 `mobileCamera` 響應切換，拉近手機第 13–15 幕及第 17 幕視角（第 17 幕手機改為 `[31.02, 33.85, 33.42, 35.72]` 聚焦河西七支派與西側沿海）。
  - [tools/qa/label-proximity-audit.mjs](tools/qa/label-proximity-audit.mjs)：對帶有細引線拉出至大海水面（`mediterranean`）的支派名（`cls.includes('--tribe') && hasLeader`）排除於 `landOnWater` 誤判，無引線或落入基尼烈海／鹽海／非大海水面者照常列為錯誤。
  - [tools/qa/p5c-audit.mjs](tools/qa/p5c-audit.mjs)：新增 **`belowGoalMinFontSizeCount`**（三視窗 × 全 21 幕與工作台 3 頁籤量測所有地圖 `<text>` 實際螢幕 CSS 像素字級，支派須 `>= 15 px`、手機其餘標籤須 `>= 14 px`、桌機須 `>= 13 px`）；同時於 Part D 分流檢核無引線支派須居中於己境、有引線支派其引線起點 `data-anchor-x/y` 須位於己境且標籤框不跨河、僅可落在同岸空地或大海水面。

---

## 二、量化前後對比（P5C 專項檢查 ＋ 全站 QA 套件）

### A. `tools/qa/p5c-audit.mjs` 前後對比（涵蓋桌機 1440×900、手機直式 390×844、手機橫式 844×390）

| 檢查項目 | 修正前（[baseline-before.json](tools/out/P5C/baseline-before.json)／[tribe-labels-before.json](tools/out/P5C/tribe-labels-before.json)） | 修正後（[after.json](tools/out/P5C/after.json)） | 說明 |
| :--- | :---: | :---: | :--- |
| `surveyorEastBank`（勘地人落入河東） | 134 | **0** | 第 6–9 幕全程停駐／往返跨三種視窗全數歸零 |
| `surveyorOnWater`（勘地人落入水域） | 10 | **0** | 大海、基尼烈海、鹽海全程歸零 |
| `surveyorGatherOutOfRange`（聚集偏離示羅） | 88 | **0** | 第 7 幕起始與第 9 幕返抵全數緊聚示羅西側 |
| `surveyorSpreadOutOfUnallotted`（散開越出七支派／上加利利） | 5 | **0** | 第 7 幕末、第 8 幕靜態、第 9 幕起點全數在目標區 |
| `straightArtificialClipOrFillEdges`（> 80 CSS px 人工直邊） | 162 | **0** | 清除蝴蝶結垂直裁切帶與長直線 |
| `invertedBankClip`（東西岸裁切錯置） | 33 | **0** | `westClip`／`eastClip` 與約旦河兩岸完全一致 |
| `lowContrastOrHiddenBorders`（深淺模式邊界過暗或不明） | 375 | **0** | 第 17–21 幕與工作台三頁籤未選取態全數達標 |
| `scene20BottomMissingCities`（手機直式第 20 幕頁尾前清空利未城） | 2 | **0** | 深淺色下捲至 `↓ 下一幕：結語…` 仍保持第 20 幕與全部城點 |
| `missingOpenEndpointMarkers`（未繪製斷口端點記號） | 48 | **0** | 全站所有顯示疆界畫面皆具 `.jld-boundary-gap-end` |
| `missingDisconnectLegend`（圖例缺斷開說明） | 30 | **0** | 第 17–21 幕與工作台圖例均具「斷開：中間的地方還找不到」 |
| `tribeLabelOutsideOwnTerritory`（支派名中心不在自己地業範圍內／引線起點或落點越岸） | 26 | **0** | 三種視窗 × 21 幕與工作台 3 頁籤均符合己境或同岸／大海水面引線規範 |
| `scene17MissingLotTribes`（第 17 幕七鬮支派名缺漏） | 5 | **0** | 三種視窗第 17 幕便雅憫、西緬、西布倫、以薩迦、亞設、拿弗他利、但全齊 |
| `belowGoalMinFontSizeCount`（字級低於 GOAL 第 5 節最小值的地圖文字） | 實機縮至 6.24 px（另含 CSS 12–13 px 次要文字） | **0** | 三種視窗 × 21 幕與工作台 3 頁籤實測支派 `>= 15 px`、手機 `>= 14 px`、桌機 `>= 13 px` |

### B. 建置與全站既有 QA 套件結果（全數於最後一次修改後重新執行）

1. **`npm.cmd run build`**：通過（`tsc --noEmit` 0 錯誤；`vitest run` **8 檔 51 項測試全數通過**；單檔產物 `dist/index.html` = `1,852,751 bytes`，gzip `847,477 bytes`）。
2. **`node tools/qa/fullsite-audit.mjs`（完整 `totals` 逐項照實列出）**：
   - `screenshots`: `123`
   - `mapOverlapPairs`: **`0`**
   - `tribeNameOverlapPairs`: **`0`**
   - `tribeNameCoveredPairs`: **`0`**
   - `selectedPlaceOverlapPairs`: **`0`**
   - `selectedPlaceCoveredPairs`: **`0`**
   - `panelOcclusions`: **`0`**
   - `panelCoversTribeNames`: **`0`**
   - `panelCoversSelectedPlaces`: **`0`**
   - `panelCoversSurveyors`: **`0`**
   - `verseRepetitions`: **`6`**（既有基準，未更動內容）
   - `wheelMeasurements`: `15`
   - `wheelNoReaction`: **`0`**
   - `ctrlWheelMeasurements`: `3`
   - `ctrlWheelDriftOverHalfPixel`: **`0`**
   - `naturalStyleVariations`: **`0`**
   - `consoleErrors`: **`0`**
   - `horizontalOverflowScreens`: **`0`**
   - `clippedTextElements`: **`0`**
3. **`node tools/qa/label-proximity-audit.mjs --out=tools/out/P5C/label-proximity-audit.json`**：99 畫面、1,298 個標籤全數通過（`missingAnchorAttrs: 0`、`overLimitNoLeaderCount: 0`、`areaTooFarNoLeaderCount: 0`、`landOnWaterCount: 0`；含細引線拉出至大海水面豁免）。
4. **`node tools/qa/mobile-scroll-audit.mjs`**：桌機／手機直式／手機橫式全數通過（`labelOverlapCount: 0`、`sameSceneLabelChanges: 0`、`sameSceneLabelOscillations: 0`、`sameSceneSvgRebuilds: 0`、`maxWorkMs: 76.9`、`slowFramesOver50ms: 1`、`touchScrollPillStuck: false`、`touchTapPillShown: true`、`pillLabelOverlaps: 0`、`dismissAfterScroll: true`、`dismissAfterOutsideTap: true`）。

---

## 三、修改檔案一覽（限 `src/` 與 QA 腳本，未動 `content/`、`spec/`、`scripts/`、`src/data/`、`tools/qa/fullsite-audit.mjs`）

- [src/map/MapView.ts](src/map/MapView.ts)：修正 `buildBankClipRings()` 座標順序、新增西岸與七支派陸域檢核、修正 `buildGatherTargets`／`placeSurveyorNonOverlapping`／第 7 與第 9 幕路徑保護、新增 `TERRITORY_POLYS_SVG`／`TERRITORY_ANCHORS_SVG`／`isInsideTribeTerritorySvg`／`isTribeCalloutBoxAllowedSvg` 嚴格限制支派名在己境或同岸／大海引出、改用主題描邊變數＋外框襯底＋斷口端點記號 `OPEN_GAP_ENDS_BY_TRIBE`／`renderGapEndCapSvg`、調高第 17–21 幕與工作台疆界透明度、更新敘事與工作台永久斷口圖例。
- [src/map/labels.ts](src/map/labels.ts)：全面停用縮小字級（守住 GOAL §5 最小值）、更新 `labelFontSize`／膠囊尺寸與垂直留白（`pillW = 62, pillH = 22, py = renderDy + 7.5`）、實作己境優先＋同岸空地／大海水面細引線拉出與 `.jld-leader-origin` 標記。
- [src/story/scenes.ts](src/story/scenes.ts) 與 [src/story/StoryController.ts](src/story/StoryController.ts)：新增 `mobileCamera` 支援並拉近手機第 13–15 幕及第 17 幕視角；手機直式捲動觸發點由地圖底緣 `+ 84` 改為 `+ 16`。
- [src/styles/tokens.css](src/styles/tokens.css)：補齊深色主題 13 支派亮化描邊變數 `--jld-t-*-stroke` 與 `--jld-neutral-stroke`。
- [src/styles/map.css](src/styles/map.css)：補齊 `.jld-boundary-casing`、`.jld-boundary-gap-end`、`.jld-leader-origin`，並把全站地圖文字與 `.jld-lot-pill-txt` 提升至 GOAL §5 最小字級（桌機 `>= 13 px`、手機 `>= 14 px`、支派 `16 px`）。
- [src/map/symbols.ts](src/map/symbols.ts)：於 `createLeviteMarker` 加上 `.jld-levite-marker` 類別。
- [src/ui/data.ts](src/ui/data.ts)：於 `GeoSegment` 介面補上選用型別 `gapEndpoints?: string[]`。
- [tools/qa/label-proximity-audit.mjs](tools/qa/label-proximity-audit.mjs)：豁免有細引線拉出至大海水面（`mediterranean`）的支派名。
- [tools/qa/mobile-scroll-audit.mjs](tools/qa/mobile-scroll-audit.mjs)：第 40 行手機直式 `triggerY` 同步改為 `+ 16`。
- [tools/qa/p5c-audit.mjs](tools/qa/p5c-audit.mjs)：新增 P5C 專項跨視窗幾何、直邊、深淺對比、第 20 幕捲底、斷口／圖例、支派位置與 `belowGoalMinFontSizeCount` 自動化檢查。

---

## 四、實機截圖與人工目視確認（`tools/out/P5C/`）

全部截圖已使用無頭 Chrome 重新渲染並目視確認無誤：
- 手機直式深色模式（`390×844`）：
  - [mobile-scene02.png](tools/out/P5C/mobile-scene02.png)（第 2 幕「亞捫」標籤無端點記號壓底，河東三支派皆在自己範圍內）
  - [mobile-scene04.png](tools/out/P5C/mobile-scene04.png)（第 4 幕耶路撒冷／希伯崙無端點記號重疊）
  - [mobile-scene05.png](tools/out/P5C/mobile-scene05.png)（第 5 幕約瑟子孫「瑪拿西」「以法蓮」均位於己方西岸境內、不跨河）
  - [mobile-scene07-gather.png](tools/out/P5C/mobile-scene07-gather.png)（21 人聚在示羅西側乾地，不碰約旦河也不壓住示羅符號）
  - [mobile-scene07-spread.png](tools/out/P5C/mobile-scene07-spread.png)（勘地人分散於七個尚未分得之支派與上加利利西岸乾地）
  - [mobile-scene09-midreturn.png](tools/out/P5C/mobile-scene09-midreturn.png)（第 9 幕回程中段，全數保持在西岸陸地且無觸水或跨河）
  - [mobile-scene09-return.png](tools/out/P5C/mobile-scene09-return.png)（第 9 幕返抵示羅西側，與示羅發光圈無交疊）
  - [mobile-scene13.png](tools/out/P5C/mobile-scene13.png)（第 13 幕以薩迦／西布倫守住 `16 px` 主字與 `14 px` 鬮次標）
  - [mobile-scene14.png](tools/out/P5C/mobile-scene14.png)（第 14 幕亞設／西布倫／以薩迦全原字級無交疊）
  - [mobile-scene15.png](tools/out/P5C/mobile-scene15.png)（第 15 幕拿弗他利細引線＋以薩迦／西布倫／亞設全原字級清晰可讀）
  - [mobile-scene17.png](tools/out/P5C/mobile-scene17.png)（第 17 幕手機視角聚焦河西七支派，七鬮全顯且均為 `16 px` 主字／`14 px` 鬮次標，亞設與但引出大海水面、以薩迦引至同岸空地）
  - [mobile-scene18.png](tools/out/P5C/mobile-scene18.png)（分地完成深色疆界、亭拿西拉與端點空心圓清晰可見）
  - [mobile-scene20-start.png](tools/out/P5C/mobile-scene20-start.png)（第 20 幕起點淡填色＋細邊線＋利未 48 城）
  - [mobile-scene20-bottom.png](tools/out/P5C/mobile-scene20-bottom.png)（頁尾「↓ 下一幕：結語・全地賜給以色列人」停在地圖下方時仍完整顯示第 20 幕全部利未城與邊界）
- 桌機模式（`1440×900`）：
  - [desktop-scene17-dark.png](tools/out/P5C/desktop-scene17-dark.png)／[desktop-scene17-light.png](tools/out/P5C/desktop-scene17-light.png)
  - [desktop-scene20-dark.png](tools/out/P5C/desktop-scene20-dark.png)／[desktop-scene20-light.png](tools/out/P5C/desktop-scene20-light.png)
- 工作台未選取三頁籤（深色 `1440×900`）：
  - [wb-split-unselected-dark.png](tools/out/P5C/wb-split-unselected-dark.png)
  - [wb-live-unselected-dark.png](tools/out/P5C/wb-live-unselected-dark.png)
  - [wb-taken-unselected-dark.png](tools/out/P5C/wb-taken-unselected-dark.png)
