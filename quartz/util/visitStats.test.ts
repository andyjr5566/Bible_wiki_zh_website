import test, { describe } from "node:test"
import assert from "node:assert"
import { readFileSync } from "node:fs"
import {
  BATCH_SIZE,
  BATCH_WINDOW_MS,
  STATS_CONTAINER_CLASS,
  STATS_SLUG,
  interactiveRows,
  sortedRows,
  axisLabels,
  peakText,
  visibleBooks,
  bookKey,
  booksFromSlugs,
  breakdownKeys,
  deviceKey,
  isFresh,
  parseCache,
  readingFrom,
  recentDays,
  runQueue,
  taipeiDate,
  taipeiHour,
} from "./visitStats"
import { interactiveKey } from "./visitCounter"

const at = (iso: string) => Date.parse(iso)

describe("計數器代號", () => {
  test("日期與時段固定用台灣時間", () => {
    assert.strictEqual(taipeiDate(at("2026-12-31T15:59:59Z")), "2026-12-31")
    assert.strictEqual(taipeiHour(at("2026-12-31T15:59:59Z")), 23)
    assert.strictEqual(taipeiDate(at("2026-12-31T16:00:00Z")), "2027-01-01")
    assert.strictEqual(taipeiHour(at("2026-12-31T16:00:00Z")), 0)
  })

  test("書卷、裝置與四個代號", () => {
    assert.strictEqual(bookKey("01-創世記/第1章"), "b-01")
    assert.strictEqual(bookKey("appendix/地圖"), "b-other")
    assert.strictEqual(bookKey("index"), "b-other")
    assert.strictEqual(deviceKey(800), "dev-mobile")
    assert.strictEqual(deviceKey(801), "dev-desktop")
    const keys = breakdownKeys("58-希伯來書/index", at("2026-12-27T01:00:00Z"), 390)
    assert.deepStrictEqual(keys, ["d-2026-12-27", "h-09", "b-58", "dev-mobile"])
    for (const key of keys) assert.match(key, /^[A-Za-z0-9_\-.]{3,64}$/)
  })

  test("書卷清單來自頁面索引", () => {
    assert.deepStrictEqual(
      booksFromSlugs(["40-馬太福音/第1章", "01-創世記/index", "01-創世記/第1章", "教學/index"]),
      [
        { key: "b-01", name: "創世記" },
        { key: "b-40", name: "馬太福音" },
      ],
    )
  })
})

test("日期範圍：最多 30 天，不早於開始日", () => {
  assert.deepStrictEqual(recentDays("2026-12-27", "2026-12-27"), ["2026-12-27"])
  assert.deepStrictEqual(recentDays("2027-01-01", "2026-12-30"), [
    "2026-12-30",
    "2026-12-31",
    "2027-01-01",
  ])
  const month = recentDays("2027-03-15", "2026-12-27")
  assert.strictEqual(month.length, 30)
  assert.strictEqual(month[0], "2027-02-14")
  assert.strictEqual(month[29], "2027-03-15")
})

test("404 是 0，其他失敗是不知道", () => {
  assert.strictEqual(readingFrom(404, null), 0)
  assert.strictEqual(readingFrom(200, 7), 7)
  assert.strictEqual(readingFrom(429, null), null)
  assert.strictEqual(readingFrom(500, null), null)
})

describe("快取", () => {
  const now = at("2027-01-10T04:00:00Z")
  const min = 60_000

  test("一般數字 10 分鐘；過完的日子留很久", () => {
    assert.ok(isFresh("h-01", { v: 1, at: now - 9 * min }, now))
    assert.ok(!isFresh("h-01", { v: 1, at: now - 11 * min }, now))
    assert.ok(isFresh("d-2027-01-01", { v: 1, at: at("2027-01-02T04:00:00Z") }, now))
    // 當天讀到的數字之後還會變
    assert.ok(!isFresh("d-2027-01-01", { v: 1, at: at("2027-01-01T04:00:00Z") }, now))
    assert.ok(!isFresh("h-01", { v: 1, at: now + min }, now))
  })

  test("壞掉或別的命名空間就丟掉", () => {
    const raw = JSON.stringify({ ns: "a", entries: { "h-01": { v: 2, at: now }, bad: 1 } })
    assert.deepStrictEqual(parseCache(raw, "a", now), { "h-01": { v: 2, at: now } })
    assert.deepStrictEqual(parseCache(raw, "b", now), {})
    assert.deepStrictEqual(parseCache("{", "a", now), {})
  })
})

describe("分批讀取", () => {
  const keys = Array.from({ length: 40 }, (_, i) => `k-${i}`)

  async function run(read: (key: string) => number | null, cancelAfterSleeps = Infinity) {
    const batches: string[][] = [[]]
    const results = new Map<string, number | null>()
    let sleeps = 0
    await runQueue(keys, {
      read: async (key) => {
        batches[batches.length - 1].push(key)
        return read(key)
      },
      sleep: async (ms) => {
        assert.strictEqual(ms, BATCH_WINDOW_MS)
        sleeps++
        batches.push([])
      },
      onResult: (key, value) => results.set(key, value),
      cancelled: () => sleeps >= cancelAfterSleeps,
    })
    return { batches, results }
  }

  test("每個時間窗最多一批，順序不變", async () => {
    const { batches, results } = await run(() => 1)
    assert.deepStrictEqual(
      batches.map((b) => b.length),
      [BATCH_SIZE, BATCH_SIZE, 40 - 2 * BATCH_SIZE],
    )
    assert.deepStrictEqual(batches.flat(), keys)
    assert.strictEqual(results.size, 40)
  })

  test("失敗的下一個時間窗再試一次，仍失敗才是 null", async () => {
    let tries = 0
    const { batches, results } = await run((key) => {
      if (key === "k-0") return ++tries === 1 ? null : 5
      return key === "k-1" ? null : 1
    })
    assert.deepStrictEqual(batches[1].slice(0, 2), ["k-0", "k-1"])
    assert.strictEqual(results.get("k-0"), 5)
    assert.strictEqual(results.get("k-1"), null)
    assert.strictEqual(batches.flat().filter((k) => k === "k-1").length, 2)
  })

  test("離開頁面就停", async () => {
    const { batches } = await run(() => 1, 1)
    assert.strictEqual(batches.flat().length, BATCH_SIZE)
  })
})

