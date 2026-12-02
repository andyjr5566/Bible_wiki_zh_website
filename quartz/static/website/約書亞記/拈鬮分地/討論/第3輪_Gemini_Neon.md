以下為第 3 輪關於「地圖重建方法與工具選型」的分析與建議（僅讀不寫；所有外部工具與資料集皆已上網核實，未確認項目另列專區）。

---

## 1. 地名定位：開放資料交叉比對與註釋整合

### 可交叉比對的開放地名資料
- **OpenBible.info《Bible Geocoding Data》**（主資料源，CC BY 4.0，`https://github.com/openbibleinfo/Bible-Geocoding-Data`）：涵蓋幾乎所有聖經地名，提供多候選點、可信度分數與類型，且其 `sources.jsonl` 已內建連結至 `pleiades`、`daahl`、`tipnr`、`wikidata`。
- **STEPBible TIPNR**（CC BY 4.0，`https://github.com/STEPBible/STEPBible-Data`）：**其經緯度明確源自 OpenBible（同源，不可當作獨立座標佐證）**。它的真正價值在於「專有名詞個體化消歧」——將同名不同地（如兩個迦特臨門、兩個伯利恆、兩個亞羅珥、三個拉瑪、兩個基低斯）拆成獨立 ID 並對應 Strong 編號與經節，是建地名索引的絕佳骨幹。
- **Pleiades Gazetteer**（CC BY 3.0，`https://github.com/isawnyu/pleiades.datasets`）：**真正獨立的學術地名庫**，提供 JSON/CSV 批次下載。原本偏重希羅時期，近年已擴及青銅與鐵器時代黎凡特；對主要古城（夏瑣、米吉多、基色、希伯崙、耶利哥、示劍、非利士五城、推羅、西頓）極具交叉驗證價值，但書15／18／19 的小村落覆蓋較稀。
- **Theographic Bible Metadata**（CC BY-SA 4.0，`https://github.com/robertrouse/theographic-bible-metadata`）：座標主要同樣取自 OpenBible（輔以 Recogito/Pleiades 連結），加上採 **ShareAlike（CC BY-SA）** 授權，會對本庫資料造成授權傳染風險，**不建議併入**。
- **DAAHL（Digital Archaeological Atlas of the Holy Land）**（`http://daahl.ucsd.edu`）：極豐富的黎凡特獨立考古遺址庫，但為防古蹟盜掘不提供公開批次下載，授權亦偏向學術／混合（部分 CC BY-SA），適合對爭議遺址做**人工網頁查核**，不適合自動匯入。

### 納入 `raw_data/` 四套註釋與衝突判準
- **把註釋轉成「遺址名對照」而非手填座標**：由 Codex 腳本先掃描 `raw_data/` 與 `link_folder/地點/`（尤其 GT 所引《舊約背景註釋》與《聖經地理》常寫「即今日某某遺址／Tell／Khirbet」），抽出候選現代遺址名，再匹配 OpenBible 或 Pleiades 的對應候選點，確保每一個座標都有可追溯的地理資料源。
- **衝突時的四層裁決順序（延續民33 原則）**：
  1. **經文硬約束先篩**：違反經文相對方位或明顯跨區離群的候選直接排除（寫入 `ZONE_SKIP` 並說明理由）。
  2. **考古共識優先**：OpenBible 高分（≥700）且與 Pleiades／主流背景註釋一致者直接採用；若近期考古發掘已推翻舊註釋（比照民33 以倘＝希布阿遺址），改採考古共識並於 `PICK` 註明。
  3. **無共識時採 OpenBible 最高分**：若相近候選集中在同一帶（跨距 ≤25 公里）可用淡範圍圈；若兩說相距過遠（>25 公里），**絕不取中點**，圖上只標最有公信力的一說。
  4. **其餘說法全進「補充說明」**：所有被排開或爭議的遺址說法連同出處，一律列於資訊卡底部，由 Claude Sonnet 撰寫。

---

## 2. 疆界線怎麼畫才貼近經文又誠實

