## 階段 1（B）｜Gemini 4 Hydrogen｜2026-12-01

### 做了什麼

- **頂列、目錄抽屜、動態開關、版本說明與新手教學**：
  - 建立固定頂列（`拈鬮分地`、副標、目錄鈕、醒目實底強調藍「新手教學」鈕、「動態：開／關」鈕）。依設計定案，手機直式（`< 1024px`）將「動態效果」開關收進目錄抽屜第一列；抽屜與版本說明視窗實作焦點陷阱與 `Escape` 關閉歸還焦點。
  - 實作三段共九步新手教學固定面板（以「基色」與「迦特臨門」貫穿），嚴格不自動捲頁；目標位於畫面下半部時自動避讓至頂列下方，目標在視窗外時於面板上緣提供讀者自點的捲動鈕。
- **開場 21 幕捲動敘事（純狀態推算）**：
  - 完整依 `設計稿.md` 4.2 實作第 6–17 幕，第 1–5 幕與第 18–21 幕實作大字經文（從 `src/data/verses.json` 抽出）＋地圖鏡頭與狀態切換＋「直接進地圖 →」。
  - 第 7 幕 21 人從示羅出發至 `geometry-v0.json` 固定 21 個散布點（決定性錯開、無路線、無虛線、無箭頭、無殘影、無支派色與標籤）；第 8 幕待分素地切出七塊中性灰區（西緬、但以中性灰點與光暈呈現），左欄顯示翻開的七分素灰無編號無名冊子；第 9 幕 21 人平滑走回示羅，第 10 幕嚴格接在第 9 幕之後；第 10–16 幕逐鬮揭曉並更新冊子格；第 17 幕顯示七鬮總覽表（點支派只平移地圖，不捲整頁）。
  - 往回捲（例如第 10 幕倒捲回第 8／9 幕）以純函式推算畫面與 `aria-live` 文字，已揭曉的支派名、顏色、標籤與報讀文字 100% 收回。動態關閉（`data-motion="off"`）時直接顯示各幕終點靜止畫面，過渡時間歸零。
- **SVG 地圖引擎與清晰度規格**：
  - 依 `public/relief/relief-v0.json` Web Mercator 參數內嵌 `relief-v0.png`（`?inline` 維持單檔輸出），疊合 `basemap.json` 與 `geometry-v0.json`。
  - 透過 `--jld-inv-zoom` 讓所有點標記、44×44 px 透明觸控熱區與標籤在縮放及桌機／手機切換時維持固定螢幕 CSS 像素，並套用 6 級優先序碰撞避讓。
- **工作台三分頁共用選取與三個重建實例**：
  - 「土地怎麼分」「人怎麼住」「實際取得多少」共用同一選取狀態；基色在三個分頁皆可見且可跨分頁無縫保留選取與頁面 `scrollY`。
  - **土地怎麼分**：六階段步進條（示羅階段展開七鬮快選與重看第 7 幕按鈕）、分地插曲外連、加拿河（區分河道試算實／虛線與四段可點支派界段，開界段依據卡）、西緬城群（保留兩組城表與光暈）、底璧（選取時淡淡標出 `Tell Beit Mirsim` 與 `Khirbet Tarrama` 另一說位置）。
  - **人怎麼住**：三個獨立疊加開關（各支派的地、利未人的四十八城、六座逃城），四宗族形狀＋顏色 2×2 篩選（猶大、西緬合給九城不硬拆，希伯崙保留三筆關係，代上 6 依三態並列），不從城畫線回支派中心。
  - **實際取得多少**：支派退成極淡虛線與淡點（不補畫外框），書13:2–6 未得之地以 45° 斜紋顯示；暫時事件清單放於 `src/ui/takenData.ts`（涵蓋書11:22、13:13、15:63、16:10、17:11–13、19:47 與士 1，經文取自 `verses.json`）；開啟「約書亞死後（士師記第1章）」開關後，基色等城點右上角疊加暖銅色士 1 副記號，卡片並列士1:29。
