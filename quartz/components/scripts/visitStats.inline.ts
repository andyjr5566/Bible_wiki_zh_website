// 聖經研讀知識庫 - 網站統計頁（DOM、fetch、localStorage 的薄薄一層）
//
// 只有頁面上有 .bwz-stats 容器時才動作。規則在 util/visitStats.ts（有單元測試）。

import {
  API_BASE,
  FETCH_TIMEOUT_MS,
  ONLINE_STORAGE_KEY,
  SITE_KEY,
  namespaceFor,
  parseOnlineSample,
  parseValue,
  visibleOnline,
} from "../../util/visitCounter"
import {
  BREAKDOWN_START,
  COUNT_START,
  DEVICE_KEYS,
  HOURS,
  OTHER_BOOK_KEY,
  STATS_CACHE_KEY,
  STATS_CONTAINER_CLASS,
  StatsCache,
  Value,
  axisLabels,
  peakText,
  visibleBooks,
  DAYS_SHOWN,
  booksFromSlugs,
  CounterRow,
  INTERACTIVE_LIST_URL,
  INTERACTIVE_START,
  interactiveRows,
  sortedRows,
  dayKey,
  hourKey,
  parseCache,
  readingFrom,
  recentDays,
  runQueue,
  taipeiDate,
} from "../../util/visitStats"

const namespace = namespaceFor(location.hostname, location.pathname)

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

async function readCounter(key: string): Promise<number | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(`${API_BASE}/get/${namespace}/${key}`, {
      signal: controller.signal,
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "origin",
    })
    return readingFrom(res.status, res.ok ? parseValue(await res.json()) : null)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function readSiteList(): Promise<CounterRow[] | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const res = await fetch(INTERACTIVE_LIST_URL, {
      signal: controller.signal,
      cache: "no-cache",
      credentials: "omit",
    })
    return res.ok ? interactiveRows(await res.json()) : null
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

