# 階段 2（B3）：Codex Sol — 城邑的位置考證（第二版）＋重出幾何

你是 Codex（gpt-6.2-sol）。工作目錄是本站。

## 為什麼

幾何第 1 版裡，加利利四支派、瑪拿西等用「已定位的城」畫光暈。現在已定位的城不多（例如拿弗他利北半部幾乎是空的），因為第一版位置考證只做了疆界點與自然地物。這一批把 `spec/lists/cities.yaml` 裡的城邑也考證一遍。

## 先讀

`位置考證.md`（開頭〈總監裁決〉與〈取捨依據〉，**照同一套規則**）、`evidence/位置候選.json`（第一版的結構，照它的格式擴充）、`spec/places.yaml`、`spec/lists/cities.yaml`、`src/data/ob-candidates.json`、`collect/reference/`（TIPNR、Pleiades、From Villages to Empires）。

## 範圍

只寫 `evidence/位置候選.json`（擴充城邑）、`位置考證.md`（新增〈城邑〉一章，不改既有內容）、`scripts/`、`src/data/geometry-v1.json`（重出）、`tools/out/P2B/`、`進度/階段2B3_Sol城邑.md`。不需要網路。中文用檔案工具寫；不要 git 寫入。

## 要做的

1. 對 `cities.yaml` 裡每一座還沒有建議位置的城，照〈取捨依據〉提出建議：候選（OpenBible 分數、Pleiades、From Villages to Empires 的鐵器時代記錄）、庫內註釋「即今日某遺址」的原句（逐字、檔名、行號）、採用哪一個、理由、其他說法。跨距 ≤ 25 公里取中間值，超過不取中點；沒有可靠位置就「暫留名冊」。同名城依 `places.yaml` 的分筆，不可以混用座標。
2. 機械檢查：每座建議的城到它所屬支派其他城的距離，超過 40 公里的列出來（可能是同名城對錯）；落在海上的一律退回。
3. 用你上一批的程式重出 `geometry-v1.json` 與七張核對圖（城多了，光暈範圍會改變）。
4. 回報寫到 `進度/階段2B3_Sol城邑.md`：考證了幾座、建議定位幾座、暫留名冊幾座、離群的有哪些、哪些要總監裁決。**你只寫建議，總監裁決**。