test("頁面容器與頁尾連結跟常數一致", () => {
  const page = readFileSync(`content/${STATS_SLUG}.md`, "utf-8")
  assert.ok(page.includes(`class="${STATS_CONTAINER_CLASS}"`))
  assert.ok(readFileSync("quartz.config.yaml", "utf-8").includes(`/${STATS_SLUG}`))
})

describe("圖表文字", () => {
  test("橫軸標籤不重疊、靠邊對齊", () => {
    const days = [0, 7, 14, 21, 28]
    assert.deepStrictEqual(
      axisLabels(30, 30, days).map((l) => l.index),
      [0, 7, 14, 21, 29],
    )
    assert.deepStrictEqual(axisLabels(1, 30, days), [{ index: 0, align: "start" }])
    assert.deepStrictEqual(axisLabels(2, 30, days), [{ index: 1, align: "start" }])
    assert.deepStrictEqual(
      axisLabels(24, 24, [0, 6, 12, 18]).map((l) => [l.index, l.align]),
      [
        [0, "start"],
        [6, "center"],
        [12, "center"],
        [18, "center"],
        [23, "end"],
      ],
    )
    assert.deepStrictEqual(axisLabels(0, 30, days), [])
  })

  test("最高點那行字", () => {
    const item = (value: number | null | undefined) => ({ label: "20 點", value })
    assert.strictEqual(peakText("最多", [item(3), item(1246)]), "最多：20 點，1,246 次")
    assert.strictEqual(peakText("最多", [item(3), item(undefined)]), "讀取中…")
    assert.strictEqual(peakText("最多", [item(0)]), "還沒有資料")
    assert.strictEqual(peakText("最多", [item(null)]), "無法取得")
    assert.strictEqual(peakText("最多", [item(2), item(null)]), "最多：20 點，2 次（部分讀不到）")
  })

  test("書卷：隱藏 0、讀完才排序、其他頁面最後", () => {
    const rows = ["b-01", "b-02", "b-03", "b-04", "b-other"].map((key) => ({ key, name: key }))
    const values: Record<string, number | null> = {
      "b-01": 1,
      "b-02": 0,
      "b-03": 9,
      "b-04": null,
      "b-other": 99,
    }
    const keys = (get: (k: string) => number | null | undefined) =>
      visibleBooks(rows, get).map((r) => r.key)
    assert.deepStrictEqual(
      keys((k) => values[k]),
      ["b-03", "b-01", "b-04", "b-other"],
    )
    assert.deepStrictEqual(
      keys((k) => (k === "b-04" ? undefined : values[k])),
      ["b-01", "b-03", "b-04", "b-other"],
    )
    assert.deepStrictEqual(
      keys(() => 0),
      [],
    )
  })
})

describe("互動網站", () => {
  // 這組固定值和 Bible_interactive_zh 的 tests/visitCount.test.mjs 相同，兩邊的算法跑掉就會不過
  test("固定值：網站代號、台灣日期與時段", () => {
    assert.strictEqual(interactiveKey("創世記/第6章"), "s-dcc9e72a10b8209e")
    assert.strictEqual(interactiveKey("全聖經/亞當到耶穌"), "s-1c03d69ca8804d82")
    assert.strictEqual(interactiveKey("home"), "s-home")
    const keys = (iso: string) => breakdownKeys("index", at(iso), 390).slice(0, 2)
    assert.deepStrictEqual(keys("2026-12-31T15:59:59Z"), ["d-2026-12-31", "h-23"])
    assert.deepStrictEqual(keys("2026-12-31T16:00:00Z"), ["d-2027-01-01", "h-00"])
  })

  test("清單裡的每一站都列出，新增的不必登記", () => {
    const rows = interactiveRows({ sites: [{ key: "新書/新站", title: "新網站" }, {}] })!
    assert.deepStrictEqual(
      rows.map((r) => r.name),
      ["總覽首頁", "新網站"],
    )
    assert.strictEqual(rows[1].key, interactiveKey("新書/新站"))
    assert.strictEqual(interactiveRows(null), null)
    assert.strictEqual(interactiveRows({ sites: "x" }), null)
  })

  test("0 次也列，讀完才排序", () => {
    const rows = ["a", "b", "c"].map((key) => ({ key, name: key }))
    const values: Record<string, number | null> = { a: 0, b: null, c: 5 }
    const keys = (get: (k: string) => number | null | undefined) =>
      sortedRows(rows, get).map((r) => r.key)
    assert.deepStrictEqual(
      keys((k) => values[k]),
      ["c", "a", "b"],
    )
    assert.deepStrictEqual(
      keys((k) => (k === "a" ? undefined : values[k])),
      ["a", "b", "c"],
    )
  })
})
