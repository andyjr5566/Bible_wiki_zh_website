import type { Element, ElementContent, Root, RootContent } from "hast"

export interface HomeAboutContext {
  slug: string
}

const ABOUT_CLASS = "bwz-home-about"
const ABOUT_TITLE = "關於本站"

// 只去掉標題開頭的 emoji，讓原始 h2 留在內容裡、摘要文字保持精簡。
const LEADING_EMOJI =
  /^(?:(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*)|\p{Regional_Indicator}{2})+\s*/u

function textContent(node: ElementContent): string {
  if (node.type === "text") return node.value
  if (node.type !== "element") return ""
  return node.children.map(textContent).join("")
}

function isHeading(node: RootContent): node is Element {
  return node.type === "element" && node.tagName === "h2"
}

function text(value: string): ElementContent {
  return { type: "text", value }
}

function element(tagName: string, className: string[], children: ElementContent[]): Element {
  return { type: "element", tagName, properties: { className }, children }
}

/**
 * 首頁從第一個 h2 起收進「關於本站」；前面的 h1、引言與 hr 是 home-hub 刊頭要取出的內容。
 * 其他頁面與沒有 h2 的首頁保持原樣。
 */
export function applyHomeAbout(root: Root, ctx: HomeAboutContext): boolean {
  if (ctx.slug !== "index") return false

  const start = root.children.findIndex(isHeading)
  if (start < 0) return false

  const sections = root.children.slice(start)
  const headings = sections
    .filter(isHeading)
    .map((heading) =>
      textContent(heading as ElementContent)
        .replace(LEADING_EMOJI, "")
        .trim(),
    )
    .filter(Boolean)
    .join("、")

  const summary = element(
    "summary",
    ["collapsible-summary"],
    [
      element("span", ["collapsible-title"], [text(ABOUT_TITLE)]),
      element("span", ["bwz-home-about-headings"], [text(headings)]),
    ],
  )
  const content = element("div", ["collapsible-content"], sections as ElementContent[])
  const details = element("details", ["collapsible-section", ABOUT_CLASS], [summary, content])

  // h2 以前保留原位置，讓刊頭抽取規則與首頁書卷格子不受影響。
  root.children = [...root.children.slice(0, start), details]
  return true
}
