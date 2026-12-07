import assert from "node:assert/strict"
import test from "node:test"
import type { Element, ElementContent, Root, RootContent } from "hast"
import { el } from "./interactiveHast"
import {
  applyReadingLayers,
  isLegacyOriginalContent,
  parseVerseReference,
} from "./readingLayers"
import {
  computePopoverPlacement,
  formatSourceCardHeading,
  parseHeadingVerseRange,
  parseOriginalContent,
} from "./readingLayersClient"
import { loadSourceNames } from "./sourceNamesLoader"

const registry = loadSourceNames()

function collectElements(node: Root | RootContent, predicate: (el: Element) => boolean): Element[] {
  const out: Element[] = []
  function visit(current: Root | RootContent): void {
    if (current.type === "root") {
      current.children.forEach(visit)
      return
    }
    if (current.type !== "element") return
    if (predicate(current)) out.push(current)
    current.children.forEach(visit)
  }
  visit(node)
  return out
}

function hasClass(node: Element, name: string): boolean {
  const cls = node.properties?.className
  return Array.isArray(cls) && cls.map(String).includes(name)
}

function textOf(node: RootContent | ElementContent): string {
  if (node.type === "text") return node.value
  if (node.type !== "element") return ""
  return node.children.map(textOf).join("")
}

function makeChapterRoot(studyChildren: Element[]): Root {
  return {
    type: "root",
    children: [
      el("h1", { id: "創世記-第1章" }, ["創世記 第1章"]),
      el("ol", {}, [
        el("li", { id: "v1" }, ["起初，神創造天地。"]),
        el("li", { id: "v2" }, ["地是空虛混沌，淵面黑暗。"]),
      ]),
      el("hr"),
      el("h2", { id: "本章整理" }, ["本章整理"]),
      ...studyChildren,
      el("h2", { id: "附錄" }, ["附錄"]),
      el("p", {}, ["附錄提到黃迦勒但不應被處理。"]),
    ],
  }
}

function makeCallout(kind: string, title: string, body: Element[], collapsed = true): Element {
  return el(
    "blockquote",
    {
      className: ["callout", kind, ...(collapsed ? ["is-collapsible", "is-collapsed"] : [])],
      dataCallout: kind,
      ...(collapsed ? { dataCalloutFold: "" } : {}),
    },
    [
      el("div", { className: ["callout-title"] }, [
        el("div", { className: ["callout-icon"] }),
        el("div", { className: ["callout-title-inner"] }, [el("p", {}, [`${title} `])]),
        ...(collapsed ? [el("div", { className: ["fold-callout-icon", "callout-fold"] })] : []),
      ]),
      el("div", { className: ["callout-content"] }, body),
    ],
  )
}

/* ---------------- parseVerseReference ---------------- */

test("parseVerseReference handles same-chapter and cross-book formats", () => {
  assert.deepEqual(parseVerseReference("1節"), {
    kind: "same-chapter",
    label: "1節",
    verse: 1,
    rest: undefined,
  })
  assert.deepEqual(parseVerseReference("11-12節"), {
    kind: "same-chapter",
    label: "11-12節",
    verse: 11,
    rest: undefined,
  })
  assert.deepEqual(parseVerseReference("第27節"), {
    kind: "same-chapter",
    label: "27節",
    verse: 27,
    rest: undefined,
  })

  const psalm = parseVerseReference("詩33:9；另見詩33:6")
  assert.ok(psalm)
  assert.equal(psalm.kind, "cross-book")
  assert.equal(psalm.book?.name, "詩篇")
  assert.equal(psalm.chapter, 33)
  assert.equal(psalm.verse, 9)
  assert.equal(psalm.label, "詩33:9")
  assert.equal(psalm.rest, "另見詩33:6")

  const john1 = parseVerseReference("約一4:8")
  assert.equal(john1?.book?.name, "約翰一書")
  assert.equal(john1?.chapter, 4)
  assert.equal(john1?.verse, 8)

  assert.equal(parseVerseReference("bara"), null)
  assert.equal(parseVerseReference("ex nihilo"), null)
  assert.equal(parseVerseReference("詩999:1"), null)
})

/* ---------------- isLegacyOriginalContent ---------------- */

test("isLegacyOriginalContent detects Hebrew, Greek, and Strong numbers only", () => {
  assert.equal(isLegacyOriginalContent("בָּרָא，H1254A", true), true)
  assert.equal(isLegacyOriginalContent("na.gaph，H5062", true), true)
  assert.equal(isLegacyOriginalContent("λόγος", false), true)
  assert.equal(isLegacyOriginalContent("H3513", false), true)
  assert.equal(isLegacyOriginalContent("Heqet", false), false)
  assert.equal(isLegacyOriginalContent("ex nihilo", false), false)
  assert.equal(isLegacyOriginalContent("1-15節", false), false)
})

/* ---------------- applyReadingLayers：新格式（創1） ---------------- */

