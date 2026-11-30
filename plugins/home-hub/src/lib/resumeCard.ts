// 把 buildResumeView 的結果畫成「繼續閱讀」大卡與小連結（薄 DOM 層，只用 textContent，不拼 HTML）。
import type { ResumeView } from "./resumeView"
import { setPending } from "./pendingResume"
import { resumeCardNode, resumeMoreNode } from "./hubStructure"
import { buildHubDom } from "./hubDom"

/** 站在子路徑（GitHub Pages 的 /Bible_wiki_zh_website/）時要加上 basepath，連結才不會 404。 */
function hrefFor(slug: string): string {
  const base = document.body.dataset.basepath ?? ""
  return `${base}/${slug.split("/").map(encodeURIComponent).join("/")}`
}

export function renderResume(container: HTMLElement, view: ResumeView | null): void {
  container.replaceChildren()
  container.dataset.state = view ? "ready" : "empty"
  if (!view) return

  const { main, recent } = view

  const card = buildHubDom(resumeCardNode(main))
  const go = card.querySelector<HTMLAnchorElement>(".bwz-resume-go")!
  go.href = hrefFor(main.slug)
  go.setAttribute("aria-label", main.ariaLabel)
  // 只有按「繼續」才還原捲動位置；一般點進章節永遠從頭開始
  if (main.restoreScroll) go.addEventListener("click", () => setPending(main.slug, main.ratio, Date.now()))
  container.append(card)

  if (recent.length === 0) return
  const more = buildHubDom(resumeMoreNode(recent.map((item) => item.label)))
  more.querySelectorAll<HTMLAnchorElement>(".bwz-resume-link").forEach((link, index) => {
    link.href = hrefFor(recent[index].slug)
  })
  container.append(more)
}
