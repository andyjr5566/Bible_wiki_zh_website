# 階段 5A 回報（Hydrogen）

完成時間：2026-12-02

針對實機 iPhone 深色直式（`tools/out/P5A/user-iphone-scene07.png`）回報的三類問題，已對全站同類程式碼進行全面修正，並通過建置、`fullsite-audit.mjs` 全站 123 張機械檢查，以及新建置的 `tools/qa/mobile-scroll-audit.mjs` 手機模擬慢捲與觸控量化測試。

---

## 一、三大問題逐項處理與修改檔案

### 1. 第 7–9 幕 21 位勘地人比例、聚集直徑與全站符號尺寸稽核

- **`src/map/symbols.ts`**
  - 新增 `surveyorDimensions(mapWidthCss, isMobile)` 依地圖寬度與裝置比例縮放勘地人剪影：
    - 地圖寬度 `<= 440px`（手機直式 `390px`）：`scale: 0.44`、`haloW: 1.5`、`halfW: 2.54`、`halfH: 4.11`（單體螢幕高度約 `5.6 px`）。
    - 手機橫式（`isMobile` 且 `> 440px`）：`scale: 0.48`、`haloW: 1.6`、`halfW: 2.68`、`halfH: 4.40`（單體螢幕高度約 `6.2 px`）。
    - 桌機（`!isMobile` 且 `> 440px`）：`scale: 0.56`、`haloW: 1.9`、`halfW: 2.96`、`halfH: 4.99`（單體螢幕高度約 `7.2 px`）。
  - `createSurveyorMarker` 改用 `surveyorDimensions` 計算頭身路徑、白暈厚度與座標，取消原本固定過大的比例（原本桌機 `13px`、手機 `14.5px` 垂直排成 `133–138px` 長條）。
  - 全站互動記號依 `GOAL.md §5` 稽核與對齊：
    - `wrapAnchor` 觸控點擊熱區 `.jld-marker-hitbox` 維持 `hitR = selected ? 24 : 22`（直徑 `48px`／`44px`）。
    - `createCityMarker`、`createLeviteMarker`、`createTakenMarker`：選取狀態統一加大至半徑 `9–9.5`（直徑 `>= 18px`），桌機預設 `>= 12px`、手機預設 `>= 14px`。
    - `createShilohTentMarker`：依 `isMobile ? 0.88 : 0.84` 微調會幕比例，並透過 `.jld-shiloh-glow` 支援第 9 幕匯聚發亮切換。
- **`src/map/MapView.ts`**
  - 新增 `buildGatherTargets` 將第 7 幕出發前與第 9 幕返回時的 21 人排成示羅旁的緊密 `[5, 6, 5, 5]` 方陣，`clusterDiameter` 在手機直式 `48.5 px`、手機橫式 `52.1 px`、桌機 `57.8 px`（三種視窗皆 `<= 60 px` 且彼此及示羅零重疊）。
  - `placeSurveyorNonOverlapping` 與 `updateStoryDynamicProgress` 在分散／返程每一影格（`s === 7`、`s === 9`）皆加入叢集小點（`dotBoxes`）、固定地標、標籤與同影格已置入的其餘勘地人外框（`placedInFrame`）避讓，消除中途交疊。

### 2. 手機捲動卡頓與同幕標籤閃爍／重繪歸零

- **`src/story/StoryController.ts`**
  - 快取各幕 `.jld-scene` 區塊高度與觸發基準位置（`sceneMetrics`），並於 `ResizeObserver` 與 `.jld-verse-more` `toggle` 事件時失能重建，消除原先每次捲動對 21 幕呼叫 `getBoundingClientRect()` 造成的版面強制重排（layout thrashing）。
- **`src/map/MapView.ts` 與 `src/map/labels.ts`**
  - `labels.ts`：`layoutLabels` 新增 `preferredIds?: ReadonlySet<string>` 與 `placedIds: string[]`，並在標籤群組 `<g>` 標註 `data-lbl-id`，同幕內優先沿用已顯示標籤以抑止邊界震盪閃爍。
  - `MapView.ts`：建立 `storyCache`（含 `updateStoryDynamicProgress`、`s2TribeNodes`、`s20LeviteNodes`、`surveyorNodes`、`lotRevealPaths`/`Clusters`、`lotLabelEl`），同一幕捲動進度變化時僅更新 `transform`／`opacity`／`display`，不再重建整棵 SVG。
  - `MapView.ts`：`animateTo` 於故事模式運鏡時不再每影格整張重建 SVG（維持 0 次同幕 SVG 重建）；工作台模式運鏡中持續重繪 `rerenderCurrent()`，避免點選城市平移期間暫時穿過左上「版本標示」或右上「縮放按鈕」。
- **`src/ui/store.ts`**
  - `syncHtmlAttrs()` 改為僅於初始化、`setMotion()`、`setTheme()` 呼叫，不在 `setStoryScene` 等一般狀態更新時覆寫外部或輔助設定的 `document.documentElement.dataset.motion`。

