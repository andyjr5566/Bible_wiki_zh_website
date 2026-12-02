# 階段 5B 回報（Hydrogen）

完成時間：2026-12-02

針對總監檢視 `tools/out/P5A/mobile-390x844-scene07-gather.png` 指出的問題——「他泊」被避讓推上基尼烈海湖面、「迦密」飄離三角形過遠——已就全站地名標籤的近距約束、水面避讓與中繼資料屬性做全類修正，並維持 5A 全部穩定性成果。

---

## 一、全面修正內容與修改檔案

### 1. 地名標籤貼緊自身記號、短引線與優雅隱名（`src/map/labels.ts`、`src/map/MapView.ts`）

- **`src/map/labels.ts`**
  - 新增 `labelFontSize()` 與更貼近實際 SVG 字高（`fs * 0.98 + 2.5` 上緣、`fs * 0.30 + 2.5` 下緣）的 `makeTextBox()`，消除以往因固定 `+8px` 估算高度過大而將上下候選格退太遠的問題。
  - 點狀記號第 1 階段 8 方位改用緊貼間距（`closeGap = isMobile ? 4.5 : 5.5` px），使文字外緣與記號中心距離嚴格落在 `symR + 4.5..6.5 px` 以內，低於上限（手機 `<= symR + 8 px`、桌機 `<= symR + 10 px`）；並區分自身記號框（`isOwnSym` `pad = 0.5`）與其他符號／文字（`pad >= 4`），避免因自身符號框過度外推。
  - 第 2 階段縮短並限制外推條件：僅「選取中 (`priority === 1`)／經文提及 (`mentioned`)／高優先重要地標 (`priority <= 4`, `leaderCount < 5`)」可於記號附近（`symR + 14..30 px`，選取目標最多 `symR + 50 px`）以 `clipLeaderEnd` 畫出不交叉細引線拉出，且凡超過 `symR + 7.5/9.5 px` 必須具備有效引線；不重要地標（如未於該幕提及的一般山峰）放不下時即優雅隱名，絕不飄遠。
  - 移除區域／支派標籤原先無引線卻外推 `54–92 px` 的 `extraRadii` 迴圈，僅允許短距離平移避讓。
- **`src/map/MapView.ts`**
  - 校正山峰（`nat-mtn-*` 未提及小峰 `symbolRadiusCss: 6.5 / 7.5`、選取／提及大峰 `15`）與「實際取得多少」分頁 `multi` 確定度城點（如「迦特」含外虛線環半徑 `isMobile ? 12 : 11`、`taken` 預設 `isMobile ? 8.5 : 7.5`），使碰撞框、DOM 符號半徑與文字貼距一致且 0 重疊。

### 2. 陸地地名避開海面／湖面（`src/map/labels.ts`、`src/map/MapView.ts`）

- **`src/map/MapView.ts`**
  - 模組載入時從 `GEOM.natural['mediterranean' | 'galilee' | 'dead-sea'].waterMask` 預先投影快取三塊水體多邊形 `WATER_POLYS_SVG`，並於基底層 `<path class="jld-water-poly">` 加上 `data-water-id`。
  - 僅「大海」、「基尼烈海」、「鹽海」三個水體標籤設定 `allowOnWater: true`，將 `WATER_POLYS_SVG` 傳入 `renderStory` 與 `renderWorkbench` 的兩處 `layoutLabels` 呼叫。
- **`src/map/labels.ts`**
  - 新增 `boxIntersectsWater()`（多邊形包圍盒快篩＋3×3 網格點與線段交叉檢查），於 `fitsAll()` 內拒絕任何會壓進海面或湖面的陸地地名候選位置；同時為 `centerAnchor`（地區／支派／河谷，例如海岸的「非利士」、死海口的「亞嫩谷」、狹窄河段的「約但河」與「以薩迦」）補充就近內陸偏移候選，自動避開水面。

### 3. 每個標籤輸出錨點與性質屬性 ＋ 全站機械量測（`src/map/labels.ts`、`tools/qa/label-proximity-audit.mjs`）

- **`src/map/labels.ts`**
  - `layoutLabels()` 於每個 `<g[data-lbl-id]>` 輸出：`data-anchor-x`、`data-anchor-y`、`data-symbol-r`、`data-has-leader`、`data-anchor-kind`（`'point' | 'area'`）與 `data-land-water-role`（`'land' | 'water'`）。
- **`tools/qa/label-proximity-audit.mjs`（新增腳本）**
  - 遍歷三種視窗（桌機 1440×900、手機直式 390×844、手機橫式 844×390）×（21 幕＋工作台 3 分頁 × 4 選取態）共 99 個畫面，透過 SVG `.jld-labels-layer` 與 `.jld-water-poly` 的 `getScreenCTM()` 與 `SVGGeometryElement.prototype.isPointInFill()` 實測：
    1. 無引線且距離超過上限（點狀 `symR + 8 px` 手機／`symR + 10 px` 桌機；區域 `> 48 px`）的次數；
    2. 陸地地名壓在海／湖水面的次數；
    3. 是否缺少 `data-anchor-x/y` 屬性。

