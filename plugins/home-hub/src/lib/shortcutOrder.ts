// 預留捷徑內容的行數，讓 <head> 早期腳本可在首頁第一次繪製前穩定書卷格子位置。
import { normalizeShortcutItems, type ShortcutItem } from "../../../../quartz/util/shortcutSummary"
import { loadShortcuts, type ShortcutStorage } from "./shortcutStorage"

export const SHORTCUTS_ATTR = "data-bwz-shortcuts"

export function shortcutRows(count: number, mobile: boolean): 0 | 1 | 2 {
  const total = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0
  if (total === 0) return 0
  return Math.ceil(Math.min(total, mobile ? 4 : 6) / (mobile ? 2 : 3)) as 1 | 2
}

export function shortcutRowsFor(items: readonly ShortcutItem[], mobile: boolean): 0 | 1 | 2 {
  return shortcutRows(normalizeShortcutItems(items).length, mobile)
}

interface RootLike {
  setAttribute(name: string, value: string): void
}

export function applyShortcutRows(
  root: RootLike = document.documentElement,
  mobile = window.matchMedia("(max-width: 800px)").matches,
  storage?: ShortcutStorage | null,
): 0 | 1 | 2 {
  const rows = shortcutRowsFor(loadShortcuts(storage), mobile)
  root.setAttribute(SHORTCUTS_ATTR, String(rows))
  return rows
}
