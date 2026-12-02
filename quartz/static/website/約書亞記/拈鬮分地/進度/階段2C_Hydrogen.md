# 階段 2C 回報 — Hydrogen（第二期真實地圖＋全部 60 張卡接線）

- 任務來源：`tasks/P2-C-hydrogen.md`、`設計稿.md` §9、`進度.md`
- 工作目錄：`C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地`
- 實際改動檔案：`src/styles/tokens.css`、`src/styles/map.css`、`src/styles/ui.css`、`src/ui/data.ts`、`src/ui/contentRenderer.ts`、`src/ui/Cards.ts`、`src/ui/Workbench.ts`、`src/ui/Archive.ts`、`src/ui/PeekReturn.ts`、`src/map/topojson-client.d.ts`、`src/map/symbols.ts`、`src/map/labels.ts`、`src/map/MapView.ts`、`src/story/scenes.ts`、`src/story/StoryController.ts`、`REQUESTS.md`、`進度/階段2C_Hydrogen.md`（並移除暫時檔 `src/ui/takenData.ts`）。

---

## 一、完成項目摘要

1. **底圖與水系接換 v1**
   - `public/relief/relief-light.webp`（內嵌至單檔）搭配 `public/relief/relief-v1.json`（2623×4311）投影取代 v0 示意底圖。
   - 依 `geometry-v1.json` 的 `natural.waterMask` 與 `natural` 水道向量繪製水域與河谷，全站（敘事 21 幕與工作台三個分頁）皆維持顯示自然地理層，不隨切換分頁消失。
2. **雙軌支派地業與 TopoJSON 界段**
   - 利用 `topojson-client` 解析 `geometry-v1.json` 的 `segmentGeometry.objects.boundaryParts`，依 `parts[id].drawing` 區分實線（`solid`）與虛線（`dashed`）。
   - `fills[id].coordinates` 非空之支派單元（流便、迦得、猶大）繪製封閉填色，並依 `fills[id].bridges`（`fadeM`）產生 SVG `<mask>` 邊緣漸隱；其餘 10 個 `kind: "cluster"` 支派單元依 `tribes[id].halo.centers` 與 `radiusM` 繪製輻射光暈，並以 `halo.mask` 建立 `<clipPath>` 裁切，確保色塊不溢入地中海、鹽海、基尼烈海或對岸。
3. **自然地理標籤與三段 LOD**
   - 全地圖皆僅顯示和合本古地名（如約但河、鹽海、大海、基尼烈海、亞嫩谷、雅博河、埃及小河、黑門山、迦密、他泊、巴珊、基列、南地、尋的曠野），其中「約但河」與「鹽海」採直排顯示（`writing-mode: vertical-rl`），並沿視野動態取可見中段點避免裁框時失蹤。
   - 非經文水系（如雅穆克河、雅孔河）依 `biblical: false` 僅繪製淡青細線（`1.1px`、`stroke-opacity: 0.42`），不掛標籤。
   - 搜尋框納入今稱／別名別對索引（如「死海」對應「鹽海」、「地中海」對應「大海」、「加利利海」對應「基尼烈海」、「約旦河」對應「約但河」），地標詳情卡可查看今名與經文依據。
4. **當幕提及高亮、左欄經文微弱底線與完整節錄**
   - `story` 模式由 `spec/lists/scene-places.yaml` 提供當幕提及地名與自然地標，依 `設計稿.md` §9.3 採暖琥珀圈環／膠囊與河流微暈光高亮，桌機上限 9 個、手機直式上限 6 個，且僅由 `(scene, progress)` 純函數渲染；往回捲（實測 10→8、4→3、2→1）100% 撤除不殘留。
   - 左欄開場經文一律顯示完整和合本經節（不使用 `……` 拼接），多節段落以 `<details>` 收納次要經文，並對符合該幕 `scene-places.yaml` 名單之地名加微弱琥珀底線（`.jld-verse-place`）。
5. **全 60 張內容卡、城邑清單與正式名單串接**
   - 重新執行 `npm.cmd run content` 匯出 60 張卡（`scene-01..21`、`allot-*` 13 支派、`episode-*` 5 則、`taken-summary`、`grant-gezer`、`seg-kanah-01..04`、14 張 `place-*` 城卡）；顯示層於 `contentRenderer.ts` 自動將內文殘餘 `CT`／`GT`／`KC`／`BH` 代號轉為「黃迦勒」「拾穗」「KingComments」「BibleHub」。
   - 支派卡全面掛載 `spec/lists/cities.yaml` 順讀城邑清單（保留經文自計總數如猶大南邊「共二十九座城（順讀列出 36 處）」）；「實際取得多少」分頁全面改由 `spec/lists/events.yaml` 驅動並刪除 `src/ui/takenData.ts`。
   - 前端皆依格式動態讀取 `geometry-v1.json`，目前僅 120 處已定位；未來 Sol 補齊更多城邑座標時不需改寫程式碼即可自動顯示。

