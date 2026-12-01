// 共用的 headless Chrome（CDP）檢查工具。只被 e2e/*.mjs 匯入，本身不執行任何檢查。
//
// 每支檢查腳本的寫法：
//   import { startBrowser, sleep, ch1, setVal, clickText, selectIn, toolbarButtons } from "./lib.mjs"
//   const s = await startBrowser({ root, profile, width, height, mobile, incognito, shotDir })
//   const { send, ev, check, go, errors, settledErrors, finish } = s
//   ...只寫這支腳本自己的步驟...
//   check("沒有 JavaScript 例外", (await settledErrors()).length === 0)  // 讀錯誤前一定要先 await settledErrors()
//   finish()
//
// 環境變數 CHROME_PATH 可指定 chrome.exe（預設 C:/Program Files/Google/Chrome/Application/chrome.exe）。
// 環境變數 CHROME_FLAGS（空白分隔）會附加到 Chrome 旗標後面，例如 CI 用 "--no-sandbox --disable-dev-shm-usage"。
// 已知、無害的錯誤（Mermaid 連續換頁時的未處理 promise）不算失敗，finish() 時印一行提醒（見下方 isKnownMermaidRace）。
// 卡住的 CDP 指令會在 CDP_TIMEOUT_MS 後印出是哪一步、關掉自己開的 Chrome、以 1 結束（不會一直掛著）。

import { spawn } from "node:child_process"
import { readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

export const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe"
// 額外的 Chrome 旗標（空白分隔；沒設定就是空陣列，不影響既有腳本）
export const EXTRA_FLAGS = (process.env.CHROME_FLAGS || "").split(/\s+/).filter(Boolean)
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 單一 CDP 指令最久等這麼久（正常的檢查每個指令都在幾百毫秒內回應，所以不會變慢）
export const CDP_TIMEOUT_MS = 60000
// 這支腳本啟動的 Chrome 程序；卡住或連不上時要一起關掉
const launched = new Set()
// 印出原因、關掉自己啟動的 Chrome、以 1 結束
function fatal(msg) {
  console.error(`\n[e2e] ${msg}`)
  for (const p of launched) p.kill()
  process.exit(1)
}
// 卡住時印出是哪一步：有程式碼（Runtime.evaluate／callFunctionOn）或網址（Page.navigate）就附上開頭
const whatOf = (params) => {
  const code = params.expression ?? params.functionDeclaration ?? params.url
  return typeof code === "string" ? `（${code.replace(/\s+/g, " ").slice(0, 80)}…）` : ""
}

// 第 1 章的站內路徑（已 encodeURI；使用時接在 root 後面）
export const ch1 = "/" + encodeURI("01-創世記/第1章")

// 在輸入框填值並觸發 input 事件（游標放到文字最後）
export const setVal = (sel, v) => `(() => { const el = document.querySelector(${JSON.stringify(sel)}); el.focus(); el.value = ${JSON.stringify(v)}; el.setSelectionRange(el.value.length, el.value.length); el.dispatchEvent(new Event('input', { bubbles: true })) })()`

// 點擊範圍內文字符合的按鈕
export const clickText = (scope, text) => `[...document.querySelectorAll(${JSON.stringify(scope)})].find(b => b.textContent.trim() === ${JSON.stringify(text)} || b.textContent.includes(${JSON.stringify(text)}))?.click()`

// 選取某一節裡的某段文字（或跨節）
export const selectIn = (v1, text1, v2 = null, text2 = null) => `(() => {
  const nodeWith = (li, t) => { const w = document.createTreeWalker(li, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { const i = n.data.indexOf(t); if (i >= 0) return [n, i] } return null }
  const a = nodeWith(document.querySelector('li[data-v="${v1}"]'), ${JSON.stringify(text1)})
  const b = ${v2 ? `nodeWith(document.querySelector('li[data-v="${v2}"]'), ${JSON.stringify(text2)})` : "a"}
  const r = document.createRange(); r.setStart(a[0], a[1]); r.setEnd(b[0], b[1] + ${JSON.stringify(text2 ?? text1)}.length)
  const s = getSelection(); s.removeAllRanges(); s.addRange(r); return s.toString()
})()`

// 目前看得到的選取工具列按鈕文字
export const toolbarButtons = `[...document.querySelectorAll('.bwz-h-toolbar:not([hidden]) button')].map(b => b.textContent)`

// 開一條 CDP WebSocket。onEvent 接收沒有 id 的事件（有 method 的訊息）。
// 每個指令都有逾時（CDP_TIMEOUT_MS）：除錯埠連不上或 Chrome 不回應時，印出卡在哪一步後結束，不會一直掛著。
function connect(url, onEvent) {
  const sock = new WebSocket(url)
  const pending = new Map() // id -> { res, timer }
  let seq = 0
  let opened = false
  sock.onmessage = (e) => {
    const m = JSON.parse(e.data)
    if (m.id && pending.has(m.id)) {
      const { res, timer } = pending.get(m.id)
      clearTimeout(timer)
      pending.delete(m.id)
      res(m.error ? { error: m.error } : m.result) // 指令失敗時回 { error }（原本是 undefined），讓呼叫端能印出原因
    } else if (m.method) onEvent(m)
  }
  // 連線關掉（例如 Browser.close 之後）時，剩下的指令不再計時：照舊不回應，不會被誤判成卡住
  sock.onclose = () => { for (const { timer } of pending.values()) clearTimeout(timer) }
  return {
    ready: new Promise((r) => {
      sock.onopen = () => { opened = true; r() }
      sock.onerror = () => { if (!opened) fatal(`連不上 Chrome 的除錯埠：${url}`) }
    }),
    // sessionId（選填）：送給用 Target.attachToTarget（flatten）接上的其他目標，例如 Service Worker
    send: (method, params = {}, sessionId) => new Promise((res) => {
      const id = ++seq
      const timer = setTimeout(() => fatal(`CDP 指令 ${CDP_TIMEOUT_MS / 1000} 秒沒有回應：${method}${whatOf(params)}`), CDP_TIMEOUT_MS)
      pending.set(id, { res, timer })
      sock.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }))
    }),
    close: () => sock.close(),
  }
}

