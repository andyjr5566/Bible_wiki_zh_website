// 首頁入口與閱讀位置：這支腳本每個頁面都會載入（元件在非首頁只是不畫東西），
// 所以「記錄章節的閱讀位置」和「首頁的繼續閱讀卡」共用同一份儲存層，邏輯只有一份。
import { expandCatalog } from "../../lib/catalogData"
import { applyReadingOrder } from "../../lib/readingOrder"
import { applyShortcutRows } from "../../lib/shortcutOrder"
import { loadShortcuts } from "../../lib/shortcutStorage"
import { renderShortcuts } from "../../lib/shortcutCard"
import { buildShortcutView } from "../../lib/shortcutView"
import { loadReading } from "../../lib/readingStorage"
import { takePending } from "../../lib/pendingResume"
import { startRecording } from "../../lib/readingRecorder"
import { renderResume } from "../../lib/resumeCard"
import { applyResumeRecentCount, buildResumeView } from "../../lib/resumeView"
import { restoreScroll } from "../../lib/scrollRestore"

function currentSlug(): string {
  return document.body.dataset.slug ?? ""
}

function bindSearch(hub: HTMLElement): void {
  const button = hub.querySelector<HTMLElement>("[data-hub-search]")
  if (!button || button.dataset.bound) return
  button.dataset.bound = "1"
  button.addEventListener("click", () => {
    document.dispatchEvent(
      new CustomEvent("search:open", {
        cancelable: true,
        detail: { mode: "verse", opener: button },
      }),
    )
  })
  const hint = hub.querySelector<HTMLElement>("[data-hub-kbd]")
  if (hint && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) hint.textContent = "⌘ K"
}

function renderHub(): void {
  const hub = document.querySelector<HTMLElement>(".bwz-hub")
  if (!hub) return
  bindSearch(hub)
  const container = hub.querySelector<HTMLElement>("[data-hub-resume]")
  if (container) {
    const reading = loadReading()
    const catalog = expandCatalog(hub.dataset.catalog)
    applyResumeRecentCount(document.documentElement, reading, catalog)
    const view = buildResumeView(reading, catalog, Date.now())
    renderResume(container, view)
  }

  const shortcuts = hub.querySelector<HTMLElement>("[data-hub-shortcuts-content]")
  if (shortcuts) renderShortcuts(shortcuts, buildShortcutView(loadShortcuts(), document.body.dataset.basepath ?? ""))
}

function onNav(): void {
  const slug = currentSlug()
  // 每次換頁都重算順序：剛讀完第一章再回首頁時，入口要已經排在最上面
  applyReadingOrder()
  applyShortcutRows()
  renderHub()

  const pending = takePending(slug, Date.now())
  const restore = pending ? restoreScroll(pending.ratio) : null
  startRecording(slug, { suspended: () => restore?.active() ?? false })
}

document.addEventListener("nav", onNav)