- **整理區、原地小卡與直達網址**：
  - 支援 `#scene-10`、`#tab-live`、`#place-gezer` 等純英數連字號直達定位；整理區名冊將兩座「迦特臨門」分開列並提供原地 `peek` 小卡與「↑ 回到剛才讀的地方」膠囊。

### 動到的檔案（只列本站內）

- `index.html`
- `src/main.ts`
- `src/styles/tokens.css`、`src/styles/layout.css`、`src/styles/map.css`、`src/styles/ui.css`
- `src/map/projection.ts`、`src/map/symbols.ts`、`src/map/labels.ts`、`src/map/MapView.ts`
- `src/story/scenes.ts`、`src/story/StoryController.ts`
- `src/ui/store.ts`、`src/ui/dom.ts`、`src/ui/data.ts`、`src/ui/takenData.ts`、`src/ui/contentRenderer.ts`、`src/ui/TopBar.ts`、`src/ui/VersionModal.ts`、`src/ui/Cards.ts`、`src/ui/Workbench.ts`、`src/ui/PeekReturn.ts`、`src/ui/Archive.ts`、`src/ui/Coach.ts`
- `tools/out/P1B/*.png`（17 張截圖）
- `進度/階段1B_Hydrogen.md`

### 閘門與測試結果

- **型別檢查與單元／文字閘門**（PowerShell `npm.cmd run build`）：
  - `tsc --noEmit`：通過（0 錯誤）
  - `vitest run`：3 個測試檔、22 項測試全數通過，0 失敗、0 略過
  - `vite build`（單檔建置）：通過，產出 `dist/index.html`（3,663.90 kB）
- **離線 `file://` 開啟與無頭 Chrome CDP 實測**：
  - 主控台錯誤／例外：`0` 筆（桌機 1440×900、手機直式 390×844、手機橫式 844×390）
  - 橫向溢出檢查：`1440 <= 1440`、`390 <= 390`、`844 <= 844`（全部無橫向捲動）
  - 倒捲收回驗證（第 10 幕倒捲回第 8 幕）：`activeScene = "8"`、地圖文字與冊子格含「便雅憫」或「第一鬮」均為 `false`、`aria-live` 同步更新為「第 8 幕：冊子上的七分，尚未拈鬮，沒有支派名字。」
  - 分頁切換保留閱讀位置：`scrollY` 於切入 `人怎麼住` 與 `實際取得多少` 前後維持不變（`16696 === 16696 === 16696`）
  - 亂碼掃描（`Select-String -Pattern '\?\?\?'`）：0 筆異常；`git status` 僅異動本站資料夾

### 標記與地名實際顯示尺寸（Chrome 實測 CSS 像素）

| 項目 | 桌機 1440×900 實測 | 手機 390×844 實測 | 規格要求 |
|---|---|---|---|
| 選取中基色本體 | `18.0 × 18.0 px` | `19.9 × 19.9 px` | ≥ 18 px（設計 18 / 20 px） |
| 選取紅外環（基色） | `31.9 × 31.9 px` | `33.8 × 33.8 px` | 設計 32 / 34 px |
| 一般城點（示羅參考圓） | `14 px`（依比例） | `15.9 × 15.9 px` | 桌 ≥ 12 px / 手 ≥ 14 px |
| 透明觸控熱區（示羅） | `43.9 × 43.9 px` | `44 × 44 px`（r=22） | ≥ 44 px |
| 選取地名字級（基色） | `15px`（外描邊 `4.5px`） | `16px`（外描邊 `4.5px`） | 桌 ≥ 13 px / 手 ≥ 14 px |
| 支派名稱字級 | `16px`（外描邊 `4.5px`） | `16px`（外描邊 `4.5px`） | ≥ 15 px |

### 截圖清單（`tools/out/P1B/`）

