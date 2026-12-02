# 階段 1（A）：Codex Astra — 資料契約、驗收樣本、證據包、三個實例的疆界規格

你是 Codex（gpt-6.2-astra）。總監是 Claude。工作目錄是本站：`C:\Obsidian\Hermes\scripture\appendix\website\約書亞記\拈鬮分地\`。

## 先讀

1. 本站 `Claude.md`（設計定案）、`GOAL.md`（尤其第 4、7、9 節）
2. `示意稿/圖/*.jpg`（使用者已看過並同意整體方向）
3. `討論/第2輪_Codex_Astra.md`、`討論/第3輪_Codex_Astra.md`（你自己先前的提案）
4. 根目錄 `AGENTS.md` 的〈不得猜測來源或原文資料〉〈Commentary 與 STEP 的角色區分〉

## 範圍

- 你只寫：`src/data/types.ts`、`src/data/*.test.ts`、`evidence/`、`spec/`（`spec/lists/` 除外）、`content/_example.yaml`、`進度/階段1_Astra.md`。
- Codex Sol 同時在建 Vite 骨架（`package.json`、`vite.config.ts`、`scripts/`、`src/data/*.json`）。不要碰他的檔；vitest 由他裝，你的測試先寫好。
- 這一階段不需要網路。
- 不要 git commit／push／checkout／reset／stash。
- 中文一律用檔案編輯工具（apply_patch）寫，**不要經 PowerShell 管線**；交件前 `Select-String -Pattern '\?\?\?'` 掃你寫過的檔。

## 交付

1. **`src/data/types.ts`：資料契約**，涵蓋 `Claude.md` 第 6 節全部，外加：
   - 證據：經節、逐字摘句、證據類別（經文明說／綜合整理／註釋解讀／經文沒說）；引註釋時要有來源（CT／GT〈子來源〉／KC／BH／STEP／FHL）、檔名、行號。
   - 重建版本：版本代號、日期、資料來源清單。
   - 疆界段：照 `Claude.md` 5.3（段編號跨版本不變、所屬支派可兩個、方位、起訖地點、經文關係、經節與原句、畫法、參數、端點可信度、走向可信度、理由）。
   - 地名：中文名、別名、同名地方分開的 id、STEP 的英文名、經節、OpenBible 候選（Sol 匹配後填）、採用與理由、位置可信度、位置模式（點／一帶／不詳）、條目（類型＋名稱）。
   - 讀者文字的連結方式：每筆資料以 id 對應 `content/` 裡的文字。
   - 每個欄位用中文註解寫清楚意思。
2. **`spec/content-format.md`＋`content/_example.yaml`**：Claude Sonnet 寫讀者文字的格式。以資料 id 對應；文字中每段「」引句附 `file` 與 `line`，讓閘門逐字比對；英文來源的英文原句與中譯分開放。
3. **`spec/samples.yaml`（或 .json）**：
   - **利未四十八城全表**：照書21:13–40 逐城列出城名、受城宗族、給城支派（可多個，書21:9–16 猶大與西緬合給）、經節、是不是逃城；代上6 的名稱逐字取自 `raw_scripture/歷代志上/第6章.txt`，找不到就留空並標明「代上6 沒有列」。
   - 希伯崙的三筆關係、兩個迦特臨門、書17:11 的六個地名、七鬮次序與經節、六座逃城（書20:7–8）。
4. **`src/data/contract.test.ts`**：用 samples 驗 `Claude.md` 第 6 節五個驗收題和 `GOAL.md` 第 9 節的數量關係。在 vault 內時再逐字比對經文；vault 外自動略過（判斷方式：往上找得到 `raw_scripture` 資料夾）。
5. **`evidence/` 證據包**，每包一個 .md，給 Sonnet 寫文字、也給閘門用。每筆附經節或「檔名＋行號」、**逐字原句**（照原檔，一個字都不改；英文來源保留英文）、GT 寫出段末標的子來源（段落沒有標出處就只寫 GT，不可拿下一段的標記）、一句你的用途說明（不公開）。
   - `evidence/ch18.md`：開場第 6–17 幕（書18:1–19:51）每幕要用的經文；各家對派人、勘地、冊子、拈鬮、七鬮的說法。
   - `evidence/gezer.md`：基色（書16:3、16:10、21:21、士1:29）＋各家說法＋位置辨認。
   - `evidence/kanah.md`：加拿河、他普亞（書16:6–8、17:7–10）＋各家說法與位置辨認。
   - `evidence/simeon.md`：西緬（書19:1–9）。
   - `evidence/debir.md`：底璧（書15:15–17、21:15）的位置辨認，例如 GT 所引華爾頓（`raw_data/ccbiblestudy_GT_joshua_15.txt` 約第 228 行）。
   - 來源只用：`raw_scripture/`、`raw_data/` 該章的 CT／GT／KC／BH／STEP、`appendix/fhl_maps/texts/`、本庫章節主檔 `06 約書亞記/第N章.md`、`link_folder/` 條目。**查不到就寫查不到，不要補。**
6. **`spec/boundaries.yaml`**：三個實例的逐段規格（加拿河那幾段、西緬城群、底璧位置）。每個地名附 STEP 的英文名，從 `raw_data/stepbible_joshua_N.txt` 照原樣取，讓 Sol 對到 OpenBible。
7. **回報**寫到 `進度/階段1_Astra.md`（格式照 `GOAL.md` 第 11 節）。三個人同時工作，不要寫 `進度.md`。

做不到或需要總監決定的，寫在回報裡，不要自己改方向。