test("transforms scripture quotes (including nested links and 另見), sources, and layer cards", () => {
  const root = makeChapterRoot([
    el("h4", { id: "q1" }, ["「起初」是什麼時候？"]),
    el("p", {}, [
      "整章以「起初，神創造天地」（1節）開始。KingComments 說，「",
      el("a", { href: "../神的靈的角色", className: ["internal"] }, ["神的靈"]),
      "運行在水面上」（2節）；「他說有，就有，命立，就立」（",
      el("a", { href: "../詩篇33篇神話語創造", className: ["internal"] }, ["詩33:9"]),
      "；另見詩33:6）。「非經文引句」不應變色，「創造」（",
      el("em", {}, ["bara"]),
      "）也不是經文。",
    ]),
    makeCallout("original", "「創造」與「神」", [
      el("p", {}, [
        "第1節的「創造」使用動詞 בָּרָא（",
        el("span", { className: ["strong-no"] }, ["H1254A"]),
        "），意思就是「創造」。STEP 顯示另一個字。",
      ]),
    ]),
    makeCallout("background", "美索不達米亞的創世記述", [
      el("p", {}, ["《舊約背景註釋》說，美索不達米亞的創世記述是諸神爭戰的結果，與創世記完全不同。"]),
    ]),
    makeCallout("application", "從六日的復造看信徒重生的經歷", [
      el("p", {}, ["下面照黃迦勒的分法："]),
      el("ul", {}, [el("li", {}, ["第一天：聖靈運行與蒙光照"])]),
    ]),
    el("table", {}, [
      el("thead", {}, [el("tr", {}, [el("th", {}, ["黃迦勒（標頭不標）"])])]),
      el("tbody", {}, [el("tr", {}, [el("td", {}, ["拾穗收錄的《丁道爾》"])])]),
    ]),
    el("pre", {}, [el("code", { className: ["mermaid"] }, ["flowchart TD\nA[黃迦勒]"])]),
    el("p", {}, [
      el("strong", {}, ["參考資料"]),
      el("br"),
      "代號：CT＝黃迦勒",
      el("br"),
      el("a", { href: "https://www.ccbiblestudy.org/Old%20Testament/01Gen/01CT01.htm" }, [
        "https://www.ccbiblestudy.org/Old%20Testament/01Gen/01CT01.htm",
      ]),
      el("br"),
      el("a", { href: "https://www.ccbiblestudy.org/Old%20Testament/01Gen/01GT01.htm" }, [
        "https://www.ccbiblestudy.org/Old%20Testament/01Gen/01GT01.htm",
      ]),
      el("br"),
      el("a", { href: "https://www.kingcomments.com/en/bible-studies/Gen/1" }, [
        "https://www.kingcomments.com/en/bible-studies/Gen/1",
      ]),
    ]),
  ])

  const applied = applyReadingLayers(root, {
    slug: "01-創世記/第1章",
    registry,
    existingSlugs: new Set(["01-創世記/第1章", "02-出埃及記/第12章"]),
  })
  assert.equal(applied, true)

  // 問題式 h4 加上 bwz-rl-q
  const h4s = collectElements(root, (n) => n.tagName === "h4")
  assert.equal(hasClass(h4s[0], "bwz-rl-q"), true)

  // 經文原句：三處命中，不含「非經文引句」與「創造」（bara）
  const quotes = collectElements(root, (n) => hasClass(n, "bwz-rl-quote"))
  assert.deepEqual(quotes.map(textOf), [
    "「起初，神創造天地」",
    "「神的靈運行在水面上」",
    "「他說有，就有，命立，就立」",
  ])

  // 經節小標籤：1節、2節、詩33:9（保留原連結）
  const vrefs = collectElements(root, (n) => hasClass(n, "bwz-rl-vref"))
  assert.deepEqual(
    vrefs.map((v) => ({ text: textOf(v), href: v.properties.href, verse: v.properties.dataRlVerse })),
    [
      { text: "1節", href: "#v1", verse: "1" },
      { text: "2節", href: "#v2", verse: "2" },
      { text: "詩33:9", href: "../詩篇33篇神話語創造", verse: undefined },
    ],
  )
  // 「；另見詩33:6」保留在原句後
  const firstP = collectElements(root, (n) => n.tagName === "p")[0]
  assert.ok(textOf(firstP).includes("（另見詩33:6）"))

  // 新格式卡片內的原文不收成「原文」標籤
  const origChips = collectElements(root, (n) => hasClass(n, "bwz-rl-orig-chip"))
  assert.equal(origChips.length, 0)

  // 三張分層卡片：類別、摘要、原文頁尾、無障礙屬性
  const cards = collectElements(root, (n) => hasClass(n, "bwz-rl-card"))
  assert.equal(cards.length, 3)
  assert.equal(hasClass(cards[0], "bwz-rl-card-original"), true)
  assert.equal(hasClass(cards[1], "bwz-rl-card-background"), true)
  assert.equal(hasClass(cards[2], "bwz-rl-card-application"), true)

  const attribs = collectElements(root, (n) => hasClass(n, "bwz-rl-card-attrib"))
  assert.equal(attribs.length, 1)
  assert.equal(textOf(attribs[0]), "出處：STEP Bible（CC BY 4.0）")

  // B2 修正：卡片收起時只顯示標籤＋標題，不顯示第一句摘要
  const summaries = collectElements(root, (n) => hasClass(n, "bwz-rl-card-summary"))
  assert.equal(summaries.length, 0)

  // 來源名稱：不含 th、mermaid、參考資料、附錄
  const srcs = collectElements(root, (n) => hasClass(n, "bwz-rl-src"))
  assert.deepEqual(srcs.map(textOf), [
    "KingComments",
    "STEP",
    "《舊約背景註釋》",
    "黃迦勒",
    "拾穗",
    "《丁道爾》",
  ])

  // 隱藏資料節點：帶參考網址且拾穗各家共用拾穗網址
  const meta = collectElements(root, (n) => hasClass(n, "bwz-rl-meta"))[0]
  assert.ok(meta)
  const payload = JSON.parse(String(meta.properties.dataRlSources))
  assert.equal(payload.sourcesHref, "../資料來源")
  assert.equal(payload.entries["黃迦勒"].url, "https://www.ccbiblestudy.org/Old%20Testament/01Gen/01CT01.htm")
  assert.equal(payload.entries["《丁道爾》"].url, "https://www.ccbiblestudy.org/Old%20Testament/01Gen/01GT01.htm")
  assert.equal(payload.entries["KingComments"].url, "https://www.kingcomments.com/en/bible-studies/Gen/1")
})

/* ---------------- applyReadingLayers：舊格式（出8） ---------------- */

