// 章節頁使用的互動網站清單與純函式。
import { BIBLE_BOOKS } from "./bibleBooks"
import type { BibleBook } from "./bibleBooks"

export interface ChapterRef {
  book: number
  chapter: number
}
export interface InteractiveSite {
  key: string
  title: string
  description: string
  type: string
  scope: "narrow" | "wide"
  primary?: ChapterRef
  chapters: ChapterRef[]
  url: string
  cover?: string
  deepLink?: string
  deepLabel?: string
}
export interface InteractiveRegistry {
  base: string
  sites: InteractiveSite[]
  warnings: string[]
}

function compareTitleAndKey(a: InteractiveSite, b: InteractiveSite): number {
  return a.title.localeCompare(b.title, "zh-Hant") || a.key.localeCompare(b.key, "zh-Hant")
}

export function sitesForChapter(
  sites: readonly InteractiveSite[],
  ref: ChapterRef,
): InteractiveSite[] {
  return sites
    .filter((site) => site.chapters.some((chapter) => chapter.book === ref.book && chapter.chapter === ref.chapter))
    .sort((a, b) => {
      if (a.scope !== b.scope) return a.scope === "narrow" ? -1 : 1

      if (a.scope === "narrow") {
        const aPrimary = a.primary?.book === ref.book && a.primary.chapter === ref.chapter
        const bPrimary = b.primary?.book === ref.book && b.primary.chapter === ref.chapter
        if (aPrimary !== bPrimary) return aPrimary ? -1 : 1
      }

      return a.chapters.length - b.chapters.length || compareTitleAndKey(a, b)
    })
}

export function coverageByBook(site: InteractiveSite): { book: BibleBook; count: number }[] {
  const counts = new Map<number, number>()
  for (const ref of site.chapters) {
    counts.set(ref.book, (counts.get(ref.book) ?? 0) + 1)
  }

  return BIBLE_BOOKS.flatMap((book) => {
    const count = counts.get(book.num) ?? 0
    return count ? [{ book, count }] : []
  })
}

export function chaptersInBook(site: InteractiveSite, book: number): number[] {
  return [...new Set(site.chapters.filter((ref) => ref.book === book).map((ref) => ref.chapter))].sort(
    (a, b) => a - b,
  )
}

export function formatRanges(chapters: readonly number[]): string {
  const sorted = [...new Set(chapters.filter((chapter) => Number.isInteger(chapter) && chapter > 0))].sort(
    (a, b) => a - b,
  )
  if (!sorted.length) return ""

  const ranges: string[] = []
  let start = sorted[0]
  let end = sorted[0]

  for (const chapter of sorted.slice(1)) {
    if (chapter === end + 1) {
      end = chapter
      continue
    }
    ranges.push(start === end ? `${start}` : `${start}–${end}`)
    start = chapter
    end = chapter
  }

  ranges.push(start === end ? `${start}` : `${start}–${end}`)
  return ranges.join("、")
}

export function deepLinkFor(
  site: InteractiveSite,
  ref: ChapterRef,
): { hash: string; label: string } | null {
  if (!site.deepLink || !site.deepLabel) return null
  const book = BIBLE_BOOKS.find((candidate) => candidate.num === ref.book)
  if (!book) return null

  const replaceTokens = (template: string): string =>
    template.replace(/\{(short|chapter|book)\}/g, (_match, token: string) => {
      if (token === "short") return book.short
      if (token === "chapter") return String(ref.chapter)
      return book.name
    })

  return { hash: replaceTokens(site.deepLink), label: replaceTokens(site.deepLabel) }
}
