import esbuild from "esbuild"
import remarkParse from "remark-parse"
import remarkRehype from "remark-rehype"
import { Processor, unified } from "unified"
import { Root as MDRoot } from "remark-parse/lib"
import { Root as HTMLRoot } from "hast"
import { MarkdownContent, ProcessedContent } from "../plugins/vfile"
import { PerfTimer } from "../util/perf"
import { VFile } from "vfile"
import { readFile } from "fs/promises"
import { FilePath, FullSlug, QUARTZ, joinSegments, slugifyFilePath } from "../util/path"
import path from "path"
import workerpool, { Promise as WorkerPromise } from "workerpool"
import { QuartzLogger } from "../util/log"
import { trace } from "../util/trace"
import { BuildCtx, WorkerSerializableBuildCtx } from "../util/ctx"
import { styleText } from "util"
import { hashContent, loadCached, saveToCache, hydrateFromCache } from "./parseCache"
import { parseFingerprint } from "../util/parseFingerprint"

export type QuartzMdProcessor = Processor<MDRoot, MDRoot, MDRoot>
export type QuartzHtmlProcessor = Processor<undefined, MDRoot, HTMLRoot>

export function createMdProcessor(ctx: BuildCtx): QuartzMdProcessor {
  const transformers = ctx.cfg.plugins.transformers

  return (
    unified()
      // base Markdown -> MD AST
      .use(remarkParse)
      // MD AST -> MD AST transforms
      .use(
        transformers.flatMap((plugin) => plugin.markdownPlugins?.(ctx) ?? []),
      ) as unknown as QuartzMdProcessor
    //  ^ sadly the typing of `use` is not smart enough to infer the correct type from our plugin list
  )
}

export function createHtmlProcessor(ctx: BuildCtx): QuartzHtmlProcessor {
  const transformers = ctx.cfg.plugins.transformers
  return (
    unified()
      // MD AST -> HTML AST
      .use(remarkRehype, { allowDangerousHtml: true })
      // HTML AST -> HTML AST transforms
      .use(transformers.flatMap((plugin) => plugin.htmlPlugins?.(ctx) ?? []))
  )
}

function* chunks<T>(arr: T[], n: number) {
  for (let i = 0; i < arr.length; i += n) {
    yield arr.slice(i, i + n)
  }
}

async function transpileWorkerScript() {
  // transpile worker script
  const cacheFile = "./.quartz-cache/transpiled-worker.mjs"
  const fp = "./quartz/worker.ts"
  return esbuild.build({
    entryPoints: [fp],
    outfile: path.join(QUARTZ, cacheFile),
    bundle: true,
    keepNames: true,
    platform: "node",
    format: "esm",
    packages: "external",
    sourcemap: true,
    sourcesContent: false,
    plugins: [
      {
        name: "css-and-scripts-as-text",
        setup(build) {
          build.onLoad({ filter: /\.scss$/ }, (_) => ({
            contents: "",
            loader: "text",
          }))
          build.onLoad({ filter: /\.inline\.(ts|js)$/ }, (_) => ({
            contents: "",
            loader: "text",
          }))
        },
      },
    ],
  })
}

export function createFileParser(ctx: BuildCtx, files: [FilePath, string][]) {
  const { argv, cfg } = ctx
  return async (processor: QuartzMdProcessor) => {
    const res: MarkdownContent[] = []
    for (const [fp, raw] of files) {
      try {
        const perf = new PerfTimer()
        const file = new VFile({ path: fp, value: raw })

        // strip leading and trailing whitespace
        file.value = file.value.toString().trim()

        // Text -> Text transforms
        for (const plugin of cfg.plugins.transformers.filter((p) => p.textTransform)) {
          file.value = plugin.textTransform!(ctx, file.value.toString())
        }

        // base data properties that plugins may use
        file.data.filePath = file.path as FilePath
        file.data.relativePath = path.posix.relative(argv.directory, file.path) as FilePath
        file.data.slug = slugifyFilePath(file.data.relativePath)

        const ast = processor.parse(file)
        const newAst = await processor.run(ast, file)
        res.push([newAst, file])

        if (argv.verbose) {
          console.log(`[markdown] ${fp} -> ${file.data.slug} (${perf.timeSince()})`)
        }
      } catch (err) {
        trace(`\nFailed to process markdown \`${fp}\``, err as Error)
      }
    }

    return res
  }
}

