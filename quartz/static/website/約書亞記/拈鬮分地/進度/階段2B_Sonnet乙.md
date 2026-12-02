# 階段 2B｜Claude Sonnet（乙）｜2026-12-01

## 寫了哪些卡（28 張，都在 `content/`）

- 十二支派：allot-reuben、allot-gad、allot-manasseh-east、allot-judah、allot-ephraim、allot-manasseh-west、allot-benjamin、allot-zebulun、allot-issachar、allot-asher、allot-naphtali、allot-dan
- 加拿河：seg-kanah-01、seg-kanah-02、seg-kanah-04
- 城卡：place-jerusalem、place-gaza、place-gath、place-ashdod、place-beth-shean、place-megiddo、place-taanach、place-dor、place-ibleam、place-en-dor、place-leshem、place-geshur、place-maacah

## 核對結果

- 28 檔逐一讀回：每個 `quote` 都是證據包該筆引文、也都是原檔該行的連續原字串（機器逐筆比對，0 不符）。
- 所有 `evidenceIds` 都在證據包裡（0 缺）。
- GT 的 `subsource` 由原檔該行所在段落的段末署名機械取出，與證據包標的署名一致；沒有署名的（他普亞遺址那段）填 `null`。
- KC、BH 的 `quote` 都附 `translation`，中譯照原句，不增不減，保留 seems、likely、appears 一類語氣。
- 說明文字（`text`）內沒有「」；沒有「不是…而是」句型。
- 英文來源以外的註釋都放 `quote`，沒有自行拼接或刪節。

## 證據不夠、所以沒寫或只寫到經文為止的地方

- 十二支派卡沒有位置的公里數、遺址辨認：證據包只有各家的方位與範圍原句，沒有的不補。
- 流便與迦得在約但河邊的交接、迦得與流便和瑪拿西半支派在基列的劃分：證據包沒有，卡片只寫「經文沒有寫」。
- 以薩迦西邊的終點：只寫經文沒寫，並列 KC 說到地中海、其他家只講相鄰支派。
- 加拿河從他普亞入谷的確切點、入海的水道與地點：證據包明記查不到，卡片寫「經文沒有寫」。
- 迦薩、迦特、亞實突、各家對位置的辨認（遺址名稱）：證據包只有亞實突的 GT 一句與迦特相對迦薩的一句，其餘沒有，不補。
- 他納的方位：CT 與華爾頓寫的方向相反，兩家各自成段並列，沒有裁決。
- 三處山岡：只用 CT 對隱多珥那一句的說法；BH 對多珥相連地區 Naphath 的說法放在多珥卡。
- 基述：書13:2 的基述人與河東的基述分開寫，三家（GT、BH、CT）說法各列；沒有判定哪一家對。
- 西布倫是否臨海：經文界線沒有提海；KC、GT、BH 各自成段，沒有下結論。
- 士師記 1 章與代上 6 的對照：這批城卡的證據包沒有給代上 6 對應，沒寫。

## 備註

- 卡片說明文字裡，把來源寫成代號（CT、GT、KC、BH）的只有以薩迦卡最後一句「KC 寫到地中海，CT 和 GT 只講相鄰的支派與地區」，沿用渲染時程式換名稱的規則。
- 其他檔一律沒動，沒有 git commit。
