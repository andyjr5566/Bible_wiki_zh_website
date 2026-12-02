# 階段 4C｜Gemini Hydrogen 修正回報（2026-12-02）

- **執行範圍**：僅修改 `src/`、`index.html`、`tools/out/P4C/` 與本檔 `進度/階段4C_Hydrogen.md`。未改動 `content/`、`spec/`、`tools/qa/`、`scripts/` 或 `src/data/`。
- **前置步驟**：已執行 `npm run content`，並讀畢 `audit/final.md`、`進度/階段4_Neon審查.md`、`進度/階段4_Luna.md`、`進度/階段4_Sol.md` 與 `進度/階段4_Sonnet.md`。

---

## 一、Astra 總審（`audit/final.md`）處理逐項對照

| 總審條目 | 問題摘要 | 怎麼改與檔案路徑 | 驗證與截圖 |
|---|---|---|---|
| **二、2（只用正式資料，停讀舊樣例）** | 西緬舊樣例多算 2 座未定位城，舊 `getPlaceCoord` 會從 `examples.json` 補回座標並顯示「到地圖看」。 | **全面移除 `src/data/examples.json` 在 `src/` 的引用**（[src/ui/data.ts](src/ui/data.ts)、[src/ui/Cards.ts](src/ui/Cards.ts)、[src/map/MapView.ts](src/map/MapView.ts)、[src/ui/VersionModal.ts](src/ui/VersionModal.ts)）。`getPlaceCoord` 改只依 `GEOM.places[id].placed !== false` 回傳座標；西緬第一組以 `CITY_GROUPS` + `getPlaceCoord` 計數，現為 **8 座**（第二組 **1 座**），`place-beth-marcaboth` 與 `place-hazar-susah` 不再出現「到地圖看」。`place-debir` 與 `seg-kanah-*` 改讀正式 `GEOM.places['place-debir']`、`KANAH_SEG_SPECS` 與 `GEOM.parts`。 | `rg -n "examples\|EXAMPLES" src/` 結果為 **0 筆**。`p4c_verification.json` 與 `npm run build`（含 48 項 Vitest）通過。 |
| **二、3（同名地名連結消歧與全站檢查）** | 同名地保留第一筆，致第 20 幕「基低斯」連到猶大南地、「底璧」卡連到迦得底璧，且泛稱可能誤連。 | 在 [src/ui/data.ts](src/ui/data.ts) 分離單一實體（`PLACE_NAME_TO_ID`）與多實體同名清單（`PLACE_SURFACE_TO_IDS`，36 組同名表面字），新增 `PlaceLinkContext` 與 `resolvePlaceSurface()`：依序檢查複數詞保護、句內上下文線索（`CTX_PLACE_HINTS`）、同句或鄰近經節（`ctx.verseRef` 比對 `SPEC_PLACES.refs` / `aliasRefs`）、卡片預設（`CONTEXT_CARD_DEFAULTS`）、當前幕（`SCENE_PLACES`）與支派歸屬（`TRIBES_BY_PLACE_ID`）；仍無法判定即回傳 `null` 保留純文字。泛稱排除 `以色列人的地`、`亞設`、`山地`、`高原`、`曠野`、`平原`。同步傳入 `ctx` 於 [src/ui/contentRenderer.ts](src/ui/contentRenderer.ts)、[src/story/StoryController.ts](src/story/StoryController.ts)、[src/ui/Cards.ts](src/ui/Cards.ts)、[src/ui/Archive.ts](src/ui/Archive.ts)。 | 全站掃描共 **410 筆**不重複情境的 `.jld-place-ref`（163 種表面字），禁用泛稱誤連 **0 筆**。完整同名地名表見**第五節**。 |
| **二、4（西曷河獨立卡片與兩種辨認）** | 點選 `西曷河` 被指向 `place-brook-of-egypt`，顯示「埃及小河」與書15:4，遺失書13:3 與佩盧西亞古汊補充說明。 | 在 [src/ui/data.ts](src/ui/data.ts) 拆出 `NATURAL_BY_PLACE_ID`（僅主詞條 `place-brook-of-egypt`）與 `NATURAL_HIGHLIGHT_BY_PLACE_ID`（保留共用河線 `arish` 高亮），並斷開 `'西曷河'` 綁到 `place-brook-of-egypt` 的別名映射。在 [src/ui/Cards.ts](src/ui/Cards.ts) 為 `place-shihor` 呈現專屬「西曷河」卡，引用 `CONTENT['problem-shihor']`、書13:3、`GEOM.places['place-shihor'].reason` 與「Pelusiac branch of the Nile」另一說切換。 | `tools/out/P4C/10-shihor-dedicated-card.png` |
| **二、5（城邑名冊分類計數）** | 城邑名冊將沿界地標混算進城數，且睚珥顯示成六十對零。 | 在 [src/ui/data.ts](src/ui/data.ts) 為 `CityGroup` / `CityGroupItem` 接上 `kind?: 'city' | 'landmark'`、`countOnly`、`aggregatePlaceId`；在 [src/ui/Archive.ts](src/ui/Archive.ts) 分開顯示「經文寫 X 座城」「逐名列 Y 座城」「沿界 Z 處地標」，睚珥（`manasseh-jair-towns`）顯示「經文記『共六十個』・這節沒有逐城列名」，膠囊後綴改為「還找不到」。 | `tools/out/P4C/11-archive-cities-counts.png` |
| **二、6（利未城對照表顯示各家原句與署名）** | 非「確定」條目（如他納／亞乃）只顯示通用對照說明，看不到 `samples.json` 已附的原句與署名。 | 在 [src/ui/data.ts](src/ui/data.ts) 匯入 `SAMPLES.evidence` 並建立 `EVIDENCE_BY_ID` 與 `formatEvidenceCitation()`；在 [src/ui/Archive.ts](src/ui/Archive.ts) 展開明細及 [src/ui/Cards.ts](src/ui/Cards.ts)「人怎麼住」城卡中，於非 `確定` 項目逐條顯示不確定性理由與各家原句＋署名（如他納 `代上6:70` 黃迦勒與拾穗／《串珠》）。 | `tools/out/P4C/12-archive-levite-taanach.png` |
| **二、7（「實際取得多少」保留同城多事件動作）** | 伯善（同住／作苦工）與耶路撒冷（猶大／便雅憫）等被壓成單一動作記號。 | 在 [src/ui/data.ts](src/ui/data.ts) 為 `TakenRecord` 新增 `actions: TakenActionDetail[]`（保留每筆動作、支派、經節與原文）；[src/map/symbols.ts](src/map/symbols.ts) 加上雙動作次標記（`secondaryAction`）與 `judgesBadgeAction`；[src/map/MapView.ts](src/map/MapView.ts) 地圖符號、無障礙標籤與圖例同步表現多事件；[src/ui/Cards.ts](src/ui/Cards.ts) 逐項列出各書各支派的動作徽章與經節（如伯善 `書17:12/13/16`、耶路撒冷 `士1:8/21`）。 | `tools/out/P4C/08-dark-taken-legend-dual.png` |
| **三（`VersionModal.ts` 公開出處）** | 簡表仍從舊樣例顯示過時的地形出處，未與 `about.yaml` 及 `素材來源.md` 一致。 | 在 [src/ui/VersionModal.ts](src/ui/VersionModal.ts) 移除 `EXAMPLES.sources`，改用正式 `MODAL_SOURCES`，完整列出經文（和合本）、古地名與經緯座標（OpenBible.info、STEP、Pleiades、From Villages to Empires，並附本地校訂與參考文獻）、海岸線與基尼烈海（Natural Earth＋ESA WorldCover 10 m 2021 v200）、地形暈渲（AW3D30、NASADEM、Copernicus GLO-30、SRTM / USGS）。 | 檢視 [src/ui/VersionModal.ts](src/ui/VersionModal.ts) 與 `npm run build` 通過。 |
| **建議改（新手教學文字同步）** | 舊提示仍說「聖經原文」與「在基色旁邊的加拿河」。 | 更新 [src/ui/Coach.ts](src/ui/Coach.ts) 第 1 步與第 3 步預設文案對齊 `content/tutorial.yaml`（「和合本經文」、直接請讀者點「看加拿河這段界線」）。 | `tools/out/P4C/03-desktop-coach-step1.png` |