### 直線 vs. 沿地形／水系
- **何時沿水系或地形（細實線）**：凡經文點出河、谷、海、山坡（如書13:9 亞嫩谷、書15:8 欣嫩子谷、書16:8／17:9 加拿河、書19:11 約念前的河、約但河、地中海）。
  - **主要水系**（約但河、雅博河、亞嫩谷、基順河）：直接裁取 **HydroRIVERS** 或 **Natural Earth** 向量。
  - **短程乾河與山谷／山脊**（如欣嫩子谷、加拿河、猶大山地分水嶺）：直接在我們已取得的 **16-bit AWS Terrain Tiles（SRTM）DEM** 上執行**谷線吸附／最低成本路徑（Least-Cost Path）**——針對兩定位點之間的局部高程網格算 D8 匯流累積，設代價函數為 `距離 × (1 + α·離谷底或分水嶺之高程懲罰)`，以 Dijkstra／A* 求出貼合谷底（或山脊）的折線，再以 Douglas–Peucker 簡化。此法完全源於既有高程資料，**零 ODbL 授權包袱**。
- **何時畫推估虛線**：經文只記「從甲到乙」（無地形詞）且兩端皆達中以上可信度時，畫平滑虛線；若經文寫「貼近某城北邊」（書18:12 耶利哥），用緩衝偏移讓界線從城點北側繞過，不穿過城心。
- **相鄰支派共用界線鎖定**：猶大北界即便雅憫南界、以法蓮南界即便雅憫北界；以 **TopoJSON** 建立共享弧段（shared arcs），確保兩支派相鄰邊界嚴絲合縫、不會出現雙重重疊或裂縫。

### 中間點不詳與「只列城邑」支派的畫法
- **中間點不詳**：若僅缺單一點且前後點相距合理（如 <25 公里），改極淡稀疏點線（`gap_inferred`）；若連續多點不詳或走向無據，**直接斷線留白（`gap_open`）**，SVG 填色與界線分開存放，避免繪圖引擎自動把缺口封死。
- **僅列城邑支派（西緬、但、以薩迦大半）之演算法取捨**：
  - *凸包（Convex Hull）*：硬拉大直線多邊形，嚴重膨脹面積並吞進他族山地（誤導性最高）。
  - *Voronoi 圖*：把空地全數瓜分，造出無縫現代國界，違背「仍有未得之地」的經文事實（最不誠實）。
  - *Alpha Shape／凹包（Concaveman）*：較貼合城群，但外緣仍是銳利折線，易被當成明確界線。
  - **推薦：核密度等值面或無硬邊柔化緩衝暈染（KDE / Soft Buffer Halo）**：以已定位城邑為核心產生無外框的淡色漸層雲帶，視覺上誠實傳達「經文只列這批城邑分布於此區，未劃線性疆界」。

### 每段線的逐段溯源紀錄
每一條界段在 `boundaries_v1.json` 皆為獨立紀錄，前端 `<path data-seg-id="...">` 可直接點擊檢視：
- 必備欄位：`segId`、`tribeIds[]`（共享界可標兩支派）、`side`、`fromPlaceId`、`toPlaceId`、`refs[]`、`relation`（貼近／沿谷／經過／直到）、`method`（`hydrorivers`｜`dem_valley_lcp`｜`dem_ridge_lcp`｜`straight_dashed`｜`gap_open`）、`confidence`、`version: "v1"`、`note`。日後若考古更正某點，可只改單段並升版記錄差異。

---

## 3. 工具清單（對照 Windows 11 ARM64 現況）

本機實測為 **Python 3.11.9 ARM64**，目前已裝 `numpy` 與 `PIL`，尚未安裝 `scipy`/`shapely`/`rasterio`/`GDAL`。以下皆為**已上網確認存在**之項目：

