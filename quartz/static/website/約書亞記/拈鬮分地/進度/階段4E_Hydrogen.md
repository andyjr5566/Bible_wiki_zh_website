# 階段 4E｜Gemini Hydrogen 修正回報（2026-12-02）

- **執行範圍**：僅修改 `src/`（不含 `src/data/`）、`tools/out/P4E/` 與本檔 `進度/階段4E_Hydrogen.md`。未改動 `content/`、`spec/`、`tools/qa/`、`scripts/` 或 `src/data/`。
- **前置步驟**：已讀畢 `進度/階段4D2_Sol套用.md` 與 `位置考證.md` 開頭第 13–18 條裁決，並已執行 `npm run content`（70 張卡）。

---

## 一、要求逐條處理明細

| 項目 | 怎麼改與對應檔案路徑 | 驗證與截圖（`tools/out/P4E/`） |
|---|---|---|
| **1a. 示羅（第 6–9 幕、第 18 幕與 21 人往返）** | 在 [src/map/MapView.ts](src/map/MapView.ts) 移除 `shilohCoord ?? [35.28, 32.06]` 備用座標，僅在 `getPlaceCoord('place-shiloh')` 有值時繪製 21 人往返與示羅帳幕符號；第 6–9 幕設 `canPlaceSymbol(box, false)` 與標籤 `priority: 1`，第 18 幕設 `priority: 2`，確保核心地標不被擠掉或隱名。 | `desktop-scene-06.png`、`desktop-scene-07.png`、`desktop-scene-09.png`、`desktop-scene-18.png`、`mobile-scene-07.png` |
| **1b. 吉甲、亭拿西拉、利善** | - 第 3 幕吉甲設 `canPlaceSymbol(box, false)` 與 `priority: 2`（[src/map/MapView.ts](src/map/MapView.ts)）。<br>- 第 18 幕亭拿西拉讀 `GEOM.places['place-timnath-serah']` 顯示選取標記與名稱。<br>- 第 16 幕調整 [src/story/scenes.ts](src/story/scenes.ts) `scene-16` 鏡頭範圍至 `[31.45, 34.4, 33.42, 35.85]` 同時涵蓋原分南地與北方利善，並在 [src/map/MapView.ts](src/map/MapView.ts) 第 16 幕確保 `place-leshem` 納入提及並以 `priority: 2` 標名；工作台「土地怎麼分」選取但支派時加入 `place-leshem`；「實際取得多少」由 `TAKEN_RECORDS`（書19:47 攻取）以高優先顯示 `利善`。 | `desktop-scene-03.png`、`desktop-scene-16.png`、`desktop-scene-18.png`、`desktop-taken-judges1.png` |
| **1c. 第 19 幕與「人怎麼住」六座逃城** | 在 [src/map/MapView.ts](src/map/MapView.ts) 第 19 幕將六座逃城標籤設為 `priority: 1`；同步修正 [src/map/labels.ts](src/map/labels.ts) `padFromSym` 與 8 方位偏移間距（原 `symbolRadiusCss + 6` 較自身符號半徑＋外距 5px 短 2px，導致多數大圓標記提前耗盡 4 條牽引線而落選），使西岸三城（`基低斯`、`示劍`、`希伯崙`）與東岸三城（`比悉`、`拉末`、`哥蘭`）於桌機、手機與「人怎麼住」全數清晰標記並完整標名。 | `desktop-scene-19.png`、`mobile-scene-19.png`、`desktop-live-refuges-levite.png` |
| **1d. 第 20 幕與「人怎麼住」43 座利未城** | 在 [src/map/MapView.ts](src/map/MapView.ts) 第 20 幕將原本過密直接略過的迴圈改為與「人怎麼住」一致的 `clusterByScreenDist`＋`+N` 聚合呈現（不再隨捲動進度裁掉後三組城，未達該段時改以淡化顯示，並收斂 `r = 8`、`minGap = 17/18px` 使 43 座已定位利未城完整上圖）；「人怎麼住」篩選單一組別時優先群集與標註非淡化組別（`desktop-live-clan-aaron.png`），不再被他組半透明點吞併或遮擋。 | `desktop-scene-20.png`、`mobile-scene-20.png`、`desktop-live-refuges-levite.png`、`desktop-live-clan-aaron.png` |
| **1e. 士師記第 1 章新上圖地名** | `events.yaml` 已含 `亞柯`、`亞黑拉`、`亞弗革`（士1:31），[src/map/MapView.ts](src/map/MapView.ts) 在開啟 `showJudges1` 時另補納入 `place-bezek`（比色，士1:4）、`place-arad`（亞拉得，士1:16）與 `place-city-of-palms`（棕樹城，士1:16，與 `place-jericho` 同址合標）；並微調 [src/map/symbols.ts](src/map/symbols.ts) `createTakenMarker` 非選取桌機半徑為 `6.6`（同住白邊 `3.2`）、[src/map/MapView.ts](src/map/MapView.ts) 最小間距 `16.5px`，讓距離約 18.8px 的 `亞柯` 與 `亞弗革` 兩點都能獨立現身不擠成 `+1`。 | `desktop-taken-judges1.png`、`desktop-taken-palms-card.png` |
| **1f. 同址合成一個標記（14 組）** | 在 [src/ui/data.ts](src/ui/data.ts) 擴充 `GeoPlace` 型別（`sameSiteAs`、`sameSiteEvidence`、`labelOnly`），新增 `getSameSiteIds`、`getCanonicalSiteKey` 與 `formatSameSiteQuoteAttr`（來源僅用中文讀者署名，不透漏內部檔案路徑或古地名編號）；在 [src/map/MapView.ts](src/map/MapView.ts) 於第 20 幕與工作台三分頁先依 `getCanonicalSiteKey` 合組再群集，同組僅畫一個標記（共址皆在同圖層或如 `棕樹城／耶利哥` 時並列兩名，`巴拉` 等同名只列一名）；在 [src/ui/Cards.ts](src/ui/Cards.ts) 新增 `buildSameSiteBox()` 並列兩個地名切換鈕、各自經節與和合本引句，並附上 `sameSiteEvidence` 各家原句與署名；[src/ui/PeekReturn.ts](src/ui/PeekReturn.ts) 同步於小卡標題並列同址別名。 | `desktop-taken-palms-card.png`（卡片 `[data-same-site]` 並列「棕樹城・耶利哥」、各自經節及黃迦勒、拾穗三則引句；地圖僅單一紅圈「棕樹城／耶利哥」） |
| **1g. 地區標名（`labelOnly`）與新山谷** | 在 [src/map/MapView.ts](src/map/MapView.ts) 所有城點迴圈（第 1–21 幕提及點、`split`、`live`、`taken`）明確排除 `gp.labelOnly` 與 `曠野`（特別補上過去 `taken` 漏濾的 `曠野`，避免 `士1:16` 猶大曠野被畫成城點），僅保留 `renderNaturalLayer()` 第 4 步以地區純文字標在代表座標；新增山峰與山谷（毘斯迦山坡、亞割谷、以弗崙山、耶琳山、西珥山、伊弗他伊勒谷）皆沿用 `renderNaturalLayer()` 同套自然符號與字型，且谷點支援互動選取。 | `desktop-scene-19.png`（`拿弗他利山地` 純文字無點無山符）、`desktop-taken-judges1.png` |
| **1h. 迦得新填色（光暈＋界線＋城點）** | 確認 [src/map/MapView.ts](src/map/MapView.ts) `drawTribeTerritory` 依 `allot-gad.kind === 'cluster'` 渲染 11 處城點光暈、裁切遮罩、界線與城點；圖例與支派卡接上新資料顯示。 | `desktop-split-gad.png` |
| **1i. 名冊與城邑清單「還找不到」** | 名冊（`SPEC_PLACES` 443 筆）與城邑清單均即時依 `GEOM.places[id].placed` 與 `getPlaceCoord` 計算，新增 46 筆已定位後自動移除「還找不到」標記。 | `desktop-archive-cities-manasseh-east.png` |
| **2. 清除寫死地理座標＋`seg-kanah-02` 改側向標示** | - 在 [src/map/MapView.ts](src/map/MapView.ts) 刪除 `seg-kanah-02` 寫死的 `[[35.06, 32.11], [35.02, 32.145]]` 虛線，改讀取 `GEOM.natural['kanah']` 資料幾何，在河道南側偏移繪出側向虛線帶並於可見中點南側標出「南歸以法蓮」（取自書17:10／`content/seg-kanah-02.yaml`）；同時限定 `showKanah` 僅在 `state.tab === 'split'` 顯示，[src/ui/store.ts](src/ui/store.ts) 切換離開 `split` 時清除 `selectedSegmentId`／`selectedTribeId`，避免跨分頁殘留。<br>- 刪除 `MapView.ts` 第 201–213 行約但河／基尼烈海／鹽海備用座標與外框 `[38.0, 29.5]`／`[32.0, 29.5]` 常數（改讀 `RELIEF_META.image_bbox`，缺水系資料時 `buildBankClipRings()` 回傳 `null` 不畫），刪除 `pickSeaLabelPoint` 的 `32.0`、`hamathCoord` 的 `(35.85, 33.98)` 備用與 `shilohCoord` 的 `[35.28, 32.06]` 備用。 | `desktop-kanah-02.png`；寫死座標搜尋結果見**第三節** |
| **3. 城邑清單不寫「0」** | 修改 [src/ui/Archive.ts](src/ui/Archive.ts) 與 [src/ui/Cards.ts](src/ui/Cards.ts)：僅在 `listedCitiesCount > 0` 時寫「逐名列 X 座城」、僅在 `landmarkCount > 0` 時寫「沿界 Y 處」，兩者皆 0 時顯示「這節沒有逐城列名」，消去「逐名列 0 座城」。 | `desktop-archive-cities-manasseh-east.png`（河東瑪拿西只寫「沿界 1 處」；`archiveZeroCountHits: []`） |
| **4. 第 17 幕與第 21 幕不亮起個別城名** | 在 [src/map/MapView.ts](src/map/MapView.ts) 於 `s === 17 || s === 21` 清空 `activeMentions`，第 17 幕移除示羅與亭拿西拉單點，只呈現七個支派填色／光暈／界線與支派名＋鬮次；第 21 幕同樣僅呈現十三支派全圖與自然地物。 | `desktop-scene-17.png` |
| **其他介面細節同步** | [src/ui/Coach.ts](src/ui/Coach.ts) 第 1 步預設文案將「經文原文」同步改為「和合本經文」。 | `npm run build` 通過 |