test("handles legacy format: original chips, legacy codes, cross-book pills, and keeps [!note] untouched", () => {
  const root = makeChapterRoot([
    makeCallout(
      "note",
      "為什麼是青蛙？",
      [el("p", {}, ["CT與《啟導本》都提到青蛙。KC 指出這是審判。"])],
      false,
    ),
    el("p", {}, [
      "第1節耶和華吩咐摩西（שַׁלַּח אֶת־עַמִּי，",
      el("span", { className: ["strong-no"] }, ["H7971"]),
      " 搭配 ",
      el("span", { className: ["strong-no"] }, ["H5647"]),
      "）。原文 נָגַף（",
      el("em", {}, ["na.gaph"]),
      "，",
      el("span", { className: ["strong-no"] }, ["H5062"]),
      "）可繙成「擊打」（賽19:22）或「擊殺」（出12:13,23）。",
    ]),
    el("p", {}, [
      el("strong", {}, ["②「我觀看你指頭所造的天」"]),
      "（詩8:3）",
    ]),
  ])

  const applied = applyReadingLayers(root, {
    slug: "02-出埃及記/第8章",
    registry,
    existingSlugs: new Set(["02-出埃及記/第8章", "02-出埃及記/第12章"]),
  })
  assert.equal(applied, true)

  // 一般 [!note] callout 不轉成分層卡片，但裡面文字的來源名稱仍要標記
  assert.equal(collectElements(root, (n) => hasClass(n, "bwz-rl-card")).length, 0)
  const srcs = collectElements(root, (n) => hasClass(n, "bwz-rl-src"))
  assert.deepEqual(
    srcs.map((s) => ({ text: textOf(s), code: s.properties.dataRlCode, id: s.properties.dataRlSrc })),
    [
      { text: "CT", code: "CT", id: "黃迦勒" },
      { text: "《啟導本》", code: undefined, id: "《啟導本》" },
      { text: "KC", code: "KC", id: "KingComments" },
    ],
  )

  // 原文小標籤：緊接在括號前面的希伯來字一併收進標籤，段落裡不再留裸希伯來字
  const chips = collectElements(root, (n) => hasClass(n, "bwz-rl-orig-chip"))
  assert.equal(chips.length, 2)
  assert.equal(chips[0].properties.dataRlOrig, "שַׁלַּח אֶת־עַמִּי，H7971 搭配 H5647")
  assert.equal(chips[1].properties.dataRlOrig, "נָגַף（na.gaph，H5062）")
  const firstLegacyP = collectElements(root, (n) => n.tagName === "p")[1]
  assert.equal(/[\u0590-\u05FF]/u.test(textOf(firstLegacyP)), false)

  // 他卷經文：出12:13,23 有頁面成連結，賽19:22、詩8:3 無頁面成靜態標籤不生死連結
  const vrefs = collectElements(root, (n) => hasClass(n, "bwz-rl-vref"))
  assert.deepEqual(
    vrefs.map((v) => ({ tag: v.tagName, text: textOf(v), href: v.properties.href })),
    [
      { tag: "span", text: "賽19:22", href: undefined },
      { tag: "a", text: "出12:13,23", href: "../02-出埃及記/第12章#v13" },
      { tag: "span", text: "詩8:3", href: undefined },
    ],
  )
})

/* ---------------- 範圍隔離：非章節頁與無整理章節頁 ---------------- */

test("does not touch non-chapter pages or chapters without 本章整理", () => {
  const entryPage: Root = {
    type: "root",
    children: [
      el("h1", {}, ["創造"]),
      el("h2", {}, ["本章整理"]),
      el("p", {}, ["黃迦勒說「起初」（1節）。"]),
    ],
  }
  assert.equal(
    applyReadingLayers(entryPage, {
      slug: "link_folder/神學/創造",
      registry,
      existingSlugs: new Set(),
    }),
    false,
  )
  assert.equal(collectElements(entryPage, (n) => hasClass(n, "bwz-rl-src")).length, 0)

  const chapterNoStudy: Root = {
    type: "root",
    children: [
      el("h1", {}, ["創世記 第2章"]),
      el("ol", {}, [el("li", {}, ["天地萬物都造齊了。"])]),
      el("p", {}, ["黃迦勒不該在這裡被改動。"]),
    ],
  }
  assert.equal(
    applyReadingLayers(chapterNoStudy, {
      slug: "01-創世記/第2章",
      registry,
      existingSlugs: new Set(),
    }),
    false,
  )
})

/* ---------------- Client pure helpers ---------------- */

test("parseOriginalContent splits leading Hebrew/Greek cleanly without mangling inline Hebrew", () => {
  const a = parseOriginalContent("נֹגֵף אֶת־כָּל־גְּבוּלְךָ，H5062 搭配 H6854")
  assert.deepEqual(a.script, { text: "נֹגֵף אֶת־כָּל־גְּבוּלְךָ", dir: "rtl", lang: "he" })
  assert.deepEqual(a.detailTokens, [
    { kind: "strong", value: "H5062" },
    { kind: "text", value: " 搭配 " },
    { kind: "strong", value: "H6854" },
  ])

  const b = parseOriginalContent("וְשַׂמְתִּי פְדֻת，原文名詞 פְּדוּת，H6304，有『贖價』之意")
  assert.equal(b.script?.text, "וְשַׂמְתִּי פְדֻת")
  assert.equal(
    b.detailTokens.map((t) => t.value).join(""),
    "原文名詞 פְּדוּת，H6304，有『贖價』之意",
  )

  const c = parseOriginalContent("na.gaph，H5062")
  assert.equal(c.script, undefined)
  assert.deepEqual(c.detailTokens, [
    { kind: "text", value: "na.gaph，" },
    { kind: "strong", value: "H5062" },
  ])

  const d = parseOriginalContent("בָּרָא（H1254A）")
  assert.deepEqual(d.script, { text: "בָּרָא", dir: "rtl", lang: "he" })
  assert.deepEqual(d.detailTokens, [{ kind: "strong", value: "H1254A" }])

  const e = parseOriginalContent("שִׂכֵּל（字根 שָׂכַל H7919B）")
  assert.deepEqual(e.script, { text: "שִׂכֵּל", dir: "rtl", lang: "he" })
  assert.deepEqual(e.detailTokens, [
    { kind: "text", value: "字根 שָׂכַל " },
    { kind: "strong", value: "H7919B" },
  ])
})

test("absorbs preceding Hebrew/Greek phrases cleanly across multi-word and multi-chip sentences without eating Chinese", () => {
  const root = makeChapterRoot([
    el("p", {}, [
      "「一分」的原文使用 שְׁכֶם（H7926，STEP 詞典列義為肩膀），而雙字 שַׁלַּח אֶת־עַמִּי וְיַעַבְדֻנִי（",
      el("span", { className: ["strong-no"] }, ["H7971"]),
      "）或「知道」（",
      el("span", { className: ["strong-no"] }, ["H3045"]),
      "）也應區分。",
    ]),
  ])
  const applied = applyReadingLayers(root, {
    slug: "01-創世記/第48章",
    registry,
    existingSlugs: new Set(["01-創世記/第48章"]),
  })
  assert.equal(applied, true)
  const chips = collectElements(root, (n) => hasClass(n, "bwz-rl-orig-chip"))
  assert.deepEqual(
    chips.map((c) => c.properties.dataRlOrig),
    [
      "שְׁכֶם（H7926，STEP 詞典列義為肩膀）",
      "שַׁלַּח אֶת־עַמִּי וְיַעַבְדֻנִי（H7971）",
      "H3045",
    ],
  )
  const p = collectElements(root, (n) => n.tagName === "p")[0]
  assert.equal(textOf(p), "「一分」的原文使用 原文，而雙字 原文或「知道」原文也應區分。")
})

