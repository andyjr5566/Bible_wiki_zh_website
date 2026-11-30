// localStorage 只是短摘要的快取；讀寫失敗不影響原本的 IndexedDB 書籤功能。
import { SHORTCUT_STORAGE_KEY, serializeShortcuts, type ShortcutItem } from "../../../../../../quartz/util/shortcutSummary"

export interface ShortcutSummaryStorage {
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

function localStore(): ShortcutSummaryStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage
  } catch {
    return null
  }
}

export function writeShortcutSummary(items: readonly ShortcutItem[], storage: ShortcutSummaryStorage | null = localStore()): boolean {
  if (!storage) return false
  try {
    storage.setItem(SHORTCUT_STORAGE_KEY, serializeShortcuts(items))
    return true
  } catch {
    return false
  }
}

export function clearShortcutSummary(storage: ShortcutSummaryStorage | null = localStore()): void {
  try {
    storage?.removeItem(SHORTCUT_STORAGE_KEY)
  } catch {
    // 共用電腦上盡量移除上一位使用者的快取；儲存被封鎖時不影響筆記本身。
  }
}
