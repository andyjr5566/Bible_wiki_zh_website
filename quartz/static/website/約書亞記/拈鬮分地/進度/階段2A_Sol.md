## 階段 2（A）｜Codex Sol（gpt-6.2-sol）｜2026-12-01

### 做了什麼

- 下載並核對 505 張 Terrarium 瓦片。用 zoom 10 涵蓋北緯 29.8–34.8、東經 33.6–37.2，另外用 zoom 12 涵蓋約但河谷、加拿河谷、亞嫩谷、雅博河谷、欣嫩子谷與鹽海。七份 GeoTIFF 共 44,881,436 bytes，附格網與來源雜湊。 [高程來源](../collect/terrain-tiles/SOURCE.md)
- 產出 12 筆河谷與 3 筆岸線。河谷用局部等距公尺格網填窪、算 D8 流向與匯流面積，依定位點選取河線並保留可共用的匯流頂點。三片水域各有封閉環，供下一批裁切色塊。低可信河段獨立存放，核對圖以虛線顯示。 [水系資料](../src/data/hydro.json)
- 下載 STEPBible TIPNR 固定提交、Pleiades 4.1 封存版及 From Villages to Empires 1.2。1.2 版 CSV 有 14,273 筆遺址時期紀錄及 5,557 個相異遺址編號。 [下載與授權](../collect/reference/SOURCE.md)
- 產出四張暈渲疊圖。 [全區](../tools/out/P2A/hydro-overview.png) · [約但河谷](../tools/out/P2A/hydro-jordan.png) · [加拿河](../tools/out/P2A/hydro-kanah.png) · [亞嫩谷](../tools/out/P2A/hydro-arnon.png)

### 河道與岸線核對