test("parseHeadingVerseRange parses v-ranges and 節-ranges while excluding （全章） and non-range headings", () => {
  assert.deepEqual(parseHeadingVerseRange("起初的創造與未成形的地（v1-2）"), [1, 2])
  assert.deepEqual(parseHeadingVerseRange("前三天：神用話語帶來秩序與界線（v3-13）"), [
    3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13,
  ])
  assert.deepEqual(parseHeadingVerseRange("「創造」動詞的三處飛躍（v1, 21, 27）"), [1, 21, 27])
  assert.deepEqual(parseHeadingVerseRange("六天的一天有多長？（v5、8、13、19、23、31）"), [
    5, 8, 13, 19, 23, 31,
  ])
  assert.deepEqual(parseHeadingVerseRange("一、從伯特利的應許說起（1-7節）"), [1, 2, 3, 4, 5, 6, 7])
  assert.deepEqual(parseHeadingVerseRange("二、我的靈不永遠與人相爭（3節）"), [3])
  assert.deepEqual(parseHeadingVerseRange("（v1-2, v5）"), [1, 2, 5])
  assert.equal(parseHeadingVerseRange("從病榻到多得的一分（全章）"), null)
  assert.equal(parseHeadingVerseRange("經文大綱"), null)
  assert.equal(parseHeadingVerseRange("原文層：兩個字撐起「潔淨」與「任職」"), null)
  assert.equal(parseHeadingVerseRange("平行經文（太12:1-8）"), null)
  assert.equal(parseHeadingVerseRange("以色列史（主前930-722）"), null)
  assert.equal(parseHeadingVerseRange("錯誤範圍（v10-5）"), null)
})

test("formatSourceCardHeading and computePopoverPlacement cover code titles and viewport clamping", () => {
  assert.deepEqual(formatSourceCardHeading({ name: "黃迦勒", title: "黃迦勒《解經系列》" }, "CT"), {
    heading: "CT＝黃迦勒",
    subtitle: "黃迦勒《解經系列》",
  })
  assert.deepEqual(formatSourceCardHeading({ name: "康來昌", title: "康來昌" }), {
    heading: "康來昌",
    subtitle: undefined,
  })

  const below = computePopoverPlacement({
    anchorLeft: 320,
    anchorTop: 120,
    anchorBottom: 145,
    popoverWidth: 336,
    popoverHeight: 160,
    viewportWidth: 390,
    viewportHeight: 844,
    scrollX: 0,
    scrollY: 500,
  })
  assert.equal(below.placedAbove, false)
  assert.equal(below.left, 42) // 390 - 336 - 12
  assert.equal(below.top, 653) // 145 + 8 + 500

  const above = computePopoverPlacement({
    anchorLeft: 40,
    anchorTop: 720,
    anchorBottom: 745,
    popoverWidth: 300,
    popoverHeight: 180,
    viewportWidth: 1440,
    viewportHeight: 820,
    scrollX: 0,
    scrollY: 100,
  })
  assert.equal(above.placedAbove, true)
  assert.equal(above.top, 632) // 720 - 8 - 180 + 100
})

/* ---------------- Stage E：註釋原話標記（章節頁與條目頁） ---------------- */

test("marks commentary verbatim quotes (Chinese, English+translation, chained 又說) while skipping verse quotes, short terms, and sentence breaks", () => {
  const root = makeChapterRoot([
    el("p", {}, [
      "《舊約背景註釋》說：「創世記的記述，則描繪神的創造與敵對勢力的爭戰無關，反而是個安詳而有條不紊的過程。」又說：「在聖經裡面，整個宇宙都是為人類而造。」",
    ]),
    el("p", {}, [
      "KingComments 說：「Four times he proposes a compromise (verses 25,28; Exo 10:7-9,24). He will dispute every centimeter of space.」（他四次提出",
      el("a", { href: "../法老四次妥協", className: ["internal"] }, ["妥協"]),
      "（出8:25、28；10:7-9、24），要為每一寸空間爭辯。）",
    ]),
    el("p", {}, [
      "《民數記串珠》為這個安排下了一句重話：",
      el("mark", {}, ["「這是舊約聖經中唯一奉獻人為祭物的例子」"]),
      "，並說明「所謂『當作搖祭』是比喻的語法」。",
    ]),
    el("p", {}, [
      "黃迦勒的原文字義說，「地是空虛混沌」（2節）的「是」有意思；「創造」的意思是「使無變為有(羅四17；來十一3)的嶄新創造」。",
    ]),
    el("p", {}, [
      "這是黃迦勒的看法。下一句獨立討論「法老心剛硬的真正原因」不應標成原話。",
    ]),
    el("p", {}, [
      "「按猶太人的遺傳說，火是從祭壇上取來的」（丁良才）。「另一件事」（黃迦勒），之後又談到「水池的作用」也不標。",
    ]),
  ])

  const applied = applyReadingLayers(root, {
    slug: "02-出埃及記/第8章",
    registry,
    existingSlugs: new Set(["02-出埃及記/第8章"]),
  })
  assert.equal(applied, true)

  const cquotes = collectElements(root, (n) => hasClass(n, "bwz-rl-cquote"))
  assert.deepEqual(cquotes.map(textOf), [
    "「創世記的記述，則描繪神的創造與敵對勢力的爭戰無關，反而是個安詳而有條不紊的過程。」",
    "「在聖經裡面，整個宇宙都是為人類而造。」",
    "「他四次提出妥協（出8:25、28；10:7-9、24），要為每一寸空間爭辯」",
    "「這是舊約聖經中唯一奉獻人為祭物的例子」",
    "「所謂『當作搖祭』是比喻的語法」",
    "「使無變為有(羅四17；來十一3)的嶄新創造」",
    "「按猶太人的遺傳說，火是從祭壇上取來的」",
    "「另一件事」",
  ])

  // 經文原句「地是空虛混沌」只標成 bwz-rl-quote，不重複成 bwz-rl-cquote
  const quotes = collectElements(root, (n) => hasClass(n, "bwz-rl-quote"))
  assert.deepEqual(quotes.map(textOf), ["「地是空虛混沌」"])

  // 英文＋中譯內的 wikilink 完整保留
  assert.ok(collectElements(cquotes[2], (n) => n.tagName === "a").length === 1)
})

