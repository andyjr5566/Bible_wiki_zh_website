import assert from "node:assert/strict"
import test from "node:test"
import {
  activeOutlineIndex,
  activeVerseOutlineIndex,
  buildGuideSources,
  buildLegendItems,
  computeScrollTargetTop,
  computeStickyAwareScrollTop,
  extractTextOutline,
  parseOutlineFromTableRows,
  parseVerseOutlineLine,
  pickRangeLedFallbackOutline,
  resolveSourcesHrefFromSlug,
  stuckObstructionBottom,
} from "./chapterGuide"

test("buildLegendItems：沒有的項目不列，完全無標記時回傳空陣列", () => {
  assert.deepEqual(
    buildLegendItems({ hasQuotes: false, hasSources: false, hasOrigChips: false, hasCards: false }),
    [],
  )

  const normalChapter = buildLegendItems({
    hasQuotes: true,
    hasSources: true,
    hasOrigChips: true,
    hasCards: false,
  })
  assert.deepEqual(
    normalChapter.map((i) => i.key),
    ["quote", "src", "orig"],
  )
  assert.equal(normalChapter[0].text, "褐色字＝聖經原句（後面的小標籤是節數）")
  assert.equal(normalChapter[1].text, "虛線名字＝點了看是哪本註釋")
  assert.equal(normalChapter[2].text, "「原文」小按鈕＝點了看希伯來字與編號")

  const withCards = buildLegendItems({
    hasQuotes: true,
    hasCommentaryQuotes: true,
    hasSources: true,
    hasOrigChips: true,
    hasCards: true,
  })
  assert.equal(withCards.length, 5)
  assert.equal(withCards[1].key, "cquote")
  assert.equal(withCards[1].text, "青色字＝註釋書的原話（後面括號是哪一本）")
  assert.equal(withCards[4].text, "原文／背景／應用卡片＝想深入再點開")
})

test("parseVerseOutlineLine 與 parseOutlineFromTableRows：解析清單與表格經節範圍", () => {
  assert.deepEqual(parseVerseOutlineLine("1. 約瑟帶二子見病中的父親（1-2節）"), {
    label: "約瑟帶二子見病中的父親（1-2節）",
    startVerse: 1,
    endVerse: 2,
  })
  assert.deepEqual(parseVerseOutlineLine("應許歸回，並使約瑟多得一分 (21–22節)"), {
    label: "應許歸回，並使約瑟多得一分（21–22節）",
    startVerse: 21,
    endVerse: 22,
  })
  assert.equal(parseVerseOutlineLine("全章總論（全章）"), null)
  assert.equal(parseVerseOutlineLine("沒有節數的小標題"), null)

  const tableOutline = parseOutlineFromTableRows([
    ["節數", "段落內容"],
    ["1-5節", "第一天的創造"],
    ["6-8節", "第二天分開上下諸水"],
  ])
  assert.deepEqual(
    tableOutline.map((o) => ({ label: o.label, startVerse: o.startVerse, endVerse: o.endVerse })),
    [
      { label: "第一天的創造（1-5節）", startVerse: 1, endVerse: 5 },
      { label: "第二天分開上下諸水（6-8節）", startVerse: 6, endVerse: 8 },
    ],
  )
})

test("extractTextOutline：經文大綱清單優先於表格與小節標題", () => {
  const preferList = extractTextOutline({
    outlineListItems: ["1. 約瑟探望雅各（1-2節）", "2. 重申伯特利之約（3-7節）"],
    tableRows: [["1-7節", "第一段"]],
    subHeadings: [{ id: "h1", text: "一、從伯特利的應許說起 (1-7節)" }],
  })
  assert.equal(preferList.length, 2)
  assert.equal(preferList[0].label, "約瑟探望雅各（1-2節）")

  const fallbackTable = extractTextOutline({
    outlineListItems: [],
    tableRows: [],
    fallbackTableRows: [["1-2節", "起初的空虛混沌"], ["3-5節", "第一日：造光"]],
    subHeadings: [{ id: "h1", text: "一、第一日 (3-5節)" }],
  })
  assert.equal(fallbackTable.length, 2)
  assert.equal(fallbackTable[1].startVerse, 3)

  const fallbackSubheadings = extractTextOutline({
    outlineListItems: [],
    tableRows: [],
    subHeadings: [
      { id: "sec1", text: "一、起初與神創造天地 (1-2節)" },
      { id: "sec2", text: "神學重點" },
      { id: "sec3", text: "二、光與暗分開 (3-5節)" },
    ],
  })
  assert.deepEqual(
    fallbackSubheadings.map((x) => ({ id: x.id, start: x.startVerse, end: x.endVerse })),
    [
      { id: "sec1", start: 1, end: 2 },
      { id: "sec3", start: 3, end: 5 },
    ],
  )
})

