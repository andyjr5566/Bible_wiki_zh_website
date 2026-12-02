import { readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import samples from '../../spec/samples.json'
import type { Clan, EvidenceKind } from './types'

const site = fileURLToPath(new URL('../../', import.meta.url))
const { allotments, leviteCities, refuges, hebron, enclaves, evidence } = samples
const byId = new Map(evidence.map(row => [row.id, row]))
const placeById = new Map(leviteCities.map(row => [row.placeId, row]))
const geometryPath = join(site, 'src/data/geometry-v1.json')
const expectedLots = [
  ['便雅憫', '書18:11–28'], ['西緬', '書19:1–9'], ['西布倫', '書19:10–16'],
  ['以薩迦', '書19:17–23'], ['亞設', '書19:24–31'], ['拿弗他利', '書19:32–39'],
  ['但', '書19:40–48'],
]
const clans: Record<Clan, number> = { 亞倫子孫: 13, 哥轄其餘的子孫: 10, 革順: 13, 米拉利: 12 }

function findVault(start: string): string | null {
  for (let dir = resolve(start); ; dir = dirname(dir)) {
    if (statSync(join(dir, 'raw_scripture'), { throwIfNoEntry: false })?.isDirectory()) return dir
    if (dir === dirname(dir)) return null
  }
}

function inRange(ref: string, single: string) {
  const range = /^(.+:)(\d+)(?:–(\d+))?$/.exec(ref)
  if (!range || !single.startsWith(range[1])) return false
  const verse = Number(single.slice(range[1].length))
  return Number.isInteger(verse) && verse >= +range[2] && verse <= +(range[3] ?? range[2])
}

describe('分地與城邑的驗收樣本', () => {
  it('地圖定位六座逃城、至少四十三座利未城及四個敘事地名', () => {
    const {places} = JSON.parse(readFileSync(geometryPath, 'utf8')) as {
      places: Record<string, { placed: boolean; lon: number | null; lat: number | null }>
    }
    const placed = (id: string) => {
      const point = places[id]
      return point?.placed === true && Number.isFinite(point.lon) && Number.isFinite(point.lat)
    }
    expect(refuges).toHaveLength(6)
    for (const city of refuges) expect(placed(city.placeId), city.placeId).toBe(true)
    expect(leviteCities.filter(city => placed(city.placeId)).length).toBeGreaterThanOrEqual(43)
    for (const id of ['place-shiloh', 'place-gilgal', 'place-timnath-serah', 'place-leshem']) {
      expect(placed(id), id).toBe(true)
    }
  })

  it('十三個支派單元與兩筆個人產業各自保有編號', () => {
    const tribes = allotments.filter(a => a.kind === '支派')
    expect(tribes).toHaveLength(13)
    expect(tribes.filter(a => a.bank === '河東').map(a => a.holder).sort())
      .toEqual(['流便', '迦得', '瑪拿西'].sort())
    expect(tribes.filter(a => a.holder === '瑪拿西').map(a => a.bank).sort()).toEqual(['河東', '河西'].sort())
    expect(allotments.filter(a => a.kind === '個人').map(a => [a.holder, a.portion, a.placeId]))
      .toEqual([['迦勒', '田地村莊', 'place-hebron'], ['約書亞', '城', 'place-timnath-serah']])
    const records = [...allotments, ...leviteCities, ...refuges, ...hebron, enclaves, ...evidence]
    expect(new Set(records.map(r => r.id)).size).toBe(records.length)
  })

  it('希伯崙有三筆關係，各自連回書21:11–13', () => {
    expect(hebron).toHaveLength(3)
    expect(hebron.every(row => row.placeId === 'place-hebron')).toBe(true)
    expect(hebron.map(row => [row.role, row.recipient, row.ref, row.evidenceIds])).toEqual([
      ['城與郊野', '亞倫子孫', '書21:11–13', ['jos-21-11', 'jos-21-13']],
      ['田地村莊', '迦勒', '書21:12', ['jos-21-12']],
      ['逃城', null, '書21:13', ['jos-21-13']],
    ])
    expect(placeById.get('place-hebron')).toMatchObject({ name: '希伯崙', clan: '亞倫子孫', pasture: true, refuge: true })
  })

  it('分別保留但與瑪拿西的迦特臨門', () => {
    const cities = leviteCities.filter(x => x.name === '迦特臨門')
    expect(cities.map(x => [x.donors, x.ref])).toEqual([
      [['allot-dan'], '書21:24'], [['allot-manasseh-west'], '書21:25'],
    ])
    expect(new Set(cities.map(x => x.placeId)).size).toBe(2)
    expect(new Set(cities.map(x => x.id)).size).toBe(2)
  })

  it('四宗族各得十三、十、十三、十二城，猶大與西緬合給九城', () => {
    expect(leviteCities).toHaveLength(48)
    expect(placeById.size).toBe(48)
    for (const [clan, count] of Object.entries(clans)) {
      expect(leviteCities.filter(x => x.clan === clan), clan).toHaveLength(count)
    }
    const combined = leviteCities.filter(x => x.donors.length > 1)
    expect(combined).toHaveLength(9)
    const units = new Set(allotments.filter(x => x.kind === '支派').map(x => x.id))
    for (const city of leviteCities) {
      expect(city.pasture, city.id).toBe(true)
      expect(city.donors.length).toBeGreaterThan(0)
      expect(city.donors.every(id => units.has(id)), city.id).toBe(true)
      const number = Number(city.ref.split(':')[1])
      if (number >= 13 && number <= 16) {
        expect([...city.donors].sort()).toEqual(['allot-judah', 'allot-simeon'])
        expect(city.clan).toBe('亞倫子孫')
      } else {
        expect(city.donors).toHaveLength(1)
      }
    }
  })

  it('六座逃城都是利未城，河西和河東各三', () => {
    expect(refuges).toHaveLength(6)
    const ids = refuges.map(x => x.placeId).sort()
    expect(ids).toEqual(leviteCities.filter(x => x.refuge).map(x => x.placeId).sort())
    for (const [bank, ref, names] of [
      ['河西', '書20:7', ['基低斯', '示劍', '希伯崙']],
      ['河東', '書20:8', ['比悉', '拉末', '哥蘭']],
    ] as const) {
      const rows = refuges.filter(x => x.bank === bank)
      expect(rows.map(x => placeById.get(x.placeId)?.name).sort()).toEqual([...names].sort())
      expect(rows.every(x => x.ref === ref)).toBe(true)
    }
  })

  it('按書21的給城段落逐筆核對支派與宗族', () => {
    // 段落之間有宗族小計；小計不產生城的分配紀錄。
    const groups = [
      [13, 16, '亞倫子孫', ['judah', 'simeon'], 9],
      [17, 18, '亞倫子孫', ['benjamin'], 4],
      [21, 22, '哥轄其餘的子孫', ['ephraim'], 4],
      [23, 24, '哥轄其餘的子孫', ['dan'], 4],
      [25, 25, '哥轄其餘的子孫', ['manasseh-west'], 2],
      [27, 27, '革順', ['manasseh-east'], 2],
      [28, 29, '革順', ['issachar'], 4],
      [30, 31, '革順', ['asher'], 4],
      [32, 32, '革順', ['naphtali'], 3],
      [34, 35, '米拉利', ['zebulun'], 4],
      [36, 37, '米拉利', ['reuben'], 4],
      [38, 39, '米拉利', ['gad'], 4],
    ] as const
    for (const [start, end, clan, donors, count] of groups) {
      const rows = leviteCities.filter(row => inRange(`書21:${start}–${end}`, row.ref))
      expect(rows).toHaveLength(count)
      for (const city of rows) {
        expect(city.clan, city.name).toBe(clan)
        expect(city.donors, city.name).toEqual(donors.map(id => 'allot-' + id))
      }
    }
  })

  it('書17:11 提及兩個支派境內的六處，經文未將六處按支派拆分', () => {
    expect(enclaves).toMatchObject({
      holder: 'allot-manasseh-west', hosts: ['allot-issachar', 'allot-asher'], ref: '書17:11',
      names: ['伯善', '以伯蓮', '多珥', '隱多珥', '他納', '米吉多'],
    })
    expect(new Set(enclaves.names).size).toBe(6)
  })

  it('示羅七鬮的鬮次、受分者與經節相符', () => {
    const lots = allotments.filter(x => x.lot !== null).sort((a, b) => Number(a.lot) - Number(b.lot))
    expect(lots.map(x => x.lot)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(lots.every(x => x.stage === '示羅' && x.kind === '支派')).toBe(true)
    expect(lots.map(x => [x.holder, ...x.refs])).toEqual(expectedLots)
  })

  it('每城可查書21及代上6的對讀，缺列和相互競爭的認定保留在記錄中', () => {
    for (const city of leviteCities) {
      expect(city.chronicles.length, city.name).toBeGreaterThan(0)
      expect(city.evidenceIds.map(id => byId.get(id)).some(e => e?.ref === city.ref && e.quote.includes(city.name)), city.id).toBe(true)
      for (const match of city.chronicles) {
        expect(match.ref).toMatch(/^代上6:/)
        expect(match.basis.trim()).not.toBe('')
        const sources = match.evidenceIds.map(id => byId.get(id))
        if (match.name === null) {
          expect(match.status).toBe('代上6 沒有列')
          expect(sources.some(e => e?.kind === '註釋解讀')).toBe(true)
        } else {
          expect(['確定', '對應不確定']).toContain(match.status)
          expect(sources.some(e => e?.source === '和合本' && e.ref === match.ref && e.quote.includes(match.name!)), city.id).toBe(true)
        }
      }
    }
    const dimnah = leviteCities.find(x => x.name === '丁拿')
    expect(dimnah?.chronicles.map(x => x.name)).toEqual(['臨摩挪', null])
  })

  it('資料與對讀意見的每個證據編號都存在', () => {
    for (const row of [...leviteCities, ...allotments, ...hebron, ...refuges, enclaves, ...leviteCities.flatMap(x => x.chronicles)]) {
      expect(row.evidenceIds.length).toBeGreaterThan(0)
      for (const id of row.evidenceIds) expect(byId.has(id), id).toBe(true)
    }
  })
})

const vault = findVault(site)
const sourceCache = new Map<string, string[]>()
function lines(file: string) {
  if (!vault) throw new Error('這項檢查需要知識庫')
  if (!sourceCache.has(file)) {
    sourceCache.set(file, readFileSync(join(vault, file), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/))
  }
  return sourceCache.get(file)!
}

interface Receipt {
  id: string
  ref: string
  source: string
  file: string
  line: number
  quote: string
  subsource?: string | null
}

function checkQuote(row: Receipt) {
  const source = lines(row.file)
  const label = `${row.id} ${row.file}:${row.line}`
  expect(row.quote.length, label).toBeGreaterThan(0)
  expect(source[row.line - 1], label).toContain(row.quote)
  if (row.source === '和合本') {
    const match = /^raw_scripture\/(約書亞記|士師記|歷代志上)\/第(\d+)章\.txt$/.exec(row.file)
    if (!match) throw new Error(label)
    const book = { 約書亞記: '書', 士師記: '士', 歷代志上: '代上' }[match[1]]
    expect(row.ref, label).toBe(book + match[2] + ':' + row.line)
  }
  if (row.source === 'GT') {
    let end = source[row.line - 1]
    if (/[─—―]\s*$/.test(end)) end += source[row.line] ?? ''
    const signature = end.match(/[─—―]{2,}\s*(.+?)\s*$/)?.[1] ?? null
    expect(signature, label).toBe(row.subsource ?? null)
  }
}

const packNames = ['ch18', 'gezer', 'kanah', 'simeon', 'debir']
function receipts(pack: string): Receipt[] {
  const md = readFileSync(join(site, 'evidence', pack + '.md'), 'utf8')
  return md.split(/^#### /m).slice(1).map(block => {
    const [id, , header, , excerpt] = block.split(/\r?\n/)
    const [ref, kind, author, locator] = header.split(' ｜ ')
    const allowed: EvidenceKind[] = ['經文明說', '綜合整理', '註釋解讀', '經文沒說']
    expect(allowed).toContain(kind)
    const location = /^`(.+):(\d+)`$/.exec(locator)
    if (!location || !excerpt.startsWith('> ')) throw new Error(pack + '/' + id)
    const [source, ...sub] = author.split(' ')
    return { id, ref, source, subsource: sub.join(' ') || null, file: location[1], line: Number(location[2]), quote: excerpt.slice(2) }
  })
}

describe.skipIf(!vault)('知識庫逐行核對', () => {
  it('驗收樣本的逐字摘句與署名', () => {
    for (const row of evidence) checkQuote(row)
    for (const row of refuges) {
      const city = placeById.get(row.placeId)!
      expect(lines('raw_scripture/約書亞記/第20章.txt')[row.bank === '河西' ? 6 : 7]).toContain(city.name)
    }
    for (const name of enclaves.names) expect(lines('raw_scripture/約書亞記/第17章.txt')[10]).toContain(name)
    for (const row of allotments.filter(a => a.lot !== null)) {
      const first = byId.get(row.evidenceIds[0])!
      expect(inRange(row.refs[0], first.ref)).toBe(true)
      expect(first.quote).toContain(row.holder)
    }
    for (const city of leviteCities) {
      for (const item of city.chronicles.filter(x => x.name === null)) {
        const chapter = lines('raw_scripture/歷代志上/第6章.txt')
        const group = chapter.filter((_, i) => inRange(item.ref, '代上6:' + (i + 1)))
        expect(group.length).toBeGreaterThan(0)
        expect(group.join('')).not.toContain(city.name)
      }
    }
  })

  it.each(packNames)('%s 證據包每一筆摘句與署名', pack => {
    const rows = receipts(pack)
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) checkQuote(row)
  })
})