test("marks commentary verbatim quotes in entry page ## 定義 and ## 主題發展 only, keeping ## 按書卷累積 and ## 來源依據 untouched", () => {
  const entryPage: Root = {
    type: "root",
    children: [
      el("h1", {}, ["一家一隻"]),
      el("h2", { id: "定義" }, ["定義"]),
      el("p", {}, ["黃迦勒說：「這件事代表神為全家預備救恩。」"]),
      el("h2", { id: "按書卷累積" }, ["按書卷累積"]),
      el("p", {}, ["CT 指出：「按書卷累積裡不處理。」"]),
      el("h2", { id: "主題發展" }, ["主題發展"]),
      el("p", {}, [
        "GT《中文聖經註釋》指出「按父家」有兩層含義：二是「這節期乃家庭節期，而不像申命記所說的為聖殿節期」。",
      ]),
      el("p", {}, [
        "GT 丁良才引用經文「你必倚靠刀劍度日」（創27:40），並補一句：「這話預期以掃一系繼續存在。」",
      ]),
      el("h2", { id: "來源依據" }, ["來源依據"]),
      el("p", {}, ["CT：「來源依據也不處理。」"]),
    ],
  }

  const applied = applyReadingLayers(entryPage, {
    slug: "link_folder/主題/一家一隻",
    registry,
    existingSlugs: new Set(),
  })
  assert.equal(applied, true)

  const cquotes = collectElements(entryPage, (n) => hasClass(n, "bwz-rl-cquote"))
  assert.deepEqual(cquotes.map(textOf), [
    "「這件事代表神為全家預備救恩。」",
    "「這節期乃家庭節期，而不像申命記所說的為聖殿節期」",
    "「這話預期以掃一系繼續存在。」",
  ])
  // 條目頁不新增 .bwz-rl-src 或 .bwz-rl-meta
  assert.equal(collectElements(entryPage, (n) => hasClass(n, "bwz-rl-src")).length, 0)
  assert.equal(collectElements(entryPage, (n) => hasClass(n, "bwz-rl-meta")).length, 0)
})

test("條目頁的定義與主題發展保留英文引句和括號中譯", () => {
  const definition = "KingComments 說：「God rested.」（神歇了工。）"
  const development = "「He is the true life.」（KingComments：祂是真正的生命。）"
  const entryPage: Root = {
    type: "root",
    children: [
      el("h1", {}, ["安息"]),
      el("h2", { id: "定義" }, ["定義"]),
      el("p", {}, [definition]),
      el("h2", { id: "主題發展" }, ["主題發展"]),
      el("p", {}, [development]),
    ],
  }
  const applied = applyReadingLayers(entryPage, {
    slug: "link_folder/主題/安息",
    registry,
    existingSlugs: new Set(),
  })

  assert.equal(applied, true)
  assert.equal(collectElements(entryPage, (n) => hasClass(n, "bwz-rl-english-toggle")).length, 0)
  assert.deepEqual(collectElements(entryPage, (n) => n.tagName === "p").map(textOf), [
    definition,
    development,
  ])
})

test("2026-11-26 補充：原話在前、來源在句尾括號（含英文＋名稱冒號中譯與並列原話，參考創2）", () => {
  const root = makeChapterRoot([
    el("p", {}, ["人的肉身出於塵土，死時「也要歸於塵土」（黃迦勒；創3:19）。"]),
    el("p", {}, [
      "『人』（אָדָם）跟『土地』（אֲדָמָה）原文相近：「希伯來語『亞當』(人)和『adamah』(地)是同音詞」（《聖經精讀本──創世記註解》）。",
    ]),
    el("p", {}, [
      "KingComments 把它讀成藝術家的手藝：「The word ‘formed’ describes the work of an artist.」（KingComments：『塑造』這個字描寫的是藝術家的工作。）",
    ]),
    el("p", {}, [
      "「They have nothing to hide from each other.」（KingComments：他們彼此沒有什麼需要隱藏。）",
    ]),
    el("p", {}, [
      "這表明：「男女的人格平等(肋骨非腳骨)」、「女人當受男人的保護(肋骨位於臂下)」、「女人當為男人所親愛(肋骨挨著心旁)」（黃迦勒）。",
    ]),
    el("p", {}, [
      "點燈有一個猶太傳統：「按猶太人的遺傳說，火是從祭壇上取來的」（丁良才）。「另一件事」（未列來源的括號），之後不誤標。",
    ]),
  ])

  const applied = applyReadingLayers(root, {
    slug: "01-創世記/第2章",
    registry,
    existingSlugs: new Set(["01-創世記/第2章"]),
  })
  assert.equal(applied, true)

  const cquotes = collectElements(root, (n) => hasClass(n, "bwz-rl-cquote"))
  assert.deepEqual(cquotes.map(textOf), [
    "「也要歸於塵土」",
    "「希伯來語『亞當』(人)和『adamah』(地)是同音詞」",
    "「『塑造』這個字描寫的是藝術家的工作」",
    "「他們彼此沒有什麼需要隱藏」",
    "「男女的人格平等(肋骨非腳骨)」",
    "「女人當受男人的保護(肋骨位於臂下)」",
    "「女人當為男人所親愛(肋骨挨著心旁)」",
    "「按猶太人的遺傳說，火是從祭壇上取來的」",
  ])

  assert.equal(collectElements(root, (n) => hasClass(n, "bwz-rl-cquote-pending")).length, 0)
  assert.ok(
    collectElements(root, (n) => hasClass(n, "bwz-rl-src")).some(
      (el) => textOf(el) === "KingComments",
    ),
  )
})