export function createMarkdownParser(ctx: BuildCtx, mdContent: MarkdownContent[]) {
  return async (processor: QuartzHtmlProcessor) => {
    const res: ProcessedContent[] = []
    for (const [ast, file] of mdContent) {
      try {
        const perf = new PerfTimer()

        const newAst = await processor.run(ast as MDRoot, file)
        res.push([newAst, file])

        if (ctx.argv.verbose) {
          console.log(`[html] ${file.data.slug} (${perf.timeSince()})`)
        }
      } catch (err) {
        trace(`\nFailed to process html \`${file.data.filePath}\``, err as Error)
      }
    }

    return res
  }
}

const clamp = (num: number, min: number, max: number) =>
  Math.min(Math.max(Math.round(num), min), max)

// ── helpers for incremental parse ─────────────────────────────────────────────

/**
 * Look up the precomputed hashes and split into:
 * - `hits`: files whose hash matches the cache → restored directly
 * - `misses`: files that changed or are new → must go through parse pipeline
 */
async function partitionByCache(hashes: ReadonlyMap<FilePath, string>): Promise<{
  hits: ProcessedContent[]
  missFps: FilePath[]
}> {
  const hits: ProcessedContent[] = []
  const missFps: FilePath[] = []

  const entries = await Promise.all(
    Array.from(hashes, async ([fp, hash]) => ({ fp, cached: await loadCached(fp, hash) })),
  )
  for (const { fp, cached } of entries) {
    if (cached) hits.push(hydrateFromCache(cached))
    else missFps.push(fp)
  }

  return { hits, missFps }
}

/**
 * After the full parse pipeline has run for all miss files, save their results
 * to the cache so future runs can skip them.
 */
async function saveParsedToCache(
  hashes: ReadonlyMap<FilePath, string>,
  results: ProcessedContent[],
): Promise<void> {
  await Promise.all(
    results.map(async ([hast, vfile]) => {
      const fp = vfile.data.filePath as FilePath | undefined
      const hash = fp && hashes.get(fp)
      if (fp && hash) await saveToCache(fp, hash, hast, vfile)
    }),
  )
}

function collectAliases(ctx: BuildCtx, content: (MarkdownContent | ProcessedContent)[]): void {
  ctx.allSlugs = [
    ...new Set([
      ...ctx.allSlugs,
      ...content.flatMap(([, file]) => (file.data.aliases ?? []) as FullSlug[]),
    ]),
  ]
}

// ── main entry point ───────────────────────────────────────────────────────────

