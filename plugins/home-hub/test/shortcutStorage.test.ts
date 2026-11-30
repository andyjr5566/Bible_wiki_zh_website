import { describe, expect, it } from "vitest"
import { SHORTCUT_STORAGE_KEY } from "../../../quartz/util/shortcutSummary"
import { loadShortcuts } from "../src/lib/shortcutStorage"

describe("shortcutStorage", () => {
  it("reads the common summary key and treats missing, malformed, and blocked storage as empty", () => {
    const item = { k: "v" as const, label: "出埃及記 12:13", href: "02-出埃及記/第12章#v13" }
    expect(loadShortcuts({ getItem: (key) => key === SHORTCUT_STORAGE_KEY ? JSON.stringify([item]) : null })).toEqual([item])
    expect(loadShortcuts({ getItem: () => "bad" })).toEqual([])
    expect(loadShortcuts({ getItem: () => { throw new Error("blocked") } })).toEqual([])
    expect(loadShortcuts(null)).toEqual([])
  })
})
