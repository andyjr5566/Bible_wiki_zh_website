// 把筆記功能已載入的書籤轉成首頁能直接讀取的短摘要；不碰資料庫格式、同步或合併規則。
import type { Resolved } from "../../merge/merge"
import { bookByCode } from "../../model/books"
import { bookmarkHref } from "../../model/bookmarkTarget"
import type { Relocation } from "../../model/nodeLocate"
import { SHORTCUT_LIMIT, type ShortcutItem } from "../../../../../../quartz/util/shortcutSummary"

function labelFor(r: Resolved, relocation?: Relocation): string | null {
  const anchor = r.winner.anchor
  if (anchor.kind === "node") {
    const title = relocation?.kind === "moved" ? relocation.title : anchor.node?.title
    return title?.trim() || anchor.node?.slug.split("/").pop() || null
  }
  if (!anchor.book || !anchor.chapter) return null
  const book = bookByCode(anchor.book)
  if (!book) return null
  if (anchor.verseStart && anchor.verseStart > 0) {
    const end = anchor.verseEnd && anchor.verseEnd > anchor.verseStart ? `-${anchor.verseEnd}` : ""
    return `${book.name} ${anchor.chapter}:${anchor.verseStart}${end}`
  }
  return `${book.name} ${anchor.chapter} 章`
}

/** 只取未刪除書籤，依更新時間新到舊排列；條目搬家後採用目前網址與標題。 */
export function buildShortcutSummary(
  records: readonly Resolved[],
  relocations: ReadonlyMap<string, Relocation> | null = null,
): ShortcutItem[] {
  return records
    .filter((r) => r.winner.type === "bookmark" && !r.winner.deleted)
    .map((r, index) => {
      const relocation = relocations?.get(r.id)
      const href = bookmarkHref(r.winner.anchor, relocation)
      const label = labelFor(r, relocation)
      if (!href || !label) return null
      return {
        item: { k: r.winner.anchor.kind === "node" ? "n" as const : "v" as const, label, href },
        updatedAt: Date.parse(r.winner.updatedAt) || 0,
        index,
      }
    })
    .filter((entry): entry is { item: ShortcutItem; updatedAt: number; index: number } => entry !== null)
    .sort((a, b) => b.updatedAt - a.updatedAt || a.index - b.index)
    .slice(0, SHORTCUT_LIMIT)
    .map(({ item }) => item)
}
