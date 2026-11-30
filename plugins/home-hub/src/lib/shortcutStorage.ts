// 首頁只讀筆記功能預先寫好的摘要，不開 IndexedDB；儲存被封鎖或格式損壞時當作沒有捷徑。
import { parseShortcuts, SHORTCUT_STORAGE_KEY, type ShortcutItem } from "../../../../quartz/util/shortcutSummary"

export interface ShortcutStorage {
  getItem(key: string): string | null
}

function localStore(): ShortcutStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage
  } catch {
    return null
  }
}

export function loadShortcuts(storage: ShortcutStorage | null = localStore()): ShortcutItem[] {
  if (!storage) return []
  try {
    return parseShortcuts(storage.getItem(SHORTCUT_STORAGE_KEY))
  } catch {
    return []
  }
}