| 類別 | 名稱與網址 | 授權 | 用途 | Windows ARM64 相容與安裝 | 建議用在哪一步 |
| --- | --- | --- | --- | --- | --- |
| 資料集 | **OpenBible Geocoding** (`https://github.com/openbibleinfo/Bible-Geocoding-Data`) | CC BY 4.0 | 地名候選座標、分數與外部 ID | 純文字 JSONL，免安裝 | 步驟 1 主座標來源 |
| 資料集 | **STEPBible TIPNR** (`https://github.com/STEPBible/STEPBible-Data`) | CC BY 4.0 | 同名地名消歧與經節對應（座標同源於 OpenBible） | 純文字檔，免安裝 | 步驟 1 同名消歧 |
| 資料集 | **Pleiades** (`https://github.com/isawnyu/pleiades.datasets`) | CC BY 3.0 | 獨立古代地名庫交叉比對 | JSON/CSV，免安裝 | 步驟 1 大城複核 |
| 資料集 | **HydroSHEDS / HydroRIVERS** (`https://www.hydrosheds.org/`) | 免費使用須署名（v2 核心層 CC BY 4.0） | 河東與迦南主要河流向量 | Shapefile/GDB，由 mapshaper 轉 GeoJSON | 步驟 2–3 主要水系 |
| 向量處理 | **mapshaper** (`https://github.com/mbloch/mapshaper`) | MPL-2.0 | 裁切、簡化、格式轉換（SHP→GeoJSON→SVG） | **ARM64 原生**（Node 22 `npm` 即裝） | 步驟 2–3 向量簡化 |
| 向量處理 | **Turf.js** (`https://github.com/Turfjs/turf`) | MIT | 距離計算、邊界偏移、緩衝、離群檢查 | **ARM64 原生**（`npm` 即裝） | 步驟 3 幾何運算與閘門 |
| 向量處理 | **TopoJSON** (`https://github.com/topojson/topojson-server`) | ISC | 共用疆界拓撲（防相鄰支派裂縫） | **ARM64 原生**（`npm` 即裝） | 步驟 3 共用界線建構 |
| 向量處理 | **concaveman** (`https://github.com/mapbox/concaveman`) | ISC | 2D 凹包（輔助界定城群範圍） | **ARM64 原生**（`npm` 即裝） | 步驟 3（選用）範圍輔助 |
| 水文分析 | **PySheds** (`https://github.com/mdbartos/pysheds`) | GPL-3.0+ | 純 Python DEM 流域與水系抽取 | 需先裝 `scipy`/`rasterio`（ARM64 宜走 Miniforge） | 備案；若自寫 NumPy 足夠可免裝 |
| 水文分析 | **WhiteboxTools** (`https://github.com/jblindsay/whitebox-tools`) | MIT | Rust 高效能水文／谷線分析 | 官方預編譯偏 x86_64，ARM64 須走模擬或自行編譯 | 備案（重度水文才需） |
| 水文分析 | **RichDEM** (`https://github.com/r-barnes/richdem`) | GPL-3.0 | C++ 地形水文分析 | 無 ARM64 wheel 且 Windows 極難編譯，**不建議** | 不採用 |
| GIS 套件源 | **cgohlke/win_arm64-wheels** (`https://github.com/cgohlke/win_arm64-wheels`) | 各套件原授權 | Windows ARM64 預編譯 `GDAL`/`rasterio`/`shapely` | 需手動 pip 或改用 Miniforge (`conda-forge`) | 若需跑 Python GIS MCP 才用 |
| MCP Server | **gis-mcp** (`https://github.com/mahdin75/gis-mcp`) | MIT | 提供 90+ Shapely/GeoPandas/Rasterio 工具 | 依賴 Python GIS 庫在 ARM64 裝妥，需使用者安裝 | 選用：輔助空間探索 |
| MCP Server | **gdal-mcp** (`https://github.com/JordanGunn/gdal-mcp`) | MIT | Python GDAL 流程＋投影反思檢查 | 同上，需使用者安裝 | 選用：柵格／投影檢核 |
| MCP Server | **qgis-mcp** (`https://github.com/nkarasiak/qgis-mcp`) | MCP 端 MIT／外掛 GPL v2+ | 讓代理操作本機 QGIS Desktop | QGIS 在 Windows ARM64 **目前走 Prism x64 模擬**，重度較慢；需裝 QGIS＋外掛 | 僅在需人工視覺拖拉編修界線時考慮 |
| Agent Skill | **geoai-skills** (`https://github.com/muend/geoai-skills`)、**geospatial-skills** (`https://github.com/isaaccorley/geospatial-skills`)、**openmapstack-skills** (`https://github.com/jaakla/openmapstack-skills`) | 未確認（見下） | 空間分析與製圖 `SKILL.md` 指南 | 放進 `.claude/skills/` 即可 | 僅作參考，非必需 |

**未確認項目（需實測或查閱後再決定）：**
1. 本機 **Python 3.11.9 `win_arm64`**（非 3.12+）在官方 PyPI 是否有齊全的 `scipy`/`shapely`/`rasterio` 預編譯 wheel（未實測下載）。
2. 上述第三方 GIS `SKILL.md` 倉庫各自的授權條款與內容維護品質。
3. 目前網路上**未確認**到專門封裝 OpenBible／Pleiades 的聖經地理專用 MCP server（直接由專案 Node 腳本離線查詢 JSONL 反而更穩定且可重現）。
4. OpenStreetMap（`https://www.openstreetmap.org/copyright`，ODbL 1.0）轉靜態 SVG 屬 Produced Work 僅需署名，但若將 OSM 抽出的 GeoJSON 隨專案公開釋出會觸發 ODbL 衍生資料庫義務，因此除非只作人工視覺對照，否則不建議把 OSM 向量寫進公開資料表。

