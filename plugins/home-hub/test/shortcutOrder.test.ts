import { describe, expect, it } from "vitest"
import { applyShortcutRows, shortcutRows, shortcutRowsFor, SHORTCUTS_ATTR } from "../src/lib/shortcutOrder"

describe("shortcut row reservation", () => {
  it("counts the desktop three-column and mobile two-column layouts separately", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 9].map((n) => shortcutRows(n, false))).toEqual([0, 1, 1, 1, 2, 2, 2, 2])
    expect([0, 1, 2, 3, 4, 6].map((n) => shortcutRows(n, true))).toEqual([0, 1, 1, 2, 2, 2])
  })

  it("safely applies a string attribute from the saved summary", () => {
    const root = { value: "", setAttribute(_name: string, value: string) { this.value = value } }
    const items = Array.from({ length: 6 }, (_, i) => ({ k: "v" as const, label: `經文 ${i}`, href: `book/chapter-${i}` }))
    expect(shortcutRowsFor(items, false)).toBe(2)
    expect(applyShortcutRows(root, true, { getItem: () => JSON.stringify(items) })).toBe(2)
    expect(root).toMatchObject({ value: "2" })
    expect(SHORTCUTS_ATTR).toBe("data-bwz-shortcuts")
  })
})
