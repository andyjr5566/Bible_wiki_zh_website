// lib.mjs 的「已知、無害的 Mermaid 錯誤」判斷：純函式、不用瀏覽器，餵假的 exceptionDetails 與假的物件內容。
// 執行：node --test e2e/lib-known-errors.test.mjs（在 plugins/personal-notes 底下）
import { test } from "node:test"
import assert from "node:assert/strict"
import { isKnownMermaidRace, looksLikeMermaidRace, readThrownValue, PICK_VALUE_FN, parseDevToolsPort } from "./lib.mjs"

const SITE = "http://localhost:8795/Bible_wiki_zh_website/static/resource-after-5eb75950.js"
const SCRIPT = "http://localhost:8795/Bible_wiki_zh_website/static/script-11-175bd120.js"
const RACE = "Cannot read properties of null (reading 'firstChild')"

// 仿 CDP Runtime.exceptionThrown 的 exceptionDetails：丟出的是一般物件（Mermaid 錯誤物件的形狀）
const objectDetails = ({ url = SITE, frameUrl = SITE } = {}) => ({
  exceptionId: 1,
  text: "Uncaught (in promise)",
  lineNumber: 0,
  columnNumber: 4833,
  url,
  stackTrace: { callFrames: [{ functionName: "s", url: frameUrl, lineNumber: 0, columnNumber: 4833 }] },
  exception: { type: "object", className: "Object", description: "Object", objectId: "obj-1" },
})

// 內容（readThrownValue 的結果）。換頁／換色競態：hash 是字串 "TypeError"，訊息是 Cannot read properties of null
const raceValue = (msg = RACE) => ({ plain: true, keys: ["str", "message", "hash", "error"], str: msg, message: msg, hash: "TypeError" })
// 語法錯誤：有 str、hash 欄位，但 hash 是解析資訊物件（readThrownValue 會給 hash: null）
const syntaxValue = (msg) => ({ plain: true, keys: ["str", "message", "hash", "error"], str: msg, message: msg, hash: null })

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
    description: `TypeError: ${RACE}\n    at s (resource-after-5eb75950.js:1:4833)`,
    objectId: "obj-2",
  },
}
const typeErrorValue = { plain: false, keys: ["stack", "message"], str: null, message: RACE, hash: null }

test("換頁／換色競態（hash TypeError、Cannot read properties of null、來源在 resource-after）→ 已知、無害", () => {
  assert.equal(looksLikeMermaidRace(objectDetails()), true)
  assert.equal(isKnownMermaidRace(objectDetails(), raceValue()), true)
})

test("只有 message 符合（str 是空的）也算已知", () => {
  const value = { plain: true, keys: ["str", "message", "hash"], str: null, message: RACE, hash: "TypeError" }
  assert.equal(isKnownMermaidRace(objectDetails(), value), true)
})

test("堆疊在 resource-after、來源 url 留空 → 仍算已知（堆疊或來源任一即可）", () => {
  const d = { ...objectDetails({ url: "", frameUrl: SITE }) }
  assert.equal(isKnownMermaidRace(d, raceValue()), true)
})

test("語法錯誤物件（hash 是物件）→ 不算已知，照樣是錯誤", () => {
  const msg = "Parse error on line 2: Expecting 'SEMI', got 'NEWLINE'"
  assert.equal(isKnownMermaidRace(objectDetails(), syntaxValue(msg)), false)
})

test("「No diagram type detected」→ 不算已知（即使 hash 是 TypeError）", () => {
  const msg = "No diagram type detected matching given configuration for text: 創50：25\n約瑟起誓"
  assert.equal(isKnownMermaidRace(objectDetails(), syntaxValue(msg)), false)
  assert.equal(isKnownMermaidRace(objectDetails(), raceValue(msg)), false)
})

test("hash 是 TypeError，但訊息是別的錯誤 → 不算已知", () => {
  assert.equal(isKnownMermaidRace(objectDetails(), raceValue("Maximum call stack size exceeded")), false)
})

test("訊息是 Cannot read properties of undefined（不是 null）→ 不算已知", () => {
  assert.equal(isKnownMermaidRace(objectDetails(), raceValue("Cannot read properties of undefined (reading 'firstChild')")), false)
})

test("訊息只是包含競態字樣、前後還有別的字 → 不算已知（整段比對）", () => {
  assert.equal(isKnownMermaidRace(objectDetails(), raceValue(`Parse error: ${RACE}`)), false)
})

test("一般 TypeError（Error 物件）→ 不算已知", () => {
  assert.equal(looksLikeMermaidRace(typeErrorDetails), false)
  assert.equal(isKnownMermaidRace(typeErrorDetails, typeErrorValue), false)
})

