import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { BoundarySegment, PlaceSpecification } from './types'
import samples from '../../spec/samples.json'
import archive from './verses.json'
import ancient from './ob-candidates.json'

const site = fileURLToPath(new URL('../../', import.meta.url))
const read = (path: string) => readFileSync(path, 'utf8').replace(/^\uFEFF/, '')
// Both specifications use the JSON-compatible subset of YAML 1.2.
const data = (path: string) => JSON.parse(read(join(site, path)))
interface Receipt { file: string; line: number; quote: string }
interface Proposal {
  id: string
  refs: string[]
  candidates: { id: string; coordinate: number[] }[]
  commentary: Receipt[]
  proposal: { mode: string; adopted: string[]; spanKm?: number }
}
interface Group { id: string; owner: string; refs: string[]; placeIds: string[]; landmarkIds?: string[]; event?: {ref: string; placeId: string} }
const places: PlaceSpecification[] = data('spec/places.yaml').places
const plan = data('spec/boundaries.yaml') as {
  segments: BoundarySegment[]
  kanah: { segments: BoundarySegment[] }
  segmentIndex: Record<string, string[]>
  hydroFeatures: Record<string, string>
  cityGroups: Group[]
  regionalExtent: {ref: string; placeIds: string[]; quote: string}[]
  simeon: {groups: {id: string; ref: string; placeIds: string[]}[]; villageExtent: {to: string}}
}
const evidence = data('evidence/位置候選.json') as {
  places: Proposal[]; supplementalVerses: Record<string, Receipt>
}
const verses: Record<string, string> = { ...archive }
for (const [ref, row] of Object.entries(evidence.supplementalVerses)) verses[ref] = row.quote
const placeById = new Map(places.map(p => [p.id, p]))
const segments = [...plan.segments, ...plan.kanah.segments]
const ancientIds = new Set(ancient.map(row => row.id))
const categories = ['城', '村莊', '地區', '河', '海', '谷', '溪', '山', '泉', '曠野', '其他']
const waters = ['河', '溪', '谷', '海', '泉']
const allowed = (r: string) => /^(書(?:1[3-9]|2[01])|士1):\d+$/.test(r) || r === '書11:22'
  || /^民34:(?:[1-9]|1[0-2])$/.test(r)