| 地物 | 畫法與採用依據 | 仍有疑點 |
| --- | --- | --- |
| Jordan River | 38 公尺格網抽取呼烈湖一帶至基尼烈海，以及湖出口至鹽海北岸。南段與 Natural Earth 相距中位數 241 公尺、第 95 百分位 719 公尺。北段差距中位數約 3.1 公里，採高程所見谷地，與 Benot Ya’aqov 橋研究的河谷位置核對。 [河谷研究](https://paleoanthro.org/static/journal/content/PA20100079.pdf) | 呼烈湖排水後的河道有整治。湖出口受 Degania 調節，約一公里用窄廊內低成本路徑接到下游，列低可信。鹽海終點依選定水位裁切。 |
| Yarmouk River | 用日本國際協力機構監測點找河道。上游用 100 公尺格網，下游用 38 公尺格網，與約但河共用匯流頂點。 [監測站](https://openjicareport.jica.go.jp/pdf/173243.pdf#page=27) | 最後一段有水壩、渠道與分水設施，列低可信。OpenBible 無可直接併入的古地名筆。 [下游河道研究](https://ica-proc.copernicus.org/articles/1/104/2018/) |
| Zarqa River（Jabbok） | 用 OpenBible 現代識別點和 42 公尺 D8 格網追蹤，與約但河共用頂點。 [OpenBible](https://www.openbible.info/geo/ancient/aca7bd9/jabbok) | 庫區與沖積平地依現代地形，河岸距離未定。 |
| Wadi Mujib（Arnon） | 42 公尺 D8 格網沿谷底至 −395 公尺岸線。現地研究的三個採樣點用於核對幹流、支流與下游峽谷。書13 用的谷與河的 OpenBible 編號都列入。 [現地研究](https://doi.org/10.1002/eco.2705) | 現代水庫以上的源流分岔與古代界點另依考證。 |
| Wadi al Hasa（Zered） | 100 公尺 D8 格網由 OpenBible 代表點確認河谷，下游裁至重建鹽海南盆。 [OpenBible](https://www.openbible.info/geo/ancient/ab5161f/zered) | 鹽海南盆的舊鹽池和沖積扇會影響入湖位置，下游列低可信。 |
| Kishon River | 95 公尺格網追蹤 Jezreel 平原下游至海法港一帶。 [流域圖](https://kishon.org.il/%D7%9E%D7%A4%D7%AA-%D7%90%D7%92%D7%9F-%D7%94%D7%A7%D7%95%D7%95%D7%AA-%D7%A8%D7%A9%D7%95%D7%AA-%D7%A0%D7%97%D7%9C-%D7%A7%D7%99%D7%A9%D7%95%D7%9F/) | 現代港池和 Natural Earth 所概化的海岸相距 956 公尺；末段列低可信，留斷口。 |
| Yarkon River | 38 公尺格網由泉區附近向西追蹤至地中海，與加拿河使用同一格網。 | 入海末段列低可信。OpenBible 的 Me-jarkon 是另一筆古地名，當中的現代河流候選只作核對資料。 [OpenBible](https://www.openbible.info/geo/ancient/a7d1972) |
| Wadi Qana（Kanah） | 38 公尺格網沿谷追到 Yarkon 匯流頂點；比對 OpenBible 河道點及以色列古物管理局對 Tel Qana 的發掘定位。 [OpenBible](https://www.openbible.info/geo/ancient/a373106/kanah-1) · [發掘報告](https://hadashot.iaa.org.il/Report_Detail_eng.aspx?id=672&mag_id=112&print=nopic) | 階段 1B 曾分歧的東經 34.952–34.933 度一段保留低可信。古界轉入河谷及河道接大海的經文界點仍待裁決。 |
| Nahal Sorek | 95 公尺格網沿 Sorek 河谷，向西到 Palmachim 一帶入海。 [河流資料](https://www.gov.il/en/departments/topics/soreq-stream/govil-landing-page) · [出海段](https://static.parks.org.il/wp-content/uploads/2023/02/palmachim.pdf#page=20) | 西段經農地與整渠，末段列低可信。 |
| Nahal HaBesor | 100 公尺格網追蹤 OpenBible 所列代表點一帶的主河道，與海岸相交。 [OpenBible](https://www.openbible.info/geo/ancient/a57df09/besor) | Gerar 也是 OpenBible 候選，資料採主要辨認。河口有季節變化。 |
| Wadi al Arish（Brook of Egypt） | 125 公尺格網依 OpenBible 的 Arish 候選追到出海，另核對北西奈流域研究。 [OpenBible](https://www.openbible.info/geo/ancient/a7a59b4/brook-of-egypt) · [流域研究](https://doi.org/10.1016/j.jafrearsci.2020.104056) | 河谷可定位，經文地名辨認有別說，整筆列低可信。上游範圍止於本批採用的高程圖框。 |
| Hinnom Valley | 加做 24 公尺格網的市區谷底追蹤，由 OpenBible 谷點核對。 [OpenBible](https://www.openbible.info/geo/ancient/a37c8e6/valley-of-hinnom) | 現代道路和都市整地影響谷底訊號，整段列低可信。 |
| Mediterranean Sea | Natural Earth 大陸岸線沿圖框裁剪，另提供海域環。 [Natural Earth](../collect/natural-earth/SOURCE.md) | 港口、碼頭等細節受原始比例尺限制。 |
| Sea of Chinnereth | ESA WorldCover 2021 永久水域的主湖輪廓，與 Natural Earth 比對，中位差約 296 公尺。 [ESA WorldCover](https://esa-worldcover.org/en/data-access) | 現代水位波動會使岸線小幅移動。 |
| Salt Sea | 取 −395 公尺等高線。南部現代鹽池下的淺盆用 1972 年 Landsat 影像補回，並用配對的 2011 年影像和 ESA WorldCover 對位。 [來源與取法](../collect/terrain-tiles/SOURCE.md) | 1972 年已有早期鹽池，南盆輪廓仍含局部工程痕跡。水位及輪廓供本站製圖，古代海灣界點另作考證。 |

### 動到的檔案

- `scripts/` 的 Terrarium 拼接、D8 河道、岸線、研究資料下載、暈渲核對及水系驗證腳本。沿用 1B 的填窪、匯流量及受限尋路程式。
- `collect/` 的來源、下載清單、瓦片快照與本機快取。`src/data/hydro.json`、`tools/out/P2A/` 的四張圖與核對資料。
- `package.json`、`README.md`、`素材來源.md`、本回報。

### 閘門與測試結果

- PowerShell `npm.cmd run build` 通過，Vitest 30 項通過，0 失敗。505 張瓦片、7 份 GeoTIFF 和 3 份研究原檔均通過 SHA-256 核對。
- `npm.cmd run hydro:check` 通過。15 筆地物、23 段河線及 7,478 個圖形頂點。水域環自交 0，3 處匯流為共用頂點，約但河的三個湖岸接點都在 1 公尺內。水系檔 235,694 bytes，gzip 後 61,762 bytes，重跑 SHA-256 一致。
- 四張疊圖已逐張查看。引用的 Benot Ya’aqov 河岸點距抽取線約 60 公尺，Wadi Mujib 三個採樣點距線約 9、143、15 公尺。21 份交件文字與資料檔的連續問號和替代字元命中 0。

### 不確定或需要總監決定的事

- 請先裁定加拿河分歧段、他普亞到河的接點、加拿河到大海的經文轉接，以及埃及小河採 Arish 的辨認。水系的河網匯流點已定位，各章用哪一段當疆界仍須逐節決定。
- **HydroRIVERS v1** 沿用 HydroSHEDS v1 授權。第 2.1.2 節准許把資料納入衍生作品後散布給終端使用者，需使用保護程度相當的終端授權協議。條款寫有「In no event shall Licensee license or distribute the Licensed Materials as a stand-alone product.」，並要求「an end user license agreement」。單純簡化河線後讓匿名訪客取得下載向量，無法滿足本站目前的發佈方式。本批使用高程和 Natural Earth。 [HydroRIVERS 授權說明](https://www.hydrosheds.org/products/hydrorivers#license) · [條款 §2.1.2，PDF 頁 24–25](https://data.hydrosheds.org/file/technical-documentation/HydroSHEDS_TechDoc_v1_4.pdf#page=25)

### 下一步

- 階段 2B 從 `hydro.json` 取河道與岸線，按 `spec/boundaries.yaml` 對位和裁切。匯流處可共用頂點，低可信段與未裁定的古代界點保留虛線或斷口。
- Hydrogen 之後以 OpenBible 編號或英文名接 Astra 的和合本地名，讓書13:8 的河東場景能顯示約但河。
