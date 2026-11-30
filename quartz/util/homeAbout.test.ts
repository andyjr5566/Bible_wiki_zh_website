import assert from "node:assert/strict"
import test from "node:test"
import type { Element, ElementContent, Root, RootContent } from "hast"
import { applyHomeAbout } from "./homeAbout"

const txt = (value: string): ElementContent => ({ type: "text", value })
const el = (
  tagName: string,
  children: ElementContent[] = [],
  properties: Element["properties"] = {},
): Element => ({
  type: "element",
  tagName,
  properties,
  children,
})
const root = (...children: RootContent[]): Root => ({ type: "root", children })

function nodeText(node: ElementContent): string {
  if (node.type === "text") return node.value
  if (node.type !== "element") return ""
  return node.children.map(nodeText).join("")
}

test("wraps homepage content from the first h2 and lists emoji-free section titles", () => {
  const title = el("h1", [txt("首頁")])
  const intro = el("blockquote", [el("p", [txt("引言")])])
  const rule = el("hr")
  const source = el("h2", [txt("📚 資料來源")], { id: "資料來源" })
  const sourceBody = el("p", [txt("來源內容")])
  const usage = el("h2", [el("a", [txt("使用"), el("em", [txt("方式")])], { href: "#使用方式" })])
  const usageBody = el("ul", [el("li", [txt("步驟")])])
  const appendix = el("h2", [txt("🧭 附錄")])
  const page = root(title, intro, rule, source, sourceBody, usage, usageBody, appendix)

  assert.equal(applyHomeAbout(page, { slug: "index" }), true)
  assert.deepEqual(page.children.slice(0, 3), [title, intro, rule])

  const details = page.children[3]
  assert.equal(details?.type, "element")
  if (details?.type !== "element") return
  assert.equal(details.tagName, "details")
  assert.deepEqual(details.properties.className, ["collapsible-section", "bwz-home-about"])
  assert.equal(details.properties.open, undefined)

  const summary = details.children[0]
  assert.equal(summary?.type, "element")
  if (summary?.type !== "element") return
  assert.equal(summary.tagName, "summary")
  assert.equal(nodeText(summary.children[0]!), "關於本站")
  assert.equal(nodeText(summary.children[1]!), "資料來源、使用方式、附錄")

  const content = details.children[1]
  assert.equal(content?.type, "element")
  if (content?.type !== "element") return
  assert.deepEqual(content.children, [source, sourceBody, usage, usageBody, appendix])
})

test("leaves non-home pages completely unchanged", () => {
  const page = root(el("h1", [txt("別頁")]), el("h2", [txt("內容")]))
  const original = structuredClone(page)

  assert.equal(applyHomeAbout(page, { slug: "about" }), false)
  assert.deepEqual(page, original)
})

test("leaves a homepage without h2 headings completely unchanged", () => {
  const page = root(el("h1", [txt("首頁")]), el("p", [txt("只有引言")]), el("hr"))
  const original = structuredClone(page)

  assert.equal(applyHomeAbout(page, { slug: "index" }), false)
  assert.deepEqual(page, original)
})

test("uses only plain text from rich h2 content in the summary", () => {
  const page = root(
    el("h2", [
      txt("✍️ "),
      el("a", [el("strong", [txt("作者")]), txt("的話")], { href: "#author" }),
    ]),
    el("p", [txt("正文")]),
  )

  applyHomeAbout(page, { slug: "index" })
  const details = page.children[0]
  assert.equal(details?.type, "element")
  if (details?.type !== "element") return
  const summary = details.children[0]
  assert.equal(summary?.type, "element")
  if (summary?.type !== "element") return
  assert.equal(nodeText(summary.children[1]!), "作者的話")
})
