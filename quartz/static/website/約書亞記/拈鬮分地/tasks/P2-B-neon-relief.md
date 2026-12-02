# 階段 2（B）：Gemini Neon — 正式地形底圖（Blender）

你是 Gemini Neon，這個網站的設計者。工作目錄是本站。

## 先讀

`設計稿.md`（你的設計，尤其色票與地圖）、`public/relief/relief-v0.json`（現在暫用底圖的投影格式：Web Mercator 原點、zoom、範圍）、`collect/terrain-tiles/SOURCE.md`（Sol 做好的高程 GeoTIFF：全區 zoom 10、幾條河谷 zoom 12）、`src/data/hydro.json`（河線與岸線）。

## 範圍

只寫 `scripts/blender/`、`public/relief/`、`design/`、`進度/階段2B_Neon底圖.md`。可以用這台電腦的 Blender（Blender MCP）。不要動其他檔；不要關使用者開著的 Blender 場景（另開新檔工作）。

## 要做的

1. 用 Blender 從 Sol 的高程渲染**亮、暗兩版**地形暈渲，範圍北緯 29.8–34.8、東經 33.6–37.2。**投影與像素對應必須和 `relief-v0.json` 同一套 Web Mercator 格式**（寫出新的 `relief-v1.json`：原點、zoom、寬高、範圍），讓 Hydrogen 只換檔名就能對齊。
2. 風格照你的設計稿：低對比、讓支派色與河線看得清楚；海與湖用設計稿的水色；鹽海、基尼烈海的水面要和 `hydro.json` 的岸線對齊。
3. 檔案用壓縮格式（WebP），每張目標 1.2 MB 以下；寫出實際大小。
4. **對齊檢查**：把 `hydro.json` 的河線與岸線疊在新底圖上，輸出 `design/relief-v1-check-light.png`、`design/relief-v1-check-dark.png`，以及約但河谷、加拿河兩張局部，證明河線在谷底、岸線貼著水面。
5. 回報寫到 `進度/階段2B_Neon底圖.md`。