---

## 二、Neon 設計審查（`進度/階段4_Neon審查.md`）15 項逐項對照

| 編號與嚴重度 | 問題摘要 | 怎麼改與檔案路徑 | 驗證截圖（`tools/out/P4C/`） |
|---|---|---|---|
| **#1（高）** | 手機版河東幕 `亞嫩谷` 漂移至鹽海北端。 | [src/map/MapView.ts](src/map/MapView.ts) 新增 `pickVisibleLinePoint()` 取河谷可視線段中點並為 `arnon` / `jabbok` / `zered` / `kanah` 設定 `staysInPlace: true`；[src/map/labels.ts](src/map/labels.ts) 限制 `staysInPlace` 偏移在原位周邊，避免跨支派漂移。 | `01-mobile-scene02-arnon.png`（`arnonTop: 362.08`，穩定落在南端河谷線旁） |
| **#2（高）** | 第 17 幕「七鬮的結果」缺第二鬮 `西緬`。 | [src/map/MapView.ts](src/map/MapView.ts) 在 Scene 17 將全部七個鬮標籤設為 `labelPriority: 1`；[src/map/labels.ts](src/map/labels.ts) 允許具 `lotNum` 之標籤在擁擠時以外推細引線配置（`allowLeader`），確保七鬮全數顯示且不被城名擠掉。 | `02-desktop-scene17-simeon.png`（`第一鬮`～`第七鬮` 含 `西緬／第二鬮` 全數可見） |
| **#3（高）** | 新手教學與原地小卡（`peek`）定位錯置，橫式與名冊畫面互疊遮擋。 | [src/ui/PeekReturn.ts](src/ui/PeekReturn.ts) 與 [src/styles/ui.css](src/styles/ui.css) 在視窗 `>= 1024px` 且畫面無 `.jld-map-frame`（如名冊區）時為 `.jld-peek` 套用 `.is-right` 改置右下角；[src/ui/Coach.ts](src/ui/Coach.ts) 加入 `.jld-tabbar`、`.jld-stepper`、`[data-action="open-kanah"]` 與 `.jld-peek` 避讓，並於開啟 `peekPlaceId` 時暫隱 `.jld-coach`（防止橫式小螢幕互疊）。 | `03-desktop-coach-step1.png`、`04-desktop-archive-peek-right.png`、`05-landscape-peek-no-coach-overlap.png` |
| **#4（高）** | 工作台微捲或開教學時地圖頂端版本鈕與「＋」放大鈕被分頁列截切。 | [src/ui/Workbench.ts](src/ui/Workbench.ts) 以 `ResizeObserver` 即時量測 `.jld-tabbar` 實際高度更新 `--jld-tabbar-real-h`；[src/styles/layout.css](src/styles/layout.css) 改以 `--jld-tabbar-real-h` 計算 `.jld-workbench-map` `top` 與高度。 | `03-desktop-coach-step1.png`（`tabbarBottom: 109`、`zoomTop: 135.81`、`zoomClipped: false`） |
| **#5（高）** | 手機直式／橫式在「土地怎麼分」選城後，上方切換按鈕把已選城卡擠出視窗。 | [src/ui/Workbench.ts](src/ui/Workbench.ts) 以 `.jld-selected-card-slot` 包裝目前選取的城邑／界段／支派卡；[src/styles/layout.css](src/styles/layout.css) 於手機直式與橫式為該容器設 `order: -1`，將已選卡片固定置於切換器與範例膠囊之前。 | `06-mobile-portrait-split-gezer.png`（`cardTop: 412.39 < stepperTop: 1218.06`） |
| **#6（高）** | 深色模式地區字、水系字、河道光帶與利未／取得符號對比不足。 | [src/styles/tokens.css](src/styles/tokens.css) 提升深色色票（`--jld-unconq: #f29b8e`、`--jld-judges: #ebb65e`、`--jld-water-ink: #a7d6f0`、`--jld-region-ink: #cec4b4`、`--jld-river-major: #6cb8de` 與提亮 `--jld-clan-*`）；[src/ui/data.ts](src/ui/data.ts) `CLAN_META` 改用 CSS 變數；[src/map/MapView.ts](src/map/MapView.ts) 圖例樣本與河道光帶確保藍河線繪於光帶上層。 | `08-dark-taken-legend-dual.png`、`09-dark-live-refuges.png` |
| **#7（中）** | 深色模式實心／空心點加上亮起環難分辨；`scene-10`/`17` 漏確定度圖例。 | [src/map/symbols.ts](src/map/symbols.ts) 將實心點外深描邊收細為 `'2.2'` 拉大白色實心面積；[src/map/MapView.ts](src/map/MapView.ts) 補上 `scene-17` 確定度圖例列並統一用 `var(--jld-unconq)`／`var(--jld-judges)`。 | `02-desktop-scene17-simeon.png`、`08-dark-taken-legend-dual.png` |
| **#8（中）** | 「人怎麼住」勾選六座逃城時河東三座沒標名。 | [src/map/MapView.ts](src/map/MapView.ts) 在 `showRefuge` 開啟時將逃城標籤優先序提升至 `2`（高於一般支派背景標籤的 `4`）並提亮逃城外環，確保全景可辨。**資料限制補充說明**：目前 [src/data/geometry-v1.json](src/data/geometry-v1.json) 中河東三城（`place-golan` 哥蘭、`place-ramoth-gilead` 拉末、`place-bezer` 比悉）皆標 `placed: false`、經緯度為 `null`，依規範不得推測畫點，因此地圖目前僅能標出河西三座逃城（`基低斯`、`示劍`、`希伯崙`）。 | `09-dark-live-refuges.png`（河西 3 座雙環與名稱清楚呈現；河東 3 座無座標已另列給總監） |
| **#9（中）** | 目錄抽屜向下捲動後標題列與關閉鈕捲出畫面。 | [src/styles/ui.css](src/styles/ui.css) 為 `.jld-drawer-head` 設定 `position: sticky; top: 0` 與實心背景、下分隔線及右內距。 | `13-drawer-sticky-head.png` |
| **#10（中）** | 手機直式／橫式頂列與分頁列之間露出後方地圖細縫。 | [src/main.ts](src/main.ts) 動態量測 `.jld-topbar` 實高寫入 `--jld-topbar-h`，[src/styles/layout.css](src/styles/layout.css) 分頁列黏滯基準改用統一變數消除接縫。 | `06-mobile-portrait-split-gezer.png`、`05-landscape-peek-no-coach-overlap.png` |
| **#11（中）** | 「實際取得多少」圖例位置有時跳到右下角蓋住鹽海與亞嫩谷。 | [src/map/MapView.ts](src/map/MapView.ts) 在 `avoidLegendOverlap()` 固定維持左下大海側（不再切換 `.is-right`），並透過 `getUiBlockBoxesCss(false)` 在符號避讓階段預留左下角圖例收合晶片範圍。 | `08-dark-taken-legend-dual.png`（全程固定左下） |
| **#12（中）** | 手機名冊第一欄地名被硬斷行；膠囊仍用「未定位」。 | [src/styles/ui.css](src/styles/ui.css) 為 `#archive-directory .jld-table td:first-child .jld-link-btn` 設 `white-space: nowrap`；[src/ui/Archive.ts](src/ui/Archive.ts) 與 [src/ui/Cards.ts](src/ui/Cards.ts) 統一改為「還找不到」。 | `11-archive-cities-counts.png` |
| **#13（低）** | 難題奇數尾卡留半頁空白；〈關於〉長文缺少分段小標。 | [src/styles/ui.css](src/styles/ui.css) 為 `.jld-archive-problems > article:last-child:nth-child(odd)` 設 `grid-column: 1 / -1`；[src/ui/Archive.ts](src/ui/Archive.ts) 將〈關於這張地圖〉切分為「這張圖怎麼畫」「位置怎麼決定」「出處與授權」三個清楚小標。 | `12-archive-levite-taanach.png`、`14-desktop-about-structured.png` |
| **#14（低）** | 淺色模式 `非利士` 地區字色偏淡。 | [src/styles/map.css](src/styles/map.css) 將地區標籤透明度於淺色模式提高至 `0.78`（深色 `0.94`），統一可讀性。 | `02-desktop-scene17-simeon.png` |
| **#15（低）** | 「以色列人的地業」被底線誤標成地名連結。 | [src/ui/data.ts](src/ui/data.ts) 在 `TRIBE_OR_GENERIC_SKIP` 排除 `以色列人的地` 等泛稱片語與獨立支派／泛地名。 | 見第五節，`以色列人的地` 誤連數為 `0` |

