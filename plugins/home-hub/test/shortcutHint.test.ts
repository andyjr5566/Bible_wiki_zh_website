// @vitest-environment jsdom
import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { renderShortcuts } from "../src/lib/shortcutCard"

const scss = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../src/components/styles/hub.scss"), "utf8")

describe("首頁捷徑空狀態提示", () => {
  it("提示可自然折行，手機首次繪製預留兩行高度", () => {
    const container = document.createElement("div")
    renderShortcuts(container, { empty: true, cards: [] })

    const hint = container.querySelector(".bwz-hub-shortcuts-hint")
    expect(hint?.textContent).toBe("在經文上選字按「書籤」，就會出現在這裡。")
    const hintRule = scss.match(/\.bwz-hub-shortcuts-hint\s*\{([^}]*)\}/)?.[1] ?? ""
    expect(hintRule).toMatch(/white-space:\s*normal/)
    expect(hintRule).not.toMatch(/white-space:\s*nowrap/)
    expect(scss).toMatch(/html\[data-bwz-shortcuts="0"\] \.bwz-hub-shortcuts-content\s*\{\s*min-height:\s*2\.6rem;/)
  })
})