function el(tag: string, className: string, text?: string): HTMLElement {
  const node = document.createElement(tag)
  node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

const fmt = (n: number) => n.toLocaleString("zh-TW")

const show = (v: Value, unit = "") =>
  v === undefined ? "讀取中…" : v === null ? "無法取得" : `${fmt(v)}${unit}`

function card(label: string, value: string): HTMLElement {
  const box = el("div", "bwz-stats-card")
  box.append(el("span", "bwz-stats-label", label), el("strong", "bwz-stats-number", value))
  return box
}

function chart(rows: { label: string; value: Value; text?: string }[]): HTMLElement {
  const max = Math.max(1, ...rows.map((r) => r.value ?? 0))
  const list = el("ul", "bwz-stats-chart")
  for (const { label, value, text } of rows) {
    const row = el("li", "bwz-stats-row")
    const track = el("span", "bwz-stats-track")
    track.setAttribute("aria-hidden", "true")
    const bar = el("span", "bwz-stats-bar")
    bar.style.width = `${((value ?? 0) / max) * 100}%`
    track.append(bar)
    row.append(
      el("span", "bwz-stats-label", label),
      track,
      el("span", "bwz-stats-value", text ?? show(value)),
    )
    list.append(row)
  }
  return list
}

/** 讀者點過的那一根（圖的代號 → 欄代號）；畫面重畫後要留著 */
const picked = new Map<string, string>()

/** 直條圖：固定高度，欄數固定為 slots；上方一行文字顯示最高點或目前指到的那一根 */
function columns(
  id: string,
  prefix: string,
  items: { key: string; label: string; tick: string; value: Value }[],
  slots: number,
  ticks: number[],
): HTMLElement {
  const box = el("div", "bwz-stats-columns")
  const describe = (item: (typeof items)[number]) => `${item.label}，${show(item.value, " 次")}`
  const chosen = items.find((i) => i.key === picked.get(id))
  const readout = el("p", "bwz-stats-readout", chosen ? describe(chosen) : peakText(prefix, items))

  const max = Math.max(1, ...items.map((i) => i.value ?? 0))
  const plot = el("div", "bwz-stats-plot")
  plot.style.gridTemplateColumns = `repeat(${slots}, minmax(0, 1fr))`
  for (const item of items) {
    const column = el("button", "bwz-stats-column") as HTMLButtonElement
    column.type = "button"
    column.dataset.key = `${id}:${item.key}`
    column.setAttribute("aria-label", describe(item))
    const bar = el("span", "bwz-stats-bar")
    bar.style.height = `${((item.value ?? 0) / max) * 100}%`
    column.append(bar)
    const pick = () => {
      picked.set(id, item.key)
      readout.textContent = describe(item)
    }
    for (const type of ["pointerenter", "focus", "click"]) column.addEventListener(type, pick)
    plot.append(column)
  }

  const axis = el("div", "bwz-stats-axis")
  axis.setAttribute("aria-hidden", "true")
  for (const { index, align } of axisLabels(items.length, slots, ticks)) {
    const tick = el("span", `bwz-stats-tick bwz-stats-tick-${align}`, items[index].tick)
    if (align === "end") tick.style.right = `${((slots - 1 - index) / slots) * 100}%`
    else tick.style.left = `${((index + (align === "center" ? 0.5 : 0)) / slots) * 100}%`
    axis.append(tick)
  }

  box.append(readout, plot, axis)
  return box
}

function shareChart(rows: Parameters<typeof chart>[0]): HTMLElement {
  const list = chart(rows)
  list.classList.add("bwz-stats-share")
  return list
}

function section(title: string, ...body: HTMLElement[]): HTMLElement[] {
  return [el("h2", "bwz-stats-title", title), ...body]
}

let token = 0
let active: Element | null = null
let onlineTimer: ReturnType<typeof setInterval> | undefined

function stop() {
  token++
  active = null
  clearInterval(onlineTimer)
}

async function start(container: Element) {
  stop()
  picked.clear()
  active = container
  const mine = token
  const stale = () => mine !== token

  if (!namespace) {
    container.replaceChildren(el("p", "bwz-stats-status", "這個網址不提供統計。"))
    return
  }
  container.replaceChildren(el("p", "bwz-stats-status", "讀取中…"))

  let books: { key: string; name: string }[] | null = null
  const siteList = readSiteList()
  try {
    books = booksFromSlugs(Object.keys(await fetchData))
  } catch {}
  const interactive = await siteList
  if (stale()) return

  const today = taipeiDate(Date.now())
  const days = recentDays(today)
  const bookRows = books && [...books, { key: OTHER_BOOK_KEY, name: "其他頁面" }]
  // 順序就是畫面出現的順序：總數、每日、裝置、時段、互動網站、書卷
  const keys = [
    SITE_KEY,
    dayKey(today),
    ...[...days].reverse().map(dayKey),
    ...DEVICE_KEYS,
    ...HOURS.map(hourKey),
    ...(interactive ?? []).map((s) => s.key),
    ...(bookRows ?? []).map((b) => b.key),
  ]
  const unique = [...new Set(keys)]

  const cache: StatsCache = parseCache(read(STATS_CACHE_KEY), namespace, Date.now())
  const values = new Map<string, number | null>()
  for (const key of unique) if (cache[key]) values.set(key, cache[key].v)

  const onlineText = () => {
    const sample = parseOnlineSample(read(ONLINE_STORAGE_KEY), Date.now())
    const online = visibleOnline(sample, Date.now())
    return online === null ? "—" : `約 ${fmt(online)} 人`
  }

  const render = () => {
    const get = (key: string) => values.get(key)
    const unknown = unique.filter((k) => values.get(k) === null).length
    const status =
      values.size < unique.length
        ? `讀取中（${values.size} / ${unique.length}）。計數服務限制讀取速度，第一次打開約需一分鐘。`
        : unknown > 0
          ? `有 ${unknown} 個數字暫時讀不到（不代表 0），過一會兒重新整理再試。`
          : "讀取完成。數字最多延遲約 10 分鐘。"

    const cards = el("div", "bwz-stats-cards")
    const online = card("目前在線（估計）", onlineText())
    online.lastElementChild!.classList.add("bwz-stats-online")
    cards.append(
      card("總瀏覽次數", show(get(SITE_KEY), " 次")),
      card("今天瀏覽次數", show(get(dayKey(today)), " 次")),
      online,
    )

    const mobile = get(DEVICE_KEYS[0])
    const desktop = get(DEVICE_KEYS[1])
    const share = (v: Value) => {
      if (typeof mobile !== "number" || typeof desktop !== "number") return show(v, " 次")
      const total = mobile + desktop
      return total === 0 ? "0 次" : `${Math.round((v! / total) * 100)}%（${fmt(v!)} 次）`
    }

    const shownBooks = bookRows && visibleBooks(bookRows, get)
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.key

    container.replaceChildren(
      el("p", "bwz-stats-status", status),
      cards,
      el("p", "bwz-stats-hint", "在線人數少於 2 人，或還沒算出來時顯示「—」。"),
      ...section(
        "最近 30 天每日瀏覽",
        columns(
          "days",
          "最多",
          days.map((d) => {
            const label = d.slice(5).replace("-", "/")
            return { key: d, label, tick: label, value: get(dayKey(d)) }
          }),
          DAYS_SHOWN,
          [0, 7, 14, 21, 28],
        ),
      ),
      ...section(
        "手機與電腦",
        shareChart([
          { label: "手機", value: mobile, text: share(mobile) },
          { label: "電腦", value: desktop, text: share(desktop) },
        ]),
      ),
      ...section(
        "哪個時段最多人看（台灣時間，累計）",
        columns(
          "hours",
          "最多的時段",
          HOURS.map((h) => ({
            key: String(h),
            label: `${h} 點`,
            tick: `${h}點`,
            value: get(hourKey(h)),
          })),
          HOURS.length,
          [0, 6, 12, 18],
        ),
      ),
      ...section(
        "互動網站瀏覽次數（累計）",
        interactive
          ? chart(sortedRows(interactive, get).map((s) => ({ label: s.name, value: s.value })))
          : el("p", "bwz-stats-status", "互動網站清單讀取失敗，請重新整理。"),
      ),
      ...section(
        "各書卷瀏覽次數（累計）",
        ...(shownBooks
          ? [
              shownBooks.length > 0
                ? chart(shownBooks.map((b) => ({ label: b.name, value: b.value })))
                : el("p", "bwz-stats-status", "還沒有資料"),
              el("p", "bwz-stats-hint", "還沒有人看過的書卷不會列出。"),
            ]
          : [el("p", "bwz-stats-status", "書卷清單讀取失敗，請重新整理。")]),
      ),
      el(
        "p",
        "bwz-stats-hint",
        `總瀏覽次數從 ${COUNT_START} 起算；日期、時段、書卷、裝置的分類從 ${BREAKDOWN_START} 起算，` +
          "所以各分類加起來不一定等於總數。同一個瀏覽器、同一頁、一天只算一次。" +
          `互動網站從 ${INTERACTIVE_START} 起算，也算進總數、每日、時段和手機電腦的比例，但不算進各書卷。` +
          "這些是概略數字，可能被人刻意灌高；每日紀錄若約 6 個月沒有被讀寫，可能消失。",
      ),
    )
    // 讀取中會一直重畫，鍵盤焦點要留在同一根
    if (focused) {
      container
        .querySelector<HTMLElement>(`[data-key="${focused}"]`)
        ?.focus({ preventScroll: true })
    }
  }

  render()
  // 在線人數由頁尾那支腳本更新，這裡只是定時重讀
  onlineTimer = setInterval(() => {
    const node = container.querySelector(".bwz-stats-online")
    if (node) node.textContent = onlineText()
  }, 5000)

  await runQueue(
    unique.filter((key) => !values.has(key)),
    {
      read: readCounter,
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      cancelled: stale,
      onResult: (key, value) => {
        values.set(key, value)
        if (value !== null) {
          cache[key] = { v: value, at: Date.now() }
          try {
            localStorage.setItem(STATS_CACHE_KEY, JSON.stringify({ ns: namespace, entries: cache }))
          } catch {}
        }
        render()
      },
    },
  )
}

function setup() {
  const container = document.querySelector(`#quartz-body article .${STATS_CONTAINER_CLASS}`)
  if (!container) {
    stop()
    return
  }
  window.addCleanup?.(stop)
  // 載入時自己跑的那次和 nav 事件可能重複：已經在跑就不重來
  if (container === active && container.childElementCount > 0) return
  void start(container)
}

document.addEventListener("nav", setup)
setup()
