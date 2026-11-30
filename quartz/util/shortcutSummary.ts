// 首頁只需要幾筆書籤摘要，不載入筆記功能的 IndexedDB、合併或同步程式。
// 這份瀏覽器快取格式由筆記功能寫入、首頁讀取；登出時也會清除。
export const SHORTCUT_STORAGE_KEY = "bwz-shortcuts"
export const SHORTCUT_LIMIT = 6

export interface ShortcutItem {
  k: "v" | "n"
  label: string
  /** 不含網站前綴的站內路徑，例如「02-出埃及記/第12章#v13」。 */
  href: string
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isLocalPath(value: string): boolean {
  if (!value || value.length > 500 || value.startsWith("/") || value.includes("\\") || value.includes(":") || /[\u0000-\u001f\s]/.test(value)) return false
  const [path, fragment, extra] = value.split("#")
  if (!path || extra !== undefined || path.includes("?") || path.split("/").some((part) => !part || part === "." || part === "..")) return false
  return fragment === undefined || /^[A-Za-z0-9_-]+$/.test(fragment)
}

function validItem(value: unknown): value is ShortcutItem {
  if (!isObject(value)) return false
  return (
    (value.k === "v" || value.k === "n") &&
    typeof value.label === "string" &&
    value.label.trim().length > 0 &&
    value.label.length <= 160 &&
    !/[\u0000-\u001f]/.test(value.label) &&
    typeof value.href === "string" &&
    isLocalPath(value.href)
  )
}

/** 共用欄位檢查，壞掉的項目略過，超過上限的摘要只保留前六筆。 */
export function normalizeShortcutItems(value: unknown): ShortcutItem[] {
  if (!Array.isArray(value)) return []
  return value.filter(validItem).slice(0, SHORTCUT_LIMIT).map(({ k, label, href }) => ({ k, label, href }))
}

export function serializeShortcuts(items: readonly ShortcutItem[]): string {
  return JSON.stringify(normalizeShortcutItems(items))
}

/** localStorage 可能是舊版本、手動修改或損壞資料；都安全地退回有效摘要。 */
export function parseShortcuts(raw: string | null | undefined): ShortcutItem[] {
  if (raw == null) return []
  try {
    return normalizeShortcutItems(JSON.parse(raw))
  } catch {
    return []
  }
}
