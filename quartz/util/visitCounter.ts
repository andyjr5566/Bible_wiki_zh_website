// 聖經研讀知識庫 - 頁尾瀏覽人數的規則（純函式與常數，不碰 DOM、不連網路）
//
// 計數用免註冊的第三方服務 Abacus（https://abacus.jasoncameron.dev/）。
// 瀏覽次數：同一個瀏覽器、同一頁、同一個本地日期只算一次。
// 在線人數：大家共用一個只會往上加的計數器，每個正在看的瀏覽器每 60 秒加一次；
// 自己前後兩次讀數的差，換算成 60 秒，就大約是正在看的瀏覽器數（含自己）。

export const API_BASE = "https://abacus.jasoncameron.dev"
export const SITE_KEY = "site-views"
export const ONLINE_KEY = "online-beats"
export const VIEWS_STORAGE_KEY = "bwz-visits"
export const ONLINE_STORAGE_KEY = "bwz-online"

export const FETCH_TIMEOUT_MS = 5000
export const BEAT_INTERVAL_MS = 60_000
/** 計時器不會剛好準時，差 2 秒內就當作到了 */
export const BEAT_JITTER_MS = 2000
export const MIN_SAMPLE_GAP_MS = 45_000
export const MAX_SAMPLE_GAP_MS = 150_000

const PROD_HOST = "andyjr5566.github.io"
const PROD_PATH = "/Bible_wiki_zh_website"

/** 依網址決定計數的命名空間；回傳 null 表示這個網站不啟用 */
export function namespaceFor(hostname: string, pathname: string): string | null {
  if (hostname === "localhost" || hostname === "127.0.0.1") return "bwzh-7q3k9x-test"
  if (hostname === PROD_HOST && (pathname === PROD_PATH || pathname.startsWith(`${PROD_PATH}/`))) {
    return "bwzh-7q3k9x"
  }
  return null
}

/** 64 位元 FNV-1a（UTF-8 位元組），頁面約四萬個也幾乎不會撞號 */
export function pageKey(slug: string): string {
  return `p-${fnv1a64(slug)}`
}

/** 互動網站的計數器代號；Bible_interactive_zh 的 shared/visitCount.js 用同一套算法 */
export function interactiveKey(siteKey: string): string {
  return siteKey === "home" ? "s-home" : `s-${fnv1a64(siteKey)}`
}

function fnv1a64(text: string): string {
  let hash = BigInt("0xcbf29ce484222325")
  const prime = BigInt("0x100000001b3")
  for (const byte of new TextEncoder().encode(text)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * prime)
  }
  return hash.toString(16).padStart(16, "0")
}

/** Abacus 回應 {"value": n}；格式不對就當沒有 */
export function parseValue(body: unknown): number | null {
  const value = (body as { value?: unknown } | null)?.value
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null
}

// ---- 今天算過哪些頁 ----

export interface ViewsState {
  date: string
  pages: string[]
}

/** 讀者所在時區的日期 */
export function localDate(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** 解析儲存的紀錄；壞掉或不是今天的，一律從空白開始 */
export function parseViewsState(raw: string | null, today: string): ViewsState {
  try {
    const data = JSON.parse(raw ?? "null") as Partial<ViewsState> | null
    if (data?.date === today && Array.isArray(data.pages)) {
      return { date: today, pages: data.pages.filter((p) => typeof p === "string") }
    }
  } catch {}
  return { date: today, pages: [] }
}

export function addPages(state: ViewsState, pages: string[]): ViewsState {
  return { date: state.date, pages: [...new Set([...state.pages, ...pages])] }
}

// ---- 在線人數 ----

export interface Reading {
  t: number
  v: number
}

export interface OnlineSample {
  /** 上次成功讀數的時間與數值；還沒成功過是 0 */
  t: number
  v: number
  online: number | null
  /** 上次「準備要送出」的時間：讓其他分頁不要重複送，失敗了也不會馬上重試 */
  claim: number
}

export const EMPTY_SAMPLE: OnlineSample = { t: 0, v: 0, online: null, claim: 0 }

/** 解析儲存的讀數；壞掉、或時間在未來（時鐘被往回調）就丟掉 */
export function parseOnlineSample(raw: string | null, now: number): OnlineSample {
  try {
    const data = JSON.parse(raw ?? "null") as Partial<OnlineSample> | null
    const num = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? n : 0)
    if (data && typeof data === "object") {
      const sample: OnlineSample = {
        t: num(data.t),
        v: num(data.v),
        online: typeof data.online === "number" ? data.online : null,
        claim: num(data.claim),
      }
      if (Math.max(sample.t, sample.claim) <= now + BEAT_JITTER_MS) return sample
    }
  } catch {}
  return EMPTY_SAMPLE
}

/** 距離上次（任何分頁）送出已滿 60 秒才再送 */
export function shouldBeat(sample: OnlineSample, now: number): boolean {
  return now - Math.max(sample.t, sample.claim) >= BEAT_INTERVAL_MS - BEAT_JITTER_MS
}

export function estimateOnline(prev: Reading, next: Reading): number | null {
  const dt = next.t - prev.t
  const dv = next.v - prev.v
  if (dt < MIN_SAMPLE_GAP_MS || dt > MAX_SAMPLE_GAP_MS || dv <= 0) return null
  return Math.max(1, Math.round((dv * BEAT_INTERVAL_MS) / dt))
}

/** 只顯示還新鮮（不到 150 秒）而且至少 2 人的估計 */
export function visibleOnline(sample: OnlineSample, now: number): number | null {
  const age = now - sample.t
  if (age < -BEAT_JITTER_MS || age >= MAX_SAMPLE_GAP_MS) return null
  return sample.online !== null && sample.online >= 2 ? sample.online : null
}

// ---- 顯示文字 ----

/** 拿不到的數字就省略；兩個瀏覽次數都沒有時整行不顯示（回傳 null） */
export function composeLine(
  page: number | null,
  site: number | null,
  online: number | null,
): string | null {
  const fmt = (n: number) => n.toLocaleString("zh-TW")
  const parts: string[] = []
  if (page !== null) parts.push(`本頁瀏覽 ${fmt(page)} 次`)
  if (site !== null) parts.push(`全站瀏覽 ${fmt(site)} 次`)
  if (parts.length === 0) return null
  if (online !== null && online >= 2) parts.push(`約 ${fmt(online)} 人在線`)
  return parts.join(" · ")
}
