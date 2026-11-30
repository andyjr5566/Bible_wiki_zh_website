import assert from "node:assert"
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test, { describe } from "node:test"
import {
  analyzeBrokenLinks,
  isStaticAssetLink,
  scanBrokenLinks,
} from "./contentChecks"

describe("broken internal link reporting", () => {
  test("counts only anchors with internal and broken classes despite attribute order", () => {
    const stats = analyzeBrokenLinks([
      {
        page: "01/index.html",
        html: [
          '<a href="../缺頁" class="internal internal-link alias broken" data-slug="缺頁">',
          '<a data-slug="另一個缺頁" aria-label="x" class="broken internal" href="../另一個缺頁">',
          '<a class="internal internal-link" href="../正常">',
          '<a class="external broken" href="https://example.com/">',
        ].join("\n"),
      },
      {
        page: "02/page.html",
        html: '<a href="../缺頁" class="internal broken" data-slug="缺頁">',
      },
    ])

    assert.strictEqual(stats.total, 3)
    assert.strictEqual(stats.pagesWithBrokenLinks, 2)
    assert.deepStrictEqual(stats.byTarget, [
      { target: "缺頁", count: 2 },
      { target: "另一個缺頁", count: 1 },
    ])
    assert.deepStrictEqual(stats.byPage, [
      { page: "01/index.html", count: 2 },
      { page: "02/page.html", count: 1 },
    ])
  })

  test("recursively scans HTML files in a temporary public directory", async () => {
    const publicDir = await mkdtemp(join(tmpdir(), "content-check-links-"))
    try {
      await mkdir(join(publicDir, "nested"))
      await writeFile(
        join(publicDir, "nested", "page.html"),
        '<a class="internal broken" data-slug="缺頁" href="../缺頁">',
        "utf8",
      )
      await writeFile(join(publicDir, "ignore.txt"), '<a class="internal broken">', "utf8")

      const stats = await scanBrokenLinks(publicDir)
      assert.strictEqual(stats.total, 1)
      assert.strictEqual(stats.pagesWithBrokenLinks, 1)
      assert.deepStrictEqual(stats.byTarget, [{ target: "缺頁", count: 1 }])
      assert.deepStrictEqual(stats.byPage, [{ page: "nested/page.html", count: 1 }])
    } finally {
      await rm(publicDir, { recursive: true, force: true })
    }
  })
})

describe("static/ links", () => {
  test("resolves the href against the page path", () => {
    assert.ok(isStaticAssetLink("appendix/website/index.html", "../.././static/website/a/dist/"))
    assert.ok(isStaticAssetLink("01-創世記/全書目錄及綱要.html", "../static/website/全聖經/dist/index.html"))
    assert.ok(!isStaticAssetLink("appendix/家譜.html", "../appendix/website/a/dist/#x"))
    assert.ok(!isStaticAssetLink("a.html", undefined))
  })

  test("are counted as ignored, not broken", () => {
    const stats = analyzeBrokenLinks([
      {
        page: "appendix/website/index.html",
        html:
          '<a href="../../static/website/a/dist/" class="internal broken" data-slug="static/website/a/dist/index">' +
          '<a href="../missing" class="internal broken" data-slug="missing">',
      },
    ])
    assert.strictEqual(stats.total, 1)
    assert.strictEqual(stats.ignoredStatic, 1)
    assert.deepStrictEqual(stats.byTarget, [{ target: "missing", count: 1 }])
  })
})
