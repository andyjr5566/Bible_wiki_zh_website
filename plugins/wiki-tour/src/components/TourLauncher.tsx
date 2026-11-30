import type { QuartzComponent, QuartzComponentProps } from "@quartz-community/types";
import { isHomeSlug } from "../../../../quartz/util/homeSlug";
// @ts-expect-error - inline script imported as string by esbuild loader
import earlyScript from "./scripts/early.inline.ts";
// @ts-expect-error - inline script imported as string by esbuild loader
import script from "./scripts/tour.inline.ts";
// @ts-expect-error - css imported as string by esbuild loader
import style from "./styles/tour.scss";

// 首頁先輸出卡片，由 <head> 的早期腳本在第一次繪製前依狀態與閱讀紀錄決定是否隱藏。
// 手機說明按鈕由工具列元件預先輸出；面板與情境提示由每頁載入的腳本掛上。
const TourLauncher = ((() => {
  const Component: QuartzComponent = ({ fileData }: QuartzComponentProps) => {
    if (!isHomeSlug(fileData.slug)) {
      return null;
    }

    return (
      <div class="wiki-tour-launcher" data-tour-launcher="true">
        <span class="bwz-seal" aria-hidden="true">
          導
        </span>
        <div class="wiki-tour-launcher-body">
          <strong>第一次來嗎？</strong>
          <span>跟著讀一段〈出埃及記 12 章〉，約 4 分鐘學會搜尋、連結預覽、追主題、查來源，還有一章的整理與地圖。</span>
        </div>
        <div class="wiki-tour-launcher-actions">
          <button class="bwz-btn primary" type="button" data-tour-open="true">
            開始互動導覽
          </button>
          <button class="bwz-btn" type="button" data-tour-help="true" aria-label="打開說明中心（快捷鍵 ?）">
            說明中心 <kbd>?</kbd>
          </button>
          <button class="bwz-btn link wiki-tour-launcher-dismiss" type="button" data-tour-dismiss="true" title="關閉導覽提示">
            不用了
          </button>
        </div>
      </div>
    );
  };

  Component.beforeDOMLoaded = earlyScript;
  Component.afterDOMLoaded = script;
  Component.css = style;
  return Component;
}) satisfies QuartzComponent) as unknown as QuartzComponent;

export default TourLauncher;