---

## 二、離線 `file://` 截圖實際顯示之河・海・谷・山・地區標籤清點（`tools/out/P2C/`）

- `desktop-scene-02.png`（1440×900，第 2 幕河東）：約但河（直排琥珀膠囊）、基尼烈海（琥珀膠囊）、亞嫩谷（琥珀膠囊）、雅博河、鹽海、大海、埃及小河、黑門山、以法蓮山地、他泊、迦密、巴珊（琥珀）、基列（琥珀）、亞捫（琥珀）、瑪迦（琥珀）、睚珥的一切城邑（琥珀）、非利士、摩押、南地。
- `desktop-scene-04.png`（1440×900，第 4 幕猶大）：約但河（琥珀）、欣嫩子谷（琥珀）、大海（琥珀）、鹽海（琥珀）、巴拉山（琥珀）、亞嫩谷、埃及小河、雅博河、以法蓮山地、非利士。
- `desktop-scene-07.png`（1440×900，第 7 幕 21 人勘地）：約但河（琥珀）、亞嫩谷、雅博河、埃及小河、大海、鹽海、黑門山、以法蓮山地、迦密、非利士、摩押。
- `desktop-scene-10.png`（1440×900，第 10 幕便雅憫）：約但河（琥珀）、欣嫩子谷（琥珀）、鹽海（琥珀）、亞嫩谷、雅博河、埃及小河、大海、黑門山、迦密、非利士、摩押。
- `desktop-scene-17.png`（1440×900，第 17 幕七鬮總覽）：約但河（琥珀）、約念前的河（琥珀）、欣嫩子谷（琥珀）、鹽海（琥珀）、他泊（琥珀）、亞嫩谷、埃及小河、大海、黑門山、迦密、非利士、摩押。
- `desktop-tab-split.png`（1440×900，工作台「土地怎麼分」）：約但河、亞嫩谷、埃及小河、大海、鹽海、黑門山、迦密、非利士、摩押。
- `desktop-tab-live.png`（1440×900，工作台「人怎麼住」）：亞嫩谷、埃及小河、大海、鹽海、黑門山、迦密、非利士、摩押（並保留約但河水系線）。
- `desktop-tab-taken.png`（1440×900，工作台「實際取得多少」）：約但河、亞嫩谷、雅博河、埃及小河、大海、鹽海、黑門山、迦密、摩押。
- `desktop-galilee-zoom.png`（1440×900，加利利四支派拉近）：約但河、大海、基尼烈海、雅博河、迦密。
- `desktop-manasseh-east.png`（1440×900，河東瑪拿西）：約但河、亞嫩谷、大海、鹽海、黑門山、迦密、非利士。
- `mobile-scene-02.png`（390×844，第 2 幕河東手機版）：約但河（直排琥珀）、亞嫩谷（琥珀）、基尼烈海（琥珀）、基列（琥珀）、亞捫（琥珀）、瑪迦（琥珀）、大海、鹽海、黑門山、以法蓮山地、迦密、非利士、南地。
- `mobile-tab-taken-gezer.png`（390×844，手機實際取得・點選基色）：大海（水域背景水印）。
- `mobile-tab-taken-overview.png`（390×844，手機實際取得・全景）：亞嫩谷、大海、鹽海、黑門山、迦密。

---

## 三、實測符號尺寸與品質驗證數據

- **標記與標籤實際渲染 CSS 像素（Chrome headless 實測）**：
  - 桌機（1440×900）：基色選中紅圈 `31.9 × 31.9 px`、圓點 `18 × 18 px`、隱形熱區 `47.9 × 47.9 px`（`>= 44×44 px`）；支派標籤 `16px`、選中地標 `15px`、自然海湖主標 `15px`、一般城與地區標籤 `13px–14px`、山地小標籤 `12.5px`。
  - 手機（390×844）：基色選中紅圈 `33.8 × 33.8 px`、隱形熱區 `47.7 × 47.7 px`。
- **逆捲動歸零驗證**：
  - 第 10 幕 → 第 8 幕：`activeScene === "8"`，`hasBenjamin: false`（無支派名與鬮次殘留）。
  - 第 4 幕 → 第 3 幕：猶大專屬亮起標籤（欣嫩子谷、巴拉山、別是巴、底璧、以革倫）全部撤回。
  - 第 2 幕 → 第 1 幕：河東提及改切回第 1 幕未得之地清單（埃及小河、黑門山、迦南、利巴嫩、以革倫、迦薩、亞實突、西頓）。
