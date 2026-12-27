import { interactiveKey } from "./visitCounter"

// 聖經研讀知識庫 - 網站統計的規則（不碰 DOM、不直接連網路）
//
// 頁尾算到一次新瀏覽時（visitCounter.inline.ts），另外在「日期、時段、書卷、裝置」四個計數器各加一；
// 網站統計頁（visitStats.inline.ts）再把這些計數器讀回來。只有總數，沒有任何個人資料。

/** 統計頁的 slug；content/網站統計.md 與 quartz.config.yaml 的頁尾連結要跟著它（有測試把關） */
export const STATS_SLUG = "網站統計"
export const STATS_CONTAINER_CLASS = "bwz-stats"
export const STATS_CACHE_KEY = "bwz-stats-cache"

/** 全站與本頁總數開始計算的日期 */
export const COUNT_START = "2026-12-27"
/** 日期、時段、書卷、裝置分類開始計算的日期（統計頁上線日） */
export const BREAKDOWN_START = "2026-12-27"
export const DAYS_SHOWN = 30
/** 互動網站開始計算的日期 */
export const INTERACTIVE_START = "2026-12-28"
/** 線上的互動網站清單：新網站上線後自動出現在統計頁，不必在 wiki 登記 */
export const INTERACTIVE_LIST_URL = "https://andyjr5566.github.io/Bible_interactive_zh/sites.json"

/** Abacus 每個 IP 每 10 秒 30 次；頁尾也要用，所以統計頁只用 18 次 */
export const BATCH_SIZE = 18
export const BATCH_WINDOW_MS = 10_500

const TTL_MS = 10 * 60_000
const FINAL_TTL_MS = 30 * 24 * 60 * 60_000
const DAY_MS = 24 * 60 * 60_000
/** 台灣沒有日光節約時間，固定 UTC+8 */
const TAIPEI_OFFSET_MS = 8 * 60 * 60_000
const MOBILE_MAX_WIDTH = 800

export const OTHER_BOOK_KEY = "b-other"
export const DEVICE_KEYS = ["dev-mobile", "dev-desktop"] as const
export const HOURS = Array.from({ length: 24 }, (_, h) => h)

const taipeiIso = (now: number) => new Date(now + TAIPEI_OFFSET_MS).toISOString()
export const taipeiDate = (now: number) => taipeiIso(now).slice(0, 10)
export const taipeiHour = (now: number) => Number(taipeiIso(now).slice(11, 13))

export const dayKey = (date: string) => `d-${date}`
export const hourKey = (hour: number) => `h-${String(hour).padStart(2, "0")}`
export const deviceKey = (width: number) => DEVICE_KEYS[width <= MOBILE_MAX_WIDTH ? 0 : 1]

/** 書卷資料夾形如「01-創世記/…」 */
const BOOK_SLUG = /^(\d{2})-([^/]+)\//

export function bookKey(slug: string): string {
  const match = BOOK_SLUG.exec(slug)
  return match ? `b-${match[1]}` : OTHER_BOOK_KEY
}

/** 一次新瀏覽要另外加一的四個計數器 */
export function breakdownKeys(slug: string, now: number, width: number): string[] {
  return [dayKey(taipeiDate(now)), hourKey(taipeiHour(now)), bookKey(slug), deviceKey(width)]
}

/** 網站內容索引裡實際有頁面的書卷 */
export function booksFromSlugs(slugs: string[]): { key: string; name: string }[] {
  const books = new Map<string, string>()
  for (const slug of slugs) {
    const match = BOOK_SLUG.exec(slug)
    if (match) books.set(`b-${match[1]}`, match[2])
  }
  return [...books].sort(([a], [b]) => a.localeCompare(b)).map(([key, name]) => ({ key, name }))
}

/** 最近 30 天（含今天，舊到新），但不早於分類開始的日期 */
export function recentDays(today: string, start = BREAKDOWN_START, count = DAYS_SHOWN): string[] {
  const end = Date.parse(today)
  const days: string[] = []
  for (let i = count - 1; i >= 0; i--) {
    const date = new Date(end - i * DAY_MS).toISOString().slice(0, 10)
    if (date >= start) days.push(date)
  }
  return days
}

/** 404 代表這個計數器還沒被加過，就是 0；其他失敗（含 429）是「不知道」(null)，不能當 0 */
export function readingFrom(status: number, value: number | null): number | null {
  if (status === 404) return 0
  return status >= 200 && status < 300 ? value : null
}

export interface CacheEntry {
  v: number
  at: number
}

export type StatsCache = Record<string, CacheEntry>

export function isFresh(key: string, entry: CacheEntry, now: number): boolean {
  const age = now - entry.at
  if (age < 0) return false
  // 某一天過完之後才讀到的數字不會再變
  const final = key.startsWith("d-") && taipeiDate(entry.at) > key.slice(2)
  return age < (final ? FINAL_TTL_MS : TTL_MS)
}