---

## 三、Codex Luna 檢查（`進度/階段4_Luna.md` 第 6 節）

- **快速跳轉**：在 [src/ui/Workbench.ts](src/ui/Workbench.ts) 面板頂端加入「跳到地圖區」（`.jld-wb-skip-map`）跳轉連結，在 [src/main.ts](src/main.ts) 為地圖容器設定 `id="workbench-map-region"` 與 `tabindex="-1"`，讓鍵盤操作者可略過面板內大量控制項直接進入地圖與返回。
- **選取後保留焦點**：在 [src/map/symbols.ts](src/map/symbols.ts) 城點節點補上 `data-place-id`；[src/map/MapView.ts](src/map/MapView.ts) 於透過鍵盤（`Enter` / `Space`）選取城點或界段引發重繪後，依該次識別碼將焦點復位到新繪製的 `[data-place-id]` 或 `[data-segment-id]`，不再退回 `document.body`。
- **同時修正**：[src/map/MapView.ts](src/map/MapView.ts) 在 `animateTo` 每個 `step()` 呼叫 `rerenderCurrent()` 與 `onResize()` 保留選取縮放視域，並於 [src/map/labels.ts](src/map/labels.ts) 補強文字描邊外框邊界與叢集微粒避讓內距。
- **驗證紀錄**：`p4c_verification.json` 記錄按下 `Enter` 選取 `place-gezer` 後，`kbdFocusRetainedPlaceId: "place-gezer"`。