- **橫向捲動溢出與瀏覽器錯誤**：
  - 所有桌機與手機視口實測 `scrollWidth <= innerWidth` 均為 `true`；離線 `file://` 開啟 `dist/index.html` 主控台 `0` 錯誤。
- **靜態與建置測試結果**：
  - `???` 異常字串掃描（`index.html`、`src/main.ts`、`src/map/*`、`src/story/*`、`src/ui/*`、`src/styles/*`）：0 筆。
  - `npm.cmd run build`（含 `tsc --noEmit`、`vitest run`、`vite build` 單檔打包）：`typecheck` 0 errors；Vitest **5 個測試檔、40 項測試全數通過**；單檔 `dist/index.html` 產出為 `1,982.48 kB`（gzip `650.69 kB`）。

---

## 四、C2 修正（配合新版 `geometry-v1.json` 與審校回饋）

對應 `tasks/P2-C2-hydrogen-fix.md`，已承接 Sol 重出的新版 `src/data/geometry-v1.json`（已定位地名由 120 處增至 **268 / 443** 處，如耶路撒冷、希實本、米吉多等皆動態亮起）並完成下列三項修正：

1. **左右岸嚴格沿 `hydro.json` 裁切，光暈與填色絕不越過約但河與湖面**
   - 在 `src/map/MapView.ts` 以 `hydro.json` 的約但河三段主幹、基尼烈海東西岸弧線與鹽海東西岸弧線，動態建構 `jld-bank-clip-{mode}-east` 與 `jld-bank-clip-{mode}-west` 兩組 SVG `<clipPath>`。
   - 河東三支派（流便、迦得、河東瑪拿西）之 `fills` 與聚落 `halo` 外層統一套用東岸裁切；河西十個支派單元套用西岸裁切，並保留聚落內層 `halo.mask`。重拍後之 `desktop-scene-02.png`、`desktop-manasseh-east.png` 及 `mobile-scene-02.png` 已確認迦得與河東瑪拿西不再溢至河西。
2. **鹽海、基尼烈海與大海置於開闊水面中央**
   - 改寫 `pickLakeCenterPoint` 與 `pickSeaLabelPoint`，改依目前 `viewBox` 內可見湖泊／海面中線計算東西兩岸中點，不再誤取湖岸北端頂點。
   - 「鹽海」（直排）與「基尼烈海」設定水面位置固定並優於次要河谷（亞嫩谷）與岸邊小點；並以目標視窗 `targetViewBox ?? viewBox` 計算海域開闊中點，使「鹽海」「基尼烈海」與「大海」於 `desktop-scene-02.png`、`desktop-tab-split.png`、`desktop-tab-live.png`、`desktop-tab-taken.png`、`desktop-galilee-zoom.png` 與 `mobile-scene-02.png` 皆穩定居中於水面藍色區域、絕不壓岸或於左緣切字。
3. **支派名優先於一般山岳符號，消除碰撞壓字**
   - 縮減非提及山岳之預設稜峰尺寸（[symbols.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/map/symbols.ts)），並在 [labels.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/map/labels.ts) 新增 `attachedSymbol` 延後繪製機制。
   - 非當幕提及／未選中之山岳改為優先序 `5`（低於支派名 `2`–`3` 與一般城名 `4`）；若三角符號會壓到已配置的支派名（如「以法蓮山地」壓近「以法蓮」、「他泊」壓近「以薩迦」），即一併隱藏符號與字標，待拉近且無重疊時再自動出現。
4. **C2 最終驗證結果**
   - `tools/out/P2C/` 全組 13 張截圖已重拍並逐張目視檢查。
   - 離線 `file://` Chrome 檢查：`0` 主控台錯誤、桌機與手機視口 `scrollWidth <= innerWidth` 全過、逆捲動（10→8 等）無殘留、指標尺寸維持 `>= 44×44 px` 熱區（桌機選取圓框 `31.9 px`／熱區 `47.9 px`，手機 `33.8 px`／熱區 `47.7 px`）。
   - `???` 異常字串掃描（`index.html`、`src/main.ts`、`src/map/*`、`src/story/*`、`src/ui/*`、`src/styles/*`）：0 筆。
   - `npm.cmd run build`：`tsc --noEmit` 0 錯誤；Vitest **5 個測試檔、41 項測試全數通過**；單檔 `dist/index.html` 產出為 `2,233.19 kB`（gzip `720.18 kB`）。