/** 讀出快取，只留還能用的；內容壞掉就當空的 */
export function parseCache(raw: string | null, namespace: string, now: number): StatsCache {
  const cache: StatsCache = {}
  try {
    const data = JSON.parse(raw ?? "null") as { ns?: string; entries?: StatsCache } | null
    if (data?.ns !== namespace) return cache
    for (const [key, entry] of Object.entries(data.entries ?? {})) {
      if (typeof entry?.v === "number" && typeof entry.at === "number") {
        if (isFresh(key, entry, now)) cache[key] = entry
      }
    }
  } catch {}
  return cache
}

export interface QueueOptions {
  read: (key: string) => Promise<number | null>
  sleep: (ms: number) => Promise<unknown>
  onResult: (key: string, value: number | null) => void
  /** 讀者離開頁面就停 */
  cancelled: () => boolean
}

/** 依序分批讀取；失敗的等下一個時間窗再試一次，還是失敗才回報 null */
export async function runQueue(keys: string[], options: QueueOptions): Promise<void> {
  const queue = [...new Set(keys)]
  const retried = new Set<string>()
  let first = true
  while (queue.length > 0) {
    if (!first) await options.sleep(BATCH_WINDOW_MS)
    first = false
    if (options.cancelled()) return
    const failed: string[] = []
    await Promise.all(
      queue.splice(0, BATCH_SIZE).map(async (key) => {
        const value = await options.read(key)
        if (value === null && !retried.has(key)) {
          retried.add(key)
          failed.push(key)
        } else if (!options.cancelled()) {
          options.onResult(key, value)
        }
      }),
    )
    queue.unshift(...failed)
  }
}

/** undefined = 還沒讀到，null = 讀不到 */
export type Value = number | null | undefined

export interface AxisLabel {
  index: number
  /** 靠邊的標籤改成靠左或靠右對齊，才不會超出畫面 */
  align: "start" | "center" | "end"
}

/** 橫軸只標指定的幾格加最後一格；離最後一格太近的省略，避免重疊 */
export function axisLabels(count: number, slots: number, ticks: number[]): AxisLabel[] {
  if (count <= 0) return []
  const last = count - 1
  return [...ticks.filter((i) => i >= 0 && last - i >= 4), last].map((index) => ({
    index,
    align: index <= 1 ? "start" : index >= slots - 2 ? "end" : "center",
  }))
}

/** 圖上方那行重點文字 */
export function peakText(prefix: string, items: { label: string; value: Value }[]): string {
  if (items.some((i) => i.value === undefined)) return "讀取中…"
  let peak: { label: string; value: number } | null = null
  for (const { label, value } of items) {
    if (typeof value === "number" && value > (peak?.value ?? 0)) peak = { label, value }
  }
  const unknown = items.some((i) => i.value === null)
  if (!peak) return unknown ? "無法取得" : "還沒有資料"
  const note = unknown ? "（部分讀不到）" : ""
  return `${prefix}：${peak.label}，${peak.value.toLocaleString("zh-TW")} 次${note}`
}

/** 只列有人看過（或還不知道）的書卷；全部讀完才由多到少排，「其他頁面」永遠最後 */
export function visibleBooks(
  rows: { key: string; name: string }[],
  get: (key: string) => Value,
): { key: string; name: string; value: Value }[] {
  const all = rows.map((row) => ({ ...row, value: get(row.key) }))
  const done = all.every((row) => row.value !== undefined)
  const shown = all.filter((row) => row.value !== 0)
  if (done) {
    shown.sort(
      (a, b) =>
        Number(a.key === OTHER_BOOK_KEY) - Number(b.key === OTHER_BOOK_KEY) ||
        (b.value ?? -1) - (a.value ?? -1),
    )
  }
  return shown
}

export interface CounterRow {
  key: string
  name: string
}

/** 互動網站清單轉成要讀的計數器（總覽首頁排第一）；清單不對回傳 null */
export function interactiveRows(list: unknown): CounterRow[] | null {
  const sites = (list as { sites?: unknown } | null)?.sites
  if (!Array.isArray(sites)) return null
  const rows = [{ key: interactiveKey("home"), name: "總覽首頁" }]
  for (const site of sites as { key?: unknown; title?: unknown }[]) {
    if (typeof site?.key !== "string") continue
    const name = typeof site.title === "string" && site.title ? site.title : site.key
    rows.push({ key: interactiveKey(site.key), name })
  }
  return rows
}

/** 全部列出（0 次也列）；全部讀完才由多到少排，讀不到的放最後 */
export function sortedRows(
  rows: CounterRow[],
  get: (key: string) => Value,
): (CounterRow & { value: Value })[] {
  const all = rows.map((row) => ({ ...row, value: get(row.key) }))
  if (all.every((row) => row.value !== undefined)) {
    all.sort((a, b) => (b.value ?? -1) - (a.value ?? -1))
  }
  return all
}
