import assert from "node:assert/strict"
import test, { type TestContext } from "node:test"
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { clearInteractiveRegistryCache, loadInteractiveRegistry } from "./interactiveSitesLoader"

const base = "https://example.test/new"
const manifest = { version: 1, base, sites: [{
  key: "創世記/第6章", title: "方舟", description: "洪水", type: "場景導覽", scope: "narrow", tocOnly: false,
  primary: "創世記/第6章", chapters: ["創世記/第6章", "創世記/第7章"], appendixChapters: ["創世記/第6章"],
  url: `${base}/%E5%89%B5%E4%B8%96%E8%A8%98/%E7%AC%AC6%E7%AB%A0/`,
}] }

function temp(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "interactive-registry-"))
  mkdirSync(join(root, "config"))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  return { root, file: join(root, "config", "interactive-sites.json") }
}

test("loads only the manifest, preserving absolute URLs and resolving chapters", (t) => {
  const {root, file} = temp(t)
  writeFileSync(file, JSON.stringify(manifest))
  const registry = loadInteractiveRegistry(root)
  assert.equal(registry.base, base)
  assert.equal(registry.sites.length, 1)
  assert.deepEqual(registry.sites[0].chapters, [{book: 1, chapter: 6}, {book: 1, chapter: 7}])
  assert.equal(registry.sites[0].url, manifest.sites[0].url)
  assert.equal(registry.sites[0].cover, undefined)
  assert.deepEqual(registry.warnings, [])
})

test("missing, malformed, unknown version and invalid site return empty lists and warnings", (t) => {
  const {root, file} = temp(t)
  for (const contents of [undefined, "{", JSON.stringify({...manifest, version: 2}), JSON.stringify({...manifest, sites: [{...manifest.sites[0], chapters: ["錯誤"]}]})]) {
    if (contents !== undefined) writeFileSync(file, contents)
    clearInteractiveRegistryCache()
    const registry = loadInteractiveRegistry(root)
    assert.deepEqual(registry.sites, [])
    assert.equal(registry.warnings.length, 1)
  }
})

test("caches each repository root until cleared", (t) => {
  const {root, file} = temp(t)
  const other = temp(t)
  writeFileSync(file, JSON.stringify(manifest))
  const first = loadInteractiveRegistry(root)
  writeFileSync(file, JSON.stringify({...manifest, sites: []}))
  writeFileSync(other.file, JSON.stringify({...manifest, sites: []}))
  assert.equal(loadInteractiveRegistry(root), first)
  assert.deepEqual(loadInteractiveRegistry(other.root).sites, [])
  clearInteractiveRegistryCache()
  assert.deepEqual(loadInteractiveRegistry(root).sites, [])
})