test("英文引句優先呈現中譯，保留原文、來源、行內格式及行末標點", () => {
  const root = makeChapterRoot([
    el("p", {}, [
      "「The word means delight.」（KingComments：這個詞表示",
      el("em", {}, ["「愉快」！"]),
      "）！",
      "KingComments 說：「They will find rest.」（他們會找到安息。）",
    ]),
    makeCallout("background", "安息的意義", [
      el("p", {}, ["「God rested.」（BibleHub：神歇了工。）"]),
    ]),
  ])
  applyReadingLayers(root, { slug: "01-創世記/第2章", registry, existingSlugs: new Set() })

  const pairs = collectElements(root, (n) => hasClass(n, "bwz-rl-english-quote"))
  assert.equal(pairs.length, 3)
  assert.deepEqual(pairs.map((pair) => pair.children.slice(0, -2).map(textOf).join("")), [
    "「這個詞表示『愉快』」（KingComments）！",
    "「他們會找到安息」。",
    "「神歇了工」（BibleHub）。",
  ])
  assert.equal(textOf(collectElements(pairs[0], (n) => n.tagName === "em")[0]), "『愉快』")
  assert.deepEqual(
    collectElements(root, (n) => hasClass(n, "bwz-rl-src")).map((n) => n.properties.dataRlSrc),
    ["KingComments", "KingComments", "BibleHub"],
  )
  const originals = collectElements(root, (n) => hasClass(n, "bwz-rl-english-original"))
  const buttons = collectElements(root, (n) => hasClass(n, "bwz-rl-english-toggle"))
  assert.deepEqual(originals.map(textOf), [
    "「The word means delight.」",
    "「They will find rest.」",
    "「God rested.」",
  ])
  assert.equal(new Set(originals.map((original) => original.properties.id)).size, 3)
  buttons.forEach((button, index) => {
    assert.equal(button.tagName, "button")
    assert.equal(textOf(button), "原文")
    assert.equal(button.properties.ariaLabel, "顯示英文原文")
    assert.equal(button.properties.ariaExpanded, "false")
    assert.equal(button.properties.ariaControls, originals[index].properties.id)
    assert.equal(originals[index].properties.lang, "en")
    assert.equal(originals[index].properties.hidden, "until-found")
  })
})

test("沒有中譯或緊接經節參照的英文引句保留原有呈現", () => {
  const root = makeChapterRoot([
    el("p", {}, ["「English without translation.」及「An English note.」（editor’s note）"]),
    el("p", {}, ["「With attribution only.」（黃迦勒）"]),
    el("p", {}, ["「A separate English quote.」（編按：另見下文。）"]),
    el("p", {}, ["「The earth was formless.」（2節；另見第1節）"]),
    el("p", {}, ["「He spoke, and it came to be.」（詩33:9）"]),
  ])
  applyReadingLayers(root, { slug: "01-創世記/第2章", registry, existingSlugs: new Set() })

  assert.equal(collectElements(root, (n) => hasClass(n, "bwz-rl-english-toggle")).length, 0)
  const paragraphs = collectElements(root, (n) => n.tagName === "p")
  assert.equal(textOf(paragraphs[0]), "「English without translation.」及「An English note.」（editor’s note）")
  assert.equal(textOf(paragraphs[1]), "「With attribution only.」（黃迦勒）")
  assert.equal(textOf(paragraphs[2]), "「A separate English quote.」（編按：另見下文。）")
  assert.deepEqual(
    collectElements(root, (n) => hasClass(n, "bwz-rl-vref")).map(textOf),
    ["2節", "詩33:9"],
  )
})

test("更多註釋卡片預設收合，標題前綴由類別標籤呈現一次", () => {
  const root = makeChapterRoot([
    makeCallout("commentary", "更多註釋：第七日與人", [
      el("p", {}, ["「God rested.」（BibleHub：神歇了工。）"]),
    ]),
    makeCallout("commentary", "人與土地相連", [el("p", {}, ["卡片內文"])], false),
  ])
  applyReadingLayers(root, { slug: "01-創世記/第2章", registry, existingSlugs: new Set() })

  const cards = collectElements(root, (n) => hasClass(n, "bwz-rl-card-commentary"))
  assert.equal(cards.length, 2)
  assert.deepEqual(
    collectElements(root, (n) => hasClass(n, "bwz-rl-card-title")).map(textOf),
    ["第七日與人", "人與土地相連"],
  )
  for (const card of cards) {
    assert.ok(hasClass(card, "is-collapsed") && hasClass(card, "is-collapsible"))
    const [title] = collectElements(card, (n) => hasClass(n, "callout-title"))
    assert.equal(title.properties.role, "button")
    assert.equal(title.properties.tabIndex, 0)
    assert.equal(title.properties.ariaExpanded, "false")
    assert.deepEqual(
      collectElements(title, (n) => hasClass(n, "bwz-rl-card-badge")).map(textOf),
      ["更多註釋"],
    )
    assert.equal(collectElements(card, (n) => hasClass(n, "bwz-rl-card-body")).length, 1)
  }
  assert.equal(collectElements(cards[0], (n) => hasClass(n, "bwz-rl-english-toggle")).length, 1)
})

test("原文卡片中的詞典英語與括號釋義維持原樣", () => {
  const wording = "字典的意思是「to cease」（停止）、「to form: formed」（塑造）和「helper」（幫手）。"
  const card = makeCallout("original", "安息", [el("p", {}, ["BibleHub：", wording])])
  const root = makeChapterRoot([card])
  applyReadingLayers(root, { slug: "01-創世記/第2章", registry, existingSlugs: new Set() })

  const [body] = collectElements(card, (n) => hasClass(n, "bwz-rl-card-body"))
  assert.ok(textOf(body).includes(`BibleHub：${wording}`))
  assert.equal(collectElements(card, (n) => hasClass(n, "bwz-rl-english-toggle")).length, 0)
  assert.equal(collectElements(card, (n) => hasClass(n, "bwz-rl-cquote")).length, 0)
})

test("一般中文註解、未知來源、事後才點名來源及括號內的英語皆維持原樣", () => {
  const paragraphs = [
    "「ex nihilo」（拉丁文，從無創造）、「Hovering」（註：分詞）、「logos」（見上文）。",
    "「They will find rest.」（他們會找到安息。）",
    "「God rested.」（未知來源：神歇了工。）",
    "「God rested.」（神歇了工。）（KingComments）",
    "KingComments（補充：「God rested.」（KingComments：神歇了工。））。",
    "KingComments 這裡寫「Hovering」（註：分詞）及「logos」（見上文）。",
  ]
  const root = makeChapterRoot(paragraphs.map((text) => el("p", {}, [text])))
  applyReadingLayers(root, { slug: "01-創世記/第2章", registry, existingSlugs: new Set() })

  assert.equal(collectElements(root, (n) => hasClass(n, "bwz-rl-english-toggle")).length, 0)
  assert.equal(collectElements(root, (n) => hasClass(n, "bwz-rl-cquote")).length, 0)
  assert.deepEqual(collectElements(root, (n) => n.tagName === "p").slice(0, -1).map(textOf), paragraphs)
})

