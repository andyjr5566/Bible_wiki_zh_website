# 階段 2D：全站機械檢查

檢查日期：2026-12-02 23:55:48

採用建置後的 `dist/index.html`，以 Chrome `file://` 載入。視窗涵蓋桌機 1440×900、手機直式 390×844、手機橫式 844×390。開場 21 幕各在三種視窗擷取；工作台三分頁各檢查未選取、基色、以法蓮支派、希伯崙利未城四種狀態。另逐視窗檢查圖例／按鈕、新手教學面板、地點小卡與滾輪操作。

截圖：123 張。機械建置：typecheck 0 errors；Vitest 5 個檔案、41 項測試通過；Vite 單檔建置完成。

## 地圖文字與符號外框交疊（0 筆）

| 類別 | 畫面 | 細節 | 截圖檔名 |
|---|---|---|---|
| 地圖重疊 | — | 未觀察到 | — |

## 面板遮到地圖地物（0 筆）

| 類別 | 畫面 | 細節 | 截圖檔名 |
|---|---|---|---|
| 面板遮擋 | — | 未觀察到 | — |

## 經文與說明文字重複（標點移除後至少 10 字）（6 筆）

| 類別 | 畫面 | 細節 | 截圖檔名 |
|---|---|---|---|
| 文字重複 | desktop-1440x900／scene-02 | 書13:16（展開經文）與說明第 1 段連續相同／近似 10 字：「從亞嫩谷邊的亞羅珥和」 | desktop-1440x900/scene-02.png |
| 文字重複 | desktop-1440x900／scene-18 | 書19:50（大字經文）與說明第 1 段連續相同／近似 11 字：「了以法蓮山地的亭拿西拉」 | desktop-1440x900/scene-18.png |
| 文字重複 | mobile-390x844／scene-02 | 書13:16（展開經文）與說明第 1 段連續相同／近似 10 字：「從亞嫩谷邊的亞羅珥和」 | mobile-390x844/scene-02.png |
| 文字重複 | mobile-390x844／scene-18 | 書19:50（大字經文）與說明第 1 段連續相同／近似 11 字：「了以法蓮山地的亭拿西拉」 | mobile-390x844/scene-18.png |
| 文字重複 | mobile-landscape-844x390／scene-02 | 書13:16（展開經文）與說明第 1 段連續相同／近似 10 字：「從亞嫩谷邊的亞羅珥和」 | mobile-landscape-844x390/scene-02.png |
| 文字重複 | mobile-landscape-844x390／scene-18 | 書19:50（大字經文）與說明第 1 段連續相同／近似 11 字：「了以法蓮山地的亭拿西拉」 | mobile-landscape-844x390/scene-18.png |

## 一般滾輪量測（15 筆）

