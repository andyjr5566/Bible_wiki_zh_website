import assert from "node:assert/strict"
import test from "node:test"
import type { Element, ElementContent, Root } from "hast"
import { applyInteractiveSites, describeChapterNodes, el } from "./interactiveHast"
import { sitesForChapter } from "./interactiveSites"
import { registry } from "./interactiveSites.fixture"

function text(value: string): ElementContent {
  return { type: "text", value }
}

function spaced(nodes: Element[]): Root {
  const children: Root["children"] = []
  nodes.forEach((node, index) => {
    if (index) children.push(text("\n"))
    children.push(node)
  })
  return { type: "root", children }
}

function heading(tag: "h1" | "h2" | "h3", title: string): Element {
  return el(tag, { id: title }, [
    title,
    el("a", {
      role: "anchor",
      "aria-hidden": "true",
      href: `#${title}`,
      className: ["internal", "internal-link"],
    }, [el("svg", {}, [])]),
  ])
}

function nav(): Element {
  return el("div", { className: ["table-container"] }, [
    el("table", {}, [el("tr", {}, [
      el("th", {}, ["前一章"]),
      el("th", {}, ["回目錄"]),
      el("th", {}, ["下一章"]),
    ])]),
  ])
}

function mapList(label: string): Element {
  return el("ul", {}, [el("li", {}, [label])])
}

function chapterPage(
  book: string,
  chapter: number,
  options: {
    appendix?: boolean
    oldInteractive?: string
    bottomNav?: boolean
    verseList?: boolean
  } = {},
): Root {
  const nodes: Element[] = [
    heading("h1", `${book} 第${chapter}章`),
    nav(),
  ]
  if (options.verseList !== false) {
    nodes.push(el("ol", {}, [
      el("li", {}, ["耶和華曉諭摩西說："]),
      el("li", {}, ["百姓聽見了。"]),
    ]))
  }
  nodes.push(
    el("hr"),
    heading("h2", "本章知識節點"),
    heading("h3", "神學"),
    mapList("原有知識節點"),
    el("hr"),
    heading("h2", "本章整理"),
    el("p", {}, ["原有整理內容"]),
  )
  if (options.appendix !== false) {
    nodes.push(
      heading("h2", "附錄"),
      heading("h3", "相關地圖"),
      mapList("原有地圖"),
    )
    if (options.oldInteractive !== undefined) {
      nodes.push(
        heading("h3", options.oldInteractive),
        mapList("舊清單：方舟"),
      )
    }
  }
  if (options.bottomNav !== false) nodes.push(nav())
  return spaced(nodes)
}

function descendants(root: Root | Element): Element[] {
  const result: Element[] = []
  for (const child of root.children) {
    if (child.type !== "element") continue
    result.push(child, ...descendants(child))
  }
  return result
}

function byClass(root: Root | Element, className: string): Element[] {
  return descendants(root).filter((node) => {
    const classes = node.properties.className
    return Array.isArray(classes) && classes.includes(className)
  })
}

function directByClass(root: Root, className: string): Element[] {
  return root.children.filter(
    (node): node is Element =>
      node.type === "element" &&
      Array.isArray(node.properties.className) &&
      node.properties.className.includes(className),
  )
}

function nodeText(node: Element | Root): string {
  return node.children.map((child) => {
    if (child.type === "text") return child.value
    if (child.type === "element") return nodeText(child)
    return ""
  }).join("")
}

function firstClass(node: Element): string | undefined {
  const value = node.properties.className
  return Array.isArray(value) ? String(value[0]) : undefined
}

function elements(root: Root): Element[] {
  return root.children.filter((node): node is Element => node.type === "element")
}

function frameTitles(root: Root | Element): string[] {
  return byClass(root, "bwz-ia-frame").map((frame) => {
    const headingNode = byClass(frame, "bwz-ia-title")[0]
    return headingNode ? nodeText(headingNode).replace("↗（在新分頁開啟）", "") : ""
  })
}

