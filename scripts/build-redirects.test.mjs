import assert from "node:assert/strict"
import test from "node:test"
import { mkdtemp, mkdir, writeFile, readFile, rm, access } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { runInNewContext } from "node:vm"
import { buildRedirects, redirectHtml } from "./build-redirects.mjs"

test("redirect escapes HTML and script and preserves query and hash", () => {
  const url = 'https://example.test/"<&</script>/'
  const html = redirectHtml(url)
  assert.match(html, /name="robots" content="noindex"/)
  assert.match(html, /rel="canonical" href="https:\/\/example.test\/&quot;&lt;&amp;&lt;\/script&gt;\/"/)
  assert.match(html, /<noscript><meta http-equiv="refresh"/)
  assert.match(html, /這個網頁搬家了/)
  let destination
  runInNewContext(html.match(/<script>(.*?)<\/script>/s)[1], { location: {
    search: "?x=1&y=2", hash: "#p=%E4%BF%9D", replace: (value) => { destination = value },
  } })
  assert.equal(destination, url + "?x=1&y=2#p=%E4%BF%9D")
})

test("removes stale cached apps and creates redirects for every site and both hub paths", async (t) => {
  const output = await mkdtemp(join(tmpdir(), "wiki-redirects-"))
  t.after(() => rm(output, {recursive: true, force: true}))
  const stale = join(output, "static", "website", "stale")
  await mkdir(stale, {recursive: true})
  await writeFile(join(stale, "old.js"), "old")
  const opening = join(output, "appendix", "website", ".opening")
  await mkdir(opening, {recursive: true})
  await writeFile(join(opening, "index.html"), "opening")
  const base = "https://example.test/new"
  const sites = [{key: "創世記/第6章", url: `${base}/ark/`}, {key: "other/site", url: `${base}/other/`}]
  assert.equal(await buildRedirects(output, {base, sites}), 4)
  await assert.rejects(access(stale))
  for (const {key, url} of sites) {
    assert.equal(await readFile(join(output, "static", "website", key, "dist", "index.html"), "utf8"), redirectHtml(url))
  }
  for (const file of ["website/index.html", "website.html"]) {
    assert.equal(await readFile(join(output, "appendix", file), "utf8"), redirectHtml(`${base}/`))
  }
  assert.equal(await readFile(join(opening, "index.html"), "utf8"), "opening")
  assert.equal(await buildRedirects(output, { base: "", sites: [] }), 0)
  await assert.rejects(access(join(output, "static", "website")))
  await assert.rejects(access(join(output, "appendix", "website", "index.html")))
  await assert.rejects(access(join(output, "appendix", "website.html")))
  assert.equal(await readFile(join(opening, "index.html"), "utf8"), "opening")
})

test("the service worker leaves legacy redirect URLs to the browser", async () => {
  const listeners = new Map()
  const root = "https://example.test/wiki/"
  const source = await readFile(new URL("../quartz/static/sw.js", import.meta.url), "utf8")
  runInNewContext(source, {
    URL,
    self: { location: new URL(root + "sw.js"), addEventListener: (name, handler) => listeners.set(name, handler) },
  })
  for (const path of ["static/website/ark/dist/index.html?x=1", "appendix/website/", "appendix/website/index", "appendix/website/index.html", "appendix/website.html"]) {
    listeners.get("fetch")({
      request: { method: "GET", url: root + path, mode: "navigate" },
      respondWith: () => assert.fail(`service worker intercepted ${path}`),
    })
  }
})