### 3. 觸控捲動誤觸與卡住「↓ 底璧」邊緣膠囊（及全站 `:hover`／`blur` 殘留）

- **`src/ui/contentRenderer.ts`**
  - 實作 `ensureInputModalityListeners()` 追蹤 `recentTouchInput` 與 `dragScrolledSinceDown`（於 `pointerup`/`pointercancel` 後延遲 80ms 重設）。
  - 所有 `.jld-place-ref` 改以 `pointerenter`/`pointerleave` 綁定（忽略 `pointerType === 'touch'`），`focus` 僅在 `!recentTouchInput && btn.matches(':focus-visible')` 時觸發；`click` 僅於未發生觸控拖曳捲動且確實放手點擊時才觸發 `'tap'` 高亮。
- **`src/map/symbols.ts`**
  - 互動記號群組 `.jld-marker-anchor` 同樣由 `mouseenter`/`mouseleave` 改為檢查 `e.pointerType !== 'touch'` 之 `pointerenter`/`pointerleave`，`focus` 檢查 `:focus-visible`。
- **`src/styles/ui.css` 與 `src/styles/map.css`**
  - 將 `.jld-place-ref:hover`、`.jld-marker-anchor:hover`、`.jld-seg-group:hover`、`.jld-edge-pill:hover`、`.jld-map-version-btn:hover`、`.jld-zoom-btn:hover` 等所有懸停樣式包裹於 `@media (hover: hover) and (pointer: fine)`，避免 iOS / Android 觸控放手後樣式黏住。
- **`src/story/StoryController.ts`、`src/ui/Workbench.ts`、`src/map/MapView.ts`**
  - 頁面捲動（位移 `> 10px`）、切換幕次、工作台左欄捲動、地圖平移／縮放，或點擊 `.jld-place-ref`/`.jld-edge-pill` 以外區域時，立即呼叫 `clearHighlight()` 清除地圖亮環與邊緣膠囊；`tap` 模式高亮另於 `3600 ms` 後自動清除。
  - `renderInteractiveHighlight` 內針對 `edgePillBtn` 檢查 `lastPlacedLabelBoxesCss`、`lastSymbolBoxesCss` 與 `uiScreen`（圖例、縮放鈕、版本鈕），必要時微調候選位置以避開文字標籤與控制面板。

---

## 二、修改前 vs 修改後量化數據對照

基準來源：`tools/out/P5A/baseline-before.json`（修改前）與 `tools/out/P5A/mobile-scroll-audit.json`（修改後），由 `node tools/qa/mobile-scroll-audit.mjs` 量測。

### A. 勘地人尺寸與聚合直徑

| 視窗 / 狀態 | 修改前（Before） | 修改後（After） | 標籤重疊數 |
|---|---:|---:|---:|
| 桌機 1440×900 第 7 幕出發群聚 (`s7Gather`) | 單體高 `13 px`／群聚 `36.9×126.7 px`（直徑 `132 px`） | 單體高 `7.2 px`／群聚 `41.3×40.4 px`（直徑 `57.8 px`） | `0` → `0` |
| 桌機 1440×900 第 9 幕返程聚合 (`s9Gather`) | 單體高 `13 px`／群聚 `50.9×126.7 px`（直徑 `136.5 px`） | 單體高 `7.2 px`／群聚 `41.3×40.4 px`（直徑 `57.8 px`） | `0` → `0` |
| 手機直式 390×844 第 7 幕出發群聚 (`s7Gather`) | 單體高 `14.5 px`／群聚 `37.8×127.9 px`（直徑 `133.4 px`） | 單體高 `5.6 px`／群聚 `34.9×33.7 px`（直徑 `48.5 px`） | `0` → `0` |
| 手機直式 390×844 第 9 幕返程聚合 (`s9Gather`) | 單體高 `14.5 px`／群聚 `51.7×127.9 px`（直徑 `138 px`） | 單體高 `5.6 px`／群聚 `34.9×33.7 px`（直徑 `48.5 px`） | `0` → `0` |
| 手機橫式 844×390 第 7 幕出發群聚 (`s7Gather`) | 單體高 `14.5 px`／群聚 `37.8×127.8 px`（直徑 `133.3 px`） | 單體高 `6.2 px`／群聚 `37.6×36 px`（直徑 `52.1 px`） | `0` → `0` |
| 手機橫式 844×390 第 9 幕返程聚合 (`s9Gather`) | 單體高 `14.5 px`／群聚 `51.7×127.8 px`（直徑 `137.9 px`） | 單體高 `6.2 px`／群聚 `37.6×36 px`（直徑 `52.1 px`） | `0` → `0` |

另於三個視窗第 7 幕分散（`s7Spread`）與第 8 幕（`s8Static`），以及手機直式 第 7/9 幕移動中影格實測，標籤重疊皆為 `0`。

