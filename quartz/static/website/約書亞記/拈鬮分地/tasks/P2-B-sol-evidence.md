# 階段 2（B）：Codex Sol — 其餘卡片的證據包

你是 Codex（gpt-6.2-sol）。工作目錄是本站。這是照規則的整理工作：從來源找出每張卡可用的原句，逐字附出處。不寫讀者文字（那是 Claude Sonnet 的工作）。

## 先讀

`evidence/ch18.md`（**照它的格式做**：每筆四級標題是穩定編號，下面依序是經節、證據類別、來源與段末署名、檔名與行號、逐字摘句、一句內部用途）、`spec/content-format.md`、`spec/places.yaml`、`spec/samples.json`、根目錄 `AGENTS.md`〈不得猜測來源或原文資料〉〈Commentary 與 STEP 的角色區分〉。

## 範圍

只寫 `evidence/` 底下的新檔與 `進度/階段2B_Sol證據.md`。不改既有的五份證據包。不需要網路。中文用檔案編輯工具寫；交件前掃 `???`；不要 git 寫入。

## 要做的證據包

- `evidence/scenes-a.md`：開場第 1–5 幕（書13:1–7、13:8–33、14、15、16–17）。
- `evidence/scenes-b.md`：第 18–21 幕（書19:49–51、20、21:1–42、21:43–45）。
- `evidence/tribes.md`：十二個支派卡（`allot-reuben`、`allot-gad`、`allot-manasseh-east`、`allot-judah`、`allot-ephraim`、`allot-manasseh-west`、`allot-benjamin`、`allot-zebulun`、`allot-issachar`、`allot-asher`、`allot-naphtali`、`allot-dan`）：地業在哪裡、界線怎麼寫、各家對範圍與特點的說法。
- `evidence/kanah-more.md`：加拿河其餘三段（`seg-kanah-01`、`seg-kanah-02`、`seg-kanah-04`）。
- `evidence/episodes.md`：迦勒求得希伯崙（書14:6–15、15:13–19）、西羅非哈的女兒（書17:3–6）、約瑟子孫嫌地少（書17:14–18）、約書亞得亭拿西拉（書19:49–50）、河東與民32。
- `evidence/taken.md`：書13:1–6 與書21:43–45 怎麼一起讀；以及耶路撒冷、迦薩、迦特、亞實突、伯善、米吉多、他納、多珥、以伯蓮、隱多珥、利善、基述、瑪迦這些記載城各家的說法。

## 規則

- 來源只用：`raw_scripture/`、`raw_data/` 該章的 CT／GT／KC／BH／STEP、`appendix/fhl_maps/texts/`、`06 約書亞記/第N章.md`、`link_folder/` 條目。查不到就寫查不到，不要補。
- 摘句必須是該檔該行的**連續原字串**，一字不改；英文來源保留英文。
- GT 寫出同一段段末的署名；那一段沒有署名就只寫 GT，不可拿下一段的署名。
- 每份證據包做完就存檔。最後寫一支檢查（放在 `evidence/_check.py` 或 `.mjs` 皆可）逐筆比對摘句與原檔行，結果貼進回報。
- 回報寫到 `進度/階段2B_Sol證據.md`：每份的筆數、核對結果、哪些卡證據不足。