test("同句已有來源時，純經節及互文括號仍保留在英文引句後", () => {
  const prefix = "KingComments 說：「God rested.」"
  const references = ["創2:2上", "約壹5:12上", "參創2:2", "另參創2:2上；約貳1:6中; 參見約參1:4下"]
  const riverLink = el("a", { href: "./伊甸園四河" }, ["伊甸園四河"])
  const markers = ["參", "另參", "參見"]
  const root = makeChapterRoot([
    ...references.map((reference) => el("p", {}, [`${prefix}（${reference}）`])),
    ...markers.map((marker) => el("p", {}, [`${prefix}（${marker}`, riverLink, " ）"])),
  ])
  applyReadingLayers(root, { slug: "01-創世記/第2章", registry, existingSlugs: new Set() })

  assert.equal(collectElements(root, (n) => hasClass(n, "bwz-rl-english-toggle")).length, 0)
  const paragraphs = collectElements(root, (n) => n.tagName === "p").slice(0, -1)
  assert.deepEqual(paragraphs.map(textOf), [
    ...references.map((reference) => `${prefix}（${reference}）`),
    ...markers.map((marker) => `${prefix}（${marker}伊甸園四河 ）`),
  ])
  assert.deepEqual(
    collectElements(root, (n) => n.tagName === "a" && n.properties.href === "./伊甸園四河"),
    markers.map(() => riverLink),
  )
})

test("中譯中的參見連結與後續散文都留在引號內", () => {
  const riverLink = el("a", { href: "./伊甸園四河" }, ["伊甸園四河"])
  const root = makeChapterRoot([
    el("p", {}, [
      "「God gives grace.」（KingComments：這是第一句。參見",
      riverLink,
      el("em", {}, ["所描繪的祝福"]),
      "，我們就能明白神的恩典。）",
    ]),
  ])
  applyReadingLayers(root, { slug: "01-創世記/第2章", registry, existingSlugs: new Set() })

  const [quote] = collectElements(root, (n) => hasClass(n, "bwz-rl-cquote"))
  assert.equal(textOf(quote), "「這是第一句。參見伊甸園四河所描繪的祝福，我們就能明白神的恩典」")
  assert.deepEqual(collectElements(quote, (n) => n.tagName === "a"), [riverLink])
  assert.equal(textOf(collectElements(quote, (n) => n.tagName === "em")[0]), "所描繪的祝福")
})

test("中譯尾端的多經節逐段辨識，與互文連結一起保留原樣", () => {
  const references = ["創2:2上；約壹5:12上", "另參約貳1:6中; 參見約參1:4下"]
  const riverLink = el("a", { href: "./伊甸園四河" }, ["伊甸園四河"])
  const root = makeChapterRoot([
    ...references.map((reference) =>
      el("p", {}, [`「God rested.」（KingComments：神歇了工。${reference}）`]),
    ),
    el("p", {}, ["「God rested.」（KingComments：神歇了工。參見", riverLink, "； 創2:2上 ）"]),
  ])
  applyReadingLayers(root, { slug: "01-創世記/第2章", registry, existingSlugs: new Set() })

  const pairs = collectElements(root, (n) => hasClass(n, "bwz-rl-english-quote"))
  assert.deepEqual(pairs.map((pair) => pair.children.slice(0, -2).map(textOf).join("")), [
    ...references.map((reference) => `「神歇了工」（KingComments）。${reference}`),
    "「神歇了工」（KingComments）。參見伊甸園四河； 創2:2上",
  ])
  assert.deepEqual(collectElements(pairs[2], (n) => n.tagName === "a"), [riverLink])
})

test("中譯尾端的跨卷、本章經節與互文連結留在引號外", () => {
  const root = makeChapterRoot([
    el("p", {}, ["「He received the church.」（KingComments：娶教會作祂的妻子。弗5:25）"]),
    el("p", {}, ["「God saw that it was good.」（KingComments：神看著甚好；31節。）"]),
    el("p", {}, [
      "「The river is a channel of blessing.」（KingComments：在這裡可以看見。參",
      el("a", { href: "./伊甸園四河" }, ["伊甸園四河"]),
      "）",
    ]),
    el("p", {}, ["「He is the true life.」（KingComments：祂是真正的生命。約壹5:12上）"]),
  ])
  applyReadingLayers(root, { slug: "01-創世記/第2章", registry, existingSlugs: new Set() })

  const pairs = collectElements(root, (n) => hasClass(n, "bwz-rl-english-quote"))
  assert.deepEqual(
    collectElements(root, (n) => hasClass(n, "bwz-rl-cquote")).map(textOf),
    ["「娶教會作祂的妻子」", "「神看著甚好」", "「在這裡可以看見」", "「祂是真正的生命」"],
  )
  assert.deepEqual(pairs.map((pair) => pair.children.slice(0, -2).map(textOf).join("")), [
    "「娶教會作祂的妻子」（KingComments）。弗5:25",
    "「神看著甚好」（KingComments）；31節。",
    "「在這裡可以看見」（KingComments）。參伊甸園四河",
    "「祂是真正的生命」（KingComments）。約壹5:12上",
  ])
  const [link] = collectElements(pairs[2], (n) => n.tagName === "a")
  assert.equal(link.properties.href, "./伊甸園四河")
})