### B. 手機直式 390×844（DPR 3、啟用 Touch）慢捲與觸控行為

| 指標（181 捲動影格） | 修改前（Before） | 修改後（After） |
|---|---:|---:|
| 同幕內標籤變化次數 (`sameSceneLabelChanges`) | `199` | `7` |
| 同幕內標籤來回震盪次數 (`sameSceneLabelOscillations`) | `41` | `0` |
| SVG 整張重建總次數 (`totalSvgRebuilds`) | `496` | `20`（僅每幕切換一次） |
| 同幕內 SVG 整張重建次數 (`sameSceneSvgRebuilds`) | `475` | `0` |
| `LongTask > 50ms` 次數 (`longTasksOver50ms`) | `7`（最長 `443 ms`） | `4`（最長 `344 ms`） |
| 平均影格間隔 / 最大間隔 (`avgFrameMs` / `maxFrameMs`) | `43.94 ms` / `389.8 ms` | `37.77 ms` / `424.9 ms` |
| 超過 50ms 之影格數 (`slowFramesOver50ms`) | `35` | `3` |
| `avgWorkMs`（僅修改後納入記錄） | — | `13.94 ms`（最大 `121 ms`） |
| 觸控起手於「底璧」上滑動是否卡出膠囊 (`touchScrollPillStuck`) | `false` | `false` |
| 確實點擊視野外「底璧」顯示邊緣膠囊 (`touchTapPillShown`) | `true` | `true` |
| 邊緣膠囊蓋住地圖文字標籤 (`pillLabelOverlaps`) | `0` | `0` |
| 顯示邊緣膠囊後捲動頁面自動消失 (`dismissAfterScroll`) | `false` | `true` |
| 顯示邊緣膠囊後點擊他處自動消失 (`dismissAfterOutsideTap`) | `true` | `true` |

---

## 三、建置與全站機械檢查結果

1. **`npm.cmd run build`**（最後一次修改後執行）
   - `tsc --noEmit`：0 errors
   - `vitest run`：8 個測試檔、51 項測試全數通過
   - `vite build` + `build-site.mjs`：完成單檔建置（`dist/index.html`）
2. **`node tools/qa/fullsite-audit.mjs`**（最後一次修改後執行，123 張截圖）
   - `mapOverlapPairs`: `0`（`tribeNameOverlapPairs: 0`、`tribeNameCoveredPairs: 0`、`selectedPlaceOverlapPairs: 0`、`selectedPlaceCoveredPairs: 0`）
   - `panelOcclusions`: `0`（`panelCoversTribeNames: 0`、`panelCoversSelectedPlaces: 0`、`panelCoversSurveyors: 0`）
   - `verseRepetitions`: `6`（與既有允許基準一致）
   - `wheelNoReaction`: `0`（共 15 項滾輪量測）
   - `ctrlWheelDriftOverHalfPixel`: `0`（共 3 項 Ctrl+滾輪縮放位移量測）
   - `naturalStyleVariations`: `0`
   - `consoleErrors`: `0`
   - `horizontalOverflowScreens`: `0`
   - `clippedTextElements`: `0`

---

## 四、產出檔案與截圖清單

新增程式／工具：
- `tools/qa/mobile-scroll-audit.mjs`（新建腳本，未改動 `tools/qa/fullsite-audit.mjs`）

`tools/out/P5A/` 內產出檔案與驗證截圖：
- 基準與量測 JSON：`baseline-before.json`、`mobile-scroll-audit.json`
- 手機直式 390×844（DPR 3、深色模式對照組）：
  - `mobile-390x844-scene07-gather.png`（第 7 幕示羅旁 21 人緊密方陣出發）
  - `mobile-390x844-scene07-spread.png`（第 7 幕走遍各處分散配置）
  - `mobile-390x844-scene08.png`（第 8 幕寫成七分定態）
  - `mobile-390x844-scene09-return.png`（第 9 幕歸回示羅）
  - `mobile-390x844-scene20.png`（第 20 幕利未人四十八座城）
  - `mobile-390x844-after-touch-scroll-debir.png`（手指自「底璧」起手滑動後無殘留邊緣膠囊）
- 手機直式第 6→10 幕連貫捲動序列截圖（涵蓋移動途中影格）：
  - `mobile-seq-01-scene06.png`
  - `mobile-seq-02-scene07-gather.png`
  - `mobile-seq-03-scene07-mid.png`
  - `mobile-seq-04-scene07-spread.png`
  - `mobile-seq-05-scene08.png`
  - `mobile-seq-06-scene09-mid.png`
  - `mobile-seq-07-scene09-gather.png`
  - `mobile-seq-08-scene10.png`
- 手機橫式與桌機對照：
  - `mobile-landscape-844x390-scene07.png`
  - `desktop-1440x900-scene07.png`
