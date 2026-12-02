# REQUESTS（階段 3B — Hydrogen 狀態更新）

階段 3A 所補齊之 `src/data/content.json` 共 70 張卡（含 `about`、`tutorial`、`levite-table-intro` 與 7 題 `problem-*`）及 `src/data/entries.json` 271 筆知識庫對照已全面接上前端頁面。

## 後續資料銜接說明（非阻塞）
- `src/data/geometry-v1.json` 凡經 Sol 更新座標或界段，前端名冊（443 筆）、城邑清單與地圖皆已動態讀取格式，無須改程式即會自動顯現。
- 利未 48 城中 18 筆標示「對應不確定」的項目，目前皆可展開看《書21》與《代上6》原文經節與對讀依據（`m.basis`）；其中西布倫組（約念、加珥他、丁拿、拿哈拉）與雅雜另連結至 `problem-chronicles-levites` 的四家註釋原句。其餘 13 筆若日後需逐筆附加個別註釋書引文卡，可在 `content/` 補齊對應卡號，前端可即掛即用。
- 知識庫條目連結（`entries.json`）涵蓋 7 題難題中的 6 題（`problem-city-counts` 依 3A 說明無獨立對應條目，前端已做有條目才顯示按鈕的安全處理）。
- 〈關於〉中提及「點開那座城，地圖會用淡淡的圓標出另一說的位置」：目前 `place-debir`（底璧）及其餘具 `alternatives` 座標的 `multi` 城在選取後會直接於安全距（不與他標重疊時）繪出虛線「另一說」圓圈。若特定城在全圖比例尺下「另一說」緊貼主城半徑內，需局部放大（或由點擊「到地圖看」拉近視角）才易看清。