export async function parseMarkdown(ctx: BuildCtx, fps: FilePath[]): Promise<ProcessedContent[]> {
  const { argv } = ctx
  const perf = new PerfTimer()
  const log = new QuartzLogger(argv.verbose)

  // ── Step 1: cache-first partitioning ──────────────────────────────────────
  // A partial watch rebuild cannot compute a complete site fingerprint.
  const baseSlugs = [...ctx.allSlugs]
  const rawFiles = new Map<FilePath, string>()
  const reads = await Promise.all(
    fps.map(async (fp) => {
      try {
        return [fp, await readFile(fp, "utf-8")] as const
      } catch (err) {
        trace(`\nFailed to process markdown \`${fp}\``, err as Error)
        return undefined
      }
    }),
  )
  for (const entry of reads) if (entry) rawFiles.set(...entry)
  const allMarkdown = ctx.allFiles.filter((fp) => fp.endsWith(".md"))
  const useCache =
    !ctx.incremental &&
    rawFiles.size === allMarkdown.length &&
    allMarkdown.every((fp) => rawFiles.has(joinSegments(argv.directory, fp) as FilePath))
  const hashes = new Map<FilePath, string>()
  if (useCache) {
    const fingerprint = parseFingerprint(baseSlugs, rawFiles)
    for (const [fp, raw] of rawFiles) hashes.set(fp, hashContent(raw + "\n" + fingerprint))
  }
  log.start(`Checking parse cache for ${fps.length} files`)
  const { hits, missFps } = useCache
    ? await partitionByCache(hashes)
    : { hits: [], missFps: [...rawFiles.keys()] }
  collectAliases(ctx, hits)
  log.end(
    `Parse cache: ${styleText("green", `${hits.length} hits`)}, ` +
    `${styleText("yellow", `${missFps.length} misses`)}`
  )

  // rough heuristics: 128 gives enough time for v8 to JIT and optimize parsing code paths
  const CHUNK_SIZE = 128
  const concurrency = ctx.argv.concurrency ?? clamp(missFps.length / CHUNK_SIZE, 1, 4)

  let parsedMisses: ProcessedContent[] = []

  if (missFps.length > 0) {
    log.start(`Parsing ${missFps.length} changed/new files using ${concurrency} threads`)

    if (concurrency === 1) {
      try {
        const mdRes = await createFileParser(
          ctx,
          missFps.map((fp) => [fp, rawFiles.get(fp)!]),
        )(createMdProcessor(ctx))
        collectAliases(ctx, mdRes)
        parsedMisses = await createMarkdownParser(ctx, mdRes)(createHtmlProcessor(ctx))
      } catch (error) {
        log.end()
        throw error
      }
    } else {
      await transpileWorkerScript()
      const pool = workerpool.pool("./quartz/bootstrap-worker.mjs", {
        minWorkers: "max",
        maxWorkers: concurrency,
        workerType: "thread",
      })
      const serializableCtx: WorkerSerializableBuildCtx = {
        buildId: ctx.buildId,
        argv: ctx.argv,
        allSlugs: ctx.allSlugs,
        allFiles: ctx.allFiles,
        incremental: ctx.incremental,
        virtualPages: [],
      }

      try {
        const textToMarkdownPromises: WorkerPromise<MarkdownContent[]>[] = []
        let processedFiles = 0
        for (const chunk of chunks(missFps, CHUNK_SIZE)) {
          textToMarkdownPromises.push(
            pool.exec("parseMarkdown", [serializableCtx, chunk.map((fp) => [fp, rawFiles.get(fp)!])]),
          )
        }

        const mdResults: Array<MarkdownContent[]> = await Promise.all(
          textToMarkdownPromises.map(async (promise) => {
            const result = await promise
            processedFiles += result.length
            log.updateText(`text->markdown ${styleText("gray", `${processedFiles}/${missFps.length}`)}`)
            return result
          }),
        )

        collectAliases(ctx, mdResults.flat())
        serializableCtx.allSlugs = ctx.allSlugs
        const markdownToHtmlPromises: WorkerPromise<ProcessedContent[]>[] = []
        processedFiles = 0
        for (const mdChunk of mdResults) {
          markdownToHtmlPromises.push(pool.exec("processHtml", [serializableCtx, mdChunk]))
        }
        const results: ProcessedContent[][] = await Promise.all(
          markdownToHtmlPromises.map(async (promise) => {
            const result = await promise
            processedFiles += result.length
            log.updateText(`markdown->html ${styleText("gray", `${processedFiles}/${missFps.length}`)}`)
            return result
          }),
        )

        parsedMisses = results.flat()
      } finally {
        await pool.terminate()
      }
    }

    log.end(`Parsed ${parsedMisses.length} files in ${perf.timeSince()}`)

    // ── Step 3: save newly-parsed results to cache ─────────────────────────
    if (useCache) await saveParsedToCache(hashes, parsedMisses)
  }

  const res = [...hits, ...parsedMisses]
  console.log(
    styleText("green", `Total: ${res.length} files ready in ${perf.timeSince()} `) +
    styleText("gray", `(${hits.length} cached, ${parsedMisses.length} parsed)`)
  )
  return res
}