---

## 四、建置、全站檢查與截圖成果（全部於最後一次改檔後執行）

- **`npm run build`**（`npm.cmd run build`）：exit `0`；`tsc --noEmit` **0** 錯誤；Vitest **7** 個測試檔、**48 / 48** 項通過（`0` 略過）；`dist/index.html` 為 **1,786,137 bytes**（gzip **826,565 bytes**）。
- **`node tools/qa/fullsite-audit.mjs`**：共掃描 **123** 張截圖：
  - `mapOverlapPairs`: **0**
  - `tribeNameOverlapPairs`: **0** / `tribeNameCoveredPairs`: **0**
  - `selectedPlaceOverlapPairs`: **0** / `selectedPlaceCoveredPairs`: **0**
  - `panelOcclusions`: **0** / `panelCoversTribeNames`: **0** / `panelCoversSelectedPlaces`: **0** / `panelCoversSurveyors`: **0**
  - `wheelNoReaction`: **0** / `ctrlWheelDriftOverHalfPixel`: **0**
  - `naturalStyleVariations`: **0**
  - `consoleErrors`: **0**
  - `horizontalOverflowScreens`: **0**
  - `clippedTextElements`: **0**
  - `verseRepetitions`: **6**（詳見第六節待辦，原因位於不可改動的 `content/`）
