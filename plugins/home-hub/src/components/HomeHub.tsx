import type {
  QuartzComponent,
  QuartzComponentConstructor,
  QuartzComponentProps,
} from "@quartz-community/types";
import { buildCatalog } from "../../../../quartz/util/bookCatalog";
import { isHomeSlug } from "../../../../quartz/util/homeSlug";
// 書卷格子是 book-picker 外掛提供的共用元件（打包進這個外掛的 dist）；分頁、鍵盤、灰色書卷提示由 book-picker 的腳本統一處理
import { BookGrid } from "../../../book-picker/src/components/BookGrid";
import { BOOKS_LABEL } from "../../../book-picker/src/lib/labels";
import { compactCatalog } from "../lib/catalogData";
import { extractMasthead } from "../lib/masthead";
import { resumeCardNode, resumeMoreNode, shortcutHintNode, shortcutSkeletonGridNode, type HubNode } from "../lib/hubStructure";
import { Masthead } from "./Masthead";
// @ts-expect-error - inline script imported as string by esbuild loader
import earlyScript from "./scripts/early.inline.ts";
// @ts-expect-error - inline script imported as string by esbuild loader
import script from "./scripts/hub.inline.ts";
// @ts-expect-error - css imported as string by esbuild loader
import gridStyle from "../../../book-picker/src/components/styles/bookGrid.scss";
// @ts-expect-error - css imported as string by esbuild loader
import style from "./styles/hub.scss";
// @ts-expect-error - css imported as string by esbuild loader
import mastheadStyle from "./styles/masthead.scss";

// 把 hubStructure 的結構畫成 JSX（骨架用；真卡片由瀏覽器端的 hubDom 依同一份結構建立）。
// 骨架裡的 <a> 沒有 href，不能被 Tab 到；aria-hidden 讓螢幕閱讀器略過。
function HubTree({ node, ...rootAttrs }: { node: HubNode; [attr: string]: unknown }) {
  const Tag = node.tag as "div";
  return (
    <Tag class={node.className} {...rootAttrs}>
      {node.text}
      {node.children?.map((child) => <HubTree node={child} />)}
    </Tag>
  );
}

// 入口按鈕連到的頁面（只在這裡定義一次）。互動網站的總入口就是「附錄 › 互動網站」那一頁（網址不變，版面由 quartz/util/interactiveHast.ts 產生）。
const APPENDIX_INDEX = "appendix/index";
const WEBSITE_HUB = "appendix/website/index";

// 介紹影片（YouTube）：完整介紹與使用教學；各功能的短片放在每篇教學文章開頭
const INTRO_VIDEO_ID = "Zc0Gt7rBTEk";
const INTRO_VIDEO_URL = `https://www.youtube.com/watch?v=${INTRO_VIDEO_ID}`;

// 首頁入口：搜尋 → 繼續閱讀 → 書卷 → 互動網站／附錄；最前面是刊頭（網站標題與介紹，來自 index.md）。
// 繼續閱讀卡的內容是讀者本機的紀錄，只能在瀏覽器裡畫；這裡只嵌入「有哪些章」（章號而已）讓瀏覽器判斷章還在不在。
// 腳本每頁都會載入（負責記錄閱讀位置），所以非首頁一律不畫任何東西。
const HomeHub: QuartzComponent = ({ fileData, allFiles, tree }: QuartzComponentProps) => {
  const isIndex = isHomeSlug(fileData.slug);
  if (!isIndex) return null;

  const catalog = buildCatalog(allFiles.map((file) => file.slug ?? ""));
  const link = (slug: string) => "./" + slug.split("/").map(encodeURIComponent).join("/");
  // 內容不符合取出規則時是 null：不畫刊頭，文章也不會被隱藏任何東西（頁面維持原狀）
  const masthead = extractMasthead(tree);

  const hub = (
    <section class="bwz-hub" aria-label="讀經入口" data-catalog={JSON.stringify(compactCatalog(catalog))}>
      <button type="button" class="bwz-hub-search" data-hub-search>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <span class="bwz-hub-search-text">
          搜尋經文<span class="bwz-hub-wide">，或輸入「出 12:3」</span>
        </span>
        <kbd aria-hidden="true" data-hub-kbd>
          Ctrl K
        </kbd>
      </button>

      {/* 介紹影片卡：縮圖固定寬高，載入時版面不跳動；在新分頁打開 YouTube */}
      <a class="bwz-hub-video" href={INTRO_VIDEO_URL} target="_blank" rel="noopener">
        <img
          src={`https://i.ytimg.com/vi/${INTRO_VIDEO_ID}/mqdefault.jpg`}
          alt=""
          width={320}
          height={180}
          loading="lazy"
          decoding="async"
        />
        <span class="bwz-hub-video-text">
          <span class="bwz-hub-video-title">🎬 一支影片認識知識庫</span>
          <span class="bwz-hub-video-sub">完整介紹與使用教學・約 12 分鐘</span>
        </span>
        <span class="bwz-hub-video-go" aria-hidden="true">▶</span>
      </a>

      <div class="bwz-hub-resume" data-hub-resume data-state="pending">
        <HubTree node={resumeCardNode(null)} data-resume-skeleton="" aria-hidden="true" />
        <HubTree node={resumeMoreNode(null)} data-resume-skeleton-more="" aria-hidden="true" />
      </div>

      <section class="bwz-hub-shortcuts" data-hub-shortcuts aria-label="我的捷徑">
        <div class="bwz-hub-shortcuts-head">
          <div class="bwz-hub-h" role="heading" aria-level={2}>我的捷徑</div>
          <a class="bwz-hub-shortcuts-manage" href={link("my-notes")}>管理書籤 →</a>
        </div>
        <div class="bwz-hub-shortcuts-content" data-hub-shortcuts-content>
          <HubTree node={shortcutHintNode()} data-shortcut-skeleton-hint="" aria-hidden="true" />
          <HubTree node={shortcutSkeletonGridNode()} data-shortcut-skeleton-grid="" aria-hidden="true" />
        </div>
      </section>

      <div class="bwz-hub-books">
        {/* 不用 <h2> 元素：主題外掛的 `html[saved-theme] body h2` 沒有分層，外掛的樣式贏不了它；用 role=heading 語意相同 */}
        <div class="bwz-hub-h" role="heading" aria-level={2}>
          {BOOKS_LABEL}
        </div>
        <BookGrid catalog={catalog} fromSlug="index" idPrefix="bwz-hub" layout="grid" />
        <p class="bwz-hub-note">灰色的書卷研讀頁還在整理中，會陸續開放。</p>
      </div>

      <div class="bwz-hub-links">
        <a href={link(WEBSITE_HUB)}>互動網站</a>
        <a href={link(APPENDIX_INDEX)}>附錄</a>
      </div>
    </section>
  );

  return (
    <>
      {masthead && <Masthead masthead={masthead} />}
      {hub}
    </>
  );
};

HomeHub.beforeDOMLoaded = earlyScript;
HomeHub.afterDOMLoaded = script;
// 書卷格子的共用樣式（左欄選擇器也會載入同一份，重複無害）
HomeHub.css = `${gridStyle}
${style}
${mastheadStyle}`;

export default (() => HomeHub) satisfies QuartzComponentConstructor;
