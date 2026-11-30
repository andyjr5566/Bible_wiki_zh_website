// 純函式：整理首頁要畫的卡片資料、補上 GitHub Pages 網站前綴，DOM 建立留在 script 外層。
import { normalizeShortcutItems, type ShortcutItem } from "../../../../quartz/util/shortcutSummary"

export interface ShortcutCardView {
  kind: "v" | "n"
  label: string
  href: string
  ariaLabel: string
}

export interface ShortcutView {
  empty: boolean
  cards: ShortcutCardView[]
}

function siteHref(path: string, basepath: string): string {
  const [route, fragment] = path.split("#")
  const base = basepath.replace(/\/+$/, "")
  const encoded = route.split("/").map(encodeURIComponent).join("/")
  return `${base}/${encoded}${fragment ? `#${fragment}` : ""}`
}

export function buildShortcutView(items: readonly ShortcutItem[], basepath: string): ShortcutView {
  const normalized = normalizeShortcutItems(items)
  const cards = normalized.map((item) => ({
    kind: item.k,
    label: item.label,
    href: siteHref(item.href, basepath),
    ariaLabel: `${item.k === "n" ? "條目" : "經文"} ${item.label}`,
  }))
  return { empty: cards.length === 0, cards }
}
