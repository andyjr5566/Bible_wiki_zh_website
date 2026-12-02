import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { lineString, simplify, distance as greatCircleDistance } from '@turf/turf';
// The same source masks used by the build are read again from the original hydro layer.
// @ts-ignore JavaScript build utilities are deliberately outside the application TS config.
import { read, distance, lines, onLand, inWater, wrongBank, snap, surface, boundaryPaths, within, validArea, crossesInterior, length, MIN_DISPLAY_AREA_M2, MAX_APPROACH_M } from './geometry-v1-spatial.mjs';
// @ts-expect-error The build utilities are plain JavaScript.
import { measureCityCoverage, MIN_CITY_COVERAGE } from './city-coverage.mjs';

type Point = [number, number];
const data = read('src/data/geometry-v1.json');
const spec = read('spec/boundaries.yaml');
const decisions = read('evidence/位置候選.json');
const fixed = read('spec/geometry-v1-fixed-inputs.json');
const samples = read('spec/samples.json');
const cityLists = read('spec/lists/cities.yaml');
const paths = new Map<string, Point[]>(boundaryPaths(data));
const simplified = new Map([...paths].map(([id, coordinates]) =>
  [id, simplify(lineString(coordinates), { tolerance: 0.0002, highQuality: true }).geometry.coordinates]));
const fills = Object.values(data.fills) as {
  coordinates: Point[][][]; bank: string; bridges: { coordinates: Point[]; bridged: boolean; fadeM: number }[];
}[];
const segments = Object.values(data.segments) as {
  id: string; drawing: string; partIds: string[]; placeIds: string[]; gapPlaceIds: string[];
  owners: { allotmentId: string }[];
}[];

