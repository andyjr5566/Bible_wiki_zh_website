import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Resolved } from "../src/client/merge/merge"
import type { Repository } from "../src/client/repo/repository"
import type { Session } from "../src/client/session/session"

const linkIndex = vi.hoisted(() => ({ loadLinkIndex: vi.fn() }))
vi.mock("../src/client/ui/linkIndex", () => ({ loadLinkIndex: linkIndex.loadLinkIndex }))

import { startShortcutSummaryWriter } from "../src/client/features/shortcuts/writer"

const bookmark = {
  id: "bookmark-1",
  winner: {
    type: "bookmark",
    anchor: { kind: "node", node: { slug: "folder/topic", title: "主題" } },
    deleted: false,
    updatedAt: "2026-11-01T00:00:00Z",
  },
} as unknown as Resolved

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

function setup(accountCurrent = true) {
  let repoListener = () => {}
  let sessionListener = () => {}
  const repo = {
    visible: () => [bookmark],
    onChange(fn: () => void) {
      repoListener = fn
      return () => { repoListener = () => {} }
    },
  } as unknown as Repository
  const session = {
    repo,
    onChange(fn: () => void) {
      sessionListener = fn
      return () => { sessionListener = () => {} }
    },
    isPersistedAccountCurrent: () => accountCurrent,
  } as unknown as Session
  const values = new Map<string, string>()
  const storage = {
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
    removeItem: vi.fn((key: string) => values.delete(key)),
  }
  vi.stubGlobal("localStorage", storage)
  const writer = startShortcutSummaryWriter(session)
  return {
    writer,
    values,
    storage,
    setAccountCurrent(value: boolean) { accountCurrent = value },
    refreshRepo() { repoListener() },
    refreshSession() { sessionListener() },
  }
}

async function settleRefresh(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0))
}

describe("首頁捷徑摘要 writer", () => {
  beforeEach(() => linkIndex.loadLinkIndex.mockReset())
  afterEach(() => vi.unstubAllGlobals())

  it("清除後才 resolve 的 refresh 不會把舊摘要寫回", async () => {
    const pending = deferred<null>()
    linkIndex.loadLinkIndex.mockReturnValue(pending.promise)
    const e = setup()
    expect(linkIndex.loadLinkIndex).toHaveBeenCalledTimes(1)

    e.writer.invalidate()
    pending.resolve(null)
    await settleRefresh()

    expect(e.storage.setItem).not.toHaveBeenCalled()
    expect(e.values.size).toBe(0)
  })

  it("開始 refresh 前若持久化帳號已不同，不讀取或寫入舊帳號摘要", async () => {
    linkIndex.loadLinkIndex.mockResolvedValue(null)
    const e = setup(false)
    await settleRefresh()

    expect(linkIndex.loadLinkIndex).not.toHaveBeenCalled()
    expect(e.storage.setItem).not.toHaveBeenCalled()
  })

  it("等待索引期間另一分頁切換帳號時，不寫入舊摘要", async () => {
    const pending = deferred<null>()
    linkIndex.loadLinkIndex.mockReturnValue(pending.promise)
    const e = setup()
    e.setAccountCurrent(false)
    pending.resolve(null)
    await settleRefresh()

    expect(e.storage.setItem).not.toHaveBeenCalled()
  })

  it("帳號仍相同時會寫入書籤摘要", async () => {
    linkIndex.loadLinkIndex.mockResolvedValue(null)
    const e = setup()
    await settleRefresh()

    expect(e.values.get("bwz-shortcuts")).toBe(JSON.stringify([{ k: "n", label: "主題", href: "folder/topic" }]))
  })
})