describe('地名與疆界規格', () => {
  it('主名與各異名逐節見於和合本，每幕使用兩者的聯集', () => {
    expect(placeById.size).toBe(places.length)
    for (const p of places) {
      expect(p.id).toMatch(/^place-[a-z0-9-]+$/)
      expect(categories).toContain(p.category)
      expect(p.refs.length, p.id).toBeGreaterThan(0)
      expect(Object.keys(p.aliasRefs).sort(), p.id).toEqual([...p.aliases].sort())
      const refs = new Set<string>()
      for (const [name, occurrences] of [[p.name, p.refs] as const, ...Object.entries(p.aliasRefs)]) {
        expect(name.length, p.id).toBeGreaterThan(0)
        expect(new Set(occurrences).size).toBe(occurrences.length)
        expect(occurrences.length, name).toBeGreaterThan(0)
        for (const r of occurrences) {
          expect(allowed(r) || (p.supplement && r === '書12:2'), r).toBe(true)
          expect(verses[r], p.id + ' ' + r).toContain(name)
          refs.add(r)
        }
      }
      expect([...refs].sort(), p.id).toEqual([...p.allRefs].sort())
      expect(refs.has(p.stepSource.ref), p.id).toBe(true)
      if (p.ob === null) expect(p.note?.trim(), p.id).toBeTruthy()
      else expect(ancientIds.has(p.ob), p.id).toBe(true)
    }
  })

  it('舊編號、同名兩城及河東開場地標有對應', () => {
    for (const c of samples.leviteCities) expect(placeById.get(c.placeId)?.allRefs, c.placeId).toContain(c.ref)
    expect(placeById.get('place-jordan')).toMatchObject({ name: '約但河', category: '河' })
    expect(placeById.get('place-jordan')?.refs).toContain('書13:8')
    expect(placeById.get('place-tappuah-ephraim')?.allRefs).toEqual(['書16:8', '書17:8'])
    expect(placeById.get('place-tappuah-land')?.refs).toEqual(['書17:8'])
    expect(placeById.get('place-jabbok')?.supplement).toBe(true)
  })

  it('每段有有效經節、逐字經文、地名與擁有者，兩側回指同一份界段', () => {
    expect(new Set(segments.map(s => s.id)).size).toBe(segments.length)
    const owners = samples.allotments.filter(a => a.kind === '支派').map(a => a.id)
    expect(Object.keys(plan.segmentIndex).sort()).toEqual(owners.sort())
    for (const s of segments) {
      expect(s.verses.length, s.id).toBeGreaterThan(0)
      for (const v of s.verses) {
        expect(verses[v.ref], s.id + ' ' + v.ref).toBeTruthy()
        expect(v.quote.length).toBeGreaterThan(0)
        expect(verses[v.ref]).toContain(v.quote)
      }
      for (const owner of s.owners) {
        expect(owners, s.id).toContain(owner.allotmentId)
        expect(s.verses.map(v => v.ref), s.id).toContain(owner.ref)
      }
      for (const id of [s.from, s.to, s.watercourseId, ...(s.landmarkIds ?? [])]) {
        if (id != null) expect(placeById.has(id), s.id + ' ' + id).toBe(true)
      }
    }
    for (const [owner, ids] of Object.entries(plan.segmentIndex)) {
      const owned = segments.filter(s => s.owners.some(side => side.allotmentId === owner)).map(s => s.id)
      expect([...ids].sort(), owner).toEqual(owned.sort())
    }
  })

  it('水界依關係指定同一地物，到河的段落保留終點', () => {
    const fixed: Record<string, [string, string]> = {
      'seg-reuben-jordan': ['place-jordan','沿河道'], 'seg-gad-jordan': ['place-jordan','沿河道'],
      'seg-benjamin-east': ['place-jordan','沿河道'], 'seg-judah-salt': ['place-salt-sea','沿海岸'],
      'seg-judah-west': ['place-sea-west','沿海岸'], 'seg-judah-hinnom': ['place-hinnom','沿谷線'],
      'seg-reuben-arnon': ['place-arnon','沿谷線'], 'seg-kanah-03': ['place-kanah','側向標示'],
    }
    for (const [id, [watercourseId, drawing]] of Object.entries(fixed)) {
      expect(segments.find(s => s.id === id), id).toMatchObject({watercourseId, drawing})
    }
    for (const s of segments) {
      if (s.relation === '河側') {
        expect([s.watercourseId, s.from, s.to].some(id => id && waters.includes(placeById.get(id)!.category)), s.id).toBe(true)
      }
      if (['沿河','沿岸','沿谷','沿地物','水界'].includes(s.relation)
          || ['沿河道','沿海岸','沿谷線'].includes(s.drawing)) expect(s.watercourseId, s.id).toBeTruthy()
      if (s.watercourseId) expect(waters, s.id).toContain(placeById.get(s.watercourseId)?.category)
      const category = s.watercourseId && placeById.get(s.watercourseId)?.category
      if (s.drawing === '沿海岸') expect(category, s.id).toBe('海')
      if (s.drawing === '沿河道') expect(['河','溪'], s.id).toContain(category)
      if (s.drawing === '沿谷線') expect(category, s.id).toBe('谷')
    }
    expect(segments.find(s => s.id === 'seg-issachar-jordan')).toMatchObject({relation:'到達', to:'place-jordan'})
    const hydro = join(site, 'src/data/hydro.json')
    const hydroIds = existsSync(hydro)
      ? new Set((JSON.parse(read(hydro)).features as {id: string}[]).map(f => f.id)) : null
    for (const [id, feature] of Object.entries(plan.hydroFeatures)) {
      expect(placeById.has(id), id).toBe(true)
      if (hydroIds) expect(hydroIds.has(feature), feature).toBe(true)
    }
  })

  it('城群與經文範圍有實際地名，西緬與但不生成界段', () => {
    expect(plan.segmentIndex['allot-dan']).toEqual([])
    expect(plan.segmentIndex['allot-simeon']).toEqual([])
    for (const g of plan.cityGroups) {
      for (const ref of g.refs) expect(verses[ref], ref).toBeTruthy()
      for (const id of [...g.placeIds, ...(g.landmarkIds ?? [])]) {
        expect(placeById.get(id)?.allRefs.some(r => g.refs.includes(r)), g.id + ' ' + id).toBe(true)
      }
      if (g.event) expect(placeById.get(g.event.placeId)?.allRefs).toContain(g.event.ref)
    }
    for (const g of plan.simeon.groups) for (const id of g.placeIds) expect(placeById.has(id), id).toBe(true)
    expect(placeById.has(plan.simeon.villageExtent.to)).toBe(true)
    for (const row of plan.regionalExtent) {
      expect(verses[row.ref]).toBe(row.quote)
      for (const id of row.placeIds) expect(placeById.get(id)?.allRefs).toContain(row.ref)
    }
  })

  it('位置考證涵蓋各段端點與地物，跨距超過二十五公里不取中點', () => {
    const positioned = new Set(evidence.places.map(p => p.id))
    for (const s of segments) for (const id of [s.from, s.to, s.watercourseId, ...(s.landmarkIds ?? [])]) {
      if (id != null) expect(positioned.has(id), id).toBe(true)
    }
    for (const row of evidence.places) {
      expect(placeById.has(row.id), row.id).toBe(true)
      for (const id of row.proposal.adopted) expect(row.candidates.some(c => c.id === id), row.id).toBe(true)
      if (row.proposal.mode === '一帶') expect(row.proposal.spanKm, row.id).toBeLessThanOrEqual(25)
    }
  })
})

