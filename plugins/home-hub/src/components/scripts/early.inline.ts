// 在 <head> 階段立即執行：先依閱讀紀錄決定首頁區塊的順序（寫在 <html> 的屬性上），
// 讓第一次繪製就是對的順序，不會先畫導覽卡在上、再跳成入口在上。
import { applyReadingOrder } from "../../lib/readingOrder"
import { applyShortcutRows } from "../../lib/shortcutOrder"
import { expandCatalog } from "../../lib/catalogData"
import { applyResumeRecentCount } from "../../lib/resumeView"
import { loadReading } from "../../lib/readingStorage"

applyReadingOrder()
applyShortcutRows()
window.addEventListener("resize", () => applyShortcutRows(), { passive: true })

function setResumeRecentCount(): boolean {
  const hub = document.querySelector<HTMLElement>(".bwz-hub[data-catalog]")
  if (!hub) return false
  applyResumeRecentCount(document.documentElement, loadReading(), expandCatalog(hub.dataset.catalog))
  return true
}

const resumeObserver = new MutationObserver(() => {
  if (!setResumeRecentCount()) return
  resumeObserver.disconnect()
})
resumeObserver.observe(document.documentElement, { childList: true, subtree: true })
document.addEventListener("DOMContentLoaded", () => {
  setResumeRecentCount()
  resumeObserver.disconnect()
}, { once: true })