| 類別 | 畫面 | 細節 | 截圖檔名 |
|---|---|---|---|
| 滾輪 | desktop-1440x900／地圖 | 頁面 scrollY 16043→16563（Δ520px）；內部捲動：無；地圖縮放未變 | desktop-1440x900/scroll-地圖.png |
| 滾輪 | desktop-1440x900／左欄 | 頁面 scrollY 200→720（Δ520px）；內部捲動：無；地圖縮放未變 | desktop-1440x900/scroll-左欄.png |
| 滾輪 | desktop-1440x900／卡片 | 頁面 scrollY 16043→16043（Δ0px）；內部捲動：div.jld-workbench-panel 177→454；地圖縮放未變 | desktop-1440x900/scroll-卡片.png |
| 滾輪 | desktop-1440x900／展開經文 | 頁面 scrollY 164→684（Δ520px）；內部捲動：無；地圖縮放未變 | desktop-1440x900/scroll-展開經文.png |
| 滾輪 | desktop-1440x900／目錄抽屜 | 頁面 scrollY 16232→16232（Δ0px）；內部捲動：#jld-menu-drawer 0→99；地圖縮放未變 | desktop-1440x900/scroll-目錄抽屜.png |
| 滾輪 | mobile-390x844／地圖 | 頁面 scrollY 16673→17193（Δ520px）；內部捲動：無；地圖縮放未變 | mobile-390x844/scroll-地圖.png |
| 滾輪 | mobile-390x844／左欄 | 頁面 scrollY 591→1111（Δ520px）；內部捲動：無；地圖縮放未變 | mobile-390x844/scroll-左欄.png |
| 滾輪 | mobile-390x844／卡片 | 頁面 scrollY 17047→17047（Δ0px）；內部捲動：div.jld-workbench-panel 185→705；地圖縮放未變 | mobile-390x844/scroll-卡片.png |
| 滾輪 | mobile-390x844／展開經文 | 頁面 scrollY 513→1033（Δ520px）；內部捲動：無；地圖縮放未變 | mobile-390x844/scroll-展開經文.png |
| 滾輪 | mobile-390x844／目錄抽屜 | 頁面 scrollY 17111→17111（Δ0px）；內部捲動：#jld-menu-drawer 0→155；地圖縮放未變 | mobile-390x844/scroll-目錄抽屜.png |
| 滾輪 | mobile-landscape-844x390／地圖 | 頁面 scrollY 16508→17028（Δ520px）；內部捲動：無；地圖縮放未變 | mobile-landscape-844x390/scroll-地圖.png |
| 滾輪 | mobile-landscape-844x390／左欄 | 頁面 scrollY 465→985（Δ520px）；內部捲動：無；地圖縮放未變 | mobile-landscape-844x390/scroll-左欄.png |
| 滾輪 | mobile-landscape-844x390／卡片 | 頁面 scrollY 16508→17028（Δ520px）；內部捲動：無；地圖縮放未變 | mobile-landscape-844x390/scroll-卡片.png |
| 滾輪 | mobile-landscape-844x390／展開經文 | 頁面 scrollY 374→894（Δ520px）；內部捲動：無；地圖縮放未變 | mobile-landscape-844x390/scroll-展開經文.png |
| 滾輪 | mobile-landscape-844x390／目錄抽屜 | 頁面 scrollY 16722→16722（Δ0px）；內部捲動：#jld-menu-drawer 0→520；地圖縮放未變 | mobile-landscape-844x390/scroll-目錄抽屜.png |

## 一般滾輪沒有反應（0 筆）

| 類別 | 畫面 | 細節 | 截圖檔名 |
|---|---|---|---|
| 無反應位置 | — | 未觀察到 | — |

## Ctrl+滾輪游標下地點位移量測（3 筆）

| 類別 | 畫面 | 細節 | 截圖檔名 |
|---|---|---|---|
| 游標位移 | desktop-1440x900／Ctrl+滾輪 | 游標下地圖點位移 0.07px（Δx=-0.07、Δy=-0.02）；縮放有變 | desktop-1440x900/ctrl-wheel.png |
| 游標位移 | mobile-390x844／Ctrl+滾輪 | 游標下地圖點位移 0.12px（Δx=-0.1、Δy=-0.07）；縮放有變 | mobile-390x844/ctrl-wheel.png |
| 游標位移 | mobile-landscape-844x390／Ctrl+滾輪 | 游標下地圖點位移 0.13px（Δx=-0.1、Δy=-0.08）；縮放有變 | mobile-landscape-844x390/ctrl-wheel.png |

## 自然地物標籤樣式不一致（0 筆）

| 類別 | 畫面 | 細節 | 截圖檔名 |
|---|---|---|---|
| 樣式差異 | — | 未觀察到 | — |

## 主控台錯誤（0 筆）

| 類別 | 畫面 | 細節 | 截圖檔名 |
|---|---|---|---|
| 主控台錯誤 | — | 未觀察到 | — |

## 頁面橫向溢出（0 筆）

| 類別 | 畫面 | 細節 | 截圖檔名 |
|---|---|---|---|
| 橫向溢出 | — | 未觀察到 | — |

## 可見文字裁切（scrollWidth > clientWidth）（0 筆）

| 類別 | 畫面 | 細節 | 截圖檔名 |
|---|---|---|---|
| 文字裁切 | — | 未觀察到 | — |

## 文字重複判定與自然地物比較