1. `desktop-scene-07.png` — 桌機 1440×900 第 7 幕（21 人無路線散布）
2. `desktop-scene-08.png` — 桌機 1440×900 第 8 幕（七分素灰無名冊子與地圖）
3. `desktop-scene-09.png` — 桌機 1440×900 第 9 幕（21 人帶冊回示羅）
4. `desktop-scene-10.png` — 桌機 1440×900 第 10 幕（第一鬮便雅憫）
5. `desktop-reverse-10-to-08.png` — 桌機 1440×900 從第 10 幕往回捲到第 8 幕（確認收回）
6. `desktop-scene-17.png` — 桌機 1440×900 第 17 幕（七鬮的結果總覽）
7. `desktop-tab-split-gezer.png` — 桌機 1440×900「土地怎麼分」（選中基色）
8. `desktop-tab-live-gezer.png` — 桌機 1440×900「人怎麼住」（選中基色）
9. `desktop-tab-taken-gezer.png` — 桌機 1440×900「實際取得多少」（選中基色＋士 1 開啟）
10. `desktop-kanah-card.png` — 桌機 1440×900 加拿河界段依據卡（河與界分離）
11. `desktop-simeon-card.png` — 桌機 1440×900 西緬城群卡
12. `desktop-debir-card.png` — 桌機 1440×900 底璧地點卡（淡淡標出另一說位置）
13. `mobile-scene-07.png` — 手機直式 390×844 第 7 幕
14. `mobile-scene-10.png` — 手機直式 390×844 第 10 幕
15. `mobile-tab-taken-gezer.png` — 手機直式 390×844「實際取得多少」（基色＋士 1 開啟）
16. `mobile-coach.png` — 手機直式 390×844 新手教學面板
17. `mobile-844x390.png` — 手機橫式 844×390

### 不確定或需要總監決定的事

- 本階段「實際取得多少」使用暫時清單 `src/ui/takenData.ts`（書11:22、13:13、15:63、16:10、17:11–13、19:47 與士 1），待階段 2 由 Astra／Luna 正式資料替換。
- `content.json` 目前涵蓋 17 張卡片（`scene-06`–`17`、`place-gezer`、`place-debir`、`grant-gezer`、`seg-kanah-03`、`allot-simeon`）；其餘幕次與支派卡暫以虛線佔位框呈現，待後續補入正式導讀。
- 單檔 `dist/index.html` 因內嵌暫用 2.5 MB `relief-v0.png` 而約 3.66 MB；階段 2 換正式壓縮底圖時可再評估整體檔案大小。

### 下一步

- 交由 Gemini Neon 與總監檢視 `tools/out/P1B/` 截圖並對照 `設計稿.md` 審查。

---

## B2 修正｜Gemini 4 Hydrogen｜2026-12-01

依 `tasks/P1-B2-hydrogen-fix.md` 與 `進度/階段1C_Neon審查.md` 逐項修正：

1. **讀者研經文字僅取自 `content.json` 與經文資料（P1-B2 §1）**
   - [Cards.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/ui/Cards.ts)：移除基色、加拿河、西緬、底璧與一般城卡／支派卡自行撰寫的開場摘要句與工程說明段落；有 `content.json` 對應卡者直接以 `content.json` 第一段開頭，無文字處僅留經節或佔位框。
   - 加拿河依據卡欄位改用核定固定說法（「經過哪些地方」純以 `→` 串起地名，「怎麼畫」「有多確定」依固定對照表顯示）。
   - [Workbench.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/ui/Workbench.ts)：「實際取得多少」頂部橫幅改為僅放 KingComments 原句與中譯（`「Taking possession and dividing are two things.」（取得與分配是兩件事。）KingComments・書13`），移除重複的顏色說明；分地插曲移除自寫一句話摘要。
   - [StoryController.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/story/StoryController.ts) 與 [scenes.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/story/scenes.ts)：第 7 幕示意卡改為精簡圖說；未有 `content.json` 的幕次改用短佔位標籤。
   - 新增 [REQUESTS.md](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/REQUESTS.md) 列出尚缺的 `content.json` 編號，供總監轉請 Sonnet 補齊。

