import test, { describe } from "node:test"
import assert from "node:assert"
import {
  EMPTY_SAMPLE,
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
} from "./visitCounter"

const NOW = 1_800_000_000_000

describe("pageKey", () => {
  test("穩定、符合 FNV-1a 64 的已知值", () => {
    assert.strictEqual(pageKey(""), "p-cbf29ce484222325")
    assert.strictEqual(pageKey("a"), "p-af63dc4c8601ec8c")
    assert.strictEqual(pageKey("02-出埃及記/第12章"), pageKey("02-出埃及記/第12章"))
  })

  test("中文 slug 不撞號，字元符合 Abacus 限制", () => {
    const slugs = ["index"]
    for (let book = 1; book <= 66; book++) {
      for (let ch = 1; ch <= 150; ch++) slugs.push(`${book}-書卷/第${ch}章`)
    }
    const keys = slugs.map(pageKey)
    assert.strictEqual(new Set(keys).size, slugs.length)
    for (const key of keys) assert.match(key, /^p-[0-9a-f]{16}$/)
  })
})

describe("namespaceFor", () => {
  test("正式站、本機、其他網域", () => {
    const host = "andyjr5566.github.io"
    assert.strictEqual(namespaceFor(host, "/Bible_wiki_zh_website/index"), "bwzh-7q3k9x")
    assert.strictEqual(namespaceFor(host, "/Bible_wiki_zh_website"), "bwzh-7q3k9x")
    assert.strictEqual(namespaceFor(host, "/Bible_wiki_zh_website_fork/"), null)
    assert.strictEqual(namespaceFor(host, "/other"), null)
    assert.strictEqual(namespaceFor("localhost", "/"), "bwzh-7q3k9x-test")
    assert.strictEqual(namespaceFor("127.0.0.1", "/x"), "bwzh-7q3k9x-test")
    assert.strictEqual(namespaceFor("example.vercel.app", "/Bible_wiki_zh_website/"), null)
  })
})

describe("今天算過的頁", () => {
  test("同一天保留，換日清空", () => {
    const raw = JSON.stringify({ date: "2026-12-27", pages: ["p-1"] })
    assert.deepStrictEqual(parseViewsState(raw, "2026-12-27").pages, ["p-1"])
    assert.deepStrictEqual(parseViewsState(raw, "2026-12-28"), { date: "2026-12-28", pages: [] })
  })

  test("壞掉的內容當作空白", () => {
    for (const raw of [null, "", "{", "null", "3", '{"date":"2026-12-27","pages":"x"}']) {
      assert.deepStrictEqual(parseViewsState(raw, "2026-12-27").pages, [])
    }
  })

  test("加入不重複；日期用本地時間", () => {
    const state = addPages({ date: "d", pages: ["a"] }, ["a", "b"])
    assert.deepStrictEqual(state.pages, ["a", "b"])
    assert.strictEqual(localDate(new Date(2026, 0, 5, 23, 59)), "2026-01-05")
  })

  test("回應格式", () => {
    assert.strictEqual(parseValue({ value: 3 }), 3)
    assert.strictEqual(parseValue({ value: "3" }), null)
    assert.strictEqual(parseValue(null), null)
  })
})

describe("在線人數", () => {
  const prev = { t: NOW, v: 100 }

  test("穩定的 n 個瀏覽器，換算成 60 秒", () => {
    assert.strictEqual(estimateOnline(prev, { t: NOW + 60_000, v: 105 }), 5)
    assert.strictEqual(estimateOnline(prev, { t: NOW + 120_000, v: 110 }), 5)
    assert.strictEqual(estimateOnline(prev, { t: NOW + 140_000, v: 101 }), 1)
  })

  test("間隔超出範圍、計數器歸零、時間倒退都不估", () => {
    assert.strictEqual(estimateOnline(prev, { t: NOW + 44_000, v: 105 }), null)
    assert.strictEqual(estimateOnline(prev, { t: NOW + 151_000, v: 105 }), null)
    assert.strictEqual(estimateOnline(prev, { t: NOW + 60_000, v: 1 }), null)
    assert.strictEqual(estimateOnline(prev, { t: NOW + 60_000, v: 100 }), null)
    assert.strictEqual(estimateOnline(prev, { t: NOW - 60_000, v: 105 }), null)
  })

  test("壞掉或來自未來的紀錄丟掉", () => {
    assert.deepStrictEqual(parseOnlineSample("{", NOW), EMPTY_SAMPLE)
    assert.deepStrictEqual(parseOnlineSample(null, NOW), EMPTY_SAMPLE)
    const future = JSON.stringify({ t: NOW + 600_000, v: 1, online: 3 })
    assert.deepStrictEqual(parseOnlineSample(future, NOW), EMPTY_SAMPLE)
  })

  test("60 秒內不重送，包含別的分頁佔位或送失敗", () => {
    const sample = { ...EMPTY_SAMPLE, claim: NOW }
    assert.strictEqual(shouldBeat(sample, NOW + 30_000), false)
    assert.strictEqual(shouldBeat(sample, NOW + 58_000), true)
    assert.strictEqual(shouldBeat(EMPTY_SAMPLE, NOW), true)
  })

  test("只顯示新鮮且至少 2 人", () => {
    const sample = { t: NOW, v: 1, online: 2, claim: NOW }
    assert.strictEqual(visibleOnline(sample, NOW + 60_000), 2)
    assert.strictEqual(visibleOnline(sample, NOW + 150_000), null)
    assert.strictEqual(visibleOnline({ ...sample, online: 1 }, NOW), null)
  })
})

describe("composeLine", () => {
  test("完整、省略與整行不顯示", () => {
    assert.strictEqual(
      composeLine(328, 12540, 3),
      "本頁瀏覽 328 次 · 全站瀏覽 12,540 次 · 約 3 人在線",
    )
    assert.strictEqual(composeLine(328, null, null), "本頁瀏覽 328 次")
    assert.strictEqual(composeLine(null, 5, 1), "全站瀏覽 5 次")
    assert.strictEqual(composeLine(null, 5, 2), "全站瀏覽 5 次 · 約 2 人在線")
    assert.strictEqual(composeLine(null, null, 9), null)
  })
})
