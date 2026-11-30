// 筆記功能載入後監聽合併結果變化，在摘要快取更新書籤新增、刪除與同步結果。
// 首頁不讀 IndexedDB，因為那會額外載入整個筆記 App，並讓第一次繪製等待非同步資料庫。
import type { Session } from "../../session/session"
import type { Repository } from "../../repo/repository"
import type { Relocation } from "../../model/nodeLocate"
import { locateNodeRecords } from "../../repo/nodeHeal"
import { loadLinkIndex } from "../../ui/linkIndex"
import { buildShortcutSummary } from "./summary"
import { writeShortcutSummary } from "./storage"

export interface ShortcutSummaryWriter {
  /** 清除摘要時作廢尚未完成的非同步 refresh，避免它在清除後補寫舊摘要。 */
  invalidate(): void
  stop(): void
}

export function startShortcutSummaryWriter(session: Session): ShortcutSummaryWriter {
  let repo: Repository | null = null
  let stopRepo: () => void = () => {}
  let generation = 0

  const refresh = async () => {
    const current = repo
    // 另一分頁可能已登出或換帳號；先擋住舊分頁開始讀取並寫回摘要。
    if (!current || !session.isPersistedAccountCurrent()) return
    const version = ++generation
    const records = current.visible().filter((r) => r.winner.type === "bookmark")
    const nodes = records.filter((r) => r.winner.anchor.kind === "node" && r.winner.anchor.node?.slug)
    let relocations: Map<string, Relocation> | null = null
    if (nodes.length > 0) {
      const index = await loadLinkIndex()
      if (index) relocations = locateNodeRecords(nodes, index.pages)
    }
    // await 期間帳號可能在別的分頁切換，也可能剛清除摘要；兩者都要擋住回寫。
    if (version !== generation || current !== repo || !session.isPersistedAccountCurrent()) return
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

  return {
    invalidate() {
      generation++
    },
    stop() {
      generation++
      stopSession()
      stopRepo()
    },
  }
}
