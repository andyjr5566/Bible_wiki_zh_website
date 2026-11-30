import { describe, expect, it } from "vitest"
import { buildShortcutView } from "../src/lib/shortcutView"

describe("buildShortcutView", () => {
  it("creates accessible local cards with the website prefix", () => {
    expect(buildShortcutView([
      { k: "v", label: "出埃及記 12:13", href: "02-出埃及記/第12章#v13" },
      { k: "n", label: "逾越節羔羊", href: "link_folder/主題/逾越節羔羊" },
    ], "/Bible_wiki_zh_website/")).toEqual({
      empty: false,
      cards: [
        { kind: "v", label: "出埃及記 12:13", href: "/Bible_wiki_zh_website/02-%E5%87%BA%E5%9F%83%E5%8F%8A%E8%A8%98/%E7%AC%AC12%E7%AB%A0#v13", ariaLabel: "經文 出埃及記 12:13" },
        { kind: "n", label: "逾越節羔羊", href: "/Bible_wiki_zh_website/link_folder/%E4%B8%BB%E9%A1%8C/%E9%80%BE%E8%B6%8A%E7%AF%80%E7%BE%94%E7%BE%8A", ariaLabel: "條目 逾越節羔羊" },
      ],
    })
  })

  it("returns an empty view when there are no usable shortcuts", () => {
    expect(buildShortcutView([], "")).toEqual({ empty: true, cards: [] })
  })
})