test("一般 TypeError 即使來源在 resource-after、欄位名像 Mermaid，仍不算已知", () => {
  assert.equal(isKnownMermaidRace(typeErrorDetails, { plain: true, keys: ["str", "hash"], str: RACE, message: RACE, hash: "TypeError" }), false)
})

test("物件錯誤但不在 resource-after（來源與堆疊都在別的檔案）→ 不算已知", () => {
  const d = objectDetails({ url: SCRIPT, frameUrl: SCRIPT })
  assert.equal(looksLikeMermaidRace(d), false)
  assert.equal(isKnownMermaidRace(d, raceValue()), false)
})

test("不是「Uncaught (in promise)」→ 不算已知", () => {
  const d = { ...objectDetails(), text: "Uncaught" }
  assert.equal(isKnownMermaidRace(d, raceValue()), false)
})

test("物件沒有 str 或 hash 欄位 → 不算已知", () => {
  assert.equal(isKnownMermaidRace(objectDetails(), { ...raceValue(), keys: ["message", "hash"] }), false)
  assert.equal(isKnownMermaidRace(objectDetails(), { ...raceValue(), keys: ["str", "message"] }), false)
})

test("值不是一般物件（例如 Error 或字串）→ 不算已知", () => {
  assert.equal(isKnownMermaidRace(objectDetails(), { ...raceValue(), plain: false }), false)
})

test("還沒向瀏覽器取得欄位（value 為 null）→ 不算已知，先當成錯誤", () => {
  assert.equal(isKnownMermaidRace(objectDetails(), null), false)
})

test("沒有 objectId（無法再查欄位）→ 不算已知", () => {
  const d = objectDetails()
  delete d.exception.objectId
  assert.equal(looksLikeMermaidRace(d), false)
})

test("readThrownValue 回傳瀏覽器給的值；拿不到就回傳 null", async () => {
  const seen = []
  const send = async (method, params) => {
    seen.push(method, params.objectId)
    return { result: { value: raceValue() } }
  }
  assert.deepEqual(await readThrownValue(send, "obj-1"), raceValue())
  assert.deepEqual(seen, ["Runtime.callFunctionOn", "obj-1"])
  assert.equal(await readThrownValue(async () => ({}), "obj-1"), null)
})

test("換頁當下讀不到值（Cannot find context）→ 不算已知，回傳 unreadable 說明原因", async () => {
  const send = async () => ({ error: { message: "Cannot find context with specified id" } })
  const v = await readThrownValue(send, "obj-1")
  assert.deepEqual(v, { unreadable: "Cannot find context with specified id" })
  assert.equal(isKnownMermaidRace(objectDetails(), v), false)
})

// 換頁時 objectId 讀不到，改用頁面裡 unhandledrejection 當場記下的值；那段函式在頁面外也能照樣執行，這裡驗證它的輸出格式
// 與 isKnownMermaidRace 相容（已知競態 → true；語法錯誤、一般 Error → false）。
const pick = (reason) => new Function(`return (${PICK_VALUE_FN})`)().call(reason)

test("頁面內記錄版（PICK_VALUE_FN）：Mermaid 換頁競態的物件 → 已知", () => {
  const reason = { str: RACE, message: RACE, hash: "TypeError", error: new TypeError(RACE) }
  assert.equal(isKnownMermaidRace(objectDetails(), pick(reason)), true)
})

test("頁面內記錄版：語法錯誤物件（hash 是物件）與一般 Error → 不算已知", () => {
  const syntax = { str: "Parse error on line 1", message: "Parse error on line 1", hash: { line: 1, loc: {} } }
  assert.equal(isKnownMermaidRace(objectDetails(), pick(syntax)), false)
  assert.equal(isKnownMermaidRace(objectDetails(), pick(new TypeError(RACE))), false)
})

test("parseDevToolsPort：完整的兩行檔案才採用；寫到一半（只有一行、第二行不是路徑）→ null", () => {
  assert.equal(parseDevToolsPort("41234\n/devtools/browser/abc-def"), 41234)
  assert.equal(parseDevToolsPort("41234\r\n/devtools/browser/abc"), 41234)
  assert.equal(parseDevToolsPort("412"), null)
  assert.equal(parseDevToolsPort("412\n"), null)
  assert.equal(parseDevToolsPort("412\ndevtools"), null)
  assert.equal(parseDevToolsPort("4x2\n/devtools/browser/a"), null)
  assert.equal(parseDevToolsPort(""), null)
})
