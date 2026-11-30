// 把 hubStructure 的結構建成真正的 DOM（瀏覽器端用）。
import type { HubNode } from "./hubStructure"

/** 依 HubNode 結構建立真正的 DOM（文字一律用 textContent，不拼 HTML）。 */
export function buildHubDom(node: HubNode): HTMLElement {
  const element = document.createElement(node.tag)
  element.className = node.className
  if (node.text !== undefined) element.textContent = node.text
  for (const child of node.children ?? []) element.append(buildHubDom(child))
  return element
}
