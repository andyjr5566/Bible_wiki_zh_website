import assert from "node:assert/strict"
import test from "node:test"
import { parseShortcuts, serializeShortcuts, SHORTCUT_LIMIT, type ShortcutItem } from "./shortcutSummary"

const item = (n: number): ShortcutItem => ({ k: n % 2 ? "n" : "v", label: `捷徑 ${n}`, href: `folder/page-${n}${n === 0 ? "#v13" : ""}` })

test("shortcut summary round-trips valid items and keeps at most six", () => {
  const serialized = serializeShortcuts(Array.from({ length: 8 }, (_, i) => item(i)))
  assert.equal(parseShortcuts(serialized).length, SHORTCUT_LIMIT)
  assert.deepEqual(parseShortcuts(serialized)[0], item(0))
})

test("shortcut summary safely skips malformed fields and non-local paths", () => {
  const raw = JSON.stringify([
    item(0),
    { k: "x", label: "錯誤種類", href: "folder/page" },
    { k: "n", label: "外站", href: "https://example.com" },
    { k: "v", label: "腳本網址", href: "javascript:alert(1)" },
    { k: "v", label: "上層", href: "../secret" },
    { k: "v", label: "", href: "folder/page" },
  ])
  assert.deepEqual(parseShortcuts(raw), [item(0)])
  assert.deepEqual(parseShortcuts("not json"), [])
  assert.deepEqual(parseShortcuts(null), [])
})