test("創世記 6：舊互動清單換成一張卡，其他附錄與頂端導覽保持原位", () => {
  const root = chapterPage("創世記", 6, { oldInteractive: "互動網站" })
  const oldMapHeading = elements(root).find((node) => node.properties.id === "相關地圖")
  const oldMapList = elements(root)[elements(root).indexOf(oldMapHeading!) + 1]
  const topNav = elements(root)[1]
  const verseList = elements(root)[2]

  assert.equal(applyInteractiveSites(root, {
    slug: "01-創世記/第6章",
    registry,
  }), true)

  assert.equal(descendants(root).filter((node) => node.tagName === "h3" && node.properties.id === "互動網站").length, 1)
  assert.equal(directByClass(root, "bwz-ia-chapter").length, 1)
  assert.deepEqual(frameTitles(root), ["方舟"])
  assert.equal(byClass(root, "bwz-ia-tcover").length, 1)
  assert.equal(byClass(root, "bwz-ia-title")[0].tagName, "h4")
  assert.equal(byClass(root, "bwz-ia-deep").length, 0)
  assert.ok(elements(root).includes(oldMapHeading!))
  assert.ok(elements(root).includes(oldMapList))
  assert.equal(nodeText(oldMapList), "原有地圖")
  assert.ok(!nodeText(root).includes("舊清單：方舟"))
  assert.ok(elements(root).indexOf(topNav) < elements(root).indexOf(verseList))
  assert.equal(firstClass(elements(root)[elements(root).indexOf(verseList) - 1]), "bwz-ia-line")
  assert.match(nodeText(byClass(root, "bwz-ia-line")[0]), /本章有 1 個互動網站/)
  assert.match(nodeText(byClass(root, "bwz-ia-line")[0]), /方舟/)
})

test("出埃及記 12：小卡接在相關地圖後，排序、deep link 與封面正確", () => {
  const root = chapterPage("出埃及記", 12)
  const original = elements(root)
  const mapListNode = original.find((node) => node.tagName === "ul" && nodeText(node) === "原有地圖")!
  const bottomNav = original.at(-1)!

  assert.equal(applyInteractiveSites(root, {
    slug: "02-出埃及記/第12章",
    registry,
  }), true)

  const topLevel = elements(root)
  const card = directByClass(root, "bwz-ia-chapter")[0]
  assert.ok(topLevel.indexOf(mapListNode) < topLevel.indexOf(card))
  assert.ok(topLevel.indexOf(card) < topLevel.indexOf(bottomNav))
  assert.deepEqual(frameTitles(card), ["耶和華的節期", "摩西五經的律法"])
  const lawFrame = byClass(card, "bwz-ia-frame")[1]
  const lawLinks = descendants(lawFrame).filter((node) => node.tagName === "a" && node.properties.target === "_blank")
  assert.ok(lawLinks.every((node) => String(node.properties.href) === registry.sites.find((site) => site.key === "摩西五經/律法地圖")?.url + "#/ref/出12"))
  assert.ok(lawLinks.every((node) => (node.properties.rel as string[]).includes("noopener")))
  assert.equal(byClass(card, "bwz-ia-all")[0].properties.href, registry.base + "/")
  assert.equal(byClass(card, "bwz-ia-all")[0].properties.dataRouterIgnore, "")
  assert.equal(nodeText(byClass(lawFrame, "bwz-ia-deep")[0]), "直接跳到「出埃及記 12 章」的律法")
  assert.equal(
    (() => {
      const cover = byClass(lawFrame, "bwz-ia-art")[0].children[0]
      return cover.type === "element" ? cover.properties.src : null
    })(),
    registry.sites.find((site) => site.key === "摩西五經/律法地圖")?.cover,
  )
})

test("申命記 4：沒有附錄時，只在底部導覽前建立附錄", () => {
  const root = chapterPage("申命記", 4, { appendix: false })
  const topNav = elements(root)[1]
  const bottomNav = elements(root).at(-1)!

  assert.equal(applyInteractiveSites(root, {
    slug: "05-申命記/第4章",
    registry,
  }), true)

  const topLevel = elements(root)
  const appendix = topLevel.find((node) => node.tagName === "h2" && node.properties.id === "附錄")!
  assert.ok(topLevel.indexOf(topNav) < topLevel.indexOf(appendix))
  assert.ok(topLevel.indexOf(appendix) < topLevel.indexOf(bottomNav))
  assert.deepEqual(frameTitles(root), ["摩西五經的律法"])
  assert.equal(topLevel.filter((node) => node.tagName === "h2" && node.properties.id === "附錄").length, 1)
})

test("申命記 1 沒有網站時，包含原有附錄的樹完全不變", () => {
  const root = chapterPage("申命記", 1, { oldInteractive: "互動網站" })
  const original = structuredClone(root)

  assert.deepEqual(sitesForChapter(registry.sites, { book: 5, chapter: 1 }), [])
  assert.equal(applyInteractiveSites(root, {
    slug: "05-申命記/第1章",
    registry,
  }), false)
  assert.deepEqual(root, original)
})

