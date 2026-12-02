import { describe, expect, it } from 'vitest';
// @ts-expect-error The production build runs directly in Node.
import { compactSiteData } from './site-data.mjs';
// @ts-expect-error The production codec runs directly in Node and in the generated HTML.
import { emitGeometry, unpackXY } from './pack-site-coordinates.mjs';
// @ts-expect-error The geometry CLI exposes plain JavaScript helpers.
import { read, boundaryPaths, distance, lines, snap, inWater, wrongBank, onLand, validArea, within } from './geometry-v1-spatial.mjs';
// @ts-expect-error The build utilities are plain JavaScript.
import { measureCityCoverage, MIN_CITY_COVERAGE } from './city-coverage.mjs';

type Point = [number, number];
const original = read('src/data/geometry-v1.json');
const compact = compactSiteData()['geometry-v1.json'];
const emitted = new Function('unpackXY', 'return ' + emitGeometry(compact))(unpackXY);
const paths = new Map<string, Point[]>(boundaryPaths(emitted));
const rawPaths = new Map<string, Point[]>(boundaryPaths(original));
const cityLists = read('spec/lists/cities.yaml');

describe('單檔發布資料', () => {
  it('無損復原裁切遮罩，填色和光暈留在本岸陸地', () => {
    expect(emitted).toEqual(compact);
    for (const [id, fill] of Object.entries(original.fills) as [string, {
      coordinates: Point[][][]; bank: string; bridges: unknown[];
    }][]) {
      const revised = emitted.fills[id];
      expect(revised.coordinates, id).toEqual(fill.coordinates);
      expect(revised.bridges, id).toHaveLength(fill.bridges.length);
      if (revised.coordinates.length) {
        expect(validArea(revised.coordinates), id).toBe(true);
        const coverage = measureCityCoverage(cityLists.groups, emitted.places, id, revised.coordinates);
        expect(coverage.inside, id).toBeGreaterThanOrEqual(coverage.checked * MIN_CITY_COVERAGE);
      }
      const halo = emitted.tribes[id].halo;
      const drawn = halo?.mask ?? revised.coordinates;
      expect(inWater(drawn), id).toBeLessThan(0.01);
      expect(wrongBank(drawn, fill.bank), id).toBeLessThanOrEqual(0.01);
      expect(within(emitted.tribes[id].label, drawn), id).toBe(true);
    }
    for (const id of ['jordan', 'galilee', 'dead-sea', 'mediterranean']) {
      expect(emitted.natural[id].geometry, id).toEqual(original.natural[id].geometry);
      expect(emitted.natural[id].waterMask, id).toEqual(original.natural[id].waterMask);
    }
    expect(emitted.survey).toEqual(original.survey);
    for (const id of ['place-dor', 'place-zereth-shahar']) {
      expect(onLand([emitted.places[id].lon, emitted.places[id].lat]), id).toBe(true);
    }
  });

  it('保持每段端點與留白，沿水界線維持在原地物 300 公尺內', () => {
    expect([...paths.keys()]).toEqual([...rawPaths.keys()]);
    let max = 0;
    for (const [id, path] of paths) {
      const raw = rawPaths.get(id)!;
      expect(path.length, id).toBeGreaterThanOrEqual(2);
      expect(distance(path[0], raw[0]), id).toBeLessThan(8);
      expect(distance(path.at(-1), raw.at(-1)), id).toBeLessThan(8);
      const hydro = emitted.parts[id].hydroId;
      if (!hydro) continue;
      const reference = lines(hydro);
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i], samples = Math.max(1, Math.ceil(distance(a, b) / 50));
        for (let j = 0; j <= samples; j++) {
          const p = a.map((value, axis) => value + (b[axis] - value) * j / samples);
          max = Math.max(max, Math.min(...reference.map((part: Point[]) => snap(p, part).distance)));
        }
      }
    }
    const gad = paths.get('seg-gad-jordan/shared')!.at(-1);
    const reuben = paths.get('seg-reuben-jordan/east-shore')![0];
    expect(distance(gad, reuben)).toBeGreaterThan(900);
    expect(max).toBeLessThanOrEqual(300);
    console.log(`compact geometry: max water-line offset ${max.toFixed(2)} m`);
  });
});