---

## 4. 推薦的重建流程（從原始資料到 SVG）

1. **地名盤點與消歧**：**Codex Astra＋Sol** 寫腳本抽取書13–21 全部地名，串接 OpenBible＋TIPNR（同名拆分）＋Pleiades（大城複核）＋`raw_data/` 註釋遺址名，產出 `places_candidates.json` 與同名爭議清單 → **Claude Opus** 抽審衝突並裁定 `PICK`／`ZONE_SKIP`。
2. **底圖與地形暈渲**：**Codex Luna** 跑腳本下載擴大範圍 AWS Terrain Tiles（先試框 29.8–34.8°N、待南北界定案微調）、Natural Earth 海岸線與 HydroRIVERS 主水系；**Gemini Neon** 以 Blender MCP／腳本產出同投影的亮／暗兩版高程暈渲 WebP → **Claude Opus** 檢查海岸線、約但河與暈渲對齊。
3. **逐段疆界與城群幾何生成**：**Codex Astra** 依經文編寫 `boundaries_spec.yaml`（定義起迄點、方位偏移、沿谷／直線／斷線）；**Codex Sol** 用本機 **Python＋NumPy** 在 16-bit DEM 跑局部谷線最低成本路徑，結合 HydroRIVERS、**Turf.js**（城旁偏移與城群柔邊暈染）、**TopoJSON**（鎖定相鄰共用界）與 **mapshaper**（簡化），產出 `geometry_v1.json` 與 `segments_meta.json` → **Claude Opus** 檢視疊圖截圖，確認斷線未閉合、未造出虛假國界。
4. **設計與前端實作**：**Gemini Neon** 交付視覺規格、色票、斜紋／事件符號規範，以及第 18 章「21 人從示羅分頭勘地（無路線）→ 回示羅交冊 → 逐鬮貼名上色 → 七鬮總覽 → 約書亞得亭拿西拉」分鏡；**Gemini Hydrogen** 實作 2D SVG 地圖、逐段點擊溯源、LOD、三主題共用選取與手機版；**Claude Sonnet** 執筆全部公開研經文字 → **Claude Opus** 逐幕操作驗收並抽審文字。
5. **機械閘門與掛載**：**Codex Astra＋Sol** 執行逐字引文、地理離群、48 城總數、`\?\?\?` 編碼、CDP 截圖與 vault 外單檔建置閘門 → **Claude Opus** 總驗收後掛載至 `appendix/website/約書亞記/拈鬮分地/` 並執行 `build.py` 與 `build_appendix_links.py`。

---

## 5. 請使用者決定或下載的項目（3 題）

1. **是否需要下載安裝 QGIS 或 Python GIS MCP，或先採「Node 地理工具＋本機 NumPy」輕量管線？**
   - **建議（免額外裝機）**：優先只用 `npm` 安裝 `mapshaper`＋`@turf/turf`＋`topojson-server`（Windows ARM64 原生零相容風險），搭配已有的 Python 3.11 + NumPy 算 DEM 谷線與 Blender 渲暈渲；完全不需要為了此專案折騰 ARM64 模擬版 QGIS 或 GDAL 編譯。
2. **小型山谷界線（欣嫩子谷、加拿河等）要純用 DEM 演算法推算，還是允許取用 OpenStreetMap 水系？**
   - **建議（純 DEM＋HydroRIVERS）**：大河用 HydroRIVERS、小谷用本機 SRTM DEM 谷線最低成本路徑，全線授權與本庫相容且無 ODbL 資料表傳染風險；OSM 僅作人工核對，不併入公開資料。
3. **要不要安裝外部 GIS Agent Skill（如 `muend/geoai-skills`）？**
   - **建議（暫不需安裝）**：外部通用 GIS skill 多面向現代地圖框（Leaflet/MapLibre），與本站「不封死、斷線、經文逐段溯源」的特殊需求落差大；把本輪重建規則直接定為專案契約更精準。