test("沒有經文 ol 時不插上方一行，小卡照放", () => {
  const root = chapterPage("創世記", 6, { verseList: false })
  assert.equal(applyInteractiveSites(root, {
    slug: "01-創世記/第6章",
    registry,
  }), true)
  assert.equal(byClass(root, "bwz-ia-line").length, 0)
  assert.deepEqual(frameTitles(root), ["方舟"])
})

test("非章節頁完全不變", () => {
  const root = spaced([heading("h1", "亞倫"), el("p", {}, ["人物內容"])])
  const original = structuredClone(root)
  assert.equal(applyInteractiveSites(root, {
    slug: "link_folder/人物/亞倫",
    registry,
  }), false)
  assert.deepEqual(root, original)
})

test("同一棵章節樹重複轉換仍冪等", () => {
  const chapter = chapterPage("創世記", 6, { oldInteractive: "互動網站" })
  const chapterContext = {
    slug: "01-創世記/第6章",
    registry,
  }
  assert.equal(applyInteractiveSites(chapter, chapterContext), true)
  const onceChapter = structuredClone(chapter)
  assert.equal(applyInteractiveSites(chapter, chapterContext), false)
  assert.deepEqual(chapter, onceChapter)


})

test("互動網站標題的空白經正規化後仍替換舊清單", () => {
  for (const oldTitle of ["互動 網站", " 互動網站 ", "互動　網站"]) {
    const root = chapterPage("創世記", 6, { oldInteractive: oldTitle })
    assert.equal(applyInteractiveSites(root, {
      slug: "01-創世記/第6章",
      registry,
    }), true)
    assert.equal(descendants(root).filter(
      (node) => node.tagName === "h3" && node.properties.id === "互動網站",
    ).length, 1)
    assert.ok(!nodeText(root).includes("舊清單：方舟"))
  }
})

test("舊格式：附錄外的「相關資源 › 互動網站」也拿掉，小卡只出現在附錄", () => {
  const root = chapterPage("創世記", 6, { appendix: false })
  const verseIndex = root.children.findIndex((node) => node.type === "element" && node.tagName === "ol")
  root.children.splice(
    verseIndex + 1,
    0,
    text("\n"),
    heading("h2", "相關資源"),
    text("\n"),
    heading("h3", "互動網站"),
    text("\n"),
    mapList("舊清單：方舟"),
  )

  assert.equal(applyInteractiveSites(root, { slug: "01-創世記/第6章", registry }), true)
  const interactiveHeadings = descendants(root).filter((node) => node.tagName === "h3" && node.properties.id === "互動網站")
  assert.equal(interactiveHeadings.length, 1)
  assert.ok(!nodeText(root).includes("舊清單：方舟"))
  const top = elements(root)
  const appendixIndex = top.findIndex((node) => node.tagName === "h2" && node.properties.id === "附錄")
  assert.ok(appendixIndex > 0)
  assert.ok(top.indexOf(interactiveHeadings[0]) > appendixIndex)
})

test("建置時的導覽表格是裸 table（還沒包 table-container）也認得，小卡在它之前", () => {
  const bare = (): Element => el("table", {}, [el("tr", {}, [el("th", {}, ["前一章"]), el("th", {}, ["下一章"])])])
  const root = chapterPage("出埃及記", 12, { bottomNav: false })
  root.children.splice(2, 1, bare())
  root.children.push(text("\n"), bare())

  assert.equal(applyInteractiveSites(root, { slug: "02-出埃及記/第12章", registry }), true)
  const top = elements(root)
  const card = top.findIndex((node) => firstClass(node) === "bwz-ia-chapter")
  assert.ok(card > 0)
  assert.equal(top.at(-1)?.tagName, "table")
  assert.ok(card < top.length - 1)
})

test("描述陣列的 element 索引能對回含換行文字節點的 root", () => {
  const root = chapterPage("出埃及記", 12)
  const described = describeChapterNodes(root)
  assert.equal(described.descriptions[0].tag, "h1")
  assert.equal(described.rootIndices[2], 4)
  assert.equal(described.descriptions[2].tag, "ol")
  assert.equal(described.descriptions[1].className, "table-container")
  assert.match(described.descriptions[1].text ?? "", /前一章/)
})