- **`tools/out/P4C/` 驗證截圖（共 13 張 PNG＋`p4c_verification.json`）**：
  - `01-mobile-scene02-arnon.png`
  - `02-desktop-scene17-simeon.png`
  - `03-desktop-coach-step1.png`
  - `04-desktop-archive-peek-right.png`
  - `05-landscape-peek-no-coach-overlap.png`
  - `06-mobile-portrait-split-gezer.png`
  - `08-dark-taken-legend-dual.png`
  - `09-dark-live-refuges.png`
  - `10-shihor-dedicated-card.png`
  - `11-archive-cities-counts.png`
  - `12-archive-levite-taanach.png`
  - `13-drawer-sticky-head.png`
  - `14-desktop-about-structured.png`

---

## 五、全站同名地名連結清查表

以最後建置完成的 `dist/index.html` 在無頭 Chrome 掃描全數 21 幕（`data-scene`）、名冊與難題整理區（`#archive-*`）及工作台可開啟之支派／地點／界段卡，去除共用側欄重複計算後，共有 **410 筆** `.jld-place-ref`（涵蓋 **163 種**表面字）。

以下列出 `spec/places.yaml` 與 `geometry-v1.json` 全部 **36 組**對應多個 `place.id` 之同名地名表面字，加上本次特別拆開的 **`西曷河` / `埃及小河`**：