---

## 二、修改前 vs 修改後量化數據對照

基準檔案：`tools/out/P5B/baseline-before.json`（改前）與 `tools/out/P5B/label-proximity-audit.json`（改後），皆涵蓋 3 種視窗 ×（21 幕＋12 工作台畫面）共 `99` 個畫面。

| 指標 | 修改前（Before） | 修改後（After） |
|---|---:|---:|
| 檢查畫面總數 (`screensChecked`) | `99` | `99` |
| 受檢標籤總數 (`labelsChecked`) | `1187` | `1217` |
| 缺少 `data-anchor-x/y` 標籤數 (`missingAnchorAttrs`) | `1187` | `0` |
| **標籤距記號超過上限且無引線** (`overLimitNoLeaderCount`) | **`323`** | **`0`** |
| 區域標籤無引線偏移過遠 > 48px (`areaTooFarNoLeaderCount`) | `0` | `0` |
| **陸地地名壓在水面** (`landOnWaterCount`) | **`221`** | **`0`** |

改前常見違例示例：`他泊`（手機第 7 幕距記號 `19.43 px > 13.97 px` 且落在 `galilee` 水面）、`迦密`（手機第 7 幕 `19.37 px` 且高出山峰／壓入 `mediterranean` 37 次）、`黑門山`（36 次）、`非利士`（壓入 `mediterranean` 54 次）、`亞嫩谷`（壓入 `dead-sea` 31 次）、`約但河`（15 次）、`希伯崙`（概覽縮放下右緣伸入 `dead-sea` 7 次）。改後上述全部歸 **0**。

---

## 三、建置與各項自動化檢查結果（皆於最後一次修改後執行）

1. **`npm.cmd run build`**
   - `tsc --noEmit`：0 errors
   - `vitest run`：8 個測試檔、51 項測試全數通過
   - `vite build` + `build-site.mjs`：完成單檔建置（`dist/index.html`）
2. **`node tools/qa/label-proximity-audit.mjs`**
   - `99` 畫面、`1217` 標籤：`missingAnchorAttrs: 0`、`overLimitNoLeaderCount: 0`、`areaTooFarNoLeaderCount: 0`、`landOnWaterCount: 0`。
3. **`node tools/qa/fullsite-audit.mjs`**（[階段2D_Luna檢查.md](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/進度/階段2D_Luna檢查.md)，123 張截圖）
   - 全類別為 `0`（`mapOverlapPairs: 0`、`panelOcclusions: 0`、`wheelNoReaction: 0`、`ctrlWheelDriftOverHalfPixel: 0`、`naturalStyleVariations: 0`、`consoleErrors: 0`、`horizontalOverflowScreens: 0`、`clippedTextElements: 0`），`verseRepetitions: 6`。
4. **`node tools/qa/mobile-scroll-audit.mjs`**（[mobile-scroll-audit.json](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/tools/out/P5A/mobile-scroll-audit.json)）
   - 5A 成果無退步：`sameSceneLabelOscillations: 0`、`sameSceneSvgRebuilds: 0`、`totalSvgRebuilds: 20`、`slowFramesOver50ms: 2`、`touchScrollPillStuck: false`、`dismissAfterScroll: true`、`pillLabelOverlaps: 0`，三視窗第 7–9 幕 `labelOverlapCount: 0`。

---

## 四、產出檔案與驗證截圖清單

新增／修改：
- 程式：`src/map/labels.ts`、`src/map/MapView.ts`
- 量測腳本：`tools/qa/label-proximity-audit.mjs`（未改動 `fullsite-audit.mjs` 與 `src/data/`）

`tools/out/P5B/` 內量測與截圖檔案：
- 量測 JSON：`baseline-before.json`、`label-proximity-audit.json`
- 手機直式 390×844（DPR 3、深色模式）：
  - `mobile-390x844-scene02.png`（約但河東分地：亞嫩谷與約但河皆完全離開湖面、非利士在陸地上）
  - `mobile-390x844-scene05.png`（約瑟支派：迦密與他泊緊貼各自山峰三角形）
  - `mobile-390x844-scene07.png`（示羅勘地出發：他泊貼緊山峰左下且完全離開基尼烈海）
  - `mobile-390x844-scene13.png`（第三、四鬮：他泊與迦密緊貼山峰、以薩迦避開湖面）
  - `mobile-390x844-scene15.png`（拿弗他利：拿弗他利與諸城緊貼記號且不壓湖面）
  - `mobile-390x844-tab-live-levite.png`（工作台「人怎麼住」利未城與六座逃城）
- 桌機 1440×900：
  - `desktop-1440x900-scene07.png`（桌機第 7 幕全區山峰／地名緊貼記號）
  - `desktop-1440x900-scene17.png`（桌機第 17 幕七鬮總覽各支派名避開湖海）
  - `desktop-1440x900-tab-live-levite.png`（桌機工作台「人怎麼住」利未城全覽）
