// 瀏覽器 DOM 薄層：顯示空狀態或建立整張可點的小卡，結構來自 hubStructure（與伺服器端骨架共用）。
import type { ShortcutView } from "./shortcutView"
import { shortcutGridNode, shortcutHintNode } from "./hubStructure"
import { buildHubDom } from "./hubDom"

export function renderShortcuts(container: HTMLElement, view: ShortcutView): void {
  container.replaceChildren()
  if (view.empty) {
    container.dataset.state = "empty"
    container.append(buildHubDom(shortcutHintNode()))
    return
  }

  container.dataset.state = "ready"
  const grid = buildHubDom(shortcutGridNode(view.cards))
  grid.querySelectorAll<HTMLAnchorElement>(".bwz-hub-shortcut").forEach((link, index) => {
    link.href = view.cards[index].href
    link.setAttribute("aria-label", view.cards[index].ariaLabel)
  })
  container.append(grid)
}