---

## 二、建置、全站檢查與截圖清單（均於最後一次改檔後執行）

- **`npm run build`**（`npm.cmd run build`）：exit `0`；`tsc --noEmit` **0** 錯誤；Vitest **7** 個檔案、**49 / 49** 項通過（0 略過）；`dist/index.html` **1,827,188 bytes**（gzip **839,139 bytes**）。
- **`node tools/qa/fullsite-audit.mjs`**：123 張截圖，所有幾何／面板／捲動／溢出／裁切／主控台錯誤類別皆為 **0**（`mapOverlapPairs: 0`、`tribeNameOverlapPairs: 0`、`tribeNameCoveredPairs: 0`、`selectedPlaceOverlapPairs: 0`、`selectedPlaceCoveredPairs: 0`、`panelOcclusions: 0`、`panelCoversTribeNames: 0`、`panelCoversSelectedPlaces: 0`、`panelCoversSurveyors: 0`、`wheelNoReaction: 0`、`ctrlWheelDriftOverHalfPixel: 0`、`naturalStyleVariations: 0`、`consoleErrors: 0`、`horizontalOverflowScreens: 0`、`clippedTextElements: 0`），`verseRepetitions` 維持 **6**（第 2 幕與第 18 幕 `content/` 原文片語）。
- **`tools/out/P4E/` 截圖檔（共 19 張 PNG＋`p4e_verification.json`）**：
  - 桌機故事幕：`desktop-scene-03.png`、`desktop-scene-06.png`、`desktop-scene-07.png`、`desktop-scene-09.png`、`desktop-scene-16.png`、`desktop-scene-17.png`、`desktop-scene-18.png`、`desktop-scene-19.png`、`desktop-scene-20.png`
  - 手機直式故事幕：`mobile-scene-07.png`、`mobile-scene-19.png`、`mobile-scene-20.png`
  - 互動工作台與整理區：`desktop-split-gad.png`、`desktop-kanah-02.png`、`desktop-live-refuges-levite.png`、`desktop-live-clan-aaron.png`、`desktop-taken-judges1.png`、`desktop-taken-palms-card.png`、`desktop-archive-cities-manasseh-east.png`