| 地名表面字 | 規格中的候選地點 ID | 網站實際出現與連結目標（次數與所在幕次／卡片） |
|---|---|---|
| 他普亞 | `place-tappuah-judah`, `place-tappuah-ephraim` | **`place-tappuah-ephraim`**（7 次：`scene-05`、`allot-ephraim`、`allot-manasseh-west`、`seg-kanah-01`×4） |
| 吉甲 | `place-gilgal`, `place-gilgal-adummim` | **`place-gilgal`**（1 次：`scene-03`） |
| 西曷河 | `place-shihor` | **`place-shihor`**（4 次：`scene-01`、`archive-problems`×3） |
| 伯示麥 | `place-beth-shemesh-aaron`, `place-beth-shemesh-issachar`, `place-beth-shemesh-naphtali` | **`place-beth-shemesh-aaron`**（2 次：`scene-04`、`allot-judah`）；**`place-beth-shemesh-issachar`**（1 次：`scene-13`） |
| 亞弗 | `place-aphek-north`, `place-aphek-asher` | **`place-aphek-north`**（1 次：`scene-01`） |
| 亞革悉 | `place-achzib-judah`, `place-achzib-asher` | **`place-achzib-asher`**（1 次：`scene-14`） |
| 亞羅珥 | `place-aroer-arnon`, `place-aroer-rabbah` | **`place-aroer-arnon`**（3 次：`scene-02`×2、`allot-reuben`）；**`place-aroer-rabbah`**（1 次：`scene-02` 亞捫人前的亞羅珥） |
| 底璧 | `place-debir-gad`, `place-debir-judah-border`, `place-debir` | **`place-debir`**（2 次：`place-debir` 專卡×2） |
| 拉巴 | `place-rabbah-ammon`, `place-rabbah-judah` | **`place-rabbah-ammon`**（1 次：`scene-02`） |
| 拉瑪 | `place-ramah-benjamin`, `place-ramah-asher`, `place-ramah-naphtali` | **`place-ramah-asher`**（1 次：`scene-14`） |
| 亭納 | `place-timnah-border`, `place-timnah-hill-country` | **`place-timnah-border`**（1 次：`allot-judah`） |
| 耶斯列 | `place-jezreel-judah`, `place-jezreel-issachar` | **`place-jezreel-issachar`**（2 次：`scene-13`、`allot-issachar`） |
| 迦密 | `place-carmel-judah`, `place-mount-carmel` | **`place-mount-carmel`**（2 次：`scene-14`、`archive-problems`） |
| 埃及小河 | `place-brook-of-egypt` | **`place-brook-of-egypt`**（5 次：`scene-04`、`archive-problems`×4） |
| 基列 | `place-gilead`, `place-kiriath-benjamin` | **`place-gilead`**（10 次：`scene-02`×2、`scene-19`、`allot-gad`×4、`allot-manasseh-east`×2、`allot-manasseh-west`） |
| 基低斯 | `place-kedesh-judah`, `place-kedesh-naphtali` | **`place-kedesh-naphtali`**（2 次：`scene-19`、`scene-20`） |
| 雅比聶 | `place-jabneel-judah`, `place-jabneel-naphtali` | **`place-jabneel-naphtali`**（1 次：`archive-problems`） |
| 路斯 | `place-bethel`, `place-luz-hittite` | **`place-bethel`**（1 次：`scene-05`） |
| 臨門 | `place-rimmon-simeon`, `place-rimmon-zebulun` | **`place-rimmon-zebulun`**（1 次：`allot-zebulun`） |
| 山地 | `place-judah-hills`, `place-jericho-wilderness`, `place-ephraim-hills` | 0 次（泛稱排除，保留純文字） |
| 亞設 | `place-asher-start`, `place-asher-territory` | 0 次（支派泛稱排除，保留純文字） |
| 巴拉 | `place-kiriath-jearim`, `place-baalah-negeb`, `place-parah`, `place-balah`, `place-baalath-dan` | 0 次（未出現於連結文本或無法單義判定時保留純文字） |
| 以帖 | `place-ether-judah`, `place-ether` | 0 次（同上） |
| 以得來 | `place-edrei-bashan`, `place-edrei-naphtali` | 0 次（同上） |
| 米斯巴 | `place-mizpeh-judah`, `place-mizpeh-benjamin` | 0 次（同上） |
| 西弗 | `place-ziph-negeb`, `place-ziph-hill-country` | 0 次（同上） |
| 伯大袞 | `place-beth-dagon-judah`, `place-beth-dagon-asher` | 0 次（同上） |
| 利合 | `place-rehob-ebron`, `place-rehob` | 0 次（同上） |
| 亞他綠 | `place-ataroth-archites`, `place-ataroth-east` | 0 次（同上） |
| 亞珊 | `place-ashan-judah`, `place-ashan` | 0 次（同上） |
| 亞實拿 | `place-ashnah-zorah`, `place-ashnah-keilah` | 0 次（同上） |
| 耶末 | `place-jarmuth-judah`, `place-jarmuth` | 0 次（同上） |
| 迦特臨門 | `place-gath-rimmon-dan`, `place-gath-rimmon-manasseh` | 0 次（名冊純文字，卡片內亦不誤連） |
| 夏瑣 | `place-hazor-negeb`, `place-kerioth-hezron`, `place-hazor-naphtali` | 0 次（同上） |
| 基比亞 | `place-gibeah-judah`, `place-gibeah-benjamin` | 0 次（同上） |
| 梭哥 | `place-socoh-lowland`, `place-socoh-hill-country` | 0 次（同上） |
| 撒挪亞 | `place-zanoah-lowland`, `place-zanoah-hill-country` | 0 次（同上） |
| 隱干寧 | `place-en-gannim-judah`, `place-en-gannim` | 0 次（同上） |

