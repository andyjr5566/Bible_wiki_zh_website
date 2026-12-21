// 建置後的內容檢查（B5-3，U-11：只警告、不擋部署），CLI 在 checkContent.ts。
// 1. 壞掉的內部連結：建置輸出裡 class 同時有 internal 和 broken 的連結（Quartz 找不到目標時加的）。
import { readdir, readFile } from "node:fs/promises"
import { join, relative } from "node:path"
export interface BrokenLinkCount {
  target: string
  count: number
}

export interface BrokenPageCount {
  page: string
  count: number
}

export interface BrokenLinkStats {
  total: number
  /** 指到 static/ 底下的連結（互動網站的 dist 在建置後才複製進去，Quartz 會誤標成 broken），不算壞連結 */
  ignoredStatic: number
  pagesWithBrokenLinks: number
  byTarget: BrokenLinkCount[]
  byPage: BrokenPageCount[]
  repairable: { target: string; existingPage: string; pages: number }[]
}

interface BrokenLinkAccumulator {
  total: number
  ignoredStatic: number
  targets: Map<string, number>
  pages: Map<string, number>
  targetPages: Map<string, Set<string>>
}

function getAttribute(tag: string, name: string): string | undefined {
  const match = tag.match(
    new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"),
  )
  return match?.[1] ?? match?.[2] ?? match?.[3]
}

/** 連結從 page（建置輸出裡的相對路徑）解析後，是否落在網站的 static/ 底下。 */
export function isStaticAssetLink(page: string, href: string | undefined): boolean {
  if (!href) return false
  try {
    const path = decodeURIComponent(new URL(href, "https://site.invalid/" + page).pathname)
    return path.startsWith("/static/")
  } catch {
    return false
  }
}

function addBrokenLinks(accumulator: BrokenLinkAccumulator, page: string, html: string): void {
  const anchorPattern = /<a\b[^>]*>/gi
  let match: RegExpExecArray | null
  let pageCount = 0

  while ((match = anchorPattern.exec(html)) !== null) {
    const tag = match[0]
    const classes = getAttribute(tag, "class")?.split(/\s+/) ?? []
    if (!classes.includes("internal") || !classes.includes("broken")) continue
    if (isStaticAssetLink(page, getAttribute(tag, "href"))) {
      accumulator.ignoredStatic++
      continue
    }

    const target =
      getAttribute(tag, "data-slug") ?? getAttribute(tag, "href") ?? "（無 href/data-slug）"
    accumulator.total++
    pageCount++
    accumulator.targets.set(target, (accumulator.targets.get(target) ?? 0) + 1)
    const pages = accumulator.targetPages.get(target) ?? new Set<string>()
    pages.add(page)
    accumulator.targetPages.set(target, pages)
  }

  if (pageCount > 0) accumulator.pages.set(page, pageCount)
}

function targetName(target: string): string {
  const pathname = target.split(/[?#]/, 1)[0].replace(/\/$/, "").replace(/\.html$/i, "")
  const name = pathname.split("/").pop() ?? ""
  try {
    return decodeURIComponent(name)
  } catch {
    return name
  }
}

function finishBrokenLinks(accumulator: BrokenLinkAccumulator, pages: string[]): BrokenLinkStats {
  const sortByCount = <T extends { count: number }>(a: T, b: T): number => b.count - a.count
  const pagesByName = new Map<string, string[]>()
  for (const page of pages) {
    const name = targetName(page)
    const matches = pagesByName.get(name) ?? []
    matches.push(page)
    pagesByName.set(name, matches)
  }
  const repairable = [...accumulator.targetPages]
    .flatMap(([target, sources]) =>
      (pagesByName.get(targetName(target)) ?? []).map((existingPage) => ({
        target,
        existingPage,
        pages: sources.size,
      })),
    )
    .sort((a, b) => b.pages - a.pages || a.target.localeCompare(b.target) || a.existingPage.localeCompare(b.existingPage))

  return {
    total: accumulator.total,
    ignoredStatic: accumulator.ignoredStatic,
    pagesWithBrokenLinks: accumulator.pages.size,
    repairable,
    byTarget: [...accumulator.targets.entries()]
      .map(([target, count]) => ({ target, count }))
      .sort((a, b) => sortByCount(a, b) || a.target.localeCompare(b.target))
      .slice(0, 20),
    byPage: [...accumulator.pages.entries()]
      .map(([page, count]) => ({ page, count }))
      .sort((a, b) => sortByCount(a, b) || a.page.localeCompare(b.page))
      .slice(0, 20),
  }
}

export function analyzeBrokenLinks(
  files: ReadonlyArray<{ page: string; html: string }>,
): BrokenLinkStats {
  const accumulator: BrokenLinkAccumulator = {
    total: 0,
    ignoredStatic: 0,
    targets: new Map(),
    pages: new Map(),
    targetPages: new Map(),
  }
  for (const file of files) addBrokenLinks(accumulator, file.page, file.html)
  return finishBrokenLinks(accumulator, files.map((file) => file.page))
}

async function collectHtmlPaths(directory: string, root: string, paths: string[]): Promise<void> {
  const entries = await readdir(directory, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = join(directory, entry.name)
    if (entry.isDirectory()) {
      await collectHtmlPaths(fullPath, root, paths)
    } else if (entry.isFile() && /\.html$/i.test(entry.name)) {
      paths.push(relative(root, fullPath).replace(/\\/g, "/"))
    }
  }
}

export async function scanBrokenLinks(publicDir: string): Promise<BrokenLinkStats> {
  const paths: string[] = []
  await collectHtmlPaths(publicDir, publicDir, paths)

  const accumulator: BrokenLinkAccumulator = {
    total: 0,
    ignoredStatic: 0,
    targets: new Map(),
    pages: new Map(),
    targetPages: new Map(),
  }
  for (const page of paths) {
    const html = await readFile(join(publicDir, page), "utf8")
    addBrokenLinks(accumulator, page, html)
  }
  return finishBrokenLinks(accumulator, paths)
}
