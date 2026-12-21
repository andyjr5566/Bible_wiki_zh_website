import assert from "node:assert/strict"
import test from "node:test"
import { sitesForChapter, deepLinkFor, formatRanges, coverageByBook, chaptersInBook } from "./interactiveSites"
import type { ChapterRef, InteractiveSite } from "./interactiveSites"
import { registry } from "./interactiveSites.fixture"
const fixture = registry.sites

test("chapter selection uses scope, coverage size, and stable title and key tie-breaks", () => {
  const names = (ref: ChapterRef): string[] =>
    sitesForChapter(fixture, ref).map((site) => site.title)

  assert.deepEqual(names({ book: 2, chapter: 12 }), ["耶和華的節期", "摩西五經的律法"])
  assert.deepEqual(names({ book: 2, chapter: 25 }), ["照山上的樣式", "摩西五經的律法"])
  assert.deepEqual(names({ book: 1, chapter: 6 }), ["方舟"])
  assert.deepEqual(names({ book: 1, chapter: 5 }), ["從亞當到耶穌"])
  assert.deepEqual(names({ book: 1, chapter: 9 }), ["方舟", "摩西五經的律法"])
  assert.deepEqual(names({ book: 5, chapter: 1 }), [])

  const tieSites: InteractiveSite[] = Array.from({ length: 40 }, (_, index) => ({
    key: `site-${String(index).padStart(2, "0")}`,
    title: ["乙站", "甲站", "丙站", "甲站"][index % 4],
    description: "",
    scope: "narrow",
    chapters: [{ book: 1, chapter: 1 }],
    url: "https://example.test/",
    type: "",
  }))
  const expected = [...tieSites].sort(
    (a, b) => a.title.localeCompare(b.title, "zh-Hant") || a.key.localeCompare(b.key, "zh-Hant"),
  )
  assert.deepEqual(sitesForChapter(tieSites, { book: 1, chapter: 1 }), expected)
  assert.deepEqual(sitesForChapter(tieSites, { book: 1, chapter: 1 }), expected)
})

test("coverage formatting follows Bible-book order", () => {
  assert.equal(formatRanges([]), "")
  assert.equal(formatRanges([3]), "3")
  assert.equal(formatRanges([8, 3, 2, 3, 7, 1, 5]), "1–3、5、7–8")
  const law = fixture.find((site) => site.key === "摩西五經/律法地圖")!
  assert.deepEqual(coverageByBook(law).map(({book}) => book.short), ["創", "出", "利", "民", "申"])
  assert.deepEqual(chaptersInBook(law, 1), [1, 2, 9, 17, 32])
})

test("deepLinkFor substitutes book tokens", () => {
  const law = fixture.find((site) => site.key === "摩西五經/律法地圖")!
  const ark = fixture.find((site) => site.key === "創世記/第6章")!
  assert.deepEqual(deepLinkFor(law, {book: 2, chapter: 25}), {hash: "#/ref/出25", label: "直接跳到「出埃及記 25 章」的律法"})
  assert.equal(deepLinkFor(ark, {book: 1, chapter: 6}), null)
})
