# 階段 4F 回報：會幕記號重畫、示羅記號全站一致、山地只標地區名

- **工作單元**：P4-F（Hydrogen / Antigravity）
- **遵守範圍**：只改 `src/`（不含 `src/data/`）、`tools/out/P4F/` 與本檔 `進度/階段4F_Hydrogen.md`；未改動 `src/data/`、`content/`、`spec/`、`tools/qa/`、`scripts/`。

---

## 一、改動摘要與修改檔案

### 1. 重畫示羅會幕記號（與山峰三角、`⚠` 警示標示區隔）＋圖例同步
- **修改檔案**：[src/map/symbols.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/map/symbols.ts#L161-L234)、[src/map/MapView.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/map/MapView.ts#L2394-L2535)
- **問題根因**：原本 `createShilohTentMarker` 僅由正三角形加中間一條直線構成，視覺上接近山峰記號（`createMountainMarker`）與警告符號（`⚠`）。
- **修法**：
  1. 重新設計 `createShilohTentMarker` 為平脊斜頂帳幕剪影：水平屋脊橫梁（`-3.8..3.8, -8.5`）、微弧展開兩翼帆蓋（`Q` 弧線至 `±10.8, 6.5`）、左右牽繩與地樁（`±14.6`）、底部營地基線（`±12.5, 6.5`）及中央實心深色拱形帳門開口；全部框線包覆 `--jld-halo` 邊暈，並保留 `wrapAnchor` 的 `mentioned`／`selected` 環及 `glow`（第 9 幕回示羅高亮）。
  2. 在 `MapView` 新增 `mkShilohLegendIcon()` 繪製同步的迷你會幕 SVG，並於故事第 6–9 幕、第 10–16 幕與工作台 `split`（土地怎麼分）圖例同步加入「示羅（會幕）」列。

### 2. 全站示羅記號一律使用會幕記號
- **修改檔案**：[src/map/MapView.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/map/MapView.ts#L348-L390)（`selectCappedMentions`）、[src/map/MapView.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/map/MapView.ts#L2110-L2400)（故事各幕與共用 helper）、[src/map/MapView.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/map/MapView.ts#L2880-L3330)（工作台三分頁）
- **問題根因**：
  - 故事第 20 幕未單獨繪製示羅，落入 `activeMentions` 迴圈並直接呼叫 `createCityMarker`，因此顯示為一般城點；且 `selectCappedMentions` 曾因 42px 半徑把距離相近的 `place-ephraim-hills` 與 `place-shiloh` 互相擠掉。
  - 工作台 `live` 的 `selectedPlaceId` fallback 與 `taken` 的 `refPid`（「示羅」「伯特利」）及 `selectedPlaceId` fallback 也直接呼叫 `createCityMarker`。
- **修法**：
  1. 新增共用方法 `createStandardPlaceMarker`，依 `placeId === 'place-shiloh'` 或 `getSameSiteIds(placeId).includes('place-shiloh')` 統一導向 `createShilohTentMarker`，其餘城鎮才用 `createCityMarker`。
  2. 套用於：故事第 6–9 幕（`r = returnGlow ? 21 : 15`）、第 10–16 幕（`r = 15`）、第 18 幕（`r = 15`）、故事 `activeMentions` 迴圈（含第 20 幕 `mentioned: true`、`r = 15`、`priority: 2`），以及工作台 `split`、`live`（選取 fallback）與 `taken`（參考點與選取 fallback）。
  3. 修正 `selectCappedMentions`：將 `isRegionLabelPlace`（純地區字）與點位記號分開做 42px 排他判定，並提高 `place-shiloh` 與 `labelOnly` 地區權重，避免第 20 幕互相擠掉。

### 3. `以法蓮山地` 與全站地區／曠野／平原／南地只標純地區字
- **修改檔案**：[src/ui/data.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/ui/data.ts#L199-L206)、[src/map/MapView.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/map/MapView.ts#L101-L115)、[src/map/MapView.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/map/MapView.ts#L1525-L1600)、[src/map/labels.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/map/labels.ts#L252-L278)
- **問題根因**：
  - `MAJOR_NATURAL_IDS` 仍留有 `place-ephraim-hills`，且各地區過濾條件散見多處（`category === '地區' || category === '曠野' || labelOnly` 不一致）。
  - 工作台 `split` 選中 `place-ephraim-hills` 時，因其座標靠近示羅帳幕與周邊城點，`labels.ts` 原本只試 11 個窄位移且不會對 `centerAnchor` 進一步外推，導致已選取的「以法蓮山地」在全覽比例下反而不出現。
- **修法**：
  1. 在 `src/ui/data.ts` 新增 `isRegionLabelPlace(placeId)`，依 `GEOM.places[id]`（`labelOnly || category === '地區' || category === '曠野'`，必要時 fallback 至 `PLACE_BY_ID`）統一判定，不依字尾猜測。
  2. 在 `MapView.ts` 的 `renderNaturalLayer` 步驟 3／步驟 4、故事 `activeMentions`、工作台 `wbMentionPlaces`、`split` 候選城過濾、`live` 選取 fallback、`taken` 的 `bySite` 與選取 fallback，全部統一改用 `isRegionLabelPlace`；並自 `MAJOR_NATURAL_IDS` 移除 `place-ephraim-hills`。
  3. 普查全站 12 筆 `地區`／`曠野`／`labelOnly` 地點（含 `以法蓮山地`、`猶大山地`、`猶大曠野`、`拿弗他利山地`、`尋的曠野`、`非利士`、`摩押平原`、`南地`、`高原`、`耶斯列平原`、`亞拉巴`、`加利利`）皆由資料欄位判定只出純地區字（`jld-map-label--region`）；9 筆真正山峰（`黑門山`、`迦密`、`他泊`等 `GEOM.natural` `kind === 'mountain'`）維持山峰記號。
  4. 在 `src/map/labels.ts` 為 `centerAnchor` 且無導線的已選取／經文提及地區標籤補上多半徑（`54 / 72 / 92 px`）零碰撞外推搜尋；選取「以法蓮山地」時可在鄰近空隙穩定顯示並保持琥珀提及底線。

---

## 二、建置與全站機械檢查結果

於最終程式修改後依序執行：

1. `npm.cmd run build`（`tsc --noEmit` + `vitest run` + `scripts/build-site.mjs`）
   - 結果：**通過**（8 個測試檔、51 項測試全數通過；`dist/index.html` 產出 `1,829,730 bytes`，gzip `839,737 bytes`）。
2. `node tools/qa/fullsite-audit.mjs`
   - `screenshots`: 123
   - `mapOverlapPairs`: 0
   - `tribeNameOverlapPairs`: 0
   - `tribeNameCoveredPairs`: 0
   - `selectedPlaceOverlapPairs`: 0
   - `selectedPlaceCoveredPairs`: 0
   - `panelOcclusions`: 0
   - `panelCoversTribeNames`: 0
   - `panelCoversSelectedPlaces`: 0
   - `panelCoversSurveyors`: 0
   - `verseRepetitions`: 6（維持既有設計預留數）
   - `wheelNoReaction`: 0
   - `ctrlWheelDriftOverHalfPixel`: 0
   - `naturalStyleVariations`: 0
   - `consoleErrors`: 0
   - `horizontalOverflowScreens`: 0
   - `clippedTextElements`: 0

---

## 三、截圖檔名與實測檢查（`tools/out/P4F/`）

| 檔名 | 視角／主題／畫面 | 查驗結果 |
| --- | --- | --- |
| [desktop-scene-06.png](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/tools/out/P4F/desktop-scene-06.png) | 桌機淺色・故事第 6 幕 | 示羅顯示新版平脊帳幕＋牽繩＋地樁，左下圖例同步「示羅（會幕）」。 |
| [desktop-scene-07-light.png](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/tools/out/P4F/desktop-scene-07-light.png) | 桌機淺色・故事第 7 幕 | 新會幕記號與淺色羊皮紙底圖、21 位勘測者及同步圖例清楚好讀。 |
| [desktop-scene-07-dark.png](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/tools/out/P4F/desktop-scene-07-dark.png) | 桌機深色・故事第 7 幕 | 邊暈反轉清楚，與迦密、黑門山三角符號明確區隔。 |
| [shiloh-closeup-light.png](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/tools/out/P4F/shiloh-closeup-light.png) | 桌機淺色・示羅近景放大 | 平脊斜頂、拱形帳門、兩側拉繩地樁與選取外環線條銳利明確。 |
| [desktop-scene-09.png](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/tools/out/P4F/desktop-scene-09.png) | 桌機淺色・故事第 9 幕 | 二十一人帶冊回示羅，會幕記號清楚無重疊。 |
| [desktop-scene-18.png](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/tools/out/P4F/desktop-scene-18.png) | 桌機淺色・故事第 18 幕 | 示羅使用新會幕記號；「以法蓮山地」僅為純地區字＋琥珀底線，無點無三角。 |
| [desktop-scene-19.png](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/tools/out/P4F/desktop-scene-19.png) | 桌機淺色・故事第 19 幕 | 「以法蓮山地」「猶大山地」「拿弗他利山地」均為純地區字，無山峰三角。 |
| [desktop-scene-20.png](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/tools/out/P4F/desktop-scene-20.png) | 桌機淺色・故事第 20 幕 | 示羅改以會幕記號（含提及外環）繪出，不再誤畫成一般城點。 |
| [desktop-wb-split-ephraim-hills.png](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/tools/out/P4F/desktop-wb-split-ephraim-hills.png) | 桌機工作台 `split` 選中以法蓮山地 | 示羅為會幕記號；「以法蓮山地」以純地區字高亮顯示，無點無三角。 |
| [desktop-wb-live-shiloh.png](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/tools/out/P4F/desktop-wb-live-shiloh.png) | 桌機工作台 `live` 選中示羅 | 示羅以會幕記號＋選取紅環顯示，與周圍利未城記號一致。 |
| [desktop-wb-taken-shiloh.png](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/tools/out/P4F/desktop-wb-taken-shiloh.png) | 桌機工作台 `taken` 選中示羅 | 示羅從 `refPid` 與選取 fallback 一致繪為會幕記號。 |
| [mobile-scene-07.png](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/tools/out/P4F/mobile-scene-07.png) | 手機直式 `390×844` 第 7 幕 | 新會幕記號在手機比例下屋脊、帳門與拉繩清晰。 |
| [mobile-scene-19.png](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/tools/out/P4F/mobile-scene-19.png) | 手機直式 `390×844` 第 19 幕 | 「以法蓮山地」維持純地區字＋琥珀底線。 |