describe('geometry-v1 地圖閘門', () => {
  it('13 個支派都有足夠的可見面積，標籤位於自己的範圍內', () => {
    const tribes = Object.entries(data.tribes) as [string, {
      kind: string; label: Point; ring: Point[]; placeIds: string[]; cityIds: string[];
      halo: { coverage: Point[][][]; mask: Point[][][]; centers: Point[] } | null;
    }][];
    expect(tribes).toHaveLength(13);
    for (const [id, tribe] of tribes) {
      const fill = data.fills[id];
      const visible = tribe.halo?.coverage ?? fill.coordinates;
      expect(surface(visible), id).toBeGreaterThanOrEqual(MIN_DISPLAY_AREA_M2);
      expect(within(tribe.label, visible), id).toBe(true);
      expect(onLand(tribe.label), id).toBe(true);
      if (tribe.kind === 'polygon') {
        expect(validArea(fill.coordinates), id).toBe(true);
        expect(tribe.halo).toBeNull();
        expect(tribe.ring.length).toBeGreaterThan(3);
      } else {
        expect(fill.coordinates, id).toEqual([]);
        expect(tribe.ring, id).toEqual([]);
        expect(tribe.halo?.centers.length, id).toBeGreaterThan(0);
        expect(inWater(tribe.halo!.mask) / surface(tribe.halo!.mask), id).toBeLessThan(0.005);
        expect(wrongBank(tribe.halo!.mask, fill.bank), id).toBeLessThanOrEqual(0.01);
      }
      for (const place of tribe.placeIds) expect(data.places[place].placed).toBe(true);
    }
    for (const group of cityLists.groups) {
      for (const {placeId, kind} of group.cities) {
        const place = data.places[placeId];
        if (kind === 'city' && place?.placed && onLand([place.lon, place.lat])) {
          expect(data.tribes[group.tribeId].cityIds).toContain(placeId);
        }
      }
    }
    for (const id of ['asher', 'naphtali', 'zebulun', 'issachar', 'manasseh-east', 'manasseh-west']) {
      expect(data.tribes['allot-' + id].kind).toBe('cluster');
    }
    expect(data.tribes['allot-naphtali'].label[1]).toBeGreaterThan(data.tribes['allot-zebulun'].label[1]);
  });

  it('每個填色涵蓋至少九成的已定位城邑，流便以城點光暈涵蓋全部', () => {
    for (const [id, tribe] of Object.entries(data.tribes) as [string, {kind: string}][]) {
      const fill = data.fills[id];
      if (tribe.kind !== 'polygon') continue;
      const coverage = measureCityCoverage(cityLists.groups, data.places, id, fill.coordinates);
      expect(coverage, id).toEqual(fill.candidateCityCoverage);
      expect(coverage.inside, id).toBeGreaterThanOrEqual(coverage.checked * MIN_CITY_COVERAGE);
    }
    const id = 'allot-reuben';
    expect(data.fills[id]).toMatchObject({coordinates: [], bridges: [], reason: 'low-city-coverage'});
    const tribe = data.tribes[id];
    const coverage = measureCityCoverage(cityLists.groups, data.places, id, tribe.halo.coverage);
    expect(coverage.checked).toBeGreaterThan(0);
    expect(coverage.outside).toEqual([]);
    for (const city of ['place-medeba', 'place-heshbon', 'place-jahaz']) {
      expect(tribe.cityIds).toContain(city);
    }
    expect(data.parts['seg-reuben-arnon/valley'].hydroId).toBe('arnon');
    expect(data.parts['seg-reuben-jordan/east-shore'].hydroId).toBe('dead-sea');
    const excluded = measureCityCoverage(cityLists.groups, data.places, 'allot-manasseh-west', []);
    expect(excluded.checked).toBe(0);
    expect(excluded.exceptions).toHaveLength(6);
    expect(excluded.exceptions.every((row: {ref: string}) => row.ref === '書17:11')).toBe(true);
  });

  it('城邑與界線地標分開計數，只報總數的睚珥不列差異', () => {
    const lists = spawnSync(process.execPath, ['scripts/check-lists.mjs'], {encoding: 'utf8'});
    expect(lists.status, lists.stdout + lists.stderr).toBe(0);
    const group = (id: string) => cityLists.groups.find((row: {id: string}) => row.id === id);
    expect(group('naphtali-19').cities.find((row: {ref: string; placeId: string}) =>
      row.ref === '書19:33' && row.placeId.includes('zaanannim')).kind).toBe('landmark');
    expect(group('manasseh-jair-towns')).toMatchObject({countOnly: true, statedCountValue: 60, cities: []});
    expect(lists.stdout).not.toContain('MISMATCH manasseh-jair-towns');
  });

  it('名冊點的座標為空，利未城與西緬城邑都用正式定位', () => {
    const coordinateFor = (id: string) => data.places[id]?.placed ? [data.places[id].lon, data.places[id].lat] : null;
    for (const [id, place] of Object.entries(data.places) as [string, {
      placed: boolean; lon: number | null; lat: number | null; placementStatus?: string;
    }][]) {
      if (place.placementStatus === 'roster') expect(place.placed, id).toBe(false);
      if (place.placed) {
        expect(Number.isFinite(place.lon) && Number.isFinite(place.lat), id).toBe(true);
      } else {
        expect([place.lon, place.lat], id).toEqual([null, null]);
      }
    }
    expect(data.levite).toHaveLength(samples.leviteCities.length);
    for (const [index, row] of data.levite.entries()) {
      const grant = samples.leviteCities[index];
      expect(row.grantId).toBe(grant.id);
      expect([row.lon, row.lat], grant.placeId).toEqual(coordinateFor(grant.placeId) ?? [null, null]);
    }
    const simeon = cityLists.groups.find((group: {id: string}) => group.id === 'simeon-13');
    const located = simeon.cities.filter((city: {placeId: string}) => coordinateFor(city.placeId));
    expect(located).toHaveLength(9);
    for (const {placeId} of located) expect(data.tribes['allot-simeon'].cityIds, placeId).toContain(placeId);
  });

  it('虛線只連 15 公里內相鄰點，且不穿過其他支派有效填色', () => {
    for (const [id, path] of paths) {
      const part = data.parts[id];
      if (part.hydroId) continue;
      expect(part.drawing, id).toBe('dashed');
      expect(length(path), id).toBeLessThanOrEqual(MAX_APPROACH_M);
      for (const [other, fill] of Object.entries(data.fills) as [string, typeof fills[number]][]) {
        if (!(other in part.ownerSides) && fill.coordinates.length) {
          expect(crossesInterior(path, fill.coordinates), id + ' / ' + other).toBe(false);
        }
      }
    }
    // A chord with both endpoints outside must still be caught if it crosses the interior.
    const square = [[[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]]];
    expect(crossesInterior([[-1, 0.5], [2, 0.5]], square)).toBe(true);
    expect(crossesInterior([[-1, 0], [2, 0]], square)).toBe(false);
    expect(validArea([[[[0, 0], [1, 1], [0, 1], [1, 0], [0, 0]]]])).toBe(false);
  });

  it('加利利三道河海接界獨立於城邑群，河段共用原線', () => {
    for (const [id, expected] of [
      ['seg-asher-sea', ['mediterranean']],
      ['seg-naphtali-jordan', ['jordan', 'galilee', 'jordan']],
      ['seg-issachar-jordan', ['jordan']],
    ] as const) {
      const row = spec.segments.find((segment: {id: string}) => segment.id === id);
      expect(row.drawing).toBe(id === 'seg-asher-sea' ? '沿海岸' : '沿河道');
      expect(data.segments[id].reason).toBe(row.reason);
      const water = data.segments[id].partIds.flatMap((part: string) => data.parts[part].hydroId ?? []);
      expect(water).toEqual(expected);
    }
    for (const id of ['seg-gad-jordan/channel-outlet', 'seg-gad-jordan/issachar-reach']) {
      expect(data.parts[id].ownerSides['allot-gad']).toBe('east');
      expect(Object.values(data.parts[id].ownerSides)).toContain('west');
    }
  });

  it('覆蓋 121 段，且共界使用同一份線段', () => {
    expect(Object.keys(data.segments).sort()).toEqual(
      [...spec.segments, ...spec.kanah.segments].map((row: { id: string }) => row.id).sort(),
    );
    expect(paths.size).toBe(Object.keys(data.parts).length);
    for (const row of segments) {
      for (const owner of row.owners) expect(data.tribes[owner.allotmentId].segmentIds).toContain(row.id);
    }
    const shared = 'seg-gad-jordan/shared';
    expect(data.segments['seg-gad-jordan'].partIds).toContain(shared);
    expect(data.segments['seg-benjamin-east'].partIds).toContain(shared);
    expect(data.parts[shared].ownerSides).toEqual({ 'allot-gad': 'east', 'allot-benjamin': 'west' });
    for (const id of ['seg-kanah-03', 'seg-kanah-04']) {
      expect(data.segments[id].owners).toHaveLength(2);
    }
    const forwardOrReverse = [...paths.values()].map(points => {
      const a = JSON.stringify(points), b = JSON.stringify([...points].reverse());
      return a < b ? a : b;
    });
    expect(new Set(forwardOrReverse).size).toBe(forwardOrReverse.length);
  });

  it('每個支派的填色在陸地上且不越過約但河', () => {
    let maxWater = 0;
    let maxOppositeBank = 0;
    for (const fill of fills) {
      if (!fill.coordinates.length) continue;
      const exposed = inWater(fill.coordinates) / surface(fill.coordinates);
      maxWater = Math.max(maxWater, exposed);
      maxOppositeBank = Math.max(maxOppositeBank, wrongBank(fill.coordinates, fill.bank));
      expect(exposed).toBeLessThan(0.005);
      expect(wrongBank(fill.coordinates, fill.bank)).toBeLessThanOrEqual(0.01);
    }
    for (const id of ['allot-simeon', 'allot-dan']) {
      expect(data.fills[id].coordinates).toEqual([]);
      expect(data.tribes[id].ring).toEqual([]);
      expect(data.tribes[id].points.length).toBeGreaterThan(0);
    }
    console.log(`max water ${(maxWater * 100).toFixed(10)}%; opposite bank ${maxOppositeBank.toFixed(6)} m²`);
  });

  it('每段沿水畫的界線在對應水道 300 公尺內', () => {
    let maxDistance = 0;
    let tested = 0;
    for (const [id, coordinates] of paths) {
      const { hydroId } = data.parts[id];
      if (!hydroId) continue;
      tested++;
      for (let i = 1; i < coordinates.length; i++) {
        const a = coordinates[i - 1], b = coordinates[i];
        const count = Math.max(1, Math.ceil(distance(a, b) / 50));
        for (let j = 0; j <= count; j++) {
          const point = [a[0] + (b[0] - a[0]) * j / count, a[1] + (b[1] - a[1]) * j / count];
          maxDistance = Math.max(maxDistance, Math.min(...lines(hydroId).map((line: Point[]) => snap(point, line).distance)));
        }
      }
    }
    expect(tested).toBeGreaterThan(10);
    expect(maxDistance).toBeLessThanOrEqual(300);
    console.log(`${tested} hydro parts; max offset ${maxDistance.toFixed(6)} m`);
  });

  it('簡化後保留斷口，填色補邊不會成為界線', () => {
    for (const [id, coordinates] of paths) {
      const line = simplified.get(id)!;
      expect(line[0]).toEqual(coordinates[0]);
      expect(line.at(-1)).toEqual(coordinates.at(-1));
    }
    const gaps = segments.filter(row => row.drawing === 'gap');
    expect(gaps.length).toBeGreaterThan(0);
    for (const gap of gaps) expect(gap.partIds).toEqual([]);
    const gad = simplified.get('seg-gad-jordan/shared')!.at(-1)!;
    const reuben = simplified.get('seg-reuben-jordan/east-shore')![0] as Point;
    expect(distance(gad, reuben)).toBeGreaterThan(900);
    const bridges = fills.flatMap(fill => fill.bridges);
    expect(bridges.length).toBeGreaterThan(0);
    for (const bridge of bridges) {
      expect(bridge.bridged).toBe(true);
      expect(bridge.fadeM).toBeGreaterThan(0);
      for (const path of simplified.values()) {
        expect(path).not.toEqual(bridge.coordinates);
        expect(path).not.toEqual([...bridge.coordinates].reverse());
      }
    }
  });

  it('只採已定位的界點，勘地 21 點保留且均在陸地', () => {
    for (const row of segments) {
      for (const id of row.placeIds) {
        expect(data.places[id].placed, id).toBe(true);
        expect(data.places[id].placementRuling, id).not.toBe(17);
      }
      for (const id of row.gapPlaceIds) {
        const place = data.places[id];
        expect(!place?.placed || place.placementRuling === 17, id).toBe(true);
      }
    }
    const placements = new Map<string, { proposal: {coordinate?: Point}; ruling?: {coordinate?: Point} }>(
      [...decisions.places, ...decisions.cityRechecks.filter((row: {ruling?: unknown}) => row.ruling)]
        .map(row => [row.id, row]),
    );
    for (const [id, row] of placements) {
      const place = data.places[id];
      expect(place.placed, id).toBe(!!(row.ruling?.coordinate ?? row.proposal.coordinate) ||
        id === 'place-shihor' || !!place.placementRuling);
    }
    expect(data.survey).toEqual(fixed.survey);
    expect(data.valleyTrials.kanah).toEqual(fixed.kanahTrials);
    expect(data.unconquered.map(({id, name, ref}: {id: string; name: string; ref: string}) => ({id, name, ref})))
      .toEqual(fixed.unconquered);
    expect(data.survey).toHaveLength(21);
    for (const point of data.survey) expect(onLand(point)).toBe(true);
    expect(data.natural.jordan.name).toBe('約但河');
    expect(data.natural.arish.aliases).toContain('西曷河');
  });

  it('城邑逐筆有裁決，原建議距離紀錄可回查', () => {
    interface CityReview {
      id: string;
      batch?: string;
      reviewStatus?: string;
      ruling?: { status: string; coordinate?: Point };
      proposal: { coordinate?: Point; adopted: string[]; spanKm?: number };
      candidates: { id: string; coordinate: Point; waterMask?: boolean; landOrWater?: string }[];
      distanceChecks?: { tribeId: string; nearest: { placeId: string; km: number } | null;
        fartherThan40Km: { placeId: string; km: number }[] }[];
    }
    const listed = read('spec/lists/cities.yaml').groups as {
      tribeId: string; cities: { placeId: string }[];
    }[];
    const entries = new Map((decisions.places as CityReview[]).map(row => [row.id, row]));
    expect(entries.size).toBe(decisions.places.length);
    for (const group of listed) {
      for (const {placeId} of group.cities) expect(entries.has(placeId), placeId).toBe(true);
    }
    const newRows = [...entries.values()].filter(row => row.batch === 'P2B3');
    const rechecks = decisions.cityRechecks as CityReview[];
    expect(newRows).toHaveLength(data.cityReview.count);
    expect(rechecks).toHaveLength(data.cityReview.recheckCount);
    const reviewed = new Map([...entries, ...rechecks.map(row => [row.id, row] as const)]);
    const laterReceipts = new Map<string, {reviewClass: number; proposal: {coordinate?: Point}}>(
      decisions.narrativePlaceReview.registryReviews.map(
        (row: {id: string}) => [row.id, row],
      ),
    );
    for (const row of [...newRows, ...rechecks]) {
      const place = data.places[row.id];
      expect(row.reviewStatus, row.id).toBe(row.ruling?.status);
      if (place.placementRuling) {
        expect(row.ruling?.status, row.id).toBe('roster');
        expect(laterReceipts.get(row.id), row.id).toMatchObject({reviewClass: 1, proposal: {coordinate: expect.any(Array)}});
        expect(place, row.id).toMatchObject({placed: true, placementStatus: 'adopted'});
      } else {
        expect(place.placementStatus, row.id).toBe(row.ruling?.status);
        expect(place.placed, row.id).toBe(!!(row.ruling?.coordinate ?? row.proposal.coordinate));
      }
      if (place.placed) expect(onLand([place.lon, place.lat]), row.id).toBe(true);
      const point = row.proposal.coordinate;
      if (!point) continue;
      expect(onLand(point), row.id).toBe(true);
      for (const id of row.proposal.adopted) {
        const candidate = row.candidates.find(candidate => candidate.id === id)!;
        expect(candidate.waterMask || candidate.landOrWater === 'water', row.id).toBe(false);
        expect(onLand(candidate.coordinate), row.id).toBe(true);
      }
      expect(row.proposal.spanKm, row.id).toBeLessThanOrEqual(25);
      const groups = listed.filter(group => group.cities.some(city => city.placeId === row.id));
      expect(new Set(row.distanceChecks?.map(check => check.tribeId)), row.id).toEqual(new Set(groups.map(group => group.tribeId)));
      for (const check of row.distanceChecks!) {
        const others = new Set(listed.filter(group => group.tribeId === check.tribeId)
          .flatMap(group => group.cities.map(city => city.placeId)));
        others.delete(row.id);
        const distances = [...others].flatMap(id => {
          const other = reviewed.get(id)?.proposal.coordinate;
          return other && onLand(other) ? [{ id, km: greatCircleDistance(point, other) }] : [];
        }).sort((a, b) => a.km - b.km);
        expect(check.nearest?.placeId ?? null, row.id).toBe(distances[0]?.id ?? null);
        expect(check.fartherThan40Km.map(other => other.placeId), row.id)
          .toEqual(distances.filter(other => other.km > 40).map(other => other.id));
      }
    }
  });

  it('城邑採用數量、岸邊微移、低可信度與同址分筆符合裁決', () => {
    const grouped = new Map<string, string[]>();
    const places = Object.entries(data.places) as [string, {
      placed: boolean; category: string; lon: number; lat: number; sameSiteAs?: string[];
      sameSiteEvidence?: unknown[]; nudged?: boolean; nudgedFrom?: Point; nudgeDistanceM?: number;
      placementStatus?: string; placementRuling?: number;
    }][];
    expect(data.cityReview).toMatchObject({ruling: 'P2B4', proposedAdopted: 157, rechecksAdopted: 13});
    expect(places.filter(([, p]) => p.placementStatus === 'adopted' && !p.placementRuling)).toHaveLength(data.cityReview.adopted);
    expect(places.filter(([, p]) => p.placementRuling)).toHaveLength(46);
    expect(places.filter(([, p]) => p.placementRuling === 14)).toHaveLength(9);
    expect(data.places['place-kedesh-judah']).toMatchObject({placed: true, confidence: '低', mode: '一帶'});
    expect(data.places['place-mahanaim']).toMatchObject({placed: true, adopted: ['m185801']});
    expect(data.places['place-city-of-salt']).toMatchObject({placed: true, adopted: ['m9c3ada'], confidence: '低'});
    expect(places.filter(([, p]) => p.nudged).map(([id]) => id).sort())
      .toEqual(['place-dor', 'place-zereth-shahar']);
    for (const [id, p] of places) {
      if (p.nudged) {
        expect(onLand(p.nudgedFrom!), id).toBe(false);
        expect(onLand([p.lon, p.lat]), id).toBe(true);
        expect(p.nudgeDistanceM, id).toBeLessThanOrEqual(1000);
        expect(p.nudgeDistanceM).toBeCloseTo(greatCircleDistance(p.nudgedFrom!, [p.lon, p.lat], {units: 'meters'}), 2);
      }
      if (!p.placed || p.category !== '城') continue;
      const coord = [p.lon, p.lat].join(',');
      grouped.set(coord, [...(grouped.get(coord) ?? []), id]);
    }
    for (const members of grouped.values()) {
      if (members.length < 2) continue;
      // Acco now shares Tel Akko with one identification for Ummah; the ruling keeps both identities independent.
      if (members.length === 2 && members.includes('place-acco') && members.includes('place-ummah')) {
        for (const id of members) expect(data.places[id].sameSiteAs, id).toBeUndefined();
        continue;
      }
      for (const id of members) {
        expect(data.places[id].sameSiteAs, id).toEqual(members.filter(other => other !== id));
        expect(data.places[id].sameSiteEvidence.length, id).toBeGreaterThan(0);
      }
    }
  });

  it('列出資料 gzip 大小', () => {
    const raw = readFileSync(new URL('../src/data/geometry-v1.json', import.meta.url));
    console.log(`geometry-v1.json: ${raw.length} bytes; gzip ${gzipSync(raw, { level: 9 }).length} bytes`);
    expect(raw.length).toBeGreaterThan(0);
  });
});
