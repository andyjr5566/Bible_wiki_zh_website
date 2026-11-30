// 首頁「繼續閱讀」卡與「我的捷徑」小卡的結構，只在這裡定義一次（純資料，不碰 DOM）。
// 伺服器端（HomeHub.tsx 的隱藏骨架）與瀏覽器端（resumeCard.ts／shortcutCard.ts 畫的真卡片）都從這裡取結構，
// 元素種類與 class 完全相同，所以高度必然一致；日後改卡片只需要改這個檔案。
export interface HubNode {
  tag: "div" | "p" | "span" | "small" | "a"
  className: string
  text?: string
  children?: HubNode[]
}

/** 骨架的占位字：用全形空白，讓行高與真正的中文字走同一套（CJK 後備字型）行高計算；半形空白會量出較矮的行。 */
const placeholder = (length: number) => "　".repeat(length)

export const SHORTCUT_HINT = "在經文上選字按「書籤」，就會出現在這裡。"

export function resumeCardNode(content: { title: string; meta: string } | null): HubNode {
  return {
    tag: "div",
    className: "bwz-resume",
    children: [
      { tag: "span", className: "bwz-resume-kicker", text: "繼續閱讀" },
      { tag: "span", className: "bwz-resume-title", text: content?.title ?? placeholder(10) },
      { tag: "span", className: "bwz-resume-meta", text: content?.meta ?? placeholder(10) },
      { tag: "a", className: "bwz-resume-go", text: "繼續 ›" },
    ],
  }
}

/** labels 為 null 時是骨架（兩個占位連結）。 */
export function resumeMoreNode(labels: readonly string[] | null): HubNode {
  const links = labels ?? [placeholder(10), placeholder(10)]
  return {
    tag: "p",
    className: "bwz-resume-more",
    children: [
      { tag: "span", className: "bwz-resume-more-label", text: "最近也讀了：" },
      ...links.map((label): HubNode => ({ tag: "a", className: "bwz-resume-link", text: label })),
    ],
  }
}

export function shortcutCardNode(kind: "v" | "n", label: string): HubNode {
  return {
    tag: "a",
    className: `bwz-hub-shortcut bwz-hub-shortcut-${kind === "n" ? "node" : "verse"}`,
    children: [
      { tag: "span", className: "bwz-hub-shortcut-label", text: label },
      { tag: "small", className: "bwz-hub-shortcut-kind", text: kind === "n" ? "條目" : "經文" },
    ],
  }
}

export function shortcutHintNode(): HubNode {
  return { tag: "p", className: "bwz-hub-shortcuts-hint", text: SHORTCUT_HINT }
}

export function shortcutGridNode(cards: readonly { kind: "v" | "n"; label: string }[]): HubNode {
  return { tag: "div", className: "bwz-hub-shortcuts-grid", children: cards.map((c) => shortcutCardNode(c.kind, c.label)) }
}

/** 骨架的 6 張占位卡（前 4 張經文、後 2 張條目，與手機只顯示 4 張的規則相容）。 */
export function shortcutSkeletonGridNode(): HubNode {
  return shortcutGridNode(Array.from({ length: 6 }, (_, i) => ({ kind: i < 4 ? "v" : "n", label: placeholder(8) })))
}