test("相鄰英文原句共用一個中譯與按鈕，保留英文行內節點", () => {
  const root = makeChapterRoot([
    el("p", {}, [
      "KingComments 說：「",
      el("em", {}, ["Sentence 1."]),
      "」",
      " 「Sentence ",
      el("strong", {}, ["2."]),
      "」（KingComments：兩句的中譯。）",
    ]),
  ])
  applyReadingLayers(root, { slug: "01-創世記/第2章", registry, existingSlugs: new Set() })

  const [paragraph] = collectElements(root, (n) => n.tagName === "p")
  const originals = collectElements(paragraph, (n) => hasClass(n, "bwz-rl-english-original"))
  assert.deepEqual(originals.map(textOf), ["「Sentence 1.」 「Sentence 2.」"])
  assert.equal(collectElements(paragraph, (n) => hasClass(n, "bwz-rl-english-toggle")).length, 1)
  assert.deepEqual(
    collectElements(paragraph, (n) => hasClass(n, "bwz-rl-cquote")).map(textOf),
    ["「兩句的中譯」"],
  )
  assert.deepEqual(
    collectElements(originals[0], (n) => n.tagName === "em" || n.tagName === "strong").map(textOf),
    ["Sentence 1.", "2."],
  )
})

test("標點統一在按鈕前，保留省略號與句外不同標點", () => {
  const root = makeChapterRoot([
    el("p", {}, ["「He rested.」（BibleHub：祂安息了。）", "。接下來"]),
    el("p", {}, ["「He rested.」（BibleHub：祂安息了。）", el("em", {}, ["，"]), "又說"]),
    el("p", {}, ["「He rested.」（BibleHub：祂安息了……）"]),
    el("p", {}, ["「He rested.」（BibleHub：祂安息了），又說"]),
    el("p", {}, ["BibleHub 說：「He rested.」（祂安息了。）（BibleHub）！"]),
    el("p", {}, ["「He rested.」（BibleHub：祂安息了，），又說：「It was finished.」（工作完成了。）"]),
  ])
  applyReadingLayers(root, { slug: "01-創世記/第2章", registry, existingSlugs: new Set() })

  const pairs = collectElements(root, (n) => hasClass(n, "bwz-rl-english-quote"))
  assert.deepEqual(pairs.map((pair) => pair.children.slice(0, -2).map(textOf).join("")), [
    "「祂安息了」（BibleHub）。",
    "「祂安息了」（BibleHub），",
    "「祂安息了……」（BibleHub）",
    "「祂安息了」（BibleHub），",
    "「祂安息了」（BibleHub）！",
    "「祂安息了」（BibleHub），",
    "「工作完成了」。",
  ])
  assert.ok(collectElements(root, (n) => n.tagName === "p").some((n) => textOf(n).endsWith("」接下來")))
  assert.equal(textOf(collectElements(pairs[1], (n) => n.tagName === "em")[0]), "，")
})

test("更多註釋省略空白或預設標題、保留行內格式和明確展開設定", () => {
  const labels = [" ", " commentary ", "更多註釋", "更多註釋: 半形冒號", "更多註釋:", "明確展開"]
  const cards = labels.map((label) => makeCallout("commentary", label, [], false))
  const [title] = collectElements(cards[4], (n) => hasClass(n, "callout-title-inner"))
  title.children = [el("p", {}, ["更多註釋: ", el("em", {}, ["斜體"]), "與", el("strong", {}, ["粗體"])])]
  cards[5].properties.className = ["callout", "commentary", "is-collapsible"]
  cards[5].properties.dataCalloutFold = true
  const root = makeChapterRoot(cards)
  applyReadingLayers(root, { slug: "01-創世記/第2章", registry, existingSlugs: new Set() })

  assert.deepEqual(
    cards.map((card) => collectElements(card, (n) => hasClass(n, "bwz-rl-card-title")).map(textOf)),
    [[], [], [], ["半形冒號"], ["斜體與粗體"], ["明確展開"]],
  )
  assert.deepEqual(
    collectElements(cards[4], (n) => n.tagName === "em" || n.tagName === "strong").map(textOf),
    ["斜體", "粗體"],
  )
  assert.deepEqual(cards.map((card) => hasClass(card, "is-collapsed")), [true, true, true, true, true, false])
  assert.equal(collectElements(cards[5], (n) => hasClass(n, "callout-title"))[0].properties.ariaExpanded, "true")
})

test("同一句裡被散文隔開的多個「…」在句尾括號來源前且中間無別的來源時一併標記", () => {
  const root = makeChapterRoot([
    el("p", {}, [
      "神『吹』氣的動作「表明神心的親切、體貼」，人的尊貴「乃在於人有靈」（黃迦勒）。",
    ]),
    el("p", {}, [
      "『隨意吃』「表明神給予人有自由自主的權利」；人不吃分別善惡樹上的果子，則「表明順服神」（黃迦勒）。",
    ]),
    el("p", {}, [
      "他提到「三個字」或「字」和神的話「這是完整的一句引文」（黃迦勒）。",
    ]),
    el("p", {}, [
      "前面提到「不屬於後面來源的引句」（丁良才）之後，才又指出「只屬於黃迦勒的這句」（黃迦勒）。",
    ]),
    el("p", {}, [
      "「前面這句講完並無來源」（丁良才）；「這句有未列名的補充」（參考比較），這是（丁良才）的見解，「後面這句才給黃迦勒」（黃迦勒）。",
    ]),
    el("p", {}, [
      "前一句講「這句與後面無關」（沒有來源），中間隔著「也不算」。下一句才說「只有這句給黃迦勒」（黃迦勒）。",
    ]),
    el("p", {}, [
      "這裡先說「不該算在黃迦勒頭上的話」，中間穿插（丁良才）的意見，最後收在「只算黃迦勒的話」（黃迦勒）。",
    ]),
  ])

  const applied = applyReadingLayers(root, {
    slug: "01-創世記/第2章",
    registry,
    existingSlugs: new Set(["01-創世記/第2章"]),
  })
  assert.equal(applied, true)

  const cquotes = collectElements(root, (n) => hasClass(n, "bwz-rl-cquote"))
  assert.deepEqual(cquotes.map(textOf), [
    "「表明神心的親切、體貼」",
    "「乃在於人有靈」",
    "「表明神給予人有自由自主的權利」",
    "「表明順服神」",
    "「這是完整的一句引文」",
    "「不屬於後面來源的引句」",
    "「只屬於黃迦勒的這句」",
    "「前面這句講完並無來源」",
    "「後面這句才給黃迦勒」",
    "「只有這句給黃迦勒」",
    "「只算黃迦勒的話」",
  ])
  assert.equal(collectElements(root, (n) => hasClass(n, "bwz-rl-cquote-pending")).length, 0)
})