let vault = site
while (!existsSync(join(vault, 'raw_scripture')) && dirname(vault) !== vault) vault = dirname(vault)
const hasVault = existsSync(join(vault, 'raw_scripture'))
const cache = new Map<string, string[]>()
function source(file: string) {
  if (!cache.has(file)) cache.set(file, read(join(vault,file)).split(/\r?\n/))
  return cache.get(file)!
}
describe.skipIf(!hasVault)('庫內原件', () => {
  it('主名異名逐節回查正式和合本，STEP 詞項在同一節，條目實際存在', () => {
    const books: Record<string, [string,string]> = {書:['約書亞記','joshua'],士:['士師記','judges'],民:['民數記','numbers']}
    for (const p of places) {
      for (const ref of p.allRefs) {
        const [,b,c,v] = /^([書士民])(\d+):(\d+)$/.exec(ref)!
        expect(source('raw_scripture/'+books[b][0]+'/第'+c+'章.txt')[+v-1],ref).toBe(verses[ref])
      }
      const r = p.stepSource
      const [,b,c,v] = /^([書士民])(\d+):(\d+)$/.exec(r.ref)!
      expect(r.file, p.id).toBe('raw_data/stepbible_'+books[b][1]+'_'+c+'.txt')
      const lines = source(r.file)
      expect(p.step.length, p.id).toBeGreaterThan(0)
      expect(lines[r.line-1], p.id).toContain(p.step)
      const heading = lines.slice(0,r.line).reverse().find(l => l.startsWith('## '))
      expect(heading, p.id).toMatch(new RegExp(' '+c+':'+v+'$'))
      if (p.entry) expect(existsSync(join(vault,'link_folder',p.entry.type,p.entry.name+'.md')),p.id).toBe(true)
    }
  })
  it('所有界段、補充經文與位置考證原句的檔案和行號可回查', () => {
    for (const r of [...segments.flatMap(s => s.verses), ...evidence.places.flatMap(p => p.commentary),
      ...Object.values(evidence.supplementalVerses)]) expect(source(r.file)[r.line-1], r.file+':'+r.line).toContain(r.quote)
  })
})
