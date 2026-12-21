import assert from "node:assert/strict"
import test from "node:test"
import { parseFingerprint } from "./parseFingerprint"

const slugs = ["a/甲", "乙"]
const raw = "---\ntitle: 甲\naliases:\n  - 別名\nalias: [另一個]\npermalink: /甲\n---\n正文"
const files = new Map([["a/甲.md", raw], ["乙.md", "[[甲]]"]])
const initial = parseFingerprint(slugs, files)

test("fingerprint is independent of input order", () => {
  assert.equal(parseFingerprint([...slugs].reverse(), new Map([...files].reverse())), initial)
})

test("adding, deleting or moving a slug changes the fingerprint", () => {
  assert.notEqual(parseFingerprint([...slugs, "丙"], files), initial)
  assert.notEqual(parseFingerprint(["乙"], files), initial)
  assert.notEqual(parseFingerprint(["b/甲", "乙"], files), initial)
})

test("changes to aliases, alias and permalink change the fingerprint", () => {
  for (const edited of [
    raw.replace("  - 別名", "  - 新別名"),
    raw.replace("[另一個]", "[新名稱]"),
    raw.replace("/甲", "/新路徑"),
    raw.replace("  - 別名", "- 別名"),
  ]) {
    assert.notEqual(parseFingerprint(slugs, new Map(files).set("a/甲.md", edited)), initial)
  }
})

test("body and unrelated frontmatter changes preserve the fingerprint", () => {
  const edited = raw.replace("正文", "新正文\naliases: fake").replace("title: 甲", "title: 新標題")
  assert.equal(parseFingerprint(slugs, new Map(files).set("a/甲.md", edited)), initial)
  assert.equal(
    parseFingerprint(slugs, new Map(files).set("乙.md", "---\n---\n正文\naliases: fake\n---")),
    initial,
  )
})

test("CRLF and LF have the same fingerprint", () => {
  assert.equal(parseFingerprint(slugs, new Map(files).set("a/甲.md", raw.replace(/\n/g, "\r\n"))), initial)
})
