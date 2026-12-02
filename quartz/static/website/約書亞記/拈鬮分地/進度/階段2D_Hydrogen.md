# 階段 2D 實作回報（Hydrogen）

完成日期：2026-12-02

依據 [`tasks/P2-D-hydrogen.md`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/tasks/P2-D-hydrogen.md)、[`設計稿.md`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/%E8%A8%AD%E8%A8%88%E7%A8%BF.md) 第 10 節與 [`進度/階段2D_Luna檢查.md`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/%E9%80%B2%E5%BA%A6/%E9%9A%8E%E6%AE%B52D_Luna%E6%AA%A2%E6%9F%A5.md)，已完成全站 21 幕與工作台三分頁（桌機 1440×900、手機直式 390×844、手機橫式 844×390）的系統性重整與修正。

## 一、全站機械檢查（修前 → 修後）

依 [`tools/qa/fullsite-audit.mjs`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/tools/qa/fullsite-audit.mjs) 對建置後 [`dist/index.html`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/dist/index.html) 實測 123 張畫面、15 次一般滾輪與 3 次 Ctrl+滾輪：

| 檢查項目 | 修前（baseline） | 修後（本輪最終） |
| --- | ---: | ---: |
| 畫面截圖總數 | 123 | 123 |
| 地圖文字／符號外框交疊（`mapOverlapPairs`） | 4,870 | **0** |
| 支派名交疊（`tribeNameOverlapPairs`／被蓋） | 714（被蓋 52） | **0（被蓋 0）** |
| 選取地點交疊（`selectedPlaceOverlapPairs`／被蓋） | 94（被蓋 15） | **0（被蓋 0）** |
| 面板與地圖地物交疊（`panelOcclusions`） | 552 | **0** |
| 面板遮支派名／選取地點／21 人 | 12 ／ 8 ／ 8 | **0 ／ 0 ／ 0** |
| 一般滾輪無反應（`wheelNoReaction`） | 0 | **0** |
| 一般滾輪於地圖區域捲動頁面（3 視窗 `pageScrollYDelta` / `mapZoomChanged`） | 0px / 有縮放 | **520px / 未縮放** |
| Ctrl+滾輪游標點位移 > 0.5px（`ctrlWheelDriftOverHalfPixel`） | 3（79.5px / 10.89px / 12.14px） | **0（0.10px / 0.13px / 0.11px）** |
| 自然地物樣式差異（`naturalStyleVariations`） | 25 | **0** |
| 主控台錯誤（`consoleErrors`） | 0 | **0** |
| 橫向溢出畫面（`horizontalOverflowScreens`） | 0 | **0** |
| 可見裁切文字（`clippedTextElements`） | 0 | **0** |
| 經文／說明重複片段（`verseRepetitions`） | 84 | 3（註） |

> 註：Sonnet 已於前一階段將卡片與幕導讀去重並更新 `src/data/content.json`（見 [`進度/階段2D_Sonnet.md`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/%E9%80%B2%E5%BA%A6/%E9%9A%8E%E6%AE%B52D_Sonnet.md)）；`verseRepetitions: 3` 為第 2 幕 `書13:16`「是亞嫩谷邊的亞羅珥和」與既定導讀文本「從亞嫩谷邊的亞羅珥和」的 10 字邊界重疊（三個視窗各 1 筆），依任務邊界不修改內容文字。

## 二、各項目實作摘要

1. **自然地物樣式一貫化與移除膠囊方框（§10.1）**
   - 改動 [`src/styles/tokens.css`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/styles/tokens.css)、[`src/styles/map.css`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/styles/map.css)、[`src/map/labels.ts`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/map/labels.ts) 與 [`src/map/MapView.ts`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/map/MapView.ts)。
   - 完全移除 `.jld-mention-pill-bg` 與河線加粗；水系、湖海、山脈在全站維持同一字級、字型、描邊與線寬。當幕提及水系改於河線底下襯 5px 寬柔和琥珀光帶與文字下方 1.6px 琥珀底線，山峰於符號外加 r=15 暖光暈與底線，城點保留無框 `#fff5db` 4.5px 光暈＋1.8px 底線。

2. **城點確定度三態視覺編碼與白話圖例（§10.2）**
   - 於 [`src/ui/data.ts`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/ui/data.ts) 新增 `getPlaceCertainty()` 依 `placed`／`mode`／`confidence`／`alternatives` 分出三態，並在 [`src/map/symbols.ts`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/map/symbols.ts) 套用至一般城點、利未四十八城與取得層符號：
     - 位置較確定：實心圓點（或實心幾何標）
     - 大概在這一帶：空心粗邊圓（選中時於 `#layer-fills-halos` 顯示 `spanKm` 淡半透明範圍虛線圈）
     - 可能有好幾說：內點＋外圍虛線環（選中時展開虛線連線與候補位置「另一說」圓圈）
   - 圖例底欄加入白話 SVG 圖示說明（「位置較確定 / 大概在這一帶 / 可能有好幾說」），無「可信度高／中／低」等術語。

