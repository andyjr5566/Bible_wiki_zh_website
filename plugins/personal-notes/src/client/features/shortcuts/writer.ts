// 筆記功能載入後監聽合併結果變化，在摘要快取更新書籤新增、刪除與同步結果。
// 首頁不讀 IndexedDB，因為那會額外載入整個筆記 App，並讓第一次繪製等待非同步資料庫。
import type { Session } from "../../session/session"
import type { Repository } from "../../repo/repository"
import type { Relocation } from "../../model/nodeLocate"
import { locateNodeRecords } from "../../repo/nodeHeal"
import { loadLinkIndex } from "../../ui/linkIndex"
import { buildShortcutSummary } from "./summary"
import { writeShortcutSummary } from "./storage"

export function startShortcutSummaryWriter(session: Session): () => void {
  let repo: Repository | null = null
  let stopRepo: () => void = () => {}
  let generation = 0

  const refresh = async () => {
    const current = repo
    if (!current) return
    const version = ++generation
    const records = current.visible().filter((r) => r.winner.type === "bookmark")
    const nodes = records.filter((r) => r.winner.anchor.kind === "node" && r.winner.anchor.node?.slug)
    let relocations: Map<string, Relocation> | null = null
    if (nodes.length > 0) {
      const index = await loadLinkIndex()
      if (index) relocations = locateNodeRecords(nodes, index.pages)
    }
    if (version !== generation || current !== repo) return
    writeShortcutSummary(buildShortcutSummary(records, relocations))
  }

  const bindRepo = () => {
    if (repo === session.repo) return
    stopRepo()
    repo = session.repo
    stopRepo = repo.onChange(() => void refresh())
    void refresh()
  }

  const stopSession = session.onChange(bindRepo)
  // Session.init() 已先載完本機 IndexedDB；立即寫入一次，之後由 repo 事件維持摘要。
  bindRepo()

  return () => {
    generation++
    stopSession()
    stopRepo()
  }
}
