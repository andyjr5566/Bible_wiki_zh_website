# 階段 2B — Codex Luna

日期：2026-12-01

## 完成統計

- 城邑清單：298 筆，27 組。
- 取得記載：83 筆。
- 分幕地名：693 個幕次地名出現，涵蓋 21 幕；其中 73 個出現標為自然地物。
- `node scripts/check-lists.mjs`：0 errors，PASS。

## 未對應地名 ID

未找到需要另造 ID 的具名地名。以下 8 筆是泛稱、未指名位置或沒有地點的總結記載，因此保留 `placeId: null`：

- 書13:1「未得之地」
- 書21:43「全地」
- 書21:44「四境」
- 書21:45（本節沒有具名地點）
- 士1:19「平原」
- 士1:28（本節沒有具名地點）
- 士1:32「那地」
- 士1:34「山地／平原」

書13:30 的「睚珥的一切城邑」有集合地名 ID `place-havvoth-jair`，但沒有逐城列出的個別地名 ID；清單沒有代填 60 個城名。

## 經文總數與清單筆數不一致

| 分組 | 經文所寫總數 | 列出的城邑 ID |
|---|---:|---:|
| `manasseh-jair-towns` | 共六十個（60） | 0 |
| `judah-south-29` | 共二十九座城（29） | 36 |
| `judah-lowland-14` | 共十四座城（14） | 15 |
| `zebulun-12` | 共十二座城（12） | 17 |
| `issachar-16` | 共十六座城（16） | 15 |
| `asher-22` | 共二十二座城（22） | 23 |
| `naphtali-19` | 共十九座城（19） | 23 |

依規格保留這些差異，沒有湊數或改名。

## 檢查器輸出

```text
cities: 298 rows in 27 groups
events: 83 rows
scene-places: 693 place appearances in 21 scenes
unresolved event places: 8
UNRESOLVED 書13:1: 未得之地
UNRESOLVED 書21:43: 全地
UNRESOLVED 書21:44: 四境
UNRESOLVED 書21:45: no named place
UNRESOLVED 士1:19: 平原
UNRESOLVED 士1:28: no named place
UNRESOLVED 士1:32: 那地
UNRESOLVED 士1:34: 山地／平原
city count mismatches: 7
MISMATCH manasseh-jair-towns: Scripture 共六十個 (60); listed 0
MISMATCH judah-south-29: Scripture 共二十九座城 (29); listed 36
MISMATCH judah-lowland-14: Scripture 共十四座城 (14); listed 15
MISMATCH zebulun-12: Scripture 共十二座城 (12); listed 17
MISMATCH issachar-16: Scripture 共十六座城 (16); listed 15
MISMATCH asher-22: Scripture 共二十二座城 (22); listed 23
MISMATCH naphtali-19: Scripture 共十九座城 (19); listed 23
errors: 0
PASS
```
