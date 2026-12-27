// 聖經研讀知識庫 - 頁尾的瀏覽人數（DOM、fetch、localStorage 的薄薄一層）
//
// 規則全在 util/visitCounter.ts（純函式，有單元測試）。
// 任何一步失敗都只是少顯示一個數字，不丟錯誤、不擋閱讀。

import { getFullSlug } from "../../util/path"
import {
  API_BASE,
  FETCH_TIMEOUT_MS,
  ONLINE_KEY,
  ONLINE_STORAGE_KEY,
  OnlineSample,
  SITE_KEY,
  VIEWS_STORAGE_KEY,
  ViewsState,
  addPages,
  composeLine,
  estimateOnline,
  localDate,
  namespaceFor,
  pageKey,
  parseOnlineSample,
  parseValue,
  parseViewsState,
  shouldBeat,
  visibleOnline,
} from "../../util/visitCounter"
import { breakdownKeys } from "../../util/visitStats"

const LINE_CLASS = "bwz-visits"
/** 多久看一次「該不該送在線訊號」；多數時候只讀 localStorage，不連網路 */
const TICK_MS = 5000

const namespace = namespaceFor(location.hostname, location.pathname)

interface Views {
  page: number | null
  site: number | null
}

// 儲存空間被擋時退回記憶體，至少同一個分頁不重複計算
let memoryViews: ViewsState | null = null
let memorySample: OnlineSample | null = null

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}

function loadViews(): ViewsState {
  const today = localDate(new Date())
  const stored = parseViewsState(read(VIEWS_STORAGE_KEY), today)
  return memoryViews?.date === today ? addPages(stored, memoryViews.pages) : stored
}

function markCounted(key: string) {
  memoryViews = addPages(loadViews(), [key])
  write(VIEWS_STORAGE_KEY, memoryViews)
}

function loadSample(): OnlineSample {
  const stored = parseOnlineSample(read(ONLINE_STORAGE_KEY), Date.now())
  const memory = memorySample && parseOnlineSample(JSON.stringify(memorySample), Date.now())
  if (!memory) return stored
  return Math.max(memory.t, memory.claim) > Math.max(stored.t, stored.claim) ? memory : stored
}

function saveSample(sample: OnlineSample) {
  memorySample = sample
  write(ONLINE_STORAGE_KEY, sample)
}

/** 呼叫 Abacus；逾時、被限流、還沒有這個計數器，一律回傳 null，不重試 */
async function call(action: "hit" | "get", key: string): Promise<number | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(`${API_BASE}/${action}/${namespace}/${key}`, {
      signal: controller.signal,
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "origin", // 只讓對方知道是哪個網站，不帶頁面網址
    })
    return res.ok ? parseValue(await res.json()) : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function fetchViews(slug: string): Promise<Views> {
  const key = pageKey(slug)
  const counted = loadViews().pages.includes(key)
  const action = counted ? "get" : "hit"
  const [page, site] = await Promise.all([call(action, key), call(action, SITE_KEY)])
  // 本頁那一次有成功才記下來；就算讀者已經換頁也要記
  if (!counted && page !== null) {
    markCounted(key)
    // 網站統計頁用的分類計數：送出就好，不等、失敗不管，不拖慢頁尾
    for (const k of breakdownKeys(slug, Date.now(), window.innerWidth)) void call("hit", k)
  }
  return { page, site }
}

// 載入時自己跑的那次和 nav 事件可能同時發生：同一頁共用同一個請求，才不會重複計算
const pending = new Map<string, Promise<Views>>()

function requestViews(slug: string): Promise<Views> {
  let request = pending.get(slug)
  if (!request) {
    request = fetchViews(slug).finally(() => pending.delete(slug))
    pending.set(slug, request)
  }
  return request
}

let shown: { slug: string; views: Views } | null = null
let token = 0

function currentSlug(): string {
  return document.body.dataset.slug ?? getFullSlug(window)
}

function removeLine() {
  document.querySelectorAll(`.${LINE_CLASS}`).forEach((el) => el.remove())
}

function render() {
  const text =
    shown && shown.slug === currentSlug()
      ? composeLine(shown.views.page, shown.views.site, visibleOnline(loadSample(), Date.now()))
      : null
  const footers = document.querySelectorAll("#quartz-body footer")
  const footer = footers[footers.length - 1]
  if (!text || !footer) {
    removeLine()
    return
  }

  let line = footer.querySelector(`:scope > .${LINE_CLASS}`)
  if (!line) {
    removeLine()
    line = document.createElement("p")
    line.className = LINE_CLASS
    footer.prepend(line)
    window.addCleanup?.(removeLine)
  }
  if (line.textContent !== text) line.textContent = text
}

async function setupLine() {
  const mine = ++token
  const slug = currentSlug()
  // 同一頁裡跳錨點：數字已經有了，重畫就好
  if (shown?.slug === slug && (shown.views.page !== null || shown.views.site !== null)) {
    render()
    return
  }
  removeLine()
  const views = await requestViews(slug)
  // 等待期間讀者又換頁了：交給新的那一次
  if (mine !== token) return
  shown = { slug, views }
  render()
}

/** 在線訊號：只有畫面看得到時才送；多個分頁共用同一份紀錄，60 秒只送一次 */
async function tick() {
  if (document.visibilityState !== "visible") return
  const now = Date.now()
  const prev = loadSample()
  if (!shouldBeat(prev, now)) {
    render()
    return
  }
  saveSample({ ...prev, claim: now }) // 先佔位再送
  const v = await call("hit", ONLINE_KEY)
  if (v === null) return
  const next = { t: now, v }
  const online = prev.t > 0 ? estimateOnline(prev, next) : null
  saveSample({ ...next, online, claim: now })
  render()
}

if (namespace) {
  document.addEventListener("nav", () => {
    void setupLine()
  })
  // 不確定第一次 nav 事件發在本檔載入前還是後，所以載入時自己跑一次
  void setupLine()

  // 整個分頁只有這一個計時器，換頁不會再開新的
  document.addEventListener("visibilitychange", () => {
    void tick()
  })
  setInterval(() => void tick(), TICK_MS)
  void tick()
}
