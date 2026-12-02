# 階段 2B　Sonnet 甲

## 寫了哪些卡（15 張，都在 content/）

- 開場：scene-01、02、03、04、05、18、19、20、21
- 分地插曲：episode-caleb、episode-zelophehad、episode-joseph-complaint、episode-timnath-serah、episode-transjordan-num32
- taken-summary

## 核對結果

- 引句共 37 個，每個都已對回原檔該行，是連續原字串（腳本逐一比對，0 個不符）。
- text 片段沒有「」；格式用 build-content.mjs 的 buildContent 單獨檢查這 15 張，通過。
- 證據編號都在證據包裡，唯一例外見下。
- GT 署名：10 個 GT 引句，署名都從原檔該段段末照抄（含 ── 與 ―― 兩種破折號後的名字、《》），與證據包標的子來源一致。
- KC、BH 的 quote 都附中譯，中譯忠實、不增減。

## 需要總監注意

1. taken-summary 的 KC 引句 "What must be taken possession of is determined by lot. Taking possession and dividing are two things."（kingcomments_joshua_13.txt 第 15 行）不在證據包，我另立編號 taken-kc-two-things。這是 Claude.md 4.3 指定優先使用的句子，原檔逐字核對無誤；若要嚴格限於證據包，請補進 taken.md 或換掉這段。
2. scene-01、02、03、04、05 的經節描述只用證據包列出的經節；scene-04 沒有逐一列猶大城名，只寫四個區域與迦勒、耶路撒冷兩件事。
3. 目前 content/ 內其他人的檔（allot-judah.yaml 第 12 段、allot-manasseh-east.yaml 第 8 段）text 含「」，會讓整體建置失敗，不是我的檔。

## 證據不夠、沒有寫的

- scene-03 的 GT 利未人句（scene-03-gt-levites）：與書14:4 重複，沒用。
- scene-02 的 BH 摩西分地句、scene-20 的 BH 逃城句：與經文重複，沒用。
- 西羅非哈的女兒、約瑟家嫌地少兩件事在開場 scene-05 不展開，留給插曲卡。
