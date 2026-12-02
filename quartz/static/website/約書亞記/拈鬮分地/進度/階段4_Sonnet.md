# 階段 4 Sonnet：audit/final.md 文字項目處理紀錄

驗證：`npm run content`（70 張卡）與 `npx vitest run scripts/content.test.ts`（5 項）皆通過。只改 `content/*.yaml`、`evidence/problems.md`、本檔。

## 一、必須改：引文、中譯與掛名

| 項目 | 處理 |
|---|---|
| scene-18 | BibleHub 中譯補第二句「他照主的命令，得了以法蓮山地的亭拿西拉，重建那城，作為自己的住處。」 |
| allot-asher | BH 中譯改為「亞設支派是雅各與悉帕所生之子的後裔，在迦南北部沿海地區得了肥沃的土地。」 |
| place-geshur、place-maacah | KC 中譯改為「但約但河靠曠野的這一邊，也和河西一樣，仍有仇敵沒有被趕出去（13節）。」 |
| allot-gad | 末段只寫兩節經文各說什麼（書13:25 迦得有基列的各城、書13:31 瑪拿西半支派得基列的一半），三支派分基列的說法留在已掛名的 BH 與 CT 段。 |
| place-leshem | 開頭只寫經文事實（攻取利善、住在那裡、改名為但）；「為什麼另尋地方」改為士師記記了什麼；地業太小的原因只留在具名的 KC 段。 |
| allot-naphtali | 刪「北邊的」。 |
| scene-20 | 「四個宗族」改為「四組利未人」。 |
| problem-city-counts | 開頭分清三種數字；亞設與拿弗他利分段交代沿界地名與逐名列出的城（拿弗他利 7 個沿界名＋16 個堅固城名）；新增黃迦勒對拿弗他利十九座的說明（CT_19:299）；收尾恢復「可能」「有學者認為」，刪「四套註釋沒有說明」；睚珥寫「共六十個，這節沒有逐城列名」。 |
| seg-kanah-02、seg-kanah-03 | BH 引句 `ref` 改為「書16:8 註，引書17:9」（兩卡共三處）。 |

## 二、第 5 點卡片文字

見 problem-city-counts。地圖幾何、介面與程式（第 1–4、6–7 點）不屬文字，未動。

## 三、關於頁出處（about.yaml）

- 大海岸線取自 Natural Earth；基尼烈海輪廓取自 ESA WorldCover、另用 Natural Earth 核對；鹽海南盆比對仍寫 ESA。保留署名與授權。
- 刪 OpenBible 的處理步驟（清除標記、縮小數位數），刪「檔案本身沒有附版本與授權聲明」，保留作者、授權、有改動、查讀入口。
- 新增書19:22、29、33「通到」河海、沿岸取哪一段是本站重建；虛線說明加入河道走向不穩的情形。

## 建議改

- allot-manasseh-east：KC 中譯「包括基列的一部分」；allot-gad：BH 中譯「使這一帶容易反覆受到戰事波及」。
- episode-zelophehad：改為「除了河東的基列和巴珊，瑪拿西在河西還有十分地；西羅非哈的女兒也在瑪拿西的子孫中得了產業」。
- tutorial：「聖經原文」改「和合本經文」，刪「基色旁邊」，直接請讀者點「看加拿河這段界線」。
- problem-reuben-gad、problem-shihor、problem-zebulun-sea：不同 GT 子來源各拆成獨立段，署名不變。
- problem-zebulun-sea：補引 GT_19:188「但這似乎不合創 49:13 和 申 33:18-19 的記載」，總結段並列。
- 新增證據編號（evidence/problems.md）：`naphtali-ct-count`、`zebulun-gt-notfit`。

## 未處理（非文字範圍）

`spec/boundaries.yaml` 同步、`src/` 介面與地點卡內部話、幾何與資料問題，留給工程與總監。