test("buildGuideSources 與 resolveSourcesHrefFromSlug：清理來源並排除重複與不安全連結", () => {
  const payload = JSON.stringify({
    sourcesHref: "../資料來源",
    order: ["黃迦勒", "黃迦勒", "周安娜"],
    entries: {
      黃迦勒: {
        name: "黃迦勒",
        title: "基督徒文摘解經系列",
        note: "華人牧者逐章查經講義",
        kind: "work",
        code: "CT",
      },
      周安娜: {
        name: "周安娜",
        title: "基督徒文摘解經",
        note: "",
        kind: "work",
        url: "https://example.org/study",
      },
    },
  })
  const summary = buildGuideSources(payload, "01-創世記/第48章")
  assert.equal(summary.sourcesHref, "../資料來源")
  assert.equal(summary.entries.length, 2)
  assert.equal(summary.entries[0].name, "黃迦勒")
  assert.equal(summary.externalUrl, "https://example.org/study")

  assert.equal(resolveSourcesHrefFromSlug("01-創世記/第48章"), "../%E8%B3%87%E6%96%99%E4%BE%86%E6%BA%90")
  assert.equal(buildGuideSources(null, "01-創世記/第48章").entries.length, 0)
  assert.equal(
    buildGuideSources(
      JSON.stringify({
        order: ["x"],
        entries: { x: { name: "x", title: "t", note: "", kind: "work", url: "javascript:alert(1)" } },
      }),
      "01-創世記/第48章",
    ).externalUrl,
    undefined,
  )
})

test("activeOutlineIndex、activeVerseOutlineIndex 與 computeScrollTargetTop", () => {
  assert.equal(activeOutlineIndex([], 120), -1)
  assert.equal(activeOutlineIndex([200, 500, 900], 140), 0)
  assert.equal(activeOutlineIndex([50, 120, 480], 140), 1)
  assert.equal(activeOutlineIndex([-300, -100, 100], 140), 2)

  const items = [
    { id: "a", label: "A（1-2節）", startVerse: 1, endVerse: 2 },
    { id: "b", label: "B（3-7節）", startVerse: 3, endVerse: 7 },
    { id: "c", label: "C（8-12節）", startVerse: 8, endVerse: 12 },
  ]
  assert.equal(activeVerseOutlineIndex(items, null), 0)
  assert.equal(activeVerseOutlineIndex(items, 5), 1)
  assert.equal(activeVerseOutlineIndex(items, 12), 2)

  assert.equal(
    computeScrollTargetTop({ elementTop: 420, scrollY: 1000, obstructionBottom: 64, margin: 12 }),
    1344,
  )
  assert.equal(
    computeScrollTargetTop({ elementTop: 20, scrollY: 10, obstructionBottom: 80, margin: 12 }),
    0,
  )
})

test("pickRangeLedFallbackOutline：只接受第一張表格中每列明確且遞增的經節範圍", () => {
  // 民數記 8 章的註解表：第一欄是「第一次（v10）」，不是經節範圍，整張表不採用
  const commentaryTable = [
    ["次序", "誰按在誰身上", "表示什麼"],
    ["第一次（v10）", "以色列人按在利未人頭上", "全會眾把獻頭生男子的責任歸於利未人"],
    ["第二次（v12）", "利未人按在兩隻公牛頭上", "人不可以當作祭物獻上"],
  ]
  // inline 已略過 <th> 表頭列；表身仍有非範圍列，必須整張拒絕。
  assert.deepEqual(pickRangeLedFallbackOutline(commentaryTable.slice(1)), [])

  // 明確範圍表格照常採用；表頭列由 inline 排除，只把資料列傳進純函式。
  const rangeTable = [
    ["1-2節", "起初的空虛混沌"],
    ["3-5節", "第一日的創造"],
  ]
  assert.deepEqual(
    pickRangeLedFallbackOutline(rangeTable).map((o) => ({ label: o.label, s: o.startVerse, e: o.endVerse })),
    [
      { label: "起初的空虛混沌（1-2節）", s: 1, e: 2 },
      { label: "第一日的創造（3-5節）", s: 3, e: 5 },
    ],
  )

  // 創世記 18 章的人數列是純數字；不能被誤認為單節大綱。
  assert.deepEqual(
    pickRangeLedFallbackOutline([
      ["50", "義人五十個"],
      ["45", "義人四十五個"],
    ]),
    [],
  )

  // 原文編號不是經節範圍。
  assert.deepEqual(
    pickRangeLedFallbackOutline([
      ["H6944", "聖潔"],
      ["H6945", "聖潔的"],
    ]),
    [],
  )

  // 範圍本身合法，但起始節數倒退，整張表不用。
  assert.deepEqual(
    pickRangeLedFallbackOutline([
      ["5-7節", "後段"],
      ["3-4節", "前段"],
    ]),
    [],
  )
})