2. **引號分工（P1-B2 §2／Neon #12）**
   - [contentRenderer.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/ui/contentRenderer.ts)：加入 `formatInnerQuotes()`，於顯示層將引用原文內的 `「」` 轉為 `『』`（如第 8 幕 `『冊子』`、`『羊皮卷』`、第 7 幕 `『書寫』`），不改原資料檔。
   - 清查 `src/` 全部介面按鈕、連結、標題、導覽與 `aria-live` 公告，移除非逐字引用的 `「」`（跨分頁連結改為 `到人怎麼住看`、`到實際取得多少看`、`回到土地怎麼分看`）。

3. **介面字自然化與視覺對比（P1-B2 §3／Neon #3, #13, #14）**
   - 更新指定介面字：「銅色小記號：約書亞死後的記載（士師記第1章）」「經文記下的事」「看看這幾個地方」「第一段／第二段／第三段／第四段」，移除「共界水系與界段」；示羅七鬮快選列改為「一・便雅憫」…「七・但」。
   - 士師記第 1 章按鈕選取態改為暖銅實底 `#8c5616` 配白字 `#ffffff`，確保高對比。
   - 加寬圖例框上限至 `350px` 並微調句長，消除孤字斷行。

4. **地圖標記防擠、手機拉近、加拿河單線化與圖例自動避讓（P1-B2 §4／Neon #1–#11, #15）**
   - **手機選城拉近**（[Workbench.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/ui/Workbench.ts)）：手機（`< 1024px`）選中任一座城或切分頁仍選著該城時，鏡頭自動聚焦至周邊約 `0.57°` 緯度範圍（方圓約 40–60 公里）。
   - **全景標記碰撞收合**（[MapView.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/map/MapView.ts)）：在全景視角對螢幕距離小於 `22–25 px` 的重疊符號做群組收合（顯示 `+N` 徽章，點徽章即拉近展開），選中城優先保留；「人怎麼住」全景未選宗族時僅顯六座逃城＋選中城名＋支派名，選中利未城時提亮給城支派邊框；「土地怎麼分」全景優先保留 13 支派名稱。
   - **標籤畫框邊界檢查**（[labels.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/map/labels.ts)）：碰撞退讓同時檢查不壓到符號與距離畫框四邊 `≥ 12 px`。
   - **加拿河去重線**：顯示加拿河實際谷線／界段時隱藏原示意多邊形重疊的直線邊。
   - **圖例自動避讓與可收合**（[MapView.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/map/MapView.ts)、[map.css](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/styles/map.css)）：桌機與手機皆可展開／收合圖例，預設偵測左下角是否遮擋重點標記、21 人或南部支派名，遮擋時自動移往右下角或收起。
   - **開場捲動與手機面板**（[StoryController.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/story/StoryController.ts)、[Coach.ts](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/ui/Coach.ts)、[ui.css](file:///C:/Obsidian/Hermes/scripture/appendix/website/約書亞記/拈鬮分地/src/styles/ui.css)）：第 8 幕人形退淡至 `0.34` 並調整猶大文字與但點群間距；第 10 幕鏡頭改為同框對照七分廣角；手機直式收合搜尋框並壓縮橫幅高度；新手教學面板改為不透明 `#22252a`、移除左右方向詞並精簡按鈕。

### B2 驗收與重拍截圖結果

- **建置與測試**：`npm.cmd run build` 通過（`tsc --noEmit` 0 錯誤、`vitest run` 22/22 通過、`dist/index.html` 3,667.00 kB）。
- **無頭 Chrome 離線實測**：桌機 1440×900、手機直式 390×844、手機橫式 844×390 主控台錯誤均為 `0`、無橫向溢出、第 10 幕倒捲第 8 幕 100% 收回、跨分頁 `scrollY` 不變。
- **重拍與新增截圖**（`tools/out/P1B/` 共 18 張）：已覆蓋全數 17 張原定截圖，並新增 `mobile-tab-taken-overview.png`（手機全景未選取的「實際取得多少」）。

