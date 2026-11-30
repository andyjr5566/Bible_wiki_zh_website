// 「記下問題」與「我的問題」瀏覽器檢查：桌面 1440px、手機 390px（另檢查 320px 工具列邊界）。
// 用法：node e2e/questioncheck.mjs <siteRoot> <profileRoot>
import { spawn } from "node:child_process"
import { fileURLToPath } from "node:url"
import { startBrowser, clickText, selectIn, setVal, sleep } from "./lib.mjs"

const [root, profileRoot, mode] = process.argv.slice(2)
if (!root || !profileRoot) throw new Error("用法：node e2e/questioncheck.mjs <siteRoot> <profileRoot>")

if (!mode) {
  for (const device of ["desktop", "phone"]) {
    const result = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [fileURLToPath(import.meta.url), root, `${profileRoot}-${device}`, device], { stdio: "inherit" })
      child.once("error", reject)
      child.once("exit", (code) => resolve(code ?? 1))
    })
    if (result !== 0) process.exitCode = 1
  }
} else {
  const mobile = mode === "phone"
  const width = mobile ? 390 : 1440
  const s = await startBrowser({ root, profile: profileRoot, width, height: 900, mobile })
  const { ev, check, go, send, setViewport, finish } = s
  const chapter = "/" + encodeURI("02-出埃及記/第12章")
  const chooseVerse = () => ev(selectIn(13, "這血要在你們"))
  const toolbarState = `(() => { const t = document.querySelector('.bwz-h-toolbar:not([hidden])'); if (!t) return null; const r = t.getBoundingClientRect(); const buttons = [...t.querySelectorAll('button')]; return { left: r.left, right: r.right, width: r.width, viewport: innerWidth, parts: [...t.children].map(e => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right } }), rows: [...new Set(buttons.map(b => Math.round(b.getBoundingClientRect().top)))].length, buttons: buttons.map(b => ({ text: b.textContent.trim(), height: b.getBoundingClientRect().height })) } })()`
  const json = async (expression) => JSON.parse(await ev(`JSON.stringify(${expression})`))

  await go(chapter + "?skip=1")
  await chooseVerse()
  await sleep(700)
  check(`${width}px：選取第 13 節後有「❓ 記下問題」`, await ev(`!![...document.querySelectorAll('.bwz-h-toolbar:not([hidden]) button')].find(b => b.textContent.trim() === '❓ 記下問題')`))
  let bounds = await json(toolbarState)
  check(`${width}px：工具列和內容左右都在畫面內`, !!bounds && bounds.left >= 0 && bounds.right <= bounds.viewport && bounds.parts.every((r) => r.left >= 0 && r.right <= bounds.viewport), JSON.stringify(bounds))
  if (mobile) {
    check("390px 手機：五顆按鈕排成兩行", bounds.rows === 2, JSON.stringify(bounds))
    check("390px 手機：工具列按鈕觸控高度至少 44px", bounds.buttons.every((b) => b.height >= 44), JSON.stringify(bounds.buttons))
    await setViewport(320, 844, { dpr: 2, mobile: true, touch: true })
    await chooseVerse()
    await sleep(700)
    bounds = await json(toolbarState)
    check("320px 手機：工具列和內容左右都在畫面內", !!bounds && bounds.left >= 0 && bounds.right <= bounds.viewport && bounds.parts.every((r) => r.left >= 0 && r.right <= bounds.viewport), JSON.stringify(bounds))
    await setViewport(390, 844, { dpr: 2, mobile: true, touch: true })
    await chooseVerse()
    await sleep(500)
  }

  await ev(clickText(".bwz-h-toolbar button", "❓ 記下問題"))
  await sleep(800)
  let editor = await json(`(() => { const root = document.querySelector('.bwz-n-card.editing'); const body = root?.querySelector('textarea[aria-label="筆記內容"]'); return { tags: root?.querySelector('input[aria-label="標籤"]')?.value ?? null, body: body?.value ?? null, focused: document.activeElement === body, caret: body?.selectionStart ?? null, length: body?.value.length ?? null } })()`)
  check("問題編輯器：預填「問題」標籤", editor.tags === "問題", JSON.stringify(editor))
  check("問題編輯器：內文先放引用，游標停在引用後的空行", !!editor.body?.startsWith("> ") && editor.body.includes("\n\n") && editor.focused && editor.caret === editor.length, JSON.stringify(editor))
  const bodyWithQuestion = `${editor.body}我想知道這段經文如何理解？`
  await ev(setVal('.bwz-n-card.editing textarea[aria-label="筆記內容"]', bodyWithQuestion))
  await sleep(900)
  await ev(clickText(".bwz-n-card.editing button", "完成"))
  await sleep(500)

  await go("/my-notes")
  let chip = await json(`(() => { const b = document.querySelector('.bwz-n-tag-filter button.bwz-n-tag'); return b ? { text: b.textContent.trim(), pressed: b.getAttribute('aria-pressed') } : null })()`)
  check("我的筆記：第一顆標籤是「❓ 我的問題（1）」", chip?.text === "❓ 我的問題（1）", JSON.stringify(chip))
  await ev(clickText(".bwz-n-tag-filter button.bwz-n-tag", "❓ 我的問題"))
  await sleep(350)
  let filtered = await json(`(() => ({ query: document.querySelector('input[aria-label="搜尋我的筆記"]')?.value, pressed: document.querySelector('.bwz-n-tag-filter button.bwz-n-tag')?.getAttribute('aria-pressed'), count: document.querySelector('.bwz-lib-count')?.textContent, cards: document.querySelectorAll('[aria-labelledby="bwz-tab-notes"] .bwz-lib-card').length }))()`)
  check("按下我的問題：搜尋為 #問題，aria-pressed 為 true，只有 1 則", filtered.query === "#問題" && filtered.pressed === "true" && filtered.count === "找到 1 則筆記" && filtered.cards === 1, JSON.stringify(filtered))
  await ev(clickText(".bwz-n-tag-filter button.bwz-n-tag", "❓ 我的問題"))
  await sleep(350)
  chip = await json(`(() => ({ query: document.querySelector('input[aria-label="搜尋我的筆記"]')?.value, pressed: document.querySelector('.bwz-n-tag-filter button.bwz-n-tag')?.getAttribute('aria-pressed') }))()`)
  check("再按一次我的問題：取消篩選並 aria-pressed 為 false", chip.query === "" && chip.pressed === "false", JSON.stringify(chip))

  await go(chapter + "?skip=1")
  await chooseVerse()
  await sleep(700)
  await ev(clickText(".bwz-h-toolbar button", "📝 寫筆記"))
  await sleep(700)
  const regularTags = await ev(`document.querySelector('.bwz-n-card.editing input[aria-label="標籤"]')?.value ?? null`)
  check("一般「寫筆記」的標籤欄仍是空白", regularTags === "", JSON.stringify(regularTags))
  await ev(clickText(".bwz-n-card.editing button", "完成"))

  check("沒有 JavaScript 例外", (await s.settledErrors()).length === 0, (await s.settledErrors()).slice(0, 2).join(" | "))
  finish()
}
