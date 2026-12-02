import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Citation, ContentCard } from '../src/data/types'

const site = fileURLToPath(new URL('..', import.meta.url))
const read = (file: string) => readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
const rawLines = (text: string) => text.split(/\r\n|\n|\r/)

function findVault() {
  for (let dir = site; ; dir = dirname(dir)) {
    if (existsSync(resolve(dir, 'raw_scripture/約書亞記')) && existsSync(resolve(dir, 'raw_data'))) return dir
    if (dir === dirname(dir)) return null
  }
}

function gtSignature(lines: string[], quoteIndex: number) {
  let end = quoteIndex + 1
  while (end < lines.length && lines[end].trim() && !/^\s*(?:【[^】]+】|●)/u.test(lines[end])) end++
  const paragraph = lines.slice(quoteIndex, end).join('\n').trimEnd()
  // A book title can contain dashes of its own inside 《》. The signature can start after a newline.
  const suffix = /[─—―－]{2,}\s*((?:[^\n《》─—―－]|《[^》\n]+》)+)$/u.exec(paragraph)?.[1]?.trim()
  return suffix && /^(?:《[^》]+》|[^。！？；，「」『』]+)(?:《[^》]+》)?$/u.test(suffix) ? suffix : null
}

const vault = findVault()
const cards = Object.values(JSON.parse(read(resolve(site, 'src/data/content.json'))) as Record<string, ContentCard>)
const citations = cards.flatMap((card) => card.paragraphs.flatMap(({ parts }) =>
  parts.filter((part): part is Extract<typeof part, Citation> => 'quote' in part)
    .map((citation) => ({ cardId: card.id, citation })),
))
const linesByFile = new Map<string, string[]>()

function sourceLines(file: string) {
  if (!linesByFile.has(file)) linesByFile.set(file, rawLines(read(resolve(vault!, file))))
  return linesByFile.get(file)!
}

describe('文字閘門', () => {
  it('匯出的卡片通過文字、引句和中譯格式檢查', () => {
    const builder = resolve(site, 'scripts/build-content.mjs')
    execFileSync(process.execPath, [builder, '--check-json'], { stdio: 'pipe' })
    if (vault && existsSync(resolve(site, 'content'))) {
      const rebuilt = execFileSync(process.execPath, [builder, '--stdout'], {
        encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
      })
      expect(rebuilt, '請執行 npm run content 更新文字').toBe(read(resolve(site, 'src/data/content.json')))
    }
  })

  it('每一段的證據編號都存在', () => {
    const samples = JSON.parse(read(resolve(site, 'spec/samples.json'))) as { evidence: { id: string }[] }
    const known = new Set(samples.evidence.map(({ id }) => id))
    const directory = resolve(site, 'evidence')
    for (const file of readdirSync(directory).filter((name) => name.endsWith('.md'))) {
      for (const heading of read(resolve(directory, file)).matchAll(/^ {0,3}####[ \t]+([^ \t\r\n#]+)[ \t]*(?:#+[ \t]*)?\r?$/gm)) {
        known.add(heading[1])
      }
    }
    const missing = cards.flatMap(({ id, paragraphs }) => paragraphs.flatMap(({ evidenceIds }, index) =>
      evidenceIds.filter((evidenceId) => !known.has(evidenceId)).map((evidenceId) => `${id} 第 ${index + 1} 段：${evidenceId}`),
    ))
    expect(missing).toEqual([])
  })

  it.skipIf(!vault)('每則引句是原檔指定行的連續字串', () => {
    const mismatches = citations.flatMap(({ cardId, citation: { file, line, quote } }) => {
      if (!existsSync(resolve(vault!, file))) return [`${cardId}：缺少 ${file}`]
      return sourceLines(file)[line - 1]?.includes(quote) ? [] : [`${cardId}：${file}:${line}`]
    })
    expect(mismatches).toEqual([])
  })

  it.skipIf(!vault)('GT 署名與同段段末原字一致', () => {
    const mismatches = citations.flatMap(({ cardId, citation }) => {
      if (citation.source !== 'GT') return []
      const { file, line, subsource } = citation
      if (!existsSync(resolve(vault!, file))) return [`${cardId}：缺少 ${file}`]
      const expected = gtSignature(sourceLines(file), line - 1)
      return expected === subsource ? [] : [`${cardId} ${file}:${line}：應為 ${expected ?? 'null'}`]
    })
    expect(mismatches).toEqual([])
  })

  it('GT 署名可續行，遇空行或另一段標題即停止', () => {
    expect(gtSignature(['●引句。──', '作者《書名──註解》', '●下一段。──別人'], 0)).toBe('作者《書名──註解》')
    expect(gtSignature(['【標題】引句。', '――《某書──註解》'], 0)).toBe('《某書──註解》')
    for (const next of ['', '  【下一節】', '　●下一點']) {
      expect(gtSignature(['引句。', next, '——別段作者'], 0)).toBeNull()
    }
  })
})
