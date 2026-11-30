// 瀏覽器 DOM 薄層：顯示空狀態或建立整張可點的小卡，文字以 textContent 寫入。
import type { ShortcutView } from "./shortcutView"

export function renderShortcuts(container: HTMLElement, view: ShortcutView): void {
  container.replaceChildren()
  if (view.empty) {
    container.dataset.state = "empty"
    const hint = document.createElement("p")
    hint.className = "bwz-hub-shortcuts-hint"
    hint.textContent = "在經文上選字按「書籤」，就會出現在這裡。"
    container.append(hint)
    return
  }

  container.dataset.state = "ready"
  const grid = document.createElement("div")
  grid.className = "bwz-hub-shortcuts-grid"
  for (const card of view.cards) {
    const link = document.createElement("a")
    link.className = `bwz-hub-shortcut bwz-hub-shortcut-${card.kind === "n" ? "node" : "verse"}`
    link.href = card.href
    link.setAttribute("aria-label", card.ariaLabel)
    const label = document.createElement("span")
    label.className = "bwz-hub-shortcut-label"
    label.textContent = card.label
    const kind = document.createElement("small")
    kind.className = "bwz-hub-shortcut-kind"
    kind.textContent = card.kind === "n" ? "條目" : "經文"
    link.append(label, kind)
    grid.append(link)
  }
  container.append(grid)
}