---

## 三、`src/` 寫死地理座標搜尋結果

以 `rg -n "\b(29|3[0-8])\.\d{2,}" src/ -g "!src/data/*"` 於最後一次改檔後掃描全 `src/`（排除資料夾 `src/data/`），全數僅餘**視角與鏡頭外框（bbox）設定**，已無任何城點、河線、湖泊或界段寫死地理座標：

- `src/ui/Workbench.ts:421`：`focusBbox([32.02, 34.76, 32.26, 35.28], false)`（點選加拿河按鈕視角）
- `src/ui/Workbench.ts:425`：`focusBbox([30.9, 34.3, 31.65, 35.2], false)`（點選西緬按鈕視角）
- `src/story/scenes.ts:21, 91, 134, 141, 162, 169`（各幕與 `LOT_CAMERA` 相機視角框）
- `src/map/MapView.ts:59, 62–67`：`DEFAULT_WORKBENCH_BBOX` 與 `STAGE_BBOX`（各分頁與階段預設鏡頭框）

---

## 四、同名地名連結清查表（階段 4E 重測）

以最後建置之 `dist/index.html` 掃描全部 21 幕（`data-scene`）、整理區（`#archive-*`）及工作台支派／地點／界段卡，去重後共 **410 筆** `.jld-place-ref`（涵蓋 **163 種**表面字）。所有同名或易混地名查核結果如下：

