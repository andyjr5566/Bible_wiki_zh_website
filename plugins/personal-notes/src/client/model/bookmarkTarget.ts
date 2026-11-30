// 書籤連回經文或知識庫條目的路徑規則共用於「我的筆記」與首頁摘要。
// 回傳不含網站前綴的站內路徑，讓兩個畫面在 GitHub Pages 子路徑下仍能各自補上 basepath。
import { chapterSlug } from "./books"
import type { Relocation } from "./nodeLocate"
import type { Anchor } from "./record"

export function bookmarkHref(anchor: Anchor, relocation?: Relocation): string | null {
  if (anchor.kind === "node") {
    if (relocation?.kind === "missing") return null
    const slug = relocation?.kind === "moved" ? relocation.slug : relocation?.kind === "same" ? relocation.slug : anchor.node?.slug
    return slug || null
  }

  if ((anchor.kind !== "chapter" && anchor.kind !== "verse") || !anchor.book || !anchor.chapter) return null
  const slug = chapterSlug(anchor.book, anchor.chapter)
  if (!slug) return null
  return `${slug}${anchor.verseStart && anchor.verseStart > 0 ? `#v${anchor.verseStart}` : ""}`
}
