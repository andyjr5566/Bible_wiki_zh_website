// lib.mjs 的「已知、無害的 Mermaid 錯誤」判斷：純函式、不用瀏覽器，餵假的 exceptionDetails。
// 執行：node --test e2e/lib-known-errors.test.mjs（在 plugins/personal-notes 底下）
import { test } from "node:test"
import assert from "node:assert/strict"
import { isKnownMermaidRace, looksLikeMermaidRace } from "./lib.mjs"

const SITE = "http://localhost:8795/Bible_wiki_zh_website/static/resource-after-5eb75950.js"
const SCRIPT = "http://localhost:8795/Bible_wiki_zh_website/static/script-11-175bd120.js"

// 仿 CDP Runtime.exceptionThrown 的 exceptionDetails：丟出的是 Mermaid 錯誤物件（一般物件，有 str／message／hash／error）
const mermaidDetails = ({ url = SITE, str = "Cannot read properties of null (reading 'firstChild')" } = {}) => ({
  exceptionId: 1,
  text: "Uncaught (in promise)",
  lineNumber: 0,
  columnNumber: 4833,
  url,
  stackTrace: { callFrames: [{ functionName: "s", url, lineNumber: 0, columnNumber: 4833 }] },
  exception: { type: "object", className: "Object", description: "Object", objectId: "obj-1", str },
})
const mermaidValue = { plain: true, keys: ["str", "message", "hash", "error"] }

// 一般的 TypeError（Error 物件）
const typeErrorDetails = {
  exceptionId: 2,
  text: "Uncaught (in promise)",
  lineNumber: 0,
  columnNumber: 10,
  url: SITE,
  stackTrace: { callFrames: [{ functionName: "s", url: SITE, lineNumber: 0, columnNumber: 10 }] },
  exception: {
    type: "object",
    subtype: "error",
    className: "TypeError",
    description: "TypeError: Cannot read properties of null (reading 'firstChild')\n    at s (resource-after-5eb75950.js:1:4833)",
    objectId: "obj-2",
  },
}
const typeErrorValue = { plain: false, keys: ["stack", "message"] }

test("Mermaid 的物件錯誤（str／hash、來源在 resource-after）→ 已知、無害", () => {
  assert.equal(looksLikeMermaidRace(mermaidDetails()), true)
  assert.equal(isKnownMermaidRace(mermaidDetails(), mermaidValue), true)
})

test("Mermaid「No diagram type detected」的物件錯誤也算已知", () => {
  const d = mermaidDetails({ str: "No diagram type detected matching given configuration for text: 創50：25\n約瑟起誓" })
  assert.equal(isKnownMermaidRace(d, mermaidValue), true)
})

test("一般 TypeError（Error 物件）→ 不算已知", () => {
  assert.equal(looksLikeMermaidRace(typeErrorDetails), false)
  assert.equal(isKnownMermaidRace(typeErrorDetails, typeErrorValue), false)
})

test("一般 TypeError 即使來源在 resource-after，仍不算已知", () => {
  assert.equal(isKnownMermaidRace(typeErrorDetails, { plain: true, keys: ["str", "hash"] }), false)
})

test("物件錯誤但不在 resource-after（來源與堆疊都在別的檔案）→ 不算已知", () => {
  const d = mermaidDetails({ url: SCRIPT })
  assert.equal(looksLikeMermaidRace(d), false)
  assert.equal(isKnownMermaidRace(d, mermaidValue), false)
})

test("來源 url 留空、只有堆疊在 resource-after → 仍算已知（堆疊或來源任一即可）", () => {
  const d = { ...mermaidDetails({ url: SCRIPT }), url: "" }
  d.stackTrace = { callFrames: [{ functionName: "s", url: SITE, lineNumber: 0, columnNumber: 4833 }] }
  assert.equal(isKnownMermaidRace(d, mermaidValue), true)
})

test("不是「Uncaught (in promise)」→ 不算已知", () => {
  const d = { ...mermaidDetails(), text: "Uncaught" }
  assert.equal(isKnownMermaidRace(d, mermaidValue), false)
})

test("物件沒有 str 或 hash 欄位 → 不算已知", () => {
  assert.equal(isKnownMermaidRace(mermaidDetails(), { plain: true, keys: ["message", "hash"] }), false)
  assert.equal(isKnownMermaidRace(mermaidDetails(), { plain: true, keys: ["str", "message"] }), false)
})

test("值不是一般物件（例如 Error 或字串）→ 不算已知", () => {
  assert.equal(isKnownMermaidRace(mermaidDetails(), { plain: false, keys: ["str", "hash"] }), false)
})

test("還沒向瀏覽器取得欄位（value 為 null）→ 不算已知，先當成錯誤", () => {
  assert.equal(isKnownMermaidRace(mermaidDetails(), null), false)
})

test("沒有 objectId（無法再查欄位）→ 不算已知", () => {
  const d = mermaidDetails()
  delete d.exception.objectId
  assert.equal(looksLikeMermaidRace(d), false)
})