| 地名表面字 | 規格／幾何候選 ID | 網站實際出現與連結目標（次數與所在位置） |
|---|---|---|
| 下伯和崙 | `place-lower-beth-horon` | **`place-lower-beth-horon`**（2 次：`scene-05`、`place-gezer`） |
| 伯和崙 | `place-beth-horon` | 0 次（文章內未獨立出現，最長匹配先配對「下伯和崙」） |
| 他普亞 | `place-tappuah-judah`, `place-tappuah-ephraim` | **`place-tappuah-ephraim`**（7 次：`scene-05`、`allot-ephraim`、`allot-manasseh-west`、`seg-kanah-01`×4） |
| 吉甲 | `place-gilgal`, `place-gilgal-adummim` | **`place-gilgal`**（1 次：`scene-03`） |
| 西曷河 | `place-shihor` | **`place-shihor`**（4 次：`scene-01`、`archive-problems`×3） |
| 埃及小河 | `place-brook-of-egypt` | **`place-brook-of-egypt`**（5 次：`scene-04`、`archive-problems`×4） |
| 伯示麥 | `place-beth-shemesh-aaron`, `place-beth-shemesh-issachar`, `place-beth-shemesh-naphtali` | **`place-beth-shemesh-aaron`**（2 次：`scene-04`、`allot-judah`）；**`place-beth-shemesh-issachar`**（1 次：`scene-13`） |
| 亞弗 | `place-aphek-north`, `place-aphek-asher` | **`place-aphek-north`**（1 次：`scene-01`） |
| 亞弗革 | `place-aphik` | 0 次（文章與卡片正文未出現，士1:31 由地圖／名冊直接選取） |
| 亞革悉 | `place-achzib-judah`, `place-achzib-asher` | **`place-achzib-asher`**（1 次：`scene-14`） |
| 亞羅珥 | `place-aroer-arnon`, `place-aroer-rabbah` | **`place-aroer-arnon`**（3 次：`scene-02`×2、`allot-reuben`）；**`place-aroer-rabbah`**（1 次：`scene-02`） |
| 底璧 | `place-debir-gad`, `place-debir-judah-border`, `place-debir` | **`place-debir`**（2 次：`place-debir` 專卡×2） |
| 拉巴 | `place-rabbah-ammon`, `place-rabbah-judah` | **`place-rabbah-ammon`**（1 次：`scene-02`） |
| 拉瑪 | `place-ramah-benjamin`, `place-ramah-asher`, `place-ramah-naphtali` | **`place-ramah-asher`**（1 次：`scene-14`） |
| 亭納 | `place-timnah-border`, `place-timnah-hill-country` | **`place-timnah-border`**（1 次：`allot-judah`） |
| 耶斯列 | `place-jezreel-judah`, `place-jezreel-issachar` | **`place-jezreel-issachar`**（2 次：`scene-13`、`allot-issachar`） |
| 迦密 | `place-carmel-judah`, `place-mount-carmel` | **`place-mount-carmel`**（2 次：`scene-14`、`archive-problems`） |
| 基列 | `place-gilead`, `place-kiriath-benjamin` | **`place-gilead`**（10 次：`scene-02`×2、`scene-19`、`allot-gad`×4、`allot-manasseh-east`×2、`allot-manasseh-west`） |
| 基低斯 | `place-kedesh-judah`, `place-kedesh-naphtali` | **`place-kedesh-naphtali`**（2 次：`scene-19`、`scene-20`） |
| 雅比聶 | `place-jabneel-judah`, `place-jabneel-naphtali` | **`place-jabneel-naphtali`**（1 次：`archive-problems`） |
| 路斯 | `place-bethel`, `place-luz-hittite` | **`place-bethel`**（1 次：`scene-05`） |
| 臨門 | `place-rimmon-simeon`, `place-rimmon-zebulun` | **`place-rimmon-zebulun`**（1 次：`allot-zebulun`） |
| 山地 | `place-judah-hills`, `place-jericho-wilderness`, `place-ephraim-hills` | 0 次（泛稱排除，保留純文字） |
| 亞設 | `place-asher-start`, `place-asher-territory` | 0 次（支派泛稱排除，保留純文字） |
| 耶末 | `place-jarmuth-judah`, `place-jarmuth` | 0 次（未出現或無法單義判定時保留純文字） |
| 迦特臨門 | `place-gath-rimmon-dan`, `place-gath-rimmon-manasseh` | 0 次（論述總稱保留純文字，不誤連單一城市） |
| 巴拉／以帖／以得來／米斯巴／西弗／伯大袞／利合／亞他綠／亞珊／亞實拿／夏瑣／基比亞／梭哥／撒挪亞／隱干寧 | 對應各組同名候補（見規格表） | 0 次（正文中未出現或保留純文字） |