> 同名地名同幕／同網站依情境分連案例：`亞羅珥`（第 2 幕同時連往 `place-aroer-arnon` 與 `place-aroer-rabbah`）與 `伯示麥`（第 4 幕與猶大卡連往 `place-beth-shemesh-aaron`，第 13 幕連往 `place-beth-shemesh-issachar`）。其餘所有已解析表面字均 100% 指向單一正確實體，無「以色列人的地」誤連，也無舊版錯連。

---

## 六、交給總監／其他工種處理的事項（不在本階段改動範圍內）

1. **可刪除的舊資料檔（已確認 `src/` 零引用）**：
   - `src/data/examples.json`（階段 4C 已完全拔除全部引用）
   - `src/data/geometry-v0.json`（僅存靜態資料夾，無任何程式碼引用）
2. **`fullsite-audit.mjs` 的 `verseRepetitions: 6`**：
   - 經檢查皆源自 `content/`（非本次 Hydrogen 可修改範圍）：
     - `content/cards/scene-02.yaml`（書13:16 原文片語「從亞嫩谷邊的亞羅珥和」於長文／展開區塊重複檢測）
     - `content/cards/scene-18.yaml`（書19:50 原文片語「了以法蓮山地的亭拿西拉」）
   - 建議總監或 Sonnet／QA 確認此重複字串是否屬允許的經文引述。
3. **河東三座逃城座標（`Neon #8`）**：
   - `src/data/geometry-v1.json` 中 `place-golan`、`place-ramoth-gilead`、`place-bezer` 均標為 `placed: false`（`lon: null, lat: null`）。若希望「人怎麼住」勾選六座逃城時河東也出現標記，需由 Sol 或規格裁決提供候選座標。
