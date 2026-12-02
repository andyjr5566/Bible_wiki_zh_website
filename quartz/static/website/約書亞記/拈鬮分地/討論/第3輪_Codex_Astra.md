# 《拈鬮分地》地圖重建提案

**建議先做三個能讓使用者判斷畫法的實例：加拿河、西緬城群、底璧候選遺址。** 加拿河考驗河岸與界線怎麼分，西緬考驗只有城名時怎麼上色，底璧考驗兩個資料庫指向同一遺址時，背後究竟有幾份獨立證據。這三例可以用現有 Node、Chrome、Blender 做出可點的 SVG，再決定要不要加裝桌面 GIS。

## 一、地名定位與證據取捨

以下資料都可下載，格式不綁處理器。建議由 Codex 在實作階段固定版本、下載並記錄授權，使用者不必逐份手動安裝。

| 資料與授權 | 對鐵器時代迦南的用途、與 OpenBible 的關係 |
|---|---|
| **OpenBible Bible Geocoding，CC BY 4.0** | 用經節找候選，保留分數、座標來源、位置精度及書目。補正前兩輪一點：上游也有河道、區域與作者推定的概略外框。首版採其地名候選；任何額外幾何須另查來源，尤其 OSM 衍生資料另有授權。[資料格式與來源](https://github.com/openbibleinfo/Bible-Geocoding-Data) |
| **STEPBible TIPNR，CC BY 4.0** | 適合辨認本節指哪個同名地方、串聯異名及經節。官方明載地理定位以 OpenBible 為基礎，因此兩者座標相符只能算一條來源鏈。其涵蓋依聖經專名，不能據此判定遺址的鐵器時代分期。[STEPBible 資料說明](https://github.com/STEPBible/STEPBible-Data) |
| **Pleiades，CC BY 3.0** | 有米吉多等青銅、鐵器時代遺址，適合查看個別位置、年代與書目。下載帶版號的完整 JSON；遇到代表點要查它代表遺址、地區或粗略位置。Pleiades 自行編纂，OpenBible 亦收錄其識別碼，是否有獨立支持要追到個案書目。[版本下載](https://pleiades.stoa.org/downloads) · [米吉多實例](https://pleiades.stoa.org/news/blog/last-week-in-pleiades-5-12-june-2023) |
| **From Villages to Empires，CC BY 4.0** | **最值得新增。** 南黎凡特考古資料集收有5,542處遺址，以 GeoPackage 提供遺址分期、位置品質與調查來源，可分查鐵器時代 I、II。它提供考古調查這一條證據鏈，適合檢查候選遺址在何時有人居住；古城名與遺址的對應仍須另證。調查範圍外的空白也不能用來排除候選。[資料、分期與授權](https://github.com/UnitoAssyrianGovernance/villages-to-empire-dataset) · [固定發行版](https://zenodo.org/records/15111789) |
| **Theographic，CC BY-SA 4.0** | 帶書13–19城邑與支派關係，適合找別名、反查遺漏。座標由 OpenBible 與 Recogito 比對選出，後者又可能來自 Pleiades。建議用作索引，回到原始記錄裁決；若發布其改編資料，逐層保留署名與相同方式分享條件。[地理欄位說明](https://github.com/robertrouse/theographic-bible-metadata/blob/master/docs/geospatial-data.md) · [授權](https://github.com/robertrouse/theographic-bible-metadata) |

**庫內註釋可以直接增加候選，也能約束畫法。** 例如底璧一例，華爾頓寫「近代的挖掘顯示拉布德廢墟可能是其遺址。」證據包要存下經節、候選地、逐字引句、段末作者及行號，並保留『可能』的語氣。裁決依次看經文的方位與先後、遺址辨識的直接證據、年代與調查品質，再看獨立文獻是否支持。OpenBible 分數用來排查候選；同一書目被多方轉錄只計一次。能選出較可信的一說就上圖，其他說法由 Sonnet 放在『補充說明』；無法可靠定位則保留在名冊。[GT 所引華爾頓原段](</C:/Obsidian/Hermes/scripture/raw_data/ccbiblestudy_GT_joshua_15.txt:228>)

## 二、讓經文決定每一段怎麼畫

| 經文給的關係 | 建議畫法 |
|---|---|
| **到達、通過、貼近** | 先定經過地物的哪一側。兩端位置可靠、經文只給方向時，短虛直線只表示先後與走向。書13:9以亞嫩谷邊的亞羅珥等地起述，不能因此把整段疆界吸附到亞嫩谷。 |
| **沿河谷、在河的一側、上到山頂** | 書15:8先上欣嫩子谷、貼近耶布斯南界，再上谷西的山頂，應拆成數段。書16:8與17:9合讀，要分別標明到河、河南與河北。先顯示河，再畫有依據的界段；河岸距離不詳時，用側向標示即可，不製造精確平行線。 |
| **確有地形依據** | 在以公尺計的局部投影中，把可靠端點吸附到**同一條已辨識**的河段，再沿連通河網取線。小谷未收入河網時，用有足夠解析度的高程資料算流向與匯流量，覆看暈渲。山脊只在經文支持時才取相鄰集水區的分水線。最低成本路徑限於有根據的窄範圍內比較候選；若換一組合理參數就跳谷，該段降級或斷開。現代水系只支持地形判讀。 |
| **中間點不詳、僅有城名** | 中間失去定位就斷線，文字保留完整次序。若有來源限定哪一帶才畫淡帶。西緬、但的原分城逐點上色，可加不連片的柔光。凸包會吞入城間空地，alpha shape 的凹口取決於參數，核密度反映已定位城點疏密，Voronoi 會把空地盡數分派。四者都不宜生成產業外框。以薩迦仍須保留書19:22明載通到約但河的一段。 |

**每段給一個跨版本不變的編號。** 保存經節與原句、端點及候選、方位關係、地形來源與版本、畫法與參數、端點可信度、走向可信度、裁決理由。共界只存一條幾何，兩側支派各自連回經節。讀者點線可讀經文、採用理由與版次。地圖缺口在簡化與 SVG 填色後仍要存在；七鬮揭示時，有界段者亮界段，只有城群者亮城群，總覽仍能看見七支派。

## 三、已查證的製圖工具

| 工具、授權及用途 | Windows ARM64 與安裝建議 |
|---|---|
| **Turf.js**（MIT）量距、選取最近河段；**mapshaper**（MPL 2.0）裁切、簡化並輸出 SVG；**topojson-client**（ISC）在共界較多時解出共用弧段。[Turf](https://github.com/Turfjs/turf) · [mapshaper](https://github.com/mbloch/mapshaper) · [TopoJSON](https://github.com/topojson/topojson-client) | **首選。** 可走既有 Node 22，由專案安裝指定版本。ARM64 本機尚未實跑；第一階段以小樣驗證匯入與輸出。 |
| **HydroRIVERS**，依 HydroSHEDS 專用授權，提供 Europe and Middle East 河網；**OpenStreetMap**，ODbL，可輔查現代溪流。HydroRIVERS 沒有逐河名稱，須另證古今水系的對應。[下載與授權](https://www.hydrosheds.org/products/hydrorivers) · [河名說明](https://www.hydrosheds.org/faq) · [OSM 授權](https://www.openstreetmap.org/copyright) | 資料檔無架構限制，由 Sol 下載所需區域。使用其線形前確認署名及再散布條款。暈渲可沿用 Terrain Tiles，依實際來源署名；海岸與湖面沿用公有領域 Natural Earth。[高程署名](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) · [底圖條款](https://www.naturalearthdata.com/about/terms-of-use/) |
| **WhiteboxTools 核心**（MIT），可算流向、匯流、集水區；**GRASS GIS**（GPL 2.0 或更新），可替代處理地形與水文。[WhiteboxTools](https://github.com/jblindsay/whitebox-tools) · [GRASS 授權](https://grass.osgeo.org/learn/overview/) · [Windows 下載](https://grass.osgeo.org/download/) | 兩者皆有 Windows 發行。WhiteboxTools 可單獨下載執行；GRASS 官方 Windows 安裝指向 x86_64。原生 Windows ARM64 版與本機相容性未確認，有必要算小谷時再選一套試。 |
| **QGIS Desktop**（GPL 2.0 或更新）＋ **jtdub/qgis-mcp**（Apache 2.0）。代理可載入向量及高程、查圖層、追蹤下游、執行 QGIS Processing 並輸出審圖。[QGIS](https://github.com/QGIS/QGIS) · [Windows 安裝包](https://qgis.org/download/) · [MCP 與安裝說明](https://github.com/jtdub/qgis-mcp) | 選配，須裝桌面程式、QGIS 外掛與 MCP server。上游列 QGIS 3.34 以上、Python 3.10 以上；有 Windows 說明，原生 ARM64 組合未確認。 |
| **TerraLab GeoAI Skills**（MIT）。`spatial-analysis` 與 `cartography` 可供代理覆核投影、地形處理、標示及輸出。[技能庫](https://github.com/TerraLabAI/geoai-skills) | 技能文字不受 CPU 架構限制，可選裝；其中呼叫 GIS 的步驟仍取決於本機工具。首版可先參考其檢查方法。 |

**未確認。** 本機 PATH 與常見安裝目錄未找到 QGIS／GDAL，仍可能裝在其他位置。以上桌面 GIS、MCP 與水文工具皆未在這台 Snapdragon 實跑。各地名庫對書13–21的實際覆蓋率，也要以逐節比對結果計算。

## 四、從來源到公開網站

| 階段 | 分工與產物 | Claude 驗收 |
|---|---|---|
| **1．先交可點樣圖** | Astra 製作三例證據包；Neon 定視覺，Hydrogen 製作 `prototype.svg` 互動預覽；Sonnet 寫卡片。 | 點加拿河能分辨河與界，點西緬能辨認猶大境內城群，點底璧能看到定位理由。 |
| **2．盤點地名與版本** | Sol 固定來源版本與授權，Luna 依經節整理名冊；Astra 審同名、同源及爭議，產出 `sources.json`、`places.geojson`、`evidence.json`。 | 抽查同名城、GT 段末署名、候選的年代與原始書目。 |
| **3．逐段製圖** | Astra 定端點與畫法，Sol 產 `segments.geojson` 與可重跑的處理參數；Neon 用 Blender 製作 `relief.webp`，Sonnet 據證據包寫逐段說明。 | 在暈渲上逐段檢查河側、分水線、斷點及共界，再覆看簡化後的形狀。FHL 只引解說並外連原圖。 |
| **4．整合與發布** | Hydrogen 疊成互動 SVG，實作21人無路線勘地、返示羅交冊、逐鬮貼名同步上色、七鬮總覽，再接亭拿西拉。Sol 驗證單檔 `dist/index.html`；Opus 透過 `appendix-chapters.json` 掛到書13–21。 | 從首頁操作到七鬮總覽，逐段點回經文；核手機、斷線、授權、引句與庫外建置。 |

**給使用者的下載建議只有一項：第一階段先不用手動安裝。** 若三例審圖後發現需要反覆比較支流、端點與高程，再優先試 **QGIS Desktop＋QGIS MCP**。這套工具最值得下載的理由，是讓總監與代理能打開同一段河、同一組候選，當場看出界線畫在哪裡。