3. **經文 ↔ 地圖互動連動與畫面外邊緣膠囊（§10.3）**
   - 於 [`src/ui/data.ts`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/ui/data.ts)、[`src/ui/contentRenderer.ts`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/ui/contentRenderer.ts)、[`src/story/StoryController.ts`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/story/StoryController.ts)、[`src/ui/Cards.ts`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/ui/Cards.ts) 與 [`src/ui/Workbench.ts`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/ui/Workbench.ts) 將大字經文、展開經文與導讀內文地名標示為 `.jld-place-ref` 虛底線互動詞，連接 `MapView.highlightPlace()` / `clearHighlight()`。
   - 目標在畫面內時於第七層 `#layer-interactive` 顯示徑向暖光＋單次擴散漣漪（`jld-ripple-once`，動態關閉時顯示靜態光環）；目標在畫面外時於地圖邊緣顯示八方位箭頭膠囊（`.jld-edge-pill`），點擊僅平移地圖，絕不捲動頁面；未定位地點顯示短提示訊息。

4. **SVG 嚴格七層排序與聚落光暈隔離（§10.4）**
   - `MapView` 依序輸出 `#layer-relief` → `#layer-fills-halos` → `#layer-hydro` → `#layer-boundaries` → `#layer-markers` → `.jld-labels-root` → `#layer-interactive`。
   - 城群光暈改以支派獨立群組搭配 `isolation: isolate` 與容器上限 `opacity <= 0.26`（深色主題 `0.22`），確保光暈不疊加超標亦不蓋住河線與界線。

5. **全站無旁路碰撞引擎與聚落後置退讓（§10.5）**
   - 移除 `labels.ts` 的 `allowOverlap` 及 `priority <= 2` 強制硬壓；納入實際計算的 letterboxing（`offsetX` / `offsetY`）與全部 UI 浮層矩形、符號盒體、勘地人盒體與四邊 `14px` 內縮。
   - 擁擠區高優先地標啟用 28–44px 半徑＋12 方位不交叉細牽引線（`<= 4` 條，選取地標保證可見），其餘依序退讓隱名。
   - 聚落背景小點與 `+N` 展開徽章延至主要符號與標籤定案後再行配置，僅在零碰撞且不進入浮層時繪入；21 勘地人經 `placeSurveyorNonOverlapping()` 螺旋槽位退讓，避免聚集與轉場過程互相重疊。

6. **浮層零遮擋配置（#6）**
   - 精簡版本鈕（行動版與橫式顯示「經文重建圖・第1版 ⓘ」）與縮放鈕尺寸；圖例自動避讓所有已配置地物與標籤並回傳精準 DOM 矩形給碰撞層；調整 [`src/styles/ui.css`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/styles/ui.css) 與 [`src/ui/Coach.ts`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/ui/Coach.ts)，使新手教學面板與地點小卡在桌機／橫式停靠左側文字區、在直式維持於地圖下方區域。

7. **一般滾輪與 Ctrl+滾輪游標錨定縮放（#7）**
   - 修改 [`src/map/MapView.ts`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/map/MapView.ts) 與 [`src/map/projection.ts`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/map/projection.ts)：一般滾輪不呼叫 `preventDefault()`，讓頁面順暢捲動（並提示「按住 Ctrl 再滾動可以放大縮小」）；`Ctrl/Cmd+滾輪` 與雙指捏合改用 `getScreenCTM().inverse()` 反算游標 SVG 座標並依 `zoomAroundSvgPoint()` 立即更新，三視窗游標位移皆在 `0.10–0.13px` 內。

8. **移除 21 格進度條、自然階段脈絡與 6 段目錄（§10.6）**
   - 移除 `StoryController.ts` 與 `ui.css` 的 `.jld-progress-21`，改以聖經分地階段作為幕首脈絡，幕底保留 `↓ 下一幕：<提示>` 與 `直接進地圖 →`。
   - 修改 [`src/ui/TopBar.ts`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/src/ui/TopBar.ts)，目錄抽屜故事區收整為 6 大自然階段並隨目前閱讀幕數即時標示「目前讀到這裡」。

## 三、驗證結果

- `npm.cmd run build`：`tsc --noEmit` 0 errors；Vitest 5 個測試檔、41 項測試通過；Vite 單檔輸出 [`dist/index.html`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/dist/index.html)（2,253.42 kB，gzip 726.13 kB）。
- `node tools/qa/fullsite-audit.mjs`：123 張截圖與 Chrome CDP 實測完成，結果存於 [`進度/階段2D_Luna檢查.md`](file:///C:/Obsidian/Hermes/scripture/appendix/website/%E7%B4%84%E6%9B%B8%E4%BA%9E%E8%A8%98/%E6%8B%88%E9%AC%AE%E5%88%86%E5%9C%B0/%E9%80%B2%E5%BA%A6/%E9%9A%8E%E6%AE%B52D_Luna%E6%AA%A2%E6%9F%A5.md) 與 `tools/out/QA/qa-report.json`。
- 實機 DOM 互動驗證：確認 `story` 與 `workbench` 七層 `<g>` 結構完整、`.jld-progress-21` 數量為 0、`.jld-mention-pill-bg` 數量為 0、目錄「目前讀到這裡」同步高亮，且滑過 `.jld-place-ref` 會於 `#layer-interactive` 產生單次 `.jld-ripple-ring` 而不改變 `window.scrollY`。
