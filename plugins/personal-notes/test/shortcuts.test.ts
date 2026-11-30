import { describe, expect, it } from "vitest"
import { chapterAnchor, type NoteRecord } from "../src/client/model/record"
import { buildShortcutSummary } from "../src/client/features/shortcuts/summary"
import { bookmarkHref } from "../src/client/model/bookmarkTarget"
import type { Resolved } from "../src/client/merge/merge"

function resolved(
  id: string,
  anchor: NoteRecord["anchor"],
  updatedAt: string,
  deleted = false,
  type: string = "bookmark",
): Resolved {
  const winner = {
    ...({} as NoteRecord),
    id,
    type,
    anchor,
    updatedAt,
    deleted,
  }
  return { id, winner, conflicts: [], frontierVv: {} } as Resolved
}

describe("bookmarkTarget", () => {
  it("produces an unprefixed chapter or verse route", () => {
    expect(bookmarkHref(chapterAnchor("EXO", 12))).toBe("02-出埃及記/第12章")
    expect(bookmarkHref(chapterAnchor("EXO", 12, 13))).toBe("02-出埃及記/第12章#v13")
  })

  it("uses an entry relocation and omits an entry known to be missing", () => {
    const anchor = { ...chapterAnchor("GEN", 1), kind: "node" as const, node: { slug: "old/name", title: "舊名" } }
    expect(bookmarkHref(anchor, { kind: "moved", slug: "new/name", title: "新名" })).toBe("new/name")
    expect(bookmarkHref(anchor, { kind: "missing" })).toBeNull()
  })
})

describe("buildShortcutSummary", () => {
  it("labels verse, chapter and entry bookmarks and sorts newest first", () => {
    const verse = resolved("verse", chapterAnchor("EXO", 12, 13), "2026-11-01T00:00:00Z")
    const chapter = resolved("chapter", chapterAnchor("GEN", 1), "2026-10-01T00:00:00Z")
    const node = resolved("node", { ...chapterAnchor("GEN", 1), kind: "node", node: { slug: "link_folder/摩西", title: "摩西" } }, "2026-11-15T00:00:00Z")
    expect(buildShortcutSummary([verse, chapter, node])).toEqual([
      { k: "n", label: "摩西", href: "link_folder/摩西" },
      { k: "v", label: "出埃及記 12:13", href: "02-出埃及記/第12章#v13" },
      { k: "v", label: "創世記 1 章", href: "01-創世記/第1章" },
    ])
  })

  it("filters deleted and non-bookmark records, applies relocations, and limits the result to six", () => {
    const bookmarks = Array.from({ length: 8 }, (_, i) => resolved(`b${i}`, chapterAnchor("GEN", i + 1, 1), `2026-11-${String(i + 1).padStart(2, "0")}T00:00:00Z`))
    bookmarks.push(resolved("deleted", chapterAnchor("GEN", 9), "2026-12-01T00:00:00Z", true))
    bookmarks.push(resolved("other", chapterAnchor("GEN", 10), "2026-12-02T00:00:00Z", false, "note"))
    expect(buildShortcutSummary(bookmarks)).toHaveLength(6)
    expect(buildShortcutSummary(bookmarks)[0].label).toBe("創世記 8:1")

    const entry = resolved("entry", { ...chapterAnchor("GEN", 1), kind: "node", node: { slug: "old/path", title: "舊標題" } }, "2026-11-01T00:00:00Z")
    expect(buildShortcutSummary([entry], new Map([["entry", { kind: "moved", slug: "new/path", title: "新標題" }]]))).toEqual([
      { k: "n", label: "新標題", href: "new/path" },
    ])
  })
})