文字重複依 `tasks/scene-displayed-verses.txt` 指定的節數，對照畫面中的大字經文、展開經文與下方說明段落；移除標點及空白後，列出至少 10 個連續相同或僅一字不同的片段。自然地物以 map label 的 water、water-major、river-path、valley、mtn 類別分組，逐視窗比較不同幕的 class、字級、字型及描邊。

## 逐畫面數據

| 畫面 | 文字標籤 | 符號／城點 | 重疊配對 | 面板遮擋 | 橫向溢出 | 裁切文字 | 截圖檔名 |
|---|---:|---:|---:|---:|---:|---:|---|
| 桌機 1440×900／scene-01 | 23 | 7 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-01.png |
| 桌機 1440×900／scene-02 | 23 | 11 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-02.png |
| 桌機 1440×900／scene-03 | 10 | 17 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-03.png |
| 桌機 1440×900／scene-04 | 21 | 13 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-04.png |
| 桌機 1440×900／scene-05 | 19 | 34 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-05.png |
| 桌機 1440×900／scene-06 | 18 | 21 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-06.png |
| 桌機 1440×900／scene-07 | 21 | 41 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-07.png |
| 桌機 1440×900／scene-08 | 19 | 48 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-08.png |
| 桌機 1440×900／scene-09 | 22 | 66 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-09.png |
| 桌機 1440×900／scene-10 | 24 | 51 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-10.png |
| 桌機 1440×900／scene-11 | 17 | 10 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-11.png |
| 桌機 1440×900／scene-12 | 18 | 46 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-12.png |
| 桌機 1440×900／scene-13 | 21 | 53 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-13.png |
| 桌機 1440×900／scene-14 | 19 | 26 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-14.png |
| 桌機 1440×900／scene-15 | 25 | 41 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-15.png |
| 桌機 1440×900／scene-16 | 25 | 39 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-16.png |
| 桌機 1440×900／scene-17 | 22 | 34 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-17.png |
| 桌機 1440×900／scene-18 | 6 | 35 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-18.png |
| 桌機 1440×900／scene-19 | 20 | 53 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-19.png |
| 桌機 1440×900／scene-20 | 20 | 60 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-20.png |
| 桌機 1440×900／scene-21 | 24 | 29 | 0 | 0 | 否 | 0 | desktop-1440x900/scene-21.png |
| 桌機 1440×900／tab-split-unselected | 24 | 31 | 0 | 0 | 否 | 0 | desktop-1440x900/tab-split-unselected.png |
| 桌機 1440×900／tab-split-base-gezer | 24 | 32 | 0 | 0 | 否 | 0 | desktop-1440x900/tab-split-base-gezer.png |
| 桌機 1440×900／tab-split-tribe-ephraim | 15 | 41 | 0 | 0 | 否 | 0 | desktop-1440x900/tab-split-tribe-ephraim.png |
| 桌機 1440×900／tab-split-levite-hebron | 25 | 29 | 0 | 0 | 否 | 0 | desktop-1440x900/tab-split-levite-hebron.png |
| 桌機 1440×900／tab-live-unselected | 25 | 54 | 0 | 0 | 否 | 0 | desktop-1440x900/tab-live-unselected.png |
| 桌機 1440×900／tab-live-base-gezer | 26 | 55 | 0 | 0 | 否 | 0 | desktop-1440x900/tab-live-base-gezer.png |
| 桌機 1440×900／tab-live-tribe-ephraim | 16 | 44 | 0 | 0 | 否 | 0 | desktop-1440x900/tab-live-tribe-ephraim.png |
| 桌機 1440×900／tab-live-levite-hebron | 26 | 52 | 0 | 0 | 否 | 0 | desktop-1440x900/tab-live-levite-hebron.png |
| 桌機 1440×900／tab-taken-unselected | 19 | 39 | 0 | 0 | 否 | 0 | desktop-1440x900/tab-taken-unselected.png |
| 桌機 1440×900／tab-taken-base-gezer | 19 | 37 | 0 | 0 | 否 | 0 | desktop-1440x900/tab-taken-base-gezer.png |
| 桌機 1440×900／tab-taken-tribe-ephraim | 17 | 41 | 0 | 0 | 否 | 0 | desktop-1440x900/tab-taken-tribe-ephraim.png |
| 桌機 1440×900／tab-taken-levite-hebron | 20 | 40 | 0 | 0 | 否 | 0 | desktop-1440x900/tab-taken-levite-hebron.png |
| 桌機 1440×900／overlay-coach | 26 | 55 | 0 | 0 | 否 | 0 | desktop-1440x900/overlay-coach.png |
| 桌機 1440×900／overlay-peek | 26 | 55 | 0 | 0 | 否 | 0 | desktop-1440x900/overlay-peek.png |
| 桌機 1440×900／scroll-地圖 | 12 | 26 | 0 | 0 | 否 | 0 | desktop-1440x900/scroll-地圖.png |
| 桌機 1440×900／scroll-左欄 | 23 | 11 | 0 | 0 | 否 | 0 | desktop-1440x900/scroll-左欄.png |
| 桌機 1440×900／scroll-卡片 | 24 | 32 | 0 | 0 | 否 | 0 | desktop-1440x900/scroll-卡片.png |
| 桌機 1440×900／scroll-展開經文 | 23 | 11 | 0 | 0 | 否 | 0 | desktop-1440x900/scroll-展開經文.png |
| 桌機 1440×900／scroll-目錄抽屜 | 24 | 32 | 0 | 0 | 否 | 0 | desktop-1440x900/scroll-目錄抽屜.png |
| 桌機 1440×900／ctrl-wheel | 21 | 47 | 0 | 0 | 否 | 0 | desktop-1440x900/ctrl-wheel.png |
| 手機直式 390×844／scene-01 | 15 | 4 | 0 | 0 | 否 | 0 | mobile-390x844/scene-01.png |
| 手機直式 390×844／scene-02 | 13 | 5 | 0 | 0 | 否 | 0 | mobile-390x844/scene-02.png |
| 手機直式 390×844／scene-03 | 8 | 4 | 0 | 0 | 否 | 0 | mobile-390x844/scene-03.png |
| 手機直式 390×844／scene-04 | 13 | 5 | 0 | 0 | 否 | 0 | mobile-390x844/scene-04.png |
| 手機直式 390×844／scene-05 | 12 | 17 | 0 | 0 | 否 | 0 | mobile-390x844/scene-05.png |
| 手機直式 390×844／scene-06 | 14 | 6 | 0 | 0 | 否 | 0 | mobile-390x844/scene-06.png |
| 手機直式 390×844／scene-07 | 14 | 27 | 0 | 0 | 否 | 0 | mobile-390x844/scene-07.png |
| 手機直式 390×844／scene-08 | 13 | 27 | 0 | 0 | 否 | 0 | mobile-390x844/scene-08.png |
| 手機直式 390×844／scene-09 | 15 | 30 | 0 | 0 | 否 | 0 | mobile-390x844/scene-09.png |
| 手機直式 390×844／scene-10 | 14 | 17 | 0 | 0 | 否 | 0 | mobile-390x844/scene-10.png |
| 手機直式 390×844／scene-11 | 9 | 6 | 0 | 0 | 否 | 0 | mobile-390x844/scene-11.png |
| 手機直式 390×844／scene-12 | 10 | 25 | 0 | 0 | 否 | 0 | mobile-390x844/scene-12.png |
| 手機直式 390×844／scene-13 | 10 | 26 | 0 | 0 | 否 | 0 | mobile-390x844/scene-13.png |
| 手機直式 390×844／scene-14 | 11 | 13 | 0 | 0 | 否 | 0 | mobile-390x844/scene-14.png |
| 手機直式 390×844／scene-15 | 10 | 12 | 0 | 0 | 否 | 0 | mobile-390x844/scene-15.png |
| 手機直式 390×844／scene-16 | 15 | 12 | 0 | 0 | 否 | 0 | mobile-390x844/scene-16.png |
| 手機直式 390×844／scene-17 | 21 | 7 | 0 | 0 | 否 | 0 | mobile-390x844/scene-17.png |
| 手機直式 390×844／scene-18 | 4 | 24 | 0 | 0 | 否 | 0 | mobile-390x844/scene-18.png |
| 手機直式 390×844／scene-19 | 16 | 17 | 0 | 0 | 否 | 0 | mobile-390x844/scene-19.png |
| 手機直式 390×844／scene-20 | 9 | 23 | 0 | 0 | 否 | 0 | mobile-390x844/scene-20.png |
| 手機直式 390×844／scene-21 | 15 | 8 | 0 | 0 | 否 | 0 | mobile-390x844/scene-21.png |
| 手機直式 390×844／tab-split-unselected | 9 | 12 | 0 | 0 | 否 | 0 | mobile-390x844/tab-split-unselected.png |
| 手機直式 390×844／tab-split-base-gezer | 5 | 22 | 0 | 0 | 否 | 0 | mobile-390x844/tab-split-base-gezer.png |
| 手機直式 390×844／tab-split-tribe-ephraim | 9 | 21 | 0 | 0 | 否 | 0 | mobile-390x844/tab-split-tribe-ephraim.png |
| 手機直式 390×844／tab-split-levite-hebron | 7 | 11 | 0 | 0 | 否 | 0 | mobile-390x844/tab-split-levite-hebron.png |
| 手機直式 390×844／tab-live-unselected | 4 | 14 | 0 | 0 | 否 | 0 | mobile-390x844/tab-live-unselected.png |
| 手機直式 390×844／tab-live-base-gezer | 4 | 20 | 0 | 0 | 否 | 0 | mobile-390x844/tab-live-base-gezer.png |
| 手機直式 390×844／tab-live-tribe-ephraim | 8 | 25 | 0 | 0 | 否 | 0 | mobile-390x844/tab-live-tribe-ephraim.png |
| 手機直式 390×844／tab-live-levite-hebron | 4 | 14 | 0 | 0 | 否 | 0 | mobile-390x844/tab-live-levite-hebron.png |
| 手機直式 390×844／tab-taken-unselected | 3 | 9 | 0 | 0 | 否 | 0 | mobile-390x844/tab-taken-unselected.png |
| 手機直式 390×844／tab-taken-base-gezer | 5 | 21 | 0 | 0 | 否 | 0 | mobile-390x844/tab-taken-base-gezer.png |
| 手機直式 390×844／tab-taken-tribe-ephraim | 12 | 18 | 0 | 0 | 否 | 0 | mobile-390x844/tab-taken-tribe-ephraim.png |
| 手機直式 390×844／tab-taken-levite-hebron | 4 | 10 | 0 | 0 | 否 | 0 | mobile-390x844/tab-taken-levite-hebron.png |
| 手機直式 390×844／overlay-coach | 4 | 20 | 0 | 0 | 否 | 0 | mobile-390x844/overlay-coach.png |
| 手機直式 390×844／overlay-peek | 4 | 20 | 0 | 0 | 否 | 0 | mobile-390x844/overlay-peek.png |
| 手機直式 390×844／scroll-地圖 | 0 | 2 | 0 | 0 | 否 | 0 | mobile-390x844/scroll-地圖.png |
| 手機直式 390×844／scroll-左欄 | 13 | 5 | 0 | 0 | 否 | 0 | mobile-390x844/scroll-左欄.png |
| 手機直式 390×844／scroll-卡片 | 4 | 13 | 0 | 0 | 否 | 0 | mobile-390x844/scroll-卡片.png |
| 手機直式 390×844／scroll-展開經文 | 15 | 4 | 0 | 0 | 否 | 0 | mobile-390x844/scroll-展開經文.png |
| 手機直式 390×844／scroll-目錄抽屜 | 5 | 22 | 0 | 0 | 否 | 0 | mobile-390x844/scroll-目錄抽屜.png |
| 手機直式 390×844／ctrl-wheel | 5 | 23 | 0 | 0 | 否 | 0 | mobile-390x844/ctrl-wheel.png |
| 手機橫式 844×390／scene-01 | 16 | 2 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-01.png |
| 手機橫式 844×390／scene-02 | 15 | 4 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-02.png |
| 手機橫式 844×390／scene-03 | 10 | 5 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-03.png |
| 手機橫式 844×390／scene-04 | 15 | 6 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-04.png |
| 手機橫式 844×390／scene-05 | 13 | 15 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-05.png |
| 手機橫式 844×390／scene-06 | 11 | 4 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-06.png |
| 手機橫式 844×390／scene-07 | 11 | 25 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-07.png |
| 手機橫式 844×390／scene-08 | 11 | 31 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-08.png |
| 手機橫式 844×390／scene-09 | 11 | 31 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-09.png |
| 手機橫式 844×390／scene-10 | 13 | 18 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-10.png |
| 手機橫式 844×390／scene-11 | 10 | 6 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-11.png |
| 手機橫式 844×390／scene-12 | 10 | 24 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-12.png |
| 手機橫式 844×390／scene-13 | 9 | 26 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-13.png |
| 手機橫式 844×390／scene-14 | 12 | 15 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-14.png |
| 手機橫式 844×390／scene-15 | 11 | 15 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-15.png |
| 手機橫式 844×390／scene-16 | 12 | 16 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-16.png |
| 手機橫式 844×390／scene-17 | 21 | 6 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-17.png |
| 手機橫式 844×390／scene-18 | 4 | 28 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-18.png |
| 手機橫式 844×390／scene-19 | 15 | 13 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-19.png |
| 手機橫式 844×390／scene-20 | 9 | 23 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-20.png |
| 手機橫式 844×390／scene-21 | 16 | 5 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scene-21.png |
| 手機橫式 844×390／tab-split-unselected | 13 | 10 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/tab-split-unselected.png |
| 手機橫式 844×390／tab-split-base-gezer | 7 | 22 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/tab-split-base-gezer.png |
| 手機橫式 844×390／tab-split-tribe-ephraim | 9 | 25 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/tab-split-tribe-ephraim.png |
| 手機橫式 844×390／tab-split-levite-hebron | 8 | 9 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/tab-split-levite-hebron.png |
| 手機橫式 844×390／tab-live-unselected | 5 | 14 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/tab-live-unselected.png |
| 手機橫式 844×390／tab-live-base-gezer | 6 | 21 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/tab-live-base-gezer.png |
| 手機橫式 844×390／tab-live-tribe-ephraim | 8 | 32 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/tab-live-tribe-ephraim.png |
| 手機橫式 844×390／tab-live-levite-hebron | 5 | 14 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/tab-live-levite-hebron.png |
| 手機橫式 844×390／tab-taken-unselected | 3 | 9 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/tab-taken-unselected.png |
| 手機橫式 844×390／tab-taken-base-gezer | 8 | 21 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/tab-taken-base-gezer.png |
| 手機橫式 844×390／tab-taken-tribe-ephraim | 10 | 22 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/tab-taken-tribe-ephraim.png |
| 手機橫式 844×390／tab-taken-levite-hebron | 4 | 10 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/tab-taken-levite-hebron.png |
| 手機橫式 844×390／overlay-coach | 6 | 21 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/overlay-coach.png |
| 手機橫式 844×390／overlay-peek | 6 | 21 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/overlay-peek.png |
| 手機橫式 844×390／scroll-地圖 | 0 | 0 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scroll-地圖.png |
| 手機橫式 844×390／scroll-左欄 | 15 | 4 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scroll-左欄.png |
| 手機橫式 844×390／scroll-卡片 | 0 | 0 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scroll-卡片.png |
| 手機橫式 844×390／scroll-展開經文 | 16 | 2 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scroll-展開經文.png |
| 手機橫式 844×390／scroll-目錄抽屜 | 7 | 22 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/scroll-目錄抽屜.png |
| 手機橫式 844×390／ctrl-wheel | 6 | 23 | 0 | 0 | 否 | 0 | mobile-landscape-844x390/ctrl-wheel.png |

## 測量總數

- 畫面截圖：123
- 地圖文字／符號外框交疊：0；支派名交疊 0（被蓋 0）；選取地點交疊 0（被蓋 0）
- 面板與地圖地物交疊：0；支派名 0；選取地點 0；二十一人 0
- 經文／說明重複片段：6
- 一般滾輪量測：15；無反應：0
- Ctrl+滾輪位移量測：3；位移大於 0.5px：0
- 自然地物樣式差異：0
- 主控台錯誤：0
- 橫向溢出畫面：0
- 可見裁切文字元素：0
