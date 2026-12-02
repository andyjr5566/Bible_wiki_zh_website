# 階段 4G・刪掉不再使用的檔案

Sol 做到刪檔與改程式後 Codex 額度用完，驗收由總監完成。

## 刪掉的檔案

| 檔案 | 理由 |
| --- | --- |
| `src/data/examples.json` | 階段 1 的樣例資料；前端 4C 起不讀，幾何重建用到的三塊已搬到 `spec/geometry-v1-fixed-inputs.json` |
| `src/data/geometry-v0.json` | 第 0 版幾何；只剩 `unconquered`、`survey` 被重建程式讀，已一起搬到上面的固定輸入 |
| `scripts/sync-example-places.mjs` | 只為了把正式座標回寫到 `examples.json` |
| `scripts/build-examples.py` | 產生 `examples.json` 的舊程式；`package.json` 的 `examples` 指令一併拿掉 |
| `scripts/build-geometry.py` | 舊的幾何入口；`npm run geometry` 改直接跑 `scripts/build-geometry-v1.mjs` |
| `scripts/review-city-evidence.py` | 階段 2B3 一次性彙整城邑候選；產物 `evidence/位置候選.json` 保留 |

## 改動

- `scripts/build-geometry-v1.mjs` 改讀 `spec/geometry-v1-fixed-inputs.json`（加拿河試算的穩健度、未得之地清單、勘地點）。
- `scripts/geometry-v1.test.ts` 不再拿舊樣例比對，改查名冊點座標為空、利未城與西緬城邑用正式定位、固定輸入原樣帶進幾何。
- `scripts/site-data.mjs` 拿掉 `examples.json` 的壓縮輸出。

## 驗收（總監）

- 重出 `geometry-v1.json` 與刪檔前逐位元組相同；`npm run content` 結果不變（70 張卡）。
- `npm run build`：51 項測試通過，單檔 1,829,730 bytes，與刪檔前相同。
- 全站搜尋已刪檔名：程式、設定、測試裡沒有殘留引用。
