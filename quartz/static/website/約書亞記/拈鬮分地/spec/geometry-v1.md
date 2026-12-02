# 第 1 版重建圖資料契約

`src/data/geometry-v1.json` 使用 WGS 84。每個點是 `[經度, 緯度]`，順序與 v0 相同。根層的 `version` 為 `jld-v1`，`label`、`date`、`bbox`、`sources` 供地圖標示版本、圖框與來源。

## 標記、疆界與填色

- `places[placeId]` 保留 `name`、`lon`、`lat`，並附 `placed`、`confidence`、`mode`、經節、異名、取捨和其他候選。只畫 `placed: true`。只留名冊的經緯度為 `null`。同帶候選以各軸中位數定位，`spanKm` 保留採納候選的最大跨度。超過 25 公里只採主要候選。`basis: 範例定位` 表示該項沿用已製作的樣例位置。
- `segments[segmentId]` 保留規格中的全部 121 個穩定 ID。每段有 `owners`（支派與經節）、`drawing`、`partIds`、實際用於畫線的 `placeIds`、`side`、經文、取捨和證據 ID。原規格的 `from`、`to` 仍可能指向名冊。已知的斷口端點放 `gapEndpoints`，未定位的放 `gapPlaceIds`。`partial` 標示只取地物的一段或只辨得一端。`omitted` 記推估線捨棄的原因。推估相鄰點間的線長至多 15 公里，並檢查是否穿過其他支派已閉合的填色。由水系裁取的地物線依其各自的信度顯示。
- `drawing` 為 `solid`、`dashed`、`mixed`、`gap` 或 `side`。實線依地物，虛線表示推估走向或地形分歧，混合段逐一讀判定。斷口和只標側向的記錄沒有線。東、西、南、北側以 `east`、`west`、`south`、`north` 儲存，沿水線只在資料標側向。
- `segmentGeometry` 是未量化的 TopoJSON。以 `topojson-client.feature(segmentGeometry, segmentGeometry.objects.boundaryParts)` 取回線，按 GeoJSON feature 的 `id` 對回 `parts[partId]`。每份 `parts` 有 `drawing`、`hydroId` 與 `ownerSides`，透過同一個 ID 供不同經節、支派與填色重用。總覽按 ID 去重，依線逐條畫。迦得／便雅憫的重合河段與約瑟家的共界各存一份。
- `fills[allotmentId].coordinates` 使用 GeoJSON MultiPolygon 的座標格式，外環逆時針，內環順時針。填色須有三個來源界段，或兩個界段且其中有兩份可辨的水系線。來源線長至少等於補邊總長，原環與裁切後的多邊形須有效，陸地面積至少 150 平方公里。未通過的原因列在 `reason`，顯示改用光暈。
- 每個 `perimeter` 項目含來源線 ID 與 `reversed`，可追查裁切前的界段順序。`bridges` 逐項存 `bridged: true`、補邊兩端、兩側的線段 ID、長度與淡出距離 `fadeM`。若在已定位地點轉折，`controlIds` 記該地點，對應的線段 ID 為 `null`。以距離補邊線段由淡漸濃乘上填色透明度。界線取自 `segments`。
- `tribes` 保留 v0 的 `name`、`kind`、`ring`、`points`、`label`，另附 `segmentIds`、`placeIds`、`cityIds`、`contextPlaceIds`。城邑取自 `spec/lists/cities.yaml` 中已定位的項目，並收已定位的陸地界點。河東瑪拿西以巴珊、基列和睚珥城邑的已定位地標示意。`label` 在各自的填色或光暈內部。`ring` 僅存最大外環供既有介面相容，完整上色用 `fills` 或 `halo`。
- `kind: cluster` 的 `halo` 存 `centers`（各定位點）、`radiusM`、完整陸地與岸側裁切後的 `mask`，以及半徑四分之三內的 `coverage`。每點用 `max(0, 1 − 距離 / radiusM)²` 畫漸層，以最大值合併並套 `mask`。`coverage` 用於檢查 150 平方公里的最低可見面積與標籤位置。兩個遮罩的外環均只作裁切，城邑群的視覺邊緣維持漸淡。
- `natural[naturalId]` 以 GeoJSON 地物存河、海岸、湖岸、谷與山，附 `label`、`name`、`aliases`、`biblical`、`refs` 與 `sourceIds`。`waterMask` 是封閉水面外環；大海、鹽海、基尼烈海用原水系遮罩。鹽海採約 −395 公尺的近似岸線，包含南側淺盆。舊 `rivers` 仍可讀出 `name`、`line`，正式水系用 `natural`。
- `survey` 自 [固定輸入](geometry-v1-fixed-inputs.json) 讀取 21 個勘地停駐點。利未城從 `samples.json` 保留各次分城的 ID、名稱、宗族及逃城身分，有本版確定位置才附座標。`unconquered` 自同一份固定輸入保留名稱與經節，有定位時提供標籤位置，`ring` 為空。

## 建置與驗證

在本站 PowerShell 執行。兩組谷線試算與核對圖使用 P2A 快取高程，繪圖使用 Windows 微軟正黑體。

```powershell
npm run geometry
python -B scripts/render-geometry-v1.py
npm run verify
```

河道和海岸按控制點裁取原有線。因流便、迦得交接未定，各自靠近鹽海北端留一小段空白。兩岸填色以約但河線及兩湖為遮罩，陸地以三處水面裁切。谷線以局部等距近似公尺網格、D8 匯流量和窄走廊求兩組最低成本路徑，結果見 `valleyTrials`。加拿河沿用已完成的兩組參數比較與水系範圍，分歧的一段用虛線；通海的雅孔河也是虛線。

亞設取西頓至亞革悉的海岸，拿弗他利取基尼烈海西岸與相接的約但河，以薩迦取伯示麥往約但河的接點及河段。拿弗他利與以薩迦所臨的下游河段共用迦得線段，保留兩側各自的經文依據。