test("extractTextOutline：民數記 8 章（只有註解表）改用 ### 經節範圍小節標題，四段", () => {
  const outline = extractTextOutline({
    outlineListItems: [],
    tableRows: [],
    fallbackTableRows: [
      ["第一次（v10）", "以色列人按在利未人頭上", "全會眾把獻頭生男子的責任歸於利未人"],
      ["第二次（v12）", "利未人按在兩隻公牛頭上", "人不可以當作祭物獻上"],
    ],
    subHeadings: [
      { id: "s1", text: "燈要照向哪裡（v1-4）" },
      { id: "s2", text: "事奉之前要先過六道手續（v5-15）" },
      { id: "s3", text: "代替頭生的，賞賜給祭司（v16-22）" },
      { id: "s4", text: "二十五歲進場，五十歲退場（v23-26）" },
      { id: "s5", text: "原文層：兩個字撐起「潔淨」與「任職」" },
    ],
  })
  assert.deepEqual(
    outline.map((o) => [o.startVerse, o.endVerse]),
    [
      [1, 4],
      [5, 15],
      [16, 22],
      [23, 26],
    ],
  )
})

test("stuckObstructionBottom：遮擋高度一律用吸頂後的位置，不用還沒吸頂時的位置", () => {
  const tabs = { naturalDocTop: 407, stickyTop: 0, height: 59 }
  assert.equal(stuckObstructionBottom(tabs, 0), 59)
  assert.equal(stuckObstructionBottom(null, 0), 0)
  assert.equal(stuckObstructionBottom(null, 121), 121)
  // 手機：工具列吸頂（76）與快捷列（固定，121）取較大者
  assert.equal(stuckObstructionBottom({ naturalDocTop: 0, stickyTop: 0, height: 76 }, 121), 121)
})

test("computeStickyAwareScrollTop：桌機分頁列，目標落在吸頂後分頁列下方（不論從哪裡點）", () => {
  const tabs = { naturalDocTop: 407, stickyTop: 0, height: 59 }
  // 創48 第 3 節（文件 755px）：吸頂後的遮擋 59，目標落在 59 + 14 = 73px
  const target = 755
  const scrollTo = computeStickyAwareScrollTop({ elementDocTop: target, margin: 14, sticky: tabs, fixedBottom: 0 })
  assert.equal(scrollTo, 682)
  assert.equal(target - scrollTo, 59 + 14)

  // 目標較靠近頁首（文件 300px）：分頁列還沒吸頂，不遮擋，目標放在頂端 14px
  assert.equal(computeStickyAwareScrollTop({ elementDocTop: 300, margin: 14, sticky: tabs, fixedBottom: 0 }), 286)

  // 夾在中間（文件 470px）：捲到剛好還沒吸頂的前一刻（406），分頁列仍在經文上方
  assert.equal(computeStickyAwareScrollTop({ elementDocTop: 470, margin: 14, sticky: tabs, fixedBottom: 0 }), 406)

  // 剛好吸頂的邊界（文件 480px）：捲到 407，目標在 73px
  assert.equal(computeStickyAwareScrollTop({ elementDocTop: 480, margin: 14, sticky: tabs, fixedBottom: 0 }), 407)

  // 沒有黏頂元素：只扣邊距
  assert.equal(computeStickyAwareScrollTop({ elementDocTop: 500, margin: 12, sticky: null, fixedBottom: 0 }), 488)
})

test("computeStickyAwareScrollTop：手機工具列加快捷列，目標落在兩者下面", () => {
  const toolbar = { naturalDocTop: 0, stickyTop: 0, height: 76 }
  // 快捷列（固定）蓋住 76 到 121：目標落在 121 + 14 = 135px
  const target = 900
  const scrollTo = computeStickyAwareScrollTop({ elementDocTop: target, margin: 14, sticky: toolbar, fixedBottom: 121 })
  assert.equal(scrollTo, 765)
  assert.equal(target - scrollTo, 121 + 14)
})
