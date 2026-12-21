// 每個工作樹建置期間只讀一次新站清單。讀取或驗證失敗時仍可建置 wiki。
import * as fs from "node:fs"
import * as path from "node:path"
import { BIBLE_BOOKS } from "./bibleBooks"
import type { ChapterRef, InteractiveRegistry, InteractiveSite } from "./interactiveSites"

const registryCache = new Map<string, InteractiveRegistry>()

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("清單格式錯誤")
  return value as Record<string, unknown>
}

function string(value: unknown): string {
  if (typeof value !== "string") throw new Error("清單文字格式錯誤")
  return value
}

function absoluteUrl(value: unknown): string {
  const url = string(value)
  const parsed = new URL(url)
  if (parsed.protocol !== "https:" || parsed.search || parsed.hash || parsed.username || parsed.password) {
    throw new Error("清單網址格式錯誤")
  }
  return url
}

function chapterRef(value: unknown): ChapterRef {
  const match = /^(.+)\/第(\d+)章$/u.exec(string(value))
  const book = BIBLE_BOOKS.find((book) => book.name === match?.[1])
  const chapter = Number(match?.[2])
  if (!book || chapter < 1 || chapter > book.chapters) throw new Error("清單章節格式錯誤")
  return { book: book.num, chapter }
}

function chapters(value: unknown): ChapterRef[] {
  if (!Array.isArray(value)) throw new Error("清單章節格式錯誤")
  return value.map(chapterRef)
}

export function parseInteractiveRegistry(value: unknown): InteractiveRegistry {
  const manifest = record(value)
  if (manifest.version !== 1) throw new Error("不支援的互動網站清單版本")
  const base = absoluteUrl(manifest.base).replace(/\/$/, "")
  if (!Array.isArray(manifest.sites)) throw new Error("清單網站格式錯誤")
  const keys = new Set<string>()
  const sites = manifest.sites.map((value): InteractiveSite => {
    const site = record(value)
    const key = string(site.key)
    const segments = key.split("/")
    if (segments.length !== 2 || segments.some((s) => !s || /[. ]$/.test(s) || /[\\:*?"<>|\x00-\x1f]/.test(s)) || keys.has(key)) {
      throw new Error("清單網站路徑錯誤")
    }
    keys.add(key)
    if (site.scope !== "narrow" && site.scope !== "wide") throw new Error("清單網站範圍錯誤")
    if (typeof site.tocOnly !== "boolean") throw new Error("清單網站格式錯誤")
    chapters(site.appendixChapters)
    const url = absoluteUrl(site.url)
    const cover = site.cover === undefined ? undefined : absoluteUrl(site.cover)
    if (!url.startsWith(`${base}/`) || (cover && !cover.startsWith(`${base}/`))) throw new Error("清單網址超出新站範圍")
    return {
      key,
      title: string(site.title),
      description: string(site.description),
      type: string(site.type),
      scope: site.scope,
      chapters: chapters(site.chapters),
      ...(site.primary === undefined ? {} : { primary: chapterRef(site.primary) }),
      url,
      ...(cover === undefined ? {} : { cover }),
      ...(site.deepLink === undefined ? {} : { deepLink: string(site.deepLink) }),
      ...(site.deepLabel === undefined ? {} : { deepLabel: string(site.deepLabel) }),
    }
  })
  return { base, sites, warnings: [] }
}

export function clearInteractiveRegistryCache(): void {
  registryCache.clear()
}

export function loadInteractiveRegistry(repoRoot = process.cwd()): InteractiveRegistry {
  const root = path.resolve(repoRoot)
  const cached = registryCache.get(root)
  if (cached) return cached

  let registry: InteractiveRegistry
  try {
    const contents = fs.readFileSync(path.join(root, "config", "interactive-sites.json"), "utf8")
    registry = parseInteractiveRegistry(JSON.parse(contents.replace(/^\uFEFF/, "")))
  } catch (error) {
    const warning = `讀取互動網站清單失敗：${error instanceof Error ? error.message : String(error)}`
    console.warn(warning)
    registry = { base: "", sites: [], warnings: [warning] }
  }
  registryCache.set(root, registry)
  return registry
}