// ---------- 已知、無害的錯誤：Mermaid 連續換頁時的未處理 promise ----------
// 上游 Mermaid 外掛在「很快連續換頁或連按深淺色」時，會在背景丟出一個無害的未處理 promise（圖最後都會畫好）。
// 這段程式是上游外掛、網站不改，所以讓檢查認得它：記成已知警告、不算失敗；其他錯誤照樣算失敗。
// 下面四個條件要**同時**符合才算（缺一就是真的錯誤）：
//   1. 是未處理的 promise：exceptionDetails.text 是 "Uncaught (in promise)"
//   2. 丟出的值是一般物件、不是 Error：CDP 給 type "object"、沒有 subtype "error"、description 是 "Object"
//      （Error 的 description 是「TypeError: …」這種文字，所以用 description 就分得出來）
//   3. 值是「換頁／換色競態」的那一種：hash 是 "TypeError"，而且訊息（str 或 message）是
//      Cannot read properties of null (reading '…')。Mermaid 的真正語法錯誤也有 str、hash 欄位，
//      但 hash 是物件、訊息是 Parse error／No diagram type detected 之類，所以一律不算（見 isKnownMermaidRace）
//   4. 來源或堆疊在網站打包的 resource-after-*.js（Mermaid 那段程式在這裡）
// 為什麼第 3 步要另外問：CDP 的 exceptionThrown 只給 description: "Object"，看不到物件裡的欄位，
// 必須用 exception.objectId 呼叫 Runtime.callFunctionOn 取得（非同步）。
// 所以 1、2、4 在事件到達時就同步判斷；只有需要看欄位時才非同步查。查完之前，這個例外先算成錯誤，
// 確定是已知的才移除（見 startBrowser 的 exceptionThrown 處理），所以時機不對只會多報失敗，不會漏掉真的錯誤。
const MERMAID_RACE_TEXT = "Uncaught (in promise)"
const RESOURCE_AFTER = /\/resource-after-[^/?#]*\.js(?:[?#]|$)/

// 條件 1、2、4（只看 exceptionDetails 本身）
export function looksLikeMermaidRace(d) {
  if (!d || d.text !== MERMAID_RACE_TEXT) return false
  const ex = d.exception
  if (!ex?.objectId || ex.type !== "object" || ex.subtype === "error" || ex.description !== "Object") return false
  return [d.url, ...(d.stackTrace?.callFrames ?? []).map((f) => f.url)].some((u) => RESOURCE_AFTER.test(u ?? ""))
}

// 「換頁／換色競態」的訊息：Cannot read properties of null (reading '…')（整段比對，不是只比對開頭）
const RACE_MESSAGE = /^Cannot read properties of null \(reading '[^']+'\)$/

// 全部四個條件。value 是 readThrownValue 的結果（沒有就是 null，回傳 false）。
// 語法錯誤（hash 是物件、或訊息是 Parse error／No diagram type detected）不會通過這裡。
export function isKnownMermaidRace(d, value) {
  if (!looksLikeMermaidRace(d) || !value || value.plain !== true || !Array.isArray(value.keys)) return false
  if (!value.keys.includes("str") || !value.keys.includes("hash")) return false
  if (value.hash !== "TypeError") return false
  return [value.str, value.message].some((m) => typeof m === "string" && RACE_MESSAGE.test(m))
}

// 取出丟出的值的原始資料（在頁面裡執行：objectId 版與下面的 unhandledrejection 記錄版共用同一段，格式才會一樣）
export const PICK_VALUE_FN = "function () { const str = (k) => (typeof this[k] === 'string' ? this[k] : null); return { plain: Object.prototype.toString.call(this) === '[object Object]' && !(this instanceof Error), keys: Object.getOwnPropertyNames(this), str: str('str'), message: str('message'), hash: str('hash'), dump: (() => { try { return JSON.stringify(this, Object.getOwnPropertyNames(this)).slice(0, 600) } catch { return String(this).slice(0, 600) } })() } }"

// 在每個新文件載入前裝一個 unhandledrejection 監聽，把被拒絕的值當場（同步）記到 console。
// 為什麼需要：Mermaid 競態常發生在「換頁的當下」，等 CDP 的 exceptionThrown 到達再用 objectId 回頭讀，
// 頁面的執行環境已被換掉，會得到 "Cannot find context with specified id"（讀不到值，就無法確認是不是已知競態）。
// 這裡在事件當下就把值讀好、經 Runtime.consoleAPICalled 送出，換頁也來得及。
const REJECTION_MARK = "__bwz_e2e_rejection__"
const REJECTION_HOOK = `window.addEventListener('unhandledrejection', (e) => { try { const r = e.reason; const v = r !== null && typeof r === 'object' ? (${PICK_VALUE_FN}).call(r) : null; console.debug('${REJECTION_MARK}' + JSON.stringify(v)) } catch (_) { console.debug('${REJECTION_MARK}null') } })`

// 條件 3：用 objectId 向瀏覽器要丟出的物件內容。只回傳原始值（plain、欄位名、hash 與訊息的字串值）；
// hash 不是字串（例如語法錯誤的解析資訊物件）就回傳 null，判斷時就不會通過。
export async function readThrownValue(send, objectId) {
  const r = await send("Runtime.callFunctionOn", {
    objectId,
    functionDeclaration: PICK_VALUE_FN,
    returnByValue: true,
  })
  return r?.result?.value ?? (r?.error ? { unreadable: r.error.message } : null)
}

// Chrome 把實際的除錯埠寫在 profile 資料夾的 DevToolsActivePort 檔（第一行是埠號）。
// 檔案是兩行：第一行埠號、第二行以 / 開頭的瀏覽器路徑。只有「至少兩行且第二行以 / 開頭」才採用，
// 避免讀到寫到一半的檔案（例如第一行還沒寫完，會把不完整的數字當成埠號）。
// 檔案還沒寫好、或內容不合時回傳 null，呼叫端會在等待迴圈裡再試。
export const parseDevToolsPort = (text) => {
  const lines = text.split(/\r?\n/)
  if (lines.length < 2 || !lines[1].trim().startsWith("/")) return null
  const first = lines[0].trim()
  const n = /^\d+$/.test(first) ? Number(first) : NaN
  return Number.isInteger(n) && n > 0 ? n : null
}
const readDevToolsPort = (profile) => {
  try {
    return parseDevToolsPort(readFileSync(join(profile, "DevToolsActivePort"), "utf8"))
  } catch {
    return null
  }
}

// 啟動 headless Chrome（除錯埠由 Chrome 自己挑空閒的）並連上第一個分頁。
//   root        站台根網址，例如 http://localhost:8090/Bible_wiki_zh_website（結尾不加 /）
//   profile     Chrome user-data-dir
//   width/height 視窗與視埠大小（預設 1280x900）
//   mobile      true 時用 2 倍像素、觸控、行動版模擬（手機檢查用）
//   incognito   預設 true（--incognito）；mobilecheck 關掉
//   shotDir     截圖資料夾（shot 用）；沒有給就不存圖
//   userAgent   選填，覆寫 User-Agent
//   detailMax   check 的說明文字最多印幾個字（預設 220）
export async function startBrowser({ root, profile, width = 1280, height = 900, mobile = false, incognito = true, shotDir = null, userAgent = null, detailMax = 220 } = {}) {
  // 不再自己隨機選埠：並行跑好幾支檢查時，隨機埠會撞號，後啟動的 Chrome 開不了埠，
  // 檢查就會連到「別人的」Chrome 分頁，造成錯頁、卡住等假失敗。改由 Chrome 挑空閒的埠（=0），
  // 再從 DevToolsActivePort 讀出來。先刪掉舊檔：重用 profile 時不能讀到上一次的埠。
  rmSync(join(profile, "DevToolsActivePort"), { force: true })
  const flags = ["--headless=new", ...(incognito ? ["--incognito"] : []), `--window-size=${width},${height}`, "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", ...EXTRA_FLAGS, "about:blank"]
  const proc = spawn(CHROME, flags, { stdio: "ignore" })
  launched.add(proc)
  proc.on("exit", () => launched.delete(proc))
  // 路徑錯誤或沒有執行權限時，spawn 會丟出 error 事件；不接的話只會看到一長串看不懂的堆疊
  proc.on("error", (err) => {
    console.error(`無法啟動 Chrome：${CHROME}（${err.code ?? err.message}）。請確認路徑，或用環境變數 CHROME_PATH 指定 Chrome 的執行檔。`)
    process.exit(1)
  })

  // 等 Chrome 寫好 DevToolsActivePort、再用那個埠找到第一個分頁；哪一步還沒好就每 200 毫秒重試（約 15 秒）
  const t0 = Date.now()
  let port = null
  let lastPort = null // 只用在失敗訊息（連線失敗時 port 會重設為 null 以便重讀檔案）
  let pageWs
  for (let i = 0; i < 75 && !pageWs; i++) {
    if (port == null) port = readDevToolsPort(profile)
    if (port != null) {
      // 每次最久等 3 秒，避免除錯埠沒回應時整個迴圈卡住
      try { pageWs = (await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(3000) })).json()).find((t) => t.type === "page")?.webSocketDebuggerUrl } catch { lastPort = port; port = null }
    }
    if (!pageWs) await sleep(200)
  }
  if (!pageWs) {
    const waited = Math.round((Date.now() - t0) / 1000)
    const why = port == null && lastPort == null ? `${join(profile, "DevToolsActivePort")} 一直沒有寫出來` : `除錯埠 ${port ?? lastPort} 上找不到分頁`
    fatal(`Chrome 沒有開啟分頁：profile「${profile}」，等了 ${waited} 秒（${why}）`)
  }

  // 事件分派：on(method, fn) 訂閱 CDP 事件
  const listeners = new Map()
  const on = (method, fn) => listeners.set(method, [...(listeners.get(method) ?? []), fn])
  const page = connect(pageWs, (m) => { for (const fn of listeners.get(m.method) ?? []) fn(m) })
  const extra = []
  await page.ready

  // errors：真的錯誤（會讓 check 失敗，各腳本直接讀 s.errors，所以一定是字串陣列）；
  // knownWarnings：已知、無害（只在結束時印一行）。
  // entries 與 errors 一一對應（同樣的位置、同時增刪）。每一筆例外都有自己的物件，
  // 判斷為已知時用物件找到「自己那一筆」再移除，不會誤刪別的同名（例如也叫 "Object"）真錯誤。
  const errors = []
  const entries = []
  const knownWarnings = []
  const pendingChecks = [] // 還在判斷的例外（settledErrors／finish 會等它們）
  // unhandledrejection 記錄（依發生順序），與 "Uncaught (in promise)" 的 exceptionThrown 依序一一對應（ticket）
  const rejectionLog = []
  let rejectionTickets = 0
  on("Runtime.consoleAPICalled", (m) => {
    const a = m.params.args?.[0]?.value
    if (typeof a !== "string" || !a.startsWith(REJECTION_MARK)) return
    try { rejectionLog.push(JSON.parse(a.slice(REJECTION_MARK.length))) } catch { rejectionLog.push(null) }
  })
  // 先讀 objectId；讀不到（頁面已換）就改用對應的 unhandledrejection 記錄（最多等 1 秒）
  const readValue = async (d, ticket) => {
    let value = d.exception?.objectId ? await readThrownValue(page.send, d.exception.objectId).catch(() => null) : null
    if (value?.plain === true) return value
    for (let i = 0; i < 20 && ticket != null && rejectionLog.length <= ticket; i++) await sleep(50)
    return (ticket != null ? rejectionLog[ticket] : null) ?? value
  }
  on("Runtime.exceptionThrown", (m) => {
    const d = m.params.exceptionDetails
    const text = d.exception?.description ?? d.text
    // 先當成錯誤記下；只有確定是已知的 Mermaid 競態才移除（見上方 isKnownMermaidRace 的說明）
    const entry = { text }
    entries.push(entry)
    errors.push(text)
    // 沒被認出來的例外：把完整內容（類型、訊息、丟出的值、堆疊、來源檔與行號）印到 stderr，讓偶發失敗留下線索
    // （只有在判定「不是已知競態」時才印；已知的不印，避免洗版）。
    const describeUnknown = (value) =>
      console.error("[未認出的例外] " + JSON.stringify({
        text: d.text, description: d.exception?.description, type: d.exception?.type, subtype: d.exception?.subtype,
        url: d.url, line: d.lineNumber, col: d.columnNumber,
        stack: (d.stackTrace?.callFrames ?? []).slice(0, 6).map((f) => `${f.functionName || "(匿名)"} ${f.url}:${f.lineNumber}:${f.columnNumber}`),
        value,
      }))
    const ticket = d.text === MERMAID_RACE_TEXT ? rejectionTickets++ : null
    if (!looksLikeMermaidRace(d)) {
      pendingChecks.push(readValue(d, ticket).then(describeUnknown, () => describeUnknown(null)))
      return
    }
    pendingChecks.push(readValue(d, ticket).then((value) => {
      if (!isKnownMermaidRace(d, value)) return describeUnknown(value)
      const i = entries.indexOf(entry)
      if (i >= 0) {
        entries.splice(i, 1)
        errors.splice(i, 1)
      }
      knownWarnings.push(text)
    }))
  })
  // 等所有還在判斷的例外判完，再回傳錯誤陣列（讀 errors 之前先 await 這個，才不會把還沒判完的 Mermaid 競態算成失敗）。
  // 等待期間又冒出新的例外也會一起等，直到沒有待判的為止。
  const settledErrors = async () => {
    let n
    do {
      n = pendingChecks.length
      await Promise.allSettled(pendingChecks)
    } while (pendingChecks.length !== n)
    return errors
  }
  const send = page.send
  await send("Page.enable")
  await send("Runtime.enable")
  await send("Page.addScriptToEvaluateOnNewDocument", { source: REJECTION_HOOK })
  await setViewport(width, height, { dpr: mobile ? 2 : 1, mobile, touch: mobile })
  if (userAgent) await send("Emulation.setUserAgentOverride", { userAgent })

  const results = []
  const ev = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }))?.result?.value

  // 印出 PASS/FAIL 一行並記下結果
  const check = (name, ok, detail = "") => {
    results.push(ok)
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail !== "" ? "  — " + String(detail).slice(0, detailMax) : ""}`)
  }

  // 導航到 root + path，等 wait 毫秒
  const go = async (path, wait = 4500) => { await send("Page.navigate", { url: root + path }); await sleep(wait) }

  // 改變視埠（手機中途切換用）。touch 要明確指定。
  async function setViewport(w, h, { dpr = 1, mobile: isMobile = false, touch = false } = {}) {
    await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: dpr, mobile: isMobile })
    if (touch) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 })
  }

  // 截圖成 Buffer（clip 選填）
  const capture = async (clip = null) => {
    const r = await send("Page.captureScreenshot", clip ? { format: "png", clip } : { format: "png" })
    return r?.data ? Buffer.from(r.data, "base64") : null
  }
  // 存到 shotDir/<name>.png（沒有 shotDir 就跳過）
  const shot = async (name) => { if (!shotDir) return; const b = await capture(); if (b) writeFileSync(`${shotDir}/${name}.png`, b) }
  // 存到指定檔案路徑
  const saveShot = async (file, clip = null) => { const b = await capture(clip); if (b) writeFileSync(file, b) }

  // 新增一則筆記：按「新增筆記」、可選地先執行 extra 的 JS、再填內容
  const newNote = async (body, extraJs = "") => {
    await ev(clickText(".bwz-notes button", "新增筆記"))
    await sleep(600)
    if (extraJs) await ev(extraJs)
    await ev(setVal(".bwz-n-card.editing textarea", body))
    await sleep(900)
  }

  // 另外開一條瀏覽器層級（browser target）的 CDP 連線，例如要設定下載行為時使用（port 是上面讀到的實際埠）
  const openBrowserSocket = async () => {
    let v
    try { v = await (await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(5000) })).json() }
    catch (err) { fatal(`讀取 Chrome 的 /json/version 失敗（除錯埠 ${port}）：${err.message}`) }
    const c = connect(v.webSocketDebuggerUrl, () => {})
    await c.ready
    extra.push(c)
    return c
  }

  // 印總結、關掉連線、殺掉 Chrome；有任何一項失敗就以 1 結束。
  // 會先等還在判斷的已知錯誤判完，已知的只印一行提醒，不算失敗。
  const finish = async () => {
    await settledErrors()
    console.log(`\n${results.filter(Boolean).length}/${results.length} 通過`)
    if (knownWarnings.length) console.log(`已知、無害：Mermaid 連續換頁時的未處理 promise（${knownWarnings.length} 次）`)
    for (const c of extra) c.close()
    page.close()
    proc.kill()
    process.exit(results.some((ok) => !ok) ? 1 : 0)
  }

  return { root, shotDir, send, on, ev, check, go, errors, settledErrors, knownWarnings, results, setViewport, capture, shot, saveShot, newNote, openBrowserSocket, finish, sleep }
}